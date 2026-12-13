import { rename } from 'node:fs/promises';
import { numberedPath, reserve } from './reserve.ts';
import { codeOf, retry } from './retry.ts';
import { check, discard, moveAcrossVolumes } from './transfer.ts';
import type { Candidate } from './types.ts';

export async function moveFile(
  source: string,
  target: string | Candidate,
  allowedDirs: readonly string[],
): Promise<string> {
  const candidate: Candidate =
    typeof target === 'string' ? (number) => numberedPath(target, number) : target;

  await check(source, candidate(0), allowedDirs);

  const { path, isSource } = await reserve(candidate, source);

  if (isSource) {
    await retry(() => rename(source, path));

    return path;
  }

  try {
    await retry(() => rename(source, path));

    return path;
  } catch (error) {
    if (codeOf(error) !== 'EXDEV') {
      await discard(path);

      throw error;
    }
  }

  await moveAcrossVolumes(source, path);

  return path;
}
