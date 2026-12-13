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
