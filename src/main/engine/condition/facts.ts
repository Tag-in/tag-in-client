import { lstat } from 'node:fs/promises';
import { basename, extname } from 'node:path';
import { kindOf } from '../template/index.ts';
import type { FileFacts } from './types.ts';

export async function readFacts(path: string, statPath = path): Promise<FileFacts> {
  const { size, birthtime, mtime } = await lstat(statPath);

  const name = basename(path);
  const extension = extname(path).slice(1);

  return {
    name,
    extension,
    kind: kindOf(extension),
    size,
    createdAt: birthtime,
    modifiedAt: mtime,
  };
}
