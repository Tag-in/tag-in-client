import { rename } from 'node:fs/promises';
import { reserve } from './reserve.ts';
import { codeOf, retry } from './retry.ts';
import { check, discard, moveAcrossVolumes } from './transfer.ts';

export async function moveFile(
  source: string,
  target: string,
  allowedDirs: readonly string[],
): Promise<string> {
  await check(source, target, allowedDirs);

  const { path, isSource } = await reserve(target, source);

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
