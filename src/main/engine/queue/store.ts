import type { Pipeline } from '../pipeline/index.ts';
import { describeFile, type RunLog } from '../run-log/index.ts';
import type { QueueStore } from './types.ts';

export function logStore(log: RunLog): QueueStore {
  return {
    save(pipeline: Pipeline, path: string): void {
      log.saveQueued(pipeline.id, { path, pipeline: JSON.stringify(pipeline) });
    },

    async discard(pipeline: Pipeline, path: string): Promise<void> {
      const file = await describeFile(path);

      log.dropQueued(pipeline.id, path, file);
    },
  };
}
