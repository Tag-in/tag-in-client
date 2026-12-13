import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import type { CliOptions } from './types.ts';

const USAGE = [
  '사용법:',
  '  node src/main/cli/main.ts <pipeline.json> --allow <폴더> [--allow <폴더>...] --db <로그 파일>',
  '  node src/main/cli/main.ts preview <pipeline.json> --allow <폴더> [--allow <폴더>...] [파일...]',
].join('\n');

export function parseCliArgs(args: string[]): CliOptions {
  const { positionals, values } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      allow: { type: 'string', multiple: true },
      db: { type: 'string' },
    },
  });
  const isPreview = positionals[0] === 'preview';
  const operands = isPreview ? positionals.slice(1) : positionals;
  const [pipelinePath, ...files] = operands;
  const { allow, db } = values;

  if (!pipelinePath || !allow) {
    throw new Error(USAGE);
  }

  const paths = {
    pipelinePath: resolve(pipelinePath),
    allowedDirs: allow.map((folder) => resolve(folder)),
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
