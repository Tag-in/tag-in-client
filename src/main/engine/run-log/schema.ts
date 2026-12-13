import type { DatabaseSync } from 'node:sqlite';

const SCHEMA_VERSION = 1;

const CREATE_TABLES = `
  BEGIN;

  CREATE TABLE runs (
    id INTEGER PRIMARY KEY,
    pipeline_id TEXT NOT NULL,
    source_path TEXT NOT NULL,
    status TEXT NOT NULL,
    started_at TEXT NOT NULL,
    finished_at TEXT
  );

  CREATE TABLE steps (
    id INTEGER PRIMARY KEY,
    run_id INTEGER NOT NULL REFERENCES runs (id),
    node_id TEXT NOT NULL,
    operation TEXT NOT NULL,
    from_path TEXT NOT NULL,
    to_path TEXT,
    result_size INTEGER,
    result_modified_at REAL,
    status TEXT NOT NULL,
    error TEXT,
    started_at TEXT NOT NULL,
    finished_at TEXT
  );

  PRAGMA user_version = ${SCHEMA_VERSION};

  COMMIT;
`;

export function prepareSchema(db: DatabaseSync): void {
  const row = db.prepare('PRAGMA user_version').get();
  const version = Number(row?.user_version);

  if (version === 0) {
    db.exec(CREATE_TABLES);

    return;
  }

  if (version !== SCHEMA_VERSION) {
    throw new Error(`지원하지 않는 로그 형식 버전: ${version}`);
  }
}
