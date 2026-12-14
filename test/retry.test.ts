import assert from 'node:assert/strict';
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { parsePipeline } from '../src/main/engine/pipeline/index.ts';
import { openRunLog } from '../src/main/engine/run-log/index.ts';
import { retryRun, runPipeline } from '../src/main/engine/runner/index.ts';
import { undoRun } from '../src/main/engine/undo/index.ts';

const base = mkdtempSync(join(tmpdir(), 'tag-in-retry-'));

after(() => rmSync(base, { recursive: true, force: true }));

function node(id: string, type: string, options: object) {
  return { id, type, options, position: { x: 0, y: 0 } };
}

function setup() {
  const root = mkdtempSync(join(base, 'case-'));
  const input = join(root, 'in');
  const output = join(root, 'out');
  const source = join(input, 'a.txt');

  mkdirSync(input);
  writeFileSync(source, 'content');

  function pipelineWith(renameId = 'rename', id = 'p') {
    const nodes = [
      node('watch', 'watch', { folder: input }),
      node(renameId, 'rename', { template: 'x_${name}' }),
      node('move', 'move', { folder: output }),
    ];
    const edges = [
      { from: 'watch', fromPort: 'out', to: renameId },
      { from: renameId, fromPort: 'out', to: 'move' },
    ];

    return parsePipeline({ schemaVersion: 1, id, name: 'test', nodes, edges });
  }

  const log = openRunLog(join(root, 'log.db'));
  const allowed = [input, output];
  const run = () => runPipeline(pipelineWith(), source, allowed, log);
  const retry = (pipeline = pipelineWith()) => retryRun(1, pipeline, allowed, log);
  const renamed = join(input, 'x_a.txt');
  const moved = join(output, 'x_a.txt');

  return { input, output, source, renamed, moved, log, allowed, run, retry, pipelineWith };
}

test('실패한 단계부터 이어서 실행해 이름이 두 번 바뀌지 않는다', async () => {
  const { output, moved, renamed, log, run, retry } = setup();

  const first = await run();

  mkdirSync(output);

  const second = await retry();

  assert.equal(first.status, 'failed');
  assert.equal(second.status, 'succeeded');
  assert.ok(existsSync(moved));
  assert.ok(!existsSync(renamed));
  assert.equal(log.listRuns(10).length, 1);
  assert.equal(log.findRun(1)?.status, 'succeeded');
  log.close();
});

test('재시도한 실행은 되돌리기 한 번으로 처음 위치까지 돌아간다', async () => {
  const { output, source, moved, log, allowed, run, retry } = setup();

  await run();
  await retry();
  mkdirSync(output);
  await retry();

  const { error } = await undoRun(1, allowed, log, async (path) => unlinkSync(path));

  assert.equal(error, undefined);
  assert.ok(existsSync(source));
  assert.ok(!existsSync(moved));
  log.close();
});

test('재시도할 수 없는 경우에는 파일을 건드리지 않는다', async () => {
  const { output, renamed, log, run, retry, pipelineWith } = setup();

  await run();
  mkdirSync(output);

  await assert.rejects(retry(pipelineWith('other')), /끝난 단계/);
  await assert.rejects(retry(pipelineWith('rename', 'q')), /다른 파이프라인/);
  appendFileSync(renamed, 'changed');
  await assert.rejects(retry(), /바뀌었습니다/);
  unlinkSync(renamed);
  await assert.rejects(retry(), /파일이 없습니다/);
  assert.equal(log.findRun(1)?.status, 'failed');
  log.close();
});

test('성공한 실행은 재시도하지 않는다', async () => {
  const { output, log, run, retry } = setup();

  mkdirSync(output);
  await run();

  await assert.rejects(retry(), /실패한 실행만/);
  log.close();
});

test('단계를 기록하기 전에 중단된 실행은 처음부터 실행한다', async () => {
  const { output, source, moved, log, retry } = setup();

  mkdirSync(output);
  log.startRun('p', source);
  log.finishRun(1, 'failed');

  const result = await retry();

  assert.equal(result.status, 'succeeded');
  assert.ok(existsSync(moved));
  log.close();
});
