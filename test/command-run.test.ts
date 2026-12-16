import assert from 'node:assert/strict';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { after, test } from 'node:test';
import type { CommandHost } from '../src/main/engine/actions/index.ts';
import { openLibrary } from '../src/main/engine/library/index.ts';
import { createMonitor } from '../src/main/engine/monitor/index.ts';
import { pathKey } from '../src/main/engine/path-check/index.ts';
import { parsePipeline } from '../src/main/engine/pipeline/index.ts';
import { createCapture, KEPT_BYTES, runProcess } from '../src/main/engine/process/index.ts';
import { ApprovalError, inspectProgram } from '../src/main/engine/program/index.ts';
import { openRunLog } from '../src/main/engine/run-log/index.ts';
import { CANCELLED, retryRun, runPipeline } from '../src/main/engine/runner/index.ts';
import { undoRun } from '../src/main/engine/undo/index.ts';

const base = mkdtempSync(join(tmpdir(), 'tag-in-command-run-'));

after(() => rmSync(base, { recursive: true, force: true }));

const COPY = `-e "require('node:fs').copyFileSync(process.argv[1], process.argv[2])" \${input} \${output}`;

const NODE: CommandHost = {
  authorize: async () => ({ path: process.execPath, searchFolders: [] }),
};

const unlink = async (path: string) => unlinkSync(path);
const STARTUP_MS = 5_000;
const LATE_MS = 10_000;

function node(id: string, type: string, options: object) {
  return { id, type, options, position: { x: 0, y: 0 } };
}

function setup(name = 'a.txt') {
  const root = mkdtempSync(join(base, 'case-'));
  const input = join(root, 'in');
  const output = join(root, 'out');
  const source = join(input, name);

  mkdirSync(input);
  mkdirSync(output);
  writeFileSync(source, 'content');

  const log = openRunLog(join(root, 'log.db'));
  const allowed = [input, output];
  const toOutput = { folder: output, name: '${name}', extension: 'out' };

  function pipelineOf(
    args: string,
    options: object = toOutput,
    ...rest: ReturnType<typeof node>[]
  ) {
    const command = node('command', 'command', { program: 'p1', arguments: args, ...options });
    const nodes = [node('watch', 'watch', { folder: input }), command, ...rest];
    const edges = nodes.slice(1).map((next, index) => {
      return { from: nodes[index].id, fromPort: 'out', to: next.id };
    });

    return parsePipeline({ schemaVersion: 1, id: 'p', name: 'c', nodes, edges });
  }

  const run = (pipeline: ReturnType<typeof pipelineOf>, host = NODE) => {
    return runPipeline(pipeline, source, allowed, log, unlink, host);
  };

  return { root, input, output, source, log, allowed, pipelineOf, run };
}

test('특수문자 이름을 인자 하나로 전달하고 덮어쓰지 않으며 결과만 되돌린다', async () => {
  const name = "a b $;&'한글.txt";
  const { output, source, log, allowed, pipelineOf, run } = setup(name);
  const taken = join(output, "a b $;&'한글.out");

  writeFileSync(taken, 'mine');

  const result = await run(pipelineOf(COPY));
  const placed = join(output, "a b $;&'한글 (1).out");

  assert.deepEqual(result, { status: 'succeeded' });
  assert.equal(readFileSync(placed, 'utf8'), 'content');
  assert.equal(readFileSync(taken, 'utf8'), 'mine');

  const { error } = await undoRun(1, allowed, log, unlink);

  assert.equal(error, undefined);
  assert.ok(!existsSync(placed));
  assert.ok(existsSync(source));
  log.close();
});

test('${output}이 없으면 입력을 넘기고, 되돌려도 입력은 지우지 않는다', async () => {
  const { output, source, log, allowed, pipelineOf, run } = setup();
  const copy = node('copy', 'copy', { folder: output });

  const result = await run(pipelineOf('-e "console.log(1)"', {}, copy));
  const { error } = await undoRun(1, allowed, log, unlink);

  assert.equal(result.status, 'succeeded');
  assert.equal(error, undefined);
  assert.ok(existsSync(source));
  assert.equal(log.stepsOf(1)[0].stdout, '1\n');
  log.close();
});

test('입력을 직접 고친 명령의 결과는 다시 처리하지 않게 기록한다', async () => {
  const { source, log, pipelineOf, run } = setup();
  const append = `-e "require('node:fs').appendFileSync(process.argv[1], '!')" \${input}`;

  await run(pipelineOf(append, {}));

  const { size, mtimeMs } = statSync(source);

  assert.ok(log.isOutput('p', { key: await pathKey(source), size, modifiedAt: mtimeMs }));
  log.close();
});

