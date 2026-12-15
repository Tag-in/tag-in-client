import { KINDS } from '../template/index.ts';
import { isDay } from './day.ts';
import { expressionProblem } from './expression.ts';
import { regexPattern } from './pattern.ts';
import { tokenize } from './tokens.ts';
import type { Comparator, Field, Rule } from './types.ts';

type ValueCheck = (value: unknown) => boolean;

const isFilledText: ValueCheck = (value) => {
  return typeof value === 'string' && value !== '';
};

const isRegex: ValueCheck = (value) => {
  if (!isFilledText(value)) {
    return false;
  }

  try {
    regexPattern(value as string);

    return true;
  } catch {
    return false;
  }
};

const isExtension: ValueCheck = (value) => {
  return typeof value === 'string';
};

const isKind: ValueCheck = (value) => {
  return (KINDS as readonly unknown[]).includes(value);
};

const isSize: ValueCheck = (value) => {
  return Number.isFinite(value) && (value as number) >= 0;
};

const isDayCount: ValueCheck = (value) => {
  return Number.isInteger(value) && (value as number) > 0;
};

const DATE_COMPARATORS: Partial<Record<Comparator, ValueCheck>> = {
  withinDays: isDayCount,
  before: isDay,
  after: isDay,
};

const COMPARATORS: Record<Field, Partial<Record<Comparator, ValueCheck>>> = {
  name: { wildcard: isFilledText, regex: isRegex },
  extension: { is: isExtension },
  kind: { is: isKind },
  size: { atLeast: isSize, atMost: isSize },
  createdAt: DATE_COMPARATORS,
  modifiedAt: DATE_COMPARATORS,
};

function hasOnly(value: object, keys: readonly string[]): boolean {
  return Object.keys(value).every((key) => keys.includes(key));
}

function isMatch(rule: Record<string, unknown>): boolean {
  const { field, cmp, value } = rule;
  const isKnownField = typeof field === 'string' && Object.hasOwn(COMPARATORS, field);

  if (!isKnownField || typeof cmp !== 'string') {
    return false;
  }

  const comparators = COMPARATORS[field as Field];

  if (!Object.hasOwn(comparators, cmp)) {
    return false;
  }

  const check = comparators[cmp as Comparator]!;

  return check(value);
}

export function isRule(value: unknown): value is Rule {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const rule = value as Record<string, unknown>;

  if (rule.op === 'and' || rule.op === 'or') {
    const { rules } = rule;
    const isList = Array.isArray(rules) && rules.length > 0;

    return hasOnly(rule, ['op', 'rules']) && isList && (rules as unknown[]).every(isRule);
  }

  if (rule.op === 'not') {
    return hasOnly(rule, ['op', 'rule']) && isRule(rule.rule);
  }

  if (rule.op === 'expression') {
    const { source } = rule;
    const isValid = isFilledText(source) && expressionProblem(source as string) === undefined;

    return hasOnly(rule, ['op', 'source']) && isValid;
  }

  return rule.op === 'match' && hasOnly(rule, ['op', 'field', 'cmp', 'value']) && isMatch(rule);
}

export const FIELDS = Object.keys(COMPARATORS) as Field[];

export function comparatorsOf(field: Field): Comparator[] {
  return Object.keys(COMPARATORS[field]) as Comparator[];
}

export function wordsUsed(rule: Rule): Set<string> {
  if (rule.op === 'and' || rule.op === 'or') {
    return new Set(rule.rules.flatMap((child) => [...wordsUsed(child)]));
  }

  if (rule.op === 'not') {
    return wordsUsed(rule.rule);
  }

  if (rule.op === 'expression') {
    const words = tokenize(rule.source).filter(({ kind }) => kind === 'word');

    return new Set(words.map(({ text }) => text));
  }

  return new Set();
}
