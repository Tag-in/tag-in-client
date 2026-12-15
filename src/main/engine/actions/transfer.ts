import { basename, join } from 'node:path';
import { copyFile, moveFile, prepareDirectory, type OnPlace } from '../safe-fs/index.ts';
import { fileValues, render } from '../template/index.ts';
import { cleanName } from './clean-name.ts';
import type { ActionResult, TransferOptions } from './types.ts';

export async function planTransfer(
  source: string,
  options: TransferOptions,
  statPath = source,
): Promise<string> {
  const { folder, subfolder = '' } = options;
  const values = { ...(await fileValues(source, statPath)), counter: '' };

  const segments = subfolder.split(/[\\/]/).filter((segment) => segment !== '.');
  const rendered = segments.map((segment) => render(segment, values, '하위 폴더'));
  const names = rendered.filter((name) => name !== '');
  const cleanedNames = names.map((name) => cleanName(name, ''));

  return join(folder, ...cleanedNames, basename(source));
}

async function executeTransfer(
  operation: 'move' | 'copy',
  source: string,
  options: TransferOptions,
  allowedDirs: readonly string[],
  onPlace?: OnPlace,
): Promise<ActionResult> {
  const target = await planTransfer(source, options);

  await prepareDirectory(source, target, options.folder, allowedDirs);

  const transfer = operation === 'move' ? moveFile : copyFile;
  const path = await transfer(source, target, allowedDirs, onPlace);

  return { operation, from: source, to: path };
}

export async function executeMove(
  source: string,
  options: TransferOptions,
  allowedDirs: readonly string[],
  onPlace?: OnPlace,
): Promise<ActionResult> {
  return executeTransfer('move', source, options, allowedDirs, onPlace);
}

export async function executeCopy(
  source: string,
  options: TransferOptions,
  allowedDirs: readonly string[],
  onPlace?: OnPlace,
): Promise<ActionResult> {
  return executeTransfer('copy', source, options, allowedDirs, onPlace);
}
