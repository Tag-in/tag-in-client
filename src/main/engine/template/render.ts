import type { TemplateValues, Variable } from './types.ts';

const VARIABLES: readonly Variable[] = ['name', 'ext', 'date', 'year', 'month', 'kind', 'counter'];

const PLACEHOLDER = /\$\{(\w+)\}/g;

function isVariable(name: string): name is Variable {
  return (VARIABLES as readonly string[]).includes(name);
}

export function isTemplate(value: unknown): boolean {
  if (typeof value !== 'string' || value.trim() === '') {
    return false;
  }

  const rest = value.replace(PLACEHOLDER, (placeholder, name: string) => {
    return isVariable(name) ? '' : placeholder;
  });

  return !rest.includes('${');
}

export function render(template: string, values: TemplateValues): string {
  return template.replace(PLACEHOLDER, (placeholder, name: string) => {
    return isVariable(name) ? values[name] : placeholder;
  });
}
