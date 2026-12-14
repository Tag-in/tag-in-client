import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { isAbsolute } from 'node:path';
import { z } from 'zod';
import type { JsonTarget } from '../../../shared/ipc/index.ts';
import { folderOptions } from '../../../shared/pipeline/index.ts';
import type { AuthorizedProgram, CommandOptions } from '../actions/index.ts';
import { realpathNative } from '../path-check/index.ts';
import { parsePipeline, type Pipeline } from '../pipeline/index.ts';
import { inspectProgram, isInterpreter, type Program } from '../program/index.ts';
import { assertDirectory, codeOf, writeAtomic } from '../safe-fs/index.ts';
import { commandsOf } from './commands.ts';
import { SETTINGS } from './load.ts';
import { summarize } from './snapshot.ts';
import { assertNewName, toText } from './text.ts';
import type { Entry, JsonNeeds, JsonPlan, LibraryAction, LibraryState, Settings } from './types.ts';

interface EditorContext {
  settingsPath: string;
  programsPath: string;
  earlierFolders: Map<string, string[]>;
  current(): LibraryState;
  dispatch(action: LibraryAction): void;
  find(id: string): Entry;
  authorize(options: CommandOptions): Promise<AuthorizedProgram>;
}

const PROGRAM_LIST = z.strictObject({
  schemaVersion: z.literal(1),
  programs: z.array(
    z.strictObject({
      id: z.string().min(1).optional(),
      name: z.string().trim().min(1).max(100),
      path: z.string().min(1),
      sha256: z.string().optional(),
    }),
  ),
  approvals: z.unknown().optional(),
});

const NO_NEEDS: JsonNeeds = { folders: [], enabled: [], programs: [] };

async function readText(path: string): Promise<string | undefined> {
  try {
    return await readFile(path, 'utf8');
  } catch (error) {
    if (codeOf(error) === 'ENOENT') {
      return undefined;
    }

    throw error;
  }
}

async function backUp(path: string): Promise<void> {
  const previous = await readText(path);

  if (previous !== undefined) {
    await writeAtomic(`${path}.bak`, previous);
  }
}

function withoutApprovals(text: string): string {
  try {
    const value = JSON.parse(text) as Record<string, unknown>;

    if (value.approvals === undefined) {
      return text;
    }

    delete value.approvals;

    return toText(value);
  } catch {
    return text;
  }
}

async function resolveFolder(written: string): Promise<{ written: string; actual: string }> {
  if (!isAbsolute(written)) {
    throw new Error(`절대 경로가 아닙니다: ${written}`);
  }

  await assertDirectory(written).catch(() => {
    throw new Error(`폴더가 없습니다: ${written}`);
  });

  const actual = await realpathNative(written);

  return { written, actual };
}

function assertUnique(values: string[], label: string): void {
  const repeated = values.find((value, index) => values.indexOf(value) !== index);

  if (repeated !== undefined) {
    throw new Error(`${label}가 겹칩니다: ${repeated}`);
  }
}

function readPipelineText(text: string): Pipeline {
  const parsed = parsePipeline(JSON.parse(text));
  const name = parsed.name.trim();

  assertNewName(name);

  return { ...parsed, name };
}

