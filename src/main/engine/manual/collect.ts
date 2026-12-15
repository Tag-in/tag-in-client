import type { Stats } from 'node:fs';
import { lstat } from 'node:fs/promises';
import { basename, dirname } from 'node:path';
import { assertAllowed, realpathNative } from '../path-check/index.ts';
import { isCandidate, listCandidates, TOP_ONLY, type FolderScope } from '../watcher/index.ts';
import type { Collected, SkippedPath } from './types.ts';

function skipReason(path: string, stats: Stats): string | undefined {
  if (stats.isSymbolicLink()) {
    return '링크는 실행하지 않습니다';
  }

  if (stats.isDirectory()) {
    return undefined;
  }

  if (!stats.isFile() || !isCandidate(basename(path))) {
    return '임시 파일이나 시스템 파일입니다';
  }

  return undefined;
}

export async function collectFiles(
  paths: readonly string[],
  allowedDirs: readonly string[],
  scope: FolderScope = TOP_ONLY,
): Promise<Collected> {
  const files = new Set<string>();
  const outsideFolders = new Set<string>();
  const skipped: SkippedPath[] = [];

  for (const path of paths) {
    const stats = await lstat(path).catch(() => undefined);

    if (!stats) {
      skipped.push({ path, reason: '파일이 없습니다' });

      continue;
    }

    const reason = skipReason(path, stats);

    if (reason !== undefined) {
      skipped.push({ path, reason });

      continue;
    }

    const isFolder = stats.isDirectory();
    const isAllowed = await assertAllowed(path, allowedDirs).then(
      () => true,
      () => false,
    );

    if (!isAllowed) {
      const folder = isFolder ? path : dirname(path);
      const location = await realpathNative(folder);

      outsideFolders.add(location);

      continue;
    }

    if (!isFolder) {
      files.add(path);

      continue;
    }

    const candidates = await listCandidates(path, scope);

    for (const candidate of candidates.sort()) {
      files.add(candidate);
    }
  }

  return { files: [...files], outsideFolders: [...outsideFolders], skipped };
}
