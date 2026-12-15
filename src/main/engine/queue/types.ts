import type { Pipeline } from '../pipeline/index.ts';
import type { RunStatus } from '../run-log/index.ts';

export interface Job {
  id: number;
  pipeline: Pipeline;
  path: string;
  status: 'waiting' | 'running' | RunStatus;
  error?: string;
  startedAt?: number;
}

export interface QueueState {
  jobs: readonly Job[];
}

export interface QueueStore {
  save(pipeline: Pipeline, path: string): void;
  discard(pipeline: Pipeline, path: string): Promise<void>;
}

export type QueueAction =
  | { type: 'enqueue'; id: number; pipeline: Pipeline; path: string }
  | { type: 'start'; id: number; startedAt: number }
  | { type: 'cancel'; id: number }
  | { type: 'forget'; pipelineId: string; path: string }
  | { type: 'finish'; id: number; status: RunStatus; error?: string };
