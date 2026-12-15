import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { refuseCommand } from '../src/main/engine/actions/index.ts';
import { judge, measure } from '../src/main/engine/gate/index.ts';
import { executionBudget } from '../src/main/engine/loops/index.ts';
import {
  parsePipeline,
  type Pipeline,
  type PipelineNode,
} from '../src/main/engine/pipeline/index.ts';
import { previewPipeline } from '../src/main/engine/preview/index.ts';
import { openRunLog } from '../src/main/engine/run-log/index.ts';
import { CANCELLED, retryRun, runPipeline } from '../src/main/engine/runner/index.ts';
import { runChecks } from '../src/shared/pipeline/index.ts';
import { DEFAULT_RUNTIME } from '../src/shared/runtime/index.ts';

function node(id: string, type: string, options: Record<string, unknown> = {}): PipelineNode {
  return { id, type, options, position: { x: 0, y: 0 } };
}

function pipeline(nodes: PipelineNode[], edges: [string, string, string][]): Pipeline {
  return {
    schemaVersion: 1,
    id: 'loops',
    name: '반복 시험',
    nodes: [node('manual', 'manual'), ...nodes],
    edges: edges.map(([from, fromPort, to]) => ({ from, fromPort, to })),
  };
}

function setup(context: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'tag-in-loops-'));
  const source = join(root, 'sample.txt');
  const log = openRunLog(join(root, 'log.db'));

  writeFileSync(source, 'sample');
  context.after(() => {
    log.close();
    rmSync(root, { recursive: true, force: true });
  });

  return { root, source, log };
}

test('겹친 반복에서 continue와 break는 가장 가까운 반복에 적용한다', async (context) => {
  const { root, source, log } = setup(context);
  const draft = pipeline(
    [
      node('outer', 'forEach', {
        source: 'range',
        from: '3',
        to: '1',
        step: '-1',
        itemName: 'item',
        indexName: 'index',
      }),
      node('inner', 'while', { condition: 'true' }),
      node('break', 'break'),
      node('sum', 'set', { name: 'total', operation: 'add', value: 'item + index' }),
      node('continue', 'continue'),
      node('done', 'stop', { status: 'success', message: '${total}' }),
    ],
    [
      ['manual', 'out', 'outer'],
      ['outer', 'body', 'inner'],
      ['outer', 'done', 'done'],
      ['inner', 'body', 'break'],
      ['inner', 'done', 'sum'],
      ['sum', 'out', 'continue'],
    ],
  );
  draft.variables = { total: { type: 'number', initial: 0 } };
  draft.settings = { maxIterations: 4 };
  const parsed = parsePipeline(draft);

  const result = await runPipeline(parsed, source, [root], log);
  const [preview] = await previewPipeline(parsed, [source], [root]);

  assert.equal(result.status, 'succeeded');
  assert.equal(log.stepsOf(1).at(-1)?.message, '6');
  assert.equal(preview.iterations, 4);
  assert.equal(preview.steps.at(-1)?.message, '6');
});

test('폴더 반복은 이름순의 일반 파일을 사용하고 원래 파일로 복귀한다', async (context) => {
  const { root, source, log } = setup(context);
  const folder = join(root, 'input');
  const earlier = join(folder, 'a.txt');
  const later = join(folder, 'b.txt');

  mkdirSync(folder);
  mkdirSync(join(folder, 'subfolder'));
  writeFileSync(later, 'later');
  writeFileSync(earlier, 'earlier');
  writeFileSync(join(folder, 'subfolder', 'skip.txt'), 'skip');

  const parsed = parsePipeline(
    pipeline(
      [
        node('each', 'forEach', { source: 'folder', folder, itemName: 'item', indexName: 'index' }),
        node('open', 'open'),
        node('done', 'stop', { status: 'success', message: '${name}' }),
      ],
      [
        ['manual', 'out', 'each'],
        ['each', 'body', 'open'],
        ['each', 'done', 'done'],
      ],
    ),
  );
  const opened: string[] = [];

  const result = await runPipeline(parsed, source, [root], log, undefined, refuseCommand, {
    reveal: (path) => {
      opened.push(path);
    },
  });
  const [preview] = await previewPipeline(parsed, [source], [root]);

  assert.equal(result.status, 'succeeded');
  assert.deepEqual(opened, [earlier, later]);
  assert.deepEqual(
    preview.steps.filter(({ operation }) => operation === 'open').map(({ to }) => to),
    opened,
  );
  assert.equal(log.stepsOf(1).at(-1)?.from, source);
  assert.equal(preview.steps.at(-1)?.message, 'sample');
});

