import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { openRunLog } from '../src/main/engine/run-log/index.ts';

test('기간의 실행을 상태·날짜·파이프라인·종류·작업·용량으로 센다', () => {
  const folder = mkdtempSync(join(tmpdir(), 'tag-in-stats-'));
  const log = openRunLog(join(folder, 'logs.db'));

  const succeeded = log.startRun('first', '/inbox/a.PNG');
  const step = log.startStep({
    runId: succeeded,
    nodeId: 'move',
    operation: 'move',
    from: '/inbox/a.PNG',
  });

  log.finishStep(step, { to: '/done/a.PNG', size: 120, modifiedAt: 1 });
  log.finishRun(succeeded, 'succeeded');

  const failed = log.startRun('second', '/inbox/b.txt');

  log.finishRun(failed, 'failed');

  const stats = log.stats(7);
  const later = log.stats(7, new Date(Date.now() + 8 * 24 * 60 * 60 * 1000));

  log.close();

  assert.deepEqual(stats.current, { running: 0, succeeded: 1, failed: 1, undone: 0 });
  assert.equal(stats.bytes, 120);
  assert.equal(stats.daily.length, 7);
  assert.equal(stats.daily.at(-1)?.succeeded, 1);
  assert.equal(
    stats.hours.reduce((sum, count) => sum + count, 0),
    2,
  );
  assert.equal(stats.pipelines.length, 2);
  assert.deepEqual(stats.extensions, [
    { name: 'png', count: 1 },
    { name: 'txt', count: 1 },
  ]);
  assert.deepEqual(stats.operations, [{ operation: 'move', count: 1 }]);
  assert.equal(later.current.succeeded, 0);
  assert.equal(later.previous.succeeded, 1);
});
