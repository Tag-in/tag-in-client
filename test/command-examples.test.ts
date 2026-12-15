import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COMMAND_EXAMPLES, parseArguments, usesVariable } from '../src/shared/command/index.ts';

test('명령 예시는 모두 인자로 나뉘고 입력과 출력 변수를 쓴다', () => {
  for (const example of COMMAND_EXAMPLES) {
    const parsed = parseArguments(example.arguments);

    assert.ok(usesVariable(parsed, 'input'), example.name);
    assert.ok(usesVariable(parsed, 'output'), example.name);
    assert.match(example.extension, /^[A-Za-z0-9]{1,16}$/, example.name);
  }
});
