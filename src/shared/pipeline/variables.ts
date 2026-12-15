import { parametersOf } from './functions.ts';
import { VARIABLE_TYPES } from '../template/index.ts';
import { checkValue, type StaticType, type Value } from '../expression/index.ts';
import { ERROR_PORT } from './node-types/index.ts';
import type { Pipeline, VariableDeclaration, VariableKind } from './types.ts';

const KINDS: readonly VariableKind[] = ['number', 'text', 'bool', 'list', 'map'];

export const NAME_PATTERN = /^[\p{L}_][\p{L}\p{N}_]*$/u;

export const RESERVED_NAMES: ReadonlySet<string> = new Set([
  ...Object.keys(VARIABLE_TYPES),
  'error',
  'errorNode',
  'true',
  'false',
  'none',
]);

export const STATIC_TYPES: Record<VariableKind, StaticType> = {
  number: 'number',
  text: 'text',
  bool: 'boolean',
  list: 'list',
  map: 'map',
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toValue(raw: unknown): Value {
  if (Array.isArray(raw)) {
    return raw.map(toValue);
  }

  if (isPlainObject(raw)) {
    return new Map(Object.entries(raw).map(([key, item]) => [key, toValue(item)]));
  }

  if (raw === null || typeof raw === 'string' || typeof raw === 'boolean') {
    return raw;
  }

  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw;
  }

  throw new Error('JSON으로 쓸 수 없는 값입니다');
}

function matchesKind(kind: VariableKind, value: Value): boolean {
  if (kind === 'number') {
    return typeof value === 'number';
  }

  if (kind === 'text') {
    return typeof value === 'string';
  }

  if (kind === 'bool') {
    return typeof value === 'boolean';
  }

  if (kind === 'list') {
    return Array.isArray(value);
  }

  return value instanceof Map;
}

export function initialValue(declaration: VariableDeclaration): Value {
  return toValue(declaration.initial);
}

export function persistedValue(declaration: VariableDeclaration, raw: unknown): Value | undefined {
  try {
    const value = toValue(raw);

    if (!matchesKind(declaration.type, value)) {
      return undefined;
    }

    checkValue(value);

    return value;
  } catch {
    return undefined;
  }
}

function declarationProblem(name: string, declaration: unknown): string | undefined {
  if (!NAME_PATTERN.test(name)) {
    return `변수 이름 '${name}'은 글자, 숫자, _만 쓸 수 있고 숫자로 시작할 수 없습니다`;
  }

  if (RESERVED_NAMES.has(name)) {
    return `변수 이름 '${name}'은 내장 이름과 같아 쓸 수 없습니다`;
  }

  if (!isPlainObject(declaration)) {
    return `변수 '${name}'의 선언은 객체여야 합니다`;
  }

  const unknownKey = Object.keys(declaration).find((key) => {
    return !['type', 'initial', 'persistent'].includes(key);
  });

  if (unknownKey !== undefined) {
    return `변수 '${name}': 모르는 필드 '${unknownKey}'`;
  }

  const kind = declaration.type as VariableKind;

  if (!KINDS.includes(kind)) {
    return `변수 '${name}'의 타입은 ${KINDS.join(', ')} 중 하나여야 합니다`;
  }

  if (declaration.persistent !== undefined && typeof declaration.persistent !== 'boolean') {
    return `변수 '${name}'의 persistent는 참/거짓이어야 합니다`;
  }

  try {
    const value = initialValue(declaration as unknown as VariableDeclaration);

    if (!matchesKind(kind, value)) {
      return `변수 '${name}'의 초기값이 타입(${kind})과 다릅니다`;
    }

    checkValue(value);
  } catch (error) {
    return `변수 '${name}'의 초기값: ${(error as Error).message}`;
  }

  return undefined;
}

export function variablesProblem(variables: unknown): string | undefined {
  if (variables === undefined) {
    return undefined;
  }

  if (!isPlainObject(variables)) {
    return 'variables는 객체여야 합니다';
  }

  for (const [name, declaration] of Object.entries(variables)) {
    const problem = declarationProblem(name, declaration);

    if (problem !== undefined) {
      return problem;
    }
  }

  return undefined;
}

export function variableTypesOf(
  variables: Record<string, VariableDeclaration> | undefined,
): Record<string, StaticType> {
  const types: Record<string, StaticType> = {};

  for (const [name, declaration] of Object.entries(variables ?? {})) {
    types[name] = STATIC_TYPES[declaration.type];
  }

  return types;
}

export function scopeTypesOf(pipeline: Pipeline): Record<string, StaticType> {
  const parameters = Object.entries(parametersOf(pipeline));
  const parameterTypes = Object.fromEntries(
    parameters.map(([name, kind]) => [name, STATIC_TYPES[kind]]),
  );
  const types = { ...variableTypesOf(pipeline.variables), ...parameterTypes };

  const hasErrorEdge = pipeline.edges.some((edge) => edge.fromPort === ERROR_PORT);

  if (hasErrorEdge) {
    types.error = 'text';
    types.errorNode = 'text';
  }

  return types;
}
