import assert from 'node:assert/strict';
import test from 'node:test';
import { lastRunTimes, sortByRecent } from '../src/renderer/features/pipeline-sort.ts';
import type { PipelineSummary } from '../src/shared/ipc/index.ts';

function pipeline(id: string, startedAt?: string): PipelineSummary {
  const summary = {
    id,
    name: id,
    watchFolder: '/watch',
    enabled: false,
    nodeTypes: [],
    missingFolders: [],
    deniedFolders: [],
    unallowedFolders: [],
  };

  if (startedAt === undefined) {
    return summary;
  }

  const lastRun = { status: 'succeeded' as const, startedAt };

  return { ...summary, activity: { waiting: 0, running: false, lastRun } };
}

test('recent sort puts the latest run first and keeps unrun pipelines in name order', () => {
  const pipelines = [
    pipeline('a'),
    pipeline('b', '2026-12-01T00:00:00.000Z'),
    pipeline('c'),
    pipeline('d', '2026-12-02T00:00:00.000Z'),
  ];
  const sorted = sortByRecent(pipelines, lastRunTimes(pipelines));
  const ids = sorted.map(({ id }) => id);

  assert.deepEqual(ids, ['d', 'b', 'a', 'c']);
});
