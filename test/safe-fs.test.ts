import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import fsp from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, afterEach, mock, test } from 'node:test';
import { copyFile, moveFile } from '../src/main/engine/safe-fs.ts';

const base = mkdtempSync(join(tmpdir(), 'tag-in-safe-'));
after(() => rmSync(base, { recursive: true, force: true }));
afterEach(() => {
  mock.restoreAll();
  syncBuiltinESMExports();
});

/** 테스트마다 따로 쓰는 `in`, `out` 폴더. */
function folders() {
  const root = mkdtempSync(join(base, 'case-'));
  const input = join(root, 'in');
  const output = join(root, 'out');
  mkdirSync(input);
  mkdirSync(output);
  return { root, input, output };
}
const file = (path: string, content: string) => (writeFileSync(path, content), path);
const read = (path: string) => readFileSync(path, 'utf8');
const list = (dir: string) => readdirSync(dir).sort();
const fail = (code: string) => Object.assign(new Error(code), { code });

/** `fs/promises` 함수를 바꿔 끼워 잠금, 다른 볼륨 같은 상황을 만든다. */
function stub(name: 'rename' | 'unlink', implementation: (path: string, ...rest: string[]) => Promise<void>) {
  mock.method(fsp, name, implementation);
  syncBuiltinESMExports();
}

test('이동·복사는 덮어쓰지 않고 번호를 붙인다', async () => {
  const { root, input, output } = folders();
  file(join(output, 'a.txt'), 'old');
  mkdirSync(join(output, 'a (1).txt')); // 같은 이름의 폴더도 건너뛴다

  const moved = await moveFile(file(join(input, 'a.txt'), 'first'), join(output, 'a.txt'), [root]);
  assert.equal(moved, join(output, 'a (2).txt'));
  const copied = await copyFile(file(join(input, '.env'), 'second'), join(output, 'a.txt'), [root]);
  assert.equal(copied, join(output, 'a (3).txt'));

  assert.equal(read(join(output, 'a.txt')), 'old');
  assert.equal(read(moved), 'first');
  assert.equal(read(copied), 'second');
  assert.deepEqual(list(input), ['.env']); // 옮긴 원본은 없고 복사한 원본은 남는다
  assert.equal(await copyFile(join(input, '.env'), join(input, '.env'), [root]), join(input, '.env (1)'));
});

test('같은 이름으로 동시에 옮겨도 모두 남는다', async () => {
  const { root, input, output } = folders();
  const sources = Array.from({ length: 20 }, (_, i) => {
    mkdirSync(join(input, String(i)));
    return file(join(input, String(i), 'a.txt'), String(i));
  });
  const results = await Promise.all(sources.map((s) => moveFile(s, join(output, 'a.txt'), [root])));
  assert.equal(new Set(results).size, 20);
  assert.deepEqual(results.map(read).sort(), sources.map((_, i) => String(i)).sort());
});

test('대소문자나 NFC·NFD만 바꾸면 번호 없이 바뀌고, 되돌릴 수 있다', async () => {
  const { root, input } = folders();
  const upper = file(join(input, 'Photo.JPG'), 'x');
  const lower = join(input, 'photo.jpg');
  assert.equal(await moveFile(upper, lower, [root]), lower);
  assert.deepEqual(list(input), ['photo.jpg']);
  await moveFile(lower, upper, [root]);
  assert.deepEqual(list(input), ['Photo.JPG']);
  assert.equal(await moveFile(upper, upper, [root]), upper);
  assert.equal(read(upper), 'x');
});

test('NFD 이름을 NFC로 바꾼다', { skip: process.platform === 'win32' }, async () => {
  // Windows는 NFC와 NFD를 서로 다른 파일로 보므로 해당 없음.
  const { root, input } = folders();
  const nfd = file(join(input, '보고서.txt'.normalize('NFD')), 'x');
  await moveFile(nfd, join(input, '보고서.txt'), [root]);
  assert.deepEqual(list(input), ['보고서.txt']);
});

test('허용 폴더 밖, 없는 원본, 폴더는 아무것도 만들지 않고 거부', async () => {
  const { root, input, output } = folders();
  const source = file(join(input, 'a.txt'), 'x');
  await assert.rejects(moveFile(source, join(output, 'a.txt'), [input]));
  await assert.rejects(copyFile(source, join(output, 'a.txt'), [output]));
  await assert.rejects(moveFile(join(input, 'none.txt'), join(output, 'none.txt'), [root]));
  await assert.rejects(moveFile(input, join(output, 'folder'), [root]));
  assert.deepEqual(list(output), []);
  assert.deepEqual(list(input), ['a.txt']);
});

