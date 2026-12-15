import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { watchScope } from '../src/shared/pipeline/index.ts';
import { createMonitor } from '../src/main/engine/monitor/index.ts';
import { parsePipeline } from '../src/main/engine/pipeline/index.ts';
import { listSources } from '../src/main/engine/preview/index.ts';
import { openRunLog } from '../src/main/engine/run-log/index.ts';
import { retryRun, runPipeline } from '../src/main/engine/runner/index.ts';

const base = mkdtempSync(join(tmpdir(), 'tag-in-nodes-'));

after(() => rmSync(base, { recursive: true, force: true }));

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
