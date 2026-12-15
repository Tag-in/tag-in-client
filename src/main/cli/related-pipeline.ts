import { readdir } from 'node:fs/promises';
import { dirname, extname, join } from 'node:path';
import { functionTrigger } from '../../shared/pipeline/index.ts';
import { readPipeline, type Pipeline } from '../engine/pipeline/index.ts';

export function relatedPipeline(rootPath: string): (id: string) => Promise<Pipeline | undefined> {
  const folder = dirname(rootPath);
  let index: Promise<Map<string, Pipeline>> | undefined;

  async function read(): Promise<Map<string, Pipeline>> {
    const entries = await readdir(folder, { withFileTypes: true });
    const functions = new Map<string, Pipeline>();
    const duplicates = new Set<string>();

    for (const entry of entries) {
      if (!entry.isFile() || extname(entry.name).toLowerCase() !== '.json') {
        continue;
      }

      const file = join(folder, entry.name);
      const pipeline = await readPipeline(file).catch(() => undefined);

      if (pipeline !== undefined && functionTrigger(pipeline) !== undefined) {
        if (functions.has(pipeline.id)) {
          duplicates.add(pipeline.id);
        }

        functions.set(pipeline.id, pipeline);
      }
    }

    for (const id of duplicates) {
      functions.delete(id);
    }

    return functions;
  }

  return async (id) => {
    index ??= read();

    return (await index).get(id);
  };
}
