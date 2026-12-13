import { readFile } from 'node:fs/promises';
import { parseEdge } from './edge.ts';
import { checkGraph } from './graph.ts';
import { collectNodes } from './node.ts';
import { isText } from './node-types.ts';
import type { Pipeline } from './types.ts';
import { ensure, fields } from './validation.ts';

export function parsePipeline(value: unknown): Pipeline {
  const version = (value as { schemaVersion?: unknown } | null)?.schemaVersion;

  ensure(version === 1, `지원하지 않는 schemaVersion: ${version}`);

  const pipeline = fields(value, ['schemaVersion', 'id', 'name', 'nodes', 'edges'], '파이프라인');

  ensure(isText(pipeline.id), '파이프라인: id가 없습니다');
  ensure(isText(pipeline.name), '파이프라인: name이 없습니다');

  const hasLists = Array.isArray(pipeline.nodes) && Array.isArray(pipeline.edges);

  ensure(hasLists, 'nodes와 edges는 배열이어야 합니다');

  const nodes = collectNodes(pipeline.nodes as unknown[]);
  const edges = (pipeline.edges as unknown[]).map(parseEdge);

  checkGraph(nodes, edges);

  return pipeline as unknown as Pipeline;
}

export async function readPipeline(path: string): Promise<Pipeline> {
  const bytes = await readFile(path);

  try {
    const decoder = new TextDecoder('utf-8', { fatal: true });
    const text = decoder.decode(bytes);
    const json: unknown = JSON.parse(text);

    return parsePipeline(json);
  } catch (error) {
    const reason = (error as Error).message;

    throw new Error(`${path}: ${reason}`, { cause: error });
  }
}
