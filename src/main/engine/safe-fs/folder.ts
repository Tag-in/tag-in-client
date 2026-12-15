import { mkdir, rmdir } from 'node:fs/promises';
import { dirname, join, relative, sep } from 'node:path';
import { numberedFolder } from './reserve.ts';
import { codeOf } from './retry.ts';
import { writeNew } from './stream.ts';
import { discard } from './transfer.ts';
import type { FolderItem } from './types.ts';

export async function createFolder(target: string): Promise<string> {
  for (let number = 0; ; number++) {
    const path = numberedFolder(target, number);

    try {
      await mkdir(path);

      return path;
    } catch (error) {
      if (codeOf(error) !== 'EEXIST') {
        throw error;
      }
    }
  }
}

export async function removeCreated(
  files: readonly string[],
  folders: readonly string[],
): Promise<void> {
  for (const file of files) {
    await discard(file);
  }

  for (const folder of folders.toReversed()) {
    await rmdir(folder).catch(() => undefined);
  }
}

async function createInside(root: string, folder: string, created: Set<string>): Promise<void> {
  const segments = relative(root, folder).split(sep);
  let current = root;

  for (const segment of segments) {
    current = join(current, segment);

    if (!created.has(current)) {
      await mkdir(current);
      created.add(current);
    }
  }
}

export async function fillFolder(root: string, items: readonly FolderItem[]): Promise<string[]> {
  const files: string[] = [];
  const folders = new Set([root]);

  try {
    for (const item of items) {
      const path = join(root, item.path);
      const parent = item.open ? dirname(path) : path;

      await createInside(root, parent, folders);

      if (item.open) {
        await writeNew(path, item.open);
        files.push(path);
      }
    }
  } catch (error) {
    await removeCreated(files, [...folders]);

    throw error;
  }

  return files;
}
