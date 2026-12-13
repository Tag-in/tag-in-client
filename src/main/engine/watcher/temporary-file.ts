import { extname } from 'node:path';

const TEMPORARY_EXTENSIONS = new Set(['.crdownload', '.download', '.part', '.tmp']);

export function isTemporaryFile(name: string): boolean {
  const extension = extname(name).toLowerCase();

  return TEMPORARY_EXTENSIONS.has(extension);
}
