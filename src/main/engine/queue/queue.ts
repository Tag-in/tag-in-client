import type { Pipeline } from '../pipeline/index.ts';
import type { RunResult } from '../runner/index.ts';
import { reduce } from './reducer.ts';
import type { Job, QueueAction, QueueState, QueueStore } from './types.ts';

export function createQueue(
  run: (job: Job) => Promise<RunResult>,
  store?: QueueStore,
  onChange?: () => void,
) {
  let state: QueueState = { jobs: [] };
  let draining: Promise<void> | undefined;
  let lastId = 0;
  let stopped = false;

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

  async function execute(job: Job): Promise<void> {
    const { id } = job;

    dispatch({ type: 'start', id });

    try {
      const { status, error } = await run(job);

      dispatch({ type: 'finish', id, status, error });
    } catch (error) {
      dispatch({ type: 'finish', id, status: 'failed', error: (error as Error).message });
    }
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
      const job = state.jobs.find((other) => other.id === id);

      if (job?.status !== 'waiting') {
        return false;
      }

      dispatch({ type: 'cancel', id });
      await store?.discard(job.pipeline, job.path);

      return true;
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
