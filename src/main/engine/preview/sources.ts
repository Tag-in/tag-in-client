import { lstat } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { assertAllowed } from '../path-check/index.ts';
import type { Pipeline } from '../pipeline/index.ts';
import { listCandidates } from '../watcher/index.ts';

export async function listSources(
  pipeline: Pipeline,
  allowedDirs: readonly string[],
): Promise<string[]> {
  const trigger = pipeline.nodes.find((node) => node.type === 'watch');
  const folder = trigger?.options.folder as string;

  await assertAllowed(folder, allowedDirs);

  const candidates = await listCandidates(folder);
  const sources: string[] = [];

  for (const candidate of candidates.sort()) {
    const { size } = await lstat(candidate);

    if (size > 0) {
      const name = basename(candidate);

      sources.push(join(folder, name));
    }
  }

  return sources;
}
