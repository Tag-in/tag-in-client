import { readFile } from 'node:fs/promises';
import { isAbsolute } from 'node:path';
import {
  folderOptions,
  parsePipeline as parseDefinition,
  type Pipeline,
} from '../../../shared/pipeline/index.ts';
import { explainFailure } from '../safe-fs/index.ts';

export function parsePipeline(value: unknown): Pipeline {
  const pipeline = parseDefinition(value);
  const relative = folderOptions(pipeline).find((folder) => !isAbsolute(folder));

  if (relative !== undefined) {
    throw new Error(`이 운영체제의 절대 경로가 아닙니다: ${relative}`);
  }

  return pipeline;
}

export async function readPipeline(path: string): Promise<Pipeline> {
  const bytes = await readFile(path);

  try {
    const decoder = new TextDecoder('utf-8', { fatal: true });
    const text = decoder.decode(bytes);
    const json: unknown = JSON.parse(text);

    return parsePipeline(json);
  } catch (error) {
    const reason = explainFailure(error as Error);

    throw new Error(`${path}: ${reason}`, { cause: error });
  }
}
