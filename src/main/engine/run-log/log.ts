import { DatabaseSync } from 'node:sqlite';
import { prepareHistory } from './history.ts';
import { COARSEST_TIMESTAMP_MS } from './same-content.ts';
import { prepareSchema } from './schema.ts';
import { prepareStats } from './stats.ts';
import type {
  QueuedItem,
  RunLog,
  RunStatus,
  SavedSchedule,
  SeenFile,
  StepRecord,
  StepResult,
  StepStart,
} from './types.ts';

const INTERRUPTED = '비정상 종료';
const SQLITE_BUSY = 5;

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

function lockExclusively(db: DatabaseSync, databasePath: string): void {
  try {
    db.exec('PRAGMA locking_mode = EXCLUSIVE; BEGIN EXCLUSIVE; COMMIT;');
  } catch (error) {
    const { errcode } = error as { errcode?: number };

    if (errcode === SQLITE_BUSY) {
      throw new Error(`다른 프로세스가 로그를 사용 중입니다: ${databasePath}`);
    }

    throw error;
  }
}

export function openRunLog(databasePath: string): RunLog {
  const db = new DatabaseSync(databasePath);

  try {
    lockExclusively(db, databasePath);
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
  const planResult = db.prepare(
    'UPDATE steps SET to_path = ?, result_size = ?, result_modified_at = ? WHERE id = ?',
  );
  const succeedStep = db.prepare(
    "UPDATE steps SET status = 'succeeded', to_path = ?, result_size = ?, result_modified_at = ?, finished_at = ? WHERE id = ?",
  );
  const passStep = db.prepare(
    "UPDATE steps SET status = 'succeeded', operation = ?, error = ?, finished_at = ? WHERE id = ?",
  );
  const rejectStep = db.prepare(
    "UPDATE steps SET status = 'failed', error = ?, finished_at = ? WHERE id = ?",
  );
  const insertOutput = db.prepare(
    'INSERT OR REPLACE INTO command_outputs (step_id, stdout, stderr) VALUES (?, ?, ?)',
  );
  const insertDate = db.prepare(
    'INSERT OR REPLACE INTO previous_dates (step_id, modified_at) VALUES (?, ?)',
  );
  const insertValue = db.prepare(
    'INSERT OR REPLACE INTO extracted_values (step_id, name, value) VALUES (?, ?, ?)',
  );
  const findValues = db.prepare(
    "SELECT name, value FROM extracted_values JOIN steps ON steps.id = extracted_values.step_id WHERE steps.run_id = ? AND steps.status = 'succeeded' ORDER BY steps.id",
  );
  const findDate = db.prepare('SELECT modified_at FROM previous_dates WHERE step_id = ?');
  const endRun = db.prepare('UPDATE runs SET status = ?, finished_at = ? WHERE id = ?');

  const rememberFile = db.prepare(
    'INSERT OR REPLACE INTO files (pipeline_id, path_key, size, modified_at) VALUES (?, ?, ?, ?)',
  );
  const findPath = db.prepare('SELECT 1 FROM files WHERE pipeline_id = ? AND path_key = ?');
  const findFile = db.prepare(
    'SELECT 1 FROM files WHERE pipeline_id = ? AND path_key = ? AND size = ? AND modified_at = ?',
  );
  const findWatch = db.prepare('SELECT folder_key FROM watches WHERE pipeline_id = ?');
  const rememberWatch = db.prepare(
    'INSERT OR REPLACE INTO watches (pipeline_id, folder_key) VALUES (?, ?)',
  );

  const deleteWatch = db.prepare('DELETE FROM watches WHERE pipeline_id = ?');
  const findSchedule = db.prepare(
    'SELECT definition, next_run FROM schedules WHERE pipeline_id = ?',
  );
  const rememberSchedule = db.prepare(
    `INSERT INTO schedules (pipeline_id, definition, next_run) VALUES (?, ?, ?)
     ON CONFLICT (pipeline_id) DO UPDATE SET
       definition = excluded.definition, next_run = excluded.next_run`,
  );
  const deleteSchedule = db.prepare('DELETE FROM schedules WHERE pipeline_id = ?');

  const inheritOutput = db.prepare(
    'INSERT OR REPLACE INTO outputs (pipeline_id, path_key, size, modified_at) SELECT pipeline_id, ?, ?, ? FROM outputs WHERE path_key = ? AND size = ? AND ABS(modified_at - ?) <= ?',
  );
  const rememberOutput = db.prepare(
    'INSERT OR REPLACE INTO outputs (pipeline_id, path_key, size, modified_at) VALUES (?, ?, ?, ?)',
  );
  const findOutputPath = db.prepare('SELECT 1 FROM outputs WHERE pipeline_id = ? AND path_key = ?');
  const findOutput = db.prepare(
    'SELECT 1 FROM outputs WHERE pipeline_id = ? AND path_key = ? AND size = ? AND ABS(modified_at - ?) <= ?',
  );
  const countRuns = db.prepare(
    'SELECT COUNT(*) AS total FROM runs WHERE pipeline_id = ? AND started_at >= ?',
  );

  const insertQueued = db.prepare(
    'INSERT OR IGNORE INTO queue (pipeline_id, path, pipeline) VALUES (?, ?, ?)',
  );
  const selectQueued = db.prepare(
    'SELECT path, pipeline FROM queue WHERE pipeline_id = ? ORDER BY id',
  );
  const deleteQueued = db.prepare('DELETE FROM queue WHERE pipeline_id = ? AND path = ?');

  const reopenRun = db.prepare(
    "UPDATE runs SET status = 'running', finished_at = NULL WHERE id = ?",
  );

  const history = prepareHistory(db);

  function remember(pipelineId: string, { key, size, modifiedAt }: SeenFile): void {
    rememberFile.run(pipelineId, key, size, modifiedAt);
  }

  const stats = prepareStats(db);

  return {
    stats,

    saveQueued(pipelineId: string, { path, pipeline }: QueuedItem): void {
      insertQueued.run(pipelineId, path, pipeline);
    },

    queuedItems(pipelineId: string): QueuedItem[] {
      const rows = selectQueued.all(pipelineId);

      return rows.map((row) => ({ path: row.path as string, pipeline: row.pipeline as string }));
    },

    dropQueued(pipelineId: string, path: string, seen?: SeenFile): void {
      inTransaction(db, () => {
        if (seen) {
          remember(pipelineId, seen);
        }

        deleteQueued.run(pipelineId, path);
      });
    },

    startRun(pipelineId: string, sourcePath: string, source?: SeenFile): number {
      return inTransaction(db, () => {
        if (source) {
          remember(pipelineId, source);
        }

        deleteQueued.run(pipelineId, sourcePath);

        const { lastInsertRowid } = insertRun.run(pipelineId, sourcePath, now());

        return Number(lastInsertRowid);
      });
    },

    hasSeenPath(pipelineId: string, key: string): boolean {
      return findPath.get(pipelineId, key) !== undefined;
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

    forgetWatch(pipelineId: string): void {
      deleteWatch.run(pipelineId);
      deleteSchedule.run(pipelineId);
    },

    scheduleOf(pipelineId: string): SavedSchedule | undefined {
      const row = findSchedule.get(pipelineId);

      if (row === undefined) {
        return undefined;
      }

      return { definition: String(row.definition), nextRun: Number(row.next_run) };
    },

    saveSchedule(pipelineId: string, schedule: SavedSchedule): void {
      rememberSchedule.run(pipelineId, schedule.definition, schedule.nextRun);
    },

    resumeRun(runId: number): void {
      reopenRun.run(runId);
    },

    startStep({ runId, nodeId, operation, from }: StepStart): number {
      const { lastInsertRowid } = insertStep.run(runId, nodeId, operation, from, now());

      return Number(lastInsertRowid);
    },

    planStep(stepId: number, { to, size, modifiedAt }: StepResult): void {
      planResult.run(to ?? null, size, modifiedAt, stepId);
    },

    finishStep(stepId: number, { to, size, modifiedAt }: StepResult): void {
      succeedStep.run(to ?? null, size, modifiedAt, now(), stepId);
    },

    passStep(stepId: number, operation: string, message?: string): void {
      passStep.run(operation, message ?? null, now(), stepId);
    },

    failStep(stepId: number, error: string): void {
      rejectStep.run(error, now(), stepId);
    },

    saveCommandOutput(stepId: number, { stdout, stderr }): void {
      insertOutput.run(stepId, stdout, stderr);
    },

    savePreviousDate(stepId: number, modifiedAt: number): void {
      insertDate.run(stepId, modifiedAt);
    },

    saveExtracted(stepId: number, values: Readonly<Record<string, string>>): void {
      for (const [name, value] of Object.entries(values)) {
        insertValue.run(stepId, name, value);
      }
    },

    extractedOf(runId: number): Record<string, string> {
      const values: Record<string, string> = {};

      for (const row of findValues.all(runId)) {
        values[String(row.name)] = String(row.value);
      }

      return values;
    },

    previousDate(stepId: number): number | undefined {
      const row = findDate.get(stepId);

      return row === undefined ? undefined : Number(row.modified_at);
    },

    finishRun(runId: number, status: RunStatus): void {
      endRun.run(status, now(), runId);
    },

    recordOutput(pipelineId: string, source: SeenFile, output: SeenFile): void {
      const { key, size, modifiedAt } = output;

      inTransaction(db, () => {
        inheritOutput.run(
          key,
          size,
          modifiedAt,
          source.key,
          source.size,
          source.modifiedAt,
          COARSEST_TIMESTAMP_MS,
        );
        rememberOutput.run(pipelineId, key, size, modifiedAt);
      });
    },

    isOutput(pipelineId: string, { key, size, modifiedAt }: SeenFile): boolean {
      const row = findOutput.get(pipelineId, key, size, modifiedAt, COARSEST_TIMESTAMP_MS);

      return row !== undefined;
    },

    hasOutputPath(pipelineId: string, key: string): boolean {
      return findOutputPath.get(pipelineId, key) !== undefined;
    },

    countRunsSince(pipelineId: string, since: Date): number {
      const row = countRuns.get(pipelineId, since.toISOString());

      return Number(row?.total);
    },

    findRun: history.findRun,
    findSummary: history.findSummary,
    listRuns: history.listRuns,
    stepsOf: history.stepsOf,
    lastRun: history.lastRun,
    markRunUndone: history.markRunUndone,

    markStepUndone(step: StepRecord, restoredPath?: string): void {
      inTransaction(db, () => history.relocate(step, restoredPath));
    },

    close(): void {
      db.close();
    },
  };
}
