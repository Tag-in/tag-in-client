import { registerZipPasswords } from '../engine/actions/index.ts';
import { readFile, stat } from 'node:fs/promises';
import { app, BrowserWindow, ipcMain, nativeTheme, safeStorage, shell } from 'electron';
import { z } from 'zod';
import {
  DATA_FOLDER_OPEN_CHANNEL,
  FOLDER_ADD_CHANNEL,
  JSON_READ_CHANNEL,
  JSON_SAVE_CHANNEL,
  FOLDER_REMOVE_CHANNEL,
  ZIP_PASSWORD_CHANNEL,
  NODE_FOLDER_CHOOSE_CHANNEL,
  PIPELINE_ALLOW_FOLDERS_CHANNEL,
  PIPELINE_APPROVE_CHANNEL,
  PIPELINE_CREATE_CHANNEL,
  PIPELINE_DUPLICATE_CHANNEL,
  PIPELINE_EXAMPLE_CHANNEL,
  PIPELINE_EXPORT_CHANNEL,
  PIPELINE_IMPORT_CHANNEL,
  PIPELINE_ENABLE_CHANNEL,
  PIPELINE_CHECK_CHANNEL,
  PIPELINE_PREVIEW_CHANNEL,
  PIPELINE_PREVIEW_FILE_CHANNEL,
  PIPELINE_READ_CHANNEL,
  PIPELINE_REMOVE_CHANNEL,
  PIPELINE_SAVE_CHANNEL,
  PROGRAM_ADD_CHANNEL,
  PROGRAM_REMOVE_CHANNEL,
  LOGIN_ITEM_CHANNEL,
  LOGIN_ITEM_SET_CHANNEL,
  PREFERENCES_CHANGE_CHANNEL,
  SNAPSHOT_CHANGED_CHANNEL,
  SNAPSHOT_CHANNEL,
  START_VIEWS,
  THEME_MODES,
  type Snapshot,
} from '../../shared/ipc/index.ts';
import { DASHBOARD, openLibrary, type Library } from '../engine/library/index.ts';
import { assertAllowed, realpathNative } from '../engine/path-check/index.ts';
import { folderTrigger, PIPELINE_EXAMPLES } from '../../shared/pipeline/index.ts';
import { parsePipeline } from '../engine/pipeline/index.ts';
import { runGate } from '../engine/gate/index.ts';
import { listSources, previewPipeline } from '../engine/preview/index.ts';
import { currentRuntime, RUNTIME } from '../engine/runtime/index.ts';
import { writeAtomic } from '../engine/safe-fs/index.ts';
import { inspectProgram, isInterpreter } from '../engine/program/index.ts';
import {
  chooseExportFile,
  chooseFolder,
  chooseImportFile,
  chooseProgram,
  chooseSample,
  confirmAllowFolders,
  confirmCommands,
  confirmFolderRemoval,
  confirmInterpreter,
  confirmJsonChange,
  confirmProgramRemoval,
  confirmRemoval,
  confirmWatchFolder,
} from './dialogs.ts';
import { registerAgent } from './agent-ipc.ts';
import { createAgentTools } from './agent-tools.ts';
import { handle } from './ipc.ts';
import { readLoginItem, setLoginItem } from './login-item.ts';
import { writeAppLog } from './app-log.ts';
import { openMonitoring, type Monitoring } from './monitoring.ts';
import { registerVariables } from './variables-ipc.ts';
import { registerRuns } from './run-ipc.ts';

const NAME = z.string().trim().min(1).max(100);

const ID = z.string().min(1);

const PIPELINE = z.record(z.string(), z.unknown());

const IMPORT_SIZE_LIMIT = 1_000_000;

const JSON_TARGET = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('pipeline'), id: ID }),
  z.strictObject({ kind: z.literal('broken'), index: z.int().min(0) }),
  z.strictObject({ kind: z.literal('settings') }),
  z.strictObject({ kind: z.literal('programs') }),
]);

const JSON_TEXT = z.string().max(1_000_000);

const PREFERENCES = z
  .strictObject({
    theme: z.enum(THEME_MODES),
    startView: z.enum(START_VIEWS),
    rememberWindowSize: z.boolean(),
    introSeen: z.boolean(),
    dashboard: DASHBOARD,
    execution: RUNTIME.partial(),
  })
  .partial();

