import assert from 'node:assert/strict';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import exifr from 'exifr';
import sharp from 'sharp';
import { nameRulesProblem, watchScope, type PipelineNode } from '../src/shared/pipeline/index.ts';
import {
  createBatcher,
  createNotificationHealth,
  summarizeNotices,
} from '../src/main/engine/notification/index.ts';
import { createMonitor } from '../src/main/engine/monitor/index.ts';
import { parsePipeline } from '../src/main/engine/pipeline/index.ts';
import { chooseDuplicateBranch, chooseExtractBranch } from '../src/main/engine/condition/index.ts';
import { listSources } from '../src/main/engine/preview/index.ts';
import { previewPipeline } from '../src/main/engine/preview/index.ts';
import { undoRun } from '../src/main/engine/undo/index.ts';
import { openRunLog } from '../src/main/engine/run-log/index.ts';
import { retryRun, runPipeline } from '../src/main/engine/runner/index.ts';

const base = mkdtempSync(join(tmpdir(), 'tag-in-nodes-'));

after(() => {
  sharp.cache(false);

  rmSync(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

function node(id: string, type: string, options: object = {}) {
  return { id, type, options, position: { x: 0, y: 0 } };
}

function setup() {
  const root = mkdtempSync(join(base, 'case-'));
  const input = join(root, 'in');
  const output = join(root, 'out');
  const data = join(root, 'data');

  for (const folder of [input, output, data]) {
    mkdirSync(folder);
  }

  return { root, input, output, log: openRunLog(join(data, 'logs.db')), data };
}

function pipelineOf(trigger: ReturnType<typeof node>, ...actions: ReturnType<typeof node>[]) {
  const nodes = [trigger, ...actions];
  const edges = actions.map((action, index) => {
    return { from: nodes[index].id, fromPort: 'out', to: action.id };
  });

  return parsePipeline({ schemaVersion: 1, id: 'p', name: 'test', nodes, edges });
}

test('직접 실행 파이프라인은 감시하지 않지만 고른 파일은 처리한다', async () => {
  const { root, input, output, log, data } = setup();
  const pipeline = pipelineOf(node('start', 'manual'), node('c', 'copy', { folder: output }));
  const source = join(input, 'a.txt');
  const monitor = createMonitor({ log, dataDir: data, trash: async () => {} });

  writeFileSync(source, 'a');

  assert.equal(watchScope(pipeline).folder, '');
  assert.deepEqual(await listSources(pipeline, [root]), []);

  await monitor.sync([pipeline], [root]);
  assert.equal(monitor.activity('p').problem, undefined);

  await monitor.run(pipeline, [source]);

  while (monitor.queued().length > 0) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }

  await monitor.stop();
  log.close();

  assert.ok(existsSync(join(output, 'a.txt')));
});

test('원본을 넘기는 복사는 뒤 단계가 원본을 처리하고, 실패하면 원본에서 다시 시작한다', async () => {
  const { root, input, output, log } = setup();
  const done = join(root, 'done');
  const pipeline = pipelineOf(
    node('watch', 'watch', { folder: input }),
    node('c', 'copy', { folder: output, keepSource: true }),
    node('m', 'move', { folder: done }),
  );
  const source = join(input, 'a.txt');

  writeFileSync(source, 'a');

  const failed = await runPipeline(pipeline, source, [root], log);

  assert.equal(failed.status, 'failed');
  mkdirSync(done);

  const [{ id }] = log.listRuns(1);
  const retried = await retryRun(id, pipeline, [root], log);

  log.close();

  assert.equal(retried.status, 'succeeded');
  assert.ok(existsSync(join(output, 'a.txt')));
  assert.ok(existsSync(join(done, 'a.txt')));
  assert.equal(existsSync(source), false);
});

test('여러 갈래는 처음 맞는 갈래로 보내고, 없는 갈래로는 연결할 수 없다', async () => {
  const { root, input, output, log } = setup();
  const images = join(root, 'images');
  const rest = join(root, 'rest');
  const ruleFor = (value: string) => ({ op: 'match', field: 'extension', cmp: 'is', value });
  const cases = [
    { id: 'case-1', name: '사진', rule: ruleFor('jpg') },
    { id: 'case-2', name: '글', rule: ruleFor('txt') },
  ];
  const nodes = [
    node('watch', 'watch', { folder: input }),
    node('s', 'switch', { cases }),
    node('i', 'move', { folder: images }),
    node('t', 'move', { folder: output }),
    node('e', 'move', { folder: rest }),
  ];
  const edges = [
    { from: 'watch', fromPort: 'out', to: 's' },
    { from: 's', fromPort: 'case-1', to: 'i' },
    { from: 's', fromPort: 'case-2', to: 't' },
    { from: 's', fromPort: 'else', to: 'e' },
  ];
  const definition = { schemaVersion: 1, id: 'p', name: 'test', nodes, edges };
  const pipeline = parsePipeline(definition);
  const missing = [...edges.slice(0, 3), { from: 's', fromPort: 'case-9', to: 'e' }];

  assert.throws(() => parsePipeline({ ...definition, edges: missing }), /없는 출력/);

  for (const folder of [images, rest]) {
    mkdirSync(folder);
  }

  for (const name of ['a.jpg', 'b.txt', 'c.bin']) {
    writeFileSync(join(input, name), name);
    await runPipeline(pipeline, join(input, name), [root], log);
  }

  const operations = log.listRuns(3).map((run) => log.stepsOf(run.id)[0].operation);

  log.close();

  assert.ok(existsSync(join(images, 'a.jpg')));
  assert.ok(existsSync(join(output, 'b.txt')));
  assert.ok(existsSync(join(rest, 'c.bin')));
  assert.deepEqual(operations, ['condition-else', 'condition-case-2:글', 'condition-case-1:사진']);
});

async function runOne(actions: ReturnType<typeof node>[], name: string, content: string | Buffer) {
  const folders = setup();
  const { root, input, log } = folders;
  const pipeline = pipelineOf(node('watch', 'watch', { folder: input }), ...actions);
  const source = join(input, name);

  writeFileSync(source, content);

  const [preview] = await previewPipeline(pipeline, [source], [root]);
  const result = await runPipeline(pipeline, source, [root], log);
  const [{ id }] = log.listRuns(1);

  async function undo() {
    const undone = await undoRun(id, [root], log, async (path) => rmSync(path));

    log.close();

    return undone;
  }

  return { ...folders, source, preview, result, id, undo };
}

test('이름 바꾸기는 확장자를 두고 찾아 바꾸기, 공백, 대소문자를 적용하고 되돌린다', async () => {
  const action = node('r', 'replaceName', {
    find: '(사본)',
    replace: '$1',
    spaces: 'underscore',
    letterCase: 'lower',
  });
  const run = await runOne([action], 'My  File (사본).TXT', 'x');
  const target = join(run.input, 'my_file_$1.TXT');

  assert.equal(run.result.status, 'succeeded');
  assert.equal(run.preview.steps[0].to, target);
  assert.ok(existsSync(target));

  await run.undo();

  assert.ok(existsSync(run.source));
});

test('이름 바꾸기 규칙은 기존 옵션 뒤에 위에서 아래로 차례로 적용된다', async () => {
  const action = node('r', 'replaceName', {
    spaces: 'underscore',
    rules: [
      { kind: 'cutStart', count: 3 },
      { kind: 'replace', find: '(\\d+)', replace: '[$1]', regex: true },
      { kind: 'prefix', text: '2026-' },
      { kind: 'suffix', text: '_끝' },
      { kind: 'letterCase', mode: 'upper' },
    ],
  });
  const run = await runOne([action], 'IMG 영수증 123.jpg', 'x');
  const target = join(run.input, '2026-_영수증_[123]_끝.jpg');

  assert.equal(run.result.status, 'succeeded');
  assert.equal(run.preview.steps[0].to, target);
  assert.ok(existsSync(target));

  await run.undo();

  assert.ok(existsSync(run.source));
});

test('이름 바꾸기 규칙으로 이름이 모두 잘려 나가면 그 파일만 실패하고 원본을 둔다', async () => {
  const action = node('r', 'replaceName', { rules: [{ kind: 'cutEnd', count: 50 }] });
  const run = await runOne([action], 'short.txt', 'x');

  run.log.close();

  assert.equal(run.result.status, 'failed');
  assert.ok(existsSync(run.source));
});

test('이름 바꾸기 규칙은 잘못된 규칙과 너무 많은 규칙을 저장 전에 거부한다', () => {
  const tooMany = Array.from({ length: 11 }, () => ({ kind: 'prefix', text: 'a' }));
  const badRegex = [{ kind: 'replace', find: '(', regex: true }];
  const badCount = [{ kind: 'cutStart', count: 0 }];

  for (const rules of [[], tooMany, badRegex, badCount, [{ kind: 'unknown' }]]) {
    assert.notEqual(nameRulesProblem(rules), undefined);
  }

  assert.equal(nameRulesProblem([{ kind: 'spaces', mode: 'hyphen' }]), undefined);
});

test('확장자 바로잡기는 내용과 다른 확장자만 고치고 모르는 형식은 둔다', async () => {
  const png = Buffer.from('\x89PNG\r\n\x1a\n0000', 'latin1');
  const zip = Buffer.from('PK\x03\x040000', 'latin1');
  const cases = [
    ['a.jpg', png, 'a.png'],
    ['b', png, 'b.png'],
    ['c.docx', zip, 'c.docx'],
    ['d.sketch', zip, 'd.sketch'],
    ['e.jpg', zip, 'e.zip'],
    ['f.jpg', Buffer.from('plain'), 'f.jpg'],
  ] as const;

  for (const [name, content, expected] of cases) {
    const run = await runOne([node('x', 'fixExtension')], name, content);
    const target = join(run.input, expected);

    assert.equal(run.result.status, 'succeeded', name);
    assert.equal(run.preview.steps[0].to, target, name);
    assert.ok(existsSync(target), name);

    await run.undo();

    assert.ok(existsSync(run.source), name);
  }
});

test('수정일 바꾸기는 이름 속 날짜를 쓰고, 되돌리면 이전 수정일로 돌아간다', async () => {
  const action = node('d', 'setDate', { basis: 'name' });
  const run = await runOne([action], '영수증 2025-03-07.txt', 'x');
  const changed = statSync(run.source).mtime;

  assert.equal(run.result.status, 'succeeded');
  assert.deepEqual(
    [changed.getFullYear(), changed.getMonth() + 1, changed.getDate()],
    [2025, 3, 7],
  );

  const undone = await run.undo();

  assert.equal(undone.error, undefined);
  assert.ok(Math.abs(statSync(run.source).mtimeMs - Date.now()) < 60_000);
});

test('수정일 바꾸기는 이름에 날짜가 없으면 실패한다', async () => {
  const run = await runOne([node('d', 'setDate', { basis: 'name' })], 'a-20251399.txt', 'x');

  run.log.close();

  assert.equal(run.result.status, 'failed');
});

test('인코딩 변환은 CP949를 UTF-8 새 파일로 만들고 원본을 둔다', async () => {
  const folders = setup();
  const { root, input, output, log } = folders;
  const action = node('c', 'convertEncoding', { folder: output, encoding: 'auto', newline: 'lf' });
  const pipeline = pipelineOf(node('watch', 'watch', { folder: input }), action);
  const source = join(input, 'a.txt');
  const bytes = Buffer.from([0xc7, 0xd1, 0xb1, 0xdb, 0x0d, 0x0a]);

  writeFileSync(source, bytes);

  const result = await runPipeline(pipeline, source, [root], log);
  const [{ id }] = log.listRuns(1);

  assert.equal(result.status, 'succeeded');
  assert.equal(readFileSync(join(output, 'a.txt'), 'utf8'), '한글\n');
  assert.deepEqual(readFileSync(source), bytes);

  await undoRun(id, [root], log, async (path) => rmSync(path));
  log.close();

  assert.equal(existsSync(join(output, 'a.txt')), false);
});

test('인코딩 변환은 텍스트가 아닌 파일을 거절한다', async () => {
  const { root, input, output, log } = setup();
  const action = node('c', 'convertEncoding', { folder: output, encoding: 'auto' });
  const pipeline = pipelineOf(node('watch', 'watch', { folder: input }), action);
  const source = join(input, 'a.bin');

  writeFileSync(source, Buffer.from([0, 1, 2]));

  const result = await runPipeline(pipeline, source, [root], log);

  log.close();

  assert.equal(result.status, 'failed');
});

test('이미지 변환은 새 형식의 파일을 만들고 원본을 둔다', async () => {
  const { root, input, output, log } = setup();
  const action = node('i', 'imageConvert', { folder: output, format: 'webp', quality: 'low' });
  const pipeline = pipelineOf(node('watch', 'watch', { folder: input }), action);
  const source = join(input, 'a.png');
  const background = { r: 255, g: 0, b: 0 };

  await sharp({ create: { width: 40, height: 20, channels: 3, background } })
    .png()
    .toFile(source);

  const result = await runPipeline(pipeline, source, [root], log);
  const [{ id }] = log.listRuns(1);
  const convertedPath = join(output, 'a.webp');
  const convertedBytes = readFileSync(convertedPath);
  const converted = await sharp(convertedBytes).metadata();

  assert.equal(result.status, 'succeeded');
  assert.equal(converted.format, 'webp');
  assert.equal(converted.width, 40);
  assert.equal(existsSync(source), true);

  const undo = await undoRun(id, [root], log, async (path) => rmSync(path));

  log.close();

  assert.equal(undo.error, undefined);
  assert.equal(existsSync(convertedPath), false);
});

test('이미지 크기는 긴 변을 줄이고 돌려서 새 파일로 저장한다', async () => {
  const { root, input, output, log } = setup();
  const options = { folder: output, longSide: '1280', rotate: '90' };
  const pipeline = pipelineOf(
    node('watch', 'watch', { folder: input }),
    node('r', 'imageResize', options),
  );
  const source = join(input, 'a.png');
  const background = { r: 0, g: 0, b: 255 };

  await sharp({ create: { width: 2560, height: 1280, channels: 3, background } })
    .png()
    .toFile(source);

  const result = await runPipeline(pipeline, source, [root], log);
  const [{ id }] = log.listRuns(1);
  const resized = await sharp(join(output, 'a.png')).metadata();

  assert.equal(result.status, 'succeeded');
  assert.equal(resized.width, 640);
  assert.equal(resized.height, 1280);
  assert.equal((await sharp(source).metadata()).width, 2560);

  await undoRun(id, [root], log, async (path) => rmSync(path));
  log.close();

  assert.equal(existsSync(join(output, 'a.png')), false);
});

test('이미지 크기는 퍼센트로 줄이고 정확한 크기로 자른다', async () => {
  const { root, input, output, log } = setup();
  const percentPipeline = pipelineOf(
    node('watch', 'watch', { folder: input }),
    node('r', 'imageResize', { folder: output, percent: 50 }),
  );
  const coverPipeline = pipelineOf(
    node('watch', 'watch', { folder: input }),
    node('r', 'imageResize', {
      folder: join(output, 'cover'),

      width: 100,
      height: 100,
      fit: 'cover',
    }),
  );
  const source = join(input, 'a.png');
  const background = { r: 0, g: 0, b: 255 };

  mkdirSync(join(output, 'cover'), { recursive: true });

  await sharp({ create: { width: 400, height: 200, channels: 3, background } })
    .png()
    .toFile(source);

  await runPipeline(percentPipeline, source, [root], log);
  await runPipeline(coverPipeline, source, [root], log);

  log.close();

  const halved = await sharp(join(output, 'a.png')).metadata();
  const covered = await sharp(join(output, 'cover', 'a.png')).metadata();

  assert.equal(halved.width, 200);
  assert.equal(halved.height, 100);
  assert.equal(covered.width, 100);
  assert.equal(covered.height, 100);
});

test('이미지 크기는 이미 작으면 건너뛰고 실행을 끝낸다', async () => {
  const { root, input, output, log } = setup();
  const pipeline = pipelineOf(
    node('watch', 'watch', { folder: input }),
    node('r', 'imageResize', { folder: output, width: 500, skipIfSmaller: true }),
  );
  const source = join(input, 'a.png');
  const background = { r: 0, g: 0, b: 255 };

  await sharp({ create: { width: 400, height: 200, channels: 3, background } })
    .png()
    .toFile(source);

  const result = await runPipeline(pipeline, source, [root], log);

  log.close();

  assert.equal(result.status, 'succeeded');
  assert.equal(existsSync(join(output, 'a.png')), false);
});

test('이미지 크기는 크기 지정 방식을 둘 이상 받지 않는다', () => {
  assert.throws(() => {
    pipelineOf(
      node('watch', 'watch', { folder: '/in' }),
      node('r', 'imageResize', { folder: '/out', percent: 50, width: 100 }),
    );
  }, /한 가지 방식/);
});

test('이미지 크기는 줄일 크기와 회전이 모두 없으면 저장하지 않는다', () => {
  assert.throws(() => {
    pipelineOf(
      node('watch', 'watch', { folder: '/in' }),
      node('r', 'imageResize', { folder: '/out' }),
    );
  }, /중 하나는 정해/);
});

test('사진 정보 지우기는 EXIF를 지운 새 파일을 만들고 원본은 둔다', async () => {
  const { root, input, output, log } = setup();
  const pipeline = pipelineOf(
    node('watch', 'watch', { folder: input }),
    node('s', 'stripMetadata', { folder: output }),
  );
  const source = join(input, 'a.jpg');
  const background = { r: 0, g: 128, b: 0 };

  await sharp({ create: { width: 30, height: 20, channels: 3, background } })
    .withExif({ IFD0: { Copyright: 'secret' } })
    .jpeg()
    .toFile(source);

  const result = await runPipeline(pipeline, source, [root], log);

  log.close();

  const original = await sharp(source).metadata();
  const stripped = await sharp(join(output, 'a.jpg')).metadata();

  assert.equal(result.status, 'succeeded');
  assert.notEqual(original.exif, undefined);
  assert.equal(stripped.exif, undefined);
  assert.equal(stripped.width, 30);
});

async function readExif(path: string) {
  const { exif } = await sharp(path).metadata();

  assert.notEqual(exif, undefined);

  const tiff = exif?.subarray(0, 4).toString('latin1') === 'Exif' ? exif.subarray(6) : exif;

  return exifr.parse(tiff as Buffer, { gps: true });
}

for (const extension of ['jpg', 'png', 'webp']) {
  test(`사진 정보 지우기는 위치만 지우기를 고르면 ${extension}의 나머지 정보를 남긴다`, async () => {
    const { root, input, output, log } = setup();
    const pipeline = pipelineOf(
      node('watch', 'watch', { folder: input }),
      node('s', 'stripMetadata', { folder: output, erase: 'location' }),
    );
    const source = join(input, `a.${extension}`);
    const background = { r: 0, g: 128, b: 0 };
    const exif = {
      IFD0: { Copyright: 'keep-me' },
      IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '37/1 30/1 15/1' },
    };
    const image = sharp({ create: { width: 30, height: 20, channels: 3, background } }).withExif(
      exif,
    );

    if (extension === 'jpg') {
      await image.jpeg().toFile(source);
    } else if (extension === 'png') {
      await image.png().toFile(source);
    } else {
      await image.webp().toFile(source);
    }

    const result = await runPipeline(pipeline, source, [root], log);

    log.close();

    const placed = join(output, `a.${extension}`);
    const before = await readExif(source);
    const after = await readExif(placed);

    assert.equal(result.status, 'succeeded');
    assert.notEqual(before.GPSLatitude, undefined);
    assert.equal(after.GPSLatitude, undefined);
    assert.equal(after.GPSLatitudeRef, undefined);
    assert.equal(after.Copyright, 'keep-me');
    assert.equal((await sharp(placed).metadata()).width, 30);
  });
}

test('이미지 변환은 이미지가 아닌 파일을 거절한다', async () => {
  const { root, input, output, log } = setup();
  const action = node('i', 'imageConvert', { folder: output, format: 'jpeg' });
  const pipeline = pipelineOf(node('watch', 'watch', { folder: input }), action);
  const source = join(input, 'a.png');

  writeFileSync(source, 'not an image');

  const result = await runPipeline(pipeline, source, [root], log);

  log.close();

  assert.equal(result.status, 'failed');
  assert.equal(existsSync(join(output, 'a.jpg')), false);
});

test('알림 노드는 문구를 만들어 넘기고 파일은 바꾸지 않는다', async () => {
  const { root, input, log } = setup();
  const action = node('n', 'notify', { message: '${name} 완료' });
  const pipeline = pipelineOf(node('watch', 'watch', { folder: input }), action);
  const source = join(input, 'a.txt');
  const sent: string[] = [];

  writeFileSync(source, 'a');

  const result = await runPipeline(pipeline, source, [root], log, undefined, undefined, {
    notify: (title, message) => sent.push(`${title}: ${message}`),
  });
  const [run] = log.listRuns(1);

  log.close();

  assert.equal(result.status, 'succeeded');
  assert.deepEqual(sent, ['test: a 완료']);
  assert.equal(run.isUnchanged, true);
});

test('짧은 시간의 알림은 하나로 묶는다', async () => {
  const shown: string[] = [];
  const notify = createBatcher<string>((items) => shown.push(items.join()), 10);
  const notices = [1, 2, 3, 4, 5].map((number) => ({ title: 't', message: `m${number}` }));

  notify('a');
  notify('b');
  await new Promise((resolve) => setTimeout(resolve, 40));

  assert.deepEqual(shown, ['a,b']);
  assert.deepEqual(summarizeNotices(notices), { title: 't', message: 'm1\nm2\nm3\n외 2개' });
});

test('알림 실패는 바뀔 때만 한 번 알리고 표시되면 지운다', () => {
  const changes: (string | undefined)[] = [];
  const health = createNotificationHealth((problem) => changes.push(problem));

  health.shown();
  health.failed('거부됨');
  health.failed('거부됨');
  health.shown();
  health.shown();

  assert.deepEqual(changes, ['거부됨', undefined]);
});

test('열기 노드는 지금 파일 경로를 넘긴다', async () => {
  const { root, input, log } = setup();
  const pipeline = pipelineOf(node('watch', 'watch', { folder: input }), node('o', 'open'));
  const source = join(input, 'a.txt');
  const shown: string[] = [];

  writeFileSync(source, 'a');

  await runPipeline(pipeline, source, [root], log, undefined, undefined, {
    reveal: (path) => shown.push(path),
  });
  log.close();

  assert.deepEqual(shown, [source]);
});

test('목록에 기록은 CSV에 한 줄씩 덧붙이고, 수식처럼 보이는 값을 막고, 열이 다르면 쓰지 않는다', async () => {
  const { root, input, output, log } = setup();
  const recordOf = (columns: string[]) => {
    const action = node('a', 'appendRecord', { folder: output, name: '목록', columns });

    return pipelineOf(node('watch', 'watch', { folder: input }), action);
  };
  const pipeline = recordOf(['name', 'size']);

  for (const name of ['=1+1.txt', 'a,b.txt']) {
    writeFileSync(join(input, name), 'x');
    await runPipeline(pipeline, join(input, name), [root], log);
  }

  const changed = await runPipeline(recordOf(['name']), join(input, 'a,b.txt'), [root], log);
  const target = join(output, '목록.csv');

  assert.equal(changed.status, 'failed');
  assert.equal(
    readFileSync(target, 'utf8'),
    '\ufeff이름,크기(바이트)\r\n\'=1+1.txt,1\r\n"a,b.txt",1\r\n',
  );

  log.close();
});

test('중복 확인은 같은 내용의 파일이 있으면 중복으로, 아니면 새 파일로 보낸다', async () => {
  const { root, input, output, log } = setup();
  const library = join(root, 'library');
  const nested = join(library, 'nested');
  const duplicates = join(root, 'duplicates');
  const nodes = [
    node('watch', 'watch', { folder: input }),
    node('d', 'duplicate', { folder: library, subfolders: true }),
    node('x', 'move', { folder: duplicates }),
    node('n', 'move', { folder: output }),
  ];
  const edges = [
    { from: 'watch', fromPort: 'out', to: 'd' },
    { from: 'd', fromPort: 'duplicate', to: 'x' },
    { from: 'd', fromPort: 'new', to: 'n' },
  ];
  const pipeline = parsePipeline({ schemaVersion: 1, id: 'p', name: 'test', nodes, edges });

  for (const folder of [library, nested, duplicates]) {
    mkdirSync(folder);
  }

  writeFileSync(join(nested, 'old.txt'), 'same');
  writeFileSync(join(input, 'copy.txt'), 'same');
  writeFileSync(join(input, 'other.txt'), 'diff');

  const [preview] = await previewPipeline(pipeline, [join(input, 'copy.txt')], [root]);

  assert.equal(preview.steps[0].operation, 'condition-duplicate');

  for (const name of ['copy.txt', 'other.txt']) {
    await runPipeline(pipeline, join(input, name), [root], log);
  }

  log.close();

  assert.ok(existsSync(join(duplicates, 'copy.txt')));
  assert.ok(existsSync(join(output, 'other.txt')));
  assert.throws(() => {
    return parsePipeline({
      schemaVersion: 1,
      id: 'p',
      name: 'test',
      nodes,
      edges: [{ from: 'd', fromPort: 'true', to: 'x' }],
    });
  }, /없는 출력/);
});

test('중복 확인은 폴더를 여러 개 보고, 이름과 크기 기준도 고를 수 있다', async () => {
  const root = mkdtempSync(join(base, 'case-'));
  const first = join(root, 'first');
  const second = join(root, 'second');
  const outside = join(tmpdir(), 'outside-folder');

  mkdirSync(first);
  mkdirSync(second);
  writeFileSync(join(second, 'a.txt'), 'same');
  writeFileSync(join(second, 'renamed.txt'), 'same');
  writeFileSync(join(root, 'a.txt'), 'diff!');
  writeFileSync(join(root, 'target.txt'), 'same');
  writeFileSync(join(second, 'b.txt'), 'diff');

  function duplicateNode(options: Record<string, unknown>): PipelineNode {
    return { id: 'd', type: 'duplicate', options, position: { x: 0, y: 0 } };
  }

  const target = join(root, 'target.txt');
  const onlyFirst = duplicateNode({ folder: first });
  const both = duplicateNode({ folder: first, moreFolders: [second] });
  const byName = duplicateNode({ folder: first, moreFolders: [second], criterion: 'nameSize' });
  const sameName = join(root, 'a.txt');

  assert.equal((await chooseDuplicateBranch(onlyFirst, target, [root])).port, 'new');
  assert.equal((await chooseDuplicateBranch(both, target, [root])).port, 'duplicate');
  assert.equal((await chooseDuplicateBranch(byName, target, [root])).port, 'new');
  assert.equal((await chooseDuplicateBranch(byName, sameName, [root])).port, 'new');

  writeFileSync(join(root, 'b.txt'), 'diff');

  assert.equal(
    (await chooseDuplicateBranch(byName, join(root, 'b.txt'), [root])).port,
    'duplicate',
  );

  await assert.rejects(
    chooseDuplicateBranch(duplicateNode({ folder: first, moreFolders: [outside] }), target, [root]),
  );

  const parsed = (moreFolders: unknown) => {
    const nodes = [
      node('watch', 'watch', { folder: root }),
      duplicateNode({ folder: first, moreFolders }),
    ];
    const edges = [{ from: 'watch', fromPort: 'out', to: 'd' }];

    return parsePipeline({ schemaVersion: 1, id: 'p', name: 'test', nodes, edges });
  };

  assert.doesNotThrow(() => parsed([second]));
  assert.throws(() => parsed([]));
  assert.throws(() => parsed(['relative/path']));
  assert.throws(() => parsed(Array.from({ length: 11 }, (_, index) => join(root, `f${index}`))));
});

function pdfWith(text: string): Buffer {
  const stream = `BT /F1 12 Tf 20 100 Td (${text}) Tj ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  const body = objects.map((object, index) => `${index + 1} 0 obj\n${object}\nendobj\n`).join('');

  return Buffer.from(`%PDF-1.4\n${body}trailer\n<< /Root 1 0 R /Size 6 >>\n%%EOF\n`, 'latin1');
}

test('내용 검색은 텍스트와 PDF 안의 글을 읽고, 읽지 못하는 파일은 맞지 않는 것으로 본다', async () => {
  const { root, input, output, log } = setup();
  const found = join(root, 'found');
  const expression = { op: 'expression', source: 'content contains "합계"' };
  const pdfExpression = { op: 'expression', source: 'content contains "invoice total"' };
  const either = { op: 'or', rules: [expression, pdfExpression] };
  const nodes = [
    node('watch', 'watch', { folder: input }),
    node('c', 'condition', { rule: either }),
    node('y', 'move', { folder: found }),
    node('n', 'move', { folder: output }),
  ];
  const edges = [
    { from: 'watch', fromPort: 'out', to: 'c' },
    { from: 'c', fromPort: 'true', to: 'y' },
    { from: 'c', fromPort: 'false', to: 'n' },
  ];
  const pipeline = parsePipeline({ schemaVersion: 1, id: 'p', name: 'test', nodes, edges });

  mkdirSync(found);

  const files: [string, string | Buffer][] = [
    ['utf8.txt', '월 합계: 1000'],
    ['korean.txt', Buffer.from([0xc7, 0xd5, 0xb0, 0xe8, 0x20, 0xc7, 0xd5, 0xb0, 0xe8])],
    ['bill.pdf', pdfWith('Invoice Total 30')],
    ['other.txt', '아무 말'],
    ['broken.pdf', 'not a pdf 합계'],
    ['binary.bin', Buffer.from([0, 1, 2, 0xed, 0x95, 0xa9])],
  ];

  for (const [name, content] of files) {
    writeFileSync(join(input, name), content);
    await runPipeline(pipeline, join(input, name), [root], log);
  }

  log.close();

  assert.deepEqual(readdirSync(found).sort(), ['bill.pdf', 'broken.pdf', 'korean.txt', 'utf8.txt']);
  assert.deepEqual(readdirSync(output).sort(), ['binary.bin', 'other.txt']);
});

function photoWith(taken: string, width: number, height: number): Buffer {
  const text = Buffer.from(`${taken}\0`, 'latin1');
  const header = Buffer.from('4d4d002a00000008', 'hex');
  const pointer = Buffer.alloc(2 + 12 + 4);

  pointer.writeUInt16BE(1, 0);
  pointer.writeUInt16BE(0x8769, 2);
  pointer.writeUInt16BE(4, 4);
  pointer.writeUInt32BE(1, 6);
  pointer.writeUInt32BE(8 + pointer.length, 10);

  const exif = Buffer.alloc(2 + 3 * 12 + 4);
  const textOffset = 8 + pointer.length + exif.length;

  exif.writeUInt16BE(3, 0);
  exif.writeUInt16BE(0x9003, 2);
  exif.writeUInt16BE(2, 4);
  exif.writeUInt32BE(text.length, 6);
  exif.writeUInt32BE(textOffset, 10);
  exif.writeUInt16BE(0xa002, 14);
  exif.writeUInt16BE(3, 16);
  exif.writeUInt32BE(1, 18);
  exif.writeUInt16BE(width, 22);
  exif.writeUInt16BE(0xa003, 26);
  exif.writeUInt16BE(3, 28);
  exif.writeUInt32BE(1, 30);
  exif.writeUInt16BE(height, 34);

  const tiff = Buffer.concat([header, pointer, exif, text]);
  const payload = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff]);
  const length = Buffer.alloc(2);

  length.writeUInt16BE(payload.length + 2);

  return Buffer.concat([
    Buffer.from('ffd8ffe1', 'hex'),
    length,
    payload,
    Buffer.from('ffd9', 'hex'),
  ]);
}

test('사진 정보는 조건식과 폴더 이름과 수정일 바꾸기에서 쓴다', async () => {
  const { root, input, output, log } = setup();
  const pipeline = parsePipeline({
    schemaVersion: 1,
    id: 'p',
    name: 'test',
    nodes: [
      node('watch', 'watch', { folder: input }),
      node('c', 'condition', {
        rule: {
          op: 'expression',
          source: 'taken < "2020-01-01" && width >= 4000 && height == 3000',
        },
      }),
      node('d', 'setDate', { basis: 'taken' }),
      node('m', 'move', { folder: output, subfolder: '${takenYear}-${takenMonth}' }),
    ],
    edges: [
      { from: 'watch', fromPort: 'out', to: 'c' },
      { from: 'c', fromPort: 'true', to: 'd' },
      { from: 'd', fromPort: 'out', to: 'm' },
    ],
  });
  const old = join(input, 'old.jpg');
  const recent = join(input, 'recent.jpg');
  const plain = join(input, 'plain.txt');

  writeFileSync(old, photoWith('2019:07:04 10:20:30', 4000, 3000));
  writeFileSync(recent, photoWith('2024:01:02 03:04:05', 4000, 3000));
  writeFileSync(plain, 'text');

  for (const path of [old, recent, plain]) {
    await runPipeline(pipeline, path, [root], log);
  }

  log.close();

  const moved = join(output, '2019-07', 'old.jpg');

  assert.ok(existsSync(moved));
  assert.equal(new Date(statSync(moved).mtimeMs).getFullYear(), 2019);
  assert.ok(existsSync(recent));
  assert.ok(existsSync(plain));
});

test('값 추출은 이름이나 내용에서 값을 뽑아 뒤 단계의 변수로 쓰고, 못 찾으면 다른 갈래로 보낸다', async () => {
  const { root, input, output, log } = setup();
  const pipeline = parsePipeline({
    schemaVersion: 1,
    id: 'p',
    name: 'test',
    nodes: [
      node('watch', 'watch', { folder: input }),
      node('e', 'extract', { source: 'name', pattern: '^(?<회사>[^_]+)_청구서_(?<금액>[0-9]+)$' }),
      node('m', 'move', { folder: output, subfolder: '${회사}/${금액}' }),
      node('r', 'rename', { template: '${회사}-${name}' }),
    ],
    edges: [
      { from: 'watch', fromPort: 'out', to: 'e' },
      { from: 'e', fromPort: 'found', to: 'r' },
      { from: 'r', fromPort: 'out', to: 'm' },
    ],
  });
  const matched = join(input, '삼성_청구서_5000.pdf');
  const other = join(input, '메모.txt');

  writeFileSync(matched, 'x');
  writeFileSync(other, 'y');

  const [preview] = await previewPipeline(pipeline, [matched], [root]);

  assert.equal(preview.error, undefined);
  assert.equal(preview.steps.at(-1)?.to, join(output, '삼성', '5000', '삼성-삼성_청구서_5000.pdf'));

  await runPipeline(pipeline, matched, [root], log);
  await runPipeline(pipeline, other, [root], log);

  assert.ok(existsSync(join(output, '삼성', '5000', '삼성-삼성_청구서_5000.pdf')));
  assert.ok(existsSync(other));

  const [failed] = log.listRuns(2);
  const values = log.extractedOf(failed.id);

  assert.deepEqual(values, {});

  log.close();
});

test('값 추출은 파일 내용에서도 뽑고, 경로 문자는 바꾸고, 정규식은 저장할 때 검사한다', async () => {
  const { root, input, output, log } = setup();
  const pipeline = parsePipeline({
    schemaVersion: 1,
    id: 'p',
    name: 'test',
    nodes: [
      node('watch', 'watch', { folder: input }),
      node('e', 'extract', { source: 'content', pattern: '거래처: (?<거래처>.+)' }),
      node('m', 'move', { folder: output, subfolder: '${거래처}' }),
    ],
    edges: [
      { from: 'watch', fromPort: 'out', to: 'e' },
      { from: 'e', fromPort: 'found', to: 'm' },
    ],
  });
  const source = join(input, 'a.txt');

  writeFileSync(source, '거래처: ../위험/이름\n끝');
  await runPipeline(pipeline, source, [root], log);

  assert.ok(existsSync(join(output, '.._위험_이름', 'a.txt')));

  log.close();

  const base = { schemaVersion: 1, id: 'p', name: 't', edges: [] };
  const extract = (pattern: string) => node('e', 'extract', { source: 'name', pattern });
  const parse = (pattern: string) => {
    return () => parsePipeline({ ...base, nodes: [node('w', 'manual'), extract(pattern)] });
  };

  assert.throws(parse('(?<a'), /정규식/);
  assert.throws(parse('abc'), /묶음/);
  assert.throws(parse('(?<name>a)'), /이미 쓰는/);
});

test('값 추출은 사진·PDF·파일 정보를 항목 이름으로 뽑고, 없으면 missing으로 보낸다', async () => {
  const { input, log } = setup();
  const photo = join(input, 'a.jpg');
  const pdf = join(input, 'a.pdf');
  const plain = join(input, 'a.txt');
  const background = { r: 0, g: 128, b: 0 };

  await sharp({ create: { width: 30, height: 20, channels: 3, background } })
    .withExif({ IFD0: { Make: 'Canon', Model: 'Canon EOS 5D' } })
    .jpeg()
    .toFile(photo);

  const pdfBytes = pdfWith('hello')
    .toString('latin1')
    .replace(
      '<< /Type /Catalog',
      '<< /Title (보고서) /CreationDate (D:20240102030405) /Type /Catalog',
    );

  writeFileSync(pdf, pdfBytes, 'latin1');
  writeFileSync(plain, 'abcde');

  const extract = (source: string, field: string): PipelineNode => {
    return { id: 'e', type: 'extract', options: { source, field }, position: { x: 0, y: 0 } };
  };
  const camera = await chooseExtractBranch(extract('photo', '카메라'), photo);
  const width = await chooseExtractBranch(extract('photo', '사진너비'), photo);
  const size = await chooseExtractBranch(extract('file', '파일크기'), plain);
  const pages = await chooseExtractBranch(extract('pdf', '쪽수'), pdf);
  const noDate = await chooseExtractBranch(extract('photo', '촬영일'), photo);
  const notPhoto = await chooseExtractBranch(extract('photo', '카메라'), plain);

  assert.deepEqual(camera.values, { 카메라: 'Canon EOS 5D' });
  assert.deepEqual(width.values, { 사진너비: '30' });
  assert.deepEqual(size.values, { 파일크기: '5' });
  assert.deepEqual(pages.values, { 쪽수: '1' });
  assert.equal(noDate.port, 'missing');
  assert.equal(notPhoto.port, 'missing');

  const parse = (options: object) => {
    return () => {
      return parsePipeline({
        schemaVersion: 1,
        id: 'p',
        name: 't',
        edges: [{ from: 'w', fromPort: 'out', to: 'e' }],
        nodes: [node('w', 'manual'), node('e', 'extract', options)],
      });
    };
  };

  assert.doesNotThrow(parse({ source: 'pdf', field: 'PDF제목' }));
  assert.throws(parse({ source: 'pdf', field: '카메라' }), /맞는 항목/);
  assert.throws(parse({ source: 'photo' }), /값이 없거나/);

  log.close();
});
