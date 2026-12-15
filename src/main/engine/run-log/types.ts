import type { RunFilter } from '../../../shared/ipc/index.ts';

import type { RunStats } from '../../../shared/ipc/index.ts';

export type RunStatus = 'succeeded' | 'failed';

export interface StepStart {
  runId: number;
  nodeId: string;
  operation: string;
  from: string;
}

export interface StepResult {
  to?: string;
  size: number;
  modifiedAt: number;
}

export interface SeenFile {
  key: string;
  size: number;
  modifiedAt: number;
}

export type StoredStatus = RunStatus | 'running' | 'undone';

export interface RunRecord {
  id: number;
  pipelineId: string;
  sourcePath: string;
  status: StoredStatus;
}

export interface RunSummary extends RunRecord {
  startedAt: string;
  currentPath: string;
  isPartlyUndone: boolean;
  runningStep?: string;
  error?: string;
  failedStep?: string;
  isUnchanged: boolean;
}

export type LastRun = Pick<RunSummary, 'status' | 'startedAt'>;

export interface StepRecord {
  id: number;
  runId: number;
  nodeId: string;
  operation: string;
  from: string;
  to?: string;
  size: number;
  modifiedAt: number;
  status: StoredStatus;
  error?: string;
  message?: string;
  stdout?: string;
  stderr?: string;
}

export interface SavedSchedule {
  definition: string;
  nextRun: number;
}

export interface QueuedItem {
  path: string;
  pipeline: string;
}

export interface RunLog {
  saveQueued(pipelineId: string, item: QueuedItem): void;
  queuedItems(pipelineId: string): QueuedItem[];
  dropQueued(pipelineId: string, path: string, seen?: SeenFile): void;
  startRun(pipelineId: string, sourcePath: string, source?: SeenFile): number;
  hasSeenPath(pipelineId: string, key: string): boolean;
  hasSeen(pipelineId: string, file: SeenFile): boolean;
  hasOutputPath(pipelineId: string, key: string): boolean;
  watchedFolder(pipelineId: string): string | undefined;
  saveBaseline(pipelineId: string, folderKey: string, files: readonly SeenFile[]): void;
  forgetWatch(pipelineId: string): void;
  scheduleOf(pipelineId: string): SavedSchedule | undefined;
  saveSchedule(pipelineId: string, schedule: SavedSchedule): void;
  resumeRun(runId: number): void;
  startStep(step: StepStart): number;
  planStep(stepId: number, result: StepResult): void;
  finishStep(stepId: number, result: StepResult): void;
  passStep(stepId: number, operation: string, message?: string): void;
  failStep(stepId: number, error: string): void;
  saveCommandOutput(stepId: number, output: { stdout: string; stderr: string }): void;
  savePreviousDate(stepId: number, modifiedAt: number): void;
  previousDate(stepId: number): number | undefined;
  saveExtracted(stepId: number, values: Readonly<Record<string, string>>): void;
  extractedOf(runId: number): Record<string, string>;
  finishRun(runId: number, status: RunStatus): void;
  recordOutput(pipelineId: string, source: SeenFile, output: SeenFile): void;
  isOutput(pipelineId: string, file: SeenFile): boolean;
  countRunsSince(pipelineId: string, since: Date): number;
  findRun(runId: number): RunRecord | undefined;
  findSummary(runId: number): RunSummary | undefined;
  listRuns(limit: number, filter?: RunFilter): RunSummary[];
  stepsOf(runId: number): StepRecord[];
  lastRun(pipelineId: string): LastRun | undefined;
  markStepUndone(step: StepRecord, restoredPath?: string): void;
  markRunUndone(runId: number): void;
  stats(days: number, now?: Date): RunStats;
  close(): void;
}
