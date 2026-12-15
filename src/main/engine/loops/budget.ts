import { settingsOf, type Pipeline } from '../../../shared/pipeline/index.ts';

export class ExecutionLimitError extends Error {
  constructor(limit: 'maxIterations' | 'maxSeconds' | 'maxDepth', value: number) {
    super(`안전선에 닿았습니다: ${limit} (${value})`);
  }
}

export function executionBudget(pipeline: Pipeline, now = () => performance.now()) {
  const { maxIterations, maxSeconds, maxDepth } = settingsOf(pipeline);
  let iterations = 0;
  let milliseconds = 0;

  return {
    get iterations() {
      return iterations;
    },

    checkDepth(depth: number): void {
      if (depth > maxDepth) {
        throw new ExecutionLimitError('maxDepth', maxDepth);
      }
    },

    count(): void {
      if (iterations >= maxIterations) {
        throw new ExecutionLimitError('maxIterations', maxIterations);
      }

      iterations += 1;
    },

    measure<Result>(work: () => Result): Result {
      const started = now();

      function finish(): void {
        milliseconds += now() - started;

        if (milliseconds > maxSeconds * 1000) {
          throw new ExecutionLimitError('maxSeconds', maxSeconds);
        }
      }

      let result: Result;

      try {
        result = work();
      } catch (error) {
        finish();

        throw error;
      }

      finish();

      return result;
    },
  };
}
