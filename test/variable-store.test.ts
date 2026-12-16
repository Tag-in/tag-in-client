import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { parsePipeline, type Pipeline } from '../src/main/engine/pipeline/index.ts';
import { openRunLog } from '../src/main/engine/run-log/index.ts';
import { runPipeline } from '../src/main/engine/runner/index.ts';
import {
  createVariableStore,
  readPersistent,
  resetPersistent,
  writePersistent,
} from '../src/main/engine/variables/index.ts';

const base = mkdtempSync(join(tmpdir(), 'tag-in-variables-'));

after(() => rmSync(base, { recursive: true, force: true }));

const position = { x: 0, y: 0 };

interface Case {
  pipeline: Pipeline;
  source: string;
  root: string;
}

function build(template: string, variables: object, middle: object[] = [], port = 'out'): Case {
  const root = mkdtempSync(join(base, 'case-'));
  const input = join(root, 'in');
  const source = join(input, '보고서_회사.txt');

  mkdirSync(input);
  writeFileSync(source, 'a');

  const pipeline = parsePipeline({
    schemaVersion: 1,
    id: 'p',
    name: 'test',
    nodes: [
      { id: 'watch', type: 'watch', options: { folder: input }, position },
      ...middle,
      { id: 'rename', type: 'rename', options: { template }, position },
    ],
    edges: [
      { from: 'watch', fromPort: 'out', to: middle.length > 0 ? 'extract' : 'rename' },
      ...(middle.length > 0 ? [{ from: 'extract', fromPort: port, to: 'rename' }] : []),
    ],
    variables,
  });

  return { pipeline, source, root };
}

test('선언한 변수의 초기값을 식에서 쓴다', async (context) => {
  const declared = {
    prefix: { type: 'text', initial: 'A' },
    bonus: { type: 'number', initial: 4 },
  };
  const { pipeline, source, root } = build('${prefix}${bonus + 1}_${name}', declared);
  const log = openRunLog(join(root, 'log.db'));

  context.after(() => log.close());

  const result = await runPipeline(pipeline, source, [root], log);

  assert.equal(result.status, 'succeeded', result.error);
  assert.ok(existsSync(join(root, 'in', 'A5_보고서_회사.txt')));
});

test('추출 노드가 만든 이름을 식 안에서 쓴다', async (context) => {
  const extract = {
    id: 'extract',
    type: 'extract',
    options: { source: 'name', pattern: '_(?<회사>.+)$' },
    position,
  };
  const { pipeline, source, root } = build('${upper(회사)}_${len(회사)}', {}, [extract], 'found');
  const log = openRunLog(join(root, 'log.db'));

  context.after(() => log.close());

  const result = await runPipeline(pipeline, source, [root], log);

  assert.equal(result.status, 'succeeded', result.error);
  assert.ok(existsSync(join(root, 'in', '회사_2.txt')));
});

test('지속 변수는 파일에 저장하고 다시 읽는다', async (context) => {
  const declared = { total: { type: 'number', initial: 1, persistent: true } };
  const { pipeline, source, root } = build('${total}_${name}', declared);
  const directory = join(root, 'variables');
  const store = createVariableStore(directory);

  const first = await store.load(pipeline);

  assert.equal(first.values.total, 1);

  await store.save(pipeline, { total: 7 });

  const stored = JSON.parse(readFileSync(join(directory, 'p.json'), 'utf8'));

  assert.deepEqual(stored, { total: 7 });
  assert.equal((await store.load(pipeline)).values.total, 7);

  const log = openRunLog(join(root, 'log.db'));

  context.after(() => log.close());

  const result = await runPipeline(pipeline, source, [root], log, undefined, undefined, {
    variables: store,
  });

  assert.equal(result.status, 'succeeded', result.error);
  assert.ok(existsSync(join(root, 'in', '7_보고서_회사.txt')));
});

test('저장 파일이 깨졌거나 타입이 다르면 초기값으로 돌아가고 알린다', async () => {
  const declared = { total: { type: 'number', initial: 1, persistent: true } };
  const { pipeline, root } = build('${total}', declared);
  const directory = join(root, 'variables');
  const store = createVariableStore(directory);

  mkdirSync(directory);
  writeFileSync(join(directory, 'p.json'), '{깨짐');

  const broken = await store.load(pipeline);

  assert.equal(broken.values.total, 1);
  assert.match(broken.notice ?? '', /깨져/);

  writeFileSync(join(directory, 'p.json'), '{"total": "글자"}');

  const mismatched = await store.load(pipeline);

  assert.equal(mismatched.values.total, 1);
  assert.match(mismatched.notice ?? '', /total/);
});

