import { ExpressionError } from './types.ts';

export type TokenKind = 'number' | 'text' | 'name' | 'symbol' | 'end';

export interface Token {
  kind: TokenKind;
  text: string;
  at: number;
}

const NUMBER = /\d+(\.\d+)?/y;

const NAME = /[\p{L}_][\p{L}\p{N}_]*/uy;

const SYMBOLS = [
  '==',
  '!=',
  '<=',
  '>=',
  '&&',
  '||',
  '+',
  '-',
  '*',
  '/',
  '%',
  '(',
  ')',
  '[',
  ']',
  '{',
  '}',
  '.',
  ',',
  '?',
  ':',
  '!',
  '<',
  '>',
];

const ESCAPES: Record<string, string> = {
  '"': '"',
  "'": "'",
  '\\': '\\',
  n: '\n',
  t: '\t',
};

function matchAt(pattern: RegExp, source: string, index: number): string | undefined {
  pattern.lastIndex = index;
  const found = pattern.exec(source);

  return found?.[0];
}

interface ReadText {
  token: Token;
  next: number;
}

function readText(source: string, start: number): ReadText {
  const quote = source[start];
  let value = '';
  let index = start + 1;

  while (index < source.length) {
    const char = source[index];

    if (char === quote) {
      return { token: { kind: 'text', text: value, at: start }, next: index + 1 };
    }

    if (char === '\\') {
      const escaped = ESCAPES[source[index + 1] ?? ''];

      if (escaped === undefined) {
        throw new ExpressionError('syntax', index, '알 수 없는 이스케이프입니다');
      }

      value += escaped;
      index += 2;
    } else {
      value += char;
      index += 1;
    }
  }

  throw new ExpressionError('syntax', start, '텍스트가 닫히지 않았습니다');
}

export function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let index = 0;

  while (index < source.length) {
    const char = source[index];

    if (/\s/.test(char)) {
      index += 1;
      continue;
    }

    if (char === '"' || char === "'") {
      const read = readText(source, index);
      tokens.push(read.token);
      index = read.next;
      continue;
    }

    const number = matchAt(NUMBER, source, index);

    if (number !== undefined) {
      tokens.push({ kind: 'number', text: number, at: index });
      index += number.length;
      continue;
    }

    const name = matchAt(NAME, source, index);

    if (name !== undefined) {
      tokens.push({ kind: 'name', text: name, at: index });
      index += name.length;
      continue;
    }

    const symbol = SYMBOLS.find((candidate) => source.startsWith(candidate, index));

    if (symbol === undefined) {
      throw new ExpressionError('syntax', index, `알 수 없는 글자입니다: ${char}`);
    }

    tokens.push({ kind: 'symbol', text: symbol, at: index });
    index += symbol.length;
  }

  tokens.push({ kind: 'end', text: '', at: source.length });

  return tokens;
}
