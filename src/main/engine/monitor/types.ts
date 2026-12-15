import type {
  Activity,
  QueuedJob,
  RunFilter,
  RunItem,
  RunStats,
  StepItem,
  UndoOutcome,
} from '../../../shared/ipc/index.ts';
import type { CommandHost } from '../actions/index.ts';
import type { Pipeline } from '../pipeline/index.ts';
import type { RunLog } from '../run-log/index.ts';
import type { Effects, RunResult } from '../runner/index.ts';
import type { Trash } from '../safe-fs/index.ts';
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
  trash: Trash;
  onChange?: () => void;
  onBlocked?: (pipelineId: string) => void;
  commands?: Pick<CommandHost, 'authorize'>;
  effects?: Effects;
  readPipeline?: (id: string) => Promise<Pipeline | undefined>;
}

export interface Monitor {
  sync(pipelines: readonly Pipeline[], allowedDirs: readonly string[]): Promise<void>;
  disable(pipelineId: string): Promise<void>;
  rescan(): Promise<void>;
  stop(): Promise<void>;
  activity(pipelineId: string): Activity;
  run(pipeline: Pipeline, paths: readonly string[]): Promise<void>;
  queued(): QueuedJob[];
  cancel(jobId: number): Promise<void>;
  cancelWaiting(jobIds: readonly number[]): Promise<void>;
  cancelRun(runId: number): void;
  history(limit: number, filter?: RunFilter): RunItem[];
  steps(runId: number): StepItem[];
  stats(days: number): RunStats;
  retry(
    runId: number,
    pipelineOf: (pipelineId: string) => Promise<Pipeline>,
    allowedDirs: readonly string[],
  ): Promise<RunResult>;
  undo(
    runIds: readonly number[],
    allowedDirs: readonly string[],
    trash: Trash,
  ): Promise<UndoOutcome[]>;
}
