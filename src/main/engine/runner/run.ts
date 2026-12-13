import { lstat } from 'node:fs/promises';
import { actionNodes, type Pipeline } from '../pipeline/index.ts';
import { describeFile, type RunLog, type RunStatus } from '../run-log/index.ts';
import { executeNode } from './action.ts';

export async function runPipeline(
  pipeline: Pipeline,
  sourcePath: string,
  allowedDirs: readonly string[],
  log: RunLog,
): Promise<RunStatus> {
  const snapshot = structuredClone(pipeline);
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
      const { to } = await executeNode(node, currentPath, allowedDirs);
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
