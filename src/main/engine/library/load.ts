import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { readPipeline } from '../pipeline/index.ts';
import { codeOf, explainFailure } from '../safe-fs/index.ts';
import { EMPTY_PREFERENCES, STORED_PREFERENCES } from './preferences.ts';
import type { LibraryState, Settings } from './types.ts';

export const SETTINGS = z.strictObject({
  schemaVersion: z.literal(1),
  allowedFolders: z.array(z.string()),
  enabledPipelines: z.array(z.string()),
});

const EMPTY_SETTINGS: Settings = { schemaVersion: 1, allowedFolders: [], enabledPipelines: [] };

const PROGRAMS = z.strictObject({
  schemaVersion: z.literal(1),
  programs: z.array(
    z.strictObject({ id: z.string(), name: z.string(), path: z.string(), sha256: z.string() }),
  ),
  approvals: z.array(z.string()).optional(),
});

async function loadJson<Value>(path: string, schema: z.ZodType<Value>, empty: Value) {
  try {
    const text = await readFile(path, 'utf8');
    const json: unknown = JSON.parse(text);

    return schema.parse(json);
  } catch (error) {
    if (codeOf(error) === 'ENOENT') {
      return empty;
    }

    throw error;
  }
}

async function loadPrograms(path: string) {
  const stored = await loadJson(path, PROGRAMS, { schemaVersion: 1, programs: [] });
  const { programs, approvals = [] } = stored;

  return { programs, approvals };
}

async function listPipelineFiles(folder: string): Promise<string[]> {
  try {
    const names = await readdir(folder);
    const jsonNames = names.filter((name) => name.endsWith('.json')).sort();

    return jsonNames.map((name) => join(folder, name));
  } catch (error) {
    if (codeOf(error) === 'ENOENT') {
      return [];
    }

    throw error;
  }
}

export async function loadState(
  settingsPath: string,
  pipelineFolder: string,
  programsPath: string,
  preferencesPath: string,
): Promise<LibraryState> {
  const state: LibraryState = {
    entries: [],
    brokenFiles: [],
    settings: EMPTY_SETTINGS,
    programs: [],
    approvals: [],
    preferences: EMPTY_PREFERENCES,
  };

  try {
    state.preferences = await loadJson(preferencesPath, STORED_PREFERENCES, EMPTY_PREFERENCES);
  } catch (error) {
    state.preferencesError = `${preferencesPath}: ${explainFailure(error as Error)}`;
  }

  try {
    state.settings = await loadJson(settingsPath, SETTINGS, EMPTY_SETTINGS);
  } catch (error) {
    state.settingsError = `${settingsPath}: ${explainFailure(error as Error)}`;
  }

  try {
    Object.assign(state, await loadPrograms(programsPath));
  } catch (error) {
    state.programsError = `${programsPath}: ${explainFailure(error as Error)}`;
  }

  const files = await listPipelineFiles(pipelineFolder);
  const ids = new Set<string>();

  for (const file of files) {
    try {
      const pipeline = await readPipeline(file);

      if (ids.has(pipeline.id)) {
        throw new Error(`파이프라인 id '${pipeline.id}'가 다른 파일과 겹칩니다`);
      }

      ids.add(pipeline.id);
      state.entries.push({ file, pipeline });
    } catch (error) {
      state.brokenFiles.push({ file, reason: explainFailure(error as Error) });
    }
  }

  return state;
}
