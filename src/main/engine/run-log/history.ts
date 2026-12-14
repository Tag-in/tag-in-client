import type { DatabaseSync } from 'node:sqlite';
import type { RunRecord, RunSummary, StepRecord, StoredStatus } from './types.ts';

const LIST_RUNS = `
  SELECT
    id,
    pipeline_id,
    status,
    started_at,
    source_path,
    COALESCE(
      (SELECT to_path FROM steps WHERE run_id = runs.id AND status = 'succeeded' AND to_path IS NOT NULL ORDER BY id DESC LIMIT 1),
      (SELECT from_path FROM steps WHERE run_id = runs.id AND status = 'undone' ORDER BY id LIMIT 1),
      source_path
    ) AS current_path,
    EXISTS (SELECT 1 FROM steps WHERE run_id = runs.id AND status = 'undone') AS has_undone,
    (SELECT operation FROM steps WHERE run_id = runs.id AND status = 'running' ORDER BY id DESC LIMIT 1) AS running_step
  FROM runs
  ORDER BY id DESC
  LIMIT ?
`;

function toRun(row: Record<string, unknown>): RunRecord {
  return {
    id: Number(row.id),
    pipelineId: row.pipeline_id as string,
    sourcePath: row.source_path as string,
    status: row.status as StoredStatus,
  };
}

function toSummary(row: Record<string, unknown>): RunSummary {
  const run = toRun(row);

  return {
    ...run,
    startedAt: row.started_at as string,
    currentPath: row.current_path as string,
    isPartlyUndone: run.status !== 'undone' && Number(row.has_undone) === 1,
    runningStep: (row.running_step as string | null) ?? undefined,
  };
}

function toStep(row: Record<string, unknown>): StepRecord {
  return {
    id: Number(row.id),
    runId: Number(row.run_id),
    nodeId: row.node_id as string,
    operation: row.operation as string,
    from: row.from_path as string,
    to: (row.to_path as string | null) ?? undefined,
    size: Number(row.result_size),
    modifiedAt: Number(row.result_modified_at),
    status: row.status as StoredStatus,
    error: (row.error as string | null) ?? undefined,
  };
}

export function prepareHistory(db: DatabaseSync) {
  const selectRun = db.prepare(
    'SELECT id, pipeline_id, source_path, status FROM runs WHERE id = ?',
  );
  const selectRuns = db.prepare(LIST_RUNS);
  const selectSteps = db.prepare('SELECT * FROM steps WHERE run_id = ? ORDER BY id');
  const relocatePrevious = db.prepare(
    'UPDATE steps SET to_path = ? WHERE id = (SELECT MAX(id) FROM steps WHERE run_id = ? AND id < ? AND to_path = ?)',
  );
  const undoStep = db.prepare("UPDATE steps SET status = 'undone', from_path = ? WHERE id = ?");
  const undoRun = db.prepare("UPDATE runs SET status = 'undone' WHERE id = ?");

  return {
    findRun(runId: number): RunRecord | undefined {
      const row = selectRun.get(runId);

      return row ? toRun(row) : undefined;
    },

    listRuns(limit: number): RunSummary[] {
      return selectRuns.all(limit).map(toSummary);
    },

    stepsOf(runId: number): StepRecord[] {
      return selectSteps.all(runId).map(toStep);
    },

    relocate(step: StepRecord, restoredPath?: string): void {
      if (restoredPath !== undefined) {
        relocatePrevious.run(restoredPath, step.runId, step.id, step.from);
      }

      undoStep.run(restoredPath ?? step.from, step.id);
    },

    markRunUndone(runId: number): void {
      undoRun.run(runId);
    },
  };
}
