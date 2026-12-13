import { existsSync } from 'node:fs';
import { openRunLog, type RunLog } from '../engine/run-log/index.ts';

export function openExistingLog(databasePath: string): RunLog {
  if (!existsSync(databasePath)) {
    throw new Error(`로그 파일이 없습니다: ${databasePath}`);
  }

  return openRunLog(databasePath);
}
