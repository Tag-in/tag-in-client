import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { isSystemFile } from './system-file.ts';
import { isTemporaryFile } from './temporary-file.ts';

export function isCandidate(name: string): boolean {
  return !isSystemFile(name) && !isTemporaryFile(name);
}

export async function listCandidates(folder: string): Promise<string[]> {
  const entries = await readdir(folder, { withFileTypes: true });
  const files = entries.filter((entry) => entry.isFile() && isCandidate(entry.name));

  return files.map((entry) => join(folder, entry.name));
}
