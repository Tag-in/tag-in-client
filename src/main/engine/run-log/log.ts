import { DatabaseSync } from 'node:sqlite';
import { prepareSchema } from './schema.ts';
import type { RunLog, RunStatus, StepResult, StepStart } from './types.ts';

const INTERRUPTED = '비정상 종료';

function now(): string {
  return new Date().toISOString();
}

function failInterrupted(db: DatabaseSync): void {
  const finishedAt = now();

  const failSteps = db.prepare(
    "UPDATE steps SET status = 'failed', error = ?, finished_at = ? WHERE status = 'running'",
  );
  const failRuns = db.prepare(
    "UPDATE runs SET status = 'failed', finished_at = ? WHERE status = 'running'",
  );

  failSteps.run(INTERRUPTED, finishedAt);
  failRuns.run(finishedAt);
}

export function openRunLog(databasePath: string): RunLog {
  const db = new DatabaseSync(databasePath);

  try {
    prepareSchema(db);
    failInterrupted(db);
  } catch (error) {
    db.close();

    throw error;
  }

  const insertRun = db.prepare(
    "INSERT INTO runs (pipeline_id, source_path, status, started_at) VALUES (?, ?, 'running', ?)",
  );
  const insertStep = db.prepare(
    "INSERT INTO steps (run_id, node_id, operation, from_path, status, started_at) VALUES (?, ?, ?, ?, 'running', ?)",
  );
  const succeedStep = db.prepare(
    "UPDATE steps SET status = 'succeeded', to_path = ?, result_size = ?, result_modified_at = ?, finished_at = ? WHERE id = ?",
  );
  const rejectStep = db.prepare(
    "UPDATE steps SET status = 'failed', error = ?, finished_at = ? WHERE id = ?",
  );
  const endRun = db.prepare('UPDATE runs SET status = ?, finished_at = ? WHERE id = ?');

  return {
    startRun(pipelineId: string, sourcePath: string): number {
      const { lastInsertRowid } = insertRun.run(pipelineId, sourcePath, now());

      return Number(lastInsertRowid);
    },

    startStep({ runId, nodeId, operation, from }: StepStart): number {
      const { lastInsertRowid } = insertStep.run(runId, nodeId, operation, from, now());

      return Number(lastInsertRowid);
    },

    finishStep(stepId: number, { to, size, modifiedAt }: StepResult): void {
      succeedStep.run(to, size, modifiedAt, now(), stepId);
    },

    failStep(stepId: number, error: string): void {
      rejectStep.run(error, now(), stepId);
    },

    finishRun(runId: number, status: RunStatus): void {
      endRun.run(status, now(), runId);
    },

    close(): void {
      db.close();
    },
  };
}
