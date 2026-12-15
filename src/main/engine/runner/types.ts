import type { RunStatus } from '../run-log/index.ts';

export interface Effects {
  notify?: (title: string, message: string) => void;
  reveal?: (path: string) => void;
}

export interface RunControl extends Effects {
  signal?: AbortSignal;
  onStart?: (runId: number) => void;
}

export interface RunResult {
  status: RunStatus;
  error?: string;
}
