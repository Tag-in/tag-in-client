import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as delay } from 'node:timers/promises';
import { after, test } from 'node:test';
import { parsePipeline } from '../src/main/engine/pipeline/index.ts';
import { openRunLog } from '../src/main/engine/run-log/index.ts';
import { runPipeline } from '../src/main/engine/runner/index.ts';
import { startTrigger } from '../src/main/engine/trigger/index.ts';

const base = mkdtempSync(join(tmpdir(), 'tag-in-trigger-'));

after(() => rmSync(base, { recursive: true, force: true }));

function folders() {
  const root = mkdtempSync(join(base, 'case-'));
  const input = join(root, 'in');
  const other = join(root, 'other');
  const output = join(root, 'out');

  mkdirSync(input);
  mkdirSync(other);
  mkdirSync(output);

  return { root, input, other, output, database: join(root, 'log.db') };
}

function pipelineOf(input: string, output: string) {
  const position = { x: 0, y: 0 };
  const nodes = [
    { id: 'watch', type: 'watch', options: { folder: input }, position },
    { id: 'copy', type: 'copy', options: { folder: output }, position },
  ];
  const edges = [{ from: 'watch', fromPort: 'out', to: 'copy' }];

  return parsePipeline({ schemaVersion: 1, id: 'p', name: 'test', nodes, edges });
}

async function session(
  root: string,
  folder: string,
  options: { expected: number; run: boolean },
): Promise<string[]> {
  const pipeline = pipelineOf(folder, join(root, 'out'));
  const log = openRunLog(join(root, 'log.db'));
  const found: string[] = [];
  const errors: Error[] = [];
  const watcher = await startTrigger(
    pipeline,
    [root],
    log,
    (path) => found.push(path),
    (error) => errors.push(error),
  );
  const deadline = Date.now() + 10_000;

  while (found.length < options.expected && Date.now() < deadline) {
    await delay(50);
  }

  await delay(options.expected === 0 ? 3000 : 500);
  await watcher.close();

  if (options.run) {
    for (const path of found) {
      await runPipeline(pipeline, path, [root], log);
    }
  }

  log.close();
  assert.deepEqual(errors, []);

  return found.toSorted();
}

test('꺼진 동안 들어온 파일은 다시 켰을 때 한 번만 처리한다', async () => {
  const { root, input } = folders();
  const old = join(input, 'old.txt');
  const added = join(input, 'new.txt');

  writeFileSync(old, 'old');
  assert.deepEqual(await session(root, input, { expected: 0, run: true }), []);

  writeFileSync(added, 'new');
  writeFileSync(join(input, '.DS_Store'), 'system');
  writeFileSync(join(input, 'a.part'), 'partial');
  mkdirSync(join(input, 'sub'));
  assert.deepEqual(await session(root, input, { expected: 1, run: true }), [added]);
  assert.deepEqual(await session(root, input, { expected: 0, run: true }), []);

  writeFileSync(old, 'edited while off');
  assert.deepEqual(await session(root, input, { expected: 1, run: true }), [old]);
});

test('시작하지 못한 파일은 다시 알리고, 시작한 파일은 실패해도 다시 알리지 않는다', async () => {
  const { root, input, output } = folders();
  const added = join(input, 'a.txt');

  await session(root, input, { expected: 0, run: false });
  writeFileSync(added, 'data');
  assert.deepEqual(await session(root, input, { expected: 1, run: false }), [added]);

  rmSync(output, { recursive: true });
  writeFileSync(output, 'not a folder');
  assert.deepEqual(await session(root, input, { expected: 1, run: true }), [added]);
  assert.deepEqual(await session(root, input, { expected: 0, run: true }), []);
});

test('감시 폴더를 바꾸면 기존 파일은 확인만 한다', async () => {
  const { root, input, other } = folders();

  await session(root, input, { expected: 0, run: true });
  writeFileSync(join(other, 'old.txt'), 'old');

  assert.deepEqual(await session(root, other, { expected: 0, run: true }), []);
});

test('이전 버전 로그는 기록을 남긴 채 올린다', () => {
  const downgrades = [
    'DROP TABLE command_outputs; DROP TABLE queue; DROP TABLE outputs; DROP TABLE files; DROP TABLE watches; PRAGMA user_version = 1;',
    'DROP TABLE command_outputs; DROP TABLE queue; DROP TABLE outputs; PRAGMA user_version = 2;',
    'DROP TABLE command_outputs; DROP TABLE queue; PRAGMA user_version = 3;',
    'DROP TABLE command_outputs; PRAGMA user_version = 4;',
  ];

  for (const downgrade of downgrades) {
    const { database } = folders();
    const before = openRunLog(database);

    before.startRun('p', 'a.txt');
    before.close();

    const db = new DatabaseSync(database);

    db.exec(downgrade);
    db.close();

    const upgraded = openRunLog(database);
    const file = { key: 'a', size: 1, modifiedAt: 1 };

    assert.deepEqual(upgraded.queuedItems('p'), []);
    assert.equal(upgraded.isOutput('p', file), false);
    upgraded.close();

    const reopened = new DatabaseSync(database);
    const runs = reopened.prepare('SELECT * FROM runs').all();
    const version = reopened.prepare('PRAGMA user_version').get();

    reopened.close();

    assert.equal(runs.length, 1);
    assert.equal(version?.user_version, 5);
  }
});
