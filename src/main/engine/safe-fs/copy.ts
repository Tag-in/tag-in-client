import { numberedPath, reserve } from './reserve.ts';
import { announce, check, copyInto } from './transfer.ts';
import type { OnPlace } from './types.ts';

export async function copyFile(
  source: string,
  target: string,
  allowedDirs: readonly string[],
  onPlace?: OnPlace,
): Promise<string> {
  await check(source, target, allowedDirs);

  const { path } = await reserve((number) => numberedPath(target, number));

  await announce(path, onPlace);
  await copyInto(source, path);

  return path;
}
