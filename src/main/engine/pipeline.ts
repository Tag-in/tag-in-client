import { readFile } from 'node:fs/promises';
import { isAbsolute } from 'node:path';

export interface PipelineNode {
  id: string;
  type: string;
  options: Record<string, unknown>;
  position: { x: number; y: number };
}

export interface PipelineEdge {
  from: string;
  fromPort: string;
  to: string;
}

export interface Pipeline {
  schemaVersion: 1;
  id: string;
  name: string;
  nodes: PipelineNode[];
  edges: PipelineEdge[];
}

type Check = (value: unknown) => boolean;

interface NodeType {
  trigger?: true;
  outputs: readonly string[];
  required: Record<string, Check>;
  optional?: Record<string, Check>;
}

const isText: Check = (value) => {
  return typeof value === 'string' && value.trim() !== '';
};

function isPathWithoutParent(value: unknown): value is string {
  if (typeof value !== 'string' || value.trim() === '') {
    return false;
  }

  const segments = value.split(/[\\/]/);

  return !segments.includes('..');
}

const isFolder: Check = (value) => {
  return isPathWithoutParent(value) && isAbsolute(value);
};

const isSubfolder: Check = (value) => {
  return isPathWithoutParent(value) && !isAbsolute(value);
};

const transfer: NodeType = {
  outputs: ['out'],
  required: { folder: isFolder },
  optional: { subfolder: isSubfolder },
};

const NODE_TYPES: Record<string, NodeType> = {
  watch: { trigger: true, outputs: ['out'], required: { folder: isFolder } },
  rename: { outputs: ['out'], required: { template: isText } },
  move: transfer,
  copy: transfer,
};

function ensure(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

function fields(value: unknown, keys: readonly string[], where: string): Record<string, unknown> {
  const isObject = typeof value === 'object' && value !== null && !Array.isArray(value);

  ensure(isObject, `${where}: 객체가 아닙니다`);

  const unknownKey = Object.keys(value).find((key) => !keys.includes(key));

  ensure(unknownKey === undefined, `${where}: 모르는 필드 '${unknownKey}'`);

  return value as Record<string, unknown>;
}

function checkOptions(value: unknown, nodeType: NodeType, where: string): void {
  const { required, optional = {} } = nodeType;
  const allowedKeys = Object.keys({ ...required, ...optional });
  const options = fields(value, allowedKeys, `${where} options`);

  for (const [key, check] of Object.entries(required)) {
    ensure(check(options[key]), `${where}: options.${key} 값이 없거나 잘못됐습니다`);
  }

  for (const [key, check] of Object.entries(optional)) {
    ensure(!(key in options) || check(options[key]), `${where}: options.${key} 값이 잘못됐습니다`);
  }
}

function checkPosition(value: unknown, where: string): void {
  const position = fields(value, ['x', 'y'], `${where} position`);
  const isNumeric = Number.isFinite(position.x) && Number.isFinite(position.y);

  ensure(isNumeric, `${where}: position의 x, y는 숫자여야 합니다`);
}

function parseNode(value: unknown): PipelineNode {
  const node = fields(value, ['id', 'type', 'options', 'position'], '노드');
  const { id, type } = node;

  ensure(typeof id === 'string' && isText(id), '노드: id가 없습니다');

  const where = `노드 '${id}'`;
  const isKnownType = typeof type === 'string' && Object.hasOwn(NODE_TYPES, type);

  ensure(isKnownType, `${where}: 모르는 종류 '${type}'`);

  checkOptions(node.options, NODE_TYPES[type as string], where);
  checkPosition(node.position, where);

  return node as unknown as PipelineNode;
}

function parseEdge(value: unknown): PipelineEdge {
  const edge = fields(value, ['from', 'fromPort', 'to'], '선');
  const isComplete = isText(edge.from) && isText(edge.fromPort) && isText(edge.to);

  ensure(isComplete, '선: from, fromPort, to가 필요합니다');

  return edge as unknown as PipelineEdge;
}

function findTrigger(nodes: Map<string, PipelineNode>): PipelineNode {
  const allNodes = [...nodes.values()];
  const triggers = allNodes.filter((node) => NODE_TYPES[node.type].trigger);

  ensure(triggers.length === 1, `트리거 노드는 하나여야 합니다 (현재 ${triggers.length}개)`);

  return triggers[0];
}

function connect(nodes: Map<string, PipelineNode>, edges: PipelineEdge[]): Map<string, string[]> {
  const next = new Map<string, string[]>();

  for (const id of nodes.keys()) {
    next.set(id, []);
  }

  const usedPorts = new Set<string>();

  for (const { from, fromPort, to } of edges) {
    const source = nodes.get(from);
    const target = nodes.get(to);

    ensure(source && target, `선 '${from}' → '${to}': 없는 노드를 가리킵니다`);

    const hasPort = NODE_TYPES[source.type].outputs.includes(fromPort);

    ensure(hasPort, `노드 '${from}': 없는 출력 '${fromPort}'`);
    ensure(!NODE_TYPES[target.type].trigger, `노드 '${to}': 트리거에는 선을 연결할 수 없습니다`);

    const port = JSON.stringify([from, fromPort]);

    ensure(!usedPorts.has(port), `노드 '${from}': 출력 '${fromPort}'에 선이 둘 이상입니다`);

    usedPorts.add(port);
    next.get(from)!.push(to);
  }

  return next;
}

function checkReachable(start: string, next: Map<string, string[]>): void {
  const reached = new Set([start]);

  for (const id of reached) {
    for (const to of next.get(id)!) {
      reached.add(to);
    }
  }

  ensure(reached.size === next.size, '트리거에서 닿지 않는 노드가 있습니다');
}

function checkAcyclic(start: string, next: Map<string, string[]>): void {
  const waiting = new Map<string, number>();

  for (const targets of next.values()) {
    for (const to of targets) {
      const count = waiting.get(to) ?? 0;

      waiting.set(to, count + 1);
    }
  }

  const order = [start];

  for (const id of order) {
    for (const to of next.get(id)!) {
      const remaining = waiting.get(to)! - 1;

      waiting.set(to, remaining);

      if (remaining === 0) {
        order.push(to);
      }
    }
  }

  ensure(order.length === next.size, '선이 순환합니다');
}

function checkGraph(nodes: Map<string, PipelineNode>, edges: PipelineEdge[]): void {
  const trigger = findTrigger(nodes);
  const next = connect(nodes, edges);

  checkReachable(trigger.id, next);
  checkAcyclic(trigger.id, next);
}

function collectNodes(values: unknown[]): Map<string, PipelineNode> {
  const parsedNodes = values.map(parseNode);
  const nodes = new Map<string, PipelineNode>();

  for (const node of parsedNodes) {
    ensure(!nodes.has(node.id), `노드 id '${node.id}'가 중복됩니다`);

    nodes.set(node.id, node);
  }

  return nodes;
}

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
