import assert from 'node:assert/strict';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, test } from 'node:test';
import { parsePipeline, type Pipeline } from '../src/main/engine/pipeline/index.ts';
import { listSources, previewPipeline } from '../src/main/engine/preview/index.ts';
import { openRunLog } from '../src/main/engine/run-log/index.ts';
import { runPipeline } from '../src/main/engine/runner/index.ts';

const base = mkdtempSync(join(tmpdir(), 'tag-in-preview-'));

after(() => rmSync(base, { recursive: true, force: true }));

function folders(...names: string[]) {
  const root = mkdtempSync(join(base, 'case-'));
  const input = join(root, 'in');
  const output = join(root, 'out');

  mkdirSync(input);
  mkdirSync(output);

  for (const name of names) {
    writeFileSync(join(input, name), name);
  }

  return { root, input, output, database: join(root, 'log.db') };
}

function pipelineOf(input: string, ...actions: [string, object][]): Pipeline {
  const position = { x: 0, y: 0 };
  const watch = { id: 'watch', type: 'watch', options: { folder: input }, position };
  const nodes = [watch];

  for (const [type, options] of actions) {
    nodes.push({
      id: `n${nodes.length}`,
      type,
      options: options as typeof watch.options,
      position,
    });
  }

  const edges = nodes.slice(1).map((node, index) => {
    return { from: nodes[index].id, fromPort: 'out', to: node.id };
  });

  return parsePipeline({ schemaVersion: 1, id: 'p', name: 'test', nodes, edges });
}

function tree(root: string): string[] {
  const entries = readdirSync(root, { recursive: true, encoding: 'utf8' }).sort();

  return entries.map((entry) => {
    const stats = lstatSync(join(root, entry));

    return `${entry}:${stats.size}:${stats.mtimeMs}`;
  });
}

async function runAll(
  pipeline: Pipeline,
  sources: string[],
  allowedDirs: string[],
  database: string,
): Promise<unknown[]> {
  const log = openRunLog(database);

  for (const source of sources) {
    await runPipeline(pipeline, source, allowedDirs, log);
  }

  log.close();

  const db = new DatabaseSync(database);
  const rows = db.prepare("SELECT to_path FROM steps WHERE status = 'succeeded' ORDER BY id").all();

  db.close();

  return rows.map((row) => row.to_path);
}

async function assertMatchesRun(
  pipeline: Pipeline,
  root: string,
  database: string,
): Promise<string[]> {
  const before = tree(root);
  const sources = await listSources(pipeline, [root]);
  const previews = await previewPipeline(pipeline, sources, [root]);

  assert.deepEqual(tree(root), before);

  const predicted = previews.flatMap((preview) => preview.steps.map((step) => step.to));
  const actual = await runAll(pipeline, sources, [root], database);

  assert.deepEqual(predicted, actual);

  return predicted;
}

test('이름이 겹치거나 앞 파일이 비운 이름이 있어도 실제 실행과 같다', async () => {
  const { root, input, output, database } = folders('a.txt', 'b.txt', 'c.txt');

  writeFileSync(join(output, 'same.txt'), 'existing');

  const pipeline = pipelineOf(
    input,
    ['rename', { template: 'same' }],
    ['move', { folder: output }],
  );

  const predicted = await assertMatchesRun(pipeline, root, database);

  assert.equal(predicted.at(-1), join(output, 'same (3).txt'));
});

test('복사와 이어지는 단계가 원본의 수정 시각을 쓴다', async () => {
  const { root, input, output, database } = folders('a.txt');
  const past = new Date(2001, 1, 3, 12);

  utimesSync(join(input, 'a.txt'), past, past);

  const pipeline = pipelineOf(
    input,
    ['copy', { folder: output }],
    ['rename', { template: '${date}_${name}' }],
    ['move', { folder: output, subfolder: '${year}/${kind}' }],
  );

  await assertMatchesRun(pipeline, root, database);
});

test('대소문자만 바꾸는 이름 변경은 번호를 붙이지 않는다', async () => {
  const { root, input, database } = folders('A.txt');
  const pipeline = pipelineOf(input, ['rename', { template: 'a' }]);

  const predicted = await assertMatchesRun(pipeline, root, database);

  assert.deepEqual(predicted, [join(input, 'a.txt')]);
});

