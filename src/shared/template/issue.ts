import {
  ExpressionError,
  parseExpression,
  parseTemplate,
  typeOfExpression,
  type StaticType,
} from '../expression/index.ts';
import { VARIABLE_TYPES } from './types.ts';

export interface TemplateScope {
  allowCounter: boolean;
  declared: ReadonlySet<string>;
  variables?: Record<string, StaticType>;
}

function typesFor(
  allowCounter: boolean,
  variables: Record<string, StaticType>,
  declared: ReadonlySet<string>,
): Record<string, StaticType> {
  const extracted = Object.fromEntries([...declared].map((name) => [name, 'text' as const]));
  const types: Record<string, StaticType> = { ...extracted, ...variables, ...VARIABLE_TYPES };

  if (!allowCounter) {
    delete types.counter;
  }

  return types;
}

export function templateIssue(value: string, scope: TemplateScope): ExpressionError | undefined {
  const types = typesFor(scope.allowCounter, scope.variables ?? {}, scope.declared);

  try {
    const parts = parseTemplate(value);

    for (const part of parts) {
      if (part.kind !== 'expression') {
        continue;
      }

      typeOfExpression(part.expression, types);
    }
  } catch (error) {
    if (error instanceof ExpressionError) {
      return error;
    }

    throw error;
  }

  return undefined;
}

export interface ExpressionResult {
  type?: StaticType;
  error?: ExpressionError;
}

export function expressionResult(value: string, scope: TemplateScope): ExpressionResult {
  const types = typesFor(scope.allowCounter, scope.variables ?? {}, scope.declared);

  try {
    return { type: typeOfExpression(parseExpression(value), types) };
  } catch (error) {
    if (error instanceof ExpressionError) {
      return { error };
    }

    throw error;
  }
}
