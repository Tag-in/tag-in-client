import { ELSE_PORT, type PipelineNode, type SwitchCase } from '../../../shared/pipeline/index.ts';
import { measureExpression } from '../variables/index.ts';
import { evaluate } from './evaluate.ts';
import { conditionOperation } from './operation.ts';
import type { Branch, FileFacts, Rule } from './types.ts';

export function isBranch({ type }: PipelineNode): boolean {
  return type === 'condition' || type === 'switch' || type === 'duplicate' || type === 'extract';
}

export function chooseBranch({ type, options }: PipelineNode, facts: FileFacts): Branch {
  if (type === 'condition') {
    const matches = measureExpression(() => evaluate(options.rule as Rule, facts));
    const port = matches ? 'true' : 'false';

    return { port, operation: conditionOperation(port) };
  }

  const cases = options.cases as SwitchCase[];
  const found = measureExpression(() => cases.find(({ rule }) => evaluate(rule, facts)));

  if (found === undefined) {
    return { port: ELSE_PORT, operation: conditionOperation(ELSE_PORT) };
  }

  return { port: found.id, operation: conditionOperation(found.id, found.name) };
}
