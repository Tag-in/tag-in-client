import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { executeRename } from '../src/main/engine/actions/index.ts';

const base = mkdtempSync(join(tmpdir(), 'tag-in-rename-'));

after(() => rmSync(base, { recursive: true, force: true }));

const modified = new Date(2026, 2, 5, 12);

function folder(...names: string[]): string {
  const directory = mkdtempSync(join(base, 'case-'));

  for (const name of names) {
    const path = join(directory, name);

    writeFileSync(path, name);
    utimesSync(path, modified, modified);
  }

  return directory;
}

function list(directory: string): string[] {
  const names = readdirSync(directory);

  return names.sort();
}

async function rename(directory: string, name: string, template: string): Promise<void> {
  await executeRename(join(directory, name), template, [directory]);
}

const cases: [string, string, string][] = [
  ['photo.jpg', '${date}_${name}', '2026-03-05_photo.jpg'],
  ['photo.jpg', '${year}-${month} ${kind}', '2026-03 이미지.jpg'],
  ['photo.JPG', '${name}.${ext}', 'photo.JPG'],
  ['a.xyz', '${kind}_${ext}', '기타_xyz.xyz'],
  ['noext', '${name}_1', 'noext_1'],
  ['a.txt', '<>:"/\\|?*\t', '__________.txt'],
  ['a.txt', 'end. . ', 'end.txt'],
  ['a.txt', 'CON', 'CON_.txt'],
  ['a.txt', 'nul.backup', 'nul_.backup.txt'],
  ['a.txt', 'console', 'console.txt'],
];

for (const [name, template, expected] of cases) {
  test(`${name}에 ${JSON.stringify(template)}를 적용한다`, async () => {
    const directory = folder(name);

    await rename(directory, name, template);

    assert.deepEqual(list(directory), [expected]);
  });
}

test('원래 경로와 결과 경로를 돌려준다', async () => {
  const directory = folder('a.txt');
  const source = join(directory, 'a.txt');

  const result = await executeRename(source, 'b', [directory]);

  assert.deepEqual(result, { operation: 'rename', from: source, to: join(directory, 'b.txt') });
});

test('남는 이름이 없으면 실패하고 원본을 둔다', async () => {
  const directory = folder('a.txt');

  await assert.rejects(rename(directory, 'a.txt', ' .. '), /쓸 수 있는 이름/);

  assert.deepEqual(list(directory), ['a.txt']);
});

test('이름이 겹치면 덮어쓰지 않고 번호를 붙인다', async () => {
  const directory = folder('a.txt', 'b.txt');

  await rename(directory, 'a.txt', 'b');

  assert.deepEqual(list(directory), ['b (1).txt', 'b.txt']);
  assert.equal(readFileSync(join(directory, 'b.txt'), 'utf8'), 'b.txt');
});

test('counter는 비어 있는 첫 번호를 쓴다', async () => {
  const directory = folder('a.txt', 'x_1.txt', 'x_3.txt');

  await rename(directory, 'a.txt', 'x_${counter}');

  assert.deepEqual(list(directory), ['x_1.txt', 'x_2.txt', 'x_3.txt']);
});

test('이미 그 번호인 파일은 그대로 둔다', async () => {
  const directory = folder('x_1.txt');

  await rename(directory, 'x_1.txt', 'x_${counter}');

  assert.deepEqual(list(directory), ['x_1.txt']);
});

test('동시에 바꿔도 번호가 겹치지 않는다', async () => {
  const names = ['a.txt', 'b.txt', 'c.txt'];
  const directory = folder(...names);

  await Promise.all(names.map((name) => rename(directory, name, 'x_${counter}')));

  assert.deepEqual(list(directory), ['x_1.txt', 'x_2.txt', 'x_3.txt']);
});

test('대소문자만 바꾸면 번호를 붙이지 않는다', async () => {
  const directory = folder('Photo.jpg');

  await rename(directory, 'Photo.jpg', 'photo');

  assert.deepEqual(list(directory), ['photo.jpg']);
});

test('허용 폴더 밖의 파일은 거부한다', async () => {
  const directory = folder('a.txt');
  const other = folder();

  await assert.rejects(executeRename(join(directory, 'a.txt'), 'b', [other]));

  assert.deepEqual(list(directory), ['a.txt']);
});
