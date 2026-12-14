import type { RunStatus } from '../run-log/index.ts';

export interface RunControl {
  signal?: AbortSignal;
  onStart?: (runId: number) => void;
}

export interface RunResult {
  status: RunStatus;
  error?: string;
}
