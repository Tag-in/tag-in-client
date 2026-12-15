import assert from 'node:assert/strict';
import { chmod, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { openLibrary, type Library } from '../src/main/engine/library/index.ts';
import type { JsonTarget } from '../src/shared/ipc/index.ts';

const NOTHING: ReadonlySet<string> = new Set();

interface Editable {
  id: string;
  name: string;
  nodes: { options: Record<string, unknown> }[];
  allowedFolders: string[];
  enabledPipelines: string[];
  programs: Record<string, unknown>[];
  approvals: string[];
}

async function prepare(context: TestContext) {
  const created = await mkdtemp(join(tmpdir(), 'json-edit-'));
  const root = await realpath(created);
  const dataDir = join(root, 'data');
  const inbox = join(root, 'inbox');
  const outside = join(root, 'outside');
  const program = join(root, process.platform === 'win32' ? 'tool.exe' : 'tool');

  await mkdir(inbox);
  await mkdir(outside);
  await writeFile(program, '#!/bin/sh\n');
  await chmod(program, 0o755);
  context.after(() => rm(root, { recursive: true, force: true }));

  const open = () => openLibrary({ dataDir, trash: async () => undefined });

  return { root, dataDir, inbox, outside, program, open };
}

async function edit(library: Library, target: JsonTarget, change: (value: Editable) => void) {
  const base = await library.readJson(target);
  const value = JSON.parse(base);

  change(value);

  return library.prepareJson(target, base, JSON.stringify(value), NOTHING);
}

async function createPipeline(library: Library, inbox: string): Promise<JsonTarget> {
  await library.create('정리', inbox);

  const [created] = (await library.snapshot()).pipelines;

  return { kind: 'pipeline', id: created.id };
}

test('새 폴더는 확인 목록에 오르고 승인하기 전에는 저장되지 않는다', async (context) => {
  const { inbox, outside, open } = await prepare(context);
  const library = await open();
  const target = await createPipeline(library, inbox);
  const before = await library.readJson(target);

  const prepared = await edit(library, target, (pipeline) => {
    pipeline.nodes[0].options.folder = outside;
  });

  assert.deepEqual(prepared.needs.folders, [{ written: outside, actual: outside }]);
  assert.equal(await library.readJson(target), before);

  await prepared.commit();

  const [saved] = (await library.snapshot()).pipelines;

  assert.equal(saved.watchFolder, outside);
  assert.deepEqual((await library.snapshot()).allowedFolders, []);
});

test('이름만 바꾸면 확인할 것이 없고 id는 바꿀 수 없다', async (context) => {
  const { inbox, open } = await prepare(context);
  const library = await open();
  const target = await createPipeline(library, inbox);

  const renamed = await edit(library, target, (pipeline) => {
    pipeline.name = '  새 이름  ';
  });

  assert.deepEqual(renamed.needs, { folders: [], enabled: [], programs: [] });

  await renamed.commit();

  assert.equal((await library.snapshot()).pipelines[0].name, '새 이름');

  await assert.rejects(
    edit(library, target, (pipeline) => {
      pipeline.id = 'other';
    }),
    /id는 바꿀 수 없습니다/,
  );
});

test('편집하는 사이에 바뀌었으면 덮어쓰지 않는다', async (context) => {
  const { inbox, open } = await prepare(context);
  const library = await open();

  await library.addFolder(inbox);

  const base = await library.readJson({ kind: 'settings' });

  await library.removeFolder(inbox);

  await assert.rejects(library.prepareJson({ kind: 'settings' }, base, base, NOTHING), /다시 읽어/);
});

test('설정의 허용 폴더 추가와 켜기는 확인 목록에 오른다', async (context) => {
  const { inbox, dataDir, open } = await prepare(context);
  const library = await open();
  const target = await createPipeline(library, inbox);

  assert.equal(target.kind, 'pipeline');

  const id = target.kind === 'pipeline' ? target.id : '';

  await assert.rejects(
    edit(library, { kind: 'settings' }, (settings) => {
      settings.enabledPipelines = [id];
    }),
    /허용 폴더/,
  );

  const prepared = await edit(library, { kind: 'settings' }, (settings) => {
    settings.allowedFolders = [inbox];
    settings.enabledPipelines = [id];
  });

  assert.deepEqual(prepared.needs.folders, [{ written: inbox, actual: inbox }]);
  assert.deepEqual(prepared.needs.enabled, ['정리']);
  await assert.rejects(readFile(join(dataDir, 'settings.json'), 'utf8'), /ENOENT/);

  await prepared.commit();

  assert.equal((await library.snapshot()).pipelines[0].enabled, true);

  const turnedOff = await edit(library, { kind: 'settings' }, (settings) => {
    settings.enabledPipelines = [];
  });

  assert.deepEqual(await turnedOff.commit(), [id]);
});

test('새 프로그램은 해시를 새로 계산하고 적어 넣은 승인은 버린다', async (context) => {
  const { dataDir, program, open } = await prepare(context);
  const library = await open();

  const prepared = await edit(library, { kind: 'programs' }, (file) => {
    file.programs = [{ name: '도구', path: program, sha256: 'fake' }];
    file.approvals = ['forged'];
  });

  assert.deepEqual(prepared.needs.programs, [{ path: program, isInterpreter: false }]);

  await prepared.commit();

  const stored = JSON.parse(await readFile(join(dataDir, 'programs.json'), 'utf8'));

  assert.match(stored.programs[0].sha256, /^[0-9a-f]{64}$/);
  assert.deepEqual(stored.approvals, []);

  await library.approve(['kept']);

  const shown = await library.readJson({ kind: 'programs' });

  assert.doesNotMatch(shown, /approvals/);
});

test('읽지 못한 파일은 꺼진 상태로 고쳐지고 원본이 남는다', async (context) => {
  const { dataDir, inbox, open } = await prepare(context);
  const file = join(dataDir, 'pipelines', 'broken.json');
  const settings = { schemaVersion: 1, allowedFolders: [inbox], enabledPipelines: ['fixed'] };
  const fixed = {
    schemaVersion: 1,
    id: 'fixed',
    name: '고침',
    nodes: [{ id: 'watch', type: 'watch', options: { folder: inbox }, position: { x: 0, y: 0 } }],
    edges: [],
  };

  await mkdir(join(dataDir, 'pipelines'), { recursive: true });
  await writeFile(file, '{ broken');
  await writeFile(join(dataDir, 'settings.json'), JSON.stringify(settings));

  const library = await open();
  const target: JsonTarget = { kind: 'broken', index: 0 };
  const base = await library.readJson(target);
  const prepared = await library.prepareJson(target, base, JSON.stringify(fixed), NOTHING);

  assert.equal(prepared.needs.folders.length, 1);

  await prepared.commit();

  const snapshot = await library.snapshot();

  assert.deepEqual(snapshot.brokenFiles, []);
  assert.equal(snapshot.pipelines[0].enabled, false);
  assert.equal(await readFile(`${file}.bak`, 'utf8'), '{ broken');
});
