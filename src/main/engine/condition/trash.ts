import type { PipelineNode } from '../../../shared/pipeline/index.ts';
import { measureExpression } from '../variables/index.ts';
import { evaluate } from './evaluate.ts';
import type { FileFacts, Rule } from './types.ts';

export function hasTrashCondition({ type, options }: PipelineNode): boolean {
  return type === 'trash' && options.only !== undefined;
}

export function matchesTrashCondition({ options }: PipelineNode, facts: FileFacts): boolean {
  const rule = options.only as Rule | undefined;

  if (rule === undefined) {
    return true;
  }

  return measureExpression(() => evaluate(rule, facts));
}
