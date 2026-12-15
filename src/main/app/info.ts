import { DatabaseSync } from 'node:sqlite';
import { app } from 'electron';
import type { AppInfo } from '../../shared/ipc/index.ts';

function readSqliteVersion(): string {
  const database = new DatabaseSync(':memory:');
  const select = database.prepare('SELECT sqlite_version() AS version');
  const row = select.get();

  database.close();

  return String(row?.version);
}

export function readAppInfo(): AppInfo {
  return {
    platform: process.platform,
    appVersion: app.getVersion(),
    electronVersion: process.versions.electron ?? '',
    nodeVersion: process.versions.node,
    sqliteVersion: readSqliteVersion(),
  };
}
