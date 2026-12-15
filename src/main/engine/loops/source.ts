import { lstat, opendir } from 'node:fs/promises';
import { join } from 'node:path';
import { COLLECTION_LIMIT, type Value } from '../../../shared/expression/index.ts';
import { assertAllowed } from '../path-check/index.ts';
import type { PipelineNode } from '../pipeline/index.ts';
import { codeOf } from '../safe-fs/index.ts';
import { evaluateForFile } from '../template/index.ts';

export interface IterationSource {
  next(): Promise<Value | undefined>;
  folder: boolean;
}

export async function hasFile(path: string): Promise<boolean> {
  try {
    const stats = await lstat(path);

    return stats.isFile();
  } catch (error) {
    if (codeOf(error) === 'ENOENT') {
      return false;
    }

    throw error;
  }
}

export async function folderFiles(
  path: string,
  allowedDirs: readonly string[],
  isStopped: () => boolean,
): Promise<string[]> {
  await assertAllowed(path, allowedDirs);

  const directory = await opendir(path);
  const files: string[] = [];

  for await (const entry of directory) {
    if (isStopped()) {
      break;
    }

    if (entry.isFile()) {
      files.push(join(path, entry.name));

      if (files.length > COLLECTION_LIMIT) {
        throw new Error(`폴더 반복에는 파일을 ${COLLECTION_LIMIT}개까지 쓸 수 있습니다`);
      }
    }
  }

  return files.sort();
}

function number(value: Value): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error('숫자 범위에는 유한한 숫자가 필요합니다');
  }

  return value;
}

export async function iterationSource(
  node: PipelineNode,
  path: string,
  statPath: string,
  listFolder: (path: string) => Promise<string[]>,
): Promise<IterationSource> {
  const { options } = node;

  if (options.source === 'folder') {
    const files = await listFolder(String(options.folder));
    const entries = files.values();

    return { folder: true, next: async () => entries.next().value };
  }

  if (options.source === 'list') {
    const list = await evaluateForFile(String(options.list), path, '목록 식', statPath);

    if (!Array.isArray(list)) {
      throw new Error('목록 반복에는 목록 값이 필요합니다');
    }

    const entries = list.values();

    return { folder: false, next: async () => entries.next().value };
  }

  const from = await evaluateForFile(String(options.from), path, '시작값', statPath);
  const to = await evaluateForFile(String(options.to), path, '끝값', statPath);
  const step = await evaluateForFile(String(options.step ?? '1'), path, '증가량', statPath);
  const start = number(from);
  const end = number(to);
  const stride = number(step);

  if (stride === 0 || start + stride === start) {
    throw new Error('숫자 범위의 증가량은 시작값을 바꿀 수 있어야 합니다');
  }

  let index = 0;

  return {
    folder: false,
    async next() {
      const value = start + stride * index;
      const within = stride > 0 ? value < end : value > end;

      if (!within) {
        return undefined;
      }

      index += 1;

      return value;
    },
  };
}
