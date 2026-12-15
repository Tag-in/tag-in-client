import { executeRecord, type RecordOptions } from '../actions/index.ts';
import { describeFile, type RunLog } from '../run-log/index.ts';
import { canRetryFile, retryNode } from './node-retry.ts';

interface RecordStep {
  pipelineId: string;
  stepId: number;
  path: string;
  options: RecordOptions;
  allowedDirs: readonly string[];
  log: RunLog;
  retry?: unknown;
  signal?: AbortSignal;
}

export async function runRecordStep(step: RecordStep): Promise<void> {
  const { pipelineId, stepId, path, options, allowedDirs, log } = step;
  const target = await retryNode(
    step.retry,
    step.signal,
    () => executeRecord(path, options, allowedDirs),
    (error) => canRetryFile(error, undefined, options.folder),
  );
  const written = await describeFile(target);
  const file = await describeFile(path);

  if (written) {
    log.recordOutput(pipelineId, written, written);
  }

  log.finishStep(stepId, { size: file?.size ?? 0, modifiedAt: file?.modifiedAt ?? 0 });
}
