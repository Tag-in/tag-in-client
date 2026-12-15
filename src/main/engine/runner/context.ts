import type { CommandHost } from '../actions/index.ts';
import type { Pipeline, PipelineNode } from '../pipeline/index.ts';
import type { RunLog } from '../run-log/index.ts';
import type { Trash } from '../safe-fs/index.ts';
import type { RunScope } from '../variables/index.ts';
import type { RunControl } from './types.ts';

export interface RunContext {
  pipeline: Pipeline;
  runId: number;
  sourcePath: string;
  watchFolder: string;
  outputPipelineId: string;
  allowedDirs: readonly string[];
  log: RunLog;
  trash: Trash;
  commands: CommandHost;
  control: RunControl;
  extracted: Record<string, string>;
  scope: RunScope;
}

export interface StepOutcome {
  next: PipelineNode | undefined;
  path: string;
  files?: string[];
  port?: string;
}
