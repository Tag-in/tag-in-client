import type { RunStatus } from '../run-log/index.ts';

export interface RunResult {
  status: RunStatus;
  error?: string;
}
