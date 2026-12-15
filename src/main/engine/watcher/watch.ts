import { stat } from 'node:fs/promises';
import { basename, dirname, join, relative } from 'node:path';
import { assertAllowed, realpathNative } from '../path-check/index.ts';
import { waitUntilComplete } from './completion.ts';
import { folderFilter } from './folder-filter.ts';
import { isCandidate, listCandidates, TOP_ONLY } from './list.ts';
import { subscribe } from './shared-watch.ts';
import type { FolderWatcher } from './types.ts';

export async function watchFolder(
  folder: string,
  allowedDirs: readonly string[],
  onFile: (path: string) => void,
  onError: (error: Error) => void,
  scope = TOP_ONLY,
): Promise<FolderWatcher> {
  await assertAllowed(folder, allowedDirs);

  const folderStats = await stat(folder);

  if (!folderStats.isDirectory()) {
    throw new Error(`감시할 폴더가 아닙니다: ${folder}`);
  }

  const location = await realpathNative(folder);
  const isSkipped = await folderFilter(location, scope.destinations);
  const pending = new Map<string, AbortController>();

  async function reportWhenComplete(path: string): Promise<void> {
    pending.get(path)?.abort();

    const controller = new AbortController();

    pending.set(path, controller);

    try {
      const complete = await waitUntilComplete(path, controller.signal);

      if (complete) {
        onFile(join(folder, relative(location, path)));
      }
    } catch (error) {
      onError(error as Error);
    } finally {
      if (pending.get(path) === controller) {
        pending.delete(path);
      }
    }
  }

  const subscription = subscribe(location, scope.depth, {
    onAdd(path, stats): void {
      const name = basename(path);

      const directory = relative(location, dirname(path));

      if (stats?.isFile() && isCandidate(name) && !isSkipped(directory)) {
        void reportWhenComplete(path);
      }
    },

    onError,
  });

  try {
    await subscription.ready;
  } catch (error) {
    await subscription.leave();

    throw error;
  }

  return {
    listFiles(): Promise<string[]> {
      return listCandidates(location, scope);
    },

    report(path: string): void {
      void reportWhenComplete(path);
    },

    close(): Promise<void> {
      for (const controller of pending.values()) {
        controller.abort();
      }

      return subscription.leave();
    },
  };
}
