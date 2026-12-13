import { once } from 'node:events';
import { stat } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { watch } from 'chokidar';
import { assertAllowed, realpathNative } from '../path-check/index.ts';
import { isSystemFile } from './system-file.ts';
import type { FolderWatcher } from './types.ts';

const ARM_DELAY_MS = 500;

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

  watcher.on('add', (path, stats) => {
    const name = basename(path);

    if (stats?.isFile() && !isSystemFile(name)) {
      onFile(join(folder, name));
    }
  });
  watcher.on('error', (error) => onError(error as Error));

  await once(watcher, 'ready');
  await delay(ARM_DELAY_MS);

  return {
    close(): Promise<void> {
      return watcher.close();
    },
  };
}
