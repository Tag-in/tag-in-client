import { copyFile as copyContents, lstat, open, rename, unlink, utimes } from 'node:fs/promises';
import { join, parse } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { assertAllowed, pathKey } from './path-check.ts';

const LOCK_CODES = ['EBUSY', 'EPERM', 'EACCES'];

const RETRY_DELAYS_MS = [100, 200, 400, 800, 1600];

const TAKEN_CODES = ['EEXIST', 'EISDIR'];

interface Reservation {
  path: string;
  isSource: boolean;
}

function codeOf(error: unknown): string {
  const { code } = error as NodeJS.ErrnoException;

  return code ?? '';
}

async function retry<T>(operation: () => Promise<T>): Promise<T> {
  for (const delay of RETRY_DELAYS_MS) {
    try {
      return await operation();
    } catch (error) {
      if (!LOCK_CODES.includes(codeOf(error))) {
        throw error;
      }

      await sleep(delay);
    }
  }

  return operation();
}

async function isSameFile(first: string, second: string): Promise<boolean> {
  const firstKey = await pathKey(first);
  const secondKey = await pathKey(second);

  if (firstKey !== secondKey) {
    return false;
  }

  const [firstStats, secondStats] = await Promise.all([
    lstat(first, { bigint: true }),
    lstat(second, { bigint: true }),
  ]);

  return firstStats.dev === secondStats.dev && firstStats.ino === secondStats.ino;
}

function numberedPath(target: string, number: number): string {
  if (number === 0) {
    return target;
  }

  const { dir, name, ext } = parse(target);

  return join(dir, `${name} (${number})${ext}`);
}

async function createEmpty(path: string): Promise<void> {
  const handle = await retry(() => open(path, 'wx'));

  await handle.close();
}

async function reserve(target: string, movingFrom?: string): Promise<Reservation> {
  for (let number = 0; ; number++) {
    const path = numberedPath(target, number);

    try {
      await createEmpty(path);

      return { path, isSource: false };
    } catch (error) {
      if (!TAKEN_CODES.includes(codeOf(error))) {
        throw error;
      }

      if (movingFrom !== undefined && (await isSameFile(movingFrom, path))) {
        return { path, isSource: true };
      }
    }
  }
}

async function discard(path: string): Promise<void> {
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

async function copyInto(source: string, reserved: string): Promise<void> {
  try {
    await retry(() => copyContents(source, reserved));

    const { atime, mtime } = await lstat(source);

    await utimes(reserved, atime, mtime);
  } catch (error) {
    await discard(reserved);

    throw error;
  }
}

async function check(
  source: string,
  target: string,
  allowedDirs: readonly string[],
): Promise<void> {
  await assertAllowed(source, allowedDirs);
  await assertAllowed(target, allowedDirs);

  const sourceStats = await lstat(source);

  if (!sourceStats.isFile()) {
    throw new Error(`일반 파일이 아닙니다: ${source}`);
  }
}

async function moveAcrossVolumes(source: string, reserved: string): Promise<void> {
  await copyInto(source, reserved);

  try {
    await retry(() => unlink(source));
  } catch (error) {
    if (await exists(source)) {
      await discard(reserved);
    }

    throw error;
  }
}

export async function moveFile(
  source: string,
  target: string,
  allowedDirs: readonly string[],
): Promise<string> {
  await check(source, target, allowedDirs);

  const { path, isSource } = await reserve(target, source);

  if (isSource) {
    await retry(() => rename(source, path));

    return path;
  }

  try {
    await retry(() => rename(source, path));

    return path;
  } catch (error) {
    if (codeOf(error) !== 'EXDEV') {
      await discard(path);

      throw error;
    }
  }

  await moveAcrossVolumes(source, path);

  return path;
}

export async function copyFile(
  source: string,
  target: string,
  allowedDirs: readonly string[],
): Promise<string> {
  await check(source, target, allowedDirs);

  const { path } = await reserve(target);

  await copyInto(source, path);

  return path;
}
