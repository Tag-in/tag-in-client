import { expressionResult } from '../../template/index.ts';
import type { StaticType } from '../../expression/index.ts';
import { loopBodies, loopTypesAt } from '../loops.ts';
import { declaredNames } from '../names.ts';
import type { PipelineNode } from '../types.ts';
import { scopeTypesOf, variableTypesOf } from '../variables.ts';
import type { Finding, PipelineCheck } from './types.ts';

function addProblem(declared: StaticType, given: StaticType): string | undefined {
  if (declared === 'list' || given === 'any') {
    return undefined;
  }

  if (declared === 'number' || declared === 'text') {
    return given === declared
      ? undefined
      : `${declared} 변수에는 같은 타입의 값만 더할 수 있습니다`;
  }

  return '참/거짓과 맵 변수에는 더하기를 쓸 수 없습니다';
}

function assignProblem(name: string, declared: StaticType, given: StaticType): string | undefined {
  if (given === 'any' || given === declared) {
    return undefined;
  }

  return `변수 '${name}'(${declared})에 ${given} 값을 넣을 수 없습니다`;
}

function operationProblem(
  node: PipelineNode,
  name: string,
  declared: StaticType,
  given: StaticType,
): string | undefined {
  if (node.options.operation === 'add') {
    return addProblem(declared, given);
  }

  return assignProblem(name, declared, given);
}

function setFindings(
  node: PipelineNode,
  types: Record<string, StaticType>,
  names: Set<string>,
  declaredTypes: Record<string, StaticType>,
): Finding[] {
  const name = String(node.options.name);

  if (!Object.hasOwn(declaredTypes, name)) {
    return [{ nodeId: node.id, message: `변수 '${name}'를 선언하지 않았습니다` }];
  }

  if (node.options.operation === 'delete') {
    return [];
  }

  const scope = { allowCounter: false, declared: names, variables: types };
  const result = expressionResult(String(node.options.value), scope);

  if (result.error !== undefined) {
    return [{ nodeId: node.id, message: `값: ${result.error.message}` }];
  }

  const given = result.type as StaticType;
  const declared = types[name];
  const message = operationProblem(node, name, declared, given);

  return message === undefined ? [] : [{ nodeId: node.id, message }];
}

export const variableCheck: PipelineCheck = {
  id: 'variable',
  level: 'block',
  run: (pipeline): Finding[] => {
    const types = scopeTypesOf(pipeline);
    const names = declaredNames(pipeline.nodes);
    const sets = pipeline.nodes.filter((node) => node.type === 'set');

    const bodies = loopBodies(pipeline);
    const declaredTypes = variableTypesOf(pipeline.variables);

    return sets.flatMap((node) => {
      const scoped = { ...types, ...loopTypesAt(bodies, node.id) };

      return setFindings(node, scoped, names, declaredTypes);
    });
  },
};
