import { extname } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import type { RunStats, StatusCounts } from '../../../shared/ipc/index.ts';

const EXTENSION_LIMIT = 6;

const HOURS_IN_DAY = 24;

const COUNT_BY_STATUS = `
  SELECT status, COUNT(*) AS total
  FROM runs
  WHERE started_at >= ? AND started_at < ?
  GROUP BY status
`;

const COUNT_BY_DAY = `
  SELECT date(started_at, 'localtime') AS day, status, COUNT(*) AS total
  FROM runs
  WHERE started_at >= ?
  GROUP BY day, status
`;

const COUNT_BY_HOUR = `
  SELECT CAST(strftime('%H', started_at, 'localtime') AS INTEGER) AS hour, COUNT(*) AS total
  FROM runs
  WHERE started_at >= ?
  GROUP BY hour
`;

const COUNT_BY_PIPELINE = `
  SELECT pipeline_id, status, COUNT(*) AS total
  FROM runs
  WHERE started_at >= ?
  GROUP BY pipeline_id, status
`;

const COUNT_BY_EXTENSION = `
  SELECT extension_of(source_path) AS name, COUNT(*) AS total
  FROM runs
  WHERE started_at >= ?
  GROUP BY name
  ORDER BY total DESC, name
  LIMIT ${EXTENSION_LIMIT}
`;

const COUNT_BY_OPERATION = `
  SELECT operation, COUNT(*) AS total
  FROM steps
  WHERE status = 'succeeded' AND started_at >= ? AND operation NOT LIKE 'condition%'
  GROUP BY operation
  ORDER BY total DESC, operation
`;

const SUM_RESULT_BYTES = `
  SELECT COALESCE(SUM(result_size), 0) AS total
  FROM steps
  WHERE id IN (
    SELECT MAX(id)
    FROM steps
    WHERE status = 'succeeded' AND to_path IS NOT NULL AND started_at >= ?
    GROUP BY run_id
  )
`;

function extensionOf(path: unknown): string {
  return extname(path as string)
    .slice(1)
    .toLowerCase();
}

function startOfDay(now: Date, daysAgo: number): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo);
}

function dayKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${date.getFullYear()}-${month}-${day}`;
}

function emptyCounts(): StatusCounts {
  return { running: 0, succeeded: 0, failed: 0, undone: 0 };
}

export function prepareStats(db: DatabaseSync) {
  db.function('extension_of', { deterministic: true }, extensionOf);

  const byStatus = db.prepare(COUNT_BY_STATUS);
  const byDay = db.prepare(COUNT_BY_DAY);
  const byHour = db.prepare(COUNT_BY_HOUR);
  const byPipeline = db.prepare(COUNT_BY_PIPELINE);
  const byExtension = db.prepare(COUNT_BY_EXTENSION);
  const byOperation = db.prepare(COUNT_BY_OPERATION);
  const resultBytes = db.prepare(SUM_RESULT_BYTES);

  function countsBetween(since: string, until: string): StatusCounts {
    const counts = emptyCounts();

    for (const row of byStatus.all(since, until)) {
      counts[row.status as keyof StatusCounts] = Number(row.total);
    }

    return counts;
  }

  function dailyCounts(now: Date, days: number, since: string): RunStats['daily'] {
    const daily = new Map<string, StatusCounts>();

    for (let daysAgo = days - 1; daysAgo >= 0; daysAgo -= 1) {
      daily.set(dayKey(startOfDay(now, daysAgo)), emptyCounts());
    }

    for (const row of byDay.all(since)) {
      const counts = daily.get(row.day as string);

      if (counts) {
        counts[row.status as keyof StatusCounts] = Number(row.total);
      }
    }

    return [...daily].map(([day, counts]) => ({ day, ...counts }));
  }

  function hourlyCounts(since: string): number[] {
    const hours = new Array<number>(HOURS_IN_DAY).fill(0);

    for (const row of byHour.all(since)) {
      hours[Number(row.hour)] = Number(row.total);
    }

    return hours;
  }

  function pipelineCounts(since: string): RunStats['pipelines'] {
    const pipelines = new Map<string, StatusCounts>();

    for (const row of byPipeline.all(since)) {
      const pipelineId = row.pipeline_id as string;
      const counts = pipelines.get(pipelineId) ?? emptyCounts();

      counts[row.status as keyof StatusCounts] = Number(row.total);
      pipelines.set(pipelineId, counts);
    }

    return [...pipelines].map(([pipelineId, counts]) => ({ pipelineId, ...counts }));
  }

  return function stats(days: number, now: Date = new Date()): RunStats {
    const since = startOfDay(now, days - 1).toISOString();
    const previousSince = startOfDay(now, days * 2 - 1).toISOString();
    const until = startOfDay(now, -1).toISOString();

    return {
      current: countsBetween(since, until),
      previous: countsBetween(previousSince, since),
      bytes: Number(resultBytes.get(since)?.total),
      daily: dailyCounts(now, days, since),
      hours: hourlyCounts(since),
      pipelines: pipelineCounts(since),
      extensions: byExtension.all(since).map((row) => {
        return { name: row.name as string, count: Number(row.total) };
      }),
      operations: byOperation.all(since).map((row) => {
        return { operation: row.operation as string, count: Number(row.total) };
      }),
    };
  };
}
