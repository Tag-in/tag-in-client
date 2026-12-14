import { assertAllowed } from '../path-check/index.ts';
import { assertDirectory } from './directory.ts';
import { check } from './transfer.ts';
import type { Trash } from './types.ts';

export async function trashFile(
  path: string,
  allowedDirs: readonly string[],
  trash: Trash,
): Promise<void> {
  await check(path, path, allowedDirs);

  await trash(path);
}

export async function trashFolder(
  path: string,
  allowedDirs: readonly string[],
  trash: Trash,
): Promise<void> {
  await assertAllowed(path, allowedDirs);
  await assertDirectory(path);

  await trash(path);
}
