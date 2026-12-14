import assert from 'node:assert/strict';
import { test } from 'node:test';
import { insertVariable } from '../src/renderer/features/editor/variables.ts';

test('변수는 커서 위치에 넣고 고른 글자를 바꾼다', () => {
  assert.deepEqual(insertVariable('ab', 'name', 1), { text: 'a${name}b', caret: 8 });
  assert.deepEqual(insertVariable('a_old', 'ext', 2, 5), { text: 'a_${ext}', caret: 8 });
  assert.equal(insertVariable('', 'date').text, '${date}');
});
