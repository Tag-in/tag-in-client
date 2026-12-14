import { assertAllowed } from '../path-check/index.ts';
import {
  createFolder,
  fillFolder,
  prepareDirectory,
  removeCreated,
  type OnPlace,
} from '../safe-fs/index.ts';
import type { ActionResult, TransferOptions } from './types.ts';
import { openArchive } from './zip-entries.ts';
import { planUnzip } from './zip.ts';

export async function executeUnzip(
  source: string,
  options: TransferOptions,
  allowedDirs: readonly string[],
  onPlace?: OnPlace,
): Promise<ActionResult> {
  const target = await planUnzip(source, options);

  await assertAllowed(source, allowedDirs);

  const archive = await openArchive(source);

  try {
    await prepareDirectory(source, target, options.folder, allowedDirs);

    const folder = await createFolder(target);

    try {
      await onPlace?.(folder);
    } catch (error) {
      await removeCreated([], [folder]);

      throw error;
    }

    await fillFolder(folder, archive.items);

    return { operation: 'unzip', from: source, to: folder };
  } finally {
    archive.close();
  }
}
