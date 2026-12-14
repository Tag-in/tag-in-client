import { lstat } from 'node:fs/promises';
import { pathKey } from '../path-check/index.ts';
import { actionNodes, type Pipeline, type PipelineNode } from '../pipeline/index.ts';
import { describeFile, type RunLog } from '../run-log/index.ts';
import { executeNode } from './action.ts';
import { RunLimitError } from './run-limit-error.ts';
import type { RunResult } from './types.ts';

const RUN_LIMIT = 1000;
const RUN_WINDOW_MS = 10 * 60 * 1000;

function assertWithinLimit(pipelineId: string, log: RunLog): void {
  const since = new Date(Date.now() - RUN_WINDOW_MS);

  if (log.countRunsSince(pipelineId, since) >= RUN_LIMIT) {
    throw new RunLimitError(`10분에 ${RUN_LIMIT}회를 넘어 실행하지 않습니다: ${pipelineId}`);
  }
}

async function recordPlacement(
  pipelineId: string,
  stepId: number,
  from: string,
  to: string,
  log: RunLog,
): Promise<void> {
  const source = await describeFile(from);

  if (!source) {
    throw new Error(`원본이 없습니다: ${from}`);
  }

  const key = await pathKey(to);

  const { size, modifiedAt } = source;

  log.recordOutput(pipelineId, source, { ...source, key });
  log.planStep(stepId, { to, size, modifiedAt });
}

export async function runPipeline(
  pipeline: Pipeline,
  sourcePath: string,
  allowedDirs: readonly string[],
  log: RunLog,
): Promise<RunResult> {
  const snapshot = structuredClone(pipeline);

  assertWithinLimit(snapshot.id, log);

  const source = await describeFile(sourcePath).catch(() => undefined);
  const runId = log.startRun(snapshot.id, sourcePath, source);
  const nodes = actionNodes(snapshot);

  return runSteps(snapshot.id, nodes, runId, sourcePath, allowedDirs, log);
}

export async function runSteps(
  pipelineId: string,
  nodes: readonly PipelineNode[],
  runId: number,
  startPath: string,
  allowedDirs: readonly string[],
  log: RunLog,
): Promise<RunResult> {
  let currentPath = startPath;

  for (const node of nodes) {
    const stepId = log.startStep({
      runId,
      nodeId: node.id,
      operation: node.type,
      from: currentPath,
    });

    try {
      const from = currentPath;
      const { to } = await executeNode(node, from, allowedDirs, (path) =>
        recordPlacement(pipelineId, stepId, from, path, log),
      );
      const { size, mtimeMs } = await lstat(to);

      log.finishStep(stepId, { to, size, modifiedAt: mtimeMs });
      currentPath = to;
    } catch (error) {
      const reason = (error as Error).message;

      log.failStep(stepId, reason);
      log.finishRun(runId, 'failed');

      return { status: 'failed', error: reason };
    }
  }

  log.finishRun(runId, 'succeeded');

  return { status: 'succeeded' };
}
