import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { afterEach, test } from 'node:test';
import { SYSTEM_PROMPT, TEMPLATE_VARIABLES } from '../src/main/engine/agent/prompt.ts';
import { RECIPE_INBOX, RECIPE_TARGET, RECIPES } from '../src/main/engine/agent/recipes.ts';
import { parsePipeline } from '../src/main/engine/pipeline/index.ts';
import { listSources, previewPipeline } from '../src/main/engine/preview/index.ts';
import { NODE_TYPES } from '../src/shared/pipeline/index.ts';
import { isVariable } from '../src/shared/template/index.ts';

const FILE_TIME = new Date('2026-03-15T10:00:00');

const FILES: Record<string, number> = {
  'clip.mp4': 10,
  'movie.mov': 10,
  'song.mp3': 10,
  'photo.jpg': 10,
  '2026_invoice_a.pdf': 10,
  '보고서.hwp': 10,
  'small.csv': 100,
  'big.csv': 200_000,
};

const EXPECTED: Record<string, Record<string, string>> = {
  '동영상 옮기기': { 'clip.mp4': '동영상/clip.mp4', 'photo.jpg': 'inbox/photo.jpg' },
  '종류별 정리': { 'photo.jpg': '이미지/photo.jpg', 'song.mp3': '음악/song.mp3' },
  '청구서 모으기': {
    '2026_invoice_a.pdf': '2026/03/2026_invoice_a.pdf',
    'photo.jpg': 'inbox/photo.jpg',
  },
  '한글 문서 날짜 붙이기': {
    '보고서.hwp': 'inbox/보고서_2026-03-15.hwp',
    'photo.jpg': 'inbox/photo.jpg',
  },
  '미디어 나누기': {
    'song.mp3': '음악/song.mp3',
    'movie.mov': '동영상/movie.mov',
    'photo.jpg': 'trash',
  },
  '작은 csv 압축': { 'small.csv': '보관/small.zip', 'big.csv': 'inbox/big.csv' },
};

let base: string | undefined;

afterEach(async () => {
  if (base !== undefined) {
    await rm(base, { recursive: true, force: true });
  }
});

test('지침에는 모든 노드 종류가 들어 있다', () => {
  for (const type of Object.keys(NODE_TYPES)) {
    assert.match(SYSTEM_PROMPT, new RegExp(`- ${type}( \\[트리거\\])? `), type);
  }
});

test('지침이 안내하는 템플릿 변수는 모두 실제 변수다', () => {
  for (const name of Object.keys(TEMPLATE_VARIABLES)) {
    assert.ok(isVariable(name), name);
  }
});

test('지침의 예시 파이프라인은 실제로 설명한 대로 동작한다', async () => {
  base = await mkdtemp(join(tmpdir(), 'tag-in-recipe-'));

  const inbox = join(base, 'inbox');
  const target = join(base, 'target');

  await mkdir(inbox);
  await mkdir(target);

  for (const [name, size] of Object.entries(FILES)) {
    const path = join(inbox, name);

    await writeFile(path, Buffer.alloc(size, 65));
    await utimes(path, FILE_TIME, FILE_TIME);
  }

  for (const recipe of RECIPES) {
    const text = JSON.stringify({ schemaVersion: 1, id: 'recipe', ...recipe.pipeline })
      .replaceAll(JSON.stringify(RECIPE_INBOX).slice(1, -1), JSON.stringify(inbox).slice(1, -1))
      .replaceAll(JSON.stringify(RECIPE_TARGET).slice(1, -1), JSON.stringify(target).slice(1, -1));
    const raw = JSON.parse(text) as { nodes: object[] };
    const nodes = raw.nodes.map((node, index) => ({ ...node, position: { x: index * 200, y: 0 } }));
    const pipeline = parsePipeline({ ...raw, nodes });
    const sources = await listSources(pipeline, [base]);
    const preview = await previewPipeline(pipeline, sources, [base]);
    const places: Record<string, string> = {};

    for (const file of preview) {
      const moving = file.steps.filter((step) => !step.operation.startsWith('condition'));
      const last = moving.at(-1);
      let place = `inbox/${basename(file.source)}`;

      if (last?.operation === 'trash') {
        place = 'trash';
      } else if (last !== undefined) {
        place = last.to
          .replace(`${target}`, '')
          .replace(inbox, 'inbox')
          .replaceAll('\\', '/')
          .replace(/^\//, '');
      }

      places[basename(file.source)] = place;
    }

    for (const [file, want] of Object.entries(EXPECTED[recipe.pipeline.name])) {
      assert.equal(places[file], want, `${recipe.pipeline.name}: ${file}`);
    }
  }
});

test('AI가 고친 파이프라인을 저장해도 변수 선언과 설정을 잃지 않는다', async () => {
  const { toPipeline } = await import('../src/main/engine/agent/design.ts');
  const folder = process.platform === 'win32' ? 'C:\\inbox' : '/inbox';
  const pipeline = toPipeline(
    {
      name: '세기',
      nodes: [
        { id: 'watch', type: 'watch', options: { folder } },
        { id: 'count', type: 'set', options: { name: 'count', operation: 'add', value: '1' } },
      ],
      edges: [{ from: 'watch', fromPort: 'out', to: 'count' }],
      variables: { count: { type: 'number', initial: 0, persistent: true } },
      settings: { maxSeconds: 30 },
    },
    'id-1',
  );

  assert.deepEqual(pipeline.variables, { count: { type: 'number', initial: 0, persistent: true } });
  assert.deepEqual(pipeline.settings, { maxSeconds: 30 });
});
