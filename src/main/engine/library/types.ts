import type {
  Activity,
  JsonTarget,
  Preferences,
  PreferencesChange,
  QueuedJob,
  Snapshot,
} from '../../../shared/ipc/index.ts';
import type { AuthorizedProgram, CommandOptions } from '../actions/index.ts';
import type { Pipeline } from '../pipeline/index.ts';
import type { InspectedProgram, Program } from '../program/index.ts';
import type { Trash } from '../safe-fs/index.ts';
import type { StoredPreferences, WindowSize } from './preferences.ts';

export interface Settings {
  schemaVersion: 1;
  allowedFolders: string[];
  enabledPipelines: string[];
}

export interface Entry {
  file: string;
  pipeline: Pipeline;
}

export interface BrokenFile {
  file: string;
  reason: string;
}

export interface LibraryState {
  entries: Entry[];
  brokenFiles: BrokenFile[];
  settings: Settings;
  settingsError?: string;
  programs: Program[];
  approvals: string[];
  programsError?: string;
  preferences: StoredPreferences;
  preferencesError?: string;
}

export type LibraryAction =
  | { type: 'pipelineAdded'; entry: Entry }
  | { type: 'pipelineUpdated'; pipeline: Pipeline }
  | { type: 'pipelineRemoved'; id: string }
  | { type: 'settingsSaved'; settings: Settings }
  | { type: 'preferencesSaved'; preferences: StoredPreferences }
  | { type: 'programsSaved'; programs: Program[]; approvals: string[] }
  | { type: 'brokenFixed'; entry: Entry };

export interface LibraryOptions {
  dataDir: string;
  trash: Trash;
  onChange?: (snapshot: Snapshot) => void;
  activityOf?: (pipelineId: string) => Activity | undefined;
  queueOf?: () => QueuedJob[];
  isPaused?: () => boolean;
  notificationProblem?: () => string | undefined;
  monitorError?: string;
}

export interface PendingCommand {
  hash: string;
  program: Program;
  options: CommandOptions;
}

export interface ActivePipelines {
  pipelines: Pipeline[];
  allowedFolders: string[];
}

export interface JsonNeeds {
  folders: { written: string; actual: string }[];
  enabled: string[];
  programs: { path: string; isInterpreter: boolean }[];
}

export interface JsonPlan {
  needs: JsonNeeds;
  write(): Promise<string[]>;
}

export interface PreparedJson {
  needs: JsonNeeds;
  commit(): Promise<string[]>;
}

export interface Library {
  readJson(target: JsonTarget): Promise<string>;
  prepareJson(
    target: JsonTarget,
    base: string,
    text: string,
    pickedFolders: ReadonlySet<string>,
  ): Promise<PreparedJson>;
  snapshot(): Promise<Snapshot>;
  active(): Promise<ActivePipelines>;
  refresh(): Promise<void>;
  create(name: string, folder: string): Promise<void>;
  duplicate(id: string): Promise<void>;
  exportText(id: string): Promise<string>;
  importText(text: string): Promise<string>;
  pipelines(): ReadonlyMap<string, Pipeline>;
  read(id: string): Promise<Pipeline>;
  save(pipeline: unknown, pickedFolders: ReadonlySet<string>): Promise<void>;
  remove(id: string): Promise<void>;
  setEnabled(id: string, enabled: boolean): Promise<void>;
  addFolder(folder: string): Promise<void>;
  removeFolder(folder: string): Promise<void>;
  stoppedByRemoving(folder: string): Promise<string[]>;
  pipelinesUsing(programId: string): Promise<string[]>;
  addProgram(program: InspectedProgram): Promise<void>;
  removeProgram(id: string): Promise<void>;
  authorize(options: CommandOptions): Promise<AuthorizedProgram>;
  pendingCommands(pipelineId: string): Promise<PendingCommand[]>;
  approve(hashes: readonly string[]): Promise<void>;
  preferences(): Preferences;
  changePreferences(change: PreferencesChange): Promise<void>;
  windowSize(): WindowSize | undefined;
  saveWindowSize(size: WindowSize): Promise<void>;
}
