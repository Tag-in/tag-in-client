import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, readFile, rm, unlink, writeFile, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { openLibrary } from '../src/main/engine/library/index.ts';
import { DEFAULT_LAYOUT } from '../src/shared/dashboard/index.ts';
import { DEFAULT_RUNTIME } from '../src/shared/runtime/index.ts';

async function prepare(context: TestContext) {
  const root = await mkdtemp(join(tmpdir(), 'library-'));
  const dataDir = join(root, 'data');
  const inbox = join(root, 'inbox');
  const trashed: string[] = [];

  await mkdir(inbox);
  context.after(() => rm(root, { recursive: true, force: true }));

  const open = () =>
    openLibrary({
      dataDir,
      trash: async (path) => {
        trashed.push(path);
        await unlink(path);
      },
    });

  return { root, dataDir, inbox, trashed, open };
}

test('목록, 켜짐 상태, 허용 폴더가 다시 열어도 남는다', async (context) => {
  const { inbox, open } = await prepare(context);
  const library = await open();

  await library.create('정리', inbox);
  await library.addFolder(inbox);

  const [created] = (await library.snapshot()).pipelines;

  await library.setEnabled(created.id, true);

  const reopened = await open();
  const snapshot = await reopened.snapshot();

  assert.deepEqual(snapshot.allowedFolders, [inbox]);
  assert.deepEqual(snapshot.pipelines, [
    {
      id: created.id,
      name: '정리',
      watchFolder: inbox,
      enabled: true,
      nodeTypes: ['watch'],
      missingFolders: [],
      deniedFolders: [],
      unallowedFolders: [],
    },
  ]);
});

test('허용 폴더마다 상태와 사용하는 파이프라인 수를 알려 준다', async (context) => {
  const { root, inbox, open } = await prepare(context);
  const library = await open();
  const gone = join(root, 'gone');
  const unused = join(root, 'unused');

  await mkdir(unused);
  await mkdir(gone);
  await library.create('정리', inbox);
  await library.addFolder(inbox);
  await library.addFolder(gone);
  await library.addFolder(unused);
  await rmdir(gone);

  const snapshot = await library.snapshot();

  assert.deepEqual(snapshot.missingAllowedFolders, [gone]);
  assert.deepEqual(snapshot.folderUses, { [inbox]: 1, [gone]: 0, [unused]: 0 });
});

test('허용 폴더 밖의 폴더를 쓰면 켜지지 않는다', async (context) => {
  const { inbox, open } = await prepare(context);
  const library = await open();

  await library.create('정리', inbox);

  const [created] = (await library.snapshot()).pipelines;

  assert.deepEqual(created.missingFolders, [inbox]);
  await assert.rejects(library.setEnabled(created.id, true), /허용 폴더/);
  assert.equal((await library.snapshot()).pipelines[0].enabled, false);
});

test('복제본은 꺼져 있고 삭제하면 휴지통 함수를 거친다', async (context) => {
  const { inbox, trashed, open } = await prepare(context);
  const library = await open();

  await library.create('정리', inbox);
  await library.addFolder(inbox);

  const [original] = (await library.snapshot()).pipelines;

  await library.setEnabled(original.id, true);
  await library.duplicate(original.id);

  const [, copy] = (await library.snapshot()).pipelines;

  assert.equal(copy.name, '정리 복사본');
  assert.equal(copy.enabled, false);

  await library.remove(original.id);

  const snapshot = await (await open()).snapshot();

  assert.equal(trashed.length, 1);
  assert.deepEqual(
    snapshot.pipelines.map((pipeline) => pipeline.id),
    [copy.id],
  );
});

test('저장하다 남은 임시 파일은 무시하고 기존 파일을 읽는다', async (context) => {
  const { dataDir, inbox, open } = await prepare(context);
  const library = await open();

  await library.create('정리', inbox);
  await library.addFolder(inbox);
  await writeFile(join(dataDir, 'settings.json.tmp'), '{"schema');
  await writeFile(join(dataDir, 'pipelines', 'half.json.tmp'), '{"schema');

  const snapshot = await (await open()).snapshot();

  assert.equal(snapshot.pipelines.length, 1);
  assert.deepEqual(snapshot.brokenFiles, []);
  assert.equal(snapshot.settingsError, undefined);
});

test('깨진 파이프라인 파일은 알리고 그대로 둔다', async (context) => {
  const { dataDir, open } = await prepare(context);
  const folder = join(dataDir, 'pipelines');
  const broken = join(folder, 'broken.json');

  await mkdir(folder, { recursive: true });
  await writeFile(broken, '{');

  const snapshot = await (await open()).snapshot();

  assert.equal(snapshot.brokenFiles[0].file, broken);
  assert.deepEqual(await readdir(folder), ['broken.json']);
});

