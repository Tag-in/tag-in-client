import { AsyncLocalStorage } from 'node:async_hooks';
import type { Value } from '../../../shared/expression/index.ts';

export interface RunScope {
  variables: Record<string, Value>;
  measure?: <Result>(work: () => Result) => Result;
}

const storage = new AsyncLocalStorage<RunScope>();

export function withScope<Result>(scope: RunScope, work: () => Result): Result {
  return storage.run(scope, work);
}

export function scopeVariables(): Record<string, Value> {
  return storage.getStore()?.variables ?? {};
}

export function measureExpression<Result>(work: () => Result): Result {
  const measure = storage.getStore()?.measure;

  return measure === undefined ? work() : measure(work);
}
