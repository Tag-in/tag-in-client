import { NODE_TYPES } from './node-types/index.ts';
import type { Pipeline, PipelineNode } from './types.ts';

export function nextNode(
  pipeline: Pipeline,
  node: PipelineNode,
  port = 'out',
): PipelineNode | undefined {
  const edge = pipeline.edges.find(({ from, fromPort }) => from === node.id && fromPort === port);

  return pipeline.nodes.find((candidate) => candidate.id === edge?.to);
}

export function firstNode(pipeline: Pipeline): PipelineNode | undefined {
  const trigger = pipeline.nodes.find((node) => NODE_TYPES[node.type].trigger);

  return nextNode(pipeline, trigger!);
}
