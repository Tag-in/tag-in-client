export type TokenKind = 'number' | 'string' | 'regex' | 'word' | 'symbol' | 'end';

export interface Token {
  kind: TokenKind;
  text: string;
  at: number;
}

const PATTERNS: [TokenKind | 'space', RegExp][] = [
  ['space', /\s+/y],
  ['number', /\d+(?:\.\d+)?(?:KB|MB|GB)?/iy],
  ['string', /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/y],
  ['regex', /\/(?:\\.|\[(?:\\.|[^\]\\])*\]|[^/\\[])+\//y],
  ['word', /[A-Za-z_]\w*/y],
  ['symbol', /&&|\|\||==|!=|>=|<=|[<>!()[\],.]/y],
];

const HINTS: Record<string, string> = {
  '"': '따옴표가 닫히지 않았습니다',
  "'": '따옴표가 닫히지 않았습니다',
  '/': '정규식을 /로 닫아 주세요',
  '=': '같은지 비교하려면 ==를 씁니다',
  '&': '"그리고"는 &&를 씁니다',
  '|': '"또는"은 ||를 씁니다',
};

export function expressionError(at: number, message: string): Error {
  return new Error(`${at + 1}번째 글자: ${message}`);
}

export function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let at = 0;

  while (at < source.length) {
    const found = PATTERNS.find(([, pattern]) => {
      pattern.lastIndex = at;

      return pattern.test(source);
    });

    if (found === undefined) {
      const character = source[at];

      throw expressionError(at, HINTS[character] ?? `'${character}'는 쓸 수 없습니다`);
    }

    const [kind, pattern] = found;
    const end = pattern.lastIndex;

    if (kind !== 'space') {
      tokens.push({ kind, text: source.slice(at, end), at });
    }

    at = end;
  }

  tokens.push({ kind: 'end', text: '', at });

  return tokens;
}
