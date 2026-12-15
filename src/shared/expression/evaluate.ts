import { findFunction, argumentProblem } from './functions/index.ts';
import { STEP_LIMIT } from './limits.ts';
import { binaryType, conditionType, unaryType } from './operators.ts';
import { checkShallow, valuesEqual } from './value.ts';
import {
  ExpressionError,
  placeAt,
  typeOf,
  type BinaryOperator,
  type Environment,
  type Expression,
  type Value,
} from './types.ts';

function compare(left: Value, right: Value): number {
  const first = left instanceof Date ? left.getTime() : (left as number | string);
  const second = right instanceof Date ? right.getTime() : (right as number | string);

  if (first < second) {
    return -1;
  }

  if (first > second) {
    return 1;
  }

  return 0;
}

function arithmetic(operator: BinaryOperator, left: number, right: number, at: number): number {
  if ((operator === '/' || operator === '%') && right === 0) {
    throw new ExpressionError('zero', at, '0으로 나눌 수 없습니다');
  }

  switch (operator) {
    case '-':
      return left - right;
    case '*':
      return left * right;
    case '/':
      return left / right;
    default:
      return left % right;
  }
}

function applyBinary(operator: BinaryOperator, left: Value, right: Value, at: number): Value {
  if (operator === '+') {
    return (left as number) + (right as number);
  }

  if (operator === '==') {
    return valuesEqual(left, right);
  }

  if (operator === '!=') {
    return !valuesEqual(left, right);
  }

  if (operator === '<' || operator === '<=' || operator === '>' || operator === '>=') {
    const order = compare(left, right);

    if (operator === '<') {
      return order < 0;
    }

    if (operator === '<=') {
      return order <= 0;
    }

    return operator === '>' ? order > 0 : order >= 0;
  }

  return arithmetic(operator, left as number, right as number, at);
}

export function evaluate(expression: Expression, environment: Environment): Value {
  let steps = 0;

  function visit(node: Expression): Value {
    steps += 1;

    if (steps > STEP_LIMIT) {
      throw new ExpressionError('limit', node.at, '계산 단계가 너무 많습니다');
    }

    const value = compute(node);
    checkShallow(value);

    if (typeof value === 'number' && !Number.isFinite(value)) {
      throw new ExpressionError('range', node.at, '계산 결과가 숫자가 아닙니다');
    }

    return value;
  }

  function logical(node: Extract<Expression, { kind: 'binary' }>): boolean {
    const left = visit(node.left);
    binaryType(node.operator, typeOf(left), 'boolean', node.at);

    if (node.operator === '&&' && left === false) {
      return false;
    }

    if (node.operator === '||' && left === true) {
      return true;
    }

    const right = visit(node.right);
    binaryType(node.operator, 'boolean', typeOf(right), node.at);

    return right as boolean;
  }

  function call(node: Extract<Expression, { kind: 'call' }>): Value {
    const spec = findFunction(node.name);

    if (spec === undefined) {
      throw new ExpressionError('function', node.at, `모르는 함수입니다: ${node.name}`);
    }

    const args = node.args.map(visit);
    const mismatch = argumentProblem(node.name, spec, args.map(typeOf), node.at);

    if (mismatch !== undefined) {
      throw mismatch;
    }

    try {
      return spec.run(args, environment);
    } catch (error) {
      if (error instanceof ExpressionError) {
        throw placeAt(error, node.at);
      }

      throw error;
    }
  }

  function buildMap(node: Extract<Expression, { kind: 'map' }>): Value {
    const result = new Map<string, Value>();

    for (const entry of node.entries) {
      const key = visit(entry.key);

      if (typeof key !== 'string') {
        throw new ExpressionError('type', entry.key.at, '맵의 키는 텍스트여야 합니다');
      }

      result.set(key, visit(entry.value));
    }

    return result;
  }

  function lookup(node: Extract<Expression, { kind: 'index' }>): Value {
    const target = visit(node.target);
    const index = visit(node.index);

    if (Array.isArray(target)) {
      if (typeof index !== 'number' || !Number.isInteger(index)) {
        throw new ExpressionError('type', node.at, '목록의 번호는 정수여야 합니다');
      }

      if (index < 0 || index >= target.length) {
        throw new ExpressionError('range', node.at, `목록 범위 밖의 번호입니다: ${index}`);
      }

      return target[index];
    }

    if (target instanceof Map) {
      if (typeof index !== 'string') {
        throw new ExpressionError('type', node.at, '맵의 키는 텍스트여야 합니다');
      }

      return fromMap(target, index, node.at);
    }

    throw new ExpressionError('type', node.at, '목록이나 맵에만 번호를 쓸 수 있습니다');
  }

  function member(node: Extract<Expression, { kind: 'member' }>): Value {
    const target = visit(node.target);

    if (!(target instanceof Map)) {
      throw new ExpressionError('type', node.at, '맵에만 .키를 쓸 수 있습니다');
    }

    return fromMap(target, node.name, node.at);
  }

  function fromMap(target: Map<string, Value>, key: string, at: number): Value {
    if (!target.has(key)) {
      throw new ExpressionError('range', at, `없는 키입니다: ${key}`);
    }

    return target.get(key) as Value;
  }

  function compute(node: Expression): Value {
    switch (node.kind) {
      case 'number':
      case 'text':
      case 'boolean':
        return node.value;
      case 'none':
        return null;
      case 'variable': {
        if (!Object.hasOwn(environment.variables, node.name)) {
          throw new ExpressionError('variable', node.at, `모르는 변수입니다: ${node.name}`);
        }

        return environment.variables[node.name];
      }
      case 'call':
        return call(node);
      case 'list':
        return node.items.map(visit);
      case 'map':
        return buildMap(node);
      case 'index':
        return lookup(node);
      case 'member':
        return member(node);
      case 'unary': {
        const operand = visit(node.operand);
        unaryType(node.operator, typeOf(operand), node.at);

        return node.operator === '-' ? -(operand as number) : !(operand as boolean);
      }
      case 'binary': {
        if (node.operator === '&&' || node.operator === '||') {
          return logical(node);
        }

        const left = visit(node.left);
        const right = visit(node.right);
        binaryType(node.operator, typeOf(left), typeOf(right), node.at);

        return applyBinary(node.operator, left, right, node.at);
      }
      case 'conditional': {
        const condition = visit(node.condition);
        conditionType(typeOf(condition), node.at);

        return condition === true ? visit(node.whenTrue) : visit(node.whenFalse);
      }
    }
  }

  return visit(expression);
}
