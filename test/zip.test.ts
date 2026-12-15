import assert from 'node:assert/strict';
import { once } from 'node:events';
import {
  createWriteStream,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { after, test } from 'node:test';
import { ZipFile } from 'yazl';
import { exportPipeline } from '../src/shared/pipeline/index.ts';
import { openArchive, registerZipPasswords } from '../src/main/engine/actions/index.ts';
import { parsePipeline } from '../src/main/engine/pipeline/index.ts';
import { previewPipeline } from '../src/main/engine/preview/index.ts';
import { openRunLog } from '../src/main/engine/run-log/index.ts';
import { retryRun, runPipeline } from '../src/main/engine/runner/index.ts';
import { undoRun } from '../src/main/engine/undo/index.ts';

const base = mkdtempSync(join(tmpdir(), 'tag-in-zip-'));

after(() => rmSync(base, { recursive: true, force: true }));

const position = { x: 0, y: 0 };

const FLAG_OFFSETS = new Map([
  [0x04034b50, 6],
  [0x02014b50, 8],
]);

function setup(type: 'zip' | 'unzip') {
  const root = mkdtempSync(join(base, 'case-'));
  const input = join(root, 'in');
  const output = join(root, 'out');
  const bin = join(root, 'bin');

  for (const folder of [input, output, bin]) {
    mkdirSync(folder);
  }

  const nodes = [
    { id: 'watch', type: 'watch', options: { folder: input }, position },
    { id: 'act', type, options: { folder: output }, position },
  ];
  const edges = [{ from: 'watch', fromPort: 'out', to: 'act' }];
  const pipeline = parsePipeline({ schemaVersion: 1, id: 'p', name: 'test', nodes, edges });
  const log = openRunLog(join(root, 'log.db'));

  async function trash(path: string): Promise<void> {
    renameSync(path, join(bin, basename(path)));
  }

  return { root, input, output, bin, pipeline, log, trash };
}

async function writeZip(path: string, entries: Record<string, string>): Promise<void> {
  const archive = new ZipFile();
  const target = createWriteStream(path);

  archive.outputStream.pipe(target);

  for (const [name, content] of Object.entries(entries)) {
    archive.addBuffer(Buffer.from(content), name);
  }

  archive.end();
  await once(target, 'close');
}

function rewriteName(path: string, from: Buffer, to: Buffer): void {
  const bytes = readFileSync(path);

  assert.equal(from.length, to.length);

  let index = bytes.indexOf(from);

  assert.notEqual(index, -1);

  while (index !== -1) {
    to.copy(bytes, index);
    index = bytes.indexOf(from, index + 1);
  }

  writeFileSync(path, bytes);
}

test('압축하면 원본을 두고 ZIP을 만들며 되돌리면 휴지통으로 보낸다', async () => {
  const { input, output, bin, pipeline, log, trash } = setup('zip');
  const source = join(input, '보고서.txt');
  const past = new Date('2020-01-02T03:04:05Z');

  writeFileSync(source, 'content');
  utimesSync(source, past, past);
  writeFileSync(join(output, '보고서.zip'), 'taken');

  const result = await runPipeline(pipeline, source, [input, output], log);

  assert.equal(result.status, 'succeeded');
  assert.ok(existsSync(source));
  assert.deepEqual(readdirSync(output).sort(), ['보고서 (1).zip', '보고서.zip']);

  const archive = await openArchive(join(output, '보고서 (1).zip'));

  assert.deepEqual(
    archive.items.map((item) => item.path),
    ['보고서.txt'],
  );
  await archive.close();

  await undoRun(1, [input, output], log, trash);

  assert.deepEqual(readdirSync(bin), ['보고서 (1).zip']);
  log.close();
});

test('해제하면 새 폴더에 풀고 겹치는 이름에는 번호를 붙인다', async () => {
  const { input, output, bin, pipeline, log, trash } = setup('unzip');
  const source = join(input, '묶음.zip');

  await writeZip(source, { 'docs/a.txt': 'one', 'Docs/A.txt': 'two', 'docs/b?.txt': 'three' });
  mkdirSync(join(output, '묶음'));

  const result = await runPipeline(pipeline, source, [input, output], log);
  const folder = join(output, '묶음 (1)');

  assert.equal(result.status, 'succeeded');
  assert.equal(readFileSync(join(folder, 'docs', 'a.txt'), 'utf8'), 'one');
  assert.equal(readFileSync(join(folder, 'Docs (1)', 'A.txt'), 'utf8'), 'two');
  assert.equal(readFileSync(join(folder, 'docs', 'b_.txt'), 'utf8'), 'three');

  await undoRun(1, [input, output], log, trash);

  assert.deepEqual(readdirSync(bin), ['묶음 (1)']);
  log.close();
});

test('__MACOSX는 빼고, 항목이 너무 많으면 풀지 않는다', async () => {
  const { input } = setup('unzip');
  const mac = join(input, 'mac.zip');
  const many = join(input, 'many.zip');
  const names = Array.from({ length: 10_001 }, (_, index) => [`${index}`, '']);

  await writeZip(mac, { 'a.txt': 'one', '__MACOSX/._a.txt': 'junk' });
  await writeZip(many, Object.fromEntries(names));

  const archive = await openArchive(mac);

  assert.deepEqual(
    archive.items.map((item) => item.path),
    ['a.txt'],
  );
  await archive.close();
  await assert.rejects(openArchive(many), /10000개를 넘습니다/);
});

test('해제한 폴더의 내용이 바뀌면 되돌리지 않는다', async () => {
  const { input, output, pipeline, log, trash } = setup('unzip');
  const source = join(input, 'a.zip');

  await writeZip(source, { 'a.txt': 'one' });
  await runPipeline(pipeline, source, [input, output], log);
  writeFileSync(join(output, 'a', 'new.txt'), 'mine');

  const undone = await undoRun(1, [input, output], log, trash).catch((error: Error) => error);

  assert.match(JSON.stringify(undone, Object.getOwnPropertyNames(undone)), /바뀌었습니다/);
  assert.ok(existsSync(join(output, 'a', 'new.txt')));
  log.close();
});

test('UTF-8 표시가 없는 CP949 이름을 복원한다', async () => {
  const { input, output, pipeline, log } = setup('unzip');
  const source = join(input, 'a.zip');
  const korean = Buffer.from([0xc7, 0xd1, 0xb1, 0xdb]);

  await writeZip(source, { 'abcd.txt': 'one' });
  rewriteName(source, Buffer.from('abcd'), korean);

  const bytes = readFileSync(source);

  for (let index = 0; index < bytes.length - 10; index++) {
    const signature = bytes.readUInt32LE(index);
    const flagOffset = FLAG_OFFSETS.get(signature);

    if (flagOffset !== undefined) {
      bytes.writeUInt16LE(bytes.readUInt16LE(index + flagOffset) & ~0x800, index + flagOffset);
    }
  }

  writeFileSync(source, bytes);

  const result = await runPipeline(pipeline, source, [input, output], log);

  assert.equal(result.status, 'succeeded');
  assert.equal(readFileSync(join(output, 'a', '한글.txt'), 'utf8'), 'one');
  log.close();
});

const unsafeNames = ['../x.txt', '..\\x.txt', '/x/y.txt', 'C:/x.txt', 'a/../../x'];

for (const name of unsafeNames) {
  test(`허용하지 않는 항목 경로를 막는다: ${name}`, async () => {
    const { input, output, pipeline, log } = setup('unzip');
    const source = join(input, 'a.zip');
    const placeholder = 'q'.repeat(name.length);

    await writeZip(source, { 'ok.txt': 'fine', [placeholder]: 'bad' });
    rewriteName(source, Buffer.from(placeholder), Buffer.from(name));

    const result = await runPipeline(pipeline, source, [input, output], log);
    const [preview] = await previewPipeline(pipeline, [source], [input, output]);

    assert.equal(result.status, 'failed');
    assert.match(preview.error ?? '', /허용하지 않는 경로/);
    assert.deepEqual(readdirSync(output), []);
    log.close();
  });
}

test('링크 항목이 있으면 풀지 않는다', async () => {
  const { input, output, pipeline, log } = setup('unzip');
  const source = join(input, 'a.zip');
  const archive = new ZipFile();
  const target = createWriteStream(source);

  archive.outputStream.pipe(target);
  archive.addBuffer(Buffer.from('/etc/hosts'), 'link', { mode: 0o120777 });
  archive.end();
  await once(target, 'close');

  const result = await runPipeline(pipeline, source, [input, output], log);

  assert.equal(result.status, 'failed');
  assert.match(result.error ?? '', /링크/);
  assert.deepEqual(readdirSync(output), []);
  log.close();
});

test('푸는 도중 실패하면 만든 것을 정리한다', async () => {
  const { input, output, pipeline, log } = setup('unzip');
  const source = join(input, 'a.zip');

  await writeZip(source, { 'one.txt': 'one', 'two.txt': 'two'.repeat(100) });

  const bytes = readFileSync(source);
  const second = bytes.lastIndexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));

  bytes.writeUInt32LE(1, second + 24);
  writeFileSync(source, bytes);

  const result = await runPipeline(pipeline, source, [input, output], log);

  assert.equal(result.status, 'failed');
  assert.deepEqual(readdirSync(output), []);
  log.close();
});

