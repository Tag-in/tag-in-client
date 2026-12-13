import type { Pipeline } from '../pipeline/index.ts';
import type { RunResult } from '../runner/index.ts';
import { reduce } from './reducer.ts';
import type { Job, QueueAction, QueueState } from './types.ts';

export function createQueue(run: (job: Job) => Promise<RunResult>) {
  let state: QueueState = { jobs: [] };
  let draining: Promise<void> | undefined;
  let lastId = 0;
  let stopped = false;

  function dispatch(action: QueueAction): void {
    state = reduce(state, action);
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
    enqueue(pipeline: Pipeline, path: string): void {
      lastId += 1;
      dispatch({ type: 'enqueue', id: lastId, pipeline, path });

      draining ??= drain();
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
