import { stat } from 'node:fs/promises';
import { folderTrigger, watchScope } from '../../../shared/pipeline/index.ts';
import { assertAllowed, pathKey } from '../path-check/index.ts';
import type { Pipeline } from '../pipeline/index.ts';
import { describeFile, type RunLog } from '../run-log/index.ts';
import { listCandidates } from '../watcher/index.ts';
import { isInsideOutput } from './inside-output.ts';
import { nextRun, scheduleOptions } from './next-run.ts';
import { rememberQueued } from './queued.ts';
import type { TriggerWatcher } from './types.ts';

export interface Clock {
  now(): Date;
  tickMs: number;
}

const TICK_MS = 30_000;

export const SYSTEM_CLOCK: Clock = { now: () => new Date(), tickMs: TICK_MS };

export async function startSchedule(
  pipeline: Pipeline,
  allowedDirs: readonly string[],
  log: RunLog,
  onFile: (path: string) => void,
  onError: (error: Error) => void,
  clock: Clock = SYSTEM_CLOCK,
): Promise<TriggerWatcher> {
  const trigger = folderTrigger(pipeline);

  if (trigger === undefined) {
    throw new Error(`예약 트리거가 없습니다: ${pipeline.name}`);
  }

  const { id } = pipeline;
  const scope = watchScope(pipeline);
  const schedule = scheduleOptions(trigger);
  const definition = JSON.stringify(schedule);

  await assertAllowed(scope.folder, allowedDirs);

  const folderStats = await stat(scope.folder);

  if (!folderStats.isDirectory()) {
    throw new Error(`예약할 폴더가 아닙니다: ${scope.folder}`);
  }

  const folderKey = await pathKey(scope.folder);
  let isChecking = false;

  async function collect(): Promise<void> {
    const queued = await rememberQueued(id, log);
    const paths = await listCandidates(scope.folder, scope);

    for (const path of paths.sort()) {
      const file = await describeFile(path);

      if (!file || file.size === 0) {
        continue;
      }

      const isKnown = log.isOutput(id, file) || log.hasSeen(id, file) || queued.has(file);

      if (isKnown || isInsideOutput(id, file.key, folderKey, log)) {
        continue;
      }

      onFile(path);
    }
  }

  async function check(): Promise<void> {
    if (isChecking) {
      return;
    }

    isChecking = true;

    try {
      const now = clock.now();
      const saved = log.scheduleOf(id);
      const next = nextRun(schedule, now).getTime();

      if (saved?.definition !== definition) {
        log.saveSchedule(id, { definition, nextRun: next });

        return;
      }

      if (saved.nextRun > now.getTime()) {
        return;
      }

      log.saveSchedule(id, { definition, nextRun: next });

      await collect();
    } finally {
      isChecking = false;
    }
  }

  await check();

  const timer = setInterval(() => {
    check().catch(onError);
  }, clock.tickMs);

  timer.unref();

  return {
    rescan: check,

    async close(): Promise<void> {
      clearInterval(timer);
    },
  };
}
