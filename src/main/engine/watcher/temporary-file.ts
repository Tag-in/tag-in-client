import { extname } from 'node:path';
import { currentRuntime } from '../runtime/index.ts';

const TEMPORARY_EXTENSIONS = new Set(['.crdownload', '.download', '.part', '.tmp']);

export function isTemporaryFile(name: string): boolean {
  const extension = extname(name).toLowerCase();
  const { extraTemporaryExtensions } = currentRuntime();

  return TEMPORARY_EXTENSIONS.has(extension) || extraTemporaryExtensions.includes(extension);
}