export function openJsonEditor(context: EditorContext) {
  const { settingsPath, programsPath, earlierFolders, current, dispatch } = context;

  function brokenAt(index: number): string {
    const broken = current().brokenFiles[index];

    if (broken === undefined) {
      throw new Error('없는 파일입니다');
    }

    return broken.file;
  }

  async function read(target: JsonTarget): Promise<string> {
    if (target.kind === 'pipeline') {
      const { file, pipeline } = context.find(target.id);

      return (await readText(file)) ?? toText(pipeline);
    }

    if (target.kind === 'broken') {
      return (await readText(brokenAt(target.index))) ?? '';
    }

    if (target.kind === 'settings') {
      return (await readText(settingsPath)) ?? toText(current().settings);
    }

    const empty = { schemaVersion: 1, programs: current().programs };
    const stored = (await readText(programsPath)) ?? toText(empty);

    return withoutApprovals(stored);
  }

  async function newFolders(pipeline: Pipeline, trusted: ReadonlySet<string>) {
    const unpicked = folderOptions(pipeline).filter((folder) => !trusted.has(folder));

    return Promise.all([...new Set(unpicked)].map(resolveFolder));
  }

  async function planPipeline(
    id: string,
    text: string,
    pickedFolders: ReadonlySet<string>,
  ): Promise<JsonPlan> {
    const { file, pipeline: saved } = context.find(id);
    const pipeline = readPipelineText(text);

    if (pipeline.id !== saved.id) {
      throw new Error('id는 바꿀 수 없습니다');
    }

    const known = [...(earlierFolders.get(id) ?? []), ...folderOptions(saved)];
    const trusted = new Set([...known, ...pickedFolders]);
    const folders = await newFolders(pipeline, trusted);

    async function write(): Promise<string[]> {
      await writeAtomic(file, toText(pipeline));

      earlierFolders.set(id, [...new Set(known)]);
      dispatch({ type: 'pipelineUpdated', pipeline });

      return [];
    }

    return { needs: { ...NO_NEEDS, folders }, write };
  }

  async function planBroken(
    index: number,
    text: string,
    pickedFolders: ReadonlySet<string>,
  ): Promise<JsonPlan> {
    const file = brokenAt(index);
    const pipeline = readPipelineText(text);
    const isTaken = current().entries.some((entry) => entry.pipeline.id === pipeline.id);

    if (isTaken) {
      throw new Error(`id '${pipeline.id}'를 다른 파이프라인이 쓰고 있습니다`);
    }

    const folders = await newFolders(pipeline, pickedFolders);

    async function write(): Promise<string[]> {
      const { settings, settingsError } = current();
      const isEnabled = settings.enabledPipelines.includes(pipeline.id);

      if (isEnabled && settingsError === undefined) {
        const enabledPipelines = settings.enabledPipelines.filter((id) => id !== pipeline.id);
        const next = { ...settings, enabledPipelines };

        await writeAtomic(settingsPath, toText(next));

        dispatch({ type: 'settingsSaved', settings: next });
      }

      await backUp(file);
      await writeAtomic(file, toText(pipeline));

      dispatch({ type: 'brokenFixed', entry: { file, pipeline } });

      return [];
    }

    return { needs: { ...NO_NEEDS, folders }, write };
  }

  async function assertCanEnable(id: string, settings: Settings): Promise<string> {
    const entry = context.find(id);
    const { missingFolders, name } = await summarize(entry, { ...current(), settings });

    if (missingFolders.length > 0) {
      throw new Error(`폴더가 없거나 허용 폴더가 아닙니다: ${missingFolders.join(', ')}`);
    }

    for (const options of commandsOf(entry.pipeline)) {
      await context.authorize(options);
    }

    return name;
  }

  async function planSettings(text: string): Promise<JsonPlan> {
    const parsed = SETTINGS.parse(JSON.parse(text));
    const { allowedFolders, enabledPipelines } = current().settings;
    const added = parsed.allowedFolders.filter((folder) => !allowedFolders.includes(folder));
    const folders = await Promise.all([...new Set(added)].map(resolveFolder));
    const stored = parsed.allowedFolders.map((folder) => {
      const resolved = folders.find((candidate) => candidate.written === folder);

      return resolved?.actual ?? folder;
    });
    const next: Settings = {
      schemaVersion: 1,
      allowedFolders: [...new Set(stored)],
      enabledPipelines: [...new Set(parsed.enabledPipelines)],
    };
    const enabled: string[] = [];

    for (const id of next.enabledPipelines) {
      if (!enabledPipelines.includes(id)) {
        enabled.push(await assertCanEnable(id, next));
      }
    }

    async function write(): Promise<string[]> {
      await backUp(settingsPath);
      await writeAtomic(settingsPath, toText(next));

      dispatch({ type: 'settingsSaved', settings: next });

      return enabledPipelines.filter((id) => !next.enabledPipelines.includes(id));
    }

    return { needs: { ...NO_NEEDS, folders, enabled }, write };
  }

  async function planPrograms(text: string): Promise<JsonPlan> {
    const parsed = PROGRAM_LIST.parse(JSON.parse(text));
    const registered = current().programs;
    const programs: Program[] = [];
    const added: JsonNeeds['programs'] = [];

    for (const entry of parsed.programs) {
      if (!isAbsolute(entry.path)) {
        throw new Error(`절대 경로가 아닙니다: ${entry.path}`);
      }

      const { path, sha256 } = await inspectProgram(entry.path);
      const same = registered.find((program) => program.path === path);
      const id = entry.id ?? same?.id ?? randomUUID();

      programs.push({ id, name: entry.name, path, sha256 });

      if (same === undefined) {
        added.push({ path, isInterpreter: await isInterpreter(path) });
      }
    }

    assertUnique(
      programs.map((program) => program.id),
      '프로그램 id',
    );
    assertUnique(
      programs.map((program) => program.path),
      '프로그램 경로',
    );

    async function write(): Promise<string[]> {
      const { approvals } = current();

      await backUp(programsPath);
      await writeAtomic(programsPath, toText({ schemaVersion: 1, programs, approvals }));

      dispatch({ type: 'programsSaved', programs, approvals });

      return [];
    }

    return { needs: { ...NO_NEEDS, programs: added }, write };
  }

  async function plan(
    target: JsonTarget,
    base: string,
    text: string,
    pickedFolders: ReadonlySet<string>,
  ): Promise<JsonPlan> {
    const now = await read(target);

    if (now !== base) {
      throw new Error('편집하는 사이에 다른 곳에서 바뀌었습니다. 다시 읽어 주세요');
    }

    if (target.kind === 'pipeline') {
      return planPipeline(target.id, text, pickedFolders);
    }

    if (target.kind === 'broken') {
      return planBroken(target.index, text, pickedFolders);
    }

    if (target.kind === 'settings') {
      return planSettings(text);
    }

    return planPrograms(text);
  }

  return { read, plan };
}
