import trash from 'trash';
import { undoRun, type UndoneStep, type UndoResult } from '../engine/undo/index.ts';
import { openExistingLog } from './open-existing-log.ts';
import type { UndoOptions } from './types.ts';

async function moveToTrash(path: string): Promise<void> {
  await trash(path, { glob: false });
}

function describe({ from, to }: UndoneStep): string {
  if (to === undefined) {
    return `휴지통: ${from}`;
  }

  return `원위치: ${from} → ${to}`;
}

function print({ undone, notices, error }: UndoResult): void {
  for (const step of undone) {
    console.log(describe(step));
  }

  for (const notice of notices) {
    console.log(notice);
  }

  if (error !== undefined) {
    console.error(`중단: ${error}`);
    process.exitCode = 1;

    return;
  }

  console.log('되돌리기를 마쳤습니다.');
}

export async function undoCli({ runId, allowedDirs, databasePath }: UndoOptions): Promise<void> {
  const log = openExistingLog(databasePath);

  try {
    const result = await undoRun(runId, allowedDirs, log, moveToTrash);

    print(result);
  } finally {
    log.close();
  }
}
