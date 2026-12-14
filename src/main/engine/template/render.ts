import { isVariable, PLACEHOLDER } from '../../../shared/template/index.ts';
import type { TemplateValues } from './types.ts';

export function render(template: string, values: TemplateValues): string {
  return template.replace(PLACEHOLDER, (placeholder, name: string) => {
    return isVariable(name) ? values[name] : placeholder;
  });
}
