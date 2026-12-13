import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, test } from 'node:test';
import { parsePipeline } from '../src/main/engine/pipeline/index.ts';
import { openRunLog } from '../src/main/engine/run-log/index.ts';
import { runPipeline } from '../src/main/engine/runner/index.ts';

const base = mkdtempSync(join(tmpdir(), 'tag-in-runner-'));

after(() => rmSync(base, { recursive: true, force: true }));

function folders() {
  const root = mkdtempSync(join(base, 'case-'));
  const input = join(root, 'in');
  const output = join(root, 'out');

  mkdirSync(input);
  mkdirSync(output);

  const source = join(input, 'a.txt');

  writeFileSync(source, 'content');

  return { input, output, source, database: join(root, 'log.db') };
}

function node(id: string, type: string, options: object) {
  return { id, type, options, position: { x: 0, y: 0 } };
}

function pipelineOf(input: string, ...actions: ReturnType<typeof node>[]) {
  const nodes = [node('watch', 'watch', { folder: input }), ...actions];
  const edges = actions.map((action, index) => {
    return { from: nodes[index].id, fromPort: 'out', to: action.id };
  });

  return parsePipeline({ schemaVersion: 1, id: 'p', name: 'test', nodes, edges });
}

function rows(database: string, table: 'runs' | 'steps') {
  const db = new DatabaseSync(database);
  const found = db.prepare(`SELECT * FROM ${table} ORDER BY id`).all();

  db.close();

  return found;
}

test('복사본이 다음 단계로 넘어가고 각 단계가 기록된다', async () => {
  const { input, output, source, database } = folders();
  const pipeline = pipelineOf(
    input,
    node('c', 'copy', { folder: output }),
    node('r', 'rename', { template: 'b' }),
    node('m', 'move', { folder: output, subfolder: 'done' }),
  );
  const log = openRunLog(database);

  const { status } = await runPipeline(pipeline, source, [input, output], log);

  log.close();

  const target = join(output, 'done', 'b.txt');

  assert.equal(status, 'succeeded');
  assert.ok(existsSync(source));
  assert.ok(existsSync(target));
  assert.equal(rows(database, 'runs')[0].status, 'succeeded');

  const steps = rows(database, 'steps');

  assert.deepEqual(
    steps.map((step) => [step.operation, step.status]),
    [
      ['copy', 'succeeded'],
      ['rename', 'succeeded'],
      ['move', 'succeeded'],
    ],
  );
  assert.equal(steps[1].from_path, join(output, 'a.txt'));
  assert.equal(steps[2].to_path, target);
  assert.equal(steps[2].result_size, 7);
  assert.equal(typeof steps[2].result_modified_at, 'number');
});

test('실패한 단계에서 멈추고 원인을 기록한다', async () => {
  const { input, output, source, database } = folders();
  const pipeline = pipelineOf(
    input,
    node('r', 'rename', { template: 'b' }),
    node('m', 'move', { folder: join(output, 'missing') }),
    node('r2', 'rename', { template: 'c' }),
  );
  const log = openRunLog(database);

  const { status, error } = await runPipeline(pipeline, source, [input, output], log);

  log.close();

  const steps = rows(database, 'steps');

  assert.equal(status, 'failed');
  assert.match(String(error), /ENOENT/);
  assert.ok(existsSync(join(input, 'b.txt')));
  assert.equal(rows(database, 'runs')[0].status, 'failed');
  assert.equal(steps.length, 2);
  assert.equal(steps[1].status, 'failed');
  assert.match(String(steps[1].error), /ENOENT/);
});

test('실행 중에 끊긴 기록은 다시 열 때 실패로 바꾼다', () => {
  const { source, database } = folders();
  const first = openRunLog(database);
  const runId = first.startRun('p', source);

  first.startStep({ runId, nodeId: 'r', operation: 'rename', from: source });
  first.close();

  openRunLog(database).close();

  assert.equal(rows(database, 'runs')[0].status, 'failed');
  assert.equal(rows(database, 'steps')[0].status, 'failed');
  assert.equal(rows(database, 'steps')[0].error, '비정상 종료');
});

test('파일을 놓기 전에 결과 경로를 남겨, 끝을 기록하지 못해도 남는다', async () => {
  const { input, output, source, database } = folders();
  const pipeline = pipelineOf(input, node('m', 'move', { folder: output }));
  const log = openRunLog(database);
  let sourceWasThere = false;

  const interrupted = {
    ...log,
    planStep(...args: Parameters<typeof log.planStep>) {
      sourceWasThere = existsSync(source);
      log.planStep(...args);
    },
    finishStep() {},
    finishRun() {},
  };

  await runPipeline(pipeline, source, [input, output], interrupted);
  log.close();
  openRunLog(database).close();

  const [step] = rows(database, 'steps');

  assert.ok(sourceWasThere);
  assert.equal(step.status, 'failed');
  assert.equal(step.to_path, join(output, 'a.txt'));
  assert.equal(step.result_size, 7);
  assert.equal(typeof step.result_modified_at, 'number');
});

test('이미 열린 로그는 다시 열지 않고 기록을 그대로 둔다', () => {
  const { source, database } = folders();
  const first = openRunLog(database);

  first.startRun('p', source);

  assert.throws(() => openRunLog(database), /사용 중/);

  first.close();

  assert.equal(rows(database, 'runs')[0].status, 'running');
});

test('기록할 수 없으면 파일을 건드리지 않는다', async () => {
  const { input, source, database } = folders();
  const pipeline = pipelineOf(input, node('r', 'rename', { template: 'b' }));
  const log = openRunLog(database);

  log.close();

  await assert.rejects(runPipeline(pipeline, source, [input], log));

  assert.ok(existsSync(source));
});

test('다른 형식 버전의 로그는 열지 않는다', () => {
  const { database } = folders();
  const db = new DatabaseSync(database);

  db.exec('PRAGMA user_version = 4');
  db.close();

  assert.throws(() => openRunLog(database), /형식 버전/);
});