test('실패하면 결과를 남기지 않고 출력 로그를 남기며, 재시도할 수 있다', async () => {
  const { output, log, allowed, pipelineOf, run } = setup();
  const fail = `-e "console.error('boom'); process.exit(3)" \${output}`;

  const failed = await run(pipelineOf(fail));

  assert.match(failed.error ?? '', /종료 코드 3/);
  assert.equal(log.stepsOf(1)[0].stderr, 'boom\n');

  const missing = await retryRun(1, pipelineOf('-e "0" ${output}'), allowed, log, unlink, NODE);

  assert.match(missing.error ?? '', /만들어지지 않았습니다/);
  assert.deepEqual(readdirSync(output), []);

  const retried = await retryRun(1, pipelineOf(COPY), allowed, log, unlink, NODE);

  assert.equal(retried.status, 'succeeded');
  assert.deepEqual(readdirSync(output), ['a.out']);
  log.close();
});

test('시간 초과와 중단은 자식의 자식까지 끝낸다', async () => {
  const marker = join(mkdtempSync(join(base, 'tree-')), 'late');
  const late = `setTimeout(() => require('node:fs').writeFileSync(process.argv[1], ''), ${LATE_MS})`;
  const parent = `require('node:child_process').spawn(process.execPath, ['-e', ${JSON.stringify(late)}, process.argv[1]], { stdio: 'inherit' }); setInterval(() => {}, 1000)`;
  const request = { program: process.execPath, args: ['-e', parent, marker], cwd: base };
  const controller = new AbortController();

  const timedOut = await runProcess({ ...request, env: process.env, timeoutMs: STARTUP_MS });
  const pending = runProcess({
    ...request,
    env: process.env,
    timeoutMs: 60_000,
    signal: controller.signal,
  });

  await delay(STARTUP_MS);
  controller.abort();

  const aborted = await pending;

  await delay(LATE_MS);

  assert.equal(timedOut.interruption, 'timeout');
  assert.equal(aborted.interruption, 'aborted');
  assert.ok(!existsSync(marker));
});

test('긴 출력은 앞과 끝을 남기고, Windows의 CP949를 읽는다', () => {
  const long = createCapture('darwin');
  const korean = createCapture('win32');

  long.add(Buffer.from(`start${'x'.repeat(KEPT_BYTES * 3)}끝`));
  korean.add(Buffer.from([0xc7, 0xd1, 0xb1, 0xdb]));

  assert.match(long.text(), /^start/);
  assert.match(long.text(), /바이트 생략/);
  assert.match(long.text(), /x끝$/);
  assert.equal(korean.text(), '한글');
});

test('승인 전, 인자를 바꾼 뒤, 프로그램이 바뀐 뒤에는 실행할 수 없다', async () => {
  const root = mkdtempSync(join(base, 'library-'));
  const dataDir = join(root, 'data');
  const tool = join(root, 'tool.exe');
  const open = () => openLibrary({ dataDir, trash: async () => undefined });

  writeFileSync(tool, 'v1');
  chmodSync(tool, 0o755);

  const library = await open();

  await library.addProgram(await inspectProgram(tool));
  await library.addFolder(root);
  await library.create('c', root);

  const [{ id }] = (await library.snapshot()).pipelines;
  const [program] = (await library.snapshot()).programs;
  const pipeline = await library.read(id);
  const options = { program: program.id, arguments: '-i ${input}' };
  const command = node('command', 'command', options);
  const edges = [{ from: 'watch', fromPort: 'out', to: 'command' }];

  await library.save({ ...pipeline, nodes: [...pipeline.nodes, command], edges }, new Set());

  const summary = async () => (await library.snapshot()).pipelines[0];

  assert.equal((await summary()).commandState, 'approval');
  assert.equal((await library.snapshot()).programs[0].useCount, 1);
  await assert.rejects(library.authorize(options), ApprovalError);
  await assert.rejects(library.setEnabled(id, true), ApprovalError);

  const pending = await library.pendingCommands(id);

  await library.approve(pending.map((item) => item.hash));
  await library.setEnabled(id, true);

  assert.equal((await summary()).commandState, undefined);
  assert.equal((await (await open()).authorize(options)).path, tool);
  await assert.rejects(library.authorize({ ...options, arguments: '-y ${input}' }), ApprovalError);

  writeFileSync(tool, 'v2');

  await assert.rejects(library.authorize(options), ApprovalError);
  assert.equal((await summary()).commandState, 'approval');
  assert.deepEqual((await library.active()).pipelines, []);
});

test('승인되지 않은 명령은 파일을 처리하기 전에 파이프라인을 멈춘다', async () => {
  const { root, output, source, log, pipelineOf } = setup();
  const blocked: string[] = [];
  const monitor = createMonitor({
    log,
    dataDir: root,
    trash: unlink,
    onBlocked: (id) => blocked.push(id),
    commands: {
      async authorize() {
        throw new ApprovalError('승인 필요');
      },
    },
  });

  await monitor.run(pipelineOf(COPY), [source]);

  while (blocked.length === 0) {
    await delay(20);
  }

  await monitor.stop();

  assert.deepEqual(log.listRuns(10), []);
  assert.deepEqual(readdirSync(output), []);
  assert.ok(existsSync(source));
  log.close();
});

