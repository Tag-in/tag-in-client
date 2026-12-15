import { planModifiedTime } from '../actions/index.ts';
import { describeFile, type RunLog } from '../run-log/index.ts';
import { setModifiedTime } from '../safe-fs/index.ts';
import { retryNode } from './node-retry.ts';

interface DateStep {
  pipelineId: string;
  stepId: number;
  path: string;
  basis: string;
  allowedDirs: readonly string[];
  log: RunLog;
  retry?: unknown;
  signal?: AbortSignal;
}

export async function runDateStep(step: DateStep): Promise<void> {
  const { pipelineId, stepId, path, basis, allowedDirs, log } = step;
  const source = await describeFile(path);

  if (!source) {
    throw new Error(`원본이 없습니다: ${path}`);
  }

  const modifiedAt = await planModifiedTime(path, basis);
  const { size } = source;

  log.savePreviousDate(stepId, source.modifiedAt);
  log.recordOutput(pipelineId, source, { ...source, modifiedAt });
  log.planStep(stepId, { to: path, size, modifiedAt });

  await retryNode(step.retry, step.signal, () => setModifiedTime(path, modifiedAt, allowedDirs));

  log.finishStep(stepId, { to: path, size, modifiedAt });
}
