import assert from 'node:assert/strict';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { parsePipeline } from '../src/main/engine/pipeline/index.ts';
import { describeFile, openRunLog } from '../src/main/engine/run-log/index.ts';
import { runPipeline } from '../src/main/engine/runner/index.ts';
import { undoRun } from '../src/main/engine/undo/index.ts';

const base = mkdtempSync(join(tmpdir(), 'tag-in-undo-'));

after(() => rmSync(base, { recursive: true, force: true }));

function node(id: string, type: string, options: object) {
  return { id, type, options, position: { x: 0, y: 0 } };
}

function setup(name: string, ...actions: (readonly [string, object])[]) {
  const root = mkdtempSync(join(base, 'case-'));
  const input = join(root, 'in');
  const output = join(root, 'out');

  mkdirSync(input);
  mkdirSync(output);

  const source = join(input, name);

  writeFileSync(source, 'content');

  const steps = actions.map(([type, options], index) => {
    const resolved = 'folder' in options ? { ...options, folder: output } : options;

    return node(`n${index}`, type, resolved);
  });
  const nodes = [node('watch', 'watch', { folder: input }), ...steps];
  const edges = steps.map((step, index) => {
    return { from: nodes[index].id, fromPort: 'out', to: step.id };
  });
  const pipeline = parsePipeline({ schemaVersion: 1, id: 'p', name: 'test', nodes, edges });
  const log = openRunLog(join(root, 'log.db'));
  const trashed: string[] = [];

  let isTrashBroken = false;

  function failNextTrash(): void {
    isTrashBroken = true;
  }

  async function trash(path: string): Promise<void> {
    if (isTrashBroken) {
      isTrashBroken = false;

      throw new Error('휴지통 실패');
    }

    trashed.push(path);
    unlinkSync(path);
  }

  const allowed = [input, output];
  const run = () => runPipeline(pipeline, source, allowed, log);
  const undo = () => undoRun(1, allowed, log, trash);

  return { input, output, source, log, trashed, run, undo, failNextTrash };
}

const RENAME = ['rename', { template: 'b' }] as const;
const MOVE = ['move', { folder: '' }] as const;
const COPY = ['copy', { folder: '' }] as const;

test('이동과 이름 변경이 원위치되고 다시 처리할 대상이 아니다', async () => {
  const { output, source, log, run, undo } = setup('a.txt', RENAME, MOVE);

  await run();

  const { undone, error } = await undo();
  const restored = await describeFile(source);

  assert.equal(error, undefined);
  assert.equal(undone.length, 2);
  assert.ok(restored);
  assert.ok(!existsSync(join(output, 'b.txt')));
  assert.ok(log.isOutput('p', restored));
  assert.equal(log.listRuns(1)[0].status, 'undone');
  assert.equal(log.listRuns(1)[0].currentPath, source);
  await assert.rejects(undo(), /이미 되돌린/);

  log.close();
});

test('고친 파일에서 멈추고 아무것도 옮기지 않는다', async () => {
  const { input, output, source, log, run, undo } = setup('a.txt', RENAME, MOVE);
  const moved = join(output, 'b.txt');

  await run();

  writeFileSync(moved, 'edited by user');

  const { error, undone } = await undo();

  assert.match(error ?? '', /바뀌었습니다/);
  assert.equal(undone.length, 0);
  assert.equal(readFileSync(moved, 'utf8'), 'edited by user');
  assert.ok(!existsSync(join(input, 'b.txt')));
  assert.ok(!existsSync(source));

  log.close();
});

test('원래 자리가 차 있으면 번호를 붙이고 이어지는 단계도 그 파일을 따라간다', async () => {
  const { input, source, log, run, undo } = setup('a.txt', RENAME, MOVE);
  const occupied = join(input, 'b.txt');

  await run();

  writeFileSync(occupied, 'other');
  writeFileSync(source, 'another');

  const { error, undone } = await undo();

  assert.equal(error, undefined);
  assert.equal(undone[0].to, join(input, 'b (1).txt'));
  assert.equal(undone[1].to, join(input, 'a (1).txt'));
  assert.equal(readFileSync(join(input, 'a (1).txt'), 'utf8'), 'content');
  assert.equal(readFileSync(occupied, 'utf8'), 'other');
  assert.equal(readFileSync(source, 'utf8'), 'another');
  assert.equal(log.listRuns(1)[0].currentPath, join(input, 'a (1).txt'));

  log.close();
});

test('중간에 멈춘 되돌리기는 다시 실행하면 번호 붙은 파일에서 이어진다', async () => {
  const { output, log, trashed, run, undo, failNextTrash } = setup('a.txt', COPY, RENAME);
  const copied = join(output, 'a.txt');

  await run();

  writeFileSync(copied, 'other');
  failNextTrash();

  const stopped = await undo();

  assert.match(stopped.error ?? '', /휴지통 실패/);
  assert.equal(log.listRuns(1)[0].isPartlyUndone, true);
  assert.equal(log.listRuns(1)[0].currentPath, join(output, 'a (1).txt'));

  const resumed = await undo();

  assert.equal(resumed.error, undefined);
  assert.deepEqual(trashed, [join(output, 'a (1).txt')]);
  assert.equal(readFileSync(copied, 'utf8'), 'other');

  log.close();
});

test('복사본은 휴지통으로 보내고 원본은 남긴다', async () => {
  const { output, source, log, trashed, run, undo } = setup('a.txt', COPY, RENAME);

  await run();

  const { error } = await undo();

  assert.equal(error, undefined);
  assert.deepEqual(trashed, [join(output, 'a.txt')]);
  assert.ok(existsSync(source));

  log.close();
});

test('대소문자만 바꾼 이름도 되돌린다', async () => {
  const { input, log, run, undo } = setup('Photo.txt', ['rename', { template: 'photo' }]);

  await run();

  const { undone, error } = await undo();

  assert.equal(error, undefined);
  assert.equal(undone[0].to, join(input, 'Photo.txt'));

  log.close();
});

test('실패한 실행은 성공한 단계까지 되돌린다', async () => {
  const { output, source, log, run, undo } = setup('a.txt', RENAME, [
    'move',
    { folder: '', subfolder: 'blocked' },
  ]);

  writeFileSync(join(output, 'blocked'), 'file');

  const { status } = await run();
  const { error, undone } = await undo();

  assert.equal(status, 'failed');
  assert.equal(error, undefined);
  assert.equal(undone.length, 1);
  assert.ok(existsSync(source));

  log.close();
});

test('중단된 단계가 남긴 빈 파일은 지우지 않고 알린다', async () => {
  const { output, source, log, undo } = setup('a.txt', MOVE);
  const reserved = join(output, 'a.txt');
  const runId = log.startRun('p', source);
  const stepId = log.startStep({ runId, nodeId: 'n0', operation: 'move', from: source });

  writeFileSync(reserved, '');
  log.planStep(stepId, { to: reserved, size: 7, modifiedAt: Date.now() });
  log.failStep(stepId, '비정상 종료');
  log.finishRun(runId, 'failed');

  const { error, notices } = await undo();

  assert.equal(error, undefined);
  assert.equal(notices.length, 1);
  assert.ok(existsSync(reserved));
  assert.ok(existsSync(source));

  log.close();
});
