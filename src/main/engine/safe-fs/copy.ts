import { reserve } from './reserve.ts';
import { check, copyInto } from './transfer.ts';

export async function copyFile(
  source: string,
  target: string,
  allowedDirs: readonly string[],
): Promise<string> {
  await check(source, target, allowedDirs);

  const { path } = await reserve(target);

  await copyInto(source, path);

  return path;
}
