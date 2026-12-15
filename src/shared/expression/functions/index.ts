import { TYPE_NAMES } from '../operators.ts';
import { ExpressionError, type FunctionSpec, type StaticType } from '../types.ts';
import { COLLECTION_FUNCTIONS } from './collections.ts';
import { CONVERT_FUNCTIONS } from './convert.ts';
import { DATE_FUNCTIONS } from './dates.ts';
import { MATH_FUNCTIONS } from './math.ts';
import { PATTERN_FUNCTIONS } from './patterns.ts';
import { STRING_FUNCTIONS } from './strings.ts';

export const FUNCTIONS: Record<string, FunctionSpec> = {
  ...MATH_FUNCTIONS,
  ...STRING_FUNCTIONS,
  ...DATE_FUNCTIONS,
  ...PATTERN_FUNCTIONS,
  ...CONVERT_FUNCTIONS,
  ...COLLECTION_FUNCTIONS,
};

export function findFunction(name: string): FunctionSpec | undefined {
  return Object.hasOwn(FUNCTIONS, name) ? FUNCTIONS[name] : undefined;
}

export function argumentProblem(
  name: string,
  spec: FunctionSpec,
  types: StaticType[],
  at: number,
): ExpressionError | undefined {
  const most = spec.params.length;
  const least = most - spec.optional;

  if (types.length < least || types.length > most) {
    const count = least === most ? `${most}개` : `${least}~${most}개`;

    return new ExpressionError('argument', at, `${name}에는 인자가 ${count} 필요합니다`);
  }

  for (let index = 0; index < types.length; index += 1) {
    const wanted = spec.params[index];
    const given = types[index];

    if (wanted !== 'any' && given !== 'any' && wanted !== given) {
      const message = `${name}의 ${index + 1}번째 인자는 ${TYPE_NAMES[wanted]}여야 하는데 ${TYPE_NAMES[given]}가 왔습니다`;

      return new ExpressionError('type', at, message);
    }
  }

  return undefined;
}
