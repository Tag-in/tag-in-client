import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { parsePipeline } from '../src/main/engine/pipeline/index.ts';
import { locateResult } from '../src/main/engine/result-file/index.ts';
import { openRunLog } from '../src/main/engine/run-log/index.ts';
import { runPipeline } from '../src/main/engine/runner/index.ts';
import { undoRun } from '../src/main/engine/undo/index.ts';

const base = mkdtempSync(join(tmpdir(), 'tag-in-result-'));

after(() => rmSync(base, { recursive: true, force: true }));

function node(id: string, type: string, options: object) {
  return { id, type, options, position: { x: 0, y: 0 } };
}

async function trash(path: string): Promise<void> {
  unlinkSync(path);
}

async function setup(...types: string[]) {
  const root = mkdtempSync(join(base, 'case-'));
  const input = join(root, 'in');
  const output = join(root, 'out');

  mkdirSync(input);
  mkdirSync(output);

  const source = join(input, 'a.txt');

  writeFileSync(source, 'content');

  const steps = types.map((type, index) => {
    const options = type === 'trash' ? {} : { folder: output };

    return node(`n${index}`, type, options);
  });
  const nodes = [node('watch', 'watch', { folder: input }), ...steps];
  const edges = steps.map((step, index) => {
    return { from: nodes[index].id, fromPort: 'out', to: step.id };
  });
  const pipeline = parsePipeline({ schemaVersion: 1, id: 'p', name: 'test', nodes, edges });
  const log = openRunLog(join(root, 'log.db'));
  const allowed = [input, output];

  await runPipeline(pipeline, source, allowed, log, trash);

  const locate = () => locateResult(1, log);
  const undo = () => undoRun(1, allowed, log, trash);

  return { output, source, log, locate, undo };
}

test('이동한 파일은 옮긴 위치를, 되돌린 뒤에는 원래 위치를 찾는다', async () => {
  const { output, source, log, locate, undo } = await setup('move');

  assert.equal(await locate(), join(output, 'a.txt'));

  await undo();

  assert.equal(await locate(), source);

  log.close();
});

test('복사는 복사본을, 되돌린 뒤에는 원본을 찾는다', async () => {
  const { output, source, log, locate, undo } = await setup('copy');

  assert.equal(await locate(), join(output, 'a.txt'));

  await undo();

  assert.equal(await locate(), source);

  log.close();
});

test('휴지통으로 보낸 파일은 같은 이름의 새 파일이 있어도 열지 않는다', async () => {
  const { source, log, locate } = await setup('trash');

  writeFileSync(source, 'new file');

  await assert.rejects(locate(), /휴지통/);

  log.close();
});

test('사라진 파일은 이유를 알린다', async () => {
  const { output, log, locate } = await setup('move');

  unlinkSync(join(output, 'a.txt'));

  await assert.rejects(locate(), /파일이 없습니다/);

  log.close();
});

test('실패한 실행은 마지막으로 성공한 위치를 찾는다', async () => {
  const { output, log, locate } = await setup('move', 'unzip');

  assert.equal(log.listRuns(1)[0].status, 'failed');
  assert.equal(await locate(), join(output, 'a.txt'));

  log.close();
});

test('없는 실행 번호는 거부한다', async () => {
  const { log } = await setup('move');

  await assert.rejects(locateResult(99, log), /없는 실행 번호/);

  log.close();
});
