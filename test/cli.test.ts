import assert from 'node:assert/strict';
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as delay } from 'node:timers/promises';
import { after, test } from 'node:test';
import { openRunLog } from '../src/main/engine/run-log/index.ts';

const MAIN = resolve(import.meta.dirname, '../src/main/cli/main.ts');
const base = mkdtempSync(join(tmpdir(), 'tag-in-cli-'));
const children: Cli[] = [];

after(async () => {
  for (const cli of children) {
    cli.child.kill('SIGKILL');
    await cli.closed;
  }

  rmSync(base, { recursive: true, force: true });
});

function setup(action = 'move', destination?: string) {
  const root = mkdtempSync(join(base, 'case-'));
  const input = join(root, 'in');
  const output = join(root, 'out');
  const database = join(root, 'log.db');
  const pipelinePath = join(root, 'pipeline.json');
  const position = { x: 0, y: 0 };
  const folder = destination ?? output;

  mkdirSync(input);
  mkdirSync(output);

  const nodes = [
    { id: 'watch', type: 'watch', options: { folder: input }, position },
    { id: 'action', type: action, options: { folder }, position },
  ];
  const edges = [{ from: 'watch', fromPort: 'out', to: 'action' }];
  const pipeline = { schemaVersion: 1, id: 'p', name: 'test', nodes, edges };

  writeFileSync(pipelinePath, JSON.stringify(pipeline));

  const args = [pipelinePath, '--allow', root, '--db', database];

  return { root, input, output, database, pipelinePath, args };
}

interface Cli {
  child: ChildProcessWithoutNullStreams;
  output: string;
  closed: Promise<unknown[]>;
}

function start(args: string[]): Cli {
  const child = spawn(process.execPath, [MAIN, ...args]);
  const cli = { child, output: '', closed: once(child, 'close') };

  child.stdout.on('data', (chunk) => (cli.output += chunk));
  child.stderr.on('data', (chunk) => (cli.output += chunk));
  children.push(cli);

  return cli;
}

async function waitFor(cli: Cli, text: string): Promise<void> {
  const deadline = Date.now() + 20_000;

  while (!cli.output.includes(text)) {
    assert.ok(Date.now() < deadline, `"${text}"가 없습니다:\n${cli.output}`);
    await delay(100);
  }
}

async function stop(cli: Cli): Promise<void> {
  cli.child.kill();
  await cli.closed;
}

function runStatuses(database: string): unknown[] {
  const db = new DatabaseSync(database);
  const rows = db.prepare('SELECT status FROM runs ORDER BY id').all();

  db.close();

  return rows.map((row) => row.status);
}

test('들어온 파일을 처리해 기록하고, 다시 켜면 꺼진 동안의 파일만 처리한다', async () => {
  const { input, output, database, args } = setup('copy');
  const first = start(args);

  await waitFor(first, '감시 시작');
  writeFileSync(join(input, 'a.txt'), 'data');
  await waitFor(first, `성공: ${join(input, 'a.txt')}`);
  await stop(first);

  writeFileSync(join(input, 'b.txt'), 'data');

  const second = start(args);

  await waitFor(second, `성공: ${join(input, 'b.txt')}`);
  await stop(second);

  assert.ok(existsSync(join(output, 'a.txt')));
  assert.ok(existsSync(join(output, 'b.txt')));
  assert.ok(!second.output.includes('a.txt'));
  assert.deepEqual(runStatuses(database), ['succeeded', 'succeeded']);
});

test('저장된 대기 항목은 다시 켜면 한 번만 처리한다', async () => {
  const { input, database, pipelinePath, args } = setup('copy');
  const source = join(input, 'a.txt');
  const first = start(args);

  await waitFor(first, '감시 시작');
  await stop(first);
  writeFileSync(source, 'data');

  const log = openRunLog(database);

  log.saveQueued('p', { path: source, pipeline: readFileSync(pipelinePath, 'utf8') });
  log.close();

  const second = start(args);

  await waitFor(second, `성공: ${source}`);
  await delay(3000);
  await stop(second);

  assert.deepEqual(runStatuses(database), ['succeeded']);
});

test('실패하면 원인을 출력한다', async () => {
  const { root, input, args } = setup('move', join(base, 'missing'));
  const cli = start([...args, '--allow', base]);

  await waitFor(cli, '감시 시작');
  writeFileSync(join(input, 'a.txt'), 'data');
  await waitFor(cli, `실패: ${join(input, 'a.txt')}: `);
  await waitFor(cli, 'ENOENT');
  await stop(cli);

  assert.ok(existsSync(join(root, 'in', 'a.txt')));
});

test('인자가 빠지면 사용법을 알리고 실패한다', async () => {
  const { pipelinePath, database } = setup();
  const cli = start([pipelinePath, '--db', database]);
  const [code] = await cli.closed;

  assert.equal(code, 1);
  assert.match(cli.output, /사용법/);
  assert.ok(!existsSync(database));
});

