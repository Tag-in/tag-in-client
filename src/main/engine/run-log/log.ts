import { DatabaseSync } from 'node:sqlite';
import { prepareSchema } from './schema.ts';
import type { RunLog, RunStatus, SeenFile, StepResult, StepStart } from './types.ts';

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

function inTransaction<Result>(db: DatabaseSync, work: () => Result): Result {
  db.exec('BEGIN');

  try {
    const result = work();

    db.exec('COMMIT');

    return result;
  } catch (error) {
    db.exec('ROLLBACK');

    throw error;
  }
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

  const rememberFile = db.prepare(
    'INSERT OR REPLACE INTO files (pipeline_id, path_key, size, modified_at) VALUES (?, ?, ?, ?)',
  );
  const findFile = db.prepare(
    'SELECT 1 FROM files WHERE pipeline_id = ? AND path_key = ? AND size = ? AND modified_at = ?',
  );
  const findWatch = db.prepare('SELECT folder_key FROM watches WHERE pipeline_id = ?');
  const rememberWatch = db.prepare(
    'INSERT OR REPLACE INTO watches (pipeline_id, folder_key) VALUES (?, ?)',
  );

  function remember(pipelineId: string, { key, size, modifiedAt }: SeenFile): void {
    rememberFile.run(pipelineId, key, size, modifiedAt);
  }

  return {
    startRun(pipelineId: string, sourcePath: string, source?: SeenFile): number {
      return inTransaction(db, () => {
        if (source) {
          remember(pipelineId, source);
        }

        const { lastInsertRowid } = insertRun.run(pipelineId, sourcePath, now());

        return Number(lastInsertRowid);
      });
    },

    hasSeen(pipelineId: string, { key, size, modifiedAt }: SeenFile): boolean {
      return findFile.get(pipelineId, key, size, modifiedAt) !== undefined;
    },

    watchedFolder(pipelineId: string): string | undefined {
      const row = findWatch.get(pipelineId);

      return row?.folder_key as string | undefined;
    },

    saveBaseline(pipelineId: string, folderKey: string, files: readonly SeenFile[]): void {
      inTransaction(db, () => {
        for (const file of files) {
          remember(pipelineId, file);
        }

        rememberWatch.run(pipelineId, folderKey);
      });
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
