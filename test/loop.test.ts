import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { after, test } from 'node:test';
import { parsePipeline, type Pipeline } from '../src/main/engine/pipeline/index.ts';
import { createQueue } from '../src/main/engine/queue/index.ts';
import { openRunLog, type RunLog } from '../src/main/engine/run-log/index.ts';
import { runPipeline } from '../src/main/engine/runner/index.ts';
import { startTrigger } from '../src/main/engine/trigger/index.ts';

const base = mkdtempSync(join(tmpdir(), 'tag-in-loop-'));

after(() => rmSync(base, { recursive: true, force: true }));

function folders() {
  const root = mkdtempSync(join(base, 'case-'));
  const first = join(root, 'first');
  const second = join(root, 'second');

  mkdirSync(first);
  mkdirSync(second);

  return { root, first, second, database: join(root, 'log.db') };
}

function pipelineOf(id: string, watched: string, type: string, options: object): Pipeline {
  const position = { x: 0, y: 0 };
  const nodes = [
    { id: 'watch', type: 'watch', options: { folder: watched }, position },
    { id: 'action', type, options, position },
  ];
  const edges = [{ from: 'watch', fromPort: 'out', to: 'action' }];

  return parsePipeline({ schemaVersion: 1, id, name: id, nodes, edges });
}

async function runFor(
  root: string,
  log: RunLog,
  pipelines: Pipeline[],
  act: () => void,
  expectedRuns: number,
): Promise<number> {
  const errors: Error[] = [];
  let count = 0;

  const queue = createQueue((job) => {
    count += 1;

    return runPipeline(job.pipeline, job.path, [root], log);
  });
  const watchers = await Promise.all(
    pipelines.map((pipeline) =>
      startTrigger(
        pipeline,
        [root],
        log,
        (path) => queue.enqueue(pipeline, path),
        (error) => errors.push(error),
      ),
    ),
  );

  act();

  const deadline = Date.now() + 60_000;

  while (count < expectedRuns && Date.now() < deadline) {
    await delay(100);
  }

  await delay(8000);

  for (const watcher of watchers) {
    await watcher.close();
  }

  await queue.idle();

  assert.deepEqual(errors, []);
  assert.ok(queue.getState().jobs.every((job) => job.status === 'succeeded'));

  return count;
}

async function assertRunsOnce(type: string, options: (watched: string) => object) {
  const { root, first, database } = folders();
  const pipeline = pipelineOf('p', first, type, options(first));
  const log = openRunLog(database);

  const live = await runFor(
    root,
    log,
    [pipeline],
    () => {
      writeFileSync(join(first, 'a.txt'), 'data');
    },
    1,
  );
  const restarted = await runFor(root, log, [pipeline], () => {}, 0);

  log.close();

  assert.equal(live, 1);
  assert.equal(restarted, 0);

  return readdirSync(first).toSorted();
}

test('감시 폴더 안으로 복사해도 한 번만 처리한다', async () => {
  const names = await assertRunsOnce('copy', (folder) => ({ folder }));

  assert.deepEqual(names, ['a (1).txt', 'a.txt']);
});

test('감시 폴더 안에서 이름을 바꿔도 한 번만 처리한다', async () => {
  const names = await assertRunsOnce('rename', () => ({ template: '${name}-done' }));

  assert.deepEqual(names, ['a-done.txt']);
});

test('두 파이프라인이 주고받아도 반복되지 않는다', async () => {
  const { root, first, second, database } = folders();
  const forward = pipelineOf('forward', first, 'copy', { folder: second });
  const backward = pipelineOf('backward', second, 'copy', { folder: first });
  const log = openRunLog(database);

  const count = await runFor(
    root,
    log,
    [forward, backward],
    () => {
      writeFileSync(join(first, 'a.txt'), 'data');
    },
    2,
  );

  log.close();

  assert.equal(count, 2);
  assert.ok(existsSync(join(first, 'a (1).txt')));
  assert.deepEqual(readdirSync(second), ['a.txt']);
});

test('10분에 1,000회를 넘으면 파일을 두고 실행하지 않는다', async () => {
  const { root, first, second, database } = folders();
  const pipeline = pipelineOf('p', first, 'move', { folder: second });
  const source = join(first, 'a.txt');
  const log = openRunLog(database);

  writeFileSync(source, 'data');

  for (let count = 0; count < 999; count += 1) {
    log.startRun('p', source);
  }

  const allowed = await runPipeline(pipeline, source, [root], log);

  assert.equal(allowed.status, 'succeeded');

  writeFileSync(source, 'data');

  await assert.rejects(runPipeline(pipeline, source, [root], log), /1000회/);

  log.close();

  assert.ok(existsSync(source));
});
