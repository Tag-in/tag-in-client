import { AsyncLocalStorage } from 'node:async_hooks';
import type { Value } from '../../../shared/expression/index.ts';

export interface RunScope {
  variables: Record<string, Value>;
}

const storage = new AsyncLocalStorage<RunScope>();

export function withScope<Result>(scope: RunScope, work: () => Result): Result {
  return storage.run(scope, work);
}

export function scopeVariables(): Record<string, Value> {
  return storage.getStore()?.variables ?? {};
}
