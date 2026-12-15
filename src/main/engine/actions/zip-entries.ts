import { join } from 'node:path';
import { openPromise, type Entry, type ZipFile } from 'yauzl';
import { currentRuntime } from '../runtime/index.ts';
import { numberedFolder, numberedPath, type FolderItem } from '../safe-fs/index.ts';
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
  close(): void;
}

function decodeName(bytes: Buffer, flags: number): string {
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

function assertExtractable(entry: Entry, name: string): void {
  const type = (entry.externalFileAttributes >>> 16) & FILE_TYPE_MASK;

  if (!ALLOWED_TYPES.includes(type)) {
    throw new Error(`ZIP에 링크나 특수 파일이 있습니다: ${name}`);
  }

  if (entry.isEncrypted()) {
    throw new Error(`암호가 걸린 ZIP은 풀 수 없습니다: ${name}`);
  }

  if (!entry.canDecodeFileData()) {
    throw new Error(`지원하지 않는 압축 방식입니다: ${name}`);
  }
}

async function readItems(zipFile: ZipFile): Promise<FolderItem[]> {
  const { zipEntryLimit, zipSizeLimitGb } = currentRuntime();

  if (zipFile.entryCount > zipEntryLimit) {
    throw new Error(`ZIP의 항목이 ${zipEntryLimit}개를 넘습니다`);
  }

  const nameOf = createNamer();
  const items: FolderItem[] = [];
  let totalSize = 0;

  for await (const entry of zipFile.eachEntry()) {
    const bytes = entry.fileName as unknown as Buffer;
    const name = decodeName(bytes, entry.generalPurposeBitFlag);
    const segments = safeSegments(name);

    assertExtractable(entry, name);

    totalSize += entry.uncompressedSize;

    if (totalSize > zipSizeLimitGb * GIGABYTE) {
      throw new Error(`ZIP을 푼 크기가 ${zipSizeLimitGb}GB를 넘습니다`);
    }

    if (segments.length === 0 || segments[0] === MAC_METADATA_FOLDER) {
      continue;
    }

    const type = (entry.externalFileAttributes >>> 16) & FILE_TYPE_MASK;
    const isFolder = /[\\/]$/.test(name) || type === FOLDER_TYPE;
    const path = nameOf(segments, isFolder);
    const open = isFolder ? undefined : () => zipFile.openReadStreamPromise(entry);

    items.push({ path, open });
  }

  return items;
}

export async function openArchive(path: string): Promise<Archive> {
  const options = { lazyEntries: true, decodeStrings: false, autoClose: false };
  const zipFile = await openPromise(path, options).catch((error: Error) => {
    throw new Error(`ZIP을 읽지 못했습니다: ${path} (${error.message})`);
  });

  try {
    const items = await readItems(zipFile);

    return { items, close: () => zipFile.close() };
  } catch (error) {
    zipFile.close();

    throw error;
  }
}
