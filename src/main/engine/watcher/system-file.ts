import { currentRuntime } from '../runtime/index.ts';

const SYSTEM_NAMES = new Set(['.ds_store', '.localized', 'desktop.ini', 'thumbs.db']);

export function isSystemFile(name: string): boolean {
  const lowerName = name.toLowerCase();
  const { extraIgnoredNames } = currentRuntime();

  return (
    name.startsWith('._') || SYSTEM_NAMES.has(lowerName) || extraIgnoredNames.includes(lowerName)
  );
}
