import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { saveVariables } from '../src/main/engine/functions/index.ts';
import { runGate } from '../src/main/engine/gate/index.ts';
import { previewPipeline } from '../src/main/engine/preview/index.ts';
import { openRunLog } from '../src/main/engine/run-log/index.ts';
import { CANCELLED, retryRun, runPipeline } from '../src/main/engine/runner/index.ts';
import { createVariableStore } from '../src/main/engine/variables/index.ts';
import {
  parsePipeline,
  runChecks,
  type Pipeline,
  type PipelineNode,
} from '../src/shared/pipeline/index.ts';
import { DEFAULT_RUNTIME } from '../src/shared/runtime/index.ts';

function node(type: string, options: Record<string, unknown> = {}, id = type): PipelineNode {
  return { type, id, options, position: { x: 0, y: 0 } };
}

function pipeline(id: string, nodes: PipelineNode[], branches: Pipeline['edges'] = []): Pipeline {
  const edges = nodes.slice(1).flatMap((next, index) => {
    const from = nodes[index].id;

    return branches.some((edge) => edge.from === from || edge.to === next.id)
      ? []
      : [{ from, fromPort: 'out', to: next.id }];
  });

  return { id, schemaVersion: 1, name: id, nodes, edges: [...edges, ...branches] };
}

function setup(context: TestContext) {
  const folder = mkdtempSync(join(tmpdir(), 'tagin-functions-'));
  const source = join(folder, 'sample.txt');
  const log = openRunLog(join(folder, 'log.db'));
  const variables = createVariableStore(folder);

  writeFileSync(source, 'sample');

  context.after(() => {
    log.close();
    rmSync(folder, { recursive: true, force: true });
  });

  return { folder, source, log, variables };
}

test('함수 인자와 출력 경로가 실제 실행과 가상 실행에서 일치한다', async (context) => {
  const { folder, source, log } = setup(context);
  const expectedPath = join(folder, 'nested.txt');
  const child = parsePipeline(
    pipeline('child', [
      node('function', { parameters: { suffix: 'text' } }),
      node('rename', { template: '${suffix}' }),
      node('return', { value: 'suffix + "-result"' }),
    ]),
  );
  const caller = pipeline('caller', [
    node('manual'),
    node('call', { pipeline: child.id, arguments: { suffix: '"nested"' }, into: 'answer' }),
    node('stop', { status: 'success', message: '${answer}:${name}' }),
  ]);
  caller.variables = { answer: { type: 'text', initial: '' } };
  const catalog = new Map([
    [child.id, child],
    [caller.id, caller],
  ]);

  const [preview] = await previewPipeline(
    parsePipeline(caller),
    [source],
    [folder],
    undefined,
    catalog,
  );
  const result = await runPipeline(caller, source, [folder], log, undefined, undefined, {
    readPipeline: async (id) => catalog.get(id),
  });

  assert.equal(result.status, 'succeeded');
  assert.equal(existsSync(expectedPath), true);
  assert.equal(log.stepsOf(1).at(-1)?.message, 'nested-result:nested');
  assert.equal(preview.steps.at(-1)?.message, 'nested-result:nested');
  assert.equal(preview.steps.at(-1)?.to, expectedPath);
});

test('재귀를 경고하고 깊이 한도는 호출의 오류 포트와 무관하게 실행과 시험을 끝낸다', async (context) => {
  const { folder, source, log } = setup(context);
  const child = parsePipeline(
    pipeline(
      'again',
      [
        node('function', { parameters: {} }),
        node('call', { pipeline: 'again', arguments: {} }),
        node('stop', { status: 'success' }),
      ],
      [{ from: 'call', fromPort: 'error', to: 'stop' }],
    ),
  );
  const caller = pipeline(
    'caller',
    [
      node('watch', { folder }),
      node('call', { pipeline: child.id, arguments: {} }),
      node('stop', { status: 'success' }),
    ],
    [{ from: 'call', fromPort: 'error', to: 'stop' }],
  );
  caller.settings = { maxDepth: 2 };
  const catalog = new Map([
    [caller.id, caller],
    [child.id, child],
  ]);

  const checks = runChecks(child, { programIds: new Set(), pipelines: catalog });
  assert.ok(checks.some(({ id }) => id === 'recursive-call'));

  const bridge = parsePipeline(
    pipeline('bridge', [
      node('function', { parameters: {} }),
      node('call', { pipeline: child.id, arguments: {} }),
    ]),
  );

  child.nodes[1].options.pipeline = bridge.id;
  catalog.set(bridge.id, bridge);

  const indirect = runChecks(caller, { programIds: new Set(), pipelines: catalog });

  const result = await runPipeline(caller, source, [folder], log, undefined, undefined, {
    readPipeline: async (id) => catalog.get(id),
  });
  const gate = await runGate(caller, [folder], DEFAULT_RUNTIME, catalog);

  assert.ok(indirect.some(({ id }) => id === 'recursive-call'));
  assert.match(result.error ?? '', /maxDepth \(2\)/);
  assert.equal(
    log.stepsOf(1).some(({ operation }) => operation === 'stop'),
    false,
  );
  assert.ok(
    gate.findings.some(({ level, message }) => level === 'block' && message.includes('안전선')),
  );
  await assert.rejects(retryRun(1, caller, [folder], log), /함수를 호출한 실행/);
});

