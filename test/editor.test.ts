import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parsePipeline, type Pipeline } from '../src/shared/pipeline/index.ts';
import {
  addNode,
  changeVariable,
  declareVariable,
  duplicateNode,
  removeVariable,
  renameVariable,
} from '../src/renderer/features/editor/draft.ts';
import { arrange } from '../src/renderer/features/editor/layout.ts';
import { nodeNames } from '../src/renderer/features/editor/names.ts';
import { outcomeOf } from '../src/renderer/features/editor/preview-summary.ts';
import { problemsOf } from '../src/renderer/features/editor/problems.ts';
import { describeRule } from '../src/renderer/features/editor/rule-summary.ts';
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

test('문제는 모두 노드별로 찾아 화면 말로 알린다', () => {
  const first = addNode(START, 'move');
  const second = addNode(first.pipeline, 'command', 'move-1');
  const loose = addNode(second.pipeline, 'copy', 'watch');
  const pipeline = { ...loose.pipeline, edges: second.pipeline.edges };
  const messages = problemsOf(pipeline, []).map(({ nodeId, message }) => `${nodeId} ${message}`);

  assert.deepEqual(messages, [
    'move-1 대상 폴더를 골라 주세요',
    'command-1 프로그램을 골라 주세요',
    'command-1 인자: 값을 입력해 주세요',
    'copy-1 대상 폴더를 골라 주세요',
    'copy-1 앞 단계와 연결되지 않았습니다',
  ]);
  assert.deepEqual(problemsOf(START, []), []);
});

test('같은 종류가 여럿이면 번호를 붙인다', () => {
  const first = addNode(START, 'rename');
  const second = addNode(first.pipeline, 'rename', 'rename-1');

  assert.equal(nodeNames(first.pipeline).get('rename-1'), '이름 변경');
  assert.equal(nodeNames(second.pipeline).get('rename-2'), '이름 변경 2');
});

test('조건 규칙을 한 줄로 요약한다', () => {
  const size = { op: 'match', field: 'size', cmp: 'atLeast', value: 2 * 1024 * 1024 } as const;
  const kind = { op: 'match', field: 'kind', cmp: 'is', value: '문서' } as const;
  const either = { op: 'or', rules: [size, kind] } as const;

  assert.equal(describeRule(kind), '종류가 문서');
  assert.equal(
    describeRule({ op: 'not', rule: { op: 'or', rules: [...either.rules] } }),
    '(크기 2MB 이상 또는 종류가 문서) 아님',
  );
});

test('복제는 옵션만 옮기고 연결하지 않는다', () => {
  const first = addNode(START, 'rename');
  const copy = duplicateNode(first.pipeline, 'rename-1')!;

  assert.equal(copy.id, 'rename-2');
  assert.deepEqual(copy.pipeline.nodes[2].options, first.pipeline.nodes[1].options);
  assert.notDeepEqual(copy.pipeline.nodes[2].position, first.pipeline.nodes[1].position);
  assert.deepEqual(copy.pipeline.edges, first.pipeline.edges);
  assert.equal(duplicateNode(START, 'watch'), undefined);
});

test('자동 정렬은 단계를 열로, 갈래를 행으로 놓고 겹치지 않는다', () => {
  const condition = addNode(START, 'condition');
  const yes = addNode(condition.pipeline, 'rename', condition.id);
  const no = addNode(yes.pipeline, 'rename', condition.id);
  const loose = duplicateNode(no.pipeline, 'rename-1')!;
  const places = arrange(loose.pipeline).nodes.map(({ id, position }) => {
    return `${id} ${position.x / 240},${position.y / 130}`;
  });

  assert.deepEqual(places, [
    'watch 0,0',
    'condition-1 1,0',
    'rename-1 2,0',
    'rename-2 2,1',
    'rename-3 0,2',
  ]);
});

test('미리보기 결과를 바뀜, 그대로, 실패로 나눈다', () => {
  const source = '/in/a.txt';
  const condition = { operation: 'condition-true', to: source };

  assert.equal(outcomeOf({ source, steps: [condition] }), 'unchanged');
  assert.equal(outcomeOf({ source, steps: [{ operation: 'move', to: '/out/a.txt' }] }), 'changed');
  assert.equal(outcomeOf({ source, steps: [{ operation: 'trash', to: source }] }), 'changed');
  assert.equal(outcomeOf({ source, steps: [], error: '실패' }), 'failed');
});

test('변수를 선언하고 이름을 바꾸면 set 노드도 따라간다', () => {
  const declared = declareVariable(declareVariable(START));

  assert.deepEqual(Object.keys(declared.variables ?? {}), ['변수1', '변수2']);

  const added = addNode(declared, 'set', 'watch');
  const setNode = added.pipeline.nodes.find((node) => node.type === 'set')!;

  assert.equal(setNode.options.name, '변수1');

  const renamed = renameVariable(added.pipeline, '변수1', 'score');
  const renamedNode = renamed.nodes.find((node) => node.type === 'set')!;

  assert.equal(renamedNode.options.name, 'score');
  assert.deepEqual(Object.keys(renamed.variables ?? {}), ['score', '변수2']);
  assert.doesNotThrow(() => parsePipeline(renamed));

  const changed = changeVariable(renamed, 'score', { type: 'text', initial: '', persistent: true });

  assert.equal(changed.variables?.score.type, 'text');
});

test('마지막 변수를 지우면 variables 필드가 사라진다', () => {
  const declared = declareVariable(START);
  const removed = removeVariable(declared, '변수1');

  assert.equal('variables' in removed, false);
});
