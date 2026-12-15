import type { DatabaseSync } from 'node:sqlite';

const CREATE_RUN_TABLES = `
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
`;

const CREATE_SEEN_TABLES = `
  CREATE TABLE files (
    pipeline_id TEXT NOT NULL,
    path_key TEXT NOT NULL,
    size INTEGER NOT NULL,
    modified_at REAL NOT NULL,
    PRIMARY KEY (pipeline_id, path_key)
  );

  CREATE TABLE watches (
    pipeline_id TEXT PRIMARY KEY,
    folder_key TEXT NOT NULL
  );
`;

const CREATE_OUTPUT_TABLES = `
  CREATE TABLE outputs (
    pipeline_id TEXT NOT NULL,
    path_key TEXT NOT NULL,
    size INTEGER NOT NULL,
    modified_at REAL NOT NULL,
    PRIMARY KEY (pipeline_id, path_key)
  );
`;

const CREATE_QUEUE_TABLES = `
  CREATE TABLE queue (
    id INTEGER PRIMARY KEY,
    pipeline_id TEXT NOT NULL,
    path TEXT NOT NULL,
    pipeline TEXT NOT NULL,
    UNIQUE (pipeline_id, path)
  );
`;

const CREATE_COMMAND_OUTPUT_TABLES = `
  CREATE TABLE command_outputs (
    step_id INTEGER PRIMARY KEY REFERENCES steps (id),
    stdout TEXT NOT NULL,
    stderr TEXT NOT NULL
  );
`;

const CREATE_INDEXES = `
  CREATE INDEX IF NOT EXISTS steps_run_id ON steps (run_id);
  CREATE INDEX IF NOT EXISTS runs_pipeline_id ON runs (pipeline_id, id);
`;

const CREATE_ADDED_TABLES = `
  CREATE TABLE IF NOT EXISTS previous_dates (
    step_id INTEGER PRIMARY KEY REFERENCES steps (id),
    modified_at REAL NOT NULL
  );

  CREATE TABLE IF NOT EXISTS schedules (
    pipeline_id TEXT PRIMARY KEY,
    definition TEXT NOT NULL,
    next_run INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS extracted_values (
    step_id INTEGER NOT NULL REFERENCES steps (id),
    name TEXT NOT NULL,
    value TEXT NOT NULL,
    PRIMARY KEY (step_id, name)
  );
`;

const MIGRATIONS = [
  CREATE_RUN_TABLES,
  CREATE_SEEN_TABLES,
  CREATE_OUTPUT_TABLES,
  CREATE_QUEUE_TABLES,
  CREATE_COMMAND_OUTPUT_TABLES,
];

const SCHEMA_VERSION = MIGRATIONS.length;

export function prepareSchema(db: DatabaseSync): void {
  const row = db.prepare('PRAGMA user_version').get();
  const version = Number(row?.user_version);

  if (version > SCHEMA_VERSION) {
    throw new Error(`지원하지 않는 로그 형식 버전: ${version}`);
  }

  if (version < SCHEMA_VERSION) {
    const tables = MIGRATIONS.slice(version).join('');

    db.exec(`BEGIN; ${tables} PRAGMA user_version = ${SCHEMA_VERSION}; COMMIT;`);
  }

  db.exec(CREATE_ADDED_TABLES);
  db.exec(CREATE_INDEXES);
}
