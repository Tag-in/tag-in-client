import { stat } from 'node:fs/promises';
import { basename, dirname, join, relative } from 'node:path';
import { assertAllowed, realpathNative } from '../path-check/index.ts';
import { waitUntilComplete } from './completion.ts';
import { folderFilter } from './folder-filter.ts';
import { isCandidate, listCandidates, TOP_ONLY } from './list.ts';
import { nameFilter } from './name-filter.ts';
import { subscribe } from './shared-watch.ts';
import type { FolderWatcher } from './types.ts';

export async function watchFolder(
  folder: string,
  allowedDirs: readonly string[],
  onFile: (path: string) => void,
  onError: (error: Error) => void,
  scope = TOP_ONLY,
  onIgnoredAdd?: (path: string) => Promise<void>,
): Promise<FolderWatcher> {
  await assertAllowed(folder, allowedDirs);

  const folderStats = await stat(folder);

  if (!folderStats.isDirectory()) {
    throw new Error(`감시할 폴더가 아닙니다: ${folder}`);
  }

  const location = await realpathNative(folder);
  const isSkipped = await folderFilter(location, scope.destinations);
  const accepts = nameFilter(scope);
  const selected = scope.event ?? 'add';
  const pending = new Map<string, AbortController>();

  async function reportWhenComplete(path: string, notify = true): Promise<void> {
    pending.get(path)?.abort();

    const controller = new AbortController();

    pending.set(path, controller);

    try {
      const complete = await waitUntilComplete(path, controller.signal, scope.stableMs);

      if (!complete || controller.signal.aborted) {
        return;
      }

      const source = join(folder, relative(location, path));

      if (notify) {
        onFile(source);
      } else {
        await onIgnoredAdd?.(source);
      }
    } catch (error) {
      onError(error as Error);
    } finally {
      if (pending.get(path) === controller) {
        pending.delete(path);
      }
    }
  }

  let ready = false;

  const subscription = subscribe(location, scope.depth, {
    onFile(event, path, stats): void {
      if (!ready && selected === 'change' && event === 'change') {
        return;
      }

      if (event === 'change' && (selected === 'add' || pending.has(path))) {
        return;
      }

      const name = basename(path);

      const directory = relative(location, dirname(path));

      if (stats?.isFile() && isCandidate(name) && accepts(name) && !isSkipped(directory)) {
        const notify = selected === 'both' || selected === event;

        void reportWhenComplete(path, notify);
      }
    },

    onError,
  });

  try {
    await subscription.ready;
    ready = true;
  } catch (error) {
    await subscription.leave();

    throw error;
  }

  return {
    listFiles(): Promise<string[]> {
      return listCandidates(location, scope);
    },

    report(path: string): void {
      if (!pending.has(path) && accepts(basename(path))) {
        void reportWhenComplete(path);
      }
    },

    close(): Promise<void> {
      for (const controller of pending.values()) {
        controller.abort();
      }

      return subscription.leave();
    },
  };
}
