import { relatedPipeline } from './related-pipeline.ts';
import { readPipeline } from '../engine/pipeline/index.ts';
import { retryRun } from '../engine/runner/index.ts';
import { assertNoCommand } from './assert-no-command.ts';
import { terminalEffects } from './effects.ts';
import { openExistingLog } from './open-existing-log.ts';
import { moveToTrash } from './trash.ts';
import type { RetryOptions } from './types.ts';

export async function retryCli(options: RetryOptions): Promise<void> {
  const { runId, pipelinePath, allowedDirs, databasePath } = options;
  const pipeline = await readPipeline(pipelinePath);

  assertNoCommand(pipeline);

  const log = openExistingLog(databasePath);

  try {
    const { status, error } = await retryRun(
      runId,
      pipeline,
      allowedDirs,
      log,
      moveToTrash,
      undefined,
      { ...terminalEffects, readPipeline: relatedPipeline(pipelinePath) },
    );

    if (status === 'succeeded') {
      console.log('재시도를 마쳤습니다.');
    } else {
      console.error(`실패: ${error}`);
      process.exitCode = 1;
    }
  } finally {
    log.close();
  }
}
