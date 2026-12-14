import { app, BrowserWindow, ipcMain, shell } from 'electron';
import { z } from 'zod';
import {
  FOLDER_ADD_CHANNEL,
  FOLDER_REMOVE_CHANNEL,
  PIPELINE_CREATE_CHANNEL,
  PIPELINE_DUPLICATE_CHANNEL,
  PIPELINE_ENABLE_CHANNEL,
  PIPELINE_REMOVE_CHANNEL,
  SNAPSHOT_CHANGED_CHANNEL,
  SNAPSHOT_CHANNEL,
  type Snapshot,
} from '../../shared/ipc/index.ts';
import { openLibrary } from '../engine/library/index.ts';
import { chooseFolder, confirmRemoval } from './dialogs.ts';
import { handle } from './ipc.ts';

const NAME = z.string().trim().min(1).max(100);

const ID = z.string().min(1);

function broadcast(snapshot: Snapshot): void {
  for (const window of BrowserWindow.getAllWindows()) {
    window.webContents.send(SNAPSHOT_CHANGED_CHANNEL, snapshot);
  }
}

export async function registerLibrary(): Promise<void> {
  const library = await openLibrary({
    dataDir: app.getPath('userData'),
    trash: (path) => shell.trashItem(path),
    onChange: broadcast,
  });

  handle(ipcMain, SNAPSHOT_CHANNEL, z.tuple([]), () => library.snapshot());

  handle(ipcMain, PIPELINE_CREATE_CHANNEL, z.tuple([NAME]), async (name) => {
    const folder = await chooseFolder('감시할 폴더 선택');

    if (folder !== undefined) {
      await library.create(name, folder);
    }
  });

  handle(ipcMain, PIPELINE_DUPLICATE_CHANNEL, z.tuple([ID]), (id) => library.duplicate(id));

  handle(ipcMain, PIPELINE_REMOVE_CHANNEL, z.tuple([ID]), async (id) => {
    const { pipelines } = await library.snapshot();
    const target = pipelines.find((pipeline) => pipeline.id === id);

    if (target === undefined) {
      throw new Error('없는 파이프라인입니다');
    }

    const confirmed = await confirmRemoval(target.name);

    if (confirmed) {
      await library.remove(id);
    }
  });

  handle(ipcMain, PIPELINE_ENABLE_CHANNEL, z.tuple([ID, z.boolean()]), (id, enabled) =>
    library.setEnabled(id, enabled),
  );

  handle(ipcMain, FOLDER_ADD_CHANNEL, z.tuple([]), async () => {
    const folder = await chooseFolder('허용할 폴더 선택');

    if (folder !== undefined) {
      await library.addFolder(folder);
    }
  });

  handle(ipcMain, FOLDER_REMOVE_CHANNEL, z.tuple([z.string().min(1)]), (folder) =>
    library.removeFolder(folder),
  );
}
