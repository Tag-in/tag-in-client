export const NAME_RULE_LIMIT = 10;

export const NAME_CUT_LIMIT = 200;

const NAME_TEXT_LIMIT = 200;

export const NAME_RULE_KINDS: Record<string, string> = {
  replace: '찾아 바꾸기',
  prefix: '앞에 붙이기',
  suffix: '뒤에 붙이기',
  cutStart: '앞에서 자르기',
  cutEnd: '뒤에서 자르기',
  letterCase: '대소문자',
  spaces: '공백',
};

export const LETTER_CASE_MODES: Record<string, string> = {
  lower: '모두 소문자',
  upper: '모두 대문자',
};

export const SPACE_MODES: Record<string, string> = {
  trim: '겹친 공백 정리',
  underscore: '_로 바꾸기',
  hyphen: '-로 바꾸기',
};

export type NameRule =
  | { kind: 'replace'; find: string; replace?: string; regex?: boolean }
  | { kind: 'prefix'; text: string }
  | { kind: 'suffix'; text: string }
  | { kind: 'cutStart'; count: number }
  | { kind: 'cutEnd'; count: number }
  | { kind: 'letterCase'; mode: 'lower' | 'upper' }
  | { kind: 'spaces'; mode: 'trim' | 'underscore' | 'hyphen' };

function isNonEmptyText(value: unknown): value is string {
  return typeof value === 'string' && value !== '' && value.length <= NAME_TEXT_LIMIT;
}

function hasOnly(record: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(record).every((key) => keys.includes(key));
}

function isReplaceRule(record: Record<string, unknown>): boolean {
  const { find, replace, regex } = record;
  const isReplaceValid =
    replace === undefined || (typeof replace === 'string' && replace.length <= NAME_TEXT_LIMIT);
  const isRegexValid = regex === undefined || typeof regex === 'boolean';

  return (
    hasOnly(record, ['kind', 'find', 'replace', 'regex']) &&
    isNonEmptyText(find) &&
    isReplaceValid &&
    isRegexValid
  );
}

export function nameRuleProblem(value: unknown): string | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return '규칙 형식이 잘못됐습니다';
  }

  const record = value as Record<string, unknown>;
  const { kind } = record;

  if (kind === 'replace') {
    if (!isReplaceRule(record)) {
      return '찾아 바꾸기: 찾을 말을 적어 주세요';
    }

    if (record.regex === true) {
      try {
        new RegExp(record.find as string, 'u');
      } catch {
        return '찾아 바꾸기: 정규식이 잘못됐습니다';
      }
    }

    return undefined;
  }

  if (kind === 'prefix' || kind === 'suffix') {
    const isValid = hasOnly(record, ['kind', 'text']) && isNonEmptyText(record.text);

    return isValid ? undefined : `${NAME_RULE_KINDS[kind]}: 붙일 말을 적어 주세요`;
  }

  if (kind === 'cutStart' || kind === 'cutEnd') {
    const { count } = record;
    const isCount =
      Number.isInteger(count) && Number(count) >= 1 && Number(count) <= NAME_CUT_LIMIT;

    return hasOnly(record, ['kind', 'count']) && isCount
      ? undefined
      : `${NAME_RULE_KINDS[kind]}: 글자 수는 1부터 ${NAME_CUT_LIMIT}까지입니다`;
  }

  if (kind === 'letterCase' || kind === 'spaces') {
    const modes = kind === 'letterCase' ? LETTER_CASE_MODES : SPACE_MODES;
    const isMode = typeof record.mode === 'string' && Object.hasOwn(modes, record.mode);

    return hasOnly(record, ['kind', 'mode']) && isMode
      ? undefined
      : `${NAME_RULE_KINDS[kind]}: 방식을 골라 주세요`;
  }

  return '모르는 규칙입니다';
}

export function nameRulesProblem(value: unknown): string | undefined {
  if (!Array.isArray(value) || value.length === 0 || value.length > NAME_RULE_LIMIT) {
    return `규칙은 1개부터 ${NAME_RULE_LIMIT}개까지 쓸 수 있습니다`;
  }

  for (const rule of value) {
    const problem = nameRuleProblem(rule);

    if (problem !== undefined) {
      return problem;
    }
  }

  return undefined;
}