test('ZIP 비밀번호는 내보내지 않고 잘못된 암호로 해제하면 결과를 남기지 않는다', async () => {
  const { input, output, pipeline, log } = setup('zip');
  const source = join(input, '한글.txt');
  const archive = join(output, '한글.zip');
  const options = pipeline.nodes[1].options;

  registerZipPasswords(async (token) => token.toString('hex'));
  options.password = 'os:YWJj';
  options.level = 'maximum';
  writeFileSync(source, '내용'.repeat(100));

  const exported = exportPipeline(pipeline);

  assert.equal(exported.nodes[1].options.password, 'unset');

  const zipped = await runPipeline(parsePipeline(pipeline), source, [input, output], log);

  assert.equal(zipped.status, 'succeeded', zipped.error);
  await assert.rejects(openArchive(archive), /비밀번호/);

  pipeline.nodes[1].type = 'unzip';
  options.password = 'os:ZGVm';

  const failed = await runPipeline(pipeline, archive, [input, output], log);

  assert.equal(failed.status, 'failed');
  assert.deepEqual(readdirSync(output), ['한글.zip']);

  options.password = 'os:YWJj';

  const extracted = await runPipeline(pipeline, archive, [input, output], log);

  assert.equal(extracted.status, 'succeeded', extracted.error);
  assert.equal(readFileSync(join(output, '한글', '한글.txt'), 'utf8'), '내용'.repeat(100));
  log.close();
});

