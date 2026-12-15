import { createReadStream } from 'node:fs';
import { Readable } from 'node:stream';
import { ZipWriter } from '@zip.js/zip.js';
import { dirname, join, parse } from 'node:path';
import type { PassThrough } from 'node:stream';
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
import type { ActionResult, ArchiveOptions, TransferOptions } from './types.ts';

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

const LEVELS = { store: 0, fast: 1, normal: 6, maximum: 9 };

type Decrypt = (encrypted: Buffer) => Promise<string>;

let decrypt: Decrypt | undefined;

export function registerZipPasswords(provider: Decrypt): void {
  decrypt = provider;
}

export async function zipPassword(token: unknown): Promise<string | undefined> {
  if (token === undefined) {
    return undefined;
  }

  if (typeof token === 'string' && token.startsWith('os:') && decrypt) {
    const encrypted = Buffer.from(token.slice(3), 'base64');
    const password = await decrypt(encrypted).catch(() => undefined);

    if (password) {
      return password;
    }
  }

  throw new Error('이 기기에서 ZIP 비밀번호를 다시 설정하세요');
}

function compress(source: string, options: ArchiveOptions, password?: string): Readable {
  const level = options.level ? LEVELS[options.level] : 6;
  const { name, ext } = parse(source);
  const entryName = cleanName(name.normalize('NFC'), ext.normalize('NFC'));

  if (password) {
    const stream = new TransformStream<Uint8Array, Uint8Array>();
    const writer = new ZipWriter(stream.writable, {
      password,
      encryptionStrength: 3,
      level,
      useCompressionStream: false,
      useWebWorkers: false,
    });
    const input = createReadStream(source);
    const output = Readable.fromWeb(stream.readable);

    async function write(): Promise<void> {
      await writer.add(entryName, Readable.toWeb(input));
      await writer.close();
    }

    void write().catch((error: Error) => {
      input.destroy();
      output.destroy(error);
    });

    return output;
  }

  const archive = new ZipFile();
  const output = archive.outputStream as PassThrough;

  archive.on('error', (error: Error) => output.destroy(error));
  archive.addFile(source, entryName, { compressionLevel: level });
  archive.end();

  return output;
}

export async function executeZip(
  source: string,
  options: ArchiveOptions,
  allowedDirs: readonly string[],
  onPlace?: OnPlace,
): Promise<ActionResult> {
  const password = await zipPassword(options.password);
  const target = await planZip(source, options);

  await prepareDirectory(source, target, options.folder, allowedDirs);

  const temporary = await writeTemporary(dirname(target), async () =>
    compress(source, options, password),
  );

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
