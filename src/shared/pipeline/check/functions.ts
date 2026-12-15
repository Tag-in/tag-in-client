import { expressionResult } from '../../template/index.ts';
import { argumentsOf, callIds, functionTrigger, parametersOf } from '../functions.ts';
import { loopBodies, loopTypesAt } from '../loops.ts';
import { declaredNames } from '../names.ts';
import type { Pipeline } from '../types.ts';
import { NAME_PATTERN, RESERVED_NAMES, scopeTypesOf, STATIC_TYPES } from '../variables.ts';
import type { Finding, PipelineCheck } from './types.ts';

export function functionProblems(
  pipeline: Pipeline,
  catalog?: ReadonlyMap<string, Pipeline>,
): Finding[] {
  const trigger = functionTrigger(pipeline);
  const parameters = parametersOf(pipeline);
  const declared = declaredNames(pipeline.nodes);
  const variables = scopeTypesOf(pipeline);
  const bodies = loopBodies(pipeline);

  for (const name of Object.keys(parameters)) {
    if (
      !NAME_PATTERN.test(name) ||
      name === '__proto__' ||
      RESERVED_NAMES.has(name) ||
      declared.has(name) ||
      Object.hasOwn(pipeline.variables ?? {}, name)
    ) {
      return [{ nodeId: trigger?.id, message: `매개변수 이름 '${name}'을 쓸 수 없습니다` }];
    }
  }

  return pipeline.nodes.flatMap((node): Finding[] => {
    const failure = (message: string) => [{ nodeId: node.id, message }];
    const scope = {
      allowCounter: false,
      declared,
      variables: { ...variables, ...loopTypesAt(bodies, node.id) },
    };

    if (node.type === 'return') {
      if (trigger === undefined) {
        return failure('함수 파이프라인에서만 반환할 수 있습니다');
      }

      const issue = expressionResult(String(node.options.value), scope).error;

      return issue === undefined ? [] : failure(issue.message);
    }

    if (node.type !== 'call') {
      return [];
    }

    if (
      node.options.into !== undefined &&
      !Object.hasOwn(pipeline.variables ?? {}, String(node.options.into))
    ) {
      return failure('반환값을 저장할 선언 변수를 선택해 주세요');
    }

    const targetId = String(node.options.pipeline);
    const target = targetId === pipeline.id ? pipeline : catalog?.get(targetId);
    const args = argumentsOf(node);
    const schema = target && parametersOf(target);

    if (
      (catalog !== undefined || target !== undefined) &&
      (target === undefined || functionTrigger(target) === undefined)
    ) {
      return failure(`호출할 함수 파이프라인을 찾을 수 없습니다: ${targetId}`);
    }

    if (
      schema !== undefined &&
      (Object.keys(schema).length !== Object.keys(args).length ||
        !Object.keys(schema).every((name) => Object.hasOwn(args, name)))
    ) {
      return failure('함수 선언과 호출의 인자 이름이 다릅니다');
    }

    for (const [name, value] of Object.entries(args)) {
      const result = expressionResult(value, scope);

      if (result.error !== undefined) {
        return failure(`${name}: ${result.error.message}`);
      }

      if (
        schema !== undefined &&
        result.type !== 'any' &&
        result.type !== STATIC_TYPES[schema[name]]
      ) {
        return failure(`인자 '${name}'의 타입이 함수 선언과 다릅니다`);
      }
    }

    if (target !== undefined && node.options.into !== undefined) {
      const { into } = node.options;
      const expected = pipeline.variables?.[String(into)];
      const targetVariables = scopeTypesOf(target);
      const targetBodies = loopBodies(target);
      const targetDeclared = declaredNames(target.nodes);
      const invalid = target.nodes.some((step) => {
        if (step.type !== 'return') {
          return false;
        }

        const scoped = { ...targetVariables, ...loopTypesAt(targetBodies, step.id) };
        const result = expressionResult(String(step.options.value), {
          allowCounter: false,
          declared: targetDeclared,
          variables: scoped,
        });

        return (
          result.type !== undefined &&
          result.type !== 'any' &&
          expected !== undefined &&
          result.type !== STATIC_TYPES[expected.type]
        );
      });

      if (invalid) {
        return failure(`반환값이 변수 '${into}'의 선언 타입과 다릅니다`);
      }
    }

    return [];
  });
}

export const functionCheck: PipelineCheck = {
  id: 'function-call',
  level: 'block',
  run: (pipeline, context) => functionProblems(pipeline, context.pipelines),
};

function containsRecursion(
  id: string,
  root: Pipeline,
  catalog?: ReadonlyMap<string, Pipeline>,
): boolean {
  const pending = [{ id, exit: false }];
  const active = new Set<string>();
  const done = new Set<string>();

  while (pending.length > 0) {
    const cursor = pending.pop()!;

    if (cursor.exit) {
      active.delete(cursor.id);
      done.add(cursor.id);

      continue;
    }

    if (active.has(cursor.id) || cursor.id === root.id) {
      return true;
    }

    if (done.has(cursor.id)) {
      continue;
    }

    const target = catalog?.get(cursor.id);

    if (target !== undefined) {
      active.add(cursor.id);
      pending.push({ id: cursor.id, exit: true });

      for (const next of callIds(target)) {
        pending.push({ id: next, exit: false });
      }
    }
  }

  return false;
}

export const recursionCheck: PipelineCheck = {
  id: 'recursive-call',
  level: 'warn',
  run: (pipeline, context) =>
    pipeline.nodes.flatMap((node) => {
      if (
        node.type !== 'call' ||
        !containsRecursion(String(node.options.pipeline), pipeline, context.pipelines)
      ) {
        return [];
      }

      return [{ nodeId: node.id, message: '재귀 호출입니다. 호출 깊이 한도에서 멈춥니다' }];
    }),
};
