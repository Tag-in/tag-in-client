import { lstat } from 'node:fs/promises';
import { pathKey } from '../path-check/index.ts';
import { codeOf } from '../safe-fs/index.ts';
import type { SeenFile } from './types.ts';

export async function describeFile(path: string): Promise<SeenFile | undefined> {
  try {
    const { size, mtimeMs } = await lstat(path);
    const key = await pathKey(path);

    return { key, size, modifiedAt: mtimeMs };
  } catch (error) {
    if (codeOf(error) === 'ENOENT') {
      return undefined;
    }

    throw error;
  }
}
