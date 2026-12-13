import { mkdir, stat } from 'node:fs/promises';
import { dirname } from 'node:path';
import { check } from './transfer.ts';

export async function prepareDirectory(
  source: string,
  target: string,
  base: string,
  allowedDirs: readonly string[],
): Promise<void> {
  await check(source, target, allowedDirs);

  const baseStats = await stat(base);

  if (!baseStats.isDirectory()) {
    throw new Error(`대상 폴더가 아닙니다: ${base}`);
  }

  await mkdir(dirname(target), { recursive: true });
}
