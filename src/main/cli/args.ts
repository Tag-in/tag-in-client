import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import type { CliOptions } from './types.ts';

const USAGE =
  '사용법: node src/main/cli/main.ts <pipeline.json> --allow <폴더> [--allow <폴더>...] --db <로그 파일>';

export function parseCliArgs(args: string[]): CliOptions {
  const { positionals, values } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      allow: { type: 'string', multiple: true },
      db: { type: 'string' },
    },
  });
  const [pipelinePath, ...rest] = positionals;
  const { allow, db } = values;

  if (!pipelinePath || rest.length > 0 || !allow || !db) {
    throw new Error(USAGE);
  }

  return {
    pipelinePath: resolve(pipelinePath),
    allowedDirs: allow.map((folder) => resolve(folder)),
    databasePath: resolve(db),
  };
}
