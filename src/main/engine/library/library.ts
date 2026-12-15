import { randomUUID } from 'node:crypto';
import { dirname, join } from 'node:path';
import {
  exportPipeline,
  folderOptions,
  importPipeline,
  numberedName,
} from '../../../shared/pipeline/index.ts';
import type { AuthorizedProgram, CommandOptions } from '../actions/index.ts';
import { parsePipeline, type Pipeline } from '../pipeline/index.ts';
import { ApprovalError, approvalHash, inspectProgram, type Program } from '../program/index.ts';
import { applyRuntime } from '../runtime/index.ts';
import { accessGuide, assertDirectory, writeAtomic } from '../safe-fs/index.ts';
import { commandsOf, usesProgram } from './commands.ts';
import { openJsonEditor } from './json-edit.ts';
import { loadState } from './load.ts';
import { assertNewName, parseJson, toText } from './text.ts';
import {
  mergePreferences,
  resolvePreferences,
  STORED_PREFERENCES,
  type StoredPreferences,
} from './preferences.ts';
import { reduce } from './reducer.ts';
import { buildSnapshot, summarize, summarizePrograms } from './snapshot.ts';
import type {
  ActivePipelines,
  Entry,
  Library,
  LibraryAction,
  LibraryOptions,
  PendingCommand,
  Settings,
} from './types.ts';

