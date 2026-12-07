import { Directory, File, Paths } from 'expo-file-system';
import * as SQLite from 'expo-sqlite';

import type { PendingMarkRow, PendingRepo, PendingStatus, PhotoStorage } from './queue';

const CREATE_SQL = `
CREATE TABLE IF NOT EXISTS pending_marks (
  client_uuid TEXT PRIMARY KEY NOT NULL,
  kind TEXT NOT NULL,
  captured_at TEXT NOT NULL,
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  accuracy_m REAL NOT NULL,
  mocked_location INTEGER NOT NULL DEFAULT 0,
  liveness_json TEXT NOT NULL,
  method TEXT NOT NULL DEFAULT 'face',
  biometric_json TEXT,
  photo_path TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  next_attempt_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_pending_marks_status ON pending_marks(status);
`;

/** Columnas agregadas después de la primera versión: se crean en bases ya instaladas. */
const ADDED_COLUMNS: { name: string; ddl: string }[] = [
  { name: 'method', ddl: "ALTER TABLE pending_marks ADD COLUMN method TEXT NOT NULL DEFAULT 'face'" },
  { name: 'biometric_json', ddl: 'ALTER TABLE pending_marks ADD COLUMN biometric_json TEXT' },
];

async function migrate(d: SQLite.SQLiteDatabase): Promise<void> {
  const cols = await d.getAllAsync<{ name: string }>('PRAGMA table_info(pending_marks)');
  const existing = new Set(cols.map((c) => c.name));
  for (const col of ADDED_COLUMNS) {
    if (!existing.has(col.name)) await d.execAsync(col.ddl);
  }
}

export function createSqliteRepo(dbName = 'asistencia.db'): PendingRepo {
  let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

  const db = (): Promise<SQLite.SQLiteDatabase> => {
    if (!dbPromise) {
      dbPromise = (async () => {
        const d = await SQLite.openDatabaseAsync(dbName);
        await d.execAsync('PRAGMA journal_mode = WAL;');
        await d.execAsync(CREATE_SQL);
        await migrate(d);
        return d;
      })();
    }
    return dbPromise;
  };

  return {
    async init() {
      await db();
    },
    async insert(r) {
      await (
        await db()
      ).runAsync(
        `INSERT OR REPLACE INTO pending_marks
          (client_uuid, kind, captured_at, latitude, longitude, accuracy_m, mocked_location,
           liveness_json, method, biometric_json, photo_path, attempts, last_error, created_at, status,
           next_attempt_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          r.client_uuid,
          r.kind,
          r.captured_at,
          r.latitude,
          r.longitude,
          r.accuracy_m,
          r.mocked_location,
          r.liveness_json,
          r.method,
          r.biometric_json,
          r.photo_path,
          r.attempts,
          r.last_error,
          r.created_at,
          r.status,
          r.next_attempt_at,
        ],
      );
    },
    async list() {
      return (await db()).getAllAsync<PendingMarkRow>(
        'SELECT * FROM pending_marks ORDER BY created_at DESC',
      );
    },
    async get(clientUuid) {
      return (await db()).getFirstAsync<PendingMarkRow>(
        'SELECT * FROM pending_marks WHERE client_uuid = ?',
        [clientUuid],
      );
    },
    async update(clientUuid, patch) {
      const entries = Object.entries(patch).filter(([, v]) => v !== undefined);
      if (entries.length === 0) return;
      const sets = entries.map(([k]) => `${k} = ?`).join(', ');
      const values = entries.map(([, v]) => v as string | number | null);
      await (
        await db()
      ).runAsync(`UPDATE pending_marks SET ${sets} WHERE client_uuid = ?`, [...values, clientUuid]);
    },
    async remove(clientUuid) {
      await (await db()).runAsync('DELETE FROM pending_marks WHERE client_uuid = ?', [clientUuid]);
    },
    async count(status?: PendingStatus) {
      const row = status
        ? await (
            await db()
          ).getFirstAsync<{ n: number }>(
            'SELECT COUNT(*) AS n FROM pending_marks WHERE status = ?',
            [status],
          )
        : await (await db()).getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM pending_marks');
      return row?.n ?? 0;
    },
  };
}

/** Fotos de la cola en `documentDirectory/pending_photos/` (no las borra el sistema). */
export function createPhotoStorage(folder = 'pending_photos'): PhotoStorage {
  const dir = (): Directory => {
    const d = new Directory(Paths.document, folder);
    if (!d.exists) d.create({ intermediates: true });
    return d;
  };
  return {
    async persist(sourceUri, clientUuid) {
      const name = `${clientUuid}.jpg`;
      const dest = new File(dir(), name);
      if (dest.exists) dest.delete();
      await new File(sourceUri).copy(dest);
      return name;
    },
    resolve(photoPath) {
      return new File(dir(), photoPath).uri;
    },
    exists(photoPath) {
      return new File(dir(), photoPath).exists;
    },
    async remove(photoPath) {
      const f = new File(dir(), photoPath);
      if (f.exists) f.delete();
    },
  };
}
