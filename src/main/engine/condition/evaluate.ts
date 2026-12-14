import { parse } from 'node:path';
import { regexPattern, wildcardPattern } from '../../../shared/condition/index.ts';
import type { FileFacts, MatchRule, Rule } from './types.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

function twoDigits(number: number): string {
  return String(number).padStart(2, '0');
}

function localDay(date: Date): string {
  const month = twoDigits(date.getMonth() + 1);
  const day = twoDigits(date.getDate());

  return `${date.getFullYear()}-${month}-${day}`;
}

function matchDate({ cmp, value }: MatchRule, date: Date, now: Date): boolean {
  if (cmp === 'withinDays') {
    return now.getTime() - date.getTime() <= (value as number) * DAY_MS;
  }

  const day = localDay(date);

  if (cmp === 'before') {
    return day < (value as string);
  }

  return day > (value as string);
}

function matchName({ cmp, value }: MatchRule, name: string): boolean {
  const text = value as string;
  const pattern = cmp === 'regex' ? regexPattern(text) : wildcardPattern(text);

  const fullName = name.normalize('NFC');
  const stem = parse(fullName).name;

  return pattern.test(fullName) || pattern.test(stem);
}

function matchExtension({ value }: MatchRule, extension: string): boolean {
  const wanted = (value as string).replace(/^\./, '');

  return wanted.toLowerCase() === extension.toLowerCase();
}

function match(rule: MatchRule, facts: FileFacts, now: Date): boolean {
  const { field, cmp, value } = rule;

  if (field === 'name') {
    return matchName(rule, facts.name);
  }

  if (field === 'extension') {
    return matchExtension(rule, facts.extension);
  }

  if (field === 'kind') {
    return facts.kind === value;
  }

  if (field === 'size') {
    const limit = value as number;

    return cmp === 'atLeast' ? facts.size >= limit : facts.size <= limit;
  }

  return matchDate(rule, facts[field], now);
}

export function evaluate(rule: Rule, facts: FileFacts, now = new Date()): boolean {
  if (rule.op === 'and') {
    return rule.rules.every((child) => evaluate(child, facts, now));
  }

  if (rule.op === 'or') {
    return rule.rules.some((child) => evaluate(child, facts, now));
  }

  if (rule.op === 'not') {
    return !evaluate(rule.rule, facts, now);
  }

  return match(rule, facts, now);
}
