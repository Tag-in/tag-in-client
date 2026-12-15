import assert from 'node:assert/strict';
import fs, { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';

const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'tag-in-location-')));

after(() => rmSync(base, { recursive: true, force: true }));

test('경로를 확인하는 사이에 파일이 생겨도 실패하지 않는다', async () => {
  const target = join(base, 'a.txt');
  const native = fs.realpath.native;

  fs.realpath.native = ((path: string, callback: (error: Error | null, to?: string) => void) => {
    fs.realpath.native = native;
    syncBuiltinESMExports();

    native(path, (error, to) => {
      writeFileSync(target, 'a');
      callback(error, to);
    });
  }) as typeof native;
  syncBuiltinESMExports();

  const { assertAllowed } = await import('../src/main/engine/path-check/index.ts');

  await assert.doesNotReject(assertAllowed(target, [base]));
});