test('해제한 파일마다 복사하고 역순으로 되돌린다', async () => {
  const { input, output, pipeline, log, trash, bin } = setup('unzip');
  const source = join(input, 'files.zip');

  await writeZip(source, { 'one.txt': 'one', 'sub/two.txt': 'two' });
  pipeline.nodes.push({ id: 'copy', type: 'copy', options: { folder: input }, position });
  pipeline.edges.push({ from: 'act', fromPort: 'out', to: 'copy' });

  const result = await runPipeline(parsePipeline(pipeline), source, [input, output], log, trash);

  assert.equal(result.status, 'succeeded', result.error);
  assert.equal(readFileSync(join(input, 'one.txt'), 'utf8'), 'one');
  assert.equal(readFileSync(join(input, 'two.txt'), 'utf8'), 'two');

  await undoRun(1, [input, output], log, trash);

  assert.deepEqual(readdirSync(bin).sort(), ['files', 'one.txt', 'two.txt']);
  assert.deepEqual(readdirSync(input), ['files.zip']);
  log.close();
});

test('압축 수준에 따라 저장 또는 Deflate를 사용하고 평문 비밀번호를 거부한다', async () => {
  const { input, output, pipeline, log } = setup('zip');
  const options = pipeline.nodes[1].options;

  options.password = 'plain-text';
  assert.throws(() => parsePipeline(pipeline), /password/);
  delete options.password;

  for (const level of ['store', 'fast', 'normal', 'maximum']) {
    const source = join(input, level + '.txt');

    options.level = level;
    writeFileSync(source, 'test'.repeat(500));

    const result = await runPipeline(parsePipeline(pipeline), source, [input, output], log);
    const bytes = readFileSync(join(output, level + '.zip'));

    assert.equal(result.status, 'succeeded');
    assert.equal(bytes.readUInt16LE(8), level === 'store' ? 0 : 8);
  }

  log.close();
});

test('해제 후 실패하면 폴더를 파일로 간주해 재시도하지 않는다', async () => {
  const { input, output, pipeline, log } = setup('unzip');
  const source = join(input, 'files.zip');
  const options = { status: 'failure', message: '중단' };

  await writeZip(source, { 'one.txt': 'one', 'two.txt': 'two' });
  pipeline.nodes.push({ id: 'stop', type: 'stop', options, position });
  pipeline.edges.push({ from: 'act', fromPort: 'out', to: 'stop' });

  const result = await runPipeline(pipeline, source, [input, output], log);

  assert.equal(result.status, 'failed');
  await assert.rejects(retryRun(1, pipeline, [input, output], log), /해제 후/);
  log.close();
});
