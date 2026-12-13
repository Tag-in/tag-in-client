import { lstat } from 'node:fs/promises';
import { pathKey } from '../path-check/index.ts';
import { actionNodes, type Pipeline } from '../pipeline/index.ts';
import { describeFile, type RunLog, type RunStatus } from '../run-log/index.ts';
import { executeNode } from './action.ts';

const RUN_LIMIT = 1000;
const RUN_WINDOW_MS = 10 * 60 * 1000;

function assertWithinLimit(pipelineId: string, log: RunLog): void {
  const since = new Date(Date.now() - RUN_WINDOW_MS);

  if (log.countRunsSince(pipelineId, since) >= RUN_LIMIT) {
    throw new Error(`10분에 ${RUN_LIMIT}회를 넘어 실행하지 않습니다: ${pipelineId}`);
  }
}

async function recordOutput(
  pipelineId: string,
  from: string,
  to: string,
  log: RunLog,
): Promise<void> {
  const source = await describeFile(from);

  if (!source) {
    throw new Error(`원본이 없습니다: ${from}`);
  }

  const key = await pathKey(to);

  log.recordOutput(pipelineId, source, { ...source, key });
}

export async function runPipeline(
  pipeline: Pipeline,
  sourcePath: string,
  allowedDirs: readonly string[],
  log: RunLog,
): Promise<RunStatus> {
  const snapshot = structuredClone(pipeline);

  assertWithinLimit(snapshot.id, log);

  const source = await describeFile(sourcePath).catch(() => undefined);
  const runId = log.startRun(snapshot.id, sourcePath, source);
  let currentPath = sourcePath;

  for (const node of actionNodes(snapshot)) {
    const stepId = log.startStep({
      runId,
      nodeId: node.id,
      operation: node.type,
      from: currentPath,
    });

    try {
      const from = currentPath;
      const { to } = await executeNode(node, from, allowedDirs, (path) =>
        recordOutput(snapshot.id, from, path, log),
      );
      const { size, mtimeMs } = await lstat(to);

      log.finishStep(stepId, { to, size, modifiedAt: mtimeMs });
      currentPath = to;
    } catch (error) {
      log.failStep(stepId, (error as Error).message);
      log.finishRun(runId, 'failed');

      return 'failed';
    }
  }

  log.finishRun(runId, 'succeeded');

  return 'succeeded';
}
