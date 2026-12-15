import { basename } from 'node:path';
import { watchScope } from '../../shared/pipeline/index.ts';
import type { Library } from '../engine/library/index.ts';
import { collectFiles, type SkippedPath } from '../engine/manual/index.ts';
import { authorizeCommands } from '../engine/runner/index.ts';
import { accessGuide } from '../engine/safe-fs/index.ts';
import { confirmAddFolders } from './dialogs.ts';
import type { Monitoring } from './monitoring.ts';

const SHOWN_LIMIT = 3;

function describe(skipped: readonly SkippedPath[]): string {
  const shown = skipped.slice(0, SHOWN_LIMIT);
  const reasons = shown.map(({ path, reason }) => `${basename(path)}(${reason})`);
  const rest = skipped.length - shown.length;
  const suffix = rest > 0 ? ` 외 ${rest}개` : '';

  return `${skipped.length}개는 실행하지 않았습니다: ${reasons.join(', ')}${suffix}`;
}

async function assertRunnable(library: Library, pipelineId: string): Promise<void> {
  const { pipelines } = await library.snapshot();
  const summary = pipelines.find((pipeline) => pipeline.id === pipelineId);

  if (summary === undefined) {
    throw new Error('없는 파이프라인입니다');
  }

  if (summary.nodeTypes.includes('function')) {
    throw new Error('함수 파이프라인은 호출 노드로만 실행할 수 있습니다');
  }

  if (summary.deniedFolders.length > 0) {
    const denied = summary.deniedFolders.join(', ');

    throw new Error(`폴더를 읽을 권한이 없습니다: ${denied}. ${accessGuide()}`);
  }

  if (summary.missingFolders.length > 0) {
    throw new Error(`폴더가 없거나 허용 폴더가 아닙니다: ${summary.missingFolders.join(', ')}`);
  }

  await authorizeCommands(await library.read(pipelineId), library);
}

export async function runManually(
  library: Library,
  monitoring: Monitoring,
  pipelineId: string,
  paths: readonly string[],
): Promise<void> {
  const monitor = monitoring.runs();

  await assertRunnable(library, pipelineId);

  let { allowedFolders } = await library.active();
  const scope = watchScope(await library.read(pipelineId));
  let collected = await collectFiles(paths, allowedFolders, scope);

  const { outsideFolders } = collected;

  if (outsideFolders.length > 0) {
    const isConfirmed = await confirmAddFolders(outsideFolders);

    if (isConfirmed) {
      for (const folder of outsideFolders) {
        await library.addFolder(folder);
      }

      await monitoring.sync();

      ({ allowedFolders } = await library.active());
      collected = await collectFiles(paths, allowedFolders, scope);
    }
  }

  const pipeline = await library.read(pipelineId);

  await monitor.run(pipeline, collected.files);

  const outside = collected.outsideFolders.map((path) => ({ path, reason: '허용 폴더 밖' }));
  const skipped = [...collected.skipped, ...outside];

  if (skipped.length > 0) {
    throw new Error(describe(skipped));
  }
}
