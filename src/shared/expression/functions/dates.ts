import { formatPattern, PATTERN_TOKENS } from '../format.ts';
import { problem, type FunctionSpec } from '../types.ts';

const REGEX_SPECIAL = /[.*+?^${}()|[\]\\]/g;

const DIGITS: Record<string, number> = { YYYY: 4, MM: 2, DD: 2, HH: 2, mm: 2, ss: 2 };

function patternToRegex(pattern: string): { source: RegExp; tokens: string[] } {
  const tokens: string[] = [];
  let source = '';
  let last = 0;

  for (const match of pattern.matchAll(PATTERN_TOKENS)) {
    const literal = pattern.slice(last, match.index);
    source += literal.replace(REGEX_SPECIAL, '\\$&');
    source += `(\\d{${DIGITS[match[0]]}})`;
    tokens.push(match[0]);
    last = match.index + match[0].length;
  }

  source += pattern.slice(last).replace(REGEX_SPECIAL, '\\$&');

  return { source: new RegExp(`^${source}$`), tokens };
}

function parseDate(text: string, pattern: string): Date {
  const { source, tokens } = patternToRegex(pattern);

  if (!['YYYY', 'MM', 'DD'].every((token) => tokens.includes(token))) {
    throw problem('range', '패턴에 YYYY, MM, DD가 모두 있어야 합니다');
  }

  const found = source.exec(text);

  if (found === null) {
    throw problem('range', `패턴 ${pattern}에 맞지 않는 날짜입니다`);
  }

  const fields: Record<string, number> = { YYYY: 0, MM: 1, DD: 1, HH: 0, mm: 0, ss: 0 };

  tokens.forEach((token, index) => {
    fields[token] = Number(found[index + 1]);
  });

  const date = new Date(0);
  date.setFullYear(fields.YYYY, fields.MM - 1, fields.DD);
  date.setHours(fields.HH, fields.mm, fields.ss, 0);

  const isReal =
    date.getFullYear() === fields.YYYY &&
    date.getMonth() === fields.MM - 1 &&
    date.getDate() === fields.DD &&
    date.getHours() === fields.HH &&
    date.getMinutes() === fields.mm &&
    date.getSeconds() === fields.ss;

  if (!isReal) {
    throw problem('range', '없는 날짜입니다');
  }

  return date;
}

export const DATE_FUNCTIONS: Record<string, FunctionSpec> = {
  now: {
    params: [],
    optional: 0,
    returns: 'date',
    run: (_args, environment) => new Date(environment.now.getTime()),
  },
  formatDate: {
    params: ['date', 'text'],
    optional: 0,
    returns: 'text',
    run: (args) => {
      const [date, pattern] = args as [Date, string];

      return formatPattern(date, pattern);
    },
  },
  parseDate: {
    params: ['text', 'text'],
    optional: 0,
    returns: 'date',
    run: (args) => {
      const [text, pattern] = args as string[];

      return parseDate(text, pattern);
    },
  },
  addDays: {
    params: ['date', 'number'],
    optional: 0,
    returns: 'date',
    run: (args) => {
      const [date, days] = args as [Date, number];

      if (!Number.isInteger(days)) {
        throw problem('range', '날짜 수는 정수여야 합니다');
      }

      const moved = new Date(date.getTime());
      moved.setDate(moved.getDate() + days);

      return moved;
    },
  },
};
