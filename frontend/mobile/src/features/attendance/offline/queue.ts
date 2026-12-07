// Cola offline de marcaciones. Sin imports nativos: la base de datos, el sistema de archivos y el
// envío HTTP se inyectan (ver `adapters.ts` para las implementaciones reales con expo-sqlite /
// expo-file-system) para poder probarla con fakes en memoria.

import { ApiError } from '@/shared/api/client';
import type {
  AttendanceKind,
  AttendanceMethod,
  AttendancePayload,
  AttendanceRecord,
  BiometricResult,
  LivenessResult,
} from '@/shared/api/types';

export type PendingStatus = 'queued' | 'failed';

/** Fila de la tabla `pending_marks`. */
export interface PendingMarkRow {
  client_uuid: string;
  kind: AttendanceKind;
  captured_at: string;
  latitude: number;
  longitude: number;
  accuracy_m: number;
  /** 0/1 en SQLite. */
  mocked_location: number;
  /** JSON de `LivenessResult`, o `'null'` si se marcó con huella. */
  liveness_json: string;
  /** `fingerprint` | `face`. Filas anteriores a esta columna: `face`. */
  method: AttendanceMethod;
  /** JSON de `BiometricResult` (solo huella). */
  biometric_json: string | null;
  /** Nombre del archivo dentro del directorio de fotos pendientes (relativo); `''` si no hay foto. */
  photo_path: string;
  attempts: number;
  last_error: string | null;
  created_at: string;
  /** `queued` = se reintentará; `failed` = rechazo permanente (4xx), se conserva para mostrarlo. */
  status: PendingStatus;
  /** ISO; no reintentar antes de esta hora (backoff). */
  next_attempt_at: string | null;
}

export interface PendingRepo {
  init(): Promise<void>;
  insert(row: PendingMarkRow): Promise<void>;
  list(): Promise<PendingMarkRow[]>;
  get(clientUuid: string): Promise<PendingMarkRow | null>;
  update(
    clientUuid: string,
    patch: Partial<Pick<PendingMarkRow, 'attempts' | 'last_error' | 'status' | 'next_attempt_at'>>,
  ): Promise<void>;
  remove(clientUuid: string): Promise<void>;
  count(status?: PendingStatus): Promise<number>;
}

export interface PhotoStorage {
  /** Copia la foto a almacenamiento persistente. Devuelve el nombre relativo guardado. */
  persist(sourceUri: string, clientUuid: string): Promise<string>;
  /** URI `file://` absoluta para enviar. */
  resolve(photoPath: string): string;
  exists(photoPath: string): boolean;
  remove(photoPath: string): Promise<void>;
}

export type AttendanceSender = (payload: AttendancePayload) => Promise<AttendanceRecord>;

export interface QueueDeps {
  repo: PendingRepo;
  photos: PhotoStorage;
  /** Debe enviar con `offline=true`. */
  send: AttendanceSender;
  now?: () => Date;
}

export interface SyncSummary {
  sent: AttendanceRecord[];
  failed: number;
  retried: number;
  remaining: number;
  /** Motivo por el que se detuvo antes de terminar (red, sesión, rate limit). */
  stoppedBy: 'network' | 'server' | 'unauthorized' | 'rate_limited' | null;
}

export interface SyncOptions {
  /** Ignora el backoff (botón "Sincronizar"). */
  force?: boolean;
}

const BACKOFF_BASE_MS = 30_000;
const BACKOFF_MAX_MS = 30 * 60_000;

/** 30 s, 60 s, 2 min, 4 min… hasta 30 min. */
export function backoffMs(attempts: number): number {
  return Math.min(BACKOFF_MAX_MS, BACKOFF_BASE_MS * 2 ** Math.max(0, attempts - 1));
}

function parseJson<T>(raw: string | null | undefined): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T | null;
  } catch {
    return null;
  }
}

export function rowToPayload(row: PendingMarkRow, photos: PhotoStorage): AttendancePayload {
  return {
    client_uuid: row.client_uuid,
    kind: row.kind,
    captured_at: row.captured_at,
    latitude: row.latitude,
    longitude: row.longitude,
    accuracy_m: row.accuracy_m,
    mocked_location: row.mocked_location === 1,
    method: row.method ?? 'face',
    liveness: parseJson<LivenessResult>(row.liveness_json),
    biometric: parseJson<BiometricResult>(row.biometric_json),
    photo_uri: row.photo_path ? photos.resolve(row.photo_path) : null,
  };
}

function errorText(e: unknown): string {
  if (e instanceof ApiError) return `${e.code}: ${e.message}`;
  if (e instanceof Error) return e.message;
  return String(e);
}

