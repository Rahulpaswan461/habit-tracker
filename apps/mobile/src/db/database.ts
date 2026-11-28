import * as SQLite from 'expo-sqlite';

/** Single app database. Opened lazily so non-React code (sync, health) can use it. */
let db: SQLite.SQLiteDatabase | null = null;

const MIGRATIONS: string[] = [
  // v1
  `
  CREATE TABLE IF NOT EXISTS habits (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    kind TEXT NOT NULL,
    target REAL NOT NULL,
    unit TEXT,
    increment REAL,
    scheduleDays INTEGER NOT NULL,
    timeOfDay TEXT NOT NULL,
    reminderTime TEXT,
    sortOrder INTEGER NOT NULL,
    createdDay TEXT NOT NULL,
    archivedDay TEXT,
    updatedAt INTEGER NOT NULL,
    deletedAt INTEGER,
    dirty INTEGER NOT NULL DEFAULT 1
  );
  CREATE TABLE IF NOT EXISTS entries (
    id TEXT PRIMARY KEY NOT NULL,
    habitId TEXT NOT NULL,
    day TEXT NOT NULL,
    value REAL NOT NULL,
    source TEXT NOT NULL,
    updatedAt INTEGER NOT NULL,
    deletedAt INTEGER,
    dirty INTEGER NOT NULL DEFAULT 1
  );
  CREATE INDEX IF NOT EXISTS entries_day ON entries(day);
  CREATE TABLE IF NOT EXISTS shield_events (
    id TEXT PRIMARY KEY NOT NULL,
    day TEXT NOT NULL,
    createdAt INTEGER NOT NULL,
    updatedAt INTEGER NOT NULL,
    deletedAt INTEGER,
    dirty INTEGER NOT NULL DEFAULT 1
  );
  CREATE TABLE IF NOT EXISTS health_daily (
    day TEXT PRIMARY KEY NOT NULL,
    steps REAL NOT NULL DEFAULT 0,
    activeKcal REAL NOT NULL DEFAULT 0,
    activeMinutes REAL NOT NULL DEFAULT 0,
    updatedAt INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS meta (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
  );
  `,
];

/**
 * Open the database and run migrations. Must finish before any query
 * (the web build of SQLite also needs this async open to load its worker).
 */
export async function initDb(): Promise<SQLite.SQLiteDatabase> {
  if (db) return db;
  const opened = await SQLite.openDatabaseAsync('zenith.db');
  await opened.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const row = await opened.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  let version = row?.user_version ?? 0;
  while (version < MIGRATIONS.length) {
    const sql = MIGRATIONS[version]!;
    const next = version + 1;
    await opened.withTransactionAsync(async () => {
      await opened.execAsync(sql);
      await opened.execAsync(`PRAGMA user_version = ${next}`);
    });
    version = next;
  }
  db = opened;
  return db;
}

export function getDb(): SQLite.SQLiteDatabase {
  if (!db) throw new Error('Database not ready: call initDb() first.');
  return db;
}

/** Remove every local row (sign-out, account deletion). */
export async function wipeLocalData() {
  await getDb().execAsync('DELETE FROM habits; DELETE FROM entries; DELETE FROM shield_events; DELETE FROM health_daily; DELETE FROM meta;');
}