test('복사는 수정 시각을 유지한다', async () => {
  const { root, input, output } = folders();
  const source = file(join(input, 'a.txt'), 'x');
  utimesSync(source, new Date('2020-01-02T03:04:05Z'), new Date('2020-01-02T03:04:05Z'));
  const copied = await copyFile(source, join(output, 'a.txt'), [root]);
  assert.equal(statSync(copied).mtime.toISOString(), '2020-01-02T03:04:05.000Z');
});

test('잠겨 있으면 재시도한다', async () => {
  const { root, input, output } = folders();
  const source = file(join(input, 'a.txt'), 'x');
  const real = fsp.rename;
  let calls = 0;
  stub('rename', async (from, to) => {
    if (++calls < 3) throw fail('EBUSY');
    await real(from, to!);
  });
  await moveFile(source, join(output, 'a.txt'), [root]);
  assert.equal(calls, 3);
  assert.deepEqual(list(output), ['a.txt']);
});

test('다른 볼륨(EXDEV)은 복사 후 원본을 지운다', async () => {
  const { root, input, output } = folders();
  stub('rename', async () => {
    throw fail('EXDEV');
  });
  const moved = await moveFile(file(join(input, 'a.txt'), 'x'), join(output, 'a.txt'), [root]);
  assert.equal(read(moved), 'x');
  assert.deepEqual(list(input), []);
});

test('다른 볼륨에서 원본을 못 지우면 원본만 남긴다', async () => {
  const { root, input, output } = folders();
  const source = file(join(input, 'a.txt'), 'x');
  const real = fsp.unlink;
  stub('rename', async () => {
    throw fail('EXDEV');
  });
  stub('unlink', async (path) => {
    if (path === source) throw fail('EIO');
    await real(path);
  });
  await assert.rejects(moveFile(source, join(output, 'a.txt'), [root]), { code: 'EIO' });
  assert.equal(read(source), 'x');
  assert.deepEqual(list(output), []);
});

// Windows CI에서는 임시 폴더(C:)와 작업 폴더(D:)의 볼륨이 다르다.
const otherVolume = statSync(process.cwd()).dev !== statSync(tmpdir()).dev;
test('실제 다른 볼륨으로 이동', { skip: !otherVolume }, async () => {
  const { root, input } = folders();
  const far = mkdtempSync(join(process.cwd(), '.tmp-volume-'));
  try {
    const moved = await moveFile(file(join(input, 'a.txt'), 'x'), join(far, 'a.txt'), [root, far]);
    assert.equal(read(moved), 'x');
    assert.deepEqual(list(input), []);
  } finally {
    rmSync(far, { recursive: true, force: true });
  }
});

const canDenyWrite = process.platform !== 'win32' && process.getuid?.() !== 0;
test('끝내 실패하면 원본이 남고 빈 파일을 지운다', { skip: !canDenyWrite }, async () => {
  const { root, input, output } = folders();
  const source = file(join(input, 'a.txt'), 'x');
  chmodSync(input, 0o500);
  try {
    await assert.rejects(moveFile(source, join(output, 'a.txt'), [root]), { code: 'EACCES' });
  } finally {
    chmodSync(input, 0o700);
  }
  assert.equal(read(source), 'x');
  assert.deepEqual(list(output), []);
});

/** PowerShell로 파일을 공유 없이 열어 다른 프로그램이 잡은 상황을 만든다. */
async function lock(path: string, milliseconds: number) {
  const script = `$f = [IO.File]::Open($env:LOCK_PATH, 'Open', 'Read', 'None'); 'locked'; Start-Sleep -Milliseconds ${milliseconds}; $f.Close()`;
  const child = spawn('powershell', ['-NoProfile', '-Command', script], { env: { ...process.env, LOCK_PATH: path } });
  const exited = once(child, 'exit');
  await once(child.stdout, 'data');
  return { child, exited };
}

test('Windows: 잠금이 풀리면 옮기고, 안 풀리면 원본이 남는다', { skip: process.platform !== 'win32' }, async () => {
  const { root, input, output } = folders();
  const brief = file(join(input, 'brief.txt'), 'x');
  const released = await lock(brief, 1000);
  await moveFile(brief, join(output, 'brief.txt'), [root]);
  await released.exited;

  const held = file(join(input, 'held.txt'), 'y');
  const holder = await lock(held, 60_000);
  try {
    await assert.rejects(moveFile(held, join(output, 'held.txt'), [root]));
  } finally {
    holder.child.kill();
    await holder.exited;
  }
  assert.equal(read(held), 'y');
  assert.deepEqual(list(output), ['brief.txt']);
});
