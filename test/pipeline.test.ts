import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { parsePipeline, readPipeline } from '../src/main/engine/pipeline/index.ts';

function node(id: string, type: string, options: object) {
  return { id, type, options, position: { x: 0, y: 0 } };
}

function edge(from: string, to: string, fromPort = 'out') {
  return { from, fromPort, to };
}

function valid() {
  return {
    schemaVersion: 1,
    id: 'sort',
    name: '다운로드 정리',
    nodes: [
      node('t', 'watch', { folder: resolve('/in') }),
      node('r', 'rename', { template: '${date}_${name}' }),
      node('m', 'move', { folder: resolve('/out'), subfolder: '${year}/${month}' }),
    ],
    edges: [edge('t', 'r'), edge('r', 'm')],
  };
}

type Draft = ReturnType<typeof valid> & Record<string, unknown>;

test('올바른 파이프라인은 그대로 돌려준다', () => {
  assert.deepEqual(parsePipeline(valid()), valid());
});

const invalid: [string, (draft: Draft) => unknown, RegExp][] = [
  ['새 버전', (draft) => Object.assign(draft, { schemaVersion: 2, extra: 1 }), /schemaVersion/],
  ['모르는 필드', (draft) => (draft.enabled = true), /모르는 필드 'enabled'/],
  ['빈 이름', (draft) => (draft.name = ' '), /이름을 입력/],
  ['모르는 노드 종류', (draft) => (draft.nodes[1].type = 'constructor'), /모르는 종류/],
  [
    '모르는 옵션',
    (draft) => Object.assign(draft.nodes[1].options, { templat: 'x' }),
    /모르는 필드 'templat'/,
  ],
  ['빠진 옵션', (draft) => (draft.nodes[1].options = {}), /options\.template/],
  [
    '모르는 변수',
    (draft) => Object.assign(draft.nodes[1].options, { template: '${nmae}' }),
    /options\.template/,
  ],
  [
    '닫지 않은 변수',
    (draft) => Object.assign(draft.nodes[1].options, { template: '${name' }),
    /options\.template/,
  ],
  [
    '하위 폴더의 모르는 변수',
    (draft) => Object.assign(draft.nodes[2].options, { subfolder: '${yaer}' }),
    /options\.subfolder/,
  ],
  [
    '하위 폴더의 counter',
    (draft) => Object.assign(draft.nodes[2].options, { subfolder: '${counter}' }),
    /options\.subfolder/,
  ],
  [
    '상대 경로 폴더',
    (draft) => Object.assign(draft.nodes[0].options, { folder: 'in' }),
    /options\.folder/,
  ],
  [
    '상위로 가는 폴더',
    (draft) => Object.assign(draft.nodes[0].options, { folder: `${resolve('/in')}/../x` }),
    /options\.folder/,
  ],
  [
    '절대 경로 하위 폴더',
    (draft) => Object.assign(draft.nodes[2].options, { subfolder: resolve('/x') }),
    /options\.subfolder/,
  ],
  [
    '상위로 가는 하위 폴더',
    (draft) => Object.assign(draft.nodes[2].options, { subfolder: 'a\\..\\b' }),
    /options\.subfolder/,
  ],
  [
    '숫자가 아닌 위치',
    (draft) => Object.assign(draft.nodes[0].position, { x: Infinity }),
    /position/,
  ],
  ['중복 id', (draft) => (draft.nodes[2].id = 'r'), /중복/],
  ['없는 노드로 가는 선', (draft) => (draft.edges[1].to = 'none'), /없는 노드/],
  ['없는 출력', (draft) => (draft.edges[0].fromPort = 'true'), /없는 출력/],
  [
    '트리거 없음',
    (draft) => (draft.nodes[0] = node('t', 'rename', { template: 'x' })),
    /트리거 노드는 하나/,
  ],
  [
    '트리거 둘',
    (draft) => draft.nodes.push(node('t2', 'watch', { folder: resolve('/in') })),
    /트리거 노드는 하나/,
  ],
  ['트리거로 가는 선', (draft) => draft.edges.push(edge('m', 't')), /트리거에는/],
  ['출력에 선 둘', (draft) => draft.edges.push(edge('t', 'm')), /둘 이상/],
  ['닿지 않는 노드', (draft) => draft.edges.pop(), /닿지 않는/],
  ['순환', (draft) => draft.edges.push(edge('m', 'r')), /순환/],
];

for (const [name, breakIt, message] of invalid) {
  test(`거부: ${name}`, () => {
    const pipeline = valid() as Draft;

    breakIt(pipeline);

    assert.throws(() => parsePipeline(pipeline), message);
  });
}

test('객체가 아닌 값은 거부한다', () => {
  for (const value of [null, 1, 'x', []]) {
    assert.throws(() => parsePipeline(value));
  }
});

test('파일에서 읽는다: BOM은 허용하고, 깨진 JSON과 UTF-8이 아닌 파일은 거부한다', async (context) => {
  const dir = await mkdtemp(join(tmpdir(), 'pipeline-'));

  context.after(() => rm(dir, { recursive: true, force: true }));

  const path = join(dir, 'p.json');

  await writeFile(path, `﻿${JSON.stringify(valid())}`);

  const pipeline = await readPipeline(path);

  assert.equal(pipeline.name, '다운로드 정리');

  await writeFile(path, '{');
  await assert.rejects(readPipeline(path), /p\.json/);

  const cp949Hangul = Buffer.from([0xc7, 0xd1]);
  const notUtf8 = Buffer.concat([Buffer.from('{"name":"'), cp949Hangul, Buffer.from('"}')]);

  await writeFile(path, notUtf8);
  await assert.rejects(readPipeline(path), /encoded data/);
});
