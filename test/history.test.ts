import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { openRunLog } from '../src/main/engine/run-log/index.ts';

const base = mkdtempSync(join(tmpdir(), 'tag-in-history-'));

const log = openRunLog(join(base, 'log.db'));

after(() => {
  log.close();
  rmSync(base, { recursive: true, force: true });
});

function addRun(pipelineId: string, name: string, renamedTo?: string): number {
  const source = join(base, name);
  const runId = log.startRun(pipelineId, source);

  if (renamedTo !== undefined) {
    const stepId = log.startStep({ runId, nodeId: 'rename', operation: 'rename', from: source });

    log.finishStep(stepId, { to: join(base, renamedTo), size: 1, modifiedAt: 1 });
  }

  log.finishRun(runId, 'succeeded');

  return runId;
}

const oldest = addRun('a', '보고서.TXT'.normalize('NFD'), 'renamed.txt');
const failed = addRun('b', 'failed.txt');

log.finishRun(failed, 'failed');

for (let index = 0; index < 120; index += 1) {
  addRun('a', `file-${index}.txt`);
}

function idsOf(filter: Parameters<typeof log.listRuns>[1]): number[] {
  return log.listRuns(100, filter).map(({ id }) => id);
}

test('최신 100개보다 오래된 실행도 조건으로 찾는다', () => {
  assert.equal(log.listRuns(100).length, 100);
  assert.deepEqual(idsOf({ status: 'failed' }), [failed]);
  assert.deepEqual(idsOf({ pipelineId: 'b' }), [failed]);
});

test('원래 이름과 지금 이름을 정규화와 대소문자에 상관없이 찾는다', () => {
  assert.deepEqual(idsOf({ name: '보고서.txt' }), [oldest]);
  assert.deepEqual(idsOf({ name: 'RENAMED' }), [oldest]);
});

test('폴더 경로는 검색하지 않는다', () => {
  assert.deepEqual(idsOf({ name: 'tag-in-history' }), []);
});

test('기간의 끝은 포함하지 않고 조건은 모두 만족해야 한다', () => {
  const [{ startedAt }] = log.listRuns(1, { name: 'failed' });
  const past = '2000-01-01T00:00:00.000Z';
  const future = '2999-01-01T00:00:00.000Z';

  assert.deepEqual(idsOf({ since: past, until: future, status: 'failed' }), [failed]);
  assert.deepEqual(idsOf({ since: future }), []);
  assert.deepEqual(idsOf({ name: 'failed', until: startedAt }), []);
  assert.deepEqual(idsOf({ name: 'failed', status: 'succeeded' }), []);
});

test('파이프라인마다 마지막 실행 하나를 로그를 다시 열어도 찾는다', () => {
  const database = join(base, 'last-run.db');
  const source = join(base, 'input.txt');
  const first = openRunLog(database);

  const older = first.startRun('a', source);
  first.finishRun(older, 'succeeded');
  const newer = first.startRun('a', source);
  first.finishRun(newer, 'failed');
  const undone = first.startRun('b', source);
  first.finishRun(undone, 'succeeded');
  first.markRunUndone(undone);

  assert.equal(first.lastRun('a')?.status, 'failed');
  assert.equal(first.lastRun('b')?.status, 'undone');
  assert.equal(first.lastRun('none'), undefined);

  const expected = first.lastRun('a');
  first.close();

  const reopened = openRunLog(database);

  assert.deepEqual(reopened.lastRun('a'), expected);
  assert.equal(expected?.startedAt, reopened.listRuns(1, { pipelineId: 'a' })[0]?.startedAt);

  reopened.close();
});

test('실패 원인과 변경 없음을 목록에 담는다', () => {
  const unchanged = addRun('c', 'unchanged.txt');
  const changed = addRun('c', 'changed.txt', 'changed-renamed.txt');
  const broken = log.startRun('c', join(base, 'broken.txt'));
  const stepId = log.startStep({ runId: broken, nodeId: 'move', operation: 'move', from: 'a' });

  log.failStep(stepId, '원인');
  log.finishRun(broken, 'failed');

  const [failedRun] = log.listRuns(1, { id: broken });
  const [unchangedRun] = log.listRuns(1, { id: unchanged });
  const [changedRun] = log.listRuns(1, { id: changed });

  assert.equal(failedRun.error, '원인');
  assert.equal(failedRun.failedStep, 'move');
  assert.equal(failedRun.isUnchanged, false);
  assert.equal(unchangedRun.isUnchanged, true);
  assert.equal(changedRun.isUnchanged, false);
});
