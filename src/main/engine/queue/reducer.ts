import type { Job, QueueAction, QueueState } from './types.ts';

function update(state: QueueState, id: number, changes: Partial<Job>): QueueState {
  const jobs = state.jobs.map((job) => (job.id === id ? { ...job, ...changes } : job));

  return { jobs };
}

export function reduce(state: QueueState, action: QueueAction): QueueState {
  if (action.type === 'enqueue') {
    const { id, pipeline, path } = action;
    const job: Job = { id, pipeline, path, status: 'waiting' };

    return { jobs: [...state.jobs, job] };
  }

  if (action.type === 'start') {
    return update(state, action.id, { status: 'running' });
  }

  return update(state, action.id, { status: action.status, error: action.error });
}
