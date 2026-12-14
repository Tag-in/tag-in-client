import type { PipelineSummary } from '../../shared/ipc/index.ts';

export type PipelineSort = 'name' | 'recent';

export function lastRunTimes(pipelines: readonly PipelineSummary[]): Map<string, string> {
  const entries = pipelines.map(({ id, activity }): [string, string] => {
    return [id, activity?.lastRun?.startedAt ?? ''];
  });

  return new Map(entries);
}

export function sortByRecent(
  pipelines: readonly PipelineSummary[],
  times: ReadonlyMap<string, string>,
): PipelineSummary[] {
  return [...pipelines].sort((first, second) => {
    const firstTime = times.get(first.id) ?? '';
    const secondTime = times.get(second.id) ?? '';

    return secondTime.localeCompare(firstTime);
  });
}
