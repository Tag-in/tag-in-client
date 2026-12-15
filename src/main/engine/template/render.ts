import {
  ExpressionError,
  evaluate,
  parseExpression,
  renderTemplate,
  variableNames,
  type Value,
} from '../../../shared/expression/index.ts';
import { scopeVariables } from '../variables/index.ts';
import { isVariable } from '../../../shared/template/index.ts';
import { TemplateError } from './error.ts';
import type { TemplateValues } from './types.ts';
import { fileValues } from './values.ts';

const NUMBER_VARIABLES = ['width', 'height', 'counter'];

function variablesOf(values: TemplateValues): Record<string, Value> {
  const variables: Record<string, Value> = {};

  for (const [name, text] of Object.entries(values)) {
    if (!NUMBER_VARIABLES.includes(name)) {
      variables[name] = text;
    } else if (text !== '') {
      variables[name] = Number(text);
    }
  }

  return variables;
}

export function render(
  template: string,
  values: TemplateValues,
  input = '입력칸',
  now = new Date(),
): string {
  try {
    return renderTemplate(template, {
      variables: { ...scopeVariables(), ...variablesOf(values) },
      now,
    });
  } catch (error) {
    if (error instanceof ExpressionError) {
      throw new TemplateError(input, error);
    }

    throw error;
  }
}

export function evaluateValue(
  source: string,
  values: Partial<TemplateValues>,
  input = '입력칸',
  now = new Date(),
): Value {
  try {
    const variables = { ...scopeVariables(), ...variablesOf(values as TemplateValues) };

    return evaluate(parseExpression(source), { variables, now });
  } catch (error) {
    if (error instanceof ExpressionError) {
      throw new TemplateError(input, error);
    }

    throw error;
  }
}

export async function evaluateForFile(
  source: string,
  path: string,
  label: string,
  statPath = path,
): Promise<Value> {
  const usesFile = variableNames(parseExpression(source)).some(isVariable);
  const values = usesFile ? await fileValues(path, statPath) : {};

  return evaluateValue(source, values, label);
}
