import {
  connectionProblem,
  isShown,
  NODE_TYPES,
  outputsOf,
  OPTION_CHECKS,
  portsOf,
  reachedFrom,
  type Pipeline,
  type PipelineNode,
  type VariableDeclaration,
  type VariableKind,
} from '../../../shared/pipeline/index.ts';

export const COLUMN_WIDTH = 240;

export const ROW_HEIGHT = 130;

const DEFAULT_OPTIONS: Record<string, Record<string, unknown>> = {
  function: { parameters: {} },
  call: { pipeline: '', arguments: {} },
  return: { value: 'none' },
  condition: { rule: { op: 'match', field: 'kind', cmp: 'is', value: '이미지' } },
  rename: { template: '${name}' },
  command: { name: '${name}' },
  replaceName: { spaces: 'trim' },
  setDate: { basis: 'name' },
  appendRecord: { name: '처리 목록', columns: ['name', 'size', 'processed'] },
  set: { name: '', operation: 'assign', value: '0' },
  stop: { status: 'success' },
  wait: { seconds: '0' },
  forEach: { source: 'list', list: '[]', from: '0', to: '3', itemName: 'item', indexName: 'index' },
  while: { condition: 'false' },
  notify: { message: '${name} 처리를 마쳤습니다' },
  convertEncoding: { encoding: 'auto' },
  imageConvert: { format: 'jpeg' },
  imageResize: { longSide: '1920' },
  switch: {
    cases: [
      {
        id: 'case-1',
        name: '갈래 1',
        rule: { op: 'match', field: 'kind', cmp: 'is', value: '이미지' },
      },
    ],
  },
};

function nextId(pipeline: Pipeline, type: string): string {
  const ids = new Set(pipeline.nodes.map((node) => node.id));
  let number = 1;

  while (ids.has(`${type}-${number}`)) {
    number += 1;
  }

  return `${type}-${number}`;
}

function freePosition(
  pipeline: Pipeline,
  { x: column, y: top }: PipelineNode['position'],
): PipelineNode['position'] {
  let row = top;

  function isTaken({ position }: PipelineNode): boolean {
    const isSameColumn = Math.abs(position.x - column) < COLUMN_WIDTH / 2;

    return isSameColumn && Math.abs(position.y - row) < ROW_HEIGHT;
  }

  while (pipeline.nodes.some(isTaken)) {
    row += ROW_HEIGHT;
  }

  return { x: column, y: row };
}

interface Port {
  node: PipelineNode;
  port: string;
}

function targetOf(pipeline: Pipeline, { node, port }: Port): string | undefined {
  const edge = pipeline.edges.find(({ from, fromPort }) => from === node.id && fromPort === port);

  return edge?.to;
}

function freePorts(pipeline: Pipeline, nodes: readonly PipelineNode[]): Port[] {
  const ports = nodes.flatMap((node) => {
    return outputsOf(node).map((port) => ({ node, port }));
  });

  return ports.filter((port) => targetOf(pipeline, port) === undefined);
}

function sourcePort(pipeline: Pipeline, base: PipelineNode | undefined): Port | undefined {
  if (base === undefined) {
    const ends = freePorts(pipeline, pipeline.nodes);

    return ends.length === 1 ? ends[0] : undefined;
  }

  const [free] = freePorts(pipeline, [base]);

  if (free !== undefined) {
    return free;
  }

  const [port] = outputsOf(base);

  return port === undefined ? undefined : { node: base, port };
}

function shiftRight(pipeline: Pipeline, from: string): Pipeline {
  const moved = reachedFrom(from, pipeline.edges);
  const nodes = pipeline.nodes.map((node) => {
    const { x: left, y: top } = node.position;

    return moved.has(node.id) ? { ...node, position: { x: left + COLUMN_WIDTH, y: top } } : node;
  });

  return { ...pipeline, nodes };
}

export interface Added {
  pipeline: Pipeline;
  id: string;
  notice?: string;
}

