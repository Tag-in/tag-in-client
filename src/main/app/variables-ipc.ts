import { join } from 'node:path';
import { ipcMain } from 'electron';
import { z } from 'zod';
import {
  VARIABLES_READ_CHANNEL,
  VARIABLES_RESET_CHANNEL,
  VARIABLES_WRITE_CHANNEL,
} from '../../shared/ipc/index.ts';
import type { Library } from '../engine/library/index.ts';
import {
  createVariableStore,
  readPersistent,
  resetPersistent,
  writePersistent,
} from '../engine/variables/index.ts';
import { handle } from './ipc.ts';

const ID = z.string().min(1);

const NAME = z.string().min(1).max(200);

const JSON_TEXT = z.string().max(2_000_000);

export function registerVariables(library: Library, dataDir: string): void {
  const store = createVariableStore(join(dataDir, 'variables'));

  handle(ipcMain, VARIABLES_READ_CHANNEL, z.tuple([ID]), async (id) => {
    return readPersistent(store, await library.read(id));
  });

  handle(
    ipcMain,
    VARIABLES_WRITE_CHANNEL,
    z.tuple([ID, NAME, JSON_TEXT]),
    async (id, name, json) => {
      await writePersistent(store, await library.read(id), name, json);
    },
  );

  handle(ipcMain, VARIABLES_RESET_CHANNEL, z.tuple([ID, NAME]), async (id, name) => {
    await resetPersistent(store, await library.read(id), name);
  });
}
