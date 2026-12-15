import { typeOfExpression, type VariableTypes } from './analyze.ts';
import { evaluate } from './evaluate.ts';
import { toText } from './format.ts';
import { parseExpression } from './parse.ts';
import { ExpressionError, type Environment, type Expression, type Value } from './types.ts';

export type TemplatePart =
  { kind: 'text'; text: string } | { kind: 'expression'; expression: Expression; offset: number };

function closingBrace(source: string, from: number): number {
  let quote = '';
  let depth = 0;
  let index = from;

  while (index < source.length) {
    const char = source[index];

    if (quote !== '') {
      if (char === '\\') {
        index += 1;
      } else if (char === quote) {
        quote = '';
      }
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if (char === '{') {
      depth += 1;
    } else if (char === '}') {
      if (depth === 0) {
        return index;
      }

      depth -= 1;
    }

    index += 1;
  }

  throw new ExpressionError('syntax', from, "'}'가 없습니다");
}

function located<T>(offset: number, work: () => T): T {
  try {
    return work();
  } catch (error) {
    if (error instanceof ExpressionError) {
      throw new ExpressionError(error.kind, offset + Math.max(error.at, 0), error.message);
    }

    throw error;
  }
}

export function parseTemplate(source: string): TemplatePart[] {
  const parts: TemplatePart[] = [];
  let text = '';
  let index = 0;

  while (index < source.length) {
    if (source.startsWith('$${', index)) {
      text += '${';
      index += 3;
      continue;
    }

    if (source.startsWith('${', index)) {
      const start = index + 2;
      const end = closingBrace(source, start);
      const expression = located(start, () => parseExpression(source.slice(start, end)));

      if (text !== '') {
        parts.push({ kind: 'text', text });
        text = '';
      }

      parts.push({ kind: 'expression', expression, offset: start });
      index = end + 1;
      continue;
    }

    text += source[index];
    index += 1;
  }

  if (text !== '') {
    parts.push({ kind: 'text', text });
  }

  return parts;
}

function evaluatePart(
  part: Extract<TemplatePart, { kind: 'expression' }>,
  environment: Environment,
): Value {
  return located(part.offset, () => evaluate(part.expression, environment));
}

export function evaluateTemplate(source: string, environment: Environment): Value {
  const parts = parseTemplate(source);

  if (parts.length === 1 && parts[0].kind === 'expression') {
    return evaluatePart(parts[0], environment);
  }

  return renderParts(parts, environment);
}

function renderParts(parts: TemplatePart[], environment: Environment): string {
  const pieces = parts.map((part) => {
    if (part.kind === 'text') {
      return part.text;
    }

    const value = evaluatePart(part, environment);

    return located(part.offset, () => toText(value));
  });

  return pieces.join('');
}

export function renderTemplate(source: string, environment: Environment): string {
  return renderParts(parseTemplate(source), environment);
}

export function templateProblem(
  source: string,
  variables: VariableTypes,
): ExpressionError | undefined {
  try {
    const parts = parseTemplate(source);

    for (const part of parts) {
      if (part.kind === 'expression') {
        located(part.offset, () => typeOfExpression(part.expression, variables));
      }
    }

    return undefined;
  } catch (error) {
    if (error instanceof ExpressionError) {
      return error;
    }

    throw error;
  }
}
