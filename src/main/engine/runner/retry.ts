import { actionNodes, type Pipeline, type PipelineNode } from '../pipeline/index.ts';
import {
  describeFile,
  isSameContent,
  type RunLog,
  type RunRecord,
  type StepRecord,
} from '../run-log/index.ts';
import { runSteps } from './run.ts';
import type { RunResult } from './types.ts';

function findFailedRun(runId: number, pipelineId: string, log: RunLog): RunRecord {
  const run = log.findRun(runId);

  if (!run) {
    throw new Error(`없는 실행 번호입니다: ${runId}`);
  }

  if (run.status !== 'failed') {
    throw new Error(`실패한 실행만 재시도할 수 있습니다: ${runId}`);
  }

  if (run.pipelineId !== pipelineId) {
    throw new Error(`다른 파이프라인의 실행입니다: ${run.pipelineId}`);
  }

  return run;
}

function assertSameSteps(finished: readonly StepRecord[], nodes: readonly PipelineNode[]): void {
  for (const [index, step] of finished.entries()) {
    const node = nodes[index];

    if (node?.id !== step.nodeId || node.type !== step.operation) {
      throw new Error(`끝난 단계가 지금 파이프라인과 다릅니다: ${step.nodeId}`);
    }
  }
}

async function assertUnchanged(
  path: string,
  previous: StepRecord | undefined,
  planned: string | undefined,
): Promise<void> {
  const file = await describeFile(path);

  if (!file) {
    const hint = planned === undefined ? '' : ` (옮기려던 경로: ${planned})`;

    throw new Error(`파일이 없습니다: ${path}${hint}`);
  }

  if (previous && !isSameContent(file, previous)) {
    throw new Error(`파일이 바뀌었습니다: ${path}`);
  }
}

export async function retryRun(
  runId: number,
  pipeline: Pipeline,
  allowedDirs: readonly string[],
  log: RunLog,
): Promise<RunResult> {
  const snapshot = structuredClone(pipeline);
  const run = findFailedRun(runId, snapshot.id, log);
  const steps = log.stepsOf(runId);

  if (steps.some((step) => step.status === 'undone')) {
    throw new Error(`일부를 되돌린 실행은 재시도할 수 없습니다: ${runId}`);
  }

  const finished = steps.filter((step) => step.status === 'succeeded');
  const nodes = actionNodes(snapshot);

  assertSameSteps(finished, nodes);

  const previous = finished.at(-1);
  const path = previous?.to ?? run.sourcePath;
  const lastStep = steps.at(-1);
  const planned = lastStep?.status === 'failed' ? lastStep.to : undefined;

  await assertUnchanged(path, previous, planned);
  log.resumeRun(runId);

  const remaining = nodes.slice(finished.length);

  return runSteps(snapshot.id, remaining, runId, path, allowedDirs, log);
}
