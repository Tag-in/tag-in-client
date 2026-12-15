import type { Pipeline } from '../pipeline/index.ts';
import type { RunStatus } from '../run-log/index.ts';
import type { VariableStore } from '../variables/index.ts';

export interface Effects {
  notify?: (title: string, message: string) => void;
  reveal?: (path: string) => void;
}

export interface TraceEvent {
  runId: number;
  nodeId: string;
  type: string;
  from: string;
  to?: string;
  port?: string;
  error?: string;
}

export interface RunControl extends Effects {
  signal?: AbortSignal;
  onTrace?: (event: TraceEvent) => void;
  onStart?: (runId: number) => void;
  readPipeline?: (id: string) => Promise<Pipeline | undefined>;
  variables?: VariableStore;
}

export interface RunResult {
  status: RunStatus;
  error?: string;
}
