export type Value = number | string | boolean | Date | null;

export type ValueType = 'number' | 'text' | 'boolean' | 'date' | 'none';

export type StaticType = ValueType | 'any';

export type ErrorKind =
  'syntax' | 'type' | 'argument' | 'variable' | 'function' | 'zero' | 'range' | 'limit';

export type UnaryOperator = '-' | '!';

export type BinaryOperator =
  '+' | '-' | '*' | '/' | '%' | '<' | '<=' | '>' | '>=' | '==' | '!=' | '&&' | '||';

export type Expression =
  | { kind: 'number'; at: number; value: number }
  | { kind: 'text'; at: number; value: string }
  | { kind: 'boolean'; at: number; value: boolean }
  | { kind: 'none'; at: number }
  | { kind: 'variable'; at: number; name: string }
  | { kind: 'call'; at: number; name: string; args: Expression[] }
  | { kind: 'unary'; at: number; operator: UnaryOperator; operand: Expression }
  | {
      kind: 'binary';
      at: number;
      operator: BinaryOperator;
      left: Expression;
      right: Expression;
    }
  | {
      kind: 'conditional';
      at: number;
      condition: Expression;
      whenTrue: Expression;
      whenFalse: Expression;
    };

export interface Environment {
  variables: Record<string, Value>;
  now: Date;
}

export interface FunctionSpec {
  params: StaticType[];
  optional: number;
  returns: StaticType;
  run: (args: Value[], environment: Environment) => Value;
}

export const UNPLACED = -1;

export class ExpressionError extends Error {
  readonly kind: ErrorKind;
  readonly at: number;

  constructor(kind: ErrorKind, at: number, message: string) {
    super(message);
    this.kind = kind;
    this.at = at;
  }
}

export function problem(kind: ErrorKind, message: string): ExpressionError {
  return new ExpressionError(kind, UNPLACED, message);
}

export function typeOf(value: Value): ValueType {
  if (value === null) {
    return 'none';
  }

  if (value instanceof Date) {
    return 'date';
  }

  if (typeof value === 'string') {
    return 'text';
  }

  return typeof value as 'number' | 'boolean';
}

export function placeAt(error: ExpressionError, at: number): ExpressionError {
  if (error.at !== UNPLACED) {
    return error;
  }

  return new ExpressionError(error.kind, at, error.message);
}
