import { lstat } from 'node:fs/promises';
import type { RunLog } from '../run-log/index.ts';
import { codeOf } from '../safe-fs/index.ts';

const MISSING_CODES = new Set(['ENOENT', 'ENOTDIR']);

export async function locateResult(runId: number, log: RunLog): Promise<string> {
  const run = log.findSummary(runId);

  if (!run) {
    throw new Error(`없는 실행 번호입니다: ${runId}`);
  }

  const { currentPath } = run;
  const steps = log.stepsOf(runId);
  const isTrashed = steps.some((step) => step.operation === 'trash' && step.status === 'succeeded');

  if (isTrashed) {
    throw new Error(
      `휴지통으로 보낸 파일은 열 수 없습니다. 휴지통에서 확인해 주세요: ${currentPath}`,
    );
  }

  try {
    await lstat(currentPath);
  } catch (error) {
    if (MISSING_CODES.has(codeOf(error) ?? '')) {
      throw new Error(
        `파일이 없습니다. 다른 곳으로 옮겼거나 지웠는지 확인해 주세요: ${currentPath}`,
      );
    }

    throw error;
  }

  return currentPath;
}
