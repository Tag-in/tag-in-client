import { copyFile as copyContents, lstat, unlink, utimes } from 'node:fs/promises';
import { assertAllowed } from '../path-check/index.ts';
import { retry } from './retry.ts';
import type { OnPlace } from './types.ts';

export async function discard(path: string): Promise<void> {
  await retry(() => unlink(path)).catch(() => undefined);
}

async function exists(path: string): Promise<boolean> {
  try {
    await lstat(path);

    return true;
  } catch {
    return false;
  }
}

export async function announce(reserved: string, onPlace?: OnPlace): Promise<void> {
  try {
    await onPlace?.(reserved);
  } catch (error) {
    await discard(reserved);

    throw error;
  }
}

export async function copyInto(source: string, reserved: string): Promise<void> {
  try {
    await retry(() => copyContents(source, reserved));

    const { atime, mtime } = await lstat(source);

    await utimes(reserved, atime, mtime);
  } catch (error) {
    await discard(reserved);

    throw error;
  }
}

export async function check(
  source: string,
  target: string,
  allowedDirs: readonly string[],
): Promise<void> {
  await assertAllowed(source, allowedDirs);
  await assertAllowed(target, allowedDirs);

  await assertFile(source);
}

export async function checkOutside(
  source: string,
  target: string,
  allowedDirs: readonly string[],
): Promise<void> {
  await assertAllowed(target, allowedDirs);

  await assertFile(source);
}

async function assertFile(source: string): Promise<void> {
  const sourceStats = await lstat(source);

  if (!sourceStats.isFile()) {
    throw new Error(`일반 파일이 아닙니다: ${source}`);
  }
}

export async function moveAcrossVolumes(source: string, reserved: string): Promise<void> {
  const before = await lstat(source);

  await copyInto(source, reserved);

  const current = await lstat(source);

  if (current.size !== before.size || current.mtimeMs !== before.mtimeMs) {
    await discard(reserved);

    throw new Error(`이동하는 동안 원본이 바뀌었습니다: ${source}`);
  }

  try {
    await retry(() => unlink(source));
  } catch (error) {
    if (await exists(source)) {
      await discard(reserved);
    }

    throw error;
  }
}
