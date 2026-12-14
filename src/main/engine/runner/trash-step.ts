import { pathKey } from '../path-check/index.ts';
import { describeFile, type RunLog } from '../run-log/index.ts';
import { trashFile, type Trash } from '../safe-fs/index.ts';

export const refuseTrash: Trash = async () => {
  throw new Error('휴지통을 쓸 수 없습니다');
};

export async function runTrashStep(
  pipelineId: string,
  stepId: number,
  path: string,
  allowedDirs: readonly string[],
  log: RunLog,
  trash: Trash,
): Promise<void> {
  const source = await describeFile(path);

  if (!source) {
    throw new Error(`원본이 없습니다: ${path}`);
  }

  const key = await pathKey(path);
  const { size, modifiedAt } = source;

  log.recordOutput(pipelineId, source, { ...source, key });
  log.planStep(stepId, { size, modifiedAt });

  await trashFile(path, allowedDirs, trash);

  log.finishStep(stepId, { size, modifiedAt });
}
