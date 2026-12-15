import { parseExpression } from '../../expression/index.ts';
import { expressionResult } from '../../template/index.ts';
import { isWaitSeconds, WAIT_SECONDS_LIMIT } from '../node-types/index.ts';

export const WAIT_RANGE_MESSAGE = `대기 시간은 0초부터 ${WAIT_SECONDS_LIMIT}초 사이여야 합니다`;

export function waitProblem(
  value: string,
  scope: Parameters<typeof expressionResult>[1],
): string | undefined {
  const result = expressionResult(value, scope);

  if (result.error !== undefined) {
    return result.error.message;
  }

  if (result.type !== 'number' && result.type !== 'any') {
    return '대기 시간은 숫자여야 합니다';
  }

  const expression = parseExpression(value);

  if (expression.kind === 'number' && !isWaitSeconds(expression.value)) {
    return WAIT_RANGE_MESSAGE;
  }

  if (
    expression.kind === 'unary' &&
    expression.operator === '-' &&
    expression.operand.kind === 'number' &&
    !isWaitSeconds(-expression.operand.value)
  ) {
    return WAIT_RANGE_MESSAGE;
  }

  return undefined;
}
