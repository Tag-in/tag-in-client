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
import {
  endGroup,
  record,
  redo,
  startHistory,
  undo,
} from '../src/renderer/features/editor/history.ts';
import { commandOf } from '../src/renderer/features/editor/shortcuts.ts';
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

  assert.deepEqual(pipeline.edges, [
    { from: first.id, fromPort: 'out', to: second.id },
    { from: 'watch', fromPort: 'out', to: second.id },
  ]);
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

  const written = changeOp(all, 'expression');

  for (const rule of [written, changeOp(written, 'and'), changeOp(written, 'not')]) {
    assert.equal(isRule(rule), true);
  }

  assert.equal(isRule(changeOp(written, 'match')), true);
});

function named(name: string): Pipeline {
  return { ...EMPTY, name };
}

test('실행 취소와 다시 실행은 묶음 단위로 움직인다', () => {
  let history = record(startHistory(EMPTY), named('가'), 'name');

  history = record(history, named('가나'), 'name');
  history = record(endGroup(history), named('가나다'), 'name');

  assert.equal(history.past.length, 2);
  assert.equal(record(history, named('가나다')), history);

  history = undo(history);

  assert.equal(history.present.name, '가나');
  assert.equal(redo(history).present.name, '가나다');

  history = undo(history);

  assert.equal(history.present, EMPTY);
  assert.equal(undo(history), history);

  history = record(history, named('라'));

  assert.equal(redo(history), history);
});

test('실행 취소 기록은 100단계까지 남긴다', () => {
  let history = startHistory(EMPTY);

  for (let step = 1; step <= 101; step += 1) {
    history = record(history, named(String(step)));
  }

  assert.equal(history.past.length, 100);
  assert.equal(history.past[0].name, '1');
});

test('단축키는 OS의 조합키를 따른다', () => {
  const press = {
    key: 'z',
    code: 'KeyZ',
    metaKey: false,
    ctrlKey: false,
    shiftKey: false,
    altKey: false,
  };

  assert.equal(commandOf({ ...press, metaKey: true }, true), 'undo');
  assert.equal(commandOf({ ...press, metaKey: true, shiftKey: true }, true), 'redo');
  assert.equal(commandOf({ ...press, ctrlKey: true }, true), undefined);
  assert.equal(commandOf({ ...press, ctrlKey: true }, false), 'undo');
  assert.equal(commandOf({ ...press, ctrlKey: true, key: 'y' }, false), 'redo');
  assert.equal(commandOf({ ...press, ctrlKey: true, key: 'ㄴ', code: 'KeyS' }, false), 'save');
  assert.equal(commandOf(press, false), undefined);
});
