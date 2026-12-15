import { EXPRESSION_LENGTH_LIMIT, NESTING_LIMIT } from './limits.ts';
import { tokenize, type Token } from './tokens.ts';
import {
  ExpressionError,
  type BinaryOperator,
  type Expression,
  type UnaryOperator,
} from './types.ts';

const BINARY_LEVELS: readonly (readonly string[])[] = [
  ['||'],
  ['&&'],
  ['==', '!='],
  ['<', '<=', '>', '>='],
  ['+', '-'],
  ['*', '/', '%'],
];

interface Cursor {
  tokens: Token[];
  index: number;
}

function peek(cursor: Cursor): Token {
  return cursor.tokens[cursor.index];
}

function isSymbol(token: Token, symbol: string): boolean {
  return token.kind === 'symbol' && token.text === symbol;
}

function advance(cursor: Cursor): Token {
  const token = peek(cursor);
  cursor.index += 1;

  return token;
}

function expectSymbol(cursor: Cursor, symbol: string): void {
  const token = peek(cursor);

  if (!isSymbol(token, symbol)) {
    throw new ExpressionError('syntax', token.at, `'${symbol}'가 필요합니다`);
  }

  advance(cursor);
}

function enter(depth: number, at: number): void {
  if (depth > NESTING_LIMIT) {
    throw new ExpressionError('limit', at, `식은 ${NESTING_LIMIT}단계까지만 겹칠 수 있습니다`);
  }
}

function parseArguments(cursor: Cursor, depth: number): Expression[] {
  const args: Expression[] = [];

  if (isSymbol(peek(cursor), ')')) {
    advance(cursor);

    return args;
  }

  while (true) {
    args.push(parseConditional(cursor, depth + 1));

    if (isSymbol(peek(cursor), ',')) {
      advance(cursor);
      continue;
    }

    expectSymbol(cursor, ')');

    return args;
  }
}

function parseName(cursor: Cursor, token: Token, depth: number): Expression {
  if (token.text === 'true' || token.text === 'false') {
    return { kind: 'boolean', at: token.at, value: token.text === 'true' };
  }

  if (token.text === 'none') {
    return { kind: 'none', at: token.at };
  }

  if (isSymbol(peek(cursor), '(')) {
    advance(cursor);
    const args = parseArguments(cursor, depth);

    return { kind: 'call', at: token.at, name: token.text, args };
  }

  return { kind: 'variable', at: token.at, name: token.text };
}

function parseList(cursor: Cursor, at: number, depth: number): Expression {
  const items: Expression[] = [];

  if (isSymbol(peek(cursor), ']')) {
    advance(cursor);

    return { kind: 'list', at, items };
  }

  while (true) {
    items.push(parseConditional(cursor, depth + 1));

    if (isSymbol(peek(cursor), ',')) {
      advance(cursor);
      continue;
    }

    expectSymbol(cursor, ']');

    return { kind: 'list', at, items };
  }
}

function parseMap(cursor: Cursor, at: number, depth: number): Expression {
  const entries: { key: Expression; value: Expression }[] = [];

  if (isSymbol(peek(cursor), '}')) {
    advance(cursor);

    return { kind: 'map', at, entries };
  }

  while (true) {
    const key = parseBinary(cursor, 0, depth + 1);
    expectSymbol(cursor, ':');
    const value = parseConditional(cursor, depth + 1);
    entries.push({ key, value });

    if (isSymbol(peek(cursor), ',')) {
      advance(cursor);
      continue;
    }

    expectSymbol(cursor, '}');

    return { kind: 'map', at, entries };
  }
}

function parsePrimary(cursor: Cursor, depth: number): Expression {
  const token = advance(cursor);

  if (token.kind === 'number') {
    return { kind: 'number', at: token.at, value: Number(token.text) };
  }

  if (token.kind === 'text') {
    return { kind: 'text', at: token.at, value: token.text };
  }

  if (token.kind === 'name') {
    return parseName(cursor, token, depth);
  }

  if (isSymbol(token, '[')) {
    return parseList(cursor, token.at, depth);
  }

  if (isSymbol(token, '{')) {
    return parseMap(cursor, token.at, depth);
  }

  if (isSymbol(token, '(')) {
    const inner = parseConditional(cursor, depth + 1);
    expectSymbol(cursor, ')');

    return inner;
  }

  throw new ExpressionError('syntax', token.at, '값이 필요합니다');
}

function parsePostfix(cursor: Cursor, depth: number): Expression {
  let target = parsePrimary(cursor, depth);

  while (true) {
    const token = peek(cursor);

    if (isSymbol(token, '[')) {
      advance(cursor);
      const index = parseConditional(cursor, depth + 1);
      expectSymbol(cursor, ']');
      target = { kind: 'index', at: token.at, target, index };
      continue;
    }

    if (isSymbol(token, '.')) {
      advance(cursor);
      const name = advance(cursor);

      if (name.kind !== 'name') {
        throw new ExpressionError('syntax', name.at, '키 이름이 필요합니다');
      }

      target = { kind: 'member', at: token.at, target, name: name.text };
      continue;
    }

    return target;
  }
}

function parseUnary(cursor: Cursor, depth: number): Expression {
  enter(depth, peek(cursor).at);
  const token = peek(cursor);

  if (isSymbol(token, '-') || isSymbol(token, '!')) {
    advance(cursor);
    const operand = parseUnary(cursor, depth + 1);

    return { kind: 'unary', at: token.at, operator: token.text as UnaryOperator, operand };
  }

  return parsePostfix(cursor, depth);
}

function parseBinary(cursor: Cursor, level: number, depth: number): Expression {
  if (level === BINARY_LEVELS.length) {
    return parseUnary(cursor, depth);
  }

  let left = parseBinary(cursor, level + 1, depth);

  while (peek(cursor).kind === 'symbol' && BINARY_LEVELS[level].includes(peek(cursor).text)) {
    const operator = advance(cursor);
    const right = parseBinary(cursor, level + 1, depth);

    left = {
      kind: 'binary',
      at: operator.at,
      operator: operator.text as BinaryOperator,
      left,
      right,
    };
  }

  return left;
}

function parseConditional(cursor: Cursor, depth: number): Expression {
  enter(depth, peek(cursor).at);
  const condition = parseBinary(cursor, 0, depth);
  const question = peek(cursor);

  if (!isSymbol(question, '?')) {
    return condition;
  }

  advance(cursor);
  const whenTrue = parseConditional(cursor, depth + 1);
  expectSymbol(cursor, ':');
  const whenFalse = parseConditional(cursor, depth + 1);

  return { kind: 'conditional', at: question.at, condition, whenTrue, whenFalse };
}

export function parseExpression(source: string): Expression {
  if (source.length > EXPRESSION_LENGTH_LIMIT) {
    throw new ExpressionError('limit', 0, `식은 ${EXPRESSION_LENGTH_LIMIT}자까지만 쓸 수 있습니다`);
  }

  const cursor: Cursor = { tokens: tokenize(source), index: 0 };

  if (peek(cursor).kind === 'end') {
    throw new ExpressionError('syntax', 0, '식이 비어 있습니다');
  }

  const expression = parseConditional(cursor, 0);
  const rest = peek(cursor);

  if (rest.kind !== 'end') {
    throw new ExpressionError('syntax', rest.at, '식이 여기서 끝나야 합니다');
  }

  return expression;
}
