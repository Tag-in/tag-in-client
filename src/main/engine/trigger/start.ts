import { pathKey } from '../path-check/index.ts';
import type { Pipeline } from '../pipeline/index.ts';
import { describeFile, type RunLog } from '../run-log/index.ts';
import { watchFolder, type FolderWatcher } from '../watcher/index.ts';
import { rememberQueued, type QueuedFiles } from './queued.ts';
import type { TriggerWatcher } from './types.ts';

async function catchUp(
  watcher: FolderWatcher,
  pipelineId: string,
  folder: string,
  log: RunLog,
  queued: QueuedFiles,
): Promise<void> {
  const folderKey = await pathKey(folder);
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
    if (!log.hasSeen(pipelineId, file) && !queued.has(file)) {
      watcher.report(path);
    }
  }
}

export async function startTrigger(
  pipeline: Pipeline,
  allowedDirs: readonly string[],
  log: RunLog,
  onFile: (path: string) => void,
  onError: (error: Error) => void,
): Promise<TriggerWatcher> {
  const trigger = pipeline.nodes.find((node) => node.type === 'watch');

  if (!trigger) {
    throw new Error(`감시 트리거가 없습니다: ${pipeline.name}`);
  }

  const folder = trigger.options.folder as string;
  const queued = await rememberQueued(pipeline.id, log);

  async function reportUnlessOutput(path: string): Promise<void> {
    const file = await describeFile(path);

    if (!file || log.isOutput(pipeline.id, file)) {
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

  const watcher = await watchFolder(folder, allowedDirs, receive, onError);

  try {
    await catchUp(watcher, pipeline.id, folder, log, queued);
  } catch (error) {
    await watcher.close();

    throw error;
  }

  return {
    async rescan(): Promise<void> {
      const waiting = await rememberQueued(pipeline.id, log);

      await catchUp(watcher, pipeline.id, folder, log, waiting);
    },

    close(): Promise<void> {
      return watcher.close();
    },
  };
}
