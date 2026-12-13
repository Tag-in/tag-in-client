import { NODE_TYPES } from './node-types.ts';
import type { Pipeline, PipelineNode } from './types.ts';

export function actionNodes(pipeline: Pipeline): PipelineNode[] {
  const nodes = new Map(pipeline.nodes.map((node) => [node.id, node]));
  const nextIds = new Map(pipeline.edges.map((edge) => [edge.from, edge.to]));
  const trigger = pipeline.nodes.find((node) => NODE_TYPES[node.type].trigger);

  const chain: PipelineNode[] = [];
  let nextId = nextIds.get(trigger!.id);

  while (nextId !== undefined) {
    chain.push(nodes.get(nextId)!);
    nextId = nextIds.get(nextId);
  }

  return chain;
}
