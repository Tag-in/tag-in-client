import { lstat, utimes } from 'node:fs/promises';
import { retry } from './retry.ts';
import { check } from './transfer.ts';

export async function setModifiedTime(
  path: string,
  modifiedAt: number,
  allowedDirs: readonly string[],
): Promise<void> {
  await check(path, path, allowedDirs);

  const { atimeMs } = await lstat(path);

  await retry(() => utimes(path, atimeMs / 1000, modifiedAt / 1000));
}
