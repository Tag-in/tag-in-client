import {
  connectionProblem,
  NODE_TYPES,
  type Pipeline,
  type PipelineNode,
} from '../../../shared/pipeline/index.ts';

const COLUMN_WIDTH = 240;

const ROW_HEIGHT = 120;

const DEFAULT_OPTIONS: Record<string, Record<string, unknown>> = {
  condition: { rule: { op: 'match', field: 'kind', cmp: 'is', value: '이미지' } },
  rename: { template: '${name}' },
  command: { name: '${name}' },
};

function nextId(pipeline: Pipeline, type: string): string {
  const ids = new Set(pipeline.nodes.map((node) => node.id));
  let number = 1;

  while (ids.has(`${type}-${number}`)) {
    number += 1;
  }

  return `${type}-${number}`;
}

function freePosition(pipeline: Pipeline, base: PipelineNode): PipelineNode['position'] {
  const column = base.position.x + COLUMN_WIDTH;
  let row = base.position.y;

  function isTaken({ position }: PipelineNode): boolean {
    const isSameColumn = Math.abs(position.x - column) < COLUMN_WIDTH / 2;

    return isSameColumn && Math.abs(position.y - row) < ROW_HEIGHT;
  }

  while (pipeline.nodes.some(isTaken)) {
    row += ROW_HEIGHT;
  }

  return { x: column, y: row };
}

export function addNode(
  pipeline: Pipeline,
  type: string,
  baseId?: string,
): { pipeline: Pipeline; id: string } {
  const base = pipeline.nodes.find((node) => node.id === baseId) ?? pipeline.nodes.at(-1)!;
  const id = nextId(pipeline, type);
  const options = structuredClone(DEFAULT_OPTIONS[type] ?? {});
  const node = { id, type, options, position: freePosition(pipeline, base) };

  return { id, pipeline: { ...pipeline, nodes: [...pipeline.nodes, node] } };
}

export function removeNode(pipeline: Pipeline, id: string): Pipeline {
  const target = pipeline.nodes.find((node) => node.id === id);

  if (target === undefined || NODE_TYPES[target.type].trigger) {
    return pipeline;
  }

  const nodes = pipeline.nodes.filter((node) => node.id !== id);
  const edges = pipeline.edges.filter((edge) => edge.from !== id && edge.to !== id);

  return { ...pipeline, nodes, edges };
}

function updateNode(pipeline: Pipeline, id: string, change: Partial<PipelineNode>): Pipeline {
  const nodes = pipeline.nodes.map((node) => (node.id === id ? { ...node, ...change } : node));

  return { ...pipeline, nodes };
}

export function moveNode(
  pipeline: Pipeline,
  id: string,
  position: PipelineNode['position'],
): Pipeline {
  return updateNode(pipeline, id, { position });
}

export function setOption(pipeline: Pipeline, id: string, key: string, value: unknown): Pipeline {
  const node = pipeline.nodes.find((candidate) => candidate.id === id)!;
  const options = { ...node.options, [key]: value };

  if (value === undefined) {
    delete options[key];
  }

  return updateNode(pipeline, id, { options });
}

export function disconnect(pipeline: Pipeline, from: string, fromPort: string): Pipeline {
  const edges = pipeline.edges.filter((edge) => edge.from !== from || edge.fromPort !== fromPort);

  return { ...pipeline, edges };
}

export function reconnectProblem(
  pipeline: Pipeline,
  from: string,
  fromPort: string,
  to: string,
): string | undefined {
  return connectionProblem(disconnect(pipeline, from, fromPort), { from, fromPort, to });
}

export function connect(pipeline: Pipeline, from: string, fromPort: string, to: string): Pipeline {
  if (reconnectProblem(pipeline, from, fromPort, to) !== undefined) {
    return pipeline;
  }

  const cleared = disconnect(pipeline, from, fromPort);

  return { ...cleared, edges: [...cleared.edges, { from, fromPort, to }] };
}
