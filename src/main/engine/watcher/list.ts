import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { folderFilter } from './folder-filter.ts';
import { nameFilter } from './name-filter.ts';
import { isSystemFile } from './system-file.ts';
import { isTemporaryFile } from './temporary-file.ts';
import type { FolderScope } from './types.ts';

const UNREADABLE_CODES = ['ENOENT', 'EPERM', 'EACCES'];

export const TOP_ONLY: FolderScope = { depth: 0, destinations: [] };

export function isCandidate(name: string): boolean {
  return !isSystemFile(name) && !isTemporaryFile(name);
}

export async function listCandidates(folder: string, scope = TOP_ONLY): Promise<string[]> {
  const isSkipped = await folderFilter(folder, scope.destinations);
  const accepts = nameFilter(scope);
  const files: string[] = [];

  async function collect(directory: string, level: number): Promise<void> {
    const location = join(folder, directory);
    const entries = await readdir(location, { withFileTypes: true }).catch((error) => {
      if (level > 0 && UNREADABLE_CODES.includes(error.code)) {
        return [];
      }

      throw error;
    });

    for (const entry of entries) {
      const { name } = entry;

      if (entry.isFile() && isCandidate(name) && accepts(name)) {
        files.push(join(location, name));
      }

      if (!entry.isDirectory() || level >= scope.depth) {
        continue;
      }

      const child = join(directory, name);

      if (!isSkipped(child)) {
        await collect(child, level + 1);
      }
    }
  }

  await collect('', 0);

  return files;
}
