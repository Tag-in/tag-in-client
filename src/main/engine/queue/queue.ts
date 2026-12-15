import { CANCELLED } from '../actions/index.ts';
import type { Pipeline } from '../pipeline/index.ts';
import type { RunResult } from '../runner/index.ts';
import { explainFailure } from '../safe-fs/index.ts';
import { reduce } from './reducer.ts';
import type { Job, QueueAction, QueueState, QueueStore } from './types.ts';

export function createQueue(
  run: (job: Job, signal: AbortSignal) => Promise<RunResult>,
  store?: QueueStore,
  onChange?: () => void,
) {
  let state: QueueState = { jobs: [] };
  let draining: Promise<void> | undefined;
  let lastId = 0;
  let stopped = false;
  let active: { id: number; controller: AbortController } | undefined;

  function dispatch(action: QueueAction): void {
    state = reduce(state, action);
    onChange?.();
  }

  function nextWaiting(): Job | undefined {
    if (stopped) {
      return undefined;
    }

    return state.jobs.find((job) => job.status === 'waiting');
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

    active = { id, controller };
    dispatch({ type: 'start', id });

    const { status, error } = await attempt(job, controller.signal);
    const isCancelled = controller.signal.aborted && status === 'failed';

    active = undefined;

    if (isCancelled) {
      dispatch({ type: 'cancel', id });

      return;
    }

    dispatch({ type: 'finish', id, status, error });
  }

  async function drain(): Promise<void> {
    for (let job = nextWaiting(); job !== undefined; job = nextWaiting()) {
      await execute(job);
    }

    draining = undefined;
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

      draining ??= drain();
    },

    async cancel(id: number): Promise<boolean> {
      if (active?.id === id) {
        active.controller.abort(CANCELLED);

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

    async idle(): Promise<void> {
      await draining;
    },

    async stop(): Promise<void> {
      stopped = true;

      await draining;
    },

    getState(): QueueState {
      return state;
    },
  };
}
