import { ipcMain, shell } from 'electron';
import { z } from 'zod';
import {
  QUEUE_CANCEL_CHANNEL,
  RUN_LIST_CHANNEL,
  RUN_RETRY_CHANNEL,
  RUN_STEPS_CHANNEL,
  RUN_UNDO_CHANNEL,
} from '../../shared/ipc/index.ts';
import type { Library } from '../engine/library/index.ts';
import { confirmUndo } from './dialogs.ts';
import { handle } from './ipc.ts';
import type { Monitoring } from './monitoring.ts';

const NUMBER_ID = z.number().int().positive();

const LIMIT = z.number().int().min(1).max(10_000);

export function registerRuns(library: Library, monitoring: Monitoring): void {
  handle(ipcMain, RUN_LIST_CHANNEL, z.tuple([LIMIT]), (limit) => monitoring.runs().history(limit));

  handle(ipcMain, RUN_STEPS_CHANNEL, z.tuple([NUMBER_ID]), (runId) =>
    monitoring.runs().steps(runId),
  );

  handle(ipcMain, QUEUE_CANCEL_CHANNEL, z.tuple([NUMBER_ID]), (jobId) =>
    monitoring.runs().cancel(jobId),
  );

  handle(ipcMain, RUN_RETRY_CHANNEL, z.tuple([NUMBER_ID]), async (runId) => {
    const { allowedFolders } = await library.active();
    const { status, error } = await monitoring.runs().retry(runId, library.read, allowedFolders);

    if (status === 'failed') {
      throw new Error(`재시도에 실패했습니다: ${error}`);
    }
  });

  const runIds = z.array(NUMBER_ID).min(1).max(10_000);

  handle(ipcMain, RUN_UNDO_CHANNEL, z.tuple([runIds]), async (ids) => {
    const confirmed = await confirmUndo(ids.length);

    if (!confirmed) {
      return [];
    }

    const { allowedFolders } = await library.active();

    return monitoring.runs().undo(ids, allowedFolders, (path) => shell.trashItem(path));
  });
}
