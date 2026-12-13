import assert from 'node:assert/strict';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { executeCopy, executeMove } from '../src/main/engine/actions/index.ts';

const base = mkdtempSync(join(tmpdir(), 'tag-in-transfer-'));

after(() => rmSync(base, { recursive: true, force: true }));

const modified = new Date(2026, 2, 5, 12);

function folders(name = 'photo.jpg') {
  const root = mkdtempSync(join(base, 'case-'));
  const input = join(root, 'in');
  const output = join(root, 'out');

  mkdirSync(input);
  mkdirSync(output);

  const source = join(input, name);

  writeFileSync(source, name);
  utimesSync(source, modified, modified);

  return { root, input, output, source, allowed: [input, output] };
}

test('날짜별 하위 폴더를 만들고 옮긴다', async () => {
  const { output, source, allowed } = folders();

  const result = await executeMove(
    source,
    { folder: output, subfolder: '${year}/${month}' },
    allowed,
  );

  const target = join(output, '2026', '03', 'photo.jpg');

  assert.deepEqual(result, { operation: 'move', from: source, to: target });
  assert.ok(existsSync(target));
  assert.ok(!existsSync(source));
});

test('종류별 하위 폴더에 복사하고, 다시 복사하면 번호를 붙인다', async () => {
  const { output, source, allowed } = folders();
  const options = { folder: output, subfolder: './${kind}\\' };

  await executeCopy(source, options, allowed);
  await executeCopy(source, options, allowed);

  const names = readdirSync(join(output, '이미지'));

  assert.deepEqual(names.sort(), ['photo (1).jpg', 'photo.jpg']);
  assert.ok(existsSync(source));
});

test('값이 비는 단계는 건너뛴다', async () => {
  const { output, source, allowed } = folders('noext');

  await executeMove(source, { folder: output, subfolder: '${ext}/${year}' }, allowed);

  assert.ok(existsSync(join(output, '2026', 'noext')));
});

test('대상 폴더가 없으면 만들지 않고 실패한다', async () => {
  const { root, source } = folders();
  const missing = join(root, 'missing');

  await assert.rejects(executeMove(source, { folder: missing, subfolder: 'a' }, [root]));

  assert.ok(!existsSync(missing));
  assert.ok(existsSync(source));
});

test('하위 폴더 자리에 파일이 있으면 실패하고 원본을 둔다', async () => {
  const { output, source, allowed } = folders();

  writeFileSync(join(output, 'taken'), '');

  await assert.rejects(executeMove(source, { folder: output, subfolder: 'taken/a' }, allowed));

  assert.ok(existsSync(source));
});

test('남는 이름이 없는 단계는 폴더를 만들지 않고 실패한다', async () => {
  const { output, source, allowed } = folders();

  await assert.rejects(
    executeMove(source, { folder: output, subfolder: 'a/...' }, allowed),
    /쓸 수 있는 이름/,
  );

  assert.deepEqual(readdirSync(output), []);
});

test('링크를 지나 허용 폴더 밖에 폴더를 만들지 않는다', async () => {
  const { root, output, source, allowed } = folders();
  const outside = join(root, 'outside');

  mkdirSync(outside);
  symlinkSync(outside, join(output, 'link'), 'junction');

  await assert.rejects(executeMove(source, { folder: output, subfolder: 'link/new' }, allowed));

  assert.deepEqual(readdirSync(outside), []);
  assert.ok(existsSync(source));
});

test('허용 폴더 밖의 원본은 폴더를 만들기 전에 거부한다', async () => {
  const { output, source } = folders();

  await assert.rejects(executeMove(source, { folder: output, subfolder: 'a' }, [output]));

  assert.deepEqual(readdirSync(output), []);
});