test('종료하면 실행 중인 명령을 중단하고 기다리지 않는다', { timeout: 20_000 }, async () => {
  const { root, output, source, log, allowed, pipelineOf } = setup();
  const monitor = createMonitor({ log, dataDir: root, trash: unlink, commands: NODE });
  const wait = '-e "setInterval(() => {}, 1000)" ${output}';

  await monitor.sync([], allowed);
  await monitor.run(pipelineOf(wait), [source]);

  while (log.listRuns(10)[0]?.runningStep === undefined) {
    await delay(20);
  }

  await delay(300);
  await monitor.stop();

  assert.match(log.stepsOf(1)[0].error ?? '', /중단했습니다/);
  assert.deepEqual(readdirSync(output), []);
  log.close();
});

async function waitFor(isDone: () => boolean): Promise<void> {
  while (!isDone()) {
    await delay(20);
  }
}

function hangingCommand(marker: string): string {
  const late = `setTimeout(() => require('node:fs').writeFileSync(process.argv[1], ''), ${LATE_MS})`;
  const script = `
    const fs = require('node:fs');
    const [input, output] = process.argv.slice(2);

    if (fs.readFileSync(input, 'utf8') !== 'wait') {
      fs.copyFileSync(input, output);
      process.exit(0);
    }

    require('node:child_process').spawn(process.execPath, ['-e', ${JSON.stringify(late)}, ${JSON.stringify(marker)}], { stdio: 'inherit' });
    fs.writeFileSync(${JSON.stringify(`${marker}.started`)}, '');
    setInterval(() => {}, 1000);
  `;
  const file = `${marker}.js`;

  writeFileSync(file, script);

  return `${JSON.stringify(file)} \${input} \${output}`;
}

test(
  '처리 중인 파일을 취소하면 자식의 자식까지 끝내고 다음 파일을 처리한다',
  { timeout: 60_000 },
  async () => {
    const { root, input, output, source, log, allowed, pipelineOf } = setup();
    const next = join(input, 'b.txt');
    const marker = join(root, 'late');
    const monitor = createMonitor({ log, dataDir: root, trash: unlink, commands: NODE });

    writeFileSync(source, 'wait');
    writeFileSync(next, 'content');
    await monitor.sync([], allowed);
    await monitor.run(pipelineOf(hangingCommand(marker)), [source, next]);
    await waitFor(() => existsSync(`${marker}.started`));

    const [running] = monitor.queued();

    await monitor.cancel(running.id);
    await waitFor(() => monitor.queued().length === 0);
    await delay(LATE_MS);

    const cancelled = log.listRuns(10).find(({ sourcePath }) => sourcePath === source);

    assert.equal(log.stepsOf(cancelled!.id)[0].error, CANCELLED);
    assert.deepEqual(readdirSync(output), ['b.out']);
    assert.equal(monitor.activity('p').problem, undefined);
    assert.ok(!existsSync(marker));
    await monitor.stop();
    log.close();
  },
);

test(
  '재시도를 취소할 수 있고, 차례를 기다리던 파일은 기록 없이 뺀다',
  { timeout: 20_000 },
  async () => {
    const { root, input, output, source, log, allowed, pipelineOf, run } = setup();
    const next = join(input, 'b.txt');
    const marker = join(root, 'late');
    const monitor = createMonitor({ log, dataDir: root, trash: unlink, commands: NODE });
    const pipeline = pipelineOf(hangingCommand(marker));

    await run(pipelineOf('-e "process.exit(1)" ${output}'));
    writeFileSync(source, 'wait');
    writeFileSync(next, 'content');
    await monitor.sync([], allowed);

    const retried = monitor.retry(1, async () => pipeline, allowed);

    await waitFor(() => existsSync(`${marker}.started`));
    await monitor.run(pipeline, [next]);
    await monitor.cancel(monitor.queued()[0].id);
    await waitFor(() => monitor.queued().length === 0);

    assert.equal(log.listRuns(10).length, 1);

    monitor.cancelRun(1);

    assert.deepEqual(await retried, { status: 'failed', error: CANCELLED });
    assert.deepEqual(readdirSync(output), []);
    await monitor.stop();
    log.close();
  },
);

test('단계를 시작하기 전에 취소됐으면 파일을 건드리지 않는다', async () => {
  const { output, source, log, allowed, pipelineOf } = setup();
  const controller = new AbortController();
  const control = { signal: controller.signal, onStart: () => controller.abort() };

  const result = await runPipeline(pipelineOf(COPY), source, allowed, log, unlink, NODE, control);

  assert.deepEqual(result, { status: 'failed', error: CANCELLED });
  assert.deepEqual(readdirSync(output), []);
  log.close();
});
