import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shortcutGroups } from '../src/renderer/features/shell/shortcut-list.ts';

function keysOf(isMac: boolean): Map<string, string> {
  const rows = shortcutGroups(isMac).flatMap((group) => group.rows);

  return new Map(rows.map((row) => [row.action, row.keys]));
}

test('macOS에서는 Cmd 기호로 표시한다', () => {
  const keys = keysOf(true);

  assert.equal(keys.get('검색 열기'), '⌘J');
  assert.equal(keys.get('단축키 안내 열기'), '⌘/');
  assert.equal(keys.get('다시 실행'), '⇧⌘Z');
});

test('Windows에서는 Ctrl로 표시한다', () => {
  const keys = keysOf(false);

  assert.equal(keys.get('검색 열기'), 'Ctrl+J');
  assert.equal(keys.get('단축키 안내 열기'), 'Ctrl+/');
  assert.equal(keys.get('다시 실행'), 'Ctrl+Y');
});

test('같은 동작을 두 번 적지 않는다', () => {
  const rows = shortcutGroups(false).flatMap((group) => group.rows);
  const actions = rows.map((row) => row.action);

  assert.equal(new Set(actions).size, actions.length);
});
