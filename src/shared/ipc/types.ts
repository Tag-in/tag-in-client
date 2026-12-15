import type { AgentSettingsChange, AgentState } from '../agent/index.ts';
import type { DashboardCard, SavedCard } from '../dashboard/index.ts';
import type { Pipeline } from '../pipeline/index.ts';
import type { RuntimeSettings } from '../runtime/index.ts';

export interface PreviewStep {
  operation: string;
  to: string;
  arguments?: string[];
  message?: string;
  failedNodeId?: string;
}

export interface FilePreview {
  source: string;
  steps: PreviewStep[];
  error?: string;
  failedNodeId?: string;
  reachedLimit?: boolean;
  iterations?: number;
  changed?: boolean;
  collided?: boolean;
}

export interface PreviewResult {
  total: number;
  files: FilePreview[];
}

export interface GateFinding {
  level: 'block' | 'warn';
  nodeId?: string;
  message: string;
}

export interface GateResult {
  findings: GateFinding[];
  tested: number;
  maxIterationsObserved?: number;
}

export type JsonTarget =
  | { kind: 'pipeline'; id: string }
  | { kind: 'broken'; index: number }
  | { kind: 'settings' }
  | { kind: 'programs' };

export interface AppInfo {
  platform: string;
  appVersion: string;
  electronVersion: string;
  nodeVersion: string;
  sqliteVersion: string;
}

export const THEME_MODES = ['system', 'light', 'dark'] as const;

export type ThemeMode = (typeof THEME_MODES)[number];

export const START_VIEWS = ['dashboard', 'pipelines', 'history', 'settings'] as const;

export type StartView = (typeof START_VIEWS)[number];

export interface Preferences {
  theme: ThemeMode;
  startView: StartView;
  rememberWindowSize: boolean;
  introSeen: boolean;
  dashboard: DashboardCard[];
  execution: RuntimeSettings;
}

export type PreferencesChange = Partial<
  Omit<Preferences, 'dashboard' | 'execution'> & {
    dashboard: SavedCard[];
    execution: Partial<RuntimeSettings>;
  }
>;

export interface LoginItem {
  available: boolean;
  enabled: boolean;
}

export interface Activity {
  waiting: number;
  running: boolean;
  problem?: string;
  nextRun?: number;
  lastRun?: Pick<RunItem, 'status' | 'startedAt'>;
}

export interface PipelineSummary {
  id: string;
  name: string;
  watchFolder: string;
  enabled: boolean;
  nodeTypes: string[];
  parameters?: Record<string, import('../pipeline/index.ts').VariableKind>;
  missingFolders: string[];
  deniedFolders: string[];
  unallowedFolders: string[];
  commandState?: 'program' | 'approval';
  activity?: Activity;
}

export interface QueuedJob {
  id: number;
  pipelineId: string;
  path: string;
  status: 'waiting' | 'running';
  startedAt?: number;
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
  error?: string;
  failedStep?: string;
  isUnchanged: boolean;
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
  message?: string;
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
  useCount: number;
}

export interface Snapshot {
  queue: QueuedJob[];
  version: number;
  pipelines: PipelineSummary[];
  brokenFiles: { file: string; reason: string }[];
  allowedFolders: string[];
  deniedFolders: string[];
  missingAllowedFolders: string[];
  folderUses: Record<string, number>;
  accessGuide: string;
  settingsError?: string;
  programs: ProgramSummary[];
  programsError?: string;
  monitorError?: string;
  notificationProblem?: string;
  paused?: boolean;
  preferences: Preferences;
  preferencesError?: string;
}

export interface TagInApi {
  appInfo(): Promise<AppInfo>;
  snapshot(): Promise<Snapshot>;
  onSnapshot(listener: (snapshot: Snapshot) => void): void;
  createPipeline(name: string): Promise<boolean>;
  duplicatePipeline(id: string): Promise<void>;
  createExamplePipeline(key: string): Promise<void>;
  exportPipeline(id: string): Promise<boolean>;
  importPipeline(): Promise<boolean>;
  readPipeline(id: string): Promise<Pipeline>;
  readVariables(pipelineId: string): Promise<Record<string, string>>;
  writeVariable(pipelineId: string, name: string, json: string): Promise<void>;
  resetVariable(pipelineId: string, name: string): Promise<void>;
  savePipeline(pipeline: Pipeline, isForced: boolean): Promise<void>;
  checkPipeline(pipeline: Pipeline): Promise<GateResult>;
  previewPipeline(pipeline: Pipeline): Promise<PreviewResult>;
  previewPipelineFile(pipeline: Pipeline): Promise<PreviewResult | undefined>;
  protectZipPassword(password: string): Promise<string>;
  chooseNodeFolder(): Promise<string | undefined>;
  removePipeline(id: string): Promise<void>;
  setPipelineEnabled(id: string, enabled: boolean): Promise<void>;
  approvePipeline(id: string): Promise<void>;
  allowPipelineFolders(id: string): Promise<void>;
  readJson(target: JsonTarget): Promise<string>;
  saveJson(target: JsonTarget, base: string, text: string): Promise<boolean>;
  openDataFolder(): Promise<void>;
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
  changePreferences(change: PreferencesChange): Promise<void>;
  loginItem(): Promise<LoginItem>;
  setLoginItem(enabled: boolean): Promise<LoginItem>;
  agentState(): Promise<AgentState>;
  onAgentState(listener: (state: AgentState) => void): void;
  sendToAgent(text: string, pipelineId?: string): Promise<void>;
  stopAgent(): Promise<void>;
  resetAgent(): Promise<void>;
  configureAgent(change: AgentSettingsChange): Promise<void>;
  agentModels(): Promise<string[]>;
}
