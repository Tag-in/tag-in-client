import { mkdir, stat } from 'node:fs/promises';
import { dirname } from 'node:path';
import { check } from './transfer.ts';

export async function assertDirectory(path: string): Promise<void> {
  const stats = await stat(path);

  if (!stats.isDirectory()) {
    throw new Error(`대상 폴더가 아닙니다: ${path}`);
  }
}

export async function ensureDirectory(path: string): Promise<void> {
  await mkdir(path, { recursive: true });
}

export async function prepareDirectory(
  source: string,
  target: string,
  base: string,
  allowedDirs: readonly string[],
  createFolder = false,
): Promise<void> {
  await check(source, target, allowedDirs);

  if (!createFolder) {
    await assertDirectory(base);
  }

  await mkdir(dirname(target), { recursive: true });
}
