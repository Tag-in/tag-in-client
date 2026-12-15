import {
  ExpressionError,
  type BinaryOperator,
  type StaticType,
  type UnaryOperator,
} from './types.ts';

export const TYPE_NAMES: Record<StaticType, string> = {
  number: '숫자',
  text: '텍스트',
  boolean: '참/거짓',
  date: '날짜',
  none: '없음',
  list: '목록',
  map: '맵',
  any: '알 수 없는 값',
};

const ORDERED: readonly StaticType[] = ['number', 'text', 'date'];

const ARITHMETIC: readonly BinaryOperator[] = ['-', '*', '/', '%'];

const ORDERING: readonly BinaryOperator[] = ['<', '<=', '>', '>='];

function typeError(at: number, message: string): ExpressionError {
  return new ExpressionError('type', at, message);
}

function expectType(operator: string, expected: StaticType, actual: StaticType, at: number): void {
  if (actual === 'any' || actual === expected) {
    return;
  }

  const wanted = TYPE_NAMES[expected];
  const given = TYPE_NAMES[actual];

  throw typeError(at, `'${operator}'에는 ${wanted} 값이 필요한데 ${given} 값이 왔습니다`);
}

function plusType(left: StaticType, right: StaticType, at: number): StaticType {
  if (left === 'any' && right === 'any') {
    return 'any';
  }

  const known = left === 'any' ? right : left;

  if (known !== 'number' && known !== 'text') {
    throw typeError(at, `'+'에는 숫자나 텍스트만 쓸 수 있습니다 (${TYPE_NAMES[known]})`);
  }

  expectType('+', known, left, at);
  expectType('+', known, right, at);

  return known;
}

function sameType(operator: string, left: StaticType, right: StaticType, at: number): void {
  if (left !== 'any' && right !== 'any' && left !== right) {
    const names = `${TYPE_NAMES[left]}, ${TYPE_NAMES[right]}`;

    throw typeError(at, `'${operator}'로 서로 다른 종류의 값을 비교할 수 없습니다 (${names})`);
  }
}

function orderedType(operator: string, type: StaticType, at: number): void {
  if (type !== 'any' && !ORDERED.includes(type)) {
    throw typeError(at, `'${operator}'로 ${TYPE_NAMES[type]} 값의 크기를 비교할 수 없습니다`);
  }
}

export function binaryType(
  operator: BinaryOperator,
  left: StaticType,
  right: StaticType,
  at: number,
): StaticType {
  if (operator === '+') {
    return plusType(left, right, at);
  }

  if (ARITHMETIC.includes(operator)) {
    expectType(operator, 'number', left, at);
    expectType(operator, 'number', right, at);

    return 'number';
  }

  if (operator === '&&' || operator === '||') {
    expectType(operator, 'boolean', left, at);
    expectType(operator, 'boolean', right, at);

    return 'boolean';
  }

  sameType(operator, left, right, at);

  if (ORDERING.includes(operator)) {
    orderedType(operator, left, at);
    orderedType(operator, right, at);
  }

  return 'boolean';
}

export function unaryType(operator: UnaryOperator, operand: StaticType, at: number): StaticType {
  if (operator === '-') {
    expectType(operator, 'number', operand, at);

    return 'number';
  }

  expectType(operator, 'boolean', operand, at);

  return 'boolean';
}

export function conditionType(type: StaticType, at: number): void {
  expectType('?', 'boolean', type, at);
}
