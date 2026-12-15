import {
  checkValue,
  copyValue,
  parseExpression,
  typeOf,
  variableNames,
  type Value,
} from '../../../shared/expression/index.ts';
import { initialValue } from '../../../shared/pipeline/index.ts';
import { isVariable } from '../../../shared/template/index.ts';
import type { Pipeline, PipelineNode } from '../pipeline/index.ts';
import { evaluateValue, fileValues } from '../template/index.ts';
import type { RunScope } from './scope.ts';

const KIND_OF_TYPE: Record<string, string> = {
  number: 'number',
  text: 'text',
  boolean: 'bool',
  list: 'list',
  map: 'map',
};

async function evaluateFor(source: string, path: string): Promise<Value> {
  const usesFile = variableNames(parseExpression(source)).some(isVariable);
  const values = usesFile ? await fileValues(path) : {};

  return evaluateValue(source, values, '값');
}

function combine(kind: string, current: Value, given: Value): Value {
  if (kind === 'number' || kind === 'text') {
    return (current as number) + (given as number);
  }

  if (kind === 'list') {
    return [...(current as Value[]), given];
  }

  throw new Error('참/거짓과 맵 변수에는 더하기를 쓸 수 없습니다');
}

export async function applySet(
  pipeline: Pipeline,
  node: PipelineNode,
  path: string,
  scope: RunScope,
): Promise<void> {
  const name = node.options.name as string;
  const declaration = pipeline.variables?.[name];

  if (declaration === undefined) {
    throw new Error(`선언하지 않은 변수입니다: ${name}`);
  }

  if (node.options.operation === 'delete') {
    scope.variables[name] = copyValue(initialValue(declaration));

    return;
  }

  const given = await evaluateFor(node.options.value as string, path);
  const givenKind = KIND_OF_TYPE[typeOf(given)];

  if (node.options.operation === 'add') {
    if (declaration.type !== 'list' && givenKind !== declaration.type) {
      throw new Error(
        `변수 '${name}'(${declaration.type})에 ${typeOf(given)} 값을 더할 수 없습니다`,
      );
    }

    const result = combine(declaration.type, scope.variables[name], copyValue(given));

    checkValue(result);
    scope.variables[name] = result;

    return;
  }

  if (givenKind !== declaration.type) {
    throw new Error(`변수 '${name}'(${declaration.type})에 ${typeOf(given)} 값을 넣을 수 없습니다`);
  }

  const stored = copyValue(given);

  checkValue(stored);
  scope.variables[name] = stored;
}
