import { CANCELLED } from '../actions/index.ts';
import { copyValue, typeOf, type Value } from '../../../shared/expression/index.ts';
import {
  argumentsOf,
  callIds,
  functionTrigger,
  parametersOf,
  STATIC_TYPES,
  type Pipeline,
  type PipelineNode,
} from '../../../shared/pipeline/index.ts';
import { evaluateForFile } from '../template/index.ts';
import { persistentNames, serial, type RunScope, type VariableStore } from '../variables/index.ts';

export type CallCatalog = ReadonlyMap<string, Pipeline>;
export type PendingVariables = Map<Pipeline, Record<string, Value>>;

export async function loadCalls(
  root: Pipeline,
  read?: (id: string) => Promise<Pipeline | undefined>,
): Promise<CallCatalog> {
  const targets = new Map([[root.id, root]]);
  const seen = new Set([root.id]);
  const pending = callIds(root);

  for (const id of pending) {
    if (seen.has(id)) {
      continue;
    }

    seen.add(id);

    const target = await read?.(id);

    if (target !== undefined && target.id === id && functionTrigger(target) !== undefined) {
      targets.set(id, target);

      for (const next of callIds(target)) {
        pending.push(next);
      }
    }
  }

  return targets;
}

export function lockVariables<Result>(
  targets: CallCatalog,
  work: () => Promise<Result>,
): Promise<Result> {
  const ids = [...targets.values()]
    .filter((pipeline) => persistentNames(pipeline).length > 0)
    .map((pipeline) => pipeline.id)
    .sort();
  const locked = ids.reduceRight<() => Promise<Result>>((next, id) => () => serial(id, next), work);

  return locked();
}

export function callTarget(node: PipelineNode, catalog: CallCatalog): Pipeline {
  const id = String(node.options.pipeline);
  const target = catalog.get(id);

  if (target === undefined || functionTrigger(target) === undefined) {
    throw new Error(`호출할 함수 파이프라인을 찾을 수 없습니다: ${id}`);
  }

  return target;
}

export async function callArguments(
  node: PipelineNode,
  target: Pipeline,
  path: string,
  original = path,
): Promise<Record<string, Value>> {
  const args = argumentsOf(node);
  const entries = Object.entries(parametersOf(target));

  if (Object.keys(args).length !== entries.length) {
    throw new Error('함수 선언과 호출의 인자 이름이 다릅니다');
  }

  const values: Record<string, Value> = Object.create(null);

  for (const [name, kind] of entries) {
    if (!Object.hasOwn(args, name)) {
      throw new Error(`인자 '${name}'이 없습니다`);
    }

    const value = await evaluateForFile(args[name], path, name, original);

    if (typeOf(value) !== STATIC_TYPES[kind]) {
      throw new Error(`인자 '${name}'의 타입이 함수 선언과 다릅니다`);
    }

    values[name] = copyValue(value);
  }

  return values;
}

export function storeReturn(
  pipeline: Pipeline,
  node: PipelineNode,
  scope: RunScope,
  value: Value | undefined,
): void {
  if (node.options.into === undefined) {
    return;
  }

  const name = String(node.options.into);
  const declaration = Object.hasOwn(pipeline.variables ?? {}, name)
    ? pipeline.variables?.[name]
    : undefined;

  if (
    declaration === undefined ||
    value === undefined ||
    typeOf(value) !== STATIC_TYPES[declaration.type]
  ) {
    throw new Error(`반환값이 변수 '${name}'의 선언 타입과 다릅니다`);
  }

  scope.variables[name] = copyValue(value);
}

export function stageVariables(
  pending: PendingVariables,
  pipeline: Pipeline,
  scope: RunScope,
): void {
  const names = persistentNames(pipeline);

  if (names.length > 0) {
    const values = Object.fromEntries(
      names.map((name) => [name, copyValue(scope.variables[name])]),
    );

    pending.set(pipeline, values);
  }
}

export function adoptVariables(
  pending: PendingVariables,
  staged: PendingVariables,
  pipeline: Pipeline,
  scope: RunScope,
  except: unknown,
): void {
  for (const [name, value] of Object.entries(staged.get(pipeline) ?? {})) {
    if (name !== except) {
      scope.variables[name] = value;
    }
  }

  for (const [target, values] of staged) {
    pending.set(target, values);
  }
}

export async function saveVariables(
  store: VariableStore,
  pending: PendingVariables,
  cancelled: () => boolean,
): Promise<void> {
  const saved: PendingVariables = new Map();

  try {
    for (const [target, values] of pending) {
      const original = await store.load(target);

      if (cancelled()) {
        throw new Error(CANCELLED);
      }

      saved.set(target, original.values);
      await store.save(target, values);
    }

    if (cancelled()) {
      throw new Error(CANCELLED);
    }
  } catch (error) {
    const restore = [...saved.entries()].reverse();
    const failures: string[] = [];

    for (const [target, values] of restore) {
      try {
        await store.save(target, values);
      } catch {
        failures.push(target.name);
      }
    }

    if (failures.length > 0) {
      throw new Error(`변수 저장 실패 후 복원하지 못했습니다: ${failures.join(', ')}`, {
        cause: error,
      });
    }

    throw error;
  }
}