test('설정 파일이 깨졌으면 덮어쓰지 않는다', async (context) => {
  const { dataDir, inbox, open } = await prepare(context);
  const settings = join(dataDir, 'settings.json');

  await mkdir(dataDir, { recursive: true });
  await writeFile(settings, '{');

  const library = await open();

  await assert.rejects(library.addFolder(inbox), /설정 파일/);
  assert.equal(await readFile(settings, 'utf8'), '{');
});

test('저장은 고른 폴더만 받고 다시 열어도 남는다', async (context) => {
  const { root, inbox, open } = await prepare(context);
  const outbox = join(root, 'outbox');
  const library = await open();

  await mkdir(outbox);
  await library.create('정리', inbox);

  const [created] = (await library.snapshot()).pipelines;
  const pipeline = await library.read(created.id);
  const position = { x: 200, y: 0 };
  const move = { id: 'move-1', type: 'move', options: { folder: outbox }, position };
  const changed = {
    ...pipeline,
    nodes: [...pipeline.nodes, move],
    edges: [{ from: 'watch', fromPort: 'out', to: 'move-1' }],
  };

  await assert.rejects(library.save(changed, new Set()), /고른 폴더가 아닙니다/);
  await assert.rejects(library.save({ ...changed, edges: [] }, new Set([outbox])), /닿지 않는/);
  await assert.rejects(library.save({ ...changed, id: 'other' }, new Set([outbox])), /없는/);
  await library.save(changed, new Set([outbox]));

  const reopened = await open();

  assert.deepEqual(await reopened.read(created.id), changed);
  await reopened.save(changed, new Set());
});

test('저장했던 폴더로 되돌려 다시 저장할 수 있다', async (context) => {
  const { root, inbox, open } = await prepare(context);
  const outbox = join(root, 'outbox');
  const library = await open();

  await mkdir(outbox);
  await library.create('정리', inbox);

  const [created] = (await library.snapshot()).pipelines;
  const original = await library.read(created.id);
  const nodes = original.nodes.map((node) => ({ ...node, options: { folder: outbox } }));

  await library.save({ ...original, nodes }, new Set([outbox]));
  await library.save(original, new Set());
  await library.save({ ...original, nodes }, new Set());

  assert.deepEqual((await library.read(created.id)).nodes, nodes);
});

test('허용 해제의 영향은 감시가 멈추는 켜진 파이프라인만 센다', async (context) => {
  const { root, inbox, open } = await prepare(context);
  const outbox = join(root, 'outbox');
  const library = await open();

  await mkdir(outbox);
  await library.create('감시만', inbox);
  await library.create('꺼짐', inbox);
  await library.create('대상 있음', inbox);
  await library.addFolder(inbox);
  await library.addFolder(outbox);

  const { pipelines } = await library.snapshot();
  const idOf = (name: string) => pipelines.find((pipeline) => pipeline.name === name)!.id;
  const pipeline = await library.read(idOf('대상 있음'));
  const position = { x: 200, y: 0 };
  const move = { id: 'move-1', type: 'move', options: { folder: outbox }, position };
  const changed = {
    ...pipeline,
    nodes: [...pipeline.nodes, move],
    edges: [{ from: 'watch', fromPort: 'out', to: 'move-1' }],
  };

  await library.save(changed, new Set([outbox]));
  await library.setEnabled(idOf('감시만'), true);
  await library.setEnabled(idOf('대상 있음'), true);

  assert.deepEqual(await library.stoppedByRemoving(outbox), ['대상 있음']);
  assert.deepEqual((await library.stoppedByRemoving(inbox)).sort(), ['감시만', '대상 있음']);

  await library.addFolder(root);

  assert.deepEqual(await library.stoppedByRemoving(inbox), []);
  assert.deepEqual(await library.stoppedByRemoving(outbox), []);
});

test('이름 변경은 다듬어 저장하고 켜짐 상태를 잇는다', async (context) => {
  const { inbox, open } = await prepare(context);
  const library = await open();
  const longName = '가'.repeat(100);

  await library.create(longName, inbox);
  await library.addFolder(inbox);

  const [original] = (await library.snapshot()).pipelines;

  await library.duplicate(original.id);

  const { pipelines } = await library.snapshot();
  const copy = pipelines.find((pipeline) => pipeline.id !== original.id)!;

  await library.save(await library.read(copy.id), new Set());
  await library.setEnabled(original.id, true);

  const pipeline = await library.read(original.id);

  await assert.rejects(library.save({ ...pipeline, name: '  ' }, new Set()), /이름을 입력/);
  await assert.rejects(library.save({ ...pipeline, name: '나'.repeat(101) }, new Set()), /100자/);
  await library.save({ ...pipeline, name: '  새 이름  ' }, new Set());

  const snapshot = await (await open()).snapshot();
  const renamed = snapshot.pipelines.find((candidate) => candidate.id === original.id)!;

  assert.equal(renamed.name, '새 이름');
  assert.equal(renamed.enabled, true);
});

