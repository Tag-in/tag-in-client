import type { PipelineSummary, ProgramSummary, Snapshot } from '../../../shared/ipc/index.ts';
import {
  folderOptions,
  folderTrigger,
  functionTrigger,
  parametersOf,
} from '../../../shared/pipeline/index.ts';
import { assertAllowed, isWithin } from '../path-check/index.ts';
import type { Pipeline } from '../pipeline/index.ts';
import { isInterpreter, type Program } from '../program/index.ts';
import { accessGuide, assertDirectory, codeOf, isAccessDenied } from '../safe-fs/index.ts';
import { commandState, usesProgram } from './commands.ts';
import { resolvePreferences } from './preferences.ts';
import type { Entry, LibraryState } from './types.ts';

async function isUsable(
  folder: string,
  allowedFolders: string[],
  canCreate: boolean,
): Promise<boolean> {
  try {
    await assertAllowed(folder, allowedFolders);
    try {
      await assertDirectory(folder);
    } catch (error) {
      return canCreate && codeOf(error) === 'ENOENT';
    }

    return !(await isAccessDenied(folder));
  } catch {
    return false;
  }
}

async function deniedAmong(folders: readonly string[]): Promise<string[]> {
  const denied: string[] = [];

  for (const folder of folders) {
    if (await isAccessDenied(folder)) {
      denied.push(folder);
    }
  }

  return denied;
}

async function unallowedAmong(
  folders: readonly string[],
  allowedFolders: string[],
  denied: readonly string[],
): Promise<string[]> {
  const unallowed: string[] = [];

  for (const folder of folders) {
    if (denied.includes(folder)) {
      continue;
    }

    const exists = await assertDirectory(folder).then(
      () => true,
      () => false,
    );
    const allowed = await assertAllowed(folder, allowedFolders).then(
      () => true,
      () => false,
    );

    if (exists && !allowed) {
      unallowed.push(folder);
    }
  }

  return unallowed;
}

async function missingAmong(folders: readonly string[], denied: string[]): Promise<string[]> {
  const missing: string[] = [];

  for (const folder of folders) {
    const exists = await assertDirectory(folder).then(
      () => true,
      () => false,
    );

    if (!exists && !denied.includes(folder)) {
      missing.push(folder);
    }
  }

  return missing;
}

async function isUsedBy(folder: string, pipeline: Pipeline): Promise<boolean> {
  for (const used of folderOptions(pipeline)) {
    if (await isWithin(folder, used)) {
      return true;
    }
  }

  return false;
}

async function countFolderUses(
  folders: readonly string[],
  pipelines: readonly Pipeline[],
): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};

  for (const folder of folders) {
    const checks = pipelines.map((pipeline) => isUsedBy(folder, pipeline));
    const results = await Promise.all(checks);

    counts[folder] = results.filter(Boolean).length;
  }

  return counts;
}

export async function summarize(entry: Entry, state: LibraryState): Promise<PipelineSummary> {
  const { id, name, nodes } = entry.pipeline;
  const { allowedFolders, enabledPipelines } = state.settings;
  const folders = nodes.flatMap((node) => {
    const { folder } = node.options;

    return typeof folder === 'string' ? [folder] : [];
  });
  const watch = folderTrigger(entry.pipeline);
  const missingFolders: string[] = [];

  for (const folder of new Set(folders)) {
    const canCreate = nodes.every(
      (node) =>
        node.options.folder !== folder ||
        ((node.type === 'move' || node.type === 'copy') && node.options.createFolder === true),
    );
    const usable = await isUsable(folder, allowedFolders, canCreate);

    if (!usable) {
      missingFolders.push(folder);
    }
  }

  const deniedFolders = await deniedAmong(missingFolders);
  const unallowedFolders = await unallowedAmong(missingFolders, allowedFolders, deniedFolders);

  const blockedBy = commandState(entry.pipeline, state);
  const summary = {
    id,
    name,
    watchFolder: String(watch?.options.folder ?? ''),
    enabled: enabledPipelines.includes(id),
    nodeTypes: nodes.map((node) => node.type),
    ...(functionTrigger(entry.pipeline) === undefined
      ? {}
      : { parameters: parametersOf(entry.pipeline) }),
    missingFolders,
    deniedFolders,
    unallowedFolders,
  };

  return blockedBy === undefined ? summary : { ...summary, commandState: blockedBy };
}

export async function summarizePrograms(
  programs: readonly Program[],
  pipelines: readonly Pipeline[],
): Promise<ProgramSummary[]> {
  const summaries = programs.map(async ({ id, name, path }) => {
    const using = pipelines.filter((pipeline) => usesProgram(pipeline, id));
    const interpreter = await isInterpreter(path);

    return { id, name, path, isInterpreter: interpreter, useCount: using.length };
  });
  const listed = await Promise.all(summaries);

  return listed.sort((first, second) => first.name.localeCompare(second.name, 'ko'));
}

export async function buildSnapshot(
  state: LibraryState,
  version: number,
): Promise<Omit<Snapshot, 'queue' | 'programs'>> {
  const summaries = state.entries.map((entry) => summarize(entry, state));
  const pipelines = await Promise.all(summaries);

  pipelines.sort((first, second) => first.name.localeCompare(second.name, 'ko'));

  const { allowedFolders } = state.settings;
  const deniedFolders = await deniedAmong(allowedFolders);
  const missingAllowedFolders = await missingAmong(allowedFolders, deniedFolders);
  const saved = state.entries.map((entry) => entry.pipeline);
  const folderUses = await countFolderUses(allowedFolders, saved);

  return {
    version,
    pipelines,
    brokenFiles: state.brokenFiles,
    allowedFolders,
    deniedFolders,
    missingAllowedFolders,
    folderUses,
    accessGuide: accessGuide(),
    settingsError: state.settingsError,
    programsError: state.programsError,
    preferences: resolvePreferences(state.preferences),
    preferencesError: state.preferencesError,
  };
}