export function addNode(pipeline: Pipeline, type: string, baseId?: string): Added {
  const base = pipeline.nodes.find((node) => node.id === baseId);
  const source = sourcePort(pipeline, base);
  const oldTarget = source && targetOf(pipeline, source);
  const options = structuredClone(DEFAULT_OPTIONS[type] ?? {});

  if (type === 'set') {
    options.name = Object.keys(pipeline.variables ?? {})[0] ?? '';
  }

  const [output] = outputsOf({ id: '', type, options, position: { x: 0, y: 0 } });
  const isBlocked = oldTarget !== undefined && output === undefined;
  const isEnd = base !== undefined && source === undefined;
  const shifted = oldTarget && !isBlocked ? shiftRight(pipeline, oldTarget) : pipeline;
  const anchor = source?.node ?? base ?? pipeline.nodes.at(-1)!;
  const { x: left, y: top } = anchor.position;
  const position = freePosition(shifted, { x: left + COLUMN_WIDTH, y: top });
  const id = nextId(pipeline, type);
  const node = { id, type, options, position };
  const placed = { ...shifted, nodes: [...shifted.nodes, node] };

  if (isBlocked) {
    const notice = `${NODE_TYPES[type].label} 뒤에는 이어 붙일 수 없어 연결하지 않았습니다`;

    return { id, pipeline: placed, notice };
  }

  if (isEnd) {
    const label = NODE_TYPES[base.type].label;
    const notice = `${label} 뒤에는 이어 붙일 수 없어 연결하지 않았습니다`;

    return { id, pipeline: placed, notice };
  }

  if (source === undefined) {
    return { id, pipeline: placed };
  }

  const joined = connect(placed, source.node.id, source.port, id);

  if (oldTarget === undefined) {
    return { id, pipeline: joined };
  }

  return { id, pipeline: connect(joined, id, output, oldTarget) };
}

export function duplicateNode(pipeline: Pipeline, id: string): Added | undefined {
  const original = pipeline.nodes.find((node) => node.id === id);

  if (original === undefined || NODE_TYPES[original.type].trigger) {
    return undefined;
  }

  const copyId = nextId(pipeline, original.type);
  const { x: left, y: top } = original.position;
  const position = freePosition(pipeline, { x: left, y: top + ROW_HEIGHT });
  const options = structuredClone(original.options);
  const node = { id: copyId, type: original.type, options, position };

  return { id: copyId, pipeline: { ...pipeline, nodes: [...pipeline.nodes, node] } };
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

  const updated = { ...node, options };

  if (node.type === 'forEach' && key === 'source') {
    for (const [name, field] of Object.entries(NODE_TYPES.forEach.options)) {
      const hidden = !isShown(updated, field);
      const valid = OPTION_CHECKS[field.input](options[name], field);

      if (hidden && !valid) {
        delete options[name];
      }
    }
  }

  const ports = portsOf(updated);
  const edges = pipeline.edges.filter(
    ({ from, fromPort }) => from !== id || ports.includes(fromPort),
  );

  return updateNode({ ...pipeline, edges }, id, { options });
}

export function setTrigger(pipeline: Pipeline, id: string, type: string): Pipeline {
  const options = structuredClone(DEFAULT_OPTIONS[type] ?? {});

  return updateNode(pipeline, id, { type, options });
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

export const INITIAL_BY_KIND: Record<VariableKind, unknown> = {
  number: 0,
  text: '',
  bool: false,
  list: [],
  map: {},
};

function withVariables(
  pipeline: Pipeline,
  variables: Record<string, VariableDeclaration>,
): Pipeline {
  const next = { ...pipeline };

  delete next.variables;

  if (Object.keys(variables).length === 0) {
    return next;
  }

  return { ...next, variables };
}

export function declareVariable(pipeline: Pipeline): Pipeline {
  const variables = pipeline.variables ?? {};
  let number = 1;

  while (Object.hasOwn(variables, `변수${number}`)) {
    number += 1;
  }

  const declaration: VariableDeclaration = { type: 'number', initial: 0 };

  return withVariables(pipeline, { ...variables, [`변수${number}`]: declaration });
}

export function changeVariable(
  pipeline: Pipeline,
  name: string,
  declaration: VariableDeclaration,
): Pipeline {
  return withVariables(pipeline, { ...pipeline.variables, [name]: declaration });
}

export function removeVariable(pipeline: Pipeline, name: string): Pipeline {
  const rest = { ...pipeline.variables };

  delete rest[name];

  return withVariables(pipeline, rest);
}

export function renameVariable(pipeline: Pipeline, from: string, to: string): Pipeline {
  const entries = Object.entries(pipeline.variables ?? {});
  const renamed = Object.fromEntries(
    entries.map(([name, declaration]) => [name === from ? to : name, declaration]),
  );
  const nodes = pipeline.nodes.map((node) => {
    if (node.type === 'call' && node.options.into === from) {
      return { ...node, options: { ...node.options, into: to } };
    }

    if (node.type !== 'set' || node.options.name !== from) {
      return node;
    }

    return { ...node, options: { ...node.options, name: to } };
  });

  return withVariables({ ...pipeline, nodes }, renamed);
}
