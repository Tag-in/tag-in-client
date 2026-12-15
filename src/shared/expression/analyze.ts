import { argumentProblem, findFunction } from './functions/index.ts';
import { binaryType, conditionType, unaryType } from './operators.ts';
import { ExpressionError, type Expression, type StaticType } from './types.ts';

export type VariableTypes = Record<string, StaticType>;

export function typeOfExpression(expression: Expression, variables: VariableTypes): StaticType {
  switch (expression.kind) {
    case 'number':
    case 'text':
    case 'boolean':
    case 'none':
      return expression.kind;
    case 'variable': {
      if (!Object.hasOwn(variables, expression.name)) {
        throw new ExpressionError(
          'variable',
          expression.at,
          `모르는 변수입니다: ${expression.name}`,
        );
      }

      return variables[expression.name];
    }
    case 'list':
      expression.items.forEach((item) => typeOfExpression(item, variables));

      return 'list';
    case 'map':
      expression.entries.forEach((entry) => {
        typeOfExpression(entry.key, variables);
        typeOfExpression(entry.value, variables);
      });

      return 'map';
    case 'index': {
      const target = typeOfExpression(expression.target, variables);
      typeOfExpression(expression.index, variables);

      if (target !== 'any' && target !== 'list' && target !== 'map') {
        throw new ExpressionError('type', expression.at, '목록이나 맵에만 번호를 쓸 수 있습니다');
      }

      return 'any';
    }
    case 'member': {
      const target = typeOfExpression(expression.target, variables);

      if (target !== 'any' && target !== 'map') {
        throw new ExpressionError('type', expression.at, '맵에만 .키를 쓸 수 있습니다');
      }

      return 'any';
    }
    case 'call': {
      const spec = findFunction(expression.name);

      if (spec === undefined) {
        throw new ExpressionError(
          'function',
          expression.at,
          `모르는 함수입니다: ${expression.name}`,
        );
      }

      const types = expression.args.map((arg) => typeOfExpression(arg, variables));
      const mismatch = argumentProblem(expression.name, spec, types, expression.at);

      if (mismatch !== undefined) {
        throw mismatch;
      }

      return spec.returns;
    }
    case 'unary': {
      const operand = typeOfExpression(expression.operand, variables);

      return unaryType(expression.operator, operand, expression.at);
    }
    case 'binary': {
      const left = typeOfExpression(expression.left, variables);
      const right = typeOfExpression(expression.right, variables);

      return binaryType(expression.operator, left, right, expression.at);
    }
    case 'conditional': {
      const condition = typeOfExpression(expression.condition, variables);
      conditionType(condition, expression.at);
      const whenTrue = typeOfExpression(expression.whenTrue, variables);
      const whenFalse = typeOfExpression(expression.whenFalse, variables);

      return whenTrue === whenFalse ? whenTrue : 'any';
    }
  }
}