export interface Registered {
  monitoring: Monitoring;
  library: Library;
}

function broadcast(snapshot: Snapshot): void {
  for (const window of BrowserWindow.getAllWindows()) {
    window.webContents.send(SNAPSHOT_CHANGED_CHANNEL, snapshot);
  }
}

export async function registerLibrary(): Promise<Registered> {
  const dataDir = app.getPath('userData');
  const monitoring = await openMonitoring(dataDir);
  const library = await openLibrary({
    dataDir,
    trash: (path) => shell.trashItem(path),
    onChange: broadcast,
    activityOf: monitoring.activity,
    queueOf: monitoring.queued,
    isPaused: monitoring.isPaused,
    notificationProblem: monitoring.notificationProblem,
    monitorError: monitoring.error,
  });

  const pickedFolders = new Set<string>();

  nativeTheme.themeSource = library.preferences().theme;

  monitoring.start(library);
  registerRuns(library, monitoring);
  registerVariables(library, dataDir);

  handle(ipcMain, SNAPSHOT_CHANNEL, z.tuple([]), () => {
    monitoring.sync().catch((error: unknown) => console.error(error));

    return library.snapshot();
  });

  async function rememberCurrentSize(): Promise<void> {
    const [window] = BrowserWindow.getAllWindows();

    if (window !== undefined) {
      const { width, height } = window.getNormalBounds();

      await library.saveWindowSize({ width, height });
    }
  }

  async function changePreferences(change: z.infer<typeof PREFERENCES>): Promise<void> {
    await library.changePreferences(change);

    nativeTheme.themeSource = library.preferences().theme;

    if (change.rememberWindowSize === true) {
      await rememberCurrentSize();
    }
  }

  handle(ipcMain, PREFERENCES_CHANGE_CHANNEL, z.tuple([PREFERENCES]), changePreferences);

  handle(ipcMain, LOGIN_ITEM_CHANNEL, z.tuple([]), readLoginItem);

  handle(ipcMain, LOGIN_ITEM_SET_CHANNEL, z.tuple([z.boolean()]), setLoginItem);

  async function allowWatchFolder(folder: string): Promise<boolean> {
    const { allowedFolders } = await library.active();
    const isAllowed = await assertAllowed(folder, allowedFolders).then(
      () => true,
      () => false,
    );

    if (isAllowed) {
      return true;
    }

    const location = await realpathNative(folder);
    const isConfirmed = await confirmWatchFolder(location);

    if (isConfirmed) {
      await library.addFolder(location);
    }

    return isConfirmed;
  }

  async function requestApproval(pipelineId: string): Promise<void> {
    const pending = await library.pendingCommands(pipelineId);

    if (pending.length === 0) {
      return;
    }

    const isConfirmed = await confirmCommands(pending);

    if (isConfirmed) {
      await library.approve(pending.map((command) => command.hash));
    }
  }

  handle(ipcMain, PIPELINE_CREATE_CHANNEL, z.tuple([NAME]), async (name) => {
    const folder = await chooseFolder('감시할 폴더 선택');

    if (folder === undefined) {
      return false;
    }

    const isAllowed = await allowWatchFolder(folder);

    if (!isAllowed) {
      return false;
    }

    await library.create(name, folder);
    await monitoring.sync();

    return true;
  });

  handle(ipcMain, PIPELINE_DUPLICATE_CHANNEL, z.tuple([ID]), (id) => library.duplicate(id));

  handle(ipcMain, PIPELINE_EXPORT_CHANNEL, z.tuple([ID]), async (id) => {
    const { name } = await library.read(id);
    const file = await chooseExportFile(name);

    if (file === undefined) {
      return false;
    }

    const text = await library.exportText(id);

    await writeAtomic(file, text);

    return true;
  });

  handle(ipcMain, PIPELINE_EXAMPLE_CHANNEL, z.tuple([ID]), async (key) => {
    const found = PIPELINE_EXAMPLES.find((candidate) => candidate.key === key);

    if (found === undefined) {
      throw new Error('모르는 예시입니다');
    }

    await library.importText(JSON.stringify(found.pipeline));
  });

  handle(ipcMain, PIPELINE_IMPORT_CHANNEL, z.tuple([]), async () => {
    const file = await chooseImportFile();

    if (file === undefined) {
      return false;
    }

    const { size } = await stat(file);

    if (size > IMPORT_SIZE_LIMIT) {
      throw new Error('파일이 너무 큽니다');
    }

    const text = await readFile(file, 'utf8');

    await library.importText(text);

    return true;
  });

  handle(ipcMain, PIPELINE_READ_CHANNEL, z.tuple([ID]), (id) => library.read(id));

  handle(ipcMain, PIPELINE_CHECK_CHANNEL, z.tuple([PIPELINE]), async (value) => {
    const pipeline = parsePipeline(value);
    const { allowedFolders } = await library.active();

    const catalog = new Map(library.pipelines());
    catalog.set(pipeline.id, pipeline);

    return runGate(pipeline, allowedFolders, currentRuntime(), catalog);
  });

  handle(
    ipcMain,
    PIPELINE_SAVE_CHANNEL,
    z.tuple([PIPELINE, z.boolean()]),
    async (pipeline, isForced) => {
      await library.save(pipeline, pickedFolders);

      if (isForced) {
        const { id, name } = parsePipeline(pipeline);

        await writeAppLog(dataDir, 'forced-save', `${name} (${id})`).catch((error: unknown) =>
          console.error(error),
        );
      }

      await requestApproval(parsePipeline(pipeline).id).catch((error: unknown) =>
        console.error(error),
      );
      await monitoring.sync();
    },
  );

  handle(ipcMain, PIPELINE_APPROVE_CHANNEL, z.tuple([ID]), async (id) => {
    await requestApproval(id);
    await monitoring.sync();
  });

  async function allowPipelineFolders(id: string): Promise<boolean> {
    const { pipelines } = await library.snapshot();
    const summary = pipelines.find((pipeline) => pipeline.id === id);
    const folders = summary?.unallowedFolders ?? [];

    if (folders.length === 0) {
      return true;
    }

    const isConfirmed = await confirmAllowFolders(folders);

    if (!isConfirmed) {
      return false;
    }

    for (const folder of folders) {
      const location = await realpathNative(folder);

      await library.addFolder(location);
    }

    await monitoring.sync();

    return true;
  }

  handle(ipcMain, PIPELINE_ALLOW_FOLDERS_CHANNEL, z.tuple([ID]), async (id) => {
    await allowPipelineFolders(id);
  });

  handle(ipcMain, PIPELINE_PREVIEW_CHANNEL, z.tuple([PIPELINE]), async (value) => {
    const pipeline = parsePipeline(value);
    const { allowedFolders } = await library.active();
    const sources = await listSources(pipeline, allowedFolders);
    const shown = sources.slice(0, currentRuntime().previewLimit);
    const catalog = new Map(library.pipelines());
    catalog.set(pipeline.id, pipeline);

    const files = await previewPipeline(pipeline, shown, allowedFolders, undefined, catalog);

    return { total: sources.length, files };
  });

  handle(ipcMain, PIPELINE_PREVIEW_FILE_CHANNEL, z.tuple([PIPELINE]), async (value) => {
    const pipeline = parsePipeline(value);
    const { allowedFolders } = await library.active();
    const trigger = folderTrigger(pipeline);
    const file = await chooseSample(trigger?.options.folder as string | undefined);

    if (file === undefined) {
      return undefined;
    }

    await assertAllowed(file, allowedFolders);

    const catalog = new Map(library.pipelines());
    catalog.set(pipeline.id, pipeline);

    const files = await previewPipeline(pipeline, [file], allowedFolders, undefined, catalog);

    return { total: 1, files };
  });

  registerZipPasswords(async (encrypted) => {
    const decrypted = await safeStorage.decryptStringAsync(encrypted);

    return decrypted.result;
  });

  handle(
    ipcMain,
    ZIP_PASSWORD_CHANNEL,
    z.tuple([z.string().min(1).max(1024)]),
    async (password) => {
      if (!(await safeStorage.isAsyncEncryptionAvailable())) {
        throw new Error('운영체제 보안 저장소를 사용할 수 없습니다');
      }

      const encrypted = await safeStorage.encryptStringAsync(password);

      return 'os:' + encrypted.toString('base64');
    },
  );

  handle(ipcMain, NODE_FOLDER_CHOOSE_CHANNEL, z.tuple([]), async () => {
    const folder = await chooseFolder('폴더 선택');

    if (folder !== undefined) {
      pickedFolders.add(folder);
    }

    return folder;
  });

  async function removePipeline(id: string): Promise<boolean> {
    const { pipelines } = await library.snapshot();
    const target = pipelines.find((pipeline) => pipeline.id === id);

    if (target === undefined) {
      throw new Error('없는 파이프라인입니다');
    }

    const confirmed = await confirmRemoval(target.name);

    if (confirmed) {
      await library.remove(id);
      await monitoring.disable(id);
    }

    return confirmed;
  }

  handle(ipcMain, PIPELINE_REMOVE_CHANNEL, z.tuple([ID]), async (id) => {
    await removePipeline(id);
  });

  async function setPipelineEnabled(id: string, enabled: boolean): Promise<void> {
    await library.setEnabled(id, enabled);

    if (!enabled) {
      await monitoring.disable(id);
    }

    await monitoring.sync();
  }

  handle(ipcMain, PIPELINE_ENABLE_CHANNEL, z.tuple([ID, z.boolean()]), setPipelineEnabled);

  handle(ipcMain, JSON_READ_CHANNEL, z.tuple([JSON_TARGET]), (target) => library.readJson(target));

  handle(
    ipcMain,
    JSON_SAVE_CHANNEL,
    z.tuple([JSON_TARGET, JSON_TEXT, JSON_TEXT]),
    async (target, base, text) => {
      const { needs, commit } = await library.prepareJson(target, base, text, pickedFolders);
      const asks = [needs.folders, needs.enabled, needs.programs].some((list) => list.length > 0);

      if (asks && !(await confirmJsonChange(needs))) {
        return false;
      }

      const disabled = await commit();

      for (const id of disabled) {
        await monitoring.disable(id);
      }

      if (target.kind === 'pipeline' || target.kind === 'broken') {
        const { id } = parsePipeline(JSON.parse(text));

        await requestApproval(id).catch((error: unknown) => console.error(error));
      }

      await monitoring.sync();

      return true;
    },
  );

  handle(ipcMain, DATA_FOLDER_OPEN_CHANNEL, z.tuple([]), async () => {
    const problem = await shell.openPath(dataDir);

    if (problem !== '') {
      throw new Error(`데이터 폴더를 열지 못했습니다: ${problem}`);
    }
  });

  handle(ipcMain, FOLDER_ADD_CHANNEL, z.tuple([]), async () => {
    const folder = await chooseFolder('허용할 폴더 선택');

    if (folder !== undefined) {
      await library.addFolder(folder);
      await monitoring.sync();
    }
  });

  handle(ipcMain, FOLDER_REMOVE_CHANNEL, z.tuple([z.string().min(1)]), async (folder) => {
    const stopped = await library.stoppedByRemoving(folder);

    if (stopped.length > 0) {
      const isConfirmed = await confirmFolderRemoval(folder, stopped);

      if (!isConfirmed) {
        return;
      }
    }

    await library.removeFolder(folder);
    await monitoring.sync();
  });

  handle(ipcMain, PROGRAM_ADD_CHANNEL, z.tuple([]), async () => {
    const path = await chooseProgram();

    if (path === undefined) {
      return;
    }

    const program = await inspectProgram(path);
    const needsConfirmation = await isInterpreter(path);

    if (needsConfirmation && !(await confirmInterpreter(path))) {
      return;
    }

    await library.addProgram(program);
    await monitoring.sync();
  });

  handle(ipcMain, PROGRAM_REMOVE_CHANNEL, z.tuple([ID]), async (id) => {
    const using = await library.pipelinesUsing(id);

    if (using.length > 0 && !(await confirmProgramRemoval(using))) {
      return;
    }

    await library.removeProgram(id);
    await monitoring.sync();
  });

  const tools = createAgentTools({
    library,
    monitoring,
    pickedFolders,
    requestApproval,
    allowPipelineFolders,
    removePipeline,
    setPipelineEnabled,
    changePreferences,
  });

  await registerAgent(dataDir, tools, async (id) => {
    const { pipelines } = await library.snapshot();

    return pipelines.find((pipeline) => pipeline.id === id)?.name;
  });

  return { monitoring, library };
}
