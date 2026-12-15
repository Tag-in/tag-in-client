import { assertAllowed } from '../path-check/index.ts';
import {
  createFolder,
  fillFolder,
  prepareDirectory,
  removeCreated,
  type OnPlace,
} from '../safe-fs/index.ts';
import type { ActionResult, ArchiveOptions } from './types.ts';
import { openArchive } from './zip-entries.ts';
import { planUnzip, zipPassword } from './zip.ts';

export async function executeUnzip(
  source: string,
  options: ArchiveOptions,
  allowedDirs: readonly string[],
  onPlace?: OnPlace,
): Promise<ActionResult> {
  const target = await planUnzip(source, options);

  await assertAllowed(source, allowedDirs);

  const password = await zipPassword(options.password);
  const archive = await openArchive(source, password);

  try {
    await prepareDirectory(source, target, options.folder, allowedDirs);

    const folder = await createFolder(target);

    try {
      await onPlace?.(folder);
    } catch (error) {
      await removeCreated([], [folder]);

      throw error;
    }

    const files = await fillFolder(folder, archive.items);

    return { operation: 'unzip', from: source, to: folder, files };
  } finally {
    await archive.close();
  }
}
