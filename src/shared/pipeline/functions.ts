import type { Pipeline, PipelineNode, VariableKind } from './types.ts';

export const PARAMETER_TYPES: Record<VariableKind, string> = {
  number: '숫자',
  text: '텍스트',
  bool: '참/거짓',
  list: '목록',
  map: '맵',
};

export function functionTrigger(pipeline: Pipeline): PipelineNode | undefined {
  return pipeline.nodes.find((node) => node.type === 'function');
}

export function parametersOf(pipeline: Pipeline): Record<string, VariableKind> {
  const trigger = functionTrigger(pipeline);

  return (trigger?.options.parameters ?? {}) as Record<string, VariableKind>;
}

export function argumentsOf(node: PipelineNode): Record<string, string> {
  return (node.options.arguments ?? {}) as Record<string, string>;
}

export function callIds(pipeline: Pipeline): string[] {
  return pipeline.nodes
    .filter((node) => node.type === 'call')
    .map((node) => String(node.options.pipeline));
}
