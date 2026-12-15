import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runChecks } from '../src/shared/pipeline/index.ts';
import { parsePipeline } from '../src/main/engine/pipeline/index.ts';
import { initialValue, variablesProblem } from '../src/shared/pipeline/index.ts';

const position = { x: 0, y: 0 };

function build(template: string, variables: object): unknown {
  return {
    schemaVersion: 1,
    id: 'p',
    name: 'test',
    nodes: [
      { id: 'watch', type: 'watch', options: { folder: '/in' }, position },
      { id: 'rename', type: 'rename', options: { template }, position },
    ],
    edges: [{ from: 'watch', fromPort: 'out', to: 'rename' }],
    variables,
  };
}

test('변수 선언은 타입과 초기값이 맞아야 한다', () => {
  assert.equal(variablesProblem({ n: { type: 'number', initial: 1 } }), undefined);
  assert.equal(variablesProblem({ l: { type: 'list', initial: [1, [2]] } }), undefined);
  assert.equal(variablesProblem({ m: { type: 'map', initial: { a: 1 } } }), undefined);
  assert.match(variablesProblem({ n: { type: 'number', initial: '1' } }) ?? '', /초기값/);
  assert.match(variablesProblem({ n: { type: 'date', initial: 1 } }) ?? '', /타입/);
  assert.match(variablesProblem({ n: { type: 'list', initial: {} } }) ?? '', /초기값/);
  assert.match(variablesProblem({ n: 3 }) ?? '', /객체/);
  assert.match(variablesProblem([]) ?? '', /객체/);
});

test('변수 이름은 규칙을 따르고 내장 이름과 겹치지 않는다', () => {
  const declaration = { type: 'number', initial: 0 };

  assert.match(variablesProblem({ name: declaration }) ?? '', /내장/);
  assert.match(variablesProblem({ error: declaration }) ?? '', /내장/);
  assert.match(variablesProblem({ '1a': declaration }) ?? '', /이름/);
  assert.match(variablesProblem({ 'a-b': declaration }) ?? '', /이름/);
  assert.equal(variablesProblem({ 점수_1: declaration }), undefined);
});

test('초기값 크기 상한을 넘으면 거절한다', () => {
  const big = Array.from({ length: 10001 }, () => 0);
  let deep: unknown = [];

  for (let level = 0; level < 17; level += 1) {
    deep = [deep];
  }

  assert.match(variablesProblem({ l: { type: 'list', initial: big } }) ?? '', /초기값/);
  assert.match(variablesProblem({ l: { type: 'list', initial: deep } }) ?? '', /초기값/);
});

test('초기값은 맵을 Map으로 바꾼다', () => {
  const value = initialValue({ type: 'map', initial: { a: [1] } });

  assert.ok(value instanceof Map);
  assert.deepEqual(value.get('a'), [1]);
});

test('선언한 변수는 식에서 쓰고 선언하지 않은 변수는 막는다', () => {
  const declared = { score: { type: 'number', initial: 0 } };
  const pipeline = parsePipeline(build('${score + 1}', declared));

  assert.deepEqual(runChecks(pipeline, { programIds: new Set() }), []);

  assert.throws(() => parsePipeline(build('${score}', {}) as never), /모르는 변수/);
});

test('값 추출 노드가 만든 이름과 같은 변수는 막는다', () => {
  const source = build('${회사}', { 회사: { type: 'text', initial: '' } }) as {
    nodes: unknown[];
    edges: unknown[];
  };

  source.nodes.splice(1, 0, {
    id: 'extract',
    type: 'extract',
    options: { source: 'name', pattern: '(?<회사>[^_]+)' },
    position,
  });
  source.edges = [
    { from: 'watch', fromPort: 'out', to: 'extract' },
    { from: 'extract', fromPort: 'found', to: 'rename' },
  ];

  assert.throws(() => parsePipeline(source), /겹칩니다/);
});
