import { rename } from 'node:fs/promises';
import { numberedPath, reserve } from './reserve.ts';
import { codeOf, retry } from './retry.ts';
import { announce, check, checkOutside, discard, moveAcrossVolumes } from './transfer.ts';
import type { Candidate, OnPlace } from './types.ts';

export async function moveFile(
  source: string,
  target: string | Candidate,
  allowedDirs: readonly string[],
  onPlace?: OnPlace,
): Promise<string> {
  const candidate: Candidate =
    typeof target === 'string' ? (number) => numberedPath(target, number) : target;

  await check(source, candidate(0), allowedDirs);

  return relocate(source, candidate, onPlace);
}

export async function placeFile(
  source: string,
  candidate: Candidate,
  allowedDirs: readonly string[],
  onPlace?: OnPlace,
): Promise<string> {
  await checkOutside(source, candidate(0), allowedDirs);

  return relocate(source, candidate, onPlace);
}

async function relocate(source: string, candidate: Candidate, onPlace?: OnPlace): Promise<string> {
  const { path, isSource } = await reserve(candidate, source);

  if (isSource) {
    await onPlace?.(path);
    await retry(() => rename(source, path));

    return path;
  }

  await announce(path, onPlace);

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
