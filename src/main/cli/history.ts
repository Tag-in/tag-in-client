import type { RunSummary, StoredStatus } from '../engine/run-log/index.ts';
import { openExistingLog } from './open-existing-log.ts';
import type { HistoryOptions } from './types.ts';

const LISTED_RUNS = 20;

const STATUS_LABELS: Record<StoredStatus, string> = {
  running: '실행 중',
  succeeded: '성공',
  failed: '실패',
  undone: '되돌림',
};

function print(run: RunSummary): void {
  const { id, startedAt, status, pipelineId, sourcePath, currentPath, isPartlyUndone } = run;
  const startedTime = new Date(startedAt).toLocaleString('ko-KR');
  const partly = isPartlyUndone ? ', 일부 되돌림' : '';

  console.log(`#${id}  ${startedTime}  ${STATUS_LABELS[status]}${partly}  ${pipelineId}`);
  console.log(`  ${sourcePath}`);
  console.log(`  → ${currentPath}`);
}

export function historyCli({ databasePath }: HistoryOptions): void {
  const log = openExistingLog(databasePath);

  try {
    const runs = log.listRuns(LISTED_RUNS);

    if (runs.length === 0) {
      console.log('실행 기록이 없습니다.');
    }

    runs.forEach(print);
  } finally {
    log.close();
  }
}
