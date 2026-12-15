import type { Comparator, Field, MatchRule, Rule } from '../../../shared/condition/index.ts';

export const FIELD_LABELS: Record<Field, string> = {
  name: '이름',
  extension: '확장자',
  kind: '종류',
  size: '크기',
  createdAt: '생성일',
  modifiedAt: '수정일',
};

const BYTES_PER_MB = 1024 * 1024;

const PHRASES: Record<Comparator, (value: string | number) => string> = {
  wildcard: (value) => `${value}`,
  regex: (value) => `/${value}/`,
  is: (value) => `${value === '' ? '없음' : value}`,
  atLeast: (value) => `${Number(value) / BYTES_PER_MB}MB 이상`,
  atMost: (value) => `${Number(value) / BYTES_PER_MB}MB 이하`,
  withinDays: (value) => `최근 ${value}일`,
  before: (value) => `${value} 전`,
  after: (value) => `${value} 후`,
};

const SUBJECTS: Record<Field, string> = {
  name: '이름이',
  extension: '확장자가',
  kind: '종류가',
  size: '크기',
  createdAt: '생성일이',
  modifiedAt: '수정일이',
};

function describeMatch({ field, cmp, value }: MatchRule): string {
  return `${SUBJECTS[field]} ${PHRASES[cmp](value)}`;
}

function wrapped(rule: Rule): string {
  const isGroup = rule.op === 'and' || rule.op === 'or' || rule.op === 'expression';

  return isGroup ? `(${describeRule(rule)})` : describeRule(rule);
}

export function describeRule(rule: Rule): string {
  if (rule.op === 'match') {
    return describeMatch(rule);
  }

  if (rule.op === 'expression') {
    return rule.source;
  }

  if (rule.op === 'not') {
    return `${wrapped(rule.rule)} 아님`;
  }

  const joiner = rule.op === 'and' ? ' 그리고 ' : ' 또는 ';

  return rule.rules.map(wrapped).join(joiner);
}
