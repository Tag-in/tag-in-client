import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parsePipeline, type Pipeline } from '../src/shared/pipeline/index.ts';
import {
  addNode,
  connect,
  reconnectProblem,
  removeNode,
  setOption,
} from '../src/renderer/features/editor/draft.ts';
import { changeOp, matchRule } from '../src/renderer/features/editor/rule-draft.ts';
import { isRule } from '../src/shared/condition/index.ts';

const EMPTY: Pipeline = {
  schemaVersion: 1,
  id: 'one',
  name: 'one',
  nodes: [{ id: 'watch', type: 'watch', options: { folder: '/in' }, position: { x: 0, y: 0 } }],
  edges: [],
};

test('편집 동작으로 검증을 통과하는 분기 파이프라인을 만든다', () => {
  const condition = addNode(EMPTY, 'condition');
  const rename = addNode(condition.pipeline, 'rename', condition.id);
  const move = addNode(rename.pipeline, 'move', condition.id);

  let pipeline = setOption(move.pipeline, move.id, 'folder', '/out');

  pipeline = connect(pipeline, 'watch', 'out', condition.id);
  pipeline = connect(pipeline, condition.id, 'true', rename.id);
  pipeline = connect(pipeline, condition.id, 'false', move.id);

  assert.doesNotThrow(() => parsePipeline(pipeline));
  assert.notDeepEqual(rename.pipeline.nodes[2].position, move.pipeline.nodes[3].position);
});

test('순환, 트리거로 가는 선, 자기 연결은 연결되지 않는다', () => {
  const first = addNode(EMPTY, 'rename');
  const second = addNode(first.pipeline, 'rename');

  let pipeline = connect(second.pipeline, 'watch', 'out', first.id);

  pipeline = connect(pipeline, first.id, 'out', second.id);

  assert.match(reconnectProblem(pipeline, second.id, 'out', first.id) ?? '', /순환/);
  assert.match(reconnectProblem(pipeline, second.id, 'out', second.id) ?? '', /순환/);
  assert.match(reconnectProblem(pipeline, second.id, 'out', 'watch') ?? '', /트리거/);
  assert.equal(connect(pipeline, second.id, 'out', first.id), pipeline);
});

test('출력 하나의 선은 바꿔 끼우고, 노드를 지우면 선도 지운다', () => {
  const first = addNode(EMPTY, 'rename');
  const second = addNode(first.pipeline, 'rename');

  let pipeline = connect(second.pipeline, 'watch', 'out', first.id);

  pipeline = connect(pipeline, 'watch', 'out', second.id);

  assert.deepEqual(pipeline.edges, [{ from: 'watch', fromPort: 'out', to: second.id }]);
  assert.deepEqual(removeNode(pipeline, second.id).edges, []);
  assert.equal(removeNode(pipeline, 'watch'), pipeline);
});

test('규칙 종류를 바꿔도 검증을 통과한다', () => {
  const match = matchRule('size');
  const all = changeOp(match, 'and');
  const negated = changeOp(all, 'not');

  for (const rule of [all, negated, changeOp(negated, 'or'), changeOp(negated, 'match')]) {
    assert.equal(isRule(rule), true);
  }

  assert.deepEqual(changeOp(negated, 'match'), match);
});
