import { ipcMain, shell } from 'electron';
import { z } from 'zod';
import {
  QUEUE_CANCEL_CHANNEL,
  QUEUE_CANCEL_WAITING_CHANNEL,
  RUN_CANCEL_CHANNEL,
  RUN_CHOOSE_CHANNEL,
  RUN_FILES_CHANNEL,
  RUN_LIST_CHANNEL,
  RUN_RETRY_CHANNEL,
  RUN_STATS_CHANNEL,
  MONITOR_PAUSE_CHANNEL,
  RUN_STEPS_CHANNEL,
  RUN_UNDO_CHANNEL,
  RUN_REVEAL_CHANNEL,
} from '../../shared/ipc/index.ts';
import { NUMBER_RANGES } from '../../shared/runtime/index.ts';
import type { Library } from '../engine/library/index.ts';
import { CANCELLED } from '../engine/runner/index.ts';
import { chooseRunTargets, confirmUndo } from './dialogs.ts';
import { handle } from './ipc.ts';
import { runManually } from './manual-run.ts';
import type { Monitoring } from './monitoring.ts';

const NUMBER_ID = z.number().int().positive();

const PIPELINE_ID = z.string().min(1);

const PATHS = z.array(z.string().min(1)).min(1).max(NUMBER_RANGES.runLimit.max);

const TARGET = z.enum(['file', 'folder']);

const LIMIT = z.number().int().min(1).max(10_000);

const FILTER = z
  .object({
    id: NUMBER_ID,
    name: z.string().max(255),
    status: z.enum(['running', 'succeeded', 'failed', 'undone']),
    pipelineId: PIPELINE_ID,
    since: z.string().datetime(),
    until: z.string().datetime(),
  })
  .partial();

export function registerRuns(library: Library, monitoring: Monitoring): void {
  handle(ipcMain, RUN_LIST_CHANNEL, z.tuple([LIMIT, FILTER]), (limit, filter) =>
    monitoring.runs().history(limit, filter),
  );

  handle(ipcMain, RUN_STEPS_CHANNEL, z.tuple([NUMBER_ID]), (runId) =>
    monitoring.runs().steps(runId),
  );

  handle(ipcMain, RUN_STATS_CHANNEL, z.tuple([z.literal([7, 30, 90])]), (days) =>
    monitoring.runs().stats(days),
  );

  handle(ipcMain, MONITOR_PAUSE_CHANNEL, z.tuple([z.boolean()]), (paused) =>
    monitoring.setPaused(paused),
  );

  handle(ipcMain, RUN_FILES_CHANNEL, z.tuple([PIPELINE_ID, PATHS]), (pipelineId, paths) =>
    runManually(library, monitoring, pipelineId, paths),
  );

  handle(ipcMain, RUN_CHOOSE_CHANNEL, z.tuple([PIPELINE_ID, TARGET]), async (pipelineId, kind) => {
    const paths = await chooseRunTargets(kind);

    if (paths.length > 0) {
      await runManually(library, monitoring, pipelineId, paths);
    }
  });

  handle(ipcMain, QUEUE_CANCEL_CHANNEL, z.tuple([NUMBER_ID]), (jobId) =>
    monitoring.runs().cancel(jobId),
  );

  const jobIds = z.array(NUMBER_ID).min(1).max(100_000);

  handle(ipcMain, QUEUE_CANCEL_WAITING_CHANNEL, z.tuple([jobIds]), (ids) =>
    monitoring.runs().cancelWaiting(ids),
  );

  handle(ipcMain, RUN_CANCEL_CHANNEL, z.tuple([NUMBER_ID]), (runId) =>
    monitoring.runs().cancelRun(runId),
  );

  handle(ipcMain, RUN_RETRY_CHANNEL, z.tuple([NUMBER_ID]), async (runId) => {
    const { allowedFolders } = await library.active();
    const { status, error } = await monitoring.runs().retry(runId, library.read, allowedFolders);

    if (status === 'failed' && error !== CANCELLED) {
      throw new Error(`재시도에 실패했습니다: ${error}`);
    }
  });

  const runIds = z.array(NUMBER_ID).min(1).max(10_000);

  handle(ipcMain, RUN_UNDO_CHANNEL, z.tuple([runIds]), async (ids) => {
    const confirmed = await confirmUndo(ids.length);

    if (!confirmed) {
      return undefined;
    }

    const { allowedFolders } = await library.active();

    return monitoring.runs().undo(ids, allowedFolders, (path) => shell.trashItem(path));
  });

  handle(ipcMain, RUN_REVEAL_CHANNEL, z.tuple([NUMBER_ID]), async (runId) => {
    const path = await monitoring.resultPath(runId);

    shell.showItemInFolder(path);
  });
}
