import { basename, dirname, join } from 'node:path';
import { realLocation } from './location.ts';

export async function pathKey(path: string): Promise<string> {
  const parent = await realLocation(dirname(path));
  const location = join(parent, basename(path));
  const normalized = location.normalize('NFC');

  return normalized.toLowerCase();
}
