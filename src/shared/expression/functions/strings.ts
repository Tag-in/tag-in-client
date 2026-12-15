import { PAD_LENGTH_LIMIT } from '../limits.ts';
import { problem, type FunctionSpec } from '../types.ts';

function characters(text: string): string[] {
  return Array.from(text.normalize('NFC'));
}

function normalized(text: unknown): string {
  return (text as string).normalize('NFC');
}

export const STRING_FUNCTIONS: Record<string, FunctionSpec> = {
  len: {
    params: ['text'],
    optional: 0,
    returns: 'number',
    run: (args) => {
      const [text] = args as string[];

      return characters(text).length;
    },
  },
  upper: {
    params: ['text'],
    optional: 0,
    returns: 'text',
    run: (args) => {
      const [text] = args as string[];

      return text.toUpperCase();
    },
  },
  lower: {
    params: ['text'],
    optional: 0,
    returns: 'text',
    run: (args) => {
      const [text] = args as string[];

      return text.toLowerCase();
    },
  },
  trim: {
    params: ['text'],
    optional: 0,
    returns: 'text',
    run: (args) => {
      const [text] = args as string[];

      return text.trim();
    },
  },
  replace: {
    params: ['text', 'text', 'text'],
    optional: 0,
    returns: 'text',
    run: (args) => {
      const [text, find, replacement] = args as string[];

      if (find === '') {
        throw problem('range', '찾을 글자가 비어 있습니다');
      }

      return text.replaceAll(find, () => replacement);
    },
  },
  substr: {
    params: ['text', 'number', 'number'],
    optional: 1,
    returns: 'text',
    run: (args) => {
      const [text, start, length] = args as [string, number, number | undefined];
      const letters = characters(text);
      const end = length === undefined ? letters.length : start + length;

      const isWhole = Number.isInteger(start) && (length === undefined || Number.isInteger(length));

      if (!isWhole || start < 0 || start > letters.length || end < start || end > letters.length) {
        throw problem('range', '글자 범위를 벗어났습니다');
      }

      return letters.slice(start, end).join('');
    },
  },
  contains: {
    params: ['text', 'text'],
    optional: 0,
    returns: 'boolean',
    run: (args) => {
      const [text, part] = args;

      return normalized(text).includes(normalized(part));
    },
  },
  startsWith: {
    params: ['text', 'text'],
    optional: 0,
    returns: 'boolean',
    run: (args) => {
      const [text, part] = args;

      return normalized(text).startsWith(normalized(part));
    },
  },
  endsWith: {
    params: ['text', 'text'],
    optional: 0,
    returns: 'boolean',
    run: (args) => {
      const [text, part] = args;

      return normalized(text).endsWith(normalized(part));
    },
  },
  padStart: {
    params: ['text', 'number', 'text'],
    optional: 0,
    returns: 'text',
    run: (args) => {
      const [text, length, fill] = args as [string, number, string];

      if (!Number.isInteger(length) || length < 0 || length > PAD_LENGTH_LIMIT) {
        throw problem('range', `길이는 0부터 ${PAD_LENGTH_LIMIT} 사이의 정수여야 합니다`);
      }

      if (fill === '') {
        throw problem('range', '채울 글자가 비어 있습니다');
      }

      return text.padStart(length, fill);
    },
  },
};
