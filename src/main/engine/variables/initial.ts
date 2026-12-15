import { copyValue, type Value } from '../../../shared/expression/index.ts';
import { initialValue } from '../../../shared/pipeline/index.ts';
import type { Pipeline } from '../pipeline/index.ts';

export function initialVariables(pipeline: Pipeline): Record<string, Value> {
  const values: Record<string, Value> = {};

  for (const [name, declaration] of Object.entries(pipeline.variables ?? {})) {
    values[name] = copyValue(initialValue(declaration));
  }

  return values;
}

export function persistentNames(pipeline: Pipeline): string[] {
  const entries = Object.entries(pipeline.variables ?? {});

  return entries.filter(([, declaration]) => declaration.persistent === true).map(([name]) => name);
}
