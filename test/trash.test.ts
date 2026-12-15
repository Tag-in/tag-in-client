import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { after, test } from 'node:test';
import { pathKey } from '../src/main/engine/path-check/index.ts';
import { parsePipeline } from '../src/main/engine/pipeline/index.ts';
import { previewPipeline } from '../src/main/engine/preview/index.ts';
import { describeFile, openRunLog } from '../src/main/engine/run-log/index.ts';
import { retryRun, runPipeline } from '../src/main/engine/runner/index.ts';
import { undoRun } from '../src/main/engine/undo/index.ts';

const base = mkdtempSync(join(tmpdir(), 'tag-in-trash-'));

after(() => rmSync(base, { recursive: true, force: true }));

const position = { x: 0, y: 0 };

function setup() {
  const root = mkdtempSync(join(base, 'case-'));
  const input = join(root, 'in');
  const bin = join(root, 'bin');

  mkdirSync(input);
  mkdirSync(bin);

  const source = join(input, 'a.txt');
  const renamed = join(input, 'b.txt');

  writeFileSync(source, 'content');

  const nodes = [
    { id: 'watch', type: 'watch', options: { folder: input }, position },
    { id: 'rename', type: 'rename', options: { template: 'b' }, position },
    { id: 'trash', type: 'trash', options: {}, position },
  ];
  const edges = [
    { from: 'watch', fromPort: 'out', to: 'rename' },
    { from: 'rename', fromPort: 'out', to: 'trash' },
  ];
  const pipeline = parsePipeline({ schemaVersion: 1, id: 'p', name: 'test', nodes, edges });
  const log = openRunLog(join(root, 'log.db'));
  const binned = join(bin, basename(renamed));

  async function trash(path: string): Promise<void> {
    renameSync(path, join(bin, basename(path)));
  }

  async function fail(): Promise<void> {
    throw new Error('휴지통 실패');
  }

  return { input, source, renamed, binned, pipeline, log, trash, fail };
}

test('휴지통에 버린 실행은 직접 복원한 뒤에 앞 단계까지 되돌린다', async () => {
  const { input, source, renamed, binned, pipeline, log, trash } = setup();

  const { status } = await runPipeline(pipeline, source, [input], log, trash);

  assert.equal(status, 'succeeded');
  assert.ok(existsSync(binned));
  assert.ok(!existsSync(renamed));

  const blocked = await undoRun(1, [input], log, trash);

  assert.match(blocked.error ?? '', /직접 복원/);

  renameSync(binned, renamed);

  const restored = await describeFile(renamed);
  const key = await pathKey(renamed);

  assert.ok(log.isOutput('p', { ...restored!, key }));

  const undone = await undoRun(1, [input], log, trash);

  assert.equal(undone.error, undefined);
  assert.ok(existsSync(source));

  log.close();
});

test('휴지통 이동에 실패하면 파일을 두고, 재시도와 되돌리기가 된다', async () => {
  const { input, source, renamed, binned, pipeline, log, trash, fail } = setup();

  const failed = await runPipeline(pipeline, source, [input], log, fail);

  assert.equal(failed.status, 'failed');
  assert.ok(existsSync(renamed));

  const retried = await retryRun(1, pipeline, [input], log, trash);

  assert.equal(retried.status, 'succeeded');
  assert.ok(existsSync(binned));

  log.close();

  const other = setup();

  await runPipeline(other.pipeline, other.source, [other.input], other.log);

  const undone = await undoRun(1, [other.input], other.log, other.trash);

  assert.equal(undone.error, undefined);
  assert.ok(existsSync(other.source));

  other.log.close();
});

test('미리보기는 파일을 바꾸지 않고, 휴지통 뒤에는 연결할 수 없다', async () => {
  const { input, source, renamed, pipeline, log } = setup();

  const [preview] = await previewPipeline(pipeline, [source], [input]);

  assert.equal(preview.error, undefined);
  assert.deepEqual(preview.steps.at(-1), { operation: 'trash', to: renamed });
  assert.ok(existsSync(source));

  const edges = [...pipeline.edges, { from: 'trash', fromPort: 'out', to: 'rename' }];

  assert.throws(() => parsePipeline({ ...pipeline, edges }), /없는 출력/);

  log.close();
});

function conditionalSetup(otherwise?: string) {
  const root = mkdtempSync(join(base, 'only-'));
  const input = join(root, 'in');
  const bin = join(root, 'bin');

  mkdirSync(input);
  mkdirSync(bin);

  const matching = join(input, 'old.tmp');
  const other = join(input, 'keep.txt');

  writeFileSync(matching, 'content');
  writeFileSync(other, 'content');

  const only = { op: 'expression', source: 'ext == "tmp"' };
  const options = otherwise === undefined ? { only } : { only, otherwise };
  const nodes = [
    { id: 'watch', type: 'watch', options: { folder: input }, position },
    { id: 'trash', type: 'trash', options, position },
  ];
  const edges = [{ from: 'watch', fromPort: 'out', to: 'trash' }];
  const pipeline = parsePipeline({ schemaVersion: 1, id: 'p', name: 'test', nodes, edges });
  const log = openRunLog(join(root, 'log.db'));

  async function trash(path: string): Promise<void> {
    renameSync(path, join(bin, basename(path)));
  }

  return { input, matching, other, bin, pipeline, log, trash };
}

test('조건에 맞는 파일만 휴지통으로 보낸다', async () => {
  const { input, matching, other, bin, pipeline, log, trash } = conditionalSetup();

  const trashed = await runPipeline(pipeline, matching, [input], log, trash);

  assert.equal(trashed.status, 'succeeded');
  assert.ok(existsSync(join(bin, 'old.tmp')));

  const skipped = await runPipeline(pipeline, other, [input], log, trash);

  assert.equal(skipped.status, 'succeeded');
  assert.ok(existsSync(other));
  assert.ok(!existsSync(join(bin, 'keep.txt')));

  log.close();
});

test('조건에 맞지 않을 때 오류 처리를 고르면 실패하고 파일을 둔다', async () => {
  const { input, other, bin, pipeline, log, trash } = conditionalSetup('error');

  const failed = await runPipeline(pipeline, other, [input], log, trash);

  assert.equal(failed.status, 'failed');
  assert.ok(existsSync(other));
  assert.ok(!existsSync(join(bin, 'keep.txt')));

  log.close();
});

test('미리보기도 조건에 맞지 않는 파일은 그대로 둔다', async () => {
  const { input, matching, other, pipeline, log } = conditionalSetup();

  const [matched, unmatched] = await previewPipeline(pipeline, [matching, other], [input]);

  assert.deepEqual(matched.steps.at(-1), { operation: 'trash', to: matching });
  assert.equal(unmatched.steps.at(-1)?.operation, 'stop');
  assert.ok(!unmatched.steps.some(({ operation }) => operation === 'trash'));

  log.close();
});

test('조건을 잘못 쓴 휴지통 옵션은 파이프라인을 읽을 때 거부한다', () => {
  const nodes = [
    { id: 'watch', type: 'watch', options: { folder: '/in' }, position },
    { id: 'trash', type: 'trash', options: { only: { op: 'nope' } }, position },
  ];
  const edges = [{ from: 'watch', fromPort: 'out', to: 'trash' }];

  assert.throws(() => parsePipeline({ schemaVersion: 1, id: 'p', name: 't', nodes, edges }));
});
