import { parseExpression } from '../../expression/index.ts';
import { expressionResult } from '../../template/index.ts';
import { loopBindings, loopBodies, loopTypesAt } from '../loops.ts';
import { declaredNames } from '../names.ts';
import { isLoop, isLoopControl } from '../node-types/index.ts';
import { nextNode } from '../traverse.ts';
import type { Pipeline, PipelineNode } from '../types.ts';
import { NAME_PATTERN, RESERVED_NAMES, scopeTypesOf } from '../variables.ts';
import type { Finding, PipelineCheck } from './types.ts';

function expressions(node: PipelineNode): [string, string][] {
  if (node.type === 'while') {
    return [['condition', 'boolean']];
  }

  if (node.options.source === 'list') {
    return [['list', 'list']];
  }

  if (node.options.source === 'range') {
    const keys = node.options.step === undefined ? ['from', 'to'] : ['from', 'to', 'step'];

    return keys.map((key) => [key, 'number']);
  }

  return [];
}

export function loopProblems(pipeline: Pipeline): Finding[] {
  const bodies = loopBodies(pipeline);
  const declared = declaredNames(pipeline.nodes);
  const globals = scopeTypesOf(pipeline);

  return pipeline.nodes.flatMap((node): Finding[] => {
    const { id } = node;

    if (isLoopControl(node) && ![...bodies.values()].some(({ nodes }) => nodes.has(id))) {
      return [{ nodeId: id, message: '반복 제어 노드는 반복 본문 안에 놓아야 합니다' }];
    }

    if (!isLoop(node)) {
      return [];
    }

    const blockedExit = bodies.get(id)?.blockedExit;

    if (blockedExit !== undefined) {
      return [
        {
          nodeId: id,
          message: `본문의 '${blockedExit}' 노드로 합류하려면 반복 완료 포트를 거쳐야 합니다`,
        },
      ];
    }

    const bindings = loopBindings(node);
    const names = bindings.map(([name]) => name);
    const clash = names.find((name) => {
      return RESERVED_NAMES.has(name) || declared.has(name) || Object.hasOwn(globals, name);
    });

    if (
      clash !== undefined ||
      new Set(names).size !== names.length ||
      names.some((name) => !NAME_PATTERN.test(name))
    ) {
      return [
        {
          nodeId: id,
          message: '서로 다르고 기존 변수와 겹치지 않는 반복 변수 이름을 입력해 주세요',
        },
      ];
    }

    const variables = { ...globals, ...loopTypesAt(bodies, id) };

    return expressions(node).flatMap(([key, type]) => {
      const source = String(node.options[key]);
      const result = expressionResult(source, { allowCounter: false, declared, variables });
      let message = result.error?.message;

      if (message === undefined && result.type !== type && result.type !== 'any') {
        message = `${key}: ${type} 값을 계산하는 식이 필요합니다`;
      }

      if (key === 'step' && message === undefined) {
        const expression = parseExpression(source);

        if (expression.kind === 'number' && expression.value === 0) {
          message = '증가량은 0일 수 없습니다';
        }
      }

      return message === undefined ? [] : [{ nodeId: id, message }];
    });
  });
}

function isAlwaysTrue(source: string): boolean {
  const expression = parseExpression(source);

  return expression.kind === 'boolean' && expression.value;
}

export const loopWarningCheck: PipelineCheck = {
  id: 'loop-warning',
  level: 'warn',
  run: (pipeline): Finding[] => {
    const bodies = loopBodies(pipeline);

    return [...bodies.values()].flatMap(({ node, nodes }) => {
      const findings: Finding[] = [];
      const body = nextNode(pipeline, node, 'body');

      if (body === undefined || !nodes.has(body.id)) {
        findings.push({ nodeId: node.id, message: '반복 본문이 비어 있습니다' });
      }

      if (node.type === 'while' && isAlwaysTrue(String(node.options.condition))) {
        const hasBreak = pipeline.nodes.some((candidate) => {
          if (candidate.type !== 'break' || !nodes.has(candidate.id)) {
            return false;
          }

          return ![...bodies.values()].some((inner) => {
            return nodes.has(inner.node.id) && inner.nodes.has(candidate.id);
          });
        });

        if (!hasBreak) {
          findings.push({
            nodeId: node.id,
            message: '항상 참인 반복 조건에 반복 끝내기가 없습니다',
          });
        }
      }

      return findings;
    });
  },
};
