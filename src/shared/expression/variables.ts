import type { Expression } from './types.ts';

export function variableNames(expression: Expression): string[] {
  switch (expression.kind) {
    case 'variable':
      return [expression.name];
    case 'call':
      return expression.args.flatMap(variableNames);
    case 'unary':
      return variableNames(expression.operand);
    case 'binary':
      return [...variableNames(expression.left), ...variableNames(expression.right)];
    case 'conditional':
      return [
        ...variableNames(expression.condition),
        ...variableNames(expression.whenTrue),
        ...variableNames(expression.whenFalse),
      ];
    default:
      return [];
  }
}