test('로그 파일을 감시 폴더에 두면 거부한다', async () => {
  const { root, input, pipelinePath } = setup();
  const database = join(input, 'log.db');
  const cli = start([pipelinePath, '--allow', root, '--db', database]);
  const [code] = await cli.closed;

  assert.equal(code, 1);
  assert.match(cli.output, /감시 폴더 밖/);
  assert.ok(!existsSync(database));
});

test('실행 상한을 넘으면 파일을 두고 종료한다', async () => {
  const { input, database, args } = setup();
  const source = join(input, 'a.txt');
  const log = openRunLog(database);

  for (let count = 0; count < 1000; count += 1) {
    log.startRun('p', source);
  }

  log.close();

  const cli = start(args);

  await waitFor(cli, '감시 시작');
  writeFileSync(source, 'data');

  const [code] = await cli.closed;

  assert.equal(code, 1);
  assert.match(cli.output, /파이프라인을 끄고 종료합니다/);
  assert.ok(existsSync(source));
});

test('같은 로그로 두 번째 실행은 거부하고, 강제 종료 뒤에는 다시 열린다', async () => {
  const { args } = setup();
  const first = start(args);

  await waitFor(first, '감시 시작');

  const second = start(args);
  const [code] = await second.closed;

  assert.equal(code, 1);
  assert.match(second.output, /사용 중/);

  first.child.kill('SIGKILL');
  await first.closed;

  const third = start(args);

  await waitFor(third, '감시 시작');
  await stop(third);
});

test('preview는 결과를 보여 주고 파일과 로그를 건드리지 않는다', async () => {
  const { root, input, output, database, pipelinePath } = setup();
  const source = join(input, 'a.txt');

  writeFileSync(source, 'data');

  const cli = start(['preview', pipelinePath, '--allow', root]);
  const [code] = await cli.closed;

  assert.equal(code, 0);
  assert.ok(cli.output.includes(`move → ${join(output, 'a.txt')}`));
  assert.ok(existsSync(source));
  assert.ok(!existsSync(join(output, 'a.txt')));
  assert.ok(!existsSync(database));
});

test('preview에서 실패가 예상되면 종료 코드 1이다', async () => {
  const { root, input, pipelinePath } = setup('move', join(base, 'missing'));
  const source = join(input, 'a.txt');

  writeFileSync(source, 'data');

  const cli = start(['preview', pipelinePath, '--allow', root, '--allow', base, source]);
  const [code] = await cli.closed;

  assert.equal(code, 1);
  assert.match(cli.output, /실패 예상/);
});

test('Ctrl+C를 받으면 정리하고 정상 종료한다', { skip: process.platform === 'win32' }, async () => {
  const { args } = setup();
  const cli = start(args);

  await waitFor(cli, '감시 시작');
  cli.child.kill('SIGINT');

  const [code] = await cli.closed;

  assert.equal(code, 0);
  assert.match(cli.output, /마치고 종료합니다/);
});

test('history가 실행을 보여 주고 undo로 되돌리면 다시 처리하지 않는다', async () => {
  const { root, input, output, database, args } = setup();
  const source = join(input, 'a.txt');
  const first = start(args);

  await waitFor(first, '감시 시작');
  writeFileSync(source, 'data');
  await waitFor(first, `성공: ${source}`);
  await stop(first);

  const history = start(['history', '--db', database]);
  const [historyCode] = await history.closed;

  assert.equal(historyCode, 0);
  assert.ok(history.output.includes('#1'));
  assert.ok(history.output.includes(`→ ${join(output, 'a.txt')}`));

  const undo = start(['undo', '1', '--allow', root, '--db', database]);
  const [undoCode] = await undo.closed;

  assert.equal(undoCode, 0, undo.output);
  assert.ok(existsSync(source));

  const second = start(args);

  await waitFor(second, '감시 시작');
  await delay(3000);
  await stop(second);

  assert.ok(!second.output.includes(`시작: ${source}`), second.output);
  assert.ok(existsSync(source));
});

test('로그 파일이 없으면 history는 만들지 않고 실패한다', async () => {
  const { database } = setup();
  const cli = start(['history', '--db', database]);
  const [code] = await cli.closed;

  assert.equal(code, 1);
  assert.ok(!existsSync(database));
});

test('실패한 실행을 retry 명령으로 이어서 실행한다', async () => {
  const { root, input, output, database, pipelinePath, args } = setup('move', undefined);
  const source = join(input, 'a.txt');

  rmSync(output, { recursive: true });

  const first = start(args);

  await waitFor(first, '감시 시작');
  writeFileSync(source, 'content');
  await waitFor(first, '실패:');
  await stop(first);
  mkdirSync(output);

  const retry = start(['retry', '1', pipelinePath, '--allow', root, '--db', database]);

  await waitFor(retry, '재시도를 마쳤습니다.');
  await retry.closed;

  assert.ok(existsSync(join(output, 'a.txt')));
  assert.deepEqual(runStatuses(database), ['succeeded']);
});
