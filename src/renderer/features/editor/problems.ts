import { runChecks, type CheckResult, type Pipeline } from '../../../shared/pipeline/index.ts';

export type Problem = CheckResult;

export function problemsOf(pipeline: Pipeline, programs: readonly { id: string }[]): Problem[] {
  const programIds = new Set<unknown>(programs.map((program) => program.id));

  return runChecks(pipeline, { programIds });
}

export function blockingOf(problems: readonly Problem[]): Problem[] {
  return problems.filter((problem) => problem.level === 'block');
}
