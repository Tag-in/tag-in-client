// 파이프라인 JSON의 형식과 검증. 편집기, 저장, 실행 직전에 모두 parsePipeline을 쓴다 (PL-2).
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

const isText: Check = (value) => typeof value === 'string' && value.trim() !== '';
const isPathWithoutParent = (value: unknown): value is string =>
  typeof value === 'string' && value.trim() !== '' && !value.split(/[\\/]/).includes('..');
const isFolder: Check = (value) => isPathWithoutParent(value) && isAbsolute(value);
const isSubfolder: Check = (value) => isPathWithoutParent(value) && !isAbsolute(value);

const transfer: NodeType = {
  outputs: ['out'],
  required: { folder: isFolder },
  optional: { subfolder: isSubfolder },
};

// 새 노드 종류는 여기에 한 항목을 더하면 검증에 반영된다. 조건 노드는 outputs에 포트를 둘 적는다.
// shortcut: 모든 선이 파일 하나를 넘긴다. 폴더를 내는 노드가 생기면 포트에 타입(file/folder)을 붙인다.
const NODE_TYPES: Record<string, NodeType> = {
  watch: { trigger: true, outputs: ['out'], required: { folder: isFolder } },
  rename: { outputs: ['out'], required: { template: isText } },
  move: transfer,
  copy: transfer,
};

function ensure(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

/** 객체인지, 모르는 필드(오타 포함)가 없는지 확인한다. 빠진 필드는 값 검사에서 걸린다. */
function fields(value: unknown, keys: readonly string[], where: string): Record<string, unknown> {
  ensure(typeof value === 'object' && value !== null && !Array.isArray(value), `${where}: 객체가 아닙니다`);
  const unknown = Object.keys(value).find((key) => !keys.includes(key));
  ensure(unknown === undefined, `${where}: 모르는 필드 '${unknown}'`);
  return value as Record<string, unknown>;
}

function parseNode(value: unknown): PipelineNode {
  const node = fields(value, ['id', 'type', 'options', 'position'], '노드');
  const { id, type } = node;
  ensure(typeof id === 'string' && isText(id), '노드: id가 없습니다');
  const where = `노드 '${id}'`;
  ensure(typeof type === 'string' && Object.hasOwn(NODE_TYPES, type), `${where}: 모르는 종류 '${type}'`);

  const { required, optional = {} } = NODE_TYPES[type];
  const options = fields(node.options, Object.keys({ ...required, ...optional }), `${where} options`);
  for (const [key, check] of Object.entries(required)) {
    ensure(check(options[key]), `${where}: options.${key} 값이 없거나 잘못됐습니다`);
  }
  for (const [key, check] of Object.entries(optional)) {
    ensure(!(key in options) || check(options[key]), `${where}: options.${key} 값이 잘못됐습니다`);
  }

  const { x, y } = fields(node.position, ['x', 'y'], `${where} position`);
  ensure(Number.isFinite(x) && Number.isFinite(y), `${where}: position의 x, y는 숫자여야 합니다`);
  return node as unknown as PipelineNode;
}

/** 트리거 하나에서 시작해 모든 노드에 닿고, 순환이 없어야 한다. */
function checkGraph(nodes: Map<string, PipelineNode>, edges: PipelineEdge[]): void {
  const triggers = [...nodes.values()].filter((node) => NODE_TYPES[node.type].trigger);
  ensure(triggers.length === 1, `트리거 노드는 하나여야 합니다 (현재 ${triggers.length}개)`);

  const next = new Map<string, string[]>([...nodes.keys()].map((id) => [id, []]));
  const waiting = new Map<string, number>();
  const usedPorts = new Set<string>();
  for (const { from, fromPort, to } of edges) {
    const source = nodes.get(from);
    const target = nodes.get(to);
    ensure(source && target, `선 '${from}' → '${to}': 없는 노드를 가리킵니다`);
    ensure(NODE_TYPES[source.type].outputs.includes(fromPort), `노드 '${from}': 없는 출력 '${fromPort}'`);
    ensure(!NODE_TYPES[target.type].trigger, `노드 '${to}': 트리거에는 선을 연결할 수 없습니다`);
    const port = JSON.stringify([from, fromPort]);
    ensure(!usedPorts.has(port), `노드 '${from}': 출력 '${fromPort}'에 선이 둘 이상입니다`);
    usedPorts.add(port);
    next.get(from)!.push(to);
    waiting.set(to, (waiting.get(to) ?? 0) + 1);
  }

  // Set과 배열은 순회 중에 추가한 항목도 이어서 순회한다.
  const reached = new Set([triggers[0].id]);
  for (const id of reached) for (const to of next.get(id)!) reached.add(to);
  ensure(reached.size === nodes.size, '트리거에서 닿지 않는 노드가 있습니다');

  // 들어오는 선을 모두 처리한 노드만 순서에 넣는다. 순환에 속한 노드는 끝내 들어가지 못한다.
  const order = [triggers[0].id];
  for (const id of order) {
    for (const to of next.get(id)!) {
      waiting.set(to, waiting.get(to)! - 1);
      if (waiting.get(to) === 0) order.push(to);
    }
  }
  ensure(order.length === nodes.size, '선이 순환합니다');
}

/** 형식에 맞지 않으면 이유를 담아 던진다. */
export function parsePipeline(value: unknown): Pipeline {
  // 새 버전 파일이 '모르는 필드'로 보이지 않도록 버전부터 확인한다.
  const version = (value as { schemaVersion?: unknown } | null)?.schemaVersion;
  ensure(version === 1, `지원하지 않는 schemaVersion: ${version}`);
  const pipeline = fields(value, ['schemaVersion', 'id', 'name', 'nodes', 'edges'], '파이프라인');
  ensure(isText(pipeline.id), '파이프라인: id가 없습니다');
  ensure(isText(pipeline.name), '파이프라인: name이 없습니다');
  ensure(Array.isArray(pipeline.nodes) && Array.isArray(pipeline.edges), 'nodes와 edges는 배열이어야 합니다');

  const nodes = new Map<string, PipelineNode>();
  for (const node of pipeline.nodes.map(parseNode)) {
    ensure(!nodes.has(node.id), `노드 id '${node.id}'가 중복됩니다`);
    nodes.set(node.id, node);
  }
  const edges = pipeline.edges.map((value) => {
    const edge = fields(value, ['from', 'fromPort', 'to'], '선');
    ensure(isText(edge.from) && isText(edge.fromPort) && isText(edge.to), '선: from, fromPort, to가 필요합니다');
    return edge as unknown as PipelineEdge;
  });
  checkGraph(nodes, edges);
  return pipeline as unknown as Pipeline;
}

export async function readPipeline(path: string): Promise<Pipeline> {
  const bytes = await readFile(path);
  try {
    // UTF-8이 아니면 던지고(경로의 한글이 깨진 채 실행되지 않게), 메모장이 붙이는 BOM은 떼어 낸다.
    return parsePipeline(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)));
  } catch (error) {
    throw new Error(`${path}: ${(error as Error).message}`, { cause: error });
  }
}
