import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';

test('node:sqlite로 테이블을 만들고 쓰고 읽는다', () => {
  const db = new DatabaseSync(':memory:');

  db.exec('CREATE TABLE runs (id INTEGER PRIMARY KEY, path TEXT NOT NULL)');

  const insert = db.prepare('INSERT INTO runs (path) VALUES (?)');

  insert.run('사진 (1).jpg');

  const select = db.prepare('SELECT id, path FROM runs');
  const row = select.get();

  assert.deepEqual({ ...row }, { id: 1, path: '사진 (1).jpg' });

  db.close();
});
