import assert from 'node:assert/strict';
import {
  appendFileSync,
  mkdirSync,
  mkdtempSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { after, test, type TestContext } from 'node:test';
import { watchFolder } from '../src/main/engine/watcher/index.ts';

const base = mkdtempSync(join(tmpdir(), 'tag-in-watcher-'));

after(() => rmSync(base, { recursive: true, force: true }));

function folders() {
  const root = mkdtempSync(join(base, 'case-'));
  const input = join(root, 'in');
  const outside = join(root, 'outside');

  mkdirSync(input);
  mkdirSync(outside);

  return { root, input, outside };
}

async function start(context: TestContext, folder: string) {
  const found: string[] = [];
  const errors: Error[] = [];
  const watcher = await watchFolder(
    folder,
    [folder],
    (path) => found.push(path),
    (error) => errors.push(error),
  );

  context.after(() => watcher.close());

  return { found, errors, watcher };
}

async function until(condition: () => boolean): Promise<void> {
  const deadline = Date.now() + 10_000;

  while (!condition() && Date.now() < deadline) {
    await delay(50);
  }
}

async function settle(): Promise<void> {
  await delay(500);
}

test('파일 수백 개를 한꺼번에 넣어도 누락과 중복이 없다', async (context) => {
  const { input } = folders();
  const { found, errors } = await start(context, input);
  const paths = Array.from({ length: 300 }, (_, index) => join(input, `file-${index}.txt`));

  for (const path of paths) {
    writeFileSync(path, 'data');
  }

  await until(() => found.length >= paths.length);
  await settle();

  assert.deepEqual(found.toSorted(), paths.toSorted());
  assert.deepEqual(errors, []);
});

test('기존 파일, 시스템 파일, 하위 폴더는 무시한다', async (context) => {
  const { input } = folders();

  writeFileSync(join(input, 'old.txt'), 'old');
  mkdirSync(join(input, 'sub'));

  const { found } = await start(context, input);
  const ignored = ['.DS_Store', '._photo.jpg', '.localized', 'Desktop.ini', 'Thumbs.db'];

  for (const name of ignored) {
    writeFileSync(join(input, name), name);
  }

  writeFileSync(join(input, 'old.txt'), 'changed');
  writeFileSync(join(input, 'sub', 'deep.txt'), 'deep');
  mkdirSync(join(input, 'later'));
  writeFileSync(join(input, 'later', 'deep.txt'), 'deep');
  writeFileSync(join(input, 'new.txt'), 'new');

  await until(() => found.length > 0);
  await settle();

  assert.deepEqual(found, [join(input, 'new.txt')]);
});

test('폴더 링크는 무시하고 따라가지 않는다', async (context) => {
  const { input, outside } = folders();
  const { found } = await start(context, input);
  const marker = join(input, 'marker.txt');

  writeFileSync(join(outside, 'secret.txt'), 'secret');
  symlinkSync(outside, join(input, 'link'), 'junction');
  writeFileSync(marker, 'marker');

  await until(() => found.length > 0);
  await settle();

  assert.deepEqual(found, [marker]);
});

test('파일 링크는 무시한다', { skip: process.platform === 'win32' }, async (context) => {
  const { input, outside } = folders();
  const { found } = await start(context, input);
  const marker = join(input, 'marker.txt');

  writeFileSync(join(outside, 'secret.txt'), 'secret');
  symlinkSync(join(outside, 'secret.txt'), join(input, 'link.txt'));
  writeFileSync(marker, 'marker');

  await until(() => found.length > 0);
  await settle();

  assert.deepEqual(found, [marker]);
});

test('이름이 바뀌거나 지웠다 다시 넣으면 새 파일로 감지한다', async (context) => {
  const { input } = folders();
  const partial = join(input, 'movie.bin');
  const movie = join(input, 'movie.mp4');
  const { found } = await start(context, input);

  writeFileSync(partial, 'data');
  await until(() => found.includes(partial));

  renameSync(partial, movie);
  await until(() => found.includes(movie));
  await settle();

  unlinkSync(movie);
  await settle();
  writeFileSync(movie, 'again');
  await until(() => found.length >= 3);
  await settle();

  assert.deepEqual(found, [partial, movie, movie]);
});

test('지우고 곧바로 다시 넣어도 감지한다', async (context) => {
  const { input } = folders();
  const file = join(input, 'a.txt');
  const { found } = await start(context, input);

  writeFileSync(file, 'first');
  await until(() => found.length >= 1);
  await settle();

  unlinkSync(file);
  await delay(50);
  writeFileSync(file, 'second');
  await until(() => found.length >= 2);

  assert.deepEqual(found, [file, file]);
});

test('감시 폴더가 링크여도 설정한 경로로 알려 준다', async (context) => {
  const { root, input } = folders();
  const linked = join(root, 'linked');

  symlinkSync(input, linked, 'junction');

  const { found } = await start(context, linked);

  writeFileSync(join(input, 'a.txt'), 'data');
  await until(() => found.length > 0);

  assert.deepEqual(found, [join(linked, 'a.txt')]);
});

test('허용 폴더 밖이거나 폴더가 아니면 거부한다', async () => {
  const { input, outside } = folders();
  const file = join(input, 'a.txt');
  const ignore = () => {};

  writeFileSync(file, 'data');

  await assert.rejects(watchFolder(outside, [input], ignore, ignore), /허용 폴더 밖/);
  await assert.rejects(watchFolder(file, [input], ignore, ignore), /감시할 폴더가 아닙니다/);
  await assert.rejects(watchFolder(join(input, 'gone'), [input], ignore, ignore), /ENOENT/);
});

test('임시 확장자는 무시하고, 이름이 바뀌면 한 번 알린다', async (context) => {
  const { input } = folders();
  const movie = join(input, 'movie.mp4');
  const { found } = await start(context, input);
  const partials = ['movie.mp4.CRDOWNLOAD', 'a.part', 'b.download', 'c.tmp'];

  for (const name of partials) {
    writeFileSync(join(input, name), 'data');
  }

  await delay(3000);
  assert.deepEqual(found, []);

  renameSync(join(input, 'movie.mp4.CRDOWNLOAD'), movie);
  await until(() => found.length > 0);
  await settle();

  assert.deepEqual(found, [movie]);
});

test('나눠 쓰는 파일은 다 쓴 뒤에 알린다', async (context) => {
  const { input } = folders();
  const file = join(input, 'big.bin');
  const sizes: number[] = [];
  const watcher = await watchFolder(
    input,
    [input],
    (path) => sizes.push(statSync(path).size),
    () => {},
  );

  context.after(() => watcher.close());

  for (let count = 0; count < 5; count += 1) {
    appendFileSync(file, 'chunk');
    await delay(700);
  }

  assert.deepEqual(sizes, []);

  await until(() => sizes.length > 0);

  assert.deepEqual(sizes, [25]);
});

test('0바이트 파일은 내용이 생길 때까지 기다린다', async (context) => {
  const { input } = folders();
  const movie = join(input, 'movie.mp4');
  const partial = join(input, 'movie.mp4.part');
  const { found } = await start(context, input);

  writeFileSync(movie, '');
  writeFileSync(partial, 'data');

  await delay(3000);
  assert.deepEqual(found, []);

  renameSync(partial, movie);
  await until(() => found.length > 0);
  await settle();

  assert.deepEqual(found, [movie]);
});

test('기다리는 중에 지운 파일은 알리지 않는다', async (context) => {
  const { input } = folders();
  const file = join(input, 'a.txt');
  const { found, errors } = await start(context, input);

  writeFileSync(file, 'data');
  await delay(700);
  unlinkSync(file);
  await delay(3000);

  assert.deepEqual(found, []);
  assert.deepEqual(errors, []);
});

test('감시를 닫으면 기다리던 파일을 알리지 않는다', async (context) => {
  const { input } = folders();
  const { found, watcher } = await start(context, input);

  writeFileSync(join(input, 'a.txt'), 'data');
  await delay(700);
  await watcher.close();
  await delay(3000);

  assert.deepEqual(found, []);
});

test('감시가 알아챈 파일을 다시 알려 달라고 해도 한 번만 알린다', async (context) => {
  const { input } = folders();
  const file = join(input, 'a.txt');
  const { found, watcher } = await start(context, input);

  writeFileSync(file, 'data');
  await delay(700);

  const [listed] = await watcher.listFiles();

  watcher.report(listed);
  await until(() => found.length > 0);
  await delay(3000);

  assert.deepEqual(found, [file]);
});

test('깊이를 주면 그 단계까지의 파일만 알리고 숨김, 묶음, 대상 폴더는 뺀다', async (context) => {
  const { input } = folders();
  const found: string[] = [];
  const deep = join(input, 'a', 'b');
  const skipped = [join(input, '.hidden'), join(input, 'Some.app'), join(input, 'Done', 'old')];

  mkdirSync(join(deep, 'c'), { recursive: true });

  for (const folder of skipped) {
    mkdirSync(folder, { recursive: true });
  }

  const scope = { depth: 2, destinations: [join(input, 'done'), join(input, 'later')] };
  const watcher = await watchFolder(
    input,
    [input],
    (path) => found.push(path),
    () => {},
    scope,
  );

  context.after(() => watcher.close());

  const wanted = [join(input, 'top.txt'), join(input, 'a', 'one.txt'), join(deep, 'two.txt')];

  for (const folder of [...skipped, join(deep, 'c')]) {
    writeFileSync(join(folder, 'ignored.txt'), 'data');
  }

  mkdirSync(join(input, 'later'));
  writeFileSync(join(input, 'later', 'ignored.txt'), 'data');

  for (const path of wanted) {
    writeFileSync(path, 'data');
  }

  await until(() => found.length >= wanted.length);
  await delay(3000);

  assert.deepEqual(found.toSorted(), wanted.toSorted());

  const listed = await watcher.listFiles();

  assert.equal(listed.length, wanted.length);
});

test('파일이 든 폴더를 옮겨 넣어도 알린다', async (context) => {
  const { input, outside } = folders();
  const found: string[] = [];

  writeFileSync(join(outside, 'inside.txt'), 'data');

  const watcher = await watchFolder(
    input,
    [input],
    (path) => found.push(path),
    () => {},
    { depth: 1, destinations: [] },
  );

  context.after(() => watcher.close());
  renameSync(outside, join(input, 'moved'));
  await until(() => found.length > 0);
  await settle();

  assert.deepEqual(found, [join(input, 'moved', 'inside.txt')]);
});

test('공유 감시자는 이름 필터와 이벤트를 따로 적용하고 연속 쓰기를 한 번만 알린다', async (context) => {
  const { input } = folders();
  const existing = join(input, 'note1.PDF');
  const added = join(input, 'note2.pdf');
  const both: string[] = [];
  const changes: string[] = [];
  const ignoredAdds: string[] = [];
  const errors: Error[] = [];
  const scope = {
    depth: 0,
    destinations: [],
    stableMs: 500,
    patterns: ['note?.pdf', '*.txt', '!skip*'],
  };

  writeFileSync(existing, 'old');

  const first = await watchFolder(
    input,
    [input],
    (path) => both.push(path),
    (error) => errors.push(error),
    { ...scope, event: 'both' },
  );
  context.after(() => first.close());

  const second = await watchFolder(
    input,
    [input],
    (path) => changes.push(path),
    (error) => errors.push(error),
    { ...scope, event: 'change', caseSensitive: true },
    async (path) => {
      ignoredAdds.push(path);
    },
  );
  context.after(() => second.close());

  writeFileSync(added, 'first');
  writeFileSync(join(input, 'skip.txt'), 'ignored');
  writeFileSync(join(input, 'note11.pdf'), 'ignored');
  appendFileSync(existing, 'new');

  await delay(300);
  appendFileSync(added, 'second');
  await delay(350);
  assert.equal(both.includes(added), false);

  await until(() => both.length >= 2 && ignoredAdds.length >= 1);
  assert.deepEqual(ignoredAdds, [added]);
  assert.deepEqual(both.toSorted(), [existing, added]);
  assert.deepEqual(changes, []);

  appendFileSync(added, 'last');
  await until(() => changes.length >= 1 && both.length >= 3);
  assert.deepEqual(changes, [added]);
  assert.equal(both.length, 3);
  assert.deepEqual(errors, []);
});
