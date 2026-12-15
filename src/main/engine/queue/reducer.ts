import type { Job, QueueAction, QueueState } from './types.ts';

function update(state: QueueState, id: number, changes: Partial<Job>): QueueState {
  const jobs = state.jobs.map((job) => (job.id === id ? { ...job, ...changes } : job));

  return { jobs };
}

function without(state: QueueState, isDropped: (job: Job) => boolean): QueueState {
  const jobs = state.jobs.filter((job) => !isDropped(job));

  if (jobs.length === state.jobs.length) {
    return state;
  }

  return { jobs };
}

function isFinished({ status }: Job): boolean {
  return status === 'succeeded' || status === 'failed';
}

export function reduce(state: QueueState, action: QueueAction): QueueState {
  if (action.type === 'enqueue') {
    const { id, pipeline, path } = action;
    const job: Job = { id, pipeline, path, status: 'waiting' };
    const isDuplicate = state.jobs.some(
      (other) =>
        other.status === 'waiting' && other.pipeline.id === pipeline.id && other.path === path,
    );

    if (isDuplicate) {
      return state;
    }

    return { jobs: [...state.jobs, job] };
  }

  if (action.type === 'start') {
    return update(state, action.id, { status: 'running', startedAt: action.startedAt });
  }

  if (action.type === 'cancel') {
    return without(state, (job) => job.id === action.id);
  }

  if (action.type === 'forget') {
    const { pipelineId, path } = action;

    return without(
      state,
      (job) => isFinished(job) && job.pipeline.id === pipelineId && job.path === path,
    );
  }

  const { id, status, error } = action;
  const pipelineId = state.jobs.find((job) => job.id === id)?.pipeline.id;
  const latest = without(state, (job) => isFinished(job) && job.pipeline.id === pipelineId);

  return update(latest, id, { status, error });
}
