import type { Pipeline } from '../pipeline/index.ts';

export interface PreviewStep {
  operation: string;
  to: string;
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
}

export interface PipelineSummary {
  id: string;
  name: string;
  watchFolder: string;
  enabled: boolean;
  missingFolders: string[];
  activity?: Activity;
}

export interface Snapshot {
  version: number;
  pipelines: PipelineSummary[];
  brokenFiles: { file: string; reason: string }[];
  allowedFolders: string[];
  settingsError?: string;
  monitorError?: string;
}

export interface TagInApi {
  appInfo(): Promise<AppInfo>;
  snapshot(): Promise<Snapshot>;
  onSnapshot(listener: (snapshot: Snapshot) => void): void;
  createPipeline(name: string): Promise<void>;
  duplicatePipeline(id: string): Promise<void>;
  readPipeline(id: string): Promise<Pipeline>;
  savePipeline(pipeline: Pipeline): Promise<void>;
  previewPipeline(pipeline: Pipeline): Promise<PreviewResult>;
  chooseNodeFolder(): Promise<string | undefined>;
  removePipeline(id: string): Promise<void>;
  setPipelineEnabled(id: string, enabled: boolean): Promise<void>;
  addFolder(): Promise<void>;
  removeFolder(folder: string): Promise<void>;
}
