import type { StaticType } from '../expression/index.ts';
import { reachedFrom } from './graph.ts';
import { isLoop, NODE_TYPES } from './node-types/index.ts';
import { nextNode } from './traverse.ts';
import type { Pipeline, PipelineNode } from './types.ts';

interface LoopBody {
  node: PipelineNode;
  nodes: ReadonlySet<string>;
  blockedExit?: string;
}

export function loopBodies(pipeline: Pipeline): Map<string, LoopBody> {
  const trigger = pipeline.nodes.find((node) => NODE_TYPES[node.type].trigger);
  const bodies = new Map<string, LoopBody>();

  if (trigger === undefined) {
    return bodies;
  }

  for (const node of pipeline.nodes.filter(isLoop)) {
    const body = pipeline.edges.find((edge) => edge.from === node.id && edge.fromPort === 'body');

    if (body === undefined) {
      bodies.set(node.id, { node, nodes: new Set() });

      continue;
    }

    const outside = reachedFrom(
      trigger.id,
      pipeline.edges.filter((edge) => edge !== body),
    );
    const reached = reachedFrom(body.to, pipeline.edges);
    const nodes = new Set([...reached].filter((id) => !outside.has(id)));

    const done = nextNode(pipeline, node, 'done');
    const completion =
      done === undefined ? new Set<string>() : reachedFrom(done.id, pipeline.edges);
    const blockedExit = [...reached].find((id) => outside.has(id) && !completion.has(id));

    bodies.set(node.id, { node, nodes, blockedExit });
  }

  return bodies;
}

export function loopBindings(node: PipelineNode): [string, StaticType][] {
  if (node.type !== 'forEach') {
    return [];
  }

  const { source, itemName, indexName } = node.options;
  let itemType: StaticType = 'any';

  if (source === 'range') {
    itemType = 'number';
  }

  if (source === 'folder') {
    itemType = 'text';
  }

  return [
    [String(itemName), itemType],
    [String(indexName), 'number'],
  ];
}

export function loopTypesAt(
  bodies: ReturnType<typeof loopBodies>,
  nodeId: string,
): Record<string, StaticType> {
  const surrounding = [...bodies.values()].filter(({ nodes }) => nodes.has(nodeId));
  surrounding.sort((outer, inner) => inner.nodes.size - outer.nodes.size);

  return Object.fromEntries(surrounding.flatMap(({ node }) => loopBindings(node)));
}
