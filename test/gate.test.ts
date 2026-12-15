import assert from 'node:assert/strict';
import { lstatSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { judge, measure, runGate } from '../src/main/engine/gate/index.ts';
import { parsePipeline, type Pipeline } from '../src/main/engine/pipeline/index.ts';
import type { FilePreview } from '../src/main/engine/preview/index.ts';
import { DEFAULT_RUNTIME } from '../src/shared/runtime/index.ts';

const base = mkdtempSync(join(tmpdir(), 'tag-in-gate-'));

after(() => rmSync(base, { recursive: true, force: true }));

function filesOf(count: number, make: (index: number) => Partial<FilePreview>): FilePreview[] {
  return Array.from({ length: count }, (_, index) => ({
    source: `/in/${index}.txt`,
    steps: [{ operation: 'rename', to: `/in/new-${index}.txt` }],
    ...make(index),
  }));
}

function levelsOf(files: FilePreview[], timedOut = false): string[] {
  const findings = judge({ metrics: measure(files), timedOut }, DEFAULT_RUNTIME);

  return findings.map((finding) => finding.level);
}

test('실패가 89%면 경고이고 90%면 차단이다', () => {
  const fail = (limit: number) => (index: number) =>
    index < limit ? { error: '실패', failedNodeId: 'n1', steps: [] } : {};

  assert.deepEqual(levelsOf(filesOf(100, fail(89))), ['warn']);
  assert.deepEqual(levelsOf(filesOf(100, fail(90))), ['block']);
  assert.deepEqual(levelsOf(filesOf(100, fail(10))), []);
});

test('차단 결과는 가장 많이 실패한 노드를 가리킨다', () => {
  const files = filesOf(10, (index) => ({
    error: '실패',
    failedNodeId: index < 7 ? 'n2' : 'n3',
    steps: [],
  }));
  const [finding] = judge({ metrics: measure(files), timedOut: false }, DEFAULT_RUNTIME);

  assert.equal(finding.nodeId, 'n2');
});

test('휴지통 비율은 50%부터 경고, 90%부터 차단이다', () => {
  const trash = (limit: number) => (index: number) =>
    index < limit ? { steps: [{ operation: 'trash', to: `/in/${index}.txt` }] } : {};

  assert.deepEqual(levelsOf(filesOf(100, trash(49))), []);
  assert.deepEqual(levelsOf(filesOf(100, trash(50))), ['warn']);
  assert.deepEqual(levelsOf(filesOf(100, trash(90))), ['block']);
});

test('변화 없음과 이름 충돌은 경고만 낸다', () => {
  const same = filesOf(10, (index) => ({
    steps: [{ operation: 'rename', to: `/in/${index}.txt` }],
  }));
  const collided = filesOf(10, (index) => (index < 3 ? { collided: true } : {}));

  assert.deepEqual(levelsOf(same), ['warn']);
  assert.deepEqual(levelsOf(collided), ['warn']);
});

test('시험한 파일이 없으면 경고하고, 시간 초과는 차단한다', () => {
  assert.deepEqual(levelsOf([]), ['warn']);
  assert.deepEqual(
    levelsOf(
      filesOf(5, () => ({})),
      true,
    ),
    ['block'],
  );
});

test('임계값을 바꾸면 판정이 달라진다', () => {
  const files = filesOf(10, (index) => (index < 5 ? { error: '실패', steps: [] } : {}));
  const loose = { ...DEFAULT_RUNTIME, gateFailWarn: 60 };

  assert.deepEqual(judge({ metrics: measure(files), timedOut: false }, loose), []);
});

function pipelineOf(input: string, actions: [string, object][]): Pipeline {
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

test('모든 파일을 휴지통으로 보내는 파이프라인은 차단하고 파일은 그대로 둔다', async () => {
  const root = mkdtempSync(join(base, 'case-'));
  const input = join(root, 'in');

  mkdirSync(input);

  for (const name of ['a.txt', 'b.txt', 'c.txt']) {
    writeFileSync(join(input, name), name);
  }

  const pipeline = pipelineOf(input, [['trash', {}]]);
  const result = await runGate(pipeline, [root], DEFAULT_RUNTIME);

  assert.equal(result.tested, 3);
  assert.deepEqual(
    result.findings.map((finding) => finding.level),
    ['block'],
  );
  assert.deepEqual(readdirSync(input).sort(), ['a.txt', 'b.txt', 'c.txt']);
  assert.equal(lstatSync(join(input, 'a.txt')).size, 5);
});

test('감시 폴더에 파일이 없으면 시험하지 못했다고 경고한다', async () => {
  const root = mkdtempSync(join(base, 'case-'));
  const input = join(root, 'in');

  mkdirSync(input);

  const result = await runGate(pipelineOf(input, [['trash', {}]]), [root], DEFAULT_RUNTIME);

  assert.equal(result.tested, 0);
  assert.deepEqual(
    result.findings.map((finding) => finding.level),
    ['warn'],
  );
});

test('시간 한도를 넘으면 남은 파일을 건너뛰고 차단한다', async () => {
  const root = mkdtempSync(join(base, 'case-'));
  const input = join(root, 'in');

  mkdirSync(input);
  writeFileSync(join(input, 'a.txt'), 'a');

  const instant = { ...DEFAULT_RUNTIME, gateSeconds: 1 };
  const originalNow = Date.now;
  let calls = 0;

  Date.now = () => originalNow() + (calls++ === 0 ? 0 : 10_000);

  try {
    const result = await runGate(pipelineOf(input, [['trash', {}]]), [root], instant);

    assert.equal(result.findings[0]?.level, 'block');
  } finally {
    Date.now = originalNow;
  }
});
