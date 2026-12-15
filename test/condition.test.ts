import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { evaluate, isRule, type FileFacts, type Rule } from '../src/main/engine/condition/index.ts';
import { parsePipeline, type Pipeline } from '../src/main/engine/pipeline/index.ts';
import { previewPipeline } from '../src/main/engine/preview/index.ts';
import { openRunLog } from '../src/main/engine/run-log/index.ts';
import { retryRun, runPipeline } from '../src/main/engine/runner/index.ts';
import { undoRun } from '../src/main/engine/undo/index.ts';

const base = mkdtempSync(join(tmpdir(), 'tag-in-condition-'));

after(() => rmSync(base, { recursive: true, force: true }));

const now = new Date(2026, 5, 15, 12);

const facts: FileFacts = {
  name: '보고서(1).PDF',
  extension: 'PDF',
  kind: '문서',
  folder: '',
  size: 100,
  createdAt: new Date(2026, 0, 10, 12),
  modifiedAt: new Date(2026, 5, 14, 12),
};

function match(field: string, cmp: string, value: string | number): Rule {
  return { op: 'match', field, cmp, value } as Rule;
}

const yes = match('extension', 'is', 'pdf');
const no = match('extension', 'is', 'txt');

const cases: [Rule, boolean][] = [
  [match('name', 'wildcard', '보고서(1)*'), true],
  [match('name', 'wildcard', '보고서(?).pdf'), true],
  [match('name', 'wildcard', '보고서'), false],
  [match('name', 'wildcard', '보고서(1)'), true],
  [match('name', 'wildcard', '*(1)'), true],
  [match('name', 'regex', '\\)$'), true],
  [{ op: 'not', rule: match('name', 'wildcard', '보고서(1)') }, false],
  [match('name', 'wildcard', '!보고서*'), false],
  [match('name', 'wildcard', '*.{pdf,txt}'), false],
  [match('name', 'wildcard', '보고서(1).PDF'.normalize('NFD')), true],
  [match('name', 'regex', '^보고서\\(\\d\\)'), true],
  [match('name', 'regex', '^\\d'), false],
  [match('extension', 'is', '.pdf'), true],
  [match('extension', 'is', ''), false],
  [match('kind', 'is', '문서'), true],
  [match('kind', 'is', '이미지'), false],
  [match('size', 'atLeast', 100), true],
  [match('size', 'atMost', 99), false],
  [match('modifiedAt', 'withinDays', 1), true],
  [match('createdAt', 'withinDays', 30), false],
  [match('createdAt', 'before', '2026-01-11'), true],
  [match('createdAt', 'before', '2026-01-10'), false],
  [match('createdAt', 'after', '2026-01-09'), true],
  [match('createdAt', 'after', '2026-01-10'), false],
  [{ op: 'and', rules: [yes, yes] }, true],
  [{ op: 'and', rules: [yes, no] }, false],
  [{ op: 'or', rules: [no, yes] }, true],
  [{ op: 'or', rules: [no, no] }, false],
  [{ op: 'not', rule: no }, true],
  [{ op: 'not', rule: { op: 'or', rules: [yes, no] } }, false],
];

test('규칙 조합별 결과', () => {
  for (const [rule, expected] of cases) {
    const name = facts.name.normalize('NFD');

    assert.ok(isRule(rule), JSON.stringify(rule));
    assert.equal(evaluate(rule, { ...facts, name }, now), expected, JSON.stringify(rule));
  }
});

test('확장자 없는 파일과 점 파일', () => {
  for (const name of ['README', '.env']) {
    const file = { ...facts, name, extension: '', kind: '기타' };

    assert.equal(evaluate(match('extension', 'is', ''), file, now), true);
    assert.equal(evaluate(match('name', 'wildcard', '*'), file, now), true);
  }
});

test('잘못된 규칙은 거부한다', () => {
  const invalid = [
    match('name', 'regex', '('),
    match('name', 'is', 'a'),
    match('size', 'atLeast', -1),
    match('kind', 'is', 'document'),
    match('createdAt', 'before', '2026-02-30'),
    match('createdAt', 'withinDays', 0),
    { op: 'and', rules: [] },
    { op: 'not' },
    { ...yes, extra: 1 },
  ];

  for (const rule of invalid) {
    assert.equal(isRule(rule), false, JSON.stringify(rule));
  }
});

function setup() {
  const root = mkdtempSync(join(base, 'case-'));
  const input = join(root, 'in');
  const documents = join(root, 'documents');

  mkdirSync(input);
  mkdirSync(documents);
  writeFileSync(join(input, 'a.pdf'), 'a');
  writeFileSync(join(input, 'b.txt'), 'b');

  const position = { x: 0, y: 0 };
  const pipeline: Pipeline = parsePipeline({
    schemaVersion: 1,
    id: 'p',
    name: 'test',
    nodes: [
      { id: 'watch', type: 'watch', options: { folder: input }, position },
      { id: 'is-pdf', type: 'condition', options: { rule: yes }, position },
      { id: 'move', type: 'move', options: { folder: documents }, position },
    ],
    edges: [
      { from: 'watch', fromPort: 'out', to: 'is-pdf' },
      { from: 'is-pdf', fromPort: 'true', to: 'move' },
    ],
  });

  return { root, input, documents, pipeline, database: join(root, 'log.db') };
}

test('분기대로 미리보고 실행하고 되돌린다', async () => {
  const { root, input, documents, pipeline, database } = setup();
  const sources = [join(input, 'a.pdf'), join(input, 'b.txt')];
  const previews = await previewPipeline(pipeline, sources, [root]);

  assert.deepEqual(
    previews.map((preview) => preview.steps.map((step) => step.operation)),
    [['condition-true', 'move'], ['condition-false']],
  );

  const log = openRunLog(database);

  for (const source of sources) {
    const { status } = await runPipeline(pipeline, source, [root], log);

    assert.equal(status, 'succeeded');
  }

  assert.ok(existsSync(join(documents, 'a.pdf')));
  assert.ok(existsSync(join(input, 'b.txt')));

  const [second, first] = log.listRuns(2);

  assert.equal(second.currentPath, sources[1]);
  assert.equal(first.currentPath, join(documents, 'a.pdf'));

  for (const run of [first, second]) {
    const { error } = await undoRun(run.id, [root], log, async () => {});

    assert.equal(error, undefined);
  }

  assert.ok(existsSync(sources[0]));
  log.close();
});

test('재시도는 조건을 다시 검사하지 않고 기록된 분기를 따른다', async () => {
  const { root, input, documents, pipeline, database } = setup();
  const source = join(input, 'a.pdf');
  const log = openRunLog(database);

  rmSync(documents, { recursive: true });

  const failed = await runPipeline(pipeline, source, [root], log);

  assert.equal(failed.status, 'failed');

  mkdirSync(documents);
  pipeline.nodes[1].options.rule = no;

  const [run] = log.listRuns(1);
  const retried = await retryRun(run.id, pipeline, [root], log);

  assert.equal(retried.status, 'succeeded');
  assert.ok(existsSync(join(documents, 'a.pdf')));
  log.close();
});
