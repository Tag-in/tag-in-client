import {
  NODE_TYPES,
  outputsOf,
  type Pipeline,
  type PipelineNode,
} from '../../../shared/pipeline/index.ts';
import { COLUMN_WIDTH, ROW_HEIGHT } from './draft.ts';

function depthsOf({ nodes, edges }: Pipeline): Map<string, number> {
  const depths = new Map(nodes.map((node) => [node.id, 0]));

  for (let pass = 0; pass < nodes.length; pass += 1) {
    for (const { from, to } of edges) {
      const deeper = Math.max(depths.get(to)!, depths.get(from)! + 1);

      depths.set(to, deeper);
    }
  }

  return depths;
}

function childrenOf({ nodes, edges }: Pipeline, node: PipelineNode): PipelineNode[] {
  return outputsOf(node).flatMap((port) => {
    const edge = edges.find(({ from, fromPort }) => from === node.id && fromPort === port);

    return nodes.filter((candidate) => candidate.id === edge?.to);
  });
}

export function arrange(pipeline: Pipeline): Pipeline {
  const depths = depthsOf(pipeline);
  const rows = new Map<string, number>();
  let lastRow = -1;

  function place(node: PipelineNode, row: number): void {
    rows.set(node.id, row);

    let isFirst = true;

    for (const child of childrenOf(pipeline, node)) {
      if (rows.has(child.id)) {
        continue;
      }

      if (!isFirst) {
        lastRow += 1;
      }

      place(child, isFirst ? row : lastRow);
      isFirst = false;
    }
  }

  const targets = new Set(pipeline.edges.map(({ to }) => to));
  const roots = pipeline.nodes.filter((node) => !targets.has(node.id));
  const ordered = roots.sort((first, second) => {
    const isFirstTrigger = NODE_TYPES[first.type].trigger === true;
    const isSecondTrigger = NODE_TYPES[second.type].trigger === true;

    return Number(isSecondTrigger) - Number(isFirstTrigger);
  });

  for (const root of ordered) {
    lastRow += 1;
    place(root, lastRow);
  }

  const nodes = pipeline.nodes.map((node) => {
    const left = depths.get(node.id)! * COLUMN_WIDTH;
    const top = rows.get(node.id)! * ROW_HEIGHT;

    return { ...node, position: { x: left, y: top } };
  });

  return { ...pipeline, nodes };
}
