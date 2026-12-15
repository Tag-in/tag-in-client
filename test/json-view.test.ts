import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changesOf } from '../src/renderer/features/json/json-changes.ts';
import { syntaxProblem } from '../src/renderer/features/json/json-syntax.ts';

const BROKEN = [
  { text: '{\n  "name": "a",\n}', line: 3 },
  { text: '{\n  "name" "a"\n}', line: 2 },
  { text: '[\n1,\n,\n]', line: 3 },
  { text: '{}\n}', line: 2 },
  { text: '{\n  "a": tru\n}', line: 2 },
  { text: '{\n  "a": "열린\n}', line: 2 },
  { text: '', line: 1 },
];

test('문법 오류가 난 줄을 찾는다', () => {
  for (const { text, line } of BROKEN) {
    assert.equal(syntaxProblem(text)?.line, line, JSON.stringify(text));
  }

  assert.equal(syntaxProblem('{"a":[1,-2.5e3,true,null,"\\u0041\\n"],"b":{}}'), undefined);
});

test('바뀐 항목은 id로 찾아 요약한다', () => {
  const before = {
    name: 'a',
    nodes: [{ id: 'watch', options: { folder: '/a' } }],
    folders: ['/a'],
  };
  const after = {
    name: 'a',
    nodes: [
      { id: 'move-1', options: {} },
      { id: 'watch', options: { folder: '/b' } },
    ],
    folders: ['/b'],
  };

  assert.deepEqual(changesOf(JSON.stringify(before), JSON.stringify(after)), [
    'nodes[watch].options.folder 바뀜',
    'nodes[move-1] 추가',
    'folders[/a] 삭제',
    'folders[/b] 추가',
  ]);
  assert.deepEqual(changesOf('{"a":[1,2]}', '{"a":[1,2]}'), []);
  assert.deepEqual(changesOf('{ broken', '{}'), []);
});
