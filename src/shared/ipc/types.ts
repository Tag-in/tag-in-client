import type { Pipeline } from '../pipeline/index.ts';

export interface PreviewStep {
  operation: string;
  to: string;
  arguments?: string[];
}

export interface FilePreview {
  source: string;
  steps: PreviewStep[];
  error?: string;
}

export interface PreviewResult {
  total: number;
  files: FilePreview[];
}

export interface AppInfo {
  platform: string;
  electronVersion: string;
  nodeVersion: string;
  sqliteVersion: string;
}

export interface Activity {
  waiting: number;
  running: boolean;
  problem?: string;
  lastRun?: Pick<RunItem, 'status' | 'startedAt'>;
}

export interface PipelineSummary {
  id: string;
  name: string;
  watchFolder: string;
  enabled: boolean;
  nodeTypes: string[];
  missingFolders: string[];
  commandState?: 'program' | 'approval';
  activity?: Activity;
}

export interface QueuedJob {
  id: number;
  pipelineId: string;
  path: string;
  status: 'waiting' | 'running';
}

export interface RunItem {
  id: number;
  pipelineId: string;
  sourcePath: string;
  currentPath: string;
  status: 'running' | 'succeeded' | 'failed' | 'undone';
  startedAt: string;
  isPartlyUndone: boolean;
  runningStep?: string;
}

export interface RunFilter {
  id?: number;
  name?: string;
  status?: RunItem['status'];
  pipelineId?: string;
  since?: string;
  until?: string;
}

export type StatusCounts = Record<RunItem['status'], number>;

export interface RunStats {
  current: StatusCounts;
  previous: StatusCounts;
  bytes: number;
  daily: (StatusCounts & { day: string })[];
  hours: number[];
  pipelines: (StatusCounts & { pipelineId: string })[];
  extensions: { name: string; count: number }[];
  operations: { operation: string; count: number }[];
}

export type StatsDays = 7 | 30 | 90;

export interface StepItem {
  id: number;
  operation: string;
  from: string;
  to?: string;
  size: number;
  status: 'running' | 'succeeded' | 'failed' | 'undone';
  error?: string;
  stdout?: string;
  stderr?: string;
}

export interface UndoOutcome {
  runId: number;
  notices: string[];
  error?: string;
}

export type RunTarget = 'file' | 'folder';

export interface ProgramSummary {
  id: string;
  name: string;
  path: string;
  isInterpreter: boolean;
}

export interface Snapshot {
  queue: QueuedJob[];
  version: number;
  pipelines: PipelineSummary[];
  brokenFiles: { file: string; reason: string }[];
  allowedFolders: string[];
  settingsError?: string;
  programs: ProgramSummary[];
  programsError?: string;
  monitorError?: string;
  paused?: boolean;
}

export interface TagInApi {
  appInfo(): Promise<AppInfo>;
  snapshot(): Promise<Snapshot>;
  onSnapshot(listener: (snapshot: Snapshot) => void): void;
  createPipeline(name: string): Promise<boolean>;
  duplicatePipeline(id: string): Promise<void>;
  readPipeline(id: string): Promise<Pipeline>;
  savePipeline(pipeline: Pipeline): Promise<void>;
  previewPipeline(pipeline: Pipeline): Promise<PreviewResult>;
  chooseNodeFolder(): Promise<string | undefined>;
  removePipeline(id: string): Promise<void>;
  setPipelineEnabled(id: string, enabled: boolean): Promise<void>;
  approvePipeline(id: string): Promise<void>;
  addFolder(): Promise<void>;
  removeFolder(folder: string): Promise<void>;
  addProgram(): Promise<void>;
  removeProgram(id: string): Promise<void>;
  listRuns(limit: number, filter: RunFilter): Promise<RunItem[]>;
  runSteps(runId: number): Promise<StepItem[]>;
  runStats(days: StatsDays): Promise<RunStats>;
  setPaused(paused: boolean): Promise<void>;
  runFiles(pipelineId: string, files: File[]): Promise<void>;
  chooseAndRun(pipelineId: string, kind: RunTarget): Promise<void>;
  cancelQueued(jobId: number): Promise<void>;
  cancelWaiting(jobIds: number[]): Promise<void>;
  cancelRun(runId: number): Promise<void>;
  retryRun(runId: number): Promise<void>;
  undoRuns(runIds: number[]): Promise<UndoOutcome[] | undefined>;
  revealRun(runId: number): Promise<void>;
}
