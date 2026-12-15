import assert from 'node:assert/strict';
import { chmod, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { explainFailure, isAccessDenied } from '../src/main/engine/safe-fs/index.ts';

test('explainFailure adds the guide of the platform to permission errors', () => {
  const denied = Object.assign(new Error('EPERM: rename'), { code: 'EPERM' });
  const locked = Object.assign(new Error('EBUSY: rename'), { code: 'EBUSY' });

  assert.match(explainFailure(denied, 'darwin'), /파일 및 폴더.*EPERM: rename/);
  assert.match(explainFailure(denied, 'win32'), /제어된 폴더 액세스.*EPERM: rename/);
  assert.match(explainFailure(locked, 'win32'), /다른 프로그램.*EBUSY/);
});

test(
  'isAccessDenied detects a folder that cannot be read',
  { skip: process.platform === 'win32' },
  async (context) => {
    const root = await mkdtemp(join(tmpdir(), 'tag-in-access-'));
    const folder = join(root, 'closed');

    context.after(async () => {
      await chmod(folder, 0o700);
      await rm(root, { recursive: true });
    });

    await mkdir(folder);

    assert.equal(await isAccessDenied(folder), false);

    await chmod(folder, 0o000);

    assert.equal(await isAccessDenied(folder), true);
    assert.equal(await isAccessDenied(join(root, 'missing')), false);
  },
);

test('없는 파일과 깨진 JSON 오류는 한국어로 알린다', () => {
  const missing = Object.assign(new Error('ENOENT: no such file'), { code: 'ENOENT', path: '/a' });

  assert.match(explainFailure(missing), /찾을 수 없습니다.*\(ENOENT: \/a\)/);
  assert.throws(
    () => JSON.parse('{\n  "name" 1\n}'),
    (error: Error) => /2번째 줄/.test(explainFailure(error)),
  );
});
