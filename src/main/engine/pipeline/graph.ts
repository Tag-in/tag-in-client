import { NODE_TYPES } from './node-types.ts';
import type { PipelineEdge, PipelineNode } from './types.ts';
import { ensure } from './validation.ts';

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

export function checkGraph(nodes: Map<string, PipelineNode>, edges: PipelineEdge[]): void {
  const trigger = findTrigger(nodes);
  const next = connect(nodes, edges);

  checkReachable(trigger.id, next);
  checkAcyclic(trigger.id, next);
}
