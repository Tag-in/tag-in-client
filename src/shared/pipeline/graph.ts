import { NODE_TYPES, outputsOf } from './node-types/index.ts';
import type { Pipeline, PipelineEdge, PipelineNode } from './types.ts';
import { ensure } from './validation.ts';

function findTrigger(nodes: Map<string, PipelineNode>): PipelineNode {
  const allNodes = [...nodes.values()];
  const triggers = allNodes.filter((node) => NODE_TYPES[node.type].trigger);

  ensure(triggers.length === 1, `트리거 노드는 하나여야 합니다 (현재 ${triggers.length}개)`);

  return triggers[0];
}

function edgeProblem(
  nodes: Map<string, PipelineNode>,
  { from, fromPort, to }: PipelineEdge,
  usedPorts: Set<string>,
): string | undefined {
  const source = nodes.get(from);
  const target = nodes.get(to);

  if (!source || !target) {
    return `선 '${from}' → '${to}': 없는 노드를 가리킵니다`;
  }

  if (!outputsOf(source).includes(fromPort)) {
    return `노드 '${from}': 없는 출력 '${fromPort}'`;
  }

  if (NODE_TYPES[target.type].trigger) {
    return `노드 '${to}': 트리거에는 선을 연결할 수 없습니다`;
  }

  if (usedPorts.has(portKey(from, fromPort))) {
    return `노드 '${from}': 출력 '${fromPort}'에 선이 둘 이상입니다`;
  }

  return undefined;
}

function portKey(from: string, fromPort: string): string {
  return JSON.stringify([from, fromPort]);
}

function connect(nodes: Map<string, PipelineNode>, edges: PipelineEdge[]): Map<string, string[]> {
  const next = new Map<string, string[]>();

  for (const id of nodes.keys()) {
    next.set(id, []);
  }

  const usedPorts = new Set<string>();

  for (const edge of edges) {
    const problem = edgeProblem(nodes, edge, usedPorts);

    ensure(problem === undefined, problem ?? '');

    usedPorts.add(portKey(edge.from, edge.fromPort));
    next.get(edge.from)!.push(edge.to);
  }

  return next;
}

export function reachedFrom(start: string, edges: readonly PipelineEdge[]): Set<string> {
  const reached = new Set([start]);

  for (const id of reached) {
    for (const { from, to } of edges) {
      if (from === id) {
        reached.add(to);
      }
    }
  }

  return reached;
}

export function connectionProblem(pipeline: Pipeline, edge: PipelineEdge): string | undefined {
  const nodes = new Map(pipeline.nodes.map((node) => [node.id, node]));
  const usedPorts = new Set(pipeline.edges.map(({ from, fromPort }) => portKey(from, fromPort)));
  const problem = edgeProblem(nodes, edge, usedPorts);

  if (problem !== undefined) {
    return problem;
  }

  if (reachedFrom(edge.to, pipeline.edges).has(edge.from)) {
    return '선이 순환합니다';
  }

  return undefined;
}

function checkReachable(start: string, next: Map<string, string[]>): void {
  const reached = new Set([start]);

  for (const id of reached) {
    for (const to of next.get(id)!) {
      reached.add(to);
    }
  }

  const unreached = [...next.keys()].filter((id) => !reached.has(id));
  const names = unreached.join(', ');

  ensure(unreached.length === 0, `트리거에서 닿지 않는 노드가 있습니다: ${names}`);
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

export function checkGraph(nodes: Map<string, PipelineNode>, edges: PipelineEdge[]): void {
  const trigger = findTrigger(nodes);
  const next = connect(nodes, edges);

  checkReachable(trigger.id, next);
  checkAcyclic(trigger.id, next);
}