test('지속하지 않는 변수는 저장하지 않는다', async () => {
  const declared = { once: { type: 'number', initial: 1 } };
  const { pipeline, root } = build('${once}', declared);
  const directory = join(root, 'variables');
  const store = createVariableStore(directory);

  await store.save(pipeline, { once: 9 });

  assert.equal(existsSync(join(directory, 'p.json')), false);
});

function withSet(operations: object[], template: string, variables: object): Case {
  const root = mkdtempSync(join(base, 'case-'));
  const input = join(root, 'in');
  const source = join(input, 'a.txt');

  mkdirSync(input);
  writeFileSync(source, 'a');

  const nodes = operations.map((options, index) => ({
    id: `set${index}`,
    type: 'set',
    options,
    position,
  }));
  const chain = ['watch', ...nodes.map((node) => node.id), 'rename'];
  const edges = chain.slice(1).map((to, index) => ({ from: chain[index], fromPort: 'out', to }));

  const pipeline = parsePipeline({
    schemaVersion: 1,
    id: 'p',
    name: 'test',
    nodes: [
      { id: 'watch', type: 'watch', options: { folder: input }, position },
      ...nodes,
      { id: 'rename', type: 'rename', options: { template }, position },
    ],
    edges,
    variables,
  });

  return { pipeline, source, root };
}

test('set 노드가 변수를 대입하고 더하고 초기값으로 되돌린다', async (context) => {
  const declared = {
    count: { type: 'number', initial: 1 },
    tags: { type: 'list', initial: [] },
    label: { type: 'text', initial: 'x' },
  };
  const { pipeline, source, root } = withSet(
    [
      { name: 'count', operation: 'assign', value: 'count * 10' },
      { name: 'count', operation: 'add', value: '5' },
      { name: 'tags', operation: 'add', value: '"a"' },
      { name: 'tags', operation: 'add', value: '"b"' },
      { name: 'label', operation: 'assign', value: 'upper(name)' },
      { name: 'label', operation: 'add', value: '"!"' },
      { name: 'label', operation: 'delete' },
    ],
    '${count}_${join(tags, "+")}_${label}',
    declared,
  );
  const log = openRunLog(join(root, 'log.db'));

  context.after(() => log.close());

  const result = await runPipeline(pipeline, source, [root], log);

  assert.equal(result.status, 'succeeded', result.error);
  assert.ok(existsSync(join(root, 'in', '15_a+b_x.txt')));
});

test('set 노드의 타입이 선언과 다르면 실행이 실패한다', async (context) => {
  const declared = { count: { type: 'number', initial: 1 } };
  const { pipeline, source, root } = withSet(
    [{ name: 'count', operation: 'assign', value: '"글자"' }],
    '${count}',
    declared,
  );
  const log = openRunLog(join(root, 'log.db'));

  context.after(() => log.close());

  const result = await runPipeline(pipeline, source, [root], log);

  assert.equal(result.status, 'failed');
  assert.match(result.error ?? '', /count/);
});

test('지속 변수의 현재 값을 보고 고치고 초기화한다', async () => {
  const declared = {
    total: { type: 'number', initial: 1, persistent: true },
    tags: { type: 'list', initial: [], persistent: true },
    other: { type: 'number', initial: 0 },
  };
  const { pipeline, root } = build('${total}', declared);
  const store = createVariableStore(join(root, 'variables'));

  assert.deepEqual(await readPersistent(store, pipeline), { total: '1', tags: '[]' });

  await writePersistent(store, pipeline, 'total', '42');
  await writePersistent(store, pipeline, 'tags', '["a", "b"]');

  assert.deepEqual(await readPersistent(store, pipeline), { total: '42', tags: '["a","b"]' });

  await assert.rejects(writePersistent(store, pipeline, 'total', '"글자"'), /타입/);
  await assert.rejects(writePersistent(store, pipeline, 'other', '1'), /지속 변수가 아닙니다/);

  await resetPersistent(store, pipeline, 'total');

  assert.deepEqual(await readPersistent(store, pipeline), { total: '1', tags: '["a","b"]' });
});
