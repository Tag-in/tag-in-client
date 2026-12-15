import {
  comparatorsOf,
  type Comparator,
  type Field,
  type MatchRule,
  type Rule,
} from '../../../shared/condition/index.ts';

const DEFAULT_VALUES: Record<Comparator, string | number> = {
  wildcard: '*',
  regex: '.*',
  is: '',
  atLeast: 0,
  atMost: 0,
  withinDays: 7,
  before: '2026-01-01',
  after: '2026-01-01',
};

export function matchRule(field: Field, cmp = comparatorsOf(field)[0]): MatchRule {
  const value = field === 'kind' ? '이미지' : DEFAULT_VALUES[cmp];

  return { op: 'match', field, cmp, value };
}

function childrenOf(rule: Rule): Rule[] {
  if (rule.op === 'and' || rule.op === 'or') {
    return rule.rules;
  }

  if (rule.op === 'not') {
    return [rule.rule];
  }

  return [rule];
}

export function changeOp(rule: Rule, op: Rule['op']): Rule {
  if (rule.op === op) {
    return rule;
  }

  if (op === 'and' || op === 'or') {
    return { op, rules: childrenOf(rule) };
  }

  if (op === 'not') {
    const isSingle = rule.op === 'match' || rule.op === 'expression';
    const inner = isSingle ? rule : changeOp(rule, 'and');

    return { op, rule: inner };
  }

  if (op === 'expression') {
    return { op, source: 'kind == "문서"' };
  }

  const [first] = childrenOf(rule);

  if (first.op === 'expression') {
    return matchRule('name');
  }

  return first.op === 'match' ? first : changeOp(first, 'match');
}