export interface OfflineQueue {
  init(): Promise<void>;
  enqueue(payload: AttendancePayload): Promise<PendingMarkRow>;
  list(): Promise<PendingMarkRow[]>;
  count(status?: PendingStatus): Promise<number>;
  /** Elimina un elemento (p. ej. descartar uno fallido) y su foto. */
  discard(clientUuid: string): Promise<void>;
  sync(options?: SyncOptions): Promise<SyncSummary>;
}

export function createOfflineQueue(deps: QueueDeps): OfflineQueue {
  const now = deps.now ?? (() => new Date());
  let syncing: Promise<SyncSummary> | null = null;

  async function enqueue(payload: AttendancePayload): Promise<PendingMarkRow> {
    const photo_path = payload.photo_uri
      ? await deps.photos.persist(payload.photo_uri, payload.client_uuid)
      : '';
    const row: PendingMarkRow = {
      client_uuid: payload.client_uuid,
      kind: payload.kind,
      captured_at: payload.captured_at,
      latitude: payload.latitude,
      longitude: payload.longitude,
      accuracy_m: payload.accuracy_m,
      mocked_location: payload.mocked_location ? 1 : 0,
      liveness_json: JSON.stringify(payload.liveness),
      method: payload.method,
      biometric_json: payload.biometric ? JSON.stringify(payload.biometric) : null,
      photo_path,
      attempts: 0,
      last_error: null,
      created_at: now().toISOString(),
      status: 'queued',
      next_attempt_at: null,
    };
    await deps.repo.insert(row);
    return row;
  }

  async function discard(clientUuid: string): Promise<void> {
    const row = await deps.repo.get(clientUuid);
    await deps.repo.remove(clientUuid);
    if (row?.photo_path) await deps.photos.remove(row.photo_path).catch(() => undefined);
  }

  async function runSync(options: SyncOptions): Promise<SyncSummary> {
    const summary: SyncSummary = { sent: [], failed: 0, retried: 0, remaining: 0, stoppedBy: null };
    const rows = (await deps.repo.list())
      .filter((r) => r.status === 'queued')
      .sort((a, b) => a.created_at.localeCompare(b.created_at));

    for (const row of rows) {
      const t = now();
      if (!options.force && row.next_attempt_at && new Date(row.next_attempt_at) > t) continue;

      if (row.photo_path && !deps.photos.exists(row.photo_path)) {
        await deps.repo.update(row.client_uuid, {
          status: 'failed',
          last_error: 'photo_missing: La foto de la marcación ya no existe en el teléfono.',
        });
        summary.failed += 1;
        continue;
      }

      try {
        const record = await deps.send(rowToPayload(row, deps.photos));
        await deps.repo.remove(row.client_uuid);
        if (row.photo_path) await deps.photos.remove(row.photo_path).catch(() => undefined);
        summary.sent.push(record);
      } catch (e) {
        const status = e instanceof ApiError ? e.status : 0;
        const attempts = row.attempts + 1;
        const retry = {
          attempts,
          last_error: errorText(e),
          next_attempt_at: new Date(t.getTime() + backoffMs(attempts)).toISOString(),
        };

        if (status === 0 || status >= 500) {
          // Red caída o servidor con problemas: reintentar luego y no insistir con el resto.
          await deps.repo.update(row.client_uuid, retry);
          summary.retried += 1;
          summary.stoppedBy = status === 0 ? 'network' : 'server';
          break;
        }
        if (status === 401) {
          // El cliente ya intentó refrescar el token: la sesión no es válida. Se conserva.
          await deps.repo.update(row.client_uuid, { last_error: errorText(e) });
          summary.stoppedBy = 'unauthorized';
          break;
        }
        if (status === 429) {
          await deps.repo.update(row.client_uuid, retry);
          summary.retried += 1;
          summary.stoppedBy = 'rate_limited';
          break;
        }
        // Cualquier otro 4xx: rechazo definitivo; se conserva para mostrarlo.
        await deps.repo.update(row.client_uuid, {
          attempts,
          status: 'failed',
          last_error: errorText(e),
          next_attempt_at: null,
        });
        summary.failed += 1;
      }
    }

    summary.remaining = await deps.repo.count('queued');
    return summary;
  }

  function sync(options: SyncOptions = {}): Promise<SyncSummary> {
    if (!syncing) {
      syncing = runSync(options).finally(() => {
        syncing = null;
      });
    }
    return syncing;
  }

  return {
    init: () => deps.repo.init(),
    enqueue,
    list: () => deps.repo.list(),
    count: (status) => deps.repo.count(status),
    discard,
    sync,
  };
}
