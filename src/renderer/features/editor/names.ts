import { NODE_TYPES, type Pipeline } from '../../../shared/pipeline/index.ts';

export function nodeNames({ nodes }: Pipeline): Map<string, string> {
  return new Map(
    nodes.map((node) => {
      const { label } = NODE_TYPES[node.type];
      const sameType = nodes.filter((other) => other.type === node.type);
      const order = sameType.indexOf(node) + 1;

      return [node.id, sameType.length > 1 ? `${label} ${order}` : label];
    }),
  );
}
