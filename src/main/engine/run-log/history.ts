import { basename } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import type { RunFilter } from '../../../shared/ipc/index.ts';
import type { LastRun, RunRecord, RunSummary, StepRecord, StoredStatus } from './types.ts';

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
    (SELECT operation FROM steps WHERE run_id = runs.id AND status = 'running' ORDER BY id DESC LIMIT 1) AS running_step,
    (SELECT error FROM steps WHERE run_id = runs.id AND status = 'failed' ORDER BY id DESC LIMIT 1) AS error,
    (SELECT operation FROM steps WHERE run_id = runs.id AND status = 'failed' ORDER BY id DESC LIMIT 1) AS failed_step,
    EXISTS (SELECT 1 FROM steps WHERE run_id = runs.id AND (to_path IS NOT NULL OR operation IN ('trash', 'command'))) AS has_change
  FROM runs
`;

const FILTER_RUNS = `
  SELECT * FROM (${LIST_RUNS})
  WHERE (:id IS NULL OR id = :id)
    AND (:status IS NULL OR status = :status)
    AND (:pipelineId IS NULL OR pipeline_id = :pipelineId)
    AND (:since IS NULL OR started_at >= :since)
    AND (:until IS NULL OR started_at < :until)
    AND (:name IS NULL OR name_includes(source_path, :name) OR name_includes(current_path, :name))
  ORDER BY id DESC
  LIMIT :limit
`;

const LAST_RUN = `
  SELECT status, started_at
  FROM runs
  WHERE pipeline_id = ?
  ORDER BY id DESC
  LIMIT 1
`;

function foldName(name: string): string {
  return name.normalize('NFC').toLowerCase();
}

function nameIncludes(path: unknown, query: unknown): number {
  const name = foldName(basename(path as string));
  const isIncluded = name.includes(foldName(query as string));

  return Number(isIncluded);
}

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
  const isFailed = run.status === 'failed';
  const error = isFailed ? (row.error as string | null) : null;
  const failedStep = isFailed ? (row.failed_step as string | null) : null;

  return {
    ...run,
    startedAt: row.started_at as string,
    currentPath: row.current_path as string,
    isPartlyUndone: run.status !== 'undone' && Number(row.has_undone) === 1,
    runningStep: (row.running_step as string | null) ?? undefined,
    error: error ?? undefined,
    failedStep: failedStep ?? undefined,
    isUnchanged: run.status === 'succeeded' && Number(row.has_change) === 0,
  };
}

function toStep(row: Record<string, unknown>): StepRecord {
  const detail = (row.error as string | null) ?? undefined;
  const isStopMessage = row.operation === 'stop' && row.status === 'succeeded';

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
    error: isStopMessage ? undefined : detail,
    message: isStopMessage ? detail : undefined,
    stdout: (row.stdout as string | null) || undefined,
    stderr: (row.stderr as string | null) || undefined,
  };
}

export function prepareHistory(db: DatabaseSync) {
  db.function('name_includes', { deterministic: true }, nameIncludes);

  const selectRun = db.prepare(
    'SELECT id, pipeline_id, source_path, status FROM runs WHERE id = ?',
  );
  const selectRuns = db.prepare(FILTER_RUNS);
  const selectLastRun = db.prepare(LAST_RUN);
  const selectSteps = db.prepare(
    'SELECT steps.*, stdout, stderr FROM steps LEFT JOIN command_outputs ON command_outputs.step_id = steps.id WHERE run_id = ? ORDER BY steps.id',
  );
  const selectSummary = db.prepare(`SELECT * FROM (${LIST_RUNS}) WHERE id = ?`);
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

    listRuns(limit: number, filter: RunFilter = {}): RunSummary[] {
      const { id, name, status, pipelineId, since, until } = filter;

      const rows = selectRuns.all({
        limit,
        id: id ?? null,
        name: name ?? null,
        status: status ?? null,
        pipelineId: pipelineId ?? null,
        since: since ?? null,
        until: until ?? null,
      });

      return rows.map(toSummary);
    },

    findSummary(runId: number): RunSummary | undefined {
      const row = selectSummary.get(runId);

      return row ? toSummary(row) : undefined;
    },

    lastRun(pipelineId: string): LastRun | undefined {
      const row = selectLastRun.get(pipelineId);

      if (row === undefined) {
        return undefined;
      }

      return { status: row.status as StoredStatus, startedAt: row.started_at as string };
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
