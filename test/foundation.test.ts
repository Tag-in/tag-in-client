import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { judge, measure } from '../src/main/engine/gate/index.ts';
import { parsePipeline, type Pipeline } from '../src/main/engine/pipeline/index.ts';
import { previewPipeline } from '../src/main/engine/preview/index.ts';
import { openRunLog } from '../src/main/engine/run-log/index.ts';
import { runPipeline, type TraceEvent } from '../src/main/engine/runner/index.ts';
import { settingsOf, SETTING_RANGES } from '../src/shared/pipeline/index.ts';
import { DEFAULT_RUNTIME } from '../src/shared/runtime/index.ts';

const base = mkdtempSync(join(tmpdir(), 'tag-in-foundation-'));

after(() => rmSync(base, { recursive: true, force: true }));

const position = { x: 0, y: 0 };

function build(
  template: string,
  extra: object = {},
): { pipeline: Pipeline; source: string; root: string } {
  const root = mkdtempSync(join(base, 'case-'));
  const input = join(root, 'in');
  const source = join(input, 'report.txt');

  mkdirSync(input);
  writeFileSync(source, 'a');

  const pipeline = parsePipeline({
    schemaVersion: 1,
    id: 'p',
    name: 'test',
    nodes: [
      { id: 'watch', type: 'watch', options: { folder: input }, position },
      { id: 'rename', type: 'rename', options: { template }, position },
    ],
    edges: [{ from: 'watch', fromPort: 'out', to: 'rename' }],
    ...extra,
  });

  return { pipeline, source, root };
}

test('settings와 variables가 없는 v1 파이프라인은 그대로 열린다', () => {
  const { pipeline } = build('${name}');

  assert.equal(pipeline.settings, undefined);
  assert.deepEqual(settingsOf(pipeline), { maxIterations: 1000, maxDepth: 32, maxSeconds: 60 });
});

test('settings는 범위 안의 정수만 받는다', () => {
  const { pipeline } = build('${name}', {
    settings: { maxDepth: 8 },
    variables: { limit: { type: 'number', initial: 3 } },
  });

  assert.equal(settingsOf(pipeline).maxDepth, 8);
  assert.equal(settingsOf(pipeline).maxSeconds, SETTING_RANGES.maxSeconds.fallback);

  const invalid = [{ maxDepth: 0 }, { maxSeconds: 3601 }, { maxIterations: 1.5 }, { other: 1 }, []];

  for (const settings of invalid) {
    assert.throws(() => build('${name}', { settings }), /settings/, JSON.stringify(settings));
  }

  assert.throws(() => build('${name}', { variables: [] }), /variables/);
});

test('실행기는 노드마다 입력과 출력을 알려 준다', async () => {
  const { pipeline, source, root } = build('${upper(name)}_${year}');
  const log = openRunLog(join(root, 'log.db'));
  const events: TraceEvent[] = [];

  const { status } = await runPipeline(pipeline, source, [root], log, undefined, undefined, {
    onTrace: (event) => events.push(event),
  });

  assert.equal(status, 'succeeded');
  assert.deepEqual(
    events.map((event) => event.nodeId),
    ['rename'],
  );
  assert.equal(events[0].from, source);
  assert.match(events[0].to ?? '', /REPORT_\d{4}\.txt$/);
  assert.ok(existsSync(events[0].to ?? ''));
  log.close();
});

test('식 오류로 실패하면 노드와 입력칸을 알려 주고 추적에도 남는다', async () => {
  const { pipeline, source, root } = build('${1 / (year - year)}');
  const log = openRunLog(join(root, 'log.db'));
  const events: TraceEvent[] = [];

  const result = await runPipeline(pipeline, source, [root], log, undefined, undefined, {
    onTrace: (event) => events.push(event),
  });

  assert.equal(result.status, 'failed');
  assert.match(result.error ?? '', /노드 'rename'.*새 이름/);
  assert.equal(events.at(-1)?.error, result.error);
  assert.ok(existsSync(source));
  log.close();
});

test('미리보기와 시험 관문은 식의 안전선 도달을 차단으로 알린다', async () => {
  const pattern = 'a'.repeat(201);
  const { pipeline, source, root } = build(`\${matches(name, "${pattern}") ? "x" : "y"}`);
  const [preview] = await previewPipeline(pipeline, [source], [root]);

  assert.equal(preview.reachedLimit, true);

  const findings = judge({ metrics: measure([preview]), timedOut: false }, DEFAULT_RUNTIME);

  assert.ok(
    findings.some((finding) => finding.level === 'block' && /안전선/.test(finding.message)),
  );
});

test('일반 실패는 안전선 도달로 세지 않는다', async () => {
  const { pipeline, source, root } = build('${1 / (year - year)}');
  const [preview] = await previewPipeline(pipeline, [source], [root]);

  assert.ok(preview.error !== undefined);
  assert.equal(preview.reachedLimit, false);
});
