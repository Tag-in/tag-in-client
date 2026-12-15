import { dirname } from 'node:path';
import type { RunLog } from '../run-log/index.ts';

export function isInsideOutput(
  pipelineId: string,
  key: string,
  folderKey: string,
  log: RunLog,
): boolean {
  let parent = dirname(key);

  while (parent.length > folderKey.length) {
    if (log.hasOutputPath(pipelineId, parent)) {
      return true;
    }

    parent = dirname(parent);
  }

  return false;
}
