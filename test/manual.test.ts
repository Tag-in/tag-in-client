import assert from 'node:assert/strict';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { after, test } from 'node:test';
import { collectFiles } from '../src/main/engine/manual/index.ts';
import { createMonitor } from '../src/main/engine/monitor/index.ts';
import { parsePipeline } from '../src/main/engine/pipeline/index.ts';
import { openRunLog } from '../src/main/engine/run-log/index.ts';

const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'tag-in-manual-')));

after(() => rmSync(base, { recursive: true, force: true }));

function folderOf(...segments: string[]): string {
  const folder = join(base, ...segments);

  mkdirSync(folder, { recursive: true });

  return folder;
}

function fileOf(folder: string, name: string): string {
  const path = join(folder, name);

  writeFileSync(path, name);

  return path;
}

test('폴더는 바로 안의 파일만 펼치고, 허용 폴더 밖과 임시 파일과 링크는 뺀다', async () => {
  const allowed = folderOf('collect', 'allowed');
  const outside = folderOf('collect', 'outside');
  const nested = folderOf('collect', 'allowed', 'nested');
  const first = fileOf(allowed, 'a.txt');
  const temporary = fileOf(allowed, 'b.part');
  const stray = fileOf(outside, 'c.txt');
  const link = join(allowed, 'link');

  fileOf(nested, 'deep.txt');
  symlinkSync(outside, link, 'junction');

  const collected = await collectFiles([allowed, first, temporary, stray, link], [allowed]);
  const skipped = collected.skipped.map(({ path }) => path);

  assert.deepEqual(collected.files, [first]);
  assert.deepEqual(collected.outsideFolders, [outside]);
  assert.deepEqual(skipped, [temporary, link]);
});

test('꺼진 파이프라인도 수동 실행하고 대기 항목은 저장하지 않는다', async (context) => {
  const input = folderOf('run', 'in');
  const output = folderOf('run', 'out');
  const data = folderOf('run', 'data');
  const position = { x: 0, y: 0 };
  const pipeline = parsePipeline({
    schemaVersion: 1,
    id: 'one',
    name: 'one',
    nodes: [
      { id: 'watch', type: 'watch', options: { folder: input }, position },
      { id: 'copy', type: 'copy', options: { folder: output }, position },
    ],
    edges: [{ from: 'watch', fromPort: 'out', to: 'copy' }],
  });
  const log = openRunLog(join(data, 'logs.db'));
  const monitor = createMonitor({ log, dataDir: data, trash: async () => {} });

  context.after(async () => {
    await monitor.stop();
    log.close();
  });

  const source = fileOf(input, 'a.txt');

  await monitor.sync([], [base]);
  await monitor.run(pipeline, [source]);
  assert.deepEqual(log.queuedItems('one'), []);

  const deadline = Date.now() + 20_000;

  while (!existsSync(join(output, 'a.txt')) && Date.now() < deadline) {
    await delay(50);
  }

  assert.ok(existsSync(join(output, 'a.txt')));
  await assert.rejects(monitor.run(pipeline, [join(data, 'logs.db')]), /앱 데이터 폴더/);
});
