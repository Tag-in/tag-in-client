import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { test, type TestContext } from 'node:test';
import { refuseCommand } from '../src/main/engine/actions/index.ts';
import { judge, measure } from '../src/main/engine/gate/index.ts';
import { parsePipeline, type PipelineNode } from '../src/main/engine/pipeline/index.ts';
import { previewPipeline } from '../src/main/engine/preview/index.ts';
import { openRunLog } from '../src/main/engine/run-log/index.ts';
import { CANCELLED, runPipeline } from '../src/main/engine/runner/index.ts';
import { portsOf } from '../src/shared/pipeline/index.ts';
import { DEFAULT_RUNTIME } from '../src/shared/runtime/index.ts';

const position = { x: 0, y: 0 };

function node(type: string, options: Record<string, unknown>): PipelineNode {
  return { id: type, type, options, position };
}

function setup(context: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'tag-in-control-'));
  const source = join(root, 'sample.txt');

  writeFileSync(source, 'sample');

  const log = openRunLog(join(root, 'log.db'));

  context.after(() => {
    log.close();
    rmSync(root, { recursive: true, force: true });
  });

  function build(first: PipelineNode, target?: PipelineNode, port = 'out') {
    const nodes = [node('manual', {}), first];
    const edges = [{ from: 'manual', fromPort: 'out', to: first.id }];

    if (target !== undefined) {
      nodes.push(target);
      edges.push({ from: first.id, fromPort: port, to: target.id });
    }

    return parsePipeline({ schemaVersion: 1, id: 'pipeline', name: '시험', nodes, edges });
  }

  return { root, source, log, build };
}

test('대기와 재시도 옵션의 타입과 범위를 읽을 때 검사한다', (context) => {
  const { build } = setup(context);

  for (const seconds of ['"1"', '-1', '3601', 'unknown']) {
    assert.throws(() => build(node('wait', { seconds })), /노드 'wait'/);
  }

  for (const retry of [
    { attempts: 11, delaySeconds: 0 },
    { attempts: 1, delaySeconds: -1 },
    { attempts: 1, delaySeconds: 0, other: true },
  ]) {
    assert.throws(() => build(node('wait', { seconds: '0', retry })), /options.retry/);
  }
});

test('대기 식을 계산하고 stop 메시지를 기록하며 stop의 출력 연결을 막는다', async (context) => {
  const { root, source, log, build } = setup(context);
  const wait = node('wait', { seconds: 'len(name) / 1000' });
  const stop = node('stop', { status: 'success', message: '${name} 완료' });
  const pipeline = build(wait, stop);

  assert.deepEqual(portsOf(stop), []);
  assert.throws(() => build(stop, wait, 'error'), /없는 출력/);

  const result = await runPipeline(pipeline, source, [root], log);
  const steps = log.stepsOf(1);

  assert.equal(result.status, 'succeeded');
  assert.deepEqual(
    steps.map((step) => step.operation),
    ['wait', 'stop'],
  );
  assert.equal(steps[1].message, 'sample 완료');
});

test('대기 중 취소하면 오류 포트와 다음 단계로 진행하지 않는다', async (context) => {
  const { root, source, log, build } = setup(context);
  const controller = new AbortController();
  const pipeline = build(node('wait', { seconds: '3600' }), node('open', {}), 'error');
  const running = runPipeline(pipeline, source, [root], log, undefined, refuseCommand, {
    signal: controller.signal,
  });

  await delay(20);
  controller.abort();

  const result = await running;

  assert.deepEqual(result, { status: 'failed', error: CANCELLED });
  assert.deepEqual(
    log.stepsOf(1).map((step) => step.operation),
    ['wait'],
  );
});

test('가상 실행은 기다리지 않고 stop 실패와 대기 범위 오류를 판정한다', async (context) => {
  const { root, source, build } = setup(context);
  const stop = node('stop', { status: 'failure', message: '시험 중단' });
  const pipeline = build(node('wait', { seconds: '3600' }), stop);
  const files = await previewPipeline(pipeline, [source], [root]);
  const [preview] = files;
  const findings = judge({ metrics: measure(files), timedOut: false }, DEFAULT_RUNTIME);

  assert.equal(preview.error, '시험 중단');
  assert.equal(preview.failedNodeId, 'stop');
  assert.ok(findings.some((finding) => finding.level === 'block' && finding.nodeId === 'stop'));

  const invalidWait = node('wait', { seconds: '3600 + 1' });
  const fallback = node('stop', { status: 'success', message: '${errorNode}' });
  const [recovered] = await previewPipeline(
    build(invalidWait, fallback, 'error'),
    [source],
    [root],
  );

  assert.equal(recovered.error, undefined);
  assert.equal(recovered.steps[0].failedNodeId, 'wait');
  assert.equal(recovered.steps[1].message, 'wait');
});

test('파일 작업 실패를 재시도하되 단계는 한 번만 기록한다', async (context) => {
  const { root, source, log, build } = setup(context);
  const pipeline = build(node('trash', { retry: { attempts: 1, delaySeconds: 0 } }));
  let calls = 0;

  async function trash(path: string): Promise<void> {
    calls += 1;

    if (calls === 1) {
      throw Object.assign(new Error('잠김'), { code: 'EBUSY', syscall: 'rename' });
    }

    unlinkSync(path);
  }

  const result = await runPipeline(pipeline, source, [root], log, trash);

  assert.equal(result.status, 'succeeded');
  assert.equal(calls, 2);
  assert.equal(log.stepsOf(1).length, 1);
  assert.equal(existsSync(source), false);
});

test('명령 실패가 재시도 횟수를 소진하면 오류 포트로 이어진다', async (context) => {
  const { root, source, log, build } = setup(context);
  const command = node('command', {
    program: 'node',
    arguments: '-e "process.exit(1)"',
    retry: { attempts: 2, delaySeconds: 0 },
  });
  const stop = node('stop', { status: 'success', message: '${errorNode}' });
  const pipeline = build(command, stop, 'error');
  let authorizations = 0;
  const host = {
    async authorize() {
      authorizations += 1;

      return { path: process.execPath, searchFolders: [] };
    },
  };

  const result = await runPipeline(pipeline, source, [root], log, undefined, host);
  const steps = log.stepsOf(1);

  assert.equal(authorizations, 4);
  assert.equal(result.status, 'succeeded');
  assert.equal(steps.length, 2);
  assert.match(steps[0].error ?? '', /종료 코드 1/);
  assert.equal(steps[1].message, 'command');
});
