import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { parsePipeline, readPipeline } from '../src/main/engine/pipeline.ts';

const node = (id: string, type: string, options: object) => ({ id, type, options, position: { x: 0, y: 0 } });
const edge = (from: string, to: string, fromPort = 'out') => ({ from, fromPort, to });
const valid = () => ({
  schemaVersion: 1,
  id: 'sort',
  name: '다운로드 정리',
  nodes: [
    node('t', 'watch', { folder: resolve('/in') }),
    node('r', 'rename', { template: '${date}_${name}' }),
    node('m', 'move', { folder: resolve('/out'), subfolder: '${year}/${month}' }),
  ],
  edges: [edge('t', 'r'), edge('r', 'm')],
});
type Draft = ReturnType<typeof valid> & Record<string, unknown>;

test('올바른 파이프라인은 그대로 돌려준다', () => {
  assert.deepEqual(parsePipeline(valid()), valid());
});

const invalid: [string, (p: Draft) => unknown, RegExp][] = [
  ['새 버전', (p) => Object.assign(p, { schemaVersion: 2, extra: 1 }), /schemaVersion/],
  ['모르는 필드', (p) => (p.enabled = true), /모르는 필드 'enabled'/],
  ['빈 이름', (p) => (p.name = ' '), /name/],
  ['모르는 노드 종류', (p) => (p.nodes[1].type = 'constructor'), /모르는 종류/],
  ['모르는 옵션', (p) => Object.assign(p.nodes[1].options, { templat: 'x' }), /모르는 필드 'templat'/],
  ['빠진 옵션', (p) => (p.nodes[1].options = {}), /options\.template/],
  ['상대 경로 폴더', (p) => Object.assign(p.nodes[0].options, { folder: 'in' }), /options\.folder/],
  ['상위로 가는 폴더', (p) => Object.assign(p.nodes[0].options, { folder: `${resolve('/in')}/../x` }), /options\.folder/],
  ['절대 경로 하위 폴더', (p) => Object.assign(p.nodes[2].options, { subfolder: resolve('/x') }), /options\.subfolder/],
  ['상위로 가는 하위 폴더', (p) => Object.assign(p.nodes[2].options, { subfolder: 'a\\..\\b' }), /options\.subfolder/],
  ['숫자가 아닌 위치', (p) => Object.assign(p.nodes[0].position, { x: Infinity }), /position/],
  ['중복 id', (p) => (p.nodes[2].id = 'r'), /중복/],
  ['없는 노드로 가는 선', (p) => (p.edges[1].to = 'none'), /없는 노드/],
  ['없는 출력', (p) => (p.edges[0].fromPort = 'true'), /없는 출력/],
  ['트리거 없음', (p) => (p.nodes[0] = node('t', 'rename', { template: 'x' })), /트리거 노드는 하나/],
  ['트리거 둘', (p) => p.nodes.push(node('t2', 'watch', { folder: resolve('/in') })), /트리거 노드는 하나/],
  ['트리거로 가는 선', (p) => p.edges.push(edge('m', 't')), /트리거에는/],
  ['출력에 선 둘', (p) => p.edges.push(edge('t', 'm')), /둘 이상/],
  ['닿지 않는 노드', (p) => p.edges.pop(), /닿지 않는/],
  ['순환', (p) => p.edges.push(edge('m', 'r')), /순환/],
];

for (const [name, breakIt, message] of invalid) {
  test(`거부: ${name}`, () => {
    const pipeline = valid() as Draft;
    breakIt(pipeline);
    assert.throws(() => parsePipeline(pipeline), message);
  });
}

test('객체가 아닌 값은 거부한다', () => {
  for (const value of [null, 1, 'x', []]) assert.throws(() => parsePipeline(value));
});

test('파일에서 읽는다: BOM은 허용하고, 깨진 JSON과 UTF-8이 아닌 파일은 거부한다', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'pipeline-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, 'p.json');

  await writeFile(path, `﻿${JSON.stringify(valid())}`);
  assert.equal((await readPipeline(path)).name, '다운로드 정리');

  await writeFile(path, '{');
  await assert.rejects(readPipeline(path), /p\.json/);

  // CP949로 저장한 '한'
  await writeFile(path, Buffer.concat([Buffer.from('{"name":"'), Buffer.from([0xc7, 0xd1]), Buffer.from('"}')]));
  await assert.rejects(readPipeline(path), /encoded data/);
});