test('반복 한도는 오류 포트를 건너뛰고 시험 관문에서 차단한다', async (context) => {
  const { root, source, log } = setup(context);
  const draft = pipeline(
    [
      node('each', 'forEach', {
        source: 'list',
        list: '[1, 2, 3]',
        itemName: 'item',
        indexName: 'index',
      }),
      node('body', 'wait', { seconds: 'item / 1000' }),
      node('handler', 'stop', { status: 'success' }),
    ],
    [
      ['manual', 'out', 'each'],
      ['each', 'body', 'body'],
      ['each', 'error', 'handler'],
    ],
  );
  draft.settings = { maxIterations: 2 };
  const parsed = parsePipeline(draft);

  const result = await runPipeline(parsed, source, [root], log);
  const files = await previewPipeline(parsed, [source], [root]);
  const metrics = measure(files);

  assert.match(result.error ?? '', /maxIterations/);
  assert.equal(
    log.stepsOf(1).some((step) => step.nodeId === 'handler'),
    false,
  );
  assert.equal(metrics.maxIterationsObserved, 2);
  assert.ok(
    judge({ metrics, timedOut: false }, DEFAULT_RUNTIME).some(({ level, message }) => {
      return level === 'block' && message.includes('안전선');
    }),
  );
  await assert.rejects(retryRun(1, parsed, [root], log), /중간 단계부터 재시도할 수 없습니다/);
});

test('반복 중 정지하면 완료 포트로 가지 않고 지속 변수도 저장하지 않는다', async (context) => {
  const { root, source, log } = setup(context);
  const controller = new AbortController();
  const draft = pipeline(
    [
      node('loop', 'while', { condition: 'true' }),
      node('body', 'wait', { seconds: '3600' }),
      node('done', 'open'),
    ],
    [
      ['manual', 'out', 'loop'],
      ['loop', 'body', 'body'],
      ['loop', 'done', 'done'],
    ],
  );

  const running = runPipeline(parsePipeline(draft), source, [root], log, undefined, refuseCommand, {
    signal: controller.signal,
    onTrace(event) {
      if (event.port === 'body') {
        controller.abort();
      }
    },
    variables: {
      async load() {
        return { values: {} };
      },
      async save() {
        assert.fail('정지한 실행의 지속 변수를 저장했습니다');
      },
    },
  });

  assert.deepEqual(await running, { status: 'failed', error: CANCELLED });
  assert.equal(
    log.stepsOf(1).some((step) => step.nodeId === 'done'),
    false,
  );
});

test('본문 밖 변수와 반복 제어 노드를 차단하고 탈출 없는 상수 참을 경고한다', () => {
  const outside = pipeline([node('break', 'break')], [['manual', 'out', 'break']]);

  assert.throws(() => parsePipeline(outside), /반복 본문 안/);

  const draft = pipeline(
    [
      node('each', 'forEach', {
        source: 'list',
        list: '[2]',
        itemName: 'item',
        indexName: 'index',
      }),
      node('loop', 'while', { condition: 'true' }),
      node('done', 'stop', { status: 'success', message: '${item}' }),
    ],
    [
      ['manual', 'out', 'each'],
      ['each', 'body', 'loop'],
      ['each', 'done', 'done'],
    ],
  );

  assert.throws(() => parsePipeline(draft), /모르는 변수/);

  draft.nodes[3].options.message = '완료';

  assert.ok(
    runChecks(draft, { programIds: new Set() }).some(({ level, message }) => {
      return level === 'warn' && message.includes('항상 참');
    }),
  );
});

test('시간 한도에는 계측한 계산 시간만 포함한다', () => {
  const draft = pipeline([], []);

  draft.settings = { maxSeconds: 1 };

  let clock = 0;
  const budget = executionBudget(draft, () => clock);

  assert.doesNotThrow(() =>
    budget.measure(() => {
      clock += 700;
    }),
  );
  clock += 4000;
  assert.throws(
    () =>
      budget.measure(() => {
        clock += 400;
      }),
    /maxSeconds/,
  );
});

test('while 본문에서 이름을 바꾸면 다음 조건과 완료 경로에 새 파일을 넘긴다', async (context) => {
  const { root, source, log } = setup(context);
  const parsed = parsePipeline(
    pipeline(
      [
        node('loop', 'while', { condition: 'name == "sample"' }),
        node('rename', 'rename', { template: 'renamed' }),
        node('done', 'stop', { status: 'success', message: '${name}' }),
      ],
      [
        ['manual', 'out', 'loop'],
        ['loop', 'body', 'rename'],
        ['loop', 'done', 'done'],
      ],
    ),
  );

  const [preview] = await previewPipeline(parsed, [source], [root]);
  const result = await runPipeline(parsed, source, [root], log);

  assert.equal(result.status, 'succeeded');
  assert.equal(preview.iterations, 1);
  assert.equal(preview.steps.at(-1)?.message, 'renamed');
  assert.equal(log.stepsOf(1).at(-1)?.message, 'renamed');
});
