import { isDay, localDay } from './day.ts';
import { regexPattern } from './pattern.ts';
import { expressionError, tokenize, type Token } from './tokens.ts';
import type { FileFacts } from './types.ts';

export const EXPRESSION_LENGTH_LIMIT = 1000;

const DEPTH_LIMIT = 20;

const DAY_MS = 24 * 60 * 60 * 1000;

const BYTE_UNITS: Record<string, number> = {
  KB: 1024,
  MB: 1024 ** 2,
  GB: 1024 ** 3,
};

export type Check = (facts: FileFacts, now: Date) => boolean;

type ValueType = 'text' | 'number' | 'date';

interface Operand {
  type: ValueType;
  at: number;
  read: (facts: FileFacts, now: Date) => string | number | Date;
  literal?: string;
  isExtension?: true;
}

function normalize(text: string): string {
  return text.normalize('NFC').toLowerCase();
}

function stemOf(name: string): string {
  const dot = name.lastIndexOf('.');

  return dot > 0 ? name.slice(0, dot) : name;
}

const VARIABLES: Record<string, Omit<Operand, 'at'>> = {
  name: { type: 'text', read: (facts) => facts.name },
  stem: { type: 'text', read: (facts) => stemOf(facts.name) },
  ext: { type: 'text', read: (facts) => facts.extension, isExtension: true },
  kind: { type: 'text', read: (facts) => facts.kind },
  folder: { type: 'text', read: (facts) => facts.folder },
  content: { type: 'text', read: (facts) => facts.content ?? '' },
  size: { type: 'number', read: (facts) => facts.size },
  created: { type: 'date', read: (facts) => facts.createdAt },
  modified: { type: 'date', read: (facts) => facts.modifiedAt },
  taken: { type: 'date', read: (facts) => facts.takenAt ?? facts.modifiedAt },
  width: { type: 'number', read: (facts) => facts.width ?? 0 },
  height: { type: 'number', read: (facts) => facts.height ?? 0 },
};

const TEXT_TESTS: Record<string, (text: string, part: string) => boolean> = {
  contains: (text, part) => text.includes(part),
  startsWith: (text, part) => text.startsWith(part),
  endsWith: (text, part) => text.endsWith(part),
};

const ORDERINGS: Record<string, (order: number) => boolean> = {
  '>': (order) => order > 0,
  '>=': (order) => order >= 0,
  '<': (order) => order < 0,
  '<=': (order) => order <= 0,
};

function unquote(token: Token): string {
  const inner = token.text.slice(1, -1);

  return inner.replace(/\\(.)/gs, '$1');
}

function toNumber(text: string): number {
  const unit = text.slice(-2).toUpperCase();

  if (Object.hasOwn(BYTE_UNITS, unit)) {
    return Number(text.slice(0, -2)) * BYTE_UNITS[unit];
  }

  return Number(text);
}

function comparable(operand: Operand, facts: FileFacts, now: Date): string | number {
  const value = operand.read(facts, now);

  if (value instanceof Date) {
    return localDay(value);
  }

  if (typeof value === 'number') {
    return value;
  }

  return normalize(value);
}

function checkPair(left: Operand, right: Operand): void {
  if (left.type === right.type) {
    return;
  }

  const [date, other] = left.type === 'date' ? [left, right] : [right, left];

  if (date.type !== 'date' || other.literal === undefined) {
    throw expressionError(right.at, '종류가 다른 값은 비교할 수 없습니다');
  }

  if (!isDay(other.literal)) {
    throw expressionError(other.at, '날짜는 "2026-01-31" 형식으로 씁니다');
  }
}

function withoutDot(value: string | number): string | number {
  return typeof value === 'string' ? value.replace(/^\./, '') : value;
}

function reader(operand: Operand, other: Operand) {
  return (facts: FileFacts, now: Date): string | number => {
    const value = comparable(operand, facts, now);

    return other.isExtension ? withoutDot(value) : value;
  };
}

function compare(left: Operand, operator: Token, right: Operand): Check {
  checkPair(left, right);

  const readLeft = reader(left, right);
  const readRight = reader(right, left);

  if (operator.text === '==') {
    return (facts, now) => readLeft(facts, now) === readRight(facts, now);
  }

  if (operator.text === '!=') {
    return (facts, now) => readLeft(facts, now) !== readRight(facts, now);
  }

  const isOrdered = left.type !== 'text' || right.type !== 'text';

  if (!isOrdered) {
    throw expressionError(operator.at, '글자는 크고 작음을 비교할 수 없습니다');
  }

  const holds = ORDERINGS[operator.text];

  return (facts, now) => {
    const first = readLeft(facts, now);
    const second = readRight(facts, now);
    const isBigger = first > second ? 1 : 0;
    const isSmaller = first < second ? 1 : 0;

    return holds(isBigger - isSmaller);
  };
}

class Parser {
  private readonly tokens: Token[];
  private index = 0;
  private depth = 0;

  constructor(source: string) {
    this.tokens = tokenize(source);
  }

  parse(): Check {
    const check = this.either();

    if (this.peek().kind !== 'end') {
      throw expressionError(this.peek().at, `'${this.peek().text}' 앞에 && 또는 ||가 필요합니다`);
    }

    return check;
  }

  private peek(): Token {
    return this.tokens[this.index];
  }

