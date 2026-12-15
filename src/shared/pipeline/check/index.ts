import { functionCheck, recursionCheck } from './functions.ts';
import { expressionCheck } from './expression.ts';
import { loopWarningCheck } from './loops.ts';
import { optionsCheck, reachCheck } from './options.ts';
import { broadWatchCheck, outputLoopCheck, trashAllCheck } from './rules.ts';
import { nameCheck, structureCheck } from './structure.ts';
import { variableCheck } from './variables.ts';
import type { CheckContext, CheckResult, PipelineCheck } from './types.ts';
import type { Pipeline } from '../types.ts';

export type { CheckContext, CheckLevel, CheckResult, Finding, PipelineCheck } from './types.ts';

export const CHECK_STAGES: readonly (readonly PipelineCheck[])[] = [
  [nameCheck],
  [optionsCheck, reachCheck, expressionCheck, variableCheck],
  [structureCheck],
  [functionCheck],
  [outputLoopCheck, trashAllCheck, broadWatchCheck, loopWarningCheck, recursionCheck],
];

export function runChecks(pipeline: Pipeline, context: CheckContext): CheckResult[] {
  for (const stage of CHECK_STAGES) {
    const results = stage.flatMap((check) => {
      const findings = check.run(pipeline, context);

      return findings.map((finding) => ({ ...finding, id: check.id, level: check.level }));
    });

    if (results.length > 0) {
      return results;
    }
  }

  return [];
}
