import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { openLibrary } from '../src/main/engine/library/index.ts';
import {
  EXPORTED_ID,
  UNSET_FOLDER,
  UNSET_PROGRAM,
  exportPipeline,
  numberedName,
  parsePipeline,
  PIPELINE_EXAMPLES,
} from '../src/shared/pipeline/index.ts';

const position = { x: 0, y: 0 };

function sample() {
  return parsePipeline({
    schemaVersion: 1,
    id: 'local-id',
    name: '변환',
    nodes: [
      { id: 'watch', type: 'watch', options: { folder: '/Users/me/in' }, position },
      {
        id: 'command',
        type: 'command',
        options: { program: 'program-id', arguments: '-i ${input}', folder: '/Users/me/out' },
        position,
      },
      { id: 'move', type: 'move', options: { folder: '/Users/me/done' }, position },
    ],
    edges: [
      { from: 'watch', fromPort: 'out', to: 'command' },
      { from: 'command', fromPort: 'out', to: 'move' },
    ],
  });
}

async function prepare(context: TestContext) {
  const root = await mkdtemp(join(tmpdir(), 'share-'));
  context.after(() => rm(root, { recursive: true, force: true }));

  const library = await openLibrary({ dataDir: join(root, 'data'), trash: async () => undefined });

  return { library };
}

test('내보내기는 폴더와 프로그램 경로와 ID를 뺀다', () => {
  const exported = exportPipeline(sample());
  const text = JSON.stringify(exported);

  assert.equal(exported.id, EXPORTED_ID);
  assert.equal(text.includes('/Users/me'), false);
  assert.equal(text.includes('program-id'), false);
  assert.equal(exported.nodes[0].options.folder, UNSET_FOLDER);
  assert.equal(exported.nodes[1].options.program, UNSET_PROGRAM);
  assert.equal('folder' in exported.nodes[1].options, false);
  assert.doesNotThrow(() => parsePipeline(exported));
});

test('이름이 겹치면 번호를 붙인다', () => {
  assert.equal(numberedName('변환', ['정리']), '변환');
  assert.equal(numberedName('변환', ['변환']), '변환 (2)');
  assert.equal(numberedName('변환', ['변환', '변환 (2)']), '변환 (3)');
});

test('가져온 파이프라인은 새 ID로 꺼진 채 저장되고 경로가 비어 있다', async (context) => {
  const { library } = await prepare(context);
  const text = JSON.stringify(sample());
  const first = await library.importText(text);
  const second = await library.importText(text);
  const { pipelines } = await library.snapshot();

  assert.equal(first, '변환');
  assert.equal(second, '변환 (2)');
  assert.equal(pipelines.length, 2);
  assert.equal(new Set(pipelines.map((pipeline) => pipeline.id)).size, 2);
  assert.equal(
    pipelines.every((pipeline) => !pipeline.enabled),
    true,
  );
  assert.equal(
    pipelines.every((pipeline) => pipeline.id !== 'local-id'),
    true,
  );
  assert.equal(pipelines[0].missingFolders.includes(UNSET_FOLDER), true);
  assert.equal(pipelines[0].commandState, 'program');

  await assert.rejects(library.setEnabled(pipelines[0].id, true));
});

test('잘못된 파일과 높은 schemaVersion은 거부한다', async (context) => {
  const { library } = await prepare(context);
  const newer = { ...sample(), schemaVersion: 2 };

  await assert.rejects(library.importText('{'), /JSON 형식/);
  await assert.rejects(library.importText(JSON.stringify(newer)), /schemaVersion/);
  await assert.rejects(library.importText(JSON.stringify({ name: 'x' })));
  assert.equal((await library.snapshot()).pipelines.length, 0);
});

test('내보낸 텍스트를 다시 가져올 수 있다', async (context) => {
  const { library } = await prepare(context);

  await library.importText(JSON.stringify(sample()));

  const [{ id }] = (await library.snapshot()).pipelines;
  const text = await library.exportText(id);
  const name = await library.importText(text);

  assert.equal(name, '변환 (2)');
});

test('예시 파이프라인은 모두 꺼진 채 저장되고 폴더를 정해야 켜진다', async (context) => {
  const { library } = await prepare(context);

  for (const example of PIPELINE_EXAMPLES) {
    await library.importText(JSON.stringify(example.pipeline));
  }

  const { pipelines } = await library.snapshot();

  assert.equal(pipelines.length, PIPELINE_EXAMPLES.length);

  for (const pipeline of pipelines) {
    assert.equal(pipeline.enabled, false);
    assert.equal(pipeline.missingFolders.includes(UNSET_FOLDER), true);
    await assert.rejects(library.setEnabled(pipeline.id, true));
  }
});
