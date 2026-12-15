import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { rm } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { after, test, type TestContext } from 'node:test';
import { createMonitor } from '../src/main/engine/monitor/index.ts';
import { parsePipeline } from '../src/main/engine/pipeline/index.ts';
import { openRunLog } from '../src/main/engine/run-log/index.ts';

const base = mkdtempSync(join(tmpdir(), 'tag-in-monitor-'));

after(() => rmSync(base, { recursive: true, force: true }));

function pipelineOf(id: string, input: string, output: string) {
  const position = { x: 0, y: 0 };
  const nodes = [
    { id: 'watch', type: 'watch', options: { folder: input }, position },
    { id: 'copy', type: 'copy', options: { folder: output }, position },
  ];
  const edges = [{ from: 'watch', fromPort: 'out', to: 'copy' }];

  return parsePipeline({ schemaVersion: 1, id, name: id, nodes, edges });
}

function setup(context: TestContext) {
  const root = mkdtempSync(join(base, 'case-'));
  const input = join(root, 'in');
  const first = join(root, 'first');
  const second = join(root, 'second');
  const data = join(root, 'data');

  for (const folder of [input, first, second, data]) {
    mkdirSync(folder);
  }

  const log = openRunLog(join(data, 'logs.db'));
  const limited: string[] = [];
  const monitor = createMonitor({
    log,
    dataDir: data,
    trash: async () => {},
    onBlocked: (id) => limited.push(id),
  });

  context.after(async () => {
    await monitor.stop();
    log.close();
  });

  return { root, input, first, second, data, log, limited, monitor };
}

async function until(condition: () => boolean): Promise<void> {
  const deadline = Date.now() + 20_000;

  while (!condition() && Date.now() < deadline) {
    await delay(50);
  }

  assert.ok(condition());
}

test('같은 폴더를 두 파이프라인이 감시하면 둘 다 처리하고, 하나를 꺼도 남은 쪽은 감시한다', async (context) => {
  const { root, input, first, second, monitor } = setup(context);
  const one = pipelineOf('one', input, first);
  const two = pipelineOf('two', input, second);

  await monitor.sync([one, two], [root]);
  writeFileSync(join(input, 'a.txt'), 'a');
  await until(() => existsSync(join(first, 'a.txt')) && existsSync(join(second, 'a.txt')));

  await monitor.disable('one');
  writeFileSync(join(input, 'b.txt'), 'b');
  await until(() => existsSync(join(second, 'b.txt')));

  assert.equal(existsSync(join(first, 'b.txt')), false);
});

test('끄면 대기 항목을 취소하고, 다시 켜면 꺼진 동안의 파일은 처리하지 않는다', async (context) => {
  const { root, input, first, log, monitor } = setup(context);
  const pipeline = pipelineOf('one', input, first);
  const saved = join(input, 'saved.txt');

  writeFileSync(saved, 'saved');
  log.saveQueued('one', { path: saved, pipeline: JSON.stringify(pipeline) });
  await monitor.disable('one');
  assert.deepEqual(log.queuedItems('one'), []);

  await monitor.sync([pipeline], [root]);
  await monitor.disable('one');
  writeFileSync(join(input, 'while-off.txt'), 'off');

  await monitor.sync([pipeline], [root]);
  writeFileSync(join(input, 'after.txt'), 'after');
  await until(() => existsSync(join(first, 'after.txt')));
  await monitor.rescan();
  await delay(3000);

  assert.deepEqual(readdirSync(first), ['after.txt']);
});

test('폴더 문제로 멈췄다가 복구되면 그동안 들어온 파일을 처리한다', async (context) => {
  const { root, input, first, monitor } = setup(context);
  const pipeline = pipelineOf('one', input, first);

  await monitor.sync([pipeline], [root]);
  await monitor.sync([], [root]);
  writeFileSync(join(input, 'paused.txt'), 'paused');
  await monitor.sync([pipeline], [root]);

  await until(() => existsSync(join(first, 'paused.txt')));
});

test('실행 횟수 상한을 넘으면 해당 파이프라인만 멈추고 알린다', async (context) => {
  const { root, input, first, log, limited, monitor } = setup(context);
  const pipeline = pipelineOf('one', input, first);

  for (let count = 0; count < 1000; count += 1) {
    log.startRun('one', join(root, `${count}`));
  }

  await monitor.sync([pipeline], [root]);
  writeFileSync(join(input, 'over.txt'), 'over');
  await until(() => limited.length === 1);

  assert.match(monitor.activity('one').problem ?? '', /1000회/);
  assert.equal(log.queuedItems('one').length, 1);
});

