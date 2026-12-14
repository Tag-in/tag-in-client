export interface RunOptions {
  command: 'run';
  pipelinePath: string;
  allowedDirs: string[];
  databasePath: string;
}

export interface PreviewOptions {
  command: 'preview';
  pipelinePath: string;
  allowedDirs: string[];
  sourcePaths: string[];
}

export interface HistoryOptions {
  command: 'history';
  databasePath: string;
}

export interface UndoOptions {
  command: 'undo';
  runId: number;
  allowedDirs: string[];
  databasePath: string;
}

export interface RetryOptions {
  command: 'retry';
  runId: number;
  pipelinePath: string;
  allowedDirs: string[];
  databasePath: string;
}

export type CliOptions = RunOptions | PreviewOptions | HistoryOptions | UndoOptions | RetryOptions;