test('함수를 공유하는 동시 실행은 지속 변수를 보존하고 실패나 정지의 수정은 남기지 않는다', async (context) => {
  const { folder, source, log, variables } = setup(context);
  const child = pipeline('counter', [
    node('function', { parameters: {} }),
    node('set', { name: 'count', operation: 'add', value: '1' }),
    node('wait', { seconds: '0.01' }),
    node('return', { value: 'count' }),
  ]);
  child.variables = { count: { type: 'number', initial: 0, persistent: true } };
  const entry = (id: string, status: 'success' | 'failure') =>
    pipeline(id, [
      node('manual'),
      node('call', { pipeline: child.id, arguments: {} }),
      node('stop', { status }),
    ]);
  const control = { variables, readPipeline: async () => child };

  const results = await Promise.all([
    runPipeline(entry('first', 'success'), source, [folder], log, undefined, undefined, control),
    runPipeline(entry('second', 'success'), source, [folder], log, undefined, undefined, control),
    runPipeline(entry('failure', 'failure'), source, [folder], log, undefined, undefined, control),
  ]);
  const abort = new AbortController();
  const cancelled = await runPipeline(
    entry('cancel', 'success'),
    source,
    [folder],
    log,
    undefined,
    undefined,
    {
      ...control,
      signal: abort.signal,
      onTrace: ({ type }) => {
        if (type === 'set') {
          abort.abort();
        }
      },
    },
  );

  assert.deepEqual(
    results.map(({ status }) => status),
    ['succeeded', 'succeeded', 'failed'],
  );
  assert.equal(cancelled.error, CANCELLED);
  assert.equal((await variables.load(child)).values.count, 2);
});

test('잘못된 인자 타입을 저장 전에 차단하고 함수 실패를 호출의 오류 경로로 전달한다', async (context) => {
  const { folder, source, log } = setup(context);
  const child = pipeline('failing', [
    node('function', { parameters: { value: 'number' } }),
    node('stop', { status: 'failure', message: '함수 실패' }),
  ]);
  const caller = pipeline(
    'caller',
    [
      node('manual'),
      node('call', { pipeline: child.id, arguments: { value: '"text"' } }),
      node('stop', { status: 'success', message: '${errorNode}:${error}' }),
    ],
    [{ from: 'call', fromPort: 'error', to: 'stop' }],
  );
  const catalog = new Map([
    [child.id, child],
    [caller.id, caller],
  ]);
  const gate = await runGate(caller, [folder], DEFAULT_RUNTIME, catalog);

  assert.equal(gate.findings[0]?.level, 'block');
  assert.match(gate.findings[0]?.message ?? '', /인자 'value'의 타입/);

  caller.nodes[1].options.arguments = { value: '3' };
  const result = await runPipeline(
    parsePipeline(caller),
    source,
    [folder],
    log,
    undefined,
    undefined,
    {
      readPipeline: async (id) => catalog.get(id),
    },
  );
  const [preview] = await previewPipeline(caller, [source], [folder], undefined, catalog);

  assert.equal(result.status, 'succeeded');
  assert.equal(log.stepsOf(1).at(-1)?.message, 'call:함수 실패');
  assert.equal(preview.steps.at(-1)?.message, 'call:함수 실패');
});

test('여러 함수의 지속 변수를 저장하다 실패하면 앞서 쓴 값을 복원한다', async () => {
  const first = pipeline('first', [node('function', { parameters: {} })]);
  const second = pipeline('second', [node('function', { parameters: {} })]);
  const stored = new Map([
    [first, { total: 3 }],
    [second, { total: 4 }],
  ]);
  let fail = true;

  const store: Parameters<typeof saveVariables>[0] = {
    async load(target) {
      return { values: { ...stored.get(target) } };
    },

    async save(target, values) {
      if (target === second && fail) {
        fail = false;

        throw new Error('쓰기 실패');
      }

      stored.set(target, { total: Number(values.total) });
    },
  };
  const pending = new Map([
    [first, { total: 6 }],
    [second, { total: 7 }],
  ]);

  await assert.rejects(
    saveVariables(store, pending, () => false),
    /쓰기 실패/,
  );
  assert.equal(stored.get(first)?.total, 3);
  assert.equal(stored.get(second)?.total, 4);
});
