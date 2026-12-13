import { once } from 'node:events';
import { readdir, stat } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { watch } from 'chokidar';
import { assertAllowed, realpathNative } from '../path-check/index.ts';
import { waitUntilComplete } from './completion.ts';
import { isSystemFile } from './system-file.ts';
import { isTemporaryFile } from './temporary-file.ts';
import type { FolderWatcher } from './types.ts';

const ARM_DELAY_MS = 500;

function isCandidate(name: string): boolean {
  return !isSystemFile(name) && !isTemporaryFile(name);
}

export async function watchFolder(
  folder: string,
  allowedDirs: readonly string[],
  onFile: (path: string) => void,
  onError: (error: Error) => void,
): Promise<FolderWatcher> {
  await assertAllowed(folder, allowedDirs);

  const folderStats = await stat(folder);

  if (!folderStats.isDirectory()) {
    throw new Error(`감시할 폴더가 아닙니다: ${folder}`);
  }

  const location = await realpathNative(folder);
  const watcher = watch(location, {
    alwaysStat: true,
    atomic: false,
    depth: 0,
    followSymlinks: false,
    ignoreInitial: true,
  });

  const pending = new Map<string, AbortController>();

  async function reportWhenComplete(path: string): Promise<void> {
    pending.get(path)?.abort();

    const controller = new AbortController();

    pending.set(path, controller);

    try {
      const complete = await waitUntilComplete(path, controller.signal);

      if (complete) {
        onFile(join(folder, basename(path)));
      }
    } catch (error) {
      onError(error as Error);
    } finally {
      if (pending.get(path) === controller) {
        pending.delete(path);
      }
    }
  }

  watcher.on('add', (path, stats) => {
    const name = basename(path);

    if (stats?.isFile() && isCandidate(name)) {
      void reportWhenComplete(path);
    }
  });
  watcher.on('error', (error) => onError(error as Error));

  await once(watcher, 'ready');
  await delay(ARM_DELAY_MS);

  return {
    async listFiles(): Promise<string[]> {
      const entries = await readdir(location, { withFileTypes: true });
      const files = entries.filter((entry) => entry.isFile() && isCandidate(entry.name));

      return files.map((entry) => join(location, entry.name));
    },

    report(path: string): void {
      void reportWhenComplete(path);
    },

    close(): Promise<void> {
      for (const controller of pending.values()) {
        controller.abort();
      }

      return watcher.close();
    },
  };
}
