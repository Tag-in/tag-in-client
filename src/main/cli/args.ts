import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import type { CliOptions } from './types.ts';

const USAGE = [
  '사용법:',
  '  node src/main/cli/main.ts <pipeline.json> --allow <폴더> [--allow <폴더>...] --db <로그 파일> [--preferences <preferences.json>]',
  '  node src/main/cli/main.ts preview <pipeline.json> --allow <폴더> [--allow <폴더>...] [--preferences <preferences.json>] [파일...]',
  '  node src/main/cli/main.ts history --db <로그 파일>',
  '  node src/main/cli/main.ts undo <실행 번호> --allow <폴더> [--allow <폴더>...] --db <로그 파일> [--preferences <preferences.json>]',
  '  node src/main/cli/main.ts retry <실행 번호> <pipeline.json> --allow <폴더> [--allow <폴더>...] --db <로그 파일> [--preferences <preferences.json>]',
].join('\n');

function parseRunId(text: string | undefined): number {
  const runId = Number(text);

  if (!Number.isSafeInteger(runId) || runId < 1) {
    throw new Error(USAGE);
  }

  return runId;
}

export function parseCliArgs(args: string[]): CliOptions {
  const { positionals, values } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      allow: { type: 'string', multiple: true },
      db: { type: 'string' },
      preferences: { type: 'string' },
    },
  });
  const { allow, db, preferences } = values;
  const preferencesPath = preferences === undefined ? undefined : resolve(preferences);

  if (positionals[0] === 'history') {
    if (positionals.length > 1 || allow || !db || preferences !== undefined) {
      throw new Error(USAGE);
    }

    return { command: 'history', databasePath: resolve(db) };
  }

  if (positionals[0] === 'undo') {
    const [, id, ...others] = positionals;
    const runId = parseRunId(id);

    if (others.length > 0 || !allow || !db) {
      throw new Error(USAGE);
    }

    const allowedDirs = allow.map((folder) => resolve(folder));

    return { command: 'undo', runId, allowedDirs, databasePath: resolve(db), preferencesPath };
  }

  if (positionals[0] === 'retry') {
    const [, id, pipelinePath, ...others] = positionals;
    const runId = parseRunId(id);

    if (!pipelinePath || others.length > 0 || !allow || !db) {
      throw new Error(USAGE);
    }

    return {
      command: 'retry',
      runId,
      pipelinePath: resolve(pipelinePath),
      allowedDirs: allow.map((folder) => resolve(folder)),
      databasePath: resolve(db),
      preferencesPath,
    };
  }

  const isPreview = positionals[0] === 'preview';
  const operands = isPreview ? positionals.slice(1) : positionals;
  const [pipelinePath, ...files] = operands;
  if (!pipelinePath || !allow) {
    throw new Error(USAGE);
  }

  const paths = {
    pipelinePath: resolve(pipelinePath),
    allowedDirs: allow.map((folder) => resolve(folder)),
    preferencesPath,
  };

  if (isPreview) {
    if (db !== undefined) {
      throw new Error(USAGE);
    }

    const sourcePaths = files.map((file) => resolve(file));

    return { command: 'preview', ...paths, sourcePaths: [...new Set(sourcePaths)] };
  }

  if (files.length > 0 || !db) {
    throw new Error(USAGE);
  }

  return { command: 'run', ...paths, databasePath: resolve(db) };
}