test('앱 데이터 폴더는 감시하지 않는다', async (context) => {
  const { root, data, first, monitor } = setup(context);

  await monitor.sync([pipelineOf('one', data, first)], [root]);

  assert.match(monitor.activity('one').problem ?? '', /앱 데이터 폴더/);
});

test('켜진 파이프라인이 바뀌면 다시 감시하고, 새 감시 폴더의 기존 파일은 두고 새 파일만 처리한다', async (context) => {
  const { root, input, first, second, monitor } = setup(context);
  const other = join(root, 'other');

  mkdirSync(other);
  writeFileSync(join(other, 'old.txt'), 'old');
  await monitor.sync([pipelineOf('one', input, first)], [root]);
  await monitor.sync([pipelineOf('one', other, second)], [root]);
  writeFileSync(join(other, 'new.txt'), 'new');
  await until(() => existsSync(join(second, 'new.txt')));
  await delay(3000);

  assert.deepEqual(readdirSync(second), ['new.txt']);
});

test('실패한 실행을 재시도하고, 여러 실행은 하나가 실패해도 나머지를 되돌린다', async (context) => {
  const { root, input, first, monitor } = setup(context);
  const allowed = join(root, 'allowed');

  mkdirSync(allowed);

  const broken = pipelineOf('one', input, first);
  const fixed = pipelineOf('one', input, allowed);

  await monitor.sync([broken], [input, allowed]);
  writeFileSync(join(input, 'a.txt'), 'a');
  await until(() => monitor.history(10)[0]?.status === 'failed');

  const [failed] = monitor.history(10);
  const result = await monitor.retry(failed.id, async () => fixed, [input, allowed]);

  assert.equal(result.status, 'succeeded');
  assert.equal(monitor.activity('one').problem, undefined);

  await monitor.sync([fixed], [input, allowed]);
  writeFileSync(join(input, 'b.txt'), 'b');
  await until(() => monitor.history(10).filter((run) => run.status === 'succeeded').length === 2);

  const ids = monitor.history(10).map((run) => run.id);

  writeFileSync(join(allowed, 'b.txt'), 'edited');

  const outcomes = await monitor.undo(ids, [input, allowed], (path) => rm(path));

  assert.deepEqual(
    outcomes.map(({ error }) => error === undefined),
    [false, true],
  );
  assert.deepEqual(readdirSync(allowed), ['b.txt']);
});

test('되돌리는 동안에는 새 파일을 처리하지 않는다', async (context) => {
  const { root, input, first, monitor } = setup(context);
  const release = Promise.withResolvers<void>();

  await monitor.sync([pipelineOf('one', input, first)], [root]);
  writeFileSync(join(input, 'a.txt'), 'a');
  await until(() => monitor.history(1)[0]?.status === 'succeeded');

  const [{ id }] = monitor.history(1);
  const undoing = monitor.undo([id], [root], async (path) => {
    await release.promise;
    await rm(path);
  });

  writeFileSync(join(input, 'b.txt'), 'b');
  await until(() => monitor.queued().length === 1);
  await delay(500);
  assert.equal(existsSync(join(first, 'b.txt')), false);

  release.resolve();
  await undoing;
  await until(() => existsSync(join(first, 'b.txt')));
});

test('모두 멈춘 동안 들어온 파일은 다시 시작하면 처리한다', async (context) => {
  const { root, input, first, monitor } = setup(context);
  const pipeline = pipelineOf('one', input, first);

  await monitor.sync([pipeline], [root]);
  writeFileSync(join(input, 'a.txt'), 'a');
  await until(() => existsSync(join(first, 'a.txt')));

  await monitor.sync([], [root]);
  writeFileSync(join(input, 'b.txt'), 'b');
  await delay(3_000);

  assert.equal(existsSync(join(first, 'b.txt')), false);

  await monitor.sync([pipeline], [root]);
  await until(() => existsSync(join(first, 'b.txt')));

  assert.deepEqual(readdirSync(first).sort(), ['a.txt', 'b.txt']);
});

test('하위 폴더를 볼 때는 앱 데이터 폴더를 품은 폴더를 감시하지 않는다', async (context) => {
  const { root, first, monitor } = setup(context);
  const pipeline = pipelineOf('one', root, first);

  pipeline.nodes[0].options.depth = 1;
  await monitor.sync([pipeline], [root]);

  assert.match(monitor.activity('one').problem ?? '', /앱 데이터 폴더/);
});