test('대상 폴더가 없거나 허용 폴더 밖이면 이유를 알려 준다', async () => {
  const { root, input, output } = folders('a.txt', 'b.txt');
  const source = join(input, 'a.txt');
  const missing = pipelineOf(input, ['move', { folder: join(root, 'missing') }]);
  const outside = pipelineOf(input, ['move', { folder: output }]);

  const [first] = await previewPipeline(missing, [source], [root]);
  const [second] = await previewPipeline(outside, [source], [input]);
  const gone = await previewPipeline(outside, [join(input, 'none.txt'), source], [root]);

  assert.match(first.error!, /ENOENT/);
  assert.match(second.error!, /허용 폴더 밖/);
  assert.match(gone[0].error!, /ENOENT/);
  assert.equal(gone[1].error, undefined);
  assert.ok(existsSync(source));
});

test('하위 폴더 자리에 파일이 있으면 실패를 알려 준다', async () => {
  const { root, input, output } = folders('a.txt');

  writeFileSync(join(output, 'sub'), 'file');

  const pipeline = pipelineOf(input, ['move', { folder: output, subfolder: 'sub/deeper' }]);

  const [preview] = await previewPipeline(pipeline, [join(input, 'a.txt')], [root]);

  assert.notEqual(preview.error, undefined);
});

test('임시·시스템·빈 파일은 목록에서 뺀다', async () => {
  const { root, input } = folders('b.txt', 'a.txt', 'c.part', '.DS_Store');

  writeFileSync(join(input, 'empty.txt'), '');
  mkdirSync(join(input, 'folder'));

  const sources = await listSources(pipelineOf(input), [root]);

  assert.deepEqual(sources, [join(input, 'a.txt'), join(input, 'b.txt')]);
});

test('대상 자동 생성과 감시 폴더 기준 경로 보존은 미리보기와 실행이 일치한다', async () => {
  const { input, output, database } = folders();
  const nested = join(input, '2026', '12');
  const source = join(nested, 'a.txt');
  const folder = join(output, 'backup');
  const target = join(folder, 'files', '2026', '12', 'a.txt');
  const allowed = [input, output];

  mkdirSync(nested, { recursive: true });
  writeFileSync(source, 'original');

  const pipeline = pipelineOf(input, [
    'copy',
    { folder, createFolder: true, preservePath: true, subfolder: 'files' },
  ]);
  const [preview] = await previewPipeline(pipeline, [source], allowed);

  assert.equal(preview.steps[0].to, target);
  assert.equal(existsSync(folder), false);

  const [outside] = await previewPipeline(pipeline, [source], [input, folder]);

  assert.match(outside.error!, /허용 폴더 밖/);
  assert.deepEqual(await runAll(pipeline, [source], allowed, database), [target]);
  assert.ok(existsSync(target));
  assert.ok(existsSync(source));
});

test('이동 충돌을 건너뛰면 뒤의 이름 변경도 실행하지 않는다', async () => {
  const { input, output, root, database } = folders('a.txt');
  const source = join(input, 'a.txt');
  const target = join(output, 'a.txt');

  writeFileSync(target, 'existing');

  const pipeline = pipelineOf(
    input,
    ['move', { folder: output, collision: 'skip' }],
    ['rename', { template: 'changed' }],
  );
  const [preview] = await previewPipeline(pipeline, [source], [root]);

  assert.equal(preview.collided, true);
  assert.deepEqual(
    preview.steps.map((step) => step.operation),
    ['stop'],
  );

  const log = openRunLog(database);
  const result = await runPipeline(pipeline, source, [root], log);

  log.close();

  assert.equal(result.status, 'succeeded');
  assert.equal(readFileSync(target, 'utf8'), 'existing');
  assert.ok(existsSync(source));
  assert.deepEqual(readdirSync(output), ['a.txt']);
});

test('복사 충돌을 오류로 처리하면 번호가 붙은 복사본을 만들지 않는다', async () => {
  const { input, output, root, database } = folders('a.txt');
  const source = join(input, 'a.txt');

  writeFileSync(join(output, 'a.txt'), 'existing');

  const pipeline = pipelineOf(input, ['copy', { folder: output, collision: 'error' }]);
  const [preview] = await previewPipeline(pipeline, [source], [root]);
  const log = openRunLog(database);
  const result = await runPipeline(pipeline, source, [root], log);

  log.close();

  assert.match(preview.error!, /같은 이름/);
  assert.equal(result.status, 'failed');
  assert.deepEqual(readdirSync(output), ['a.txt']);
});
