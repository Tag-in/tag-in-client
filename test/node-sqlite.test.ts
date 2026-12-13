import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';

// 로그 저장소로 쓸 내장 node:sqlite가 두 OS의 Node에서 동작하는지 확인한다.
test('node:sqlite로 테이블을 만들고 쓰고 읽는다', () => {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE runs (id INTEGER PRIMARY KEY, path TEXT NOT NULL)');
  db.prepare('INSERT INTO runs (path) VALUES (?)').run('사진 (1).jpg');
  assert.deepEqual({ ...db.prepare('SELECT id, path FROM runs').get() }, { id: 1, path: '사진 (1).jpg' });
  db.close();
});
