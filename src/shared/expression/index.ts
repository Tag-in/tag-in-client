export { typeOfExpression, type VariableTypes } from './analyze.ts';
export { evaluate } from './evaluate.ts';
export { toText } from './format.ts';
export { FUNCTIONS } from './functions/index.ts';
export { EXPRESSION_LENGTH_LIMIT, NESTING_LIMIT, STEP_LIMIT } from './limits.ts';
export { parseExpression } from './parse.ts';
export {
  evaluateTemplate,
  parseTemplate,
  renderTemplate,
  templateProblem,
  type TemplatePart,
} from './template.ts';
export { ExpressionError } from './types.ts';
export { variableNames } from './variables.ts';
export type { Environment, ErrorKind, Expression, StaticType, Value, ValueType } from './types.ts';
