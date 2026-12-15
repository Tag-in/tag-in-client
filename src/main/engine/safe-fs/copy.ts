import { numberedPath, reserve } from './reserve.ts';
import { announce, check, copyInto } from './transfer.ts';
import type { Candidate, OnPlace } from './types.ts';

export async function copyFile(
  source: string,
  target: string | Candidate,
  allowedDirs: readonly string[],
  onPlace?: OnPlace,
): Promise<string> {
  const candidate: Candidate =
    typeof target === 'string' ? (number) => numberedPath(target, number) : target;

  await check(source, candidate(0), allowedDirs);

  const { path } = await reserve(candidate);

  await announce(path, onPlace);
  await copyInto(source, path);

  return path;
}
