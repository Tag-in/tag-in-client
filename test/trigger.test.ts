import assert from 'node:assert/strict';
import {
  createWriteStream,
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pipeline } from 'node:stream/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { after, test } from 'node:test';
import { ZipFile } from 'yazl';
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

function pipelineOf(input: string, output: string, options: Record<string, unknown> = {}) {
  const position = { x: 0, y: 0 };
  const nodes = [
    { id: 'watch', type: 'watch', options: { folder: input, ...options }, position },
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

test('깊이를 늘리면 기존 하위 파일은 두고, 해제한 폴더 안은 처리하지 않는다', async (context) => {
  const { root, input, database } = folders();
  const position = { x: 0, y: 0 };
  const nodesOf = (depth?: number) => [
    { id: 'watch', type: 'watch', options: { folder: input, depth }, position },
    { id: 'unzip', type: 'unzip', options: { folder: input }, position },
  ];
  const edges = [{ from: 'watch', fromPort: 'out', to: 'unzip' }];
  const base = { schemaVersion: 1, id: 'p', name: 'test', edges };
  const shallow = parsePipeline({ ...base, nodes: nodesOf(0) });
  const deeper = parsePipeline({ ...base, nodes: nodesOf(2) });
  const log = openRunLog(database);
  const found: string[] = [];
  const archive = join(input, 'pack.zip');
  const fail = (error: Error) => assert.fail(error);

  context.after(() => log.close());

  const first = await startTrigger(shallow, [root], log, (path) => found.push(path), fail);

  await first.close();
  mkdirSync(join(input, 'sub'));
  writeFileSync(join(input, 'sub', 'old.txt'), 'old');

  const second = await startTrigger(deeper, [root], log, (path) => found.push(path), fail);

  context.after(() => second.close());

  const zip = new ZipFile();

  zip.addBuffer(Buffer.from('data'), 'inside.txt');
  zip.end();
  await pipeline(zip.outputStream, createWriteStream(archive));

  const deadline = Date.now() + 10_000;

  while (found.length < 1 && Date.now() < deadline) {
    await delay(50);
  }

  assert.deepEqual(found, [archive]);

  const run = await runPipeline(deeper, archive, [root], log);

  assert.equal(run.status, 'succeeded');
  await delay(3500);

  assert.deepEqual(found, [archive]);
  assert.ok(existsSync(join(input, 'pack', 'inside.txt')));
});

test('감시 조건은 허용된 이벤트와 완료 시간, 파일 이름 패턴만 받는다', () => {
  const { input, output } = folders();

  for (const options of [
    { stableMs: 499 },
    { stableMs: 60001 },
    { event: 'unlink' },
    { patterns: ['dir/*'] },
    { patterns: ['!'] },
    { caseSensitive: 1 },
  ]) {
    assert.throws(() => pipelineOf(input, output, options));
  }

  assert.doesNotThrow(() =>
    pipelineOf(input, output, {
      stableMs: 60000,
      patterns: ['*.pdf', '!draft*'],
      event: 'both',
      caseSensitive: true,
    }),
  );
});

test('변경만 감시하면 재시작 때 새 파일과 제외 패턴을 건너뛴다', async () => {
  const { input, output, root, database } = folders();
  const pipeline = pipelineOf(input, output, {
    event: 'change',
    patterns: ['*.txt', '!skip*'],
    stableMs: 500,
  });
  const log = openRunLog(database);
  const found: string[] = [];
  const changed = join(input, 'old.txt');
  const excluded = join(input, 'skip.txt');
  const added = join(input, 'new.txt');

  writeFileSync(changed, 'old');
  writeFileSync(excluded, 'old');

  const first = await startTrigger(pipeline, [root], log, assert.fail, assert.fail);

  await first.close();
  writeFileSync(changed, 'edited');
  writeFileSync(excluded, 'edited');
  writeFileSync(added, 'new');

  const second = await startTrigger(pipeline, [root], log, (path) => found.push(path), assert.fail);

  try {
    await second.rescan();
    await delay(1600);
    assert.deepEqual(found, [changed]);

    writeFileSync(added, 'edited after restart');
    await delay(1600);
  } finally {
    await second.close();
    log.close();
  }

  assert.deepEqual(found, [changed, added]);
});
