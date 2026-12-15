import { CANCELLED } from '../actions/index.ts';
import type { Pipeline } from '../pipeline/index.ts';
import type { RunResult } from '../runner/index.ts';
import { explainFailure } from '../safe-fs/index.ts';
import { reduce } from './reducer.ts';
import type { Job, QueueAction, QueueState, QueueStore } from './types.ts';

export const JOB_LIMIT = 4;

export function createQueue(
  run: (job: Job, signal: AbortSignal) => Promise<RunResult>,
  store?: QueueStore,
  onChange?: () => void,
  jobLimit = JOB_LIMIT,
) {
  let state: QueueState = { jobs: [] };
  let lastId = 0;
  let stopped = false;

  const inflight = new Set<Promise<void>>();
  const controllers = new Map<number, AbortController>();

  function dispatch(action: QueueAction): void {
    state = reduce(state, action);
    onChange?.();
  }

  function nextStartable(): Job | undefined {
    if (stopped || controllers.size >= jobLimit) {
      return undefined;
    }

    const busyPaths = new Set(
      state.jobs.filter((job) => job.status === 'running').map((job) => job.path),
    );

    return state.jobs.find((job) => job.status === 'waiting' && !busyPaths.has(job.path));
  }

  async function attempt(job: Job, signal: AbortSignal): Promise<RunResult> {
    try {
      return await run(job, signal);
    } catch (error) {
      return { status: 'failed', error: explainFailure(error as Error) };
    }
  }

  async function execute(job: Job): Promise<void> {
    const { id } = job;
    const controller = new AbortController();

    controllers.set(id, controller);
    dispatch({ type: 'start', id, startedAt: Date.now() });

    const { status, error } = await attempt(job, controller.signal);
    const isCancelled = controller.signal.aborted && status === 'failed';

    controllers.delete(id);

    if (isCancelled) {
      dispatch({ type: 'cancel', id });

      return;
    }

    dispatch({ type: 'finish', id, status, error });
  }

  function pump(): void {
    for (let job = nextStartable(); job !== undefined; job = nextStartable()) {
      const task = execute(job).finally(() => {
        inflight.delete(task);
        pump();
      });

      inflight.add(task);
    }
  }

  async function settle(): Promise<void> {
    while (inflight.size > 0) {
      await Promise.all([...inflight]);
    }
  }

  return {
    enqueue(pipeline: Pipeline, path: string, isSaved = true): void {
      lastId += 1;

      const next = reduce(state, { type: 'enqueue', id: lastId, pipeline, path });

      if (next === state) {
        return;
      }

      if (isSaved) {
        store?.save(pipeline, path);
      }

      state = next;
      onChange?.();

      pump();
    },

    async cancel(id: number): Promise<boolean> {
      const controller = controllers.get(id);

      if (controller) {
        controller.abort(CANCELLED);

        return true;
      }

      const job = state.jobs.find((other) => other.id === id);

      if (job?.status !== 'waiting') {
        return false;
      }

      dispatch({ type: 'cancel', id });
      await store?.discard(job.pipeline, job.path);

      return true;
    },

    async cancelWaiting(ids: readonly number[]): Promise<void> {
      const wanted = new Set(ids);
      const cancelled = state.jobs.filter((job) => job.status === 'waiting' && wanted.has(job.id));

      for (const { id } of cancelled) {
        dispatch({ type: 'cancel', id });
      }

      for (const { pipeline, path } of cancelled) {
        await store?.discard(pipeline, path);
      }
    },

    hold(pipelineId: string): void {
      const held = state.jobs.filter(
        (job) => job.pipeline.id === pipelineId && job.status === 'waiting',
      );

      for (const { id } of held) {
        dispatch({ type: 'cancel', id });
      }
    },

    forget(pipelineId: string, path: string): void {
      dispatch({ type: 'forget', pipelineId, path });
    },

    idle: settle,

    async stop(): Promise<void> {
      stopped = true;

      await settle();
    },

    getState(): QueueState {
      return state;
    },
  };
}
