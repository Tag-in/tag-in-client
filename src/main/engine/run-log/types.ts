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

export interface RunLog {
  startRun(pipelineId: string, sourcePath: string): number;
  startStep(step: StepStart): number;
  finishStep(stepId: number, result: StepResult): void;
  failStep(stepId: number, error: string): void;
  finishRun(runId: number, status: RunStatus): void;
  close(): void;
}
