import { lstat, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { pathKey } from '../path-check/index.ts';
import { codeOf } from '../safe-fs/index.ts';
import { isSystemFile } from '../watcher/index.ts';
import type { SeenFile } from './types.ts';

type Content = Pick<SeenFile, 'size' | 'modifiedAt'>;

async function describeFolder(folder: string): Promise<Content> {
  const entries = await readdir(folder, { recursive: true, withFileTypes: true });
  const kept = entries.filter((entry) => !isSystemFile(entry.name));
  let size = kept.length;
  let modifiedAt = 0;

  for (const entry of kept) {
    if (entry.isFile()) {
      const stats = await lstat(join(entry.parentPath, entry.name));

      size += stats.size;
      modifiedAt = Math.max(modifiedAt, stats.mtimeMs);
    }
  }

  return { size, modifiedAt };
}

async function describeContent(path: string): Promise<Content> {
  const stats = await lstat(path);

  if (stats.isDirectory()) {
    return describeFolder(path);
  }

  return { size: stats.size, modifiedAt: stats.mtimeMs };
}

export async function describeFile(path: string): Promise<SeenFile | undefined> {
  try {
    const content = await describeContent(path);
    const key = await pathKey(path);

    return { key, ...content };
  } catch (error) {
    if (codeOf(error) === 'ENOENT') {
      return undefined;
    }

    throw error;
  }
}
