import {
  ExpressionError,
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
): Record<string, StaticType> {
  const types: Record<string, StaticType> = { ...variables, ...VARIABLE_TYPES };

  if (!allowCounter) {
    delete types.counter;
  }

  return types;
}

export function templateIssue(value: string, scope: TemplateScope): ExpressionError | undefined {
  const types = typesFor(scope.allowCounter, scope.variables ?? {});

  try {
    const parts = parseTemplate(value);

    for (const part of parts) {
      if (part.kind !== 'expression') {
        continue;
      }

      const { expression } = part;
      const isExtracted =
        expression.kind === 'variable' &&
        scope.declared.has(expression.name) &&
        !Object.hasOwn(types, expression.name);

      if (!isExtracted) {
        typeOfExpression(expression, types);
      }
    }
  } catch (error) {
    if (error instanceof ExpressionError) {
      return error;
    }

    throw error;
  }

  return undefined;
}
