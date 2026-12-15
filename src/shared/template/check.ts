import { parseTemplate, variableNames } from '../expression/index.ts';
import type { Variable } from './types.ts';

const VARIABLES: readonly Variable[] = [
  'name',
  'ext',
  'date',
  'year',
  'month',
  'kind',
  'taken',
  'takenYear',
  'takenMonth',
  'width',
  'height',
  'counter',
];

export const PLACEHOLDER = /\$\{([\p{L}\p{N}_]+)\}/gu;

export function isVariable(name: string): name is Variable {
  return (VARIABLES as readonly string[]).includes(name);
}

export function isTemplate(value: unknown): boolean {
  if (typeof value !== 'string' || value.trim() === '') {
    return false;
  }

  try {
    parseTemplate(value);
  } catch {
    return false;
  }

  return true;
}

export function usesCounter(value: string): boolean {
  try {
    const parts = parseTemplate(value);

    return parts.some((part) => {
      return part.kind === 'expression' && variableNames(part.expression).includes('counter');
    });
  } catch {
    return value.includes('${counter}');
  }
}

export function placeholderNames(value: string): string[] {
  return [...value.matchAll(PLACEHOLDER)].map((match) => match[1]);
}
