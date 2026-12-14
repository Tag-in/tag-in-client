import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import {
  appendFileSync,
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import fsp from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, afterEach, mock, test } from 'node:test';
import { copyFile, moveFile } from '../src/main/engine/safe-fs/index.ts';

async function refuse(): Promise<void> {
  throw new Error('기록 실패');
}

const base = mkdtempSync(join(tmpdir(), 'tag-in-safe-'));

after(() => rmSync(base, { recursive: true, force: true }));

afterEach(() => {
  mock.restoreAll();
  syncBuiltinESMExports();
});

function folders() {
  const root = mkdtempSync(join(base, 'case-'));
  const input = join(root, 'in');
  const output = join(root, 'out');

  mkdirSync(input);
  mkdirSync(output);

  return { root, input, output };
}

function file(path: string, content: string): string {
  writeFileSync(path, content);

  return path;
}

function read(path: string): string {
  return readFileSync(path, 'utf8');
}

function list(dir: string): string[] {
  const names = readdirSync(dir);

  return names.sort();
}

function fail(code: string): Error {
  return Object.assign(new Error(code), { code });
}

function stub(
  name: 'copyFile' | 'rename' | 'unlink',
  implementation: (path: string, ...rest: string[]) => Promise<void>,
): void {
  mock.method(fsp, name, implementation);
  syncBuiltinESMExports();
}

test('이동·복사는 덮어쓰지 않고 번호를 붙인다', async () => {
  const { root, input, output } = folders();

  file(join(output, 'a.txt'), 'old');
  mkdirSync(join(output, 'a (1).txt'));

  const first = file(join(input, 'a.txt'), 'first');
  const moved = await moveFile(first, join(output, 'a.txt'), [root]);

  assert.equal(moved, join(output, 'a (2).txt'));

  const second = file(join(input, '.env'), 'second');
  const copied = await copyFile(second, join(output, 'a.txt'), [root]);

  assert.equal(copied, join(output, 'a (3).txt'));
  assert.equal(read(join(output, 'a.txt')), 'old');
  assert.equal(read(moved), 'first');
  assert.equal(read(copied), 'second');
  assert.deepEqual(list(input), ['.env']);

  const duplicated = await copyFile(second, second, [root]);

  assert.equal(duplicated, join(input, '.env (1)'));
});

test('같은 이름으로 동시에 옮겨도 모두 남는다', async () => {
  const { root, input, output } = folders();

  const contents = Array.from({ length: 20 }, (_, index) => String(index));
  const sources = contents.map((content) => {
    mkdirSync(join(input, content));

    return file(join(input, content, 'a.txt'), content);
  });

  const moves = sources.map((source) => moveFile(source, join(output, 'a.txt'), [root]));
  const results = await Promise.all(moves);
  const movedContents = results.map(read);

  assert.equal(new Set(results).size, 20);
  assert.deepEqual(movedContents.sort(), contents.sort());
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
  const { root, input } = folders();

  const decomposed = file(join(input, '보고서.txt'.normalize('NFD')), 'x');

  await moveFile(decomposed, join(input, '보고서.txt'), [root]);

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
  const modified = new Date('2020-01-02T03:04:05Z');

  utimesSync(source, modified, modified);

  const copied = await copyFile(source, join(output, 'a.txt'), [root]);
  const { mtime } = statSync(copied);

  assert.equal(mtime.toISOString(), '2020-01-02T03:04:05.000Z');
});

test('잠겨 있으면 재시도한다', async () => {
  const { root, input, output } = folders();

  const source = file(join(input, 'a.txt'), 'x');
  const realRename = fsp.rename;
  let calls = 0;

  stub('rename', async (from, to) => {
    calls += 1;

    if (calls < 3) {
      throw fail('EBUSY');
    }

    await realRename(from, to!);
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

  const source = file(join(input, 'a.txt'), 'x');
  const moved = await moveFile(source, join(output, 'a.txt'), [root]);

  assert.equal(read(moved), 'x');
  assert.deepEqual(list(input), []);
});

test('다른 볼륨으로 옮기는 동안 원본이 바뀌면 원본만 남긴다', async () => {
  const { root, input, output } = folders();

  const source = file(join(input, 'a.txt'), 'x');
  const realCopy = fsp.copyFile;

  stub('rename', async () => {
    throw fail('EXDEV');
  });

  stub('copyFile', async (path, target) => {
    await realCopy(path, target);
    appendFileSync(path, 'more');
  });

  await assert.rejects(moveFile(source, join(output, 'a.txt'), [root]), /원본이 바뀌었습니다/);

  assert.equal(read(source), 'xmore');
  assert.deepEqual(list(output), []);
});

test('다른 볼륨에서 원본을 못 지우면 원본만 남긴다', async () => {
  const { root, input, output } = folders();

  const source = file(join(input, 'a.txt'), 'x');
  const realUnlink = fsp.unlink;

  stub('rename', async () => {
    throw fail('EXDEV');
  });

  stub('unlink', async (path) => {
    if (path === source) {
      throw fail('EIO');
    }

    await realUnlink(path);
  });

  await assert.rejects(moveFile(source, join(output, 'a.txt'), [root]), { code: 'EIO' });

  assert.equal(read(source), 'x');
  assert.deepEqual(list(output), []);
});

const workingDevice = statSync(process.cwd()).dev;
const temporaryDevice = statSync(tmpdir()).dev;
const otherVolume = workingDevice !== temporaryDevice;

test('실제 다른 볼륨으로 이동', { skip: !otherVolume }, async () => {
  const { root, input } = folders();

  const far = mkdtempSync(join(process.cwd(), '.tmp-volume-'));

  try {
    const source = file(join(input, 'a.txt'), 'x');
    const moved = await moveFile(source, join(far, 'a.txt'), [root, far]);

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

async function lock(path: string, milliseconds: number) {
  const script = [
    "$handle = [IO.File]::Open($env:LOCK_PATH, 'Open', 'Read', 'None')",
    "'locked'",
    `Start-Sleep -Milliseconds ${milliseconds}`,
    '$handle.Close()',
  ].join('\n');

  const child = spawn('powershell', ['-NoProfile', '-Command', script], {
    env: { ...process.env, LOCK_PATH: path },
  });
  const exited = once(child, 'exit');

  await once(child.stdout, 'data');

  return { child, exited };
}

const windowsOnly = { skip: process.platform !== 'win32' };

test('Windows: 잠금이 풀리면 옮기고, 안 풀리면 원본이 남는다', windowsOnly, async () => {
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

test('놓기 전 기록에 실패하면 원본을 두고 확보한 이름을 지운다', async () => {
  const { root, input, output } = folders();
  const source = file(join(input, 'a.txt'), 'data');
  const target = join(output, 'a.txt');

  await assert.rejects(moveFile(source, target, [root], refuse), /기록 실패/);
  await assert.rejects(copyFile(source, target, [root], refuse), /기록 실패/);
  await assert.rejects(moveFile(source, source, [root], refuse), /기록 실패/);

  assert.equal(readFileSync(source, 'utf8'), 'data');
  assert.deepEqual(readdirSync(output), []);
});

test('진단: 잠금 유지 시간', windowsOnly, async () => {
  const { input } = folders();
  const probe = file(join(input, 'probe.txt'), 'x');

  for (const attempt of [1, 2, 3]) {
    const spawnedAt = Date.now();
    const held = await lock(probe, 1000);
    const lockedAt = Date.now();

    await held.exited;

    const heldFor = Date.now() - lockedAt;

    console.log(`DIAG ${attempt} startup=${lockedAt - spawnedAt} locked-to-exit=${heldFor}`);
  }
});
