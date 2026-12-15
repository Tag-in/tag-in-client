import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat } from 'node:fs/promises';
import { WATCH_DEPTH_LIMIT, type PipelineNode } from '../../../shared/pipeline/index.ts';
import { assertAllowed, pathKey } from '../path-check/index.ts';
import { listCandidates } from '../watcher/index.ts';
import { conditionOperation } from './operation.ts';
import type { Branch } from './types.ts';

export const DUPLICATE_SCAN_LIMIT = 20000;

async function hashOf(path: string): Promise<string> {
  const hash = createHash('sha256');

  for await (const chunk of createReadStream(path)) {
    hash.update(chunk);
  }

  return hash.digest('hex');
}

async function sameSizeFiles(
  target: string,
  size: number,
  folder: string,
  depth: number,
): Promise<string[]> {
  const files = await listCandidates(folder, { depth, destinations: [] });

  if (files.length > DUPLICATE_SCAN_LIMIT) {
    throw new Error(`비교할 파일이 ${DUPLICATE_SCAN_LIMIT}개를 넘습니다: ${folder}`);
  }

  const targetKey = await pathKey(target);
  const found: string[] = [];

  for (const file of files) {
    const stats = await lstat(file).catch(() => undefined);

    if (stats === undefined || stats.size !== size) {
      continue;
    }

    if ((await pathKey(file)) !== targetKey) {
      found.push(file);
    }
  }

  return found;
}

export async function hasDuplicate(
  target: string,
  folder: string,
  includeSubfolders: boolean,
): Promise<boolean> {
  const { size } = await lstat(target);
  const depth = includeSubfolders ? WATCH_DEPTH_LIMIT : 0;
  const candidates = await sameSizeFiles(target, size, folder, depth);

  if (candidates.length === 0) {
    return false;
  }

  const targetHash = await hashOf(target);

  for (const candidate of candidates) {
    const candidateHash = await hashOf(candidate).catch(() => undefined);

    if (candidateHash === targetHash) {
      return true;
    }
  }

  return false;
}

export async function chooseDuplicateBranch(
  { options }: PipelineNode,
  target: string,
  allowedDirs: readonly string[],
): Promise<Branch> {
  const folder = options.folder as string;

  await assertAllowed(folder, allowedDirs);

  const isDuplicate = await hasDuplicate(target, folder, options.subfolders === true);
  const port = isDuplicate ? 'duplicate' : 'new';

  return { port, operation: conditionOperation(port) };
}
