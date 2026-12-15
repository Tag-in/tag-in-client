import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path';
import {
  copyFile,
  moveFile,
  numberedPath,
  type Candidate,
  prepareDirectory,
  type OnPlace,
} from '../safe-fs/index.ts';
import { fileValues, render } from '../template/index.ts';
import { cleanName } from './clean-name.ts';
import type { ActionResult, TransferOptions } from './types.ts';

export class TransferSkipped extends Error {}

export function transferCandidate(
  target: string,
  collision: TransferOptions['collision'],
): Candidate {
  return (number) => {
    if (number > 0 && collision === 'skip') {
      throw new TransferSkipped(`같은 이름이 있어 건너뛰었습니다: ${target}`);
    }

    if (number > 0 && collision === 'error') {
      throw new Error(`같은 이름이 이미 있습니다: ${target}`);
    }

    return numberedPath(target, number);
  };
}

export function relativeFolder(root: string, source: string): string {
  const path = relative(root, dirname(source));

  if (!root || path === '..' || path.startsWith(`..${sep}`) || isAbsolute(path)) {
    throw new Error('감시 폴더 안의 파일만 상대 경로를 보존할 수 있습니다');
  }

  return path;
}

export async function planTransfer(
  source: string,
  options: TransferOptions,
  statPath = source,
  preserved = '',
): Promise<string> {
  const { folder, subfolder = '' } = options;
  const values = { ...(await fileValues(source, statPath)), counter: '' };

  const segments = subfolder.split(/[\\/]/).filter((segment) => segment !== '.');
  const rendered = segments.map((segment) => render(segment, values, '하위 폴더'));
  const names = rendered.filter((name) => name !== '');
  const cleanedNames = names.map((name) => cleanName(name, ''));

  return join(folder, ...cleanedNames, preserved, basename(source));
}

async function executeTransfer(
  operation: 'move' | 'copy',
  source: string,
  options: TransferOptions,
  allowedDirs: readonly string[],
  onPlace?: OnPlace,
  preserved = '',
): Promise<ActionResult> {
  const target = await planTransfer(source, options, source, preserved);
  const candidate = transferCandidate(target, options.collision);

  await prepareDirectory(source, target, options.folder, allowedDirs, options.createFolder);

  const transfer = operation === 'move' ? moveFile : copyFile;
  const path = await transfer(source, candidate, allowedDirs, onPlace);

  return { operation, from: source, to: path };
}

export async function executeMove(
  source: string,
  options: TransferOptions,
  allowedDirs: readonly string[],
  onPlace?: OnPlace,
  preserved = '',
): Promise<ActionResult> {
  return executeTransfer('move', source, options, allowedDirs, onPlace, preserved);
}

export async function executeCopy(
  source: string,
  options: TransferOptions,
  allowedDirs: readonly string[],
  onPlace?: OnPlace,
  preserved = '',
): Promise<ActionResult> {
  return executeTransfer('copy', source, options, allowedDirs, onPlace, preserved);
}
