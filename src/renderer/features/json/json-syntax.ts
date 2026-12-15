export interface SyntaxProblem {
  line: number;
  start: number;
  end: number;
}

const SPACE = /[ \t\r\n]*/y;

const STRING = /"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"/y;

const SCALAR = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null/y;

function errorOffset(text: string): number {
  let offset = 0;

  function read(pattern: RegExp): boolean {
    pattern.lastIndex = offset;

    if (!pattern.test(text)) {
      return false;
    }

    offset = pattern.lastIndex;

    return true;
  }

  function take(character: string): boolean {
    read(SPACE);

    if (text[offset] !== character) {
      return false;
    }

    offset += 1;

    return true;
  }

  function list(close: string, item: () => boolean): boolean {
    if (take(close)) {
      return true;
    }

    do {
      if (!item()) {
        return false;
      }
    } while (take(','));

    return take(close);
  }

  function member(): boolean {
    read(SPACE);

    return read(STRING) && take(':') && value();
  }

  function value(): boolean {
    if (take('{')) {
      return list('}', member);
    }

    if (take('[')) {
      return list(']', value);
    }

    return read(STRING) || read(SCALAR);
  }

  if (value()) {
    read(SPACE);
  }

  return offset;
}

export function syntaxProblem(text: string): SyntaxProblem | undefined {
  try {
    JSON.parse(text);

    return undefined;
  } catch {
    const offset = errorOffset(text);
    const before = text.slice(0, offset).split('\n');
    const start = text.lastIndexOf('\n', offset - 1) + 1;
    const newline = text.indexOf('\n', offset);
    const end = newline === -1 ? text.length : newline;

    return { line: before.length, start: offset === 0 ? 0 : start, end };
  }
}