test('화면 설정은 다시 열어도 남고 창 크기는 기억을 켠 때만 저장한다', async (context) => {
  const { open } = await prepare(context);
  const library = await open();

  await library.saveWindowSize({ width: 1000, height: 700 });
  assert.equal(library.windowSize(), undefined);

  await library.changePreferences({ theme: 'dark', rememberWindowSize: true });
  await library.changePreferences({ startView: 'history' });
  await library.changePreferences({
    dashboard: [
      { id: 'recent', size: 'medium', hidden: false },
      { id: 'metrics', size: 'small', hidden: true },
      { id: 'removed-card', size: 'wide', hidden: false },
    ],
  });
  await library.changePreferences({ theme: 'dark' });
  await library.changePreferences({ introSeen: true });
  await library.saveWindowSize({ width: 1000, height: 700 });

  const reopened = await open();
  const snapshot = await reopened.snapshot();

  const { dashboard, execution, ...rest } = snapshot.preferences;

  assert.deepEqual(rest, {
    theme: 'dark',
    startView: 'history',
    rememberWindowSize: true,
    introSeen: true,
  });
  assert.deepEqual(execution, DEFAULT_RUNTIME);
  assert.deepEqual(dashboard.slice(0, 3), [
    { id: 'recent', size: 'medium', hidden: false },
    { id: 'metrics', size: 'wide', hidden: true },
    { id: 'trend', size: 'wide', hidden: false },
  ]);
  assert.equal(dashboard.length, DEFAULT_LAYOUT.length);
  assert.deepEqual(reopened.windowSize(), { width: 1000, height: 700 });
  await assert.rejects(reopened.saveWindowSize({ width: 10, height: 700 }));
});

test('깨진 화면 설정 파일은 기본값으로 열고 덮어쓰지 않는다', async (context) => {
  const { dataDir, open } = await prepare(context);
  const path = join(dataDir, 'preferences.json');

  await mkdir(dataDir, { recursive: true });
  await writeFile(path, '{ "schemaVersion": 1, "theme": "purple" }');

  const library = await open();
  const snapshot = await library.snapshot();

  assert.equal(snapshot.preferences.theme, 'system');
  assert.match(snapshot.preferencesError ?? '', /preferences\.json/);
  await assert.rejects(library.changePreferences({ theme: 'dark' }), /화면 설정 파일/);
  assert.equal(await readFile(path, 'utf8'), '{ "schemaVersion": 1, "theme": "purple" }');
});

test('설정 필요 원인을 허용 안 됨과 폴더 없음으로 나눈다', async (context) => {
  const { root, inbox, open } = await prepare(context);
  const library = await open();
  const gone = join(root, 'gone');

  await mkdir(gone);
  await library.create('허용 안 됨', inbox);
  await library.create('없는 폴더', gone);
  await rmdir(gone);

  const { pipelines } = await library.snapshot();
  const unallowed = pipelines.find(({ name }) => name === '허용 안 됨');
  const missing = pipelines.find(({ name }) => name === '없는 폴더');

  assert.deepEqual(unallowed?.unallowedFolders, [inbox]);
  assert.deepEqual(missing?.unallowedFolders, []);
  assert.deepEqual(missing?.missingFolders, [gone]);
});

test('자동 생성할 이동 대상만 없어도 허용 폴더 안이면 감시를 켤 수 있다', async (context) => {
  const { root, inbox, open } = await prepare(context);
  const library = await open();
  const folder = join(root, 'backup');

  await mkdir(folder);
  await library.create('백업', inbox);
  await library.addFolder(root);

  const snapshot = await library.snapshot();
  const { id } = snapshot.pipelines[0];
  const pipeline = await library.read(id);
  const move = {
    id: 'move',
    type: 'move',
    options: { folder, createFolder: true },
    position: { x: 200, y: 0 },
  };

  await library.save(
    {
      ...pipeline,
      nodes: [...pipeline.nodes, move],
      edges: [{ from: 'watch', fromPort: 'out', to: 'move' }],
    },
    new Set([folder]),
  );
  await rmdir(folder);
  await library.setEnabled(id, true);

  const active = await library.active();

  assert.equal(active.pipelines.length, 1);
  await assert.rejects(readdir(folder), { code: 'ENOENT' });
});
