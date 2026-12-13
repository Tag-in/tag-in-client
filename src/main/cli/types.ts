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

export type CliOptions = RunOptions | PreviewOptions;
