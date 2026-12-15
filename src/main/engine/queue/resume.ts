import { watchScope } from '../../../shared/pipeline/index.ts';
import { parsePipeline, type Pipeline } from '../pipeline/index.ts';
import type { QueuedItem, RunLog } from '../run-log/index.ts';
import { waitUntilComplete } from '../watcher/index.ts';

interface CheckedItem {
  path: string;
  pipeline: Pipeline;
  isComplete: boolean;
}

async function check(item: QueuedItem, signal: AbortSignal): Promise<CheckedItem> {
  const pipeline = parsePipeline(JSON.parse(item.pipeline));
  const { stableMs } = watchScope(pipeline);
  const isComplete = await waitUntilComplete(item.path, signal, stableMs);

  return { path: item.path, pipeline, isComplete };
}

export async function resumeQueued(
  pipelineId: string,
  log: RunLog,
  enqueue: (pipeline: Pipeline, path: string) => void,
  onError: (error: Error) => void,
  signal: AbortSignal,
): Promise<void> {
  const items = log.queuedItems(pipelineId);
  const checks = items.map((item) =>
    check(item, signal).catch((error: Error) => {
      onError(new Error(`저장된 대기 항목을 읽지 못했습니다: ${item.path}: ${error.message}`));

      return undefined;
    }),
  );

  for (const pending of checks) {
    const checked = await pending;

    if (signal.aborted) {
      return;
    }

    if (!checked) {
      continue;
    }

    if (checked.isComplete) {
      enqueue(checked.pipeline, checked.path);
    } else {
      log.dropQueued(pipelineId, checked.path);
      onError(new Error(`저장된 대기 항목의 파일이 없습니다: ${checked.path}`));
    }
  }
}
