import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setImmediate as nextTick, setTimeout as delay } from 'node:timers/promises';
import { after, test } from 'node:test';
import { parsePipeline, type Pipeline } from '../src/main/engine/pipeline/index.ts';
import { createQueue, logStore, resumeQueued } from '../src/main/engine/queue/index.ts';
import { describeFile, openRunLog, type RunLog } from '../src/main/engine/run-log/index.ts';
import { runPipeline } from '../src/main/engine/runner/index.ts';
import { startTrigger } from '../src/main/engine/trigger/index.ts';

const base = mkdtempSync(join(tmpdir(), 'tag-in-queue-'));

after(() => rmSync(base, { recursive: true, force: true }));

function setup() {
  const root = mkdtempSync(join(base, 'case-'));
  const input = join(root, 'in');
  const output = join(root, 'out');
  const database = join(root, 'log.db');
  const position = { x: 0, y: 0 };

  mkdirSync(input);
  mkdirSync(output);

  const nodes = [
    { id: 'watch', type: 'watch', options: { folder: input }, position },
    { id: 'copy', type: 'copy', options: { folder: output }, position },
  ];
  const edges = [{ from: 'watch', fromPort: 'out', to: 'copy' }];
  const pipeline = parsePipeline({ schemaVersion: 1, id: 'p', name: 'test', nodes, edges });

  return { root, input, output, database, pipeline };
}

function queueOf(root: string, log: RunLog, ran: string[]) {
  return createQueue(
    (job) => {
      ran.push(job.path);

      return runPipeline(job.pipeline, job.path, [root], log);
    },
    logStore(log),
    undefined,
    1,
  );
}

async function saveWhileStopped(
  pipeline: Pipeline,
  database: string,
  paths: string[],
): Promise<void> {
  const log = openRunLog(database);
  const queue = createQueue(async () => ({ status: 'succeeded' }), logStore(log));

  await queue.stop();

  for (const path of paths) {
    queue.enqueue(pipeline, path);
    queue.enqueue(pipeline, path);
  }

  assert.equal(queue.getState().jobs.length, paths.length);
  log.close();
}

async function restart(root: string, database: string, pipeline: Pipeline) {
  const log = openRunLog(database);
  const ran: string[] = [];
  const errors: string[] = [];
  const queue = queueOf(root, log, ran);
  const controller = new AbortController();
  const resuming = resumeQueued(
    pipeline.id,
    log,
    (saved, path) => queue.enqueue(saved, path),
    (error) => errors.push(error.message),
    controller.signal,
  );
  const watcher = await startTrigger(
    pipeline,
    [root],
    log,
    (path) => queue.enqueue(pipeline, path),
    (error) => errors.push(error.message),
  );

  await resuming;
  await delay(3000);
  await watcher.close();
  await queue.idle();

  const left = log.queuedItems(pipeline.id);

  log.close();

  return { ran, errors, left };
}

test('대기 중에 꺼진 항목은 다시 켰을 때 들어온 순서대로 한 번만 처리한다', async () => {
  const { root, input, output, database, pipeline } = setup();
  const first = join(input, 'b.txt');
  const second = join(input, 'a.txt');
  const log = openRunLog(database);
  const watcher = await startTrigger(pipeline, [root], log, assert.fail, assert.fail);

  await watcher.close();
  log.close();

  writeFileSync(first, 'first');
  writeFileSync(second, 'second');
  await saveWhileStopped(pipeline, database, [first, second]);

  const { ran, errors, left } = await restart(root, database, pipeline);

  assert.deepEqual(ran, [first, second]);
  assert.deepEqual(errors, []);
  assert.deepEqual(left, []);
  assert.ok(existsSync(join(output, 'a.txt')));
});

test('사라진 파일의 저장 항목은 알리고 지운다', async () => {
  const { root, input, database, pipeline } = setup();
  const gone = join(input, 'gone.txt');

  await saveWhileStopped(pipeline, database, [gone]);

  const { ran, errors, left } = await restart(root, database, pipeline);

  assert.deepEqual(ran, []);
  assert.deepEqual(left, []);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /파일이 없습니다/);
});

test('취소한 항목은 실행하지 않고 다시 켜도 처리하지 않는다', async () => {
  const { root, input, database, pipeline } = setup();
  const running = join(input, 'a.txt');
  const cancelled = join(input, 'b.txt');
  const ran: string[] = [];

  const log = openRunLog(database);
  const watcher = await startTrigger(pipeline, [root], log, assert.fail, assert.fail);

  await watcher.close();
  writeFileSync(running, 'a');
  writeFileSync(cancelled, 'b');

  const queue = queueOf(root, log, ran);

  queue.enqueue(pipeline, running);
  queue.enqueue(pipeline, cancelled);
  assert.equal(await queue.cancel(2), true);
  assert.equal(await queue.cancel(1), true);
  await queue.idle();
  log.close();

  const restarted = await restart(root, database, pipeline);

  assert.deepEqual(ran, [running]);
  assert.deepEqual(restarted.ran, []);
  assert.deepEqual(restarted.left, []);
});

test('대기 항목만 한 번에 취소하고 실행 중인 항목은 계속한다', async () => {
  const { root, input, database, pipeline } = setup();
  const paths = ['a.txt', 'b.txt', 'c.txt'].map((name) => join(input, name));
  const ran: string[] = [];
  const log = openRunLog(database);

  for (const path of paths) {
    writeFileSync(path, 'x');
  }

  const queue = queueOf(root, log, ran);

  for (const path of paths) {
    queue.enqueue(pipeline, path);
  }

  await queue.cancelWaiting([1, 2, 3]);
  await queue.idle();
  log.close();

  const restarted = await restart(root, database, pipeline);

  assert.deepEqual(ran, [paths[0]]);
  assert.deepEqual(restarted.ran, []);
  assert.deepEqual(restarted.left, []);
});

test('실행을 시작한 항목은 꺼져도 다시 실행하지 않는다', async () => {
  const { root, input, database, pipeline } = setup();
  const source = join(input, 'a.txt');
  const log = openRunLog(database);
  const watcher = await startTrigger(pipeline, [root], log, assert.fail, assert.fail);

  await watcher.close();
  writeFileSync(source, 'a');

  const queue = createQueue(async () => {
    await nextTick();

    return { status: 'succeeded' };
  }, logStore(log));

  await queue.stop();
  queue.enqueue(pipeline, source);

  log.startRun(pipeline.id, source, await describeFile(source));
  log.close();

  const restarted = await restart(root, database, pipeline);

  assert.deepEqual(restarted.ran, []);
  assert.deepEqual(restarted.left, []);
});
