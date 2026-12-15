import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { parsePipeline } from '../src/main/engine/pipeline/index.ts';
import { openRunLog } from '../src/main/engine/run-log/index.ts';
import { runPipeline } from '../src/main/engine/runner/index.ts';
import { nextRun, startTrigger, type Clock } from '../src/main/engine/trigger/index.ts';

const base = mkdtempSync(join(tmpdir(), 'tag-in-schedule-'));

after(() => rmSync(base, { recursive: true, force: true }));

function folders() {
  const root = mkdtempSync(join(base, 'case-'));
  const input = join(root, 'in');
  const output = join(root, 'out');

  mkdirSync(input);
  mkdirSync(output);

  return { root, input, output };
}

function scheduled(input: string, output: string, schedule: Record<string, unknown>) {
  const position = { x: 0, y: 0 };
  const options = { folder: input, ...schedule };
  const nodes = [
    { id: 'schedule', type: 'schedule', options, position },
    { id: 'copy', type: 'copy', options: { folder: output }, position },
  ];
  const edges = [{ from: 'schedule', fromPort: 'out', to: 'copy' }];

  return parsePipeline({ schemaVersion: 1, id: 'p', name: 'test', nodes, edges });
}

function clockAt(start: string): Clock & { set(time: string): void } {
  let current = new Date(start);

  return {
    now: () => current,
    tickMs: 3_600_000,
    set(time: string): void {
      current = new Date(time);
    },
  };
}

test('매일 예약은 오늘 시각이 지났으면 내일로 잡는다', () => {
  const schedule = { repeat: 'daily', time: '09:30' } as const;

  assert.deepEqual(nextRun(schedule, new Date(2026, 11, 15, 8, 0)), new Date(2026, 11, 15, 9, 30));
  assert.deepEqual(nextRun(schedule, new Date(2026, 11, 15, 9, 30)), new Date(2026, 11, 16, 9, 30));
  assert.deepEqual(nextRun(schedule, new Date(2026, 11, 15, 23, 0)), new Date(2026, 11, 16, 9, 30));
});

test('매주 예약은 고른 요일로 잡는다', () => {
  const monday = { repeat: 'weekly', time: '07:00', weekday: '1' } as const;
  const tuesday = new Date(2026, 11, 15, 12, 0);

  assert.equal(tuesday.getDay(), 2);
  assert.deepEqual(nextRun(monday, tuesday), new Date(2026, 11, 21, 7, 0));
  assert.deepEqual(nextRun(monday, new Date(2026, 11, 21, 6, 0)), new Date(2026, 11, 21, 7, 0));
  assert.deepEqual(nextRun(monday, new Date(2026, 11, 21, 7, 0)), new Date(2026, 11, 28, 7, 0));
});

test('간격 예약은 지금부터 분 단위로 더한다', () => {
  const schedule = { repeat: 'interval', every: 90 } as const;
  const from = new Date(2026, 11, 15, 8, 0);

  assert.deepEqual(nextRun(schedule, from), new Date(2026, 11, 15, 9, 30));
});

test('초 단위 간격과 cron식 예약은 다음 시각을 잡는다', () => {
  const from = new Date(2026, 11, 15, 8, 0, 0);

  assert.deepEqual(
    nextRun({ repeat: 'seconds', seconds: 5 }, from),
    new Date(2026, 11, 15, 8, 0, 5),
  );
  assert.deepEqual(
    nextRun({ repeat: 'cron', cron: '*/10 * * * *' }, from),
    new Date(2026, 11, 15, 8, 10),
  );
});

test('예약 노드는 반복에 필요한 값이 없으면 저장하지 못한다', () => {
  const input = join(base, 'validation');
  const attempt = (schedule: Record<string, unknown>) => () => scheduled(input, input, schedule);

  assert.doesNotThrow(attempt({ repeat: 'daily', time: '09:00' }));
  assert.doesNotThrow(attempt({ repeat: 'weekly', time: '09:00', weekday: '0' }));
  assert.doesNotThrow(attempt({ repeat: 'interval', every: 30 }));
  assert.throws(attempt({ repeat: 'daily' }), /시각/);
  assert.throws(attempt({ repeat: 'weekly', time: '09:00' }), /요일/);
  assert.throws(attempt({ repeat: 'interval' }), /간격/);
  assert.throws(attempt({ repeat: 'daily', time: '25:00' }), /time/);
  assert.throws(attempt({ repeat: 'interval', every: 0 }), /every/);
  assert.doesNotThrow(attempt({ repeat: 'seconds', seconds: 5 }));
  assert.doesNotThrow(attempt({ repeat: 'cron', cron: '0 9 * * 1-5' }));
  assert.throws(attempt({ repeat: 'seconds' }), /간격/);
  assert.throws(attempt({ repeat: 'seconds', seconds: 0 }), /seconds/);
  assert.throws(attempt({ repeat: 'cron' }), /cron/);
  assert.throws(attempt({ repeat: 'cron', cron: '99 * * * *' }), /분/);
});

test('처음 켠 때는 실행하지 않고 시각이 되면 폴더의 파일을 한 번 넣는다', async () => {
  const { root, input, output } = folders();

  writeFileSync(join(input, 'a.txt'), 'a');
  writeFileSync(join(input, 'b.txt'), 'b');

  const pipeline = scheduled(input, output, { repeat: 'daily', time: '09:00' });
  const log = openRunLog(join(root, 'log.db'));
  const clock = clockAt('2026-12-15T00:00:00');
  const found: string[] = [];
  const errors: Error[] = [];
  const trigger = await startTrigger(
    pipeline,
    [root],
    log,
    (path) => found.push(path),
    (error) => errors.push(error),
    clock,
  );

  assert.equal(found.length, 0);

  clock.set('2026-12-15T08:59:00');
  await trigger.rescan();

  assert.equal(found.length, 0);

  clock.set('2026-12-15T09:01:00');
  await trigger.rescan();

  assert.deepEqual(
    found.map((path) => path.slice(input.length + 1)),
    ['a.txt', 'b.txt'],
  );

  await trigger.rescan();

  assert.equal(found.length, 2);
  assert.deepEqual(errors, []);
  assert.ok(Number(log.scheduleOf('p')?.nextRun) > clock.now().getTime());

  await trigger.close();
  log.close();
});

