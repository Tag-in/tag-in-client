import type { Expression } from './types.ts';

export function variableNames(expression: Expression): string[] {
  switch (expression.kind) {
    case 'variable':
      return [expression.name];
    case 'call':
      return expression.args.flatMap(variableNames);
    case 'list':
      return expression.items.flatMap(variableNames);
    case 'map':
      return expression.entries.flatMap((entry) => [
        ...variableNames(entry.key),
        ...variableNames(entry.value),
      ]);
    case 'index':
      return [...variableNames(expression.target), ...variableNames(expression.index)];
    case 'member':
      return variableNames(expression.target);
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
