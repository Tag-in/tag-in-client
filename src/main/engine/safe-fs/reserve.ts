import { lstat, open } from 'node:fs/promises';
import { join, parse } from 'node:path';
import { pathKey } from '../path-check/index.ts';
import { codeOf, retry } from './retry.ts';
import type { Candidate, Reservation } from './types.ts';

const TAKEN_CODES = ['EEXIST', 'EISDIR'];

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

export function numberedPath(target: string, number: number): string {
  if (number === 0) {
    return target;
  }

  const { dir, name, ext } = parse(target);

  return join(dir, `${name} (${number})${ext}`);
}

export function numberedFolder(target: string, number: number): string {
  if (number === 0) {
    return target;
  }

  return `${target} (${number})`;
}

async function createEmpty(path: string): Promise<void> {
  const handle = await retry(() => open(path, 'wx'));

  await handle.close();
}

export async function reserve(candidate: Candidate, movingFrom?: string): Promise<Reservation> {
  for (let number = 0; ; number++) {
    const path = candidate(number);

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