export async function openLibrary(options: LibraryOptions): Promise<Library> {
  const {
    dataDir,
    trash,
    onChange,
    activityOf,
    queueOf,
    isPaused,
    notificationProblem,
    monitorError,
  } = options;
  const settingsPath = join(dataDir, 'settings.json');
  const pipelineFolder = join(dataDir, 'pipelines');
  const programsPath = join(dataDir, 'programs.json');

  const preferencesPath = join(dataDir, 'preferences.json');

  let state = await loadState(settingsPath, pipelineFolder, programsPath, preferencesPath);

  applyRuntime(resolvePreferences(state.preferences).execution);

  const earlierFolders = new Map<string, string[]>();
  let version = 0;
  let tail: Promise<unknown> = Promise.resolve();

  function serial<Result>(task: () => Promise<Result>): Promise<Result> {
    const result = tail.then(task);

    tail = result.catch(() => undefined);

    return result;
  }

  function dispatch(action: LibraryAction): void {
    state = reduce(state, action);

    if (action.type === 'preferencesSaved') {
      applyRuntime(resolvePreferences(state.preferences).execution);
    }
  }

  async function nextSnapshot() {
    version += 1;

    const snapshot = await buildSnapshot(state, version);
    const pipelines = snapshot.pipelines.map((summary) => {
      const activity = activityOf?.(summary.id);

      return activity === undefined ? summary : { ...summary, activity };
    });

    const queue = queueOf?.() ?? [];

    const paused = isPaused?.() ?? false;
    const saved = state.entries.map((entry) => entry.pipeline);
    const programs = await summarizePrograms(state.programs, saved);

    return {
      ...snapshot,
      pipelines,
      programs,
      queue,
      paused,
      monitorError,
      notificationProblem: notificationProblem?.(),
    };
  }

  async function active(): Promise<ActivePipelines> {
    const { allowedFolders, enabledPipelines } = state.settings;
    const enabled = state.entries.filter((entry) => enabledPipelines.includes(entry.pipeline.id));
    const pipelines: Pipeline[] = [];

    for (const entry of enabled) {
      const { missingFolders, commandState } = await summarize(entry, state);

      if (missingFolders.length === 0 && commandState === undefined) {
        pipelines.push(entry.pipeline);
      }
    }

    return { pipelines, allowedFolders };
  }

  function foldersWithout(folder: string): string[] {
    return state.settings.allowedFolders.filter((allowed) => allowed !== folder);
  }

  async function stoppedByRemoving(folder: string): Promise<string[]> {
    const settings = { ...state.settings, allowedFolders: foldersWithout(folder) };
    const names: string[] = [];

    for (const entry of state.entries) {
      const before = await summarize(entry, state);
      const after = await summarize(entry, { ...state, settings });
      const isWatching = before.enabled && before.missingFolders.length === 0;

      if (isWatching && after.missingFolders.length > 0) {
        names.push(before.name);
      }
    }

    return names;
  }

  function command(task: () => Promise<void>): Promise<void> {
    return serial(async () => {
      await task();
      await notify();
    });
  }

  function find(id: string): Entry {
    const entry = state.entries.find((candidate) => candidate.pipeline.id === id);

    if (entry === undefined) {
      throw new Error('없는 파이프라인입니다');
    }

    return entry;
  }

  function assertSettingsReadable(): void {
    if (state.settingsError !== undefined) {
      throw new Error(`설정 파일을 읽지 못해 바꿀 수 없습니다: ${state.settingsError}`);
    }
  }

  async function saveSettings(change: Partial<Settings>): Promise<void> {
    assertSettingsReadable();

    const settings = { ...state.settings, ...change };

    await writeAtomic(settingsPath, toText(settings));

    dispatch({ type: 'settingsSaved', settings });
  }

  async function savePrograms(programs: Program[], approvals = state.approvals): Promise<void> {
    if (state.programsError !== undefined) {
      throw new Error(`프로그램 목록을 읽지 못해 바꿀 수 없습니다: ${state.programsError}`);
    }

    await writeAtomic(programsPath, toText({ schemaVersion: 1, programs, approvals }));

    dispatch({ type: 'programsSaved', programs, approvals });
  }

  async function savePreferences(next: StoredPreferences): Promise<void> {
    if (state.preferencesError !== undefined) {
      throw new Error(`화면 설정 파일을 읽지 못해 바꿀 수 없습니다: ${state.preferencesError}`);
    }

    const preferences = STORED_PREFERENCES.parse(next);

    await writeAtomic(preferencesPath, toText(preferences));

    dispatch({ type: 'preferencesSaved', preferences });
  }

  async function notify(): Promise<void> {
    const snapshot = await nextSnapshot();

    onChange?.(snapshot);
  }

  async function currentProgram(programId: string): Promise<Program> {
    const program = state.programs.find((candidate) => candidate.id === programId);

    if (program === undefined) {
      throw new ApprovalError('명령 노드의 프로그램이 등록되어 있지 않습니다');
    }

    const inspected = await inspectProgram(program.path).catch((error: Error) => {
      throw new ApprovalError(`프로그램을 확인할 수 없습니다: ${error.message}`);
    });

    if (inspected.sha256 === program.sha256) {
      return program;
    }

    const updated = { ...program, sha256: inspected.sha256 };

    await savePrograms(state.programs.map((other) => (other === program ? updated : other)));
    await notify();

    return updated;
  }

  async function authorize(options: CommandOptions): Promise<AuthorizedProgram> {
    const program = await currentProgram(options.program);

    if (!state.approvals.includes(approvalHash(program.sha256, options))) {
      throw new ApprovalError(`명령을 승인해야 실행할 수 있습니다: ${program.name}`);
    }

    const searchFolders = new Set(state.programs.map((other) => dirname(other.path)));

    return { path: program.path, searchFolders: [...searchFolders] };
  }

  async function pendingCommands(pipelineId: string): Promise<PendingCommand[]> {
    const pending = new Map<string, PendingCommand>();

    for (const options of commandsOf(find(pipelineId).pipeline)) {
      const program = await currentProgram(options.program);
      const hash = approvalHash(program.sha256, options);

      if (!state.approvals.includes(hash)) {
        pending.set(hash, { hash, program, options });
      }
    }

    return [...pending.values()];
  }

  async function savePipeline(pipeline: Pipeline): Promise<void> {
    const file = join(pipelineFolder, `${pipeline.id}.json`);

    parsePipeline(pipeline);

    await writeAtomic(file, toText(pipeline));

    dispatch({ type: 'pipelineAdded', entry: { file, pipeline } });
  }

  const editor = openJsonEditor({
    settingsPath,
    programsPath,
    earlierFolders,
    current: () => state,
    dispatch,
    find,
    authorize,
  });

  return {
    readJson: (target) => serial(() => editor.read(target)),

    prepareJson: async (target, base, text, pickedFolders) => {
      const plan = () => editor.plan(target, base, text, pickedFolders);
      const { needs } = await serial(plan);

      async function commit(): Promise<string[]> {
        return serial(async () => {
          const again = await plan();

          if (JSON.stringify(again.needs) !== JSON.stringify(needs)) {
            throw new Error('확인하는 사이에 내용이 바뀌었습니다. 다시 저장해 주세요');
          }

          const disabled = await again.write();

          await notify();

          return disabled;
        });
      }

      return { needs, commit };
    },

    snapshot: () => serial(nextSnapshot),

    active: () => serial(active),

    refresh: () => command(async () => undefined),

    create: (name, folder) =>
      command(async () => {
        await assertDirectory(folder);

        const trigger = { id: 'watch', type: 'watch', options: { folder } };
        const node = { ...trigger, position: { x: 0, y: 0 } };

        await savePipeline({
          schemaVersion: 1,
          id: randomUUID(),
          name,
          nodes: [node],
          edges: [],
        });
      }),

    duplicate: (id) =>
      command(async () => {
        const { pipeline } = find(id);

        await savePipeline({ ...pipeline, id: randomUUID(), name: `${pipeline.name} 복사본` });
      }),

    exportText: (id) => serial(async () => toText(exportPipeline(find(id).pipeline))),

    importText: (text) => {
      let name = '';

      return command(async () => {
        const imported = importPipeline(parseJson(text), randomUUID());
        const taken = state.entries.map((entry) => entry.pipeline.name);

        name = numberedName(imported.name, taken);
        assertNewName(name);

        await savePipeline({ ...imported, name });
      }).then(() => name);
    },

    pipelines: () => new Map(state.entries.map(({ pipeline }) => [pipeline.id, pipeline])),

    read: (id) => serial(async () => find(id).pipeline),

    save: (value, pickedFolders) =>
      command(async () => {
        const parsed = parsePipeline(value);
        const { file, pipeline: saved } = find(parsed.id);
        let pipeline = parsed;

        if (parsed.name !== saved.name) {
          pipeline = { ...parsed, name: parsed.name.trim() };
          assertNewName(pipeline.name);
        }

        const earlier = earlierFolders.get(saved.id) ?? [];
        const known = [...earlier, ...folderOptions(saved)];
        const trusted = new Set([...known, ...pickedFolders]);

        earlierFolders.set(saved.id, [...new Set(known)]);
        const unpicked = folderOptions(pipeline).find((folder) => !trusted.has(folder));

        if (unpicked !== undefined) {
          throw new Error(`폴더 선택 창에서 고른 폴더가 아닙니다: ${unpicked}`);
        }

        await writeAtomic(file, toText(pipeline));

        dispatch({ type: 'pipelineUpdated', pipeline });
      }),

    remove: (id) =>
      command(async () => {
        const { file } = find(id);
        const { enabledPipelines } = state.settings;

        if (enabledPipelines.includes(id)) {
          const remaining = enabledPipelines.filter((enabled) => enabled !== id);

          await saveSettings({ enabledPipelines: remaining });
        }

        await trash(file);

        dispatch({ type: 'pipelineRemoved', id });
      }),

    setEnabled: (id, enabled) =>
      command(async () => {
        const entry = find(id);
        const others = state.settings.enabledPipelines.filter((other) => other !== id);

        if (!enabled) {
          await saveSettings({ enabledPipelines: others });

          return;
        }

        const { missingFolders, deniedFolders } = await summarize(entry, state);

        if (deniedFolders.length > 0) {
          throw new Error(
            `폴더를 읽을 권한이 없습니다: ${deniedFolders.join(', ')}. ${accessGuide()}`,
          );
        }

        if (missingFolders.length > 0) {
          throw new Error(`폴더가 없거나 허용 폴더가 아닙니다: ${missingFolders.join(', ')}`);
        }

        for (const options of commandsOf(entry.pipeline)) {
          await authorize(options);
        }

        await saveSettings({ enabledPipelines: [...others, id] });
      }),

    addFolder: (folder) =>
      command(async () => {
        await assertDirectory(folder);

        const { allowedFolders } = state.settings;

        if (!allowedFolders.includes(folder)) {
          await saveSettings({ allowedFolders: [...allowedFolders, folder] });
        }
      }),

    removeFolder: (folder) =>
      command(async () => {
        await saveSettings({ allowedFolders: foldersWithout(folder) });
      }),

    stoppedByRemoving: (folder) => serial(() => stoppedByRemoving(folder)),

    pipelinesUsing: (programId) =>
      serial(async () => {
        const using = state.entries.filter((entry) => usesProgram(entry.pipeline, programId));

        return using.map((entry) => entry.pipeline.name);
      }),

    addProgram: (inspected) =>
      command(async () => {
        const same = state.programs.find((program) => program.path === inspected.path);
        const others = state.programs.filter((program) => program !== same);
        const id = same?.id ?? randomUUID();

        await savePrograms([...others, { ...inspected, id }]);
      }),

    removeProgram: (id) =>
      command(async () => {
        const remaining = state.programs.filter((program) => program.id !== id);

        await savePrograms(remaining);
      }),

    authorize: (options) => serial(() => authorize(options)),

    pendingCommands: (pipelineId) => serial(() => pendingCommands(pipelineId)),

    preferences: () => resolvePreferences(state.preferences),

    changePreferences: (change) =>
      command(async () => {
        const next = mergePreferences(state.preferences, change);

        await savePreferences(next);
      }),

    windowSize: () => {
      const { window: stored } = state.preferences;

      return stored?.rememberSize === true ? stored.size : undefined;
    },

    saveWindowSize: (size) =>
      serial(async () => {
        const { window: stored } = state.preferences;

        if (stored?.rememberSize !== true) {
          return;
        }

        await savePreferences({ ...state.preferences, window: { ...stored, size } });
      }),

    approve: (hashes) =>
      command(async () => {
        const approvals = new Set([...state.approvals, ...hashes]);

        await savePrograms(state.programs, [...approvals]);
      }),
  };
}
