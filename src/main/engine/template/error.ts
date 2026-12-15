import type { ErrorKind, ExpressionError } from '../../../shared/expression/index.ts';

export class TemplateError extends Error {
  readonly input: string;
  readonly kind: ErrorKind;

  constructor(input: string, cause: ExpressionError) {
    super(`${input}의 식을 계산하지 못했습니다: ${cause.message} (${cause.at + 1}번째 글자)`);
    this.input = input;
    this.kind = cause.kind;
  }
}
