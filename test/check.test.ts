import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runChecks, type Pipeline } from '../src/shared/pipeline/index.ts';

const CONTEXT = { programIds: new Set<unknown>() };

function build(folder: string, steps: { id: string; type: string; options?: object }[]): Pipeline {
  const nodes = [
    { id: 'watch', type: 'watch', options: { folder }, position: { x: 0, y: 0 } },
    ...steps.map((step) => ({ options: {}, ...step, position: { x: 0, y: 0 } })),
  ];
  const edges = nodes.slice(1).map((node, index) => ({
    from: nodes[index].id,
    fromPort: 'out',
    to: node.id,
  }));

  return { schemaVersion: 1, id: 'p', name: 'p', nodes, edges } as Pipeline;
}

function ids(pipeline: Pipeline): string[] {
  return runChecks(pipeline, CONTEXT).map((result) => `${result.level}:${result.id}`);
}

test('이름이 비면 이름 문제만 차단으로 알린다', () => {
  const pipeline = { ...build('/in', []), name: ' ' };

  assert.deepEqual(ids(pipeline), ['block:name']);
});

test('출력 폴더가 감시 폴더 안으로 돌아오면 경고한다', () => {
  const same = build('/in', [{ id: 'm', type: 'move', options: { folder: '/in' } }]);
  const outside = build('/in', [{ id: 'm', type: 'move', options: { folder: '/out' } }]);

  assert.deepEqual(ids(same), ['warn:output-loop']);
  assert.deepEqual(ids(outside), []);
});

test('하위 폴더는 감시 깊이 안일 때만 돌아온 것으로 본다', () => {
  const step = { id: 'm', type: 'move', options: { folder: '/in/sorted' } };
  const top = build('/in', [step]);
  const deep = build('/in', [step]);

  deep.nodes[0].options.depth = 1;

  assert.deepEqual(ids(top), []);
  assert.deepEqual(ids(deep), ['warn:output-loop']);
});

test('조건을 건 휴지통은 경고하지 않는다', () => {
  const only = { op: 'expression', source: 'ext == "tmp"' };
  const pipeline = build('/in', [{ id: 'trash', type: 'trash', options: { only } }]);

  assert.deepEqual(ids(pipeline), []);
});

test('조건 없이 휴지통으로 가면 경고하고, 조건 뒤면 하지 않는다', () => {
  const direct = build('/in', [{ id: 'trash', type: 'trash' }]);
  const guarded = build('/in', [
    { id: 'c', type: 'condition', options: { rule: { match: 'all', checks: [] } } },
  ]);

  assert.deepEqual(ids(direct), ['warn:trash-all']);
  assert.equal(
    runChecks(guarded, CONTEXT).some((result) => result.id === 'trash-all'),
    false,
  );
});

test('감시 폴더가 루트나 홈이면 경고한다', () => {
  for (const folder of ['/', 'C:\\', '/Users/kim', '/home/kim/', 'C:\\Users\\kim']) {
    assert.deepEqual(ids(build(folder, [])), ['warn:broad-watch'], folder);
  }

  assert.deepEqual(ids(build('/Users/kim/Downloads', [])), []);
});
