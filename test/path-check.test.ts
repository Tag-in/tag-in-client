import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { after, test } from 'node:test';
import { assertAllowed, pathKey } from '../src/main/engine/path-check/index.ts';

const base = mkdtempSync(join(tmpdir(), 'tag-in-path-'));

after(() => rmSync(base, { recursive: true, force: true }));

const root = join(base, 'Downloads');
const similarSibling = join(base, 'Downloads-private');

mkdirSync(join(root, 'sub'), { recursive: true });
mkdirSync(similarSibling);
writeFileSync(join(root, 'a.txt'), '');
writeFileSync(join(similarSibling, 'secret.txt'), '');

symlinkSync(similarSibling, join(root, 'out-link'), 'junction');
symlinkSync(join(base, 'gone'), join(root, 'dangling'), 'junction');
symlinkSync(join(root, 'sub'), join(base, 'in-link'), 'junction');

function allowed(path: string): Promise<void> {
  return assertAllowed(path, [root]);
}

function rejected(path: string): Promise<void> {
  return assert.rejects(allowed(path), `허용되면 안 됨: ${path}`);
}

test('허용 폴더 안의 파일, 새 파일, 폴더 자신은 통과', async () => {
  await allowed(join(root, 'a.txt'));
  await allowed(join(root, 'new', 'deeper', 'b.txt'));
  await allowed(root);
  await allowed(join(base, 'in-link', 'b.txt'));
});

test('밖의 경로, 비슷한 형제 폴더, 다른 드라이브는 거부', async () => {
  await rejected(join(similarSibling, 'secret.txt'));
  await rejected(join(similarSibling, 'new.txt'));
  await rejected(base);
  await rejected(join(import.meta.dirname, 'x.txt'));
});

test("'..'와 상대 경로는 거부", async () => {
  await rejected(`${root}${sep}..${sep}Downloads-private${sep}secret.txt`);
  await rejected(`${root}${sep}out-link${sep}..${sep}a.txt`);
  await rejected('a.txt');
});

test('밖을 가리키는 링크·정션과 끊어진 링크는 거부', async () => {
  await rejected(join(root, 'out-link'));
  await rejected(join(root, 'out-link', 'secret.txt'));
  await rejected(join(root, 'out-link', 'new.txt'));
  await rejected(join(root, 'dangling'));
  await rejected(join(root, 'dangling', 'new.txt'));
});

test('파일 심볼릭 링크 우회 거부', { skip: process.platform === 'win32' }, async () => {
  const link = join(root, 'file-link');

  symlinkSync(join(similarSibling, 'secret.txt'), link);

  await rejected(link);
});

test('대소문자가 다르게 등록돼도 같은 폴더로 본다', async () => {
  await assertAllowed(join(root, 'a.txt'), [join(base, 'DOWNLOADS')]);
});

test('확인할 수 없는 허용 폴더는 건너뛴다', async () => {
  const path = join(root, 'a.txt');
  const gone = join(base, 'gone');

  await assertAllowed(path, [gone, root]);
  await assert.rejects(assertAllowed(path, [gone]));
  await assert.rejects(assertAllowed(path, []));
});

test('비교 키는 대소문자, NFC·NFD, 링크 경유가 달라도 같다', async () => {
  const key = await pathKey(join(root, 'sub', '보고서.TXT'));
  const decomposedName = '보고서.txt'.normalize('NFD');

  assert.equal(await pathKey(join(root, 'SUB', '보고서.txt')), key);
  assert.equal(await pathKey(join(root, 'sub', decomposedName)), key);
  assert.equal(await pathKey(join(base, 'in-link', '보고서.txt')), key);
  assert.notEqual(await pathKey(join(root, '보고서.txt')), key);
});
