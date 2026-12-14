import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parsePipeline, type Pipeline } from '../src/shared/pipeline/index.ts';
import { addNode } from '../src/renderer/features/editor/draft.ts';
import { insertVariable } from '../src/renderer/features/editor/variables.ts';

test('변수는 커서 위치에 넣고 고른 글자를 바꾼다', () => {
  assert.deepEqual(insertVariable('ab', 'name', 1), { text: 'a${name}b', caret: 8 });
  assert.deepEqual(insertVariable('a_old', 'ext', 2, 5), { text: 'a_${ext}', caret: 8 });
  assert.equal(insertVariable('', 'date').text, '${date}');
});

const START: Pipeline = {
  schemaVersion: 1,
  id: 'one',
  name: 'one',
  nodes: [{ id: 'watch', type: 'watch', options: { folder: '/in' }, position: { x: 0, y: 0 } }],
  edges: [],
};

function links({ edges }: Pipeline): string[] {
  return edges.map(({ from, fromPort, to }) => `${from}.${fromPort}>${to}`).sort();
}

test('추가한 노드는 빈 출력에 이어지고, 차 있으면 사이에 들어간다', () => {
  const first = addNode(START, 'rename');
  const between = addNode(first.pipeline, 'rename', 'watch');

  assert.deepEqual(links(between.pipeline), ['rename-2.out>rename-1', 'watch.out>rename-2']);
  assert.doesNotThrow(() => parsePipeline(between.pipeline));

  const moved = between.pipeline.nodes.find((node) => node.id === 'rename-1')!;

  assert.equal(moved.position.x, first.pipeline.nodes[1].position.x * 2);
});

test('조건 노드는 참, 거짓 순서로 잇는다', () => {
  const condition = addNode(START, 'condition');
  const yes = addNode(condition.pipeline, 'rename', condition.id);
  const no = addNode(yes.pipeline, 'rename', condition.id);

  assert.deepEqual(links(no.pipeline), [
    'condition-1.false>rename-2',
    'condition-1.true>rename-1',
    'watch.out>condition-1',
  ]);
});

test('뒤를 이을 수 없으면 연결하지 않고 알린다', () => {
  const linear = addNode(START, 'rename');
  const blocked = addNode(linear.pipeline, 'trash', 'watch');

  assert.match(blocked.notice ?? '', /휴지통 뒤에는/);
  assert.deepEqual(blocked.pipeline.edges, linear.pipeline.edges);

  const ended = addNode(addNode(START, 'trash').pipeline, 'rename', 'trash-1');

  assert.match(ended.notice ?? '', /휴지통 뒤에는/);
  assert.equal(ended.pipeline.edges.length, 1);
});

test('선택이 없으면 끝이 하나일 때만 잇는다', () => {
  const condition = addNode(START, 'condition');
  const loose = addNode(condition.pipeline, 'rename');

  assert.equal(addNode(START, 'rename').pipeline.edges.length, 1);
  assert.deepEqual(loose.pipeline.edges, condition.pipeline.edges);
});
