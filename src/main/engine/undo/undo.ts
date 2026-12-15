import type { RunLog } from '../run-log/index.ts';
import { explainFailure, type Trash } from '../safe-fs/index.ts';
import { undoStep, type UndoContext } from './step.ts';
import type { UndoResult } from './types.ts';

export async function undoRun(
  runId: number,
  allowedDirs: readonly string[],
  log: RunLog,
  trash: Trash,
): Promise<UndoResult> {
  const run = log.findRun(runId);

  if (!run) {
    throw new Error(`없는 실행 번호입니다: ${runId}`);
  }

  if (run.status === 'undone') {
    throw new Error(`이미 되돌린 실행입니다: ${runId}`);
  }

  const result: UndoResult = { undone: [], notices: [] };
  const context: UndoContext = { pipelineId: run.pipelineId, allowedDirs, log, trash, result };
  const stepIds = log.stepsOf(runId).map((step) => step.id);

  for (const stepId of stepIds.reverse()) {
    const step = log.stepsOf(runId).find((candidate) => candidate.id === stepId);

    if (!step || step.status === 'undone') {
      continue;
    }

    try {
      await undoStep(step, context);
    } catch (error) {
      result.error = explainFailure(error as Error);

      return result;
    }
  }

  log.markRunUndone(runId);

  return result;
}
