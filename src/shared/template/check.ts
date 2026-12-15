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

  const rest = value.replace(PLACEHOLDER, '');

  return !rest.includes('${');
}

export function placeholderNames(value: string): string[] {
  return [...value.matchAll(PLACEHOLDER)].map((match) => match[1]);
}
