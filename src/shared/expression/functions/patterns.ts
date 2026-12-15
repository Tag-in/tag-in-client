import { regexPattern } from '../../condition/index.ts';
import { REGEX_PATTERN_LIMIT, REGEX_SUBJECT_LIMIT } from '../limits.ts';
import { problem, type FunctionSpec } from '../types.ts';

function compile(pattern: string, flags: string): RegExp {
  if (pattern.length > REGEX_PATTERN_LIMIT) {
    throw problem('limit', `정규식은 ${REGEX_PATTERN_LIMIT}자까지만 쓸 수 있습니다`);
  }

  try {
    const base = regexPattern(pattern);

    return new RegExp(base.source, flags);
  } catch {
    throw problem('range', '정규식이 잘못됐습니다');
  }
}

function subject(text: string): string {
  if (text.length > REGEX_SUBJECT_LIMIT) {
    throw problem('limit', `정규식으로 읽을 글자는 ${REGEX_SUBJECT_LIMIT}자까지입니다`);
  }

  return text.normalize('NFC');
}

export const PATTERN_FUNCTIONS: Record<string, FunctionSpec> = {
  matches: {
    params: ['text', 'text'],
    optional: 0,
    returns: 'boolean',
    run: (args) => {
      const [text, pattern] = args as string[];
      const regex = compile(pattern, 'iu');

      return regex.test(subject(text));
    },
  },
  regexReplace: {
    params: ['text', 'text', 'text'],
    optional: 0,
    returns: 'text',
    run: (args) => {
      const [text, pattern, replacement] = args as string[];
      const regex = compile(pattern, 'giu');

      return subject(text).replace(regex, replacement);
    },
  },
};
