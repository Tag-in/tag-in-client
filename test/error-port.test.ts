import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { parsePipeline } from '../src/main/engine/pipeline/index.ts';
import { openRunLog } from '../src/main/engine/run-log/index.ts';
import { runPipeline } from '../src/main/engine/runner/index.ts';
import { portsOf } from '../src/shared/pipeline/index.ts';

const base = mkdtempSync(join(tmpdir(), 'tag-in-error-port-'));

after(() => rmSync(base, { recursive: true, force: true }));

const position = { x: 0, y: 0 };

function build(withHandler: boolean) {
  const root = mkdtempSync(join(base, 'case-'));
  const input = join(root, 'in');
  const source = join(input, 'a.txt');

  mkdirSync(input);
  writeFileSync(source, 'a');

  const allNodes = [
    { id: 'watch', type: 'watch', options: { folder: input }, position },
    {
      id: 'move',
      type: 'move',
      options: { folder: join(root, 'missing', '..', 'nope\0') },
      position,
    },
    { id: 'handler', type: 'rename', options: { template: '${errorNode}_${name}' }, position },
  ];
  const nodes = withHandler ? allNodes : allNodes.slice(0, 2);
  const edges = [
    { from: 'watch', fromPort: 'out', to: 'move' },
    ...(withHandler ? [{ from: 'move', fromPort: 'error', to: 'handler' }] : []),
  ];

  const pipeline = parsePipeline({ schemaVersion: 1, id: 'p', name: 'test', nodes, edges });

  return { pipeline, source, input, root };
}

test('트리거를 뺀 노드에 error 포트가 생긴다', () => {
  const { pipeline } = build(true);
  const [trigger, move] = pipeline.nodes;

  assert.deepEqual(portsOf(trigger), ['out']);
  assert.deepEqual(portsOf(move), ['out', 'error']);
});

test('error 포트를 연결하지 않으면 그 파일의 실패다', async () => {
  const { pipeline, source, root } = build(false);
  const log = openRunLog(join(root, 'log.db'));
  const result = await runPipeline(pipeline, source, [root], log);

  assert.equal(result.status, 'failed');
  log.close();
});

test('error 포트를 연결하면 실패한 뒤 이어 가고 error 변수를 쓸 수 있다', async () => {
  const { pipeline, source, input, root } = build(true);
  const log = openRunLog(join(root, 'log.db'));
  const result = await runPipeline(pipeline, source, [root], log);

  assert.equal(result.status, 'succeeded', result.error);
  assert.ok(existsSync(join(input, 'move_a.txt')));
  log.close();
});
