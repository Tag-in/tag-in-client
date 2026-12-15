import type { Pipeline } from '../types.ts';

export type CheckLevel = 'block' | 'warn';

export interface Finding {
  nodeId?: string;
  message: string;
}

export interface CheckResult extends Finding {
  id: string;
  level: CheckLevel;
}

export interface CheckContext {
  pipelines?: ReadonlyMap<string, Pipeline>;
  programIds: ReadonlySet<unknown>;
}

export interface PipelineCheck {
  id: string;
  level: CheckLevel;
  run: (pipeline: Pipeline, context: CheckContext) => Finding[];
}
