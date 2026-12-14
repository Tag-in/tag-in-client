import type { Activity } from '../../../shared/ipc/index.ts';
import type { Pipeline } from '../pipeline/index.ts';
import type { RunLog } from '../run-log/index.ts';
import type { TriggerWatcher } from '../trigger/index.ts';

export type Problems = Readonly<Record<string, string>>;

export type ProblemAction =
  { type: 'reported'; id: string; message: string } | { type: 'cleared'; id: string };

export interface Session {
  definition: string;
  resumption: AbortController;
  watcher?: TriggerWatcher;
}

export interface MonitorOptions {
  log: RunLog;
  dataDir: string;
  onChange?: () => void;
  onLimit?: (pipelineId: string) => void;
}

export interface Monitor {
  sync(pipelines: readonly Pipeline[], allowedDirs: readonly string[]): Promise<void>;
  disable(pipelineId: string): Promise<void>;
  rescan(): Promise<void>;
  stop(): Promise<void>;
  activity(pipelineId: string): Activity;
}
