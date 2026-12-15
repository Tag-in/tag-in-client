import { pathKey } from '../path-check/index.ts';
import { describeFile, type RunLog } from '../run-log/index.ts';
import { trashFile, type Trash } from '../safe-fs/index.ts';
import { canRetryFile, retryNode } from './node-retry.ts';

export const refuseTrash: Trash = async () => {
  throw new Error('휴지통을 쓸 수 없습니다');
};

interface TrashStep {
  pipelineId: string;
  stepId: number;
  path: string;
  allowedDirs: readonly string[];
  log: RunLog;
  trash: Trash;
  retry?: unknown;
  signal?: AbortSignal;
}

export async function runTrashStep(step: TrashStep): Promise<void> {
  const { pipelineId, stepId, path, allowedDirs, log, trash, retry, signal } = step;
  const source = await describeFile(path);

  if (!source) {
    throw new Error(`원본이 없습니다: ${path}`);
  }

  const key = await pathKey(path);
  const { size, modifiedAt } = source;

  log.recordOutput(pipelineId, source, { ...source, key });
  log.planStep(stepId, { size, modifiedAt });

  await retryNode(
    retry,
    signal,
    () => trashFile(path, allowedDirs, trash),
    async (error) => {
      const retryable = await canRetryFile(error);

      return retryable && (await describeFile(path).catch(() => undefined)) !== undefined;
    },
  );

  log.finishStep(stepId, { size, modifiedAt });
}