  private next(): Token {
    const token = this.peek();

    if (token.kind !== 'end') {
      this.index += 1;
    }

    return token;
  }

  private take(text: string): boolean {
    if (this.peek().text !== text) {
      return false;
    }

    this.index += 1;

    return true;
  }

  private expect(text: string): void {
    if (!this.take(text)) {
      throw expressionError(this.peek().at, `'${text}'가 필요합니다`);
    }
  }

  private either(): Check {
    const checks = [this.both()];

    while (this.take('||')) {
      checks.push(this.both());
    }

    return (facts, now) => checks.some((check) => check(facts, now));
  }

  private both(): Check {
    const checks = [this.unary()];

    while (this.take('&&')) {
      checks.push(this.unary());
    }

    return (facts, now) => checks.every((check) => check(facts, now));
  }

  private unary(): Check {
    const { at } = this.peek();

    this.depth += 1;

    if (this.depth > DEPTH_LIMIT) {
      throw expressionError(at, `괄호와 !는 ${DEPTH_LIMIT}단계까지 겹칠 수 있습니다`);
    }

    const check = this.primary();

    this.depth -= 1;

    return check;
  }

  private primary(): Check {
    if (this.take('!')) {
      const inner = this.unary();

      return (facts, now) => !inner(facts, now);
    }

    if (this.take('(')) {
      const inner = this.either();

      this.expect(')');

      return inner;
    }

    return this.comparison();
  }

  private comparison(): Check {
    const left = this.operand();

    if (this.take('.')) {
      const method = this.next();

      this.expect('(');

      const check = this.textCheck(left, method);

      this.expect(')');

      return check;
    }

    const operator = this.next();

    if (operator.text === '==' || operator.text === '!=') {
      return compare(left, operator, this.operand());
    }

    if (Object.hasOwn(ORDERINGS, operator.text)) {
      return compare(left, operator, this.operand());
    }

    if (operator.text === 'in') {
      return this.membership(left);
    }

    return this.textCheck(left, operator);
  }

  private textCheck(left: Operand, method: Token): Check {
    const isTextTest = Object.hasOwn(TEXT_TESTS, method.text);

    if (!isTextTest && method.text !== 'matches') {
      throw expressionError(method.at, '비교 방법이 필요합니다. 예: ==, >, contains, matches');
    }

    if (left.type !== 'text') {
      throw expressionError(method.at, `${method.text}는 글자에만 씁니다`);
    }

    if (method.text === 'matches') {
      return this.pattern(left);
    }

    const right = this.operand();

    if (right.type !== 'text') {
      throw expressionError(right.at, '따옴표로 감싼 글자가 필요합니다');
    }

    const test = TEXT_TESTS[method.text];
    const readLeft = reader(left, right);
    const readRight = reader(right, left);

    return (facts, now) => test(String(readLeft(facts, now)), String(readRight(facts, now)));
  }

  private pattern(left: Operand): Check {
    const token = this.next();

    if (token.kind !== 'regex') {
      throw expressionError(token.at, 'matches 뒤에는 /정규식/을 씁니다');
    }

    let pattern: RegExp;

    try {
      pattern = regexPattern(token.text.slice(1, -1));
    } catch {
      throw expressionError(token.at, '정규식이 잘못됐습니다');
    }

    return (facts, now) => {
      const text = String(left.read(facts, now));

      return pattern.test(text.normalize('NFC'));
    };
  }

  private membership(left: Operand): Check {
    this.expect('[');

    const checks: Check[] = [];

    do {
      const item = this.operand();
      const equals: Token = { kind: 'symbol', text: '==', at: item.at };

      checks.push(compare(left, equals, item));
    } while (this.take(','));

    this.expect(']');

    return (facts, now) => checks.some((check) => check(facts, now));
  }

  private operand(): Operand {
    const token = this.next();
    const { at } = token;

    if (token.kind === 'string') {
      const literal = unquote(token);

      return { type: 'text', at, literal, read: () => literal };
    }

    if (token.kind === 'number') {
      const number = toNumber(token.text);

      return { type: 'number', at, read: () => number };
    }

    if (token.text === 'age') {
      return this.age(at);
    }

    if (Object.hasOwn(VARIABLES, token.text)) {
      return { ...VARIABLES[token.text], at };
    }

    if (token.kind === 'word') {
      throw expressionError(at, `모르는 이름 '${token.text}'. 글자는 따옴표로 감쌉니다`);
    }

    throw expressionError(at, '값이 필요합니다');
  }

  private age(at: number): Operand {
    this.expect('(');

    const date = this.operand();

    if (date.type !== 'date') {
      throw expressionError(date.at, 'age에는 created, modified, taken을 넣습니다');
    }

    this.expect(')');

    return {
      type: 'number',
      at,
      read: (facts, now) => {
        const value = date.read(facts, now) as Date;

        return (now.getTime() - value.getTime()) / DAY_MS;
      },
    };
  }
}

export function parseExpression(source: string): Check {
  if (source.length > EXPRESSION_LENGTH_LIMIT) {
    throw new Error(`조건식은 ${EXPRESSION_LENGTH_LIMIT}자까지 쓸 수 있습니다`);
  }

  const parser = new Parser(source);

  return parser.parse();
}

export function expressionProblem(source: string): string | undefined {
  try {
    parseExpression(source);

    return undefined;
  } catch (error) {
    return (error as Error).message;
  }
}
