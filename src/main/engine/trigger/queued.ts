import { describeFile, type RunLog, type SeenFile } from '../run-log/index.ts';

export async function rememberQueued(pipelineId: string, log: RunLog) {
  const queued = new Map<string, SeenFile>();

  for (const { path } of log.queuedItems(pipelineId)) {
    const file = await describeFile(path);

    if (file) {
      queued.set(file.key, file);
    }
  }

  return {
    has({ key, size, modifiedAt }: SeenFile): boolean {
      const known = queued.get(key);

      return known?.size === size && known.modifiedAt === modifiedAt;
    },

    forget({ key }: SeenFile): void {
      queued.delete(key);
    },
  };
}

export type QueuedFiles = Awaited<ReturnType<typeof rememberQueued>>;
