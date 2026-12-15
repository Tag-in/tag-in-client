import { dirname, join, parse } from 'node:path';
import type { PassThrough, Readable } from 'node:stream';
import { ZipFile } from 'yazl';
import {
  discard,
  keepTimes,
  moveFile,
  prepareDirectory,
  writeTemporary,
  type OnPlace,
} from '../safe-fs/index.ts';
import { cleanName } from './clean-name.ts';
import { planTransfer } from './transfer.ts';
import type { ActionResult, TransferOptions } from './types.ts';

async function planNamed(
  source: string,
  options: TransferOptions,
  extension: string,
  statPath: string,
): Promise<string> {
  const placed = await planTransfer(source, options, statPath);
  const { name } = parse(source);

  return join(dirname(placed), cleanName(name, extension));
}

export async function planZip(
  source: string,
  options: TransferOptions,
  statPath = source,
): Promise<string> {
  return planNamed(source, options, '.zip', statPath);
}

export async function planUnzip(
  source: string,
  options: TransferOptions,
  statPath = source,
): Promise<string> {
  return planNamed(source, options, '', statPath);
}

function compress(source: string): Readable {
  const archive = new ZipFile();
  const output = archive.outputStream as PassThrough;
  const { name, ext } = parse(source);
  const entryName = cleanName(name.normalize('NFC'), ext.normalize('NFC'));

  archive.on('error', (error: Error) => output.destroy(error));
  archive.addFile(source, entryName);
  archive.end();

  return output;
}

export async function executeZip(
  source: string,
  options: TransferOptions,
  allowedDirs: readonly string[],
  onPlace?: OnPlace,
): Promise<ActionResult> {
  const target = await planZip(source, options);

  await prepareDirectory(source, target, options.folder, allowedDirs);

  const temporary = await writeTemporary(dirname(target), async () => compress(source));

  try {
    await keepTimes(source, temporary);

    const path = await moveFile(temporary, target, allowedDirs, async (placed) => {
      await onPlace?.(placed, temporary);
    });

    return { operation: 'zip', from: source, to: path };
  } catch (error) {
    await discard(temporary);

    throw error;
  }
}
