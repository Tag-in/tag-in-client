import type { Pipeline } from '../pipeline/index.ts';
import type { RunStatus } from '../run-log/index.ts';

export interface Job {
  id: number;
  pipeline: Pipeline;
  path: string;
  status: 'waiting' | 'running' | RunStatus;
  error?: string;
}

export interface QueueState {
  jobs: readonly Job[];
}

export type QueueAction =
  | { type: 'enqueue'; id: number; pipeline: Pipeline; path: string }
  | { type: 'start'; id: number }
  | { type: 'finish'; id: number; status: RunStatus; error?: string };
