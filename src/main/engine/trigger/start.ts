import { watchScope, type WatchScope } from '../../../shared/pipeline/index.ts';
import { pathKey } from '../path-check/index.ts';
import type { Pipeline } from '../pipeline/index.ts';
import { describeFile, type RunLog } from '../run-log/index.ts';
import { watchFolder, type FolderWatcher } from '../watcher/index.ts';
import { isInsideOutput } from './inside-output.ts';
import { rememberQueued, type QueuedFiles } from './queued.ts';
import { startSchedule, type Clock } from './schedule.ts';
import type { TriggerWatcher } from './types.ts';

function baselineKey(folderKey: string, { depth, destinations }: WatchScope): string {
  if (depth === 0) {
    return folderKey;
  }

  return JSON.stringify([folderKey, depth, destinations.toSorted()]);
}

async function catchUp(
  watcher: FolderWatcher,
  pipelineId: string,
  scope: WatchScope,
  log: RunLog,
  queued: QueuedFiles,
): Promise<void> {
  const folderKey = baselineKey(await pathKey(scope.folder), scope);
  const isKnownFolder = log.watchedFolder(pipelineId) === folderKey;
  const paths = await watcher.listFiles();
  const existing = [];

  for (const path of paths) {
    const file = await describeFile(path);

    if (file) {
      existing.push({ path, file });
    }
  }

  if (!isKnownFolder) {
    const files = existing.map(({ file }) => file);

    log.saveBaseline(pipelineId, folderKey, files);

    return;
  }

  for (const { path, file } of existing) {
    if (log.hasSeen(pipelineId, file) || queued.has(file)) {
      continue;
    }

    if (scope.event === 'add' || scope.event === 'change') {
      const changed = log.hasSeenPath(pipelineId, file.key);

      if (scope.event === 'change' && !changed) {
        log.saveBaseline(pipelineId, folderKey, [file]);

        continue;
      }

      if (scope.event === 'add' && changed) {
        continue;
      }
    }

    watcher.report(path);
  }
}

export async function startTrigger(
  pipeline: Pipeline,
  allowedDirs: readonly string[],
  log: RunLog,
  onFile: (path: string) => void,
  onError: (error: Error) => void,
  clock?: Clock,
): Promise<TriggerWatcher> {
  const isScheduled = pipeline.nodes.some((node) => node.type === 'schedule');

  if (isScheduled) {
    return startSchedule(pipeline, allowedDirs, log, onFile, onError, clock);
  }

  const hasTrigger = pipeline.nodes.some((node) => node.type === 'watch');

  if (!hasTrigger) {
    throw new Error(`감시 트리거가 없습니다: ${pipeline.name}`);
  }

  const scope = watchScope(pipeline);
  const folderKey = await pathKey(scope.folder);
  const queued = await rememberQueued(pipeline.id, log);

  async function reportUnlessOutput(path: string): Promise<void> {
    const file = await describeFile(path);

    if (!file || log.isOutput(pipeline.id, file)) {
      return;
    }

    if (scope.event === 'change' && log.hasSeen(pipeline.id, file)) {
      return;
    }

    if (isInsideOutput(pipeline.id, file.key, folderKey, log)) {
      return;
    }

    if (queued.has(file)) {
      queued.forget(file);

      return;
    }

    onFile(path);
  }

  function receive(path: string): void {
    reportUnlessOutput(path).catch(onError);
  }

  async function rememberAddition(path: string): Promise<void> {
    const file = await describeFile(path);

    if (file) {
      const key = baselineKey(folderKey, scope);

      log.saveBaseline(pipeline.id, key, [file]);
    }
  }

  const watcher = await watchFolder(
    scope.folder,
    allowedDirs,
    receive,
    onError,
    scope,
    rememberAddition,
  );

  try {
    await catchUp(watcher, pipeline.id, scope, log, queued);
  } catch (error) {
    await watcher.close();

    throw error;
  }

  return {
    async rescan(): Promise<void> {
      const waiting = await rememberQueued(pipeline.id, log);

      await catchUp(watcher, pipeline.id, scope, log, waiting);
    },

    close(): Promise<void> {
      return watcher.close();
    },
  };
}
