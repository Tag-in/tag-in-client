import { randomUUID } from 'node:crypto';
import { lstat, open, utimes } from 'node:fs/promises';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { retry } from './retry.ts';
import { discard } from './transfer.ts';
import type { ReadContent } from './types.ts';

export async function writeNew(path: string, read: ReadContent): Promise<void> {
  const handle = await retry(() => open(path, 'wx'));

  try {
    const content = await read();

    await pipeline(content, handle.createWriteStream());
  } catch (error) {
    await handle.close().catch(() => undefined);
    await discard(path);

    throw error;
  }
}

export async function writeTemporary(directory: string, read: ReadContent): Promise<string> {
  const path = join(directory, `.tag-in-${randomUUID()}.part`);

  await writeNew(path, read);

  return path;
}

export async function keepTimes(source: string, target: string): Promise<void> {
  const { atime, mtime } = await lstat(source);

  await utimes(target, atime, mtime);
}
