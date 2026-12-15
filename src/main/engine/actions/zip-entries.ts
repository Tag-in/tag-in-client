import { join } from 'node:path';
import type { FileHandle } from 'node:fs/promises';
import { Readable } from 'node:stream';
import {
  ERR_UNSAFE_FILENAME,
  ERR_INVALID_PASSWORD,
  Reader,
  ZipReader,
  type Entry,
  type FileEntry,
} from '@zip.js/zip.js';
import { currentRuntime } from '../runtime/index.ts';
import { numberedFolder, numberedPath, openRead, type FolderItem } from '../safe-fs/index.ts';
import { cleanName } from './clean-name.ts';

const GIGABYTE = 1024 ** 3;

const UTF8_FLAG = 0x800;
const MAC_METADATA_FOLDER = '__MACOSX';
const FILE_TYPE_MASK = 0o170000;
const FOLDER_TYPE = 0o040000;
const ALLOWED_TYPES = [0, 0o100000, FOLDER_TYPE];
const ABSOLUTE_NAME = /^([\\/]|[A-Za-z]:)/;

export interface Archive {
  items: FolderItem[];
  close(): Promise<void>;
}

function decodeName(bytes: Uint8Array, flags: number): string {
  if (flags & UTF8_FLAG) {
    return new TextDecoder().decode(bytes);
  }

  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('euc-kr').decode(bytes);
  }
}

function safeSegments(name: string): string[] {
  const segments = name.split(/[\\/]/);

  if (ABSOLUTE_NAME.test(name) || segments.includes('..')) {
    throw new Error(`ZIP에 허용하지 않는 경로가 있습니다: ${name}`);
  }

  const named = segments.filter((segment) => segment !== '' && segment !== '.');

  return named.map((segment) => cleanName(segment, ''));
}

function createNamer(): (segments: readonly string[], isFolder: boolean) => string {
  const taken = new Set<string>();
  const folders = new Map<string, string>();

  function claim(parent: string, name: string, isFolder: boolean): string {
    for (let number = 0; ; number++) {
      const numbered = isFolder ? numberedFolder(name, number) : numberedPath(name, number);
      const path = join(parent, numbered);
      const key = path.normalize('NFC').toLowerCase();

      if (!taken.has(key)) {
        taken.add(key);

        return path;
      }
    }
  }

  return (segments, isFolder) => {
    const folderCount = isFolder ? segments.length : segments.length - 1;
    let parent = '';

    for (let index = 0; index < folderCount; index++) {
      const original = segments.slice(0, index + 1).join('/');
      const folder = folders.get(original) ?? claim(parent, segments[index], true);

      folders.set(original, folder);
      parent = folder;
    }

    if (isFolder) {
      return parent;
    }

    return claim(parent, segments[segments.length - 1], false);
  };
}

class ArchiveReader extends Reader<FileHandle> {
  private handle: FileHandle;

  constructor(handle: FileHandle, size: number) {
    super(handle);

    this.handle = handle;
    this.size = size;
  }

  async readUint8Array(index: number, length: number): Promise<Uint8Array> {
    const buffer = Buffer.alloc(length);
    const { bytesRead } = await this.handle.read(buffer, 0, length, index);

    return buffer.subarray(0, bytesRead);
  }
}

async function readContent(entry: FileEntry, password?: string): Promise<Readable> {
  let remaining = entry.uncompressedSize;
  const stream = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      remaining -= chunk.length;

      if (remaining < 0) {
        throw new Error('ZIP 항목 크기가 기록과 다릅니다');
      }

      controller.enqueue(chunk);
    },
    flush() {
      if (remaining !== 0) {
        throw new Error('ZIP 항목 크기가 기록과 다릅니다');
      }
    },
  });
  const output = Readable.fromWeb(stream.readable);

  void entry.getData(stream.writable, { password, checkSignature: true }).catch((error: Error) => {
    if (error.message === ERR_INVALID_PASSWORD) {
      output.destroy(new Error('ZIP 비밀번호가 올바르지 않습니다'));

      return;
    }

    output.destroy(error);
  });

  return output;
}

function assertExtractable(entry: Entry, name: string, password?: string): void {
  const type = (entry.externalFileAttributes >>> 16) & FILE_TYPE_MASK;

  if (!ALLOWED_TYPES.includes(type)) {
    throw new Error(`ZIP에 링크나 특수 파일이 있습니다: ${name}`);
  }

  if (entry.encrypted && !password) {
    throw new Error(`ZIP 비밀번호가 필요합니다: ${name}`);
  }

  if (![0, 8].includes(entry.compressionMethod)) {
    throw new Error(`지원하지 않는 압축 방식입니다: ${name}`);
  }
}

async function readItems(zipFile: ZipReader<FileHandle>, password?: string): Promise<FolderItem[]> {
  const { zipEntryLimit, zipSizeLimitGb } = currentRuntime();

  let count = 0;

  const nameOf = createNamer();
  const items: FolderItem[] = [];
  let totalSize = 0;

  for await (const entry of zipFile.getEntriesGenerator()) {
    count += 1;

    if (count > zipEntryLimit) {
      throw new Error(`ZIP의 항목이 ${zipEntryLimit}개를 넘습니다`);
    }

    const name = decodeName(entry.rawFilename, entry.rawBitFlag ?? 0);
    const segments = safeSegments(name);

    assertExtractable(entry, name, password);

    totalSize += entry.uncompressedSize;

    if (totalSize > zipSizeLimitGb * GIGABYTE) {
      throw new Error(`ZIP을 푼 크기가 ${zipSizeLimitGb}GB를 넘습니다`);
    }

    if (segments.length === 0 || segments[0] === MAC_METADATA_FOLDER) {
      continue;
    }

    const type = (entry.externalFileAttributes >>> 16) & FILE_TYPE_MASK;
    const isFolder = /[\\/]$/.test(name) || type === FOLDER_TYPE;
    const path = nameOf(segments, isFolder || entry.directory);
    const open = isFolder || entry.directory ? undefined : () => readContent(entry, password);

    items.push({ path, open });
  }

  return items;
}

export async function openArchive(path: string, password?: string): Promise<Archive> {
  const handle = await openRead(path);

  try {
    const stat = await handle.stat();
    const reader = new ArchiveReader(handle, stat.size);
    const zipFile = new ZipReader(reader, { useWebWorkers: false });
    const items = await readItems(zipFile, password);

    async function close(): Promise<void> {
      try {
        await zipFile.close();
      } finally {
        await handle.close();
      }
    }

    return { items, close };
  } catch (error) {
    await handle.close();

    if (error instanceof Error && error.message === ERR_UNSAFE_FILENAME) {
      throw new Error('ZIP에 허용하지 않는 경로가 있습니다');
    }

    throw new Error(`ZIP을 읽지 못했습니다: ${path} (${(error as Error).message})`);
  }
}
