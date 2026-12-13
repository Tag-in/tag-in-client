const SYSTEM_NAMES = new Set(['.ds_store', '.localized', 'desktop.ini', 'thumbs.db']);

export function isSystemFile(name: string): boolean {
  return name.startsWith('._') || SYSTEM_NAMES.has(name.toLowerCase());
}
