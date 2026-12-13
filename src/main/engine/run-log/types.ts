export type RunStatus = 'succeeded' | 'failed';

export interface StepStart {
  runId: number;
  nodeId: string;
  operation: string;
  from: string;
}

export interface StepResult {
  to: string;
  size: number;
  modifiedAt: number;
}

export interface SeenFile {
  key: string;
  size: number;
  modifiedAt: number;
}

export interface RunLog {
  startRun(pipelineId: string, sourcePath: string, source?: SeenFile): number;
  hasSeen(pipelineId: string, file: SeenFile): boolean;
  watchedFolder(pipelineId: string): string | undefined;
  saveBaseline(pipelineId: string, folderKey: string, files: readonly SeenFile[]): void;
  startStep(step: StepStart): number;
  planStep(stepId: number, result: StepResult): void;
  finishStep(stepId: number, result: StepResult): void;
  failStep(stepId: number, error: string): void;
  finishRun(runId: number, status: RunStatus): void;
  recordOutput(pipelineId: string, source: SeenFile, output: SeenFile): void;
  isOutput(pipelineId: string, file: SeenFile): boolean;
  countRunsSince(pipelineId: string, since: Date): number;
  close(): void;
}
