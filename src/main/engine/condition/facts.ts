import { lstat } from 'node:fs/promises';
import { basename, dirname, extname, isAbsolute, relative, sep } from 'node:path';
import { kindOf } from '../template/index.ts';
import type { FileFacts } from './types.ts';

function folderOf(watchFolder: string, path: string): string {
  if (watchFolder === '') {
    return '';
  }

  const directory = relative(watchFolder, dirname(path));
  const segments = directory.split(sep);

  if (segments[0] === '..' || isAbsolute(directory)) {
    return '';
  }

  return segments.join('/');
}

export async function readFacts(
  path: string,
  watchFolder: string,
  statPath = path,
): Promise<FileFacts> {
  const { size, birthtime, mtime } = await lstat(statPath);

  const name = basename(path);
  const extension = extname(path).slice(1);

  return {
    name,
    extension,
    kind: kindOf(extension),
    folder: folderOf(watchFolder, path),
    size,
    createdAt: birthtime,
    modifiedAt: mtime,
  };
}