test('꺼져 있는 동안 밀린 예약은 여러 번이어도 한 번만 실행한다', async () => {
  const { root, input, output } = folders();
  const pipeline = scheduled(input, output, { repeat: 'interval', every: 60 });
  const log = openRunLog(join(root, 'log.db'));
  const clock = clockAt('2026-12-15T00:00:00');
  const found: string[] = [];
  const first = await startTrigger(pipeline, [root], log, () => undefined, assert.fail, clock);

  await first.close();

  writeFileSync(join(input, 'late.txt'), 'late');
  clock.set('2026-12-17T00:00:00');

  const second = await startTrigger(
    pipeline,
    [root],
    log,
    (path) => found.push(path),
    assert.fail,
    clock,
  );

  assert.equal(found.length, 1);

  await second.rescan();

  assert.equal(found.length, 1);

  await second.close();
  log.close();
});

test('이미 처리한 파일은 다음 예약에서 다시 넣지 않는다', async () => {
  const { root, input, output } = folders();

  writeFileSync(join(input, 'a.txt'), 'a');

  const pipeline = scheduled(input, output, { repeat: 'interval', every: 60 });
  const log = openRunLog(join(root, 'log.db'));
  const clock = clockAt('2026-12-15T00:00:00');
  const found: string[] = [];
  const trigger = await startTrigger(
    pipeline,
    [root],
    log,
    (path) => found.push(path),
    assert.fail,
    clock,
  );

  clock.set('2026-12-15T01:30:00');
  await trigger.rescan();

  assert.equal(found.length, 1);

  await runPipeline(pipeline, found[0], [root], log);

  clock.set('2026-12-15T03:00:00');
  await trigger.rescan();

  assert.equal(found.length, 1);

  writeFileSync(join(input, 'b.txt'), 'b');

  clock.set('2026-12-15T04:30:00');
  await trigger.rescan();

  assert.equal(found.length, 2);

  await trigger.close();
  log.close();
});

test('초 단위 간격은 시각이 될 때마다 새 파일만 넣는다', async () => {
  const { root, input, output } = folders();
  const pipeline = scheduled(input, output, { repeat: 'seconds', seconds: 5 });
  const log = openRunLog(join(root, 'log.db'));
  const clock = clockAt('2026-12-15T00:00:00');
  const found: string[] = [];
  const trigger = await startTrigger(
    pipeline,
    [root],
    log,
    (path) => found.push(path),
    assert.fail,
    clock,
  );

  writeFileSync(join(input, 'a.txt'), 'a');
  clock.set('2026-12-15T00:00:04');
  await trigger.rescan();

  assert.equal(found.length, 0);

  clock.set('2026-12-15T00:00:05');
  await trigger.rescan();

  assert.equal(found.length, 1);

  await trigger.close();
  log.close();
});

test('예약을 바꾸면 밀린 시각을 버리고 새로 잡는다', async () => {
  const { root, input, output } = folders();
  const log = openRunLog(join(root, 'log.db'));
  const clock = clockAt('2026-12-15T00:00:00');
  const found: string[] = [];

  writeFileSync(join(input, 'a.txt'), 'a');

  const before = scheduled(input, output, { repeat: 'interval', every: 60 });
  const first = await startTrigger(before, [root], log, () => undefined, assert.fail, clock);

  await first.close();

  clock.set('2026-12-16T00:00:00');

  const after = scheduled(input, output, { repeat: 'daily', time: '09:00' });
  const second = await startTrigger(
    after,
    [root],
    log,
    (path) => found.push(path),
    assert.fail,
    clock,
  );

  assert.equal(found.length, 0);

  await second.close();
  log.close();
});

test('끄면 예약 기록을 지워 다시 켠 때 처음처럼 시작한다', async () => {
  const { root, input, output } = folders();
  const pipeline = scheduled(input, output, { repeat: 'interval', every: 60 });
  const log = openRunLog(join(root, 'log.db'));
  const clock = clockAt('2026-12-15T00:00:00');
  const trigger = await startTrigger(pipeline, [root], log, () => undefined, assert.fail, clock);

  await trigger.close();

  assert.notEqual(log.scheduleOf('p'), undefined);

  log.forgetWatch('p');

  assert.equal(log.scheduleOf('p'), undefined);

  log.close();
});

test('cron 예약은 DB를 다시 열어도 밀린 시각을 한 번만 처리한다', async () => {
  const { root, input, output } = folders();
  const pipeline = scheduled(input, output, { repeat: 'cron', cron: '0 9 * * 1-5' });
  const database = join(root, 'log.db');
  const log = openRunLog(database);
  const clock = clockAt('2026-12-14T08:00:00');
  const first = await startTrigger(pipeline, [root], log, assert.fail, assert.fail, clock);

  await first.close();
  log.close();

  const path = join(input, 'late.txt');

  writeFileSync(path, 'late');
  clock.set('2026-12-16T10:00:00');

  const reopened = openRunLog(database);
  const found: string[] = [];
  const second = await startTrigger(
    pipeline,
    [root],
    reopened,
    (file) => found.push(file),
    assert.fail,
    clock,
  );

  await second.rescan();
  await second.close();
  reopened.close();

  assert.deepEqual(found, [path]);
});
