import { ApiError } from '@/shared/api/client';
import type { AttendancePayload, AttendanceRecord } from '@/shared/api/types';

import {
  backoffMs,
  createOfflineQueue,
  type PendingMarkRow,
  type PendingRepo,
  type PhotoStorage,
} from '../queue';

// --- Fakes en memoria --------------------------------------------------------

function memoryRepo(): PendingRepo & { rows: Map<string, PendingMarkRow> } {
  const rows = new Map<string, PendingMarkRow>();
  return {
    rows,
    init: async () => undefined,
    insert: async (r) => {
      rows.set(r.client_uuid, { ...r });
    },
    list: async () =>
      [...rows.values()].sort((a, b) => b.created_at.localeCompare(a.created_at)).map((r) => ({ ...r })),
    get: async (id) => (rows.has(id) ? { ...rows.get(id)! } : null),
    update: async (id, patch) => {
      const r = rows.get(id);
      if (r) rows.set(id, { ...r, ...patch });
    },
    remove: async (id) => {
      rows.delete(id);
    },
    count: async (status) =>
      [...rows.values()].filter((r) => (status ? r.status === status : true)).length,
  };
}

function memoryPhotos(): PhotoStorage & { files: Set<string> } {
  const files = new Set<string>();
  return {
    files,
    persist: async (_src, uuid) => {
      const name = `${uuid}.jpg`;
      files.add(name);
      return name;
    },
    resolve: (p) => `file:///docs/pending_photos/${p}`,
    exists: (p) => files.has(p),
    remove: async (p) => {
      files.delete(p);
    },
  };
}

let seq = 0;
function payload(over: Partial<AttendancePayload> = {}): AttendancePayload {
  seq += 1;
  return {
    client_uuid: `uuid-${seq}`,
    kind: 'check_in',
    captured_at: `2026-12-04T08:0${seq % 10}:00-05:00`,
    latitude: -2.17,
    longitude: -79.92,
    accuracy_m: 12,
    mocked_location: false,
    method: 'face',
    liveness: { passed: true, steps: ['blink', 'smile'], duration_ms: 3400 },
    biometric: null,
    photo_uri: 'file:///cache/photo.jpg',
    ...over,
  };
}

function record(p: AttendancePayload): AttendanceRecord {
  return {
    id: 1,
    client_uuid: p.client_uuid,
    kind: p.kind,
    status: 'pending',
    rejection_reason: null,
    captured_at: p.captured_at,
    received_at: p.captured_at,
    within_geofence: true,
    distance_m: 10,
    match_score: null,
    spoof_score: null,
    offline: true,
  };
}

function setup(send: jest.Mock, start = new Date('2026-12-04T13:00:00Z')) {
  const repo = memoryRepo();
  const photos = memoryPhotos();
  let now = start;
  const q = createOfflineQueue({ repo, photos, send, now: () => now });
  return {
    q,
    repo,
    photos,
    advance: (ms: number) => {
      now = new Date(now.getTime() + ms);
    },
  };
}

// --- Tests ------------------------------------------------------------------

const fingerprint = (): Partial<AttendancePayload> => ({
  method: 'fingerprint',
  liveness: null,
  biometric: { passed: true, type: 'fingerprint', security_level: 'strong' },
  photo_uri: null,
});

describe('offline queue · huella', () => {
  it('encola sin foto y reconstruye el payload con la biometría', async () => {
    const send = jest.fn(async (p: AttendancePayload) => record(p));
    const { q, photos } = setup(send);
    const p = payload(fingerprint());
    const row = await q.enqueue(p);
    expect(row.photo_path).toBe('');
    expect(row.method).toBe('fingerprint');
    expect(photos.files.size).toBe(0);

    const summary = await q.sync();
    expect(summary.sent).toHaveLength(1);
    expect(summary.failed).toBe(0);
    expect(send.mock.calls[0]![0]).toMatchObject({
      method: 'fingerprint',
      photo_uri: null,
      liveness: null,
      biometric: { passed: true, type: 'fingerprint', security_level: 'strong' },
    });
  });

  it('descartar una marcación sin foto no intenta borrar archivos', async () => {
    const { q, photos } = setup(jest.fn());
    const remove = jest.spyOn(photos, 'remove');
    const p = payload(fingerprint());
    await q.enqueue(p);
    await q.discard(p.client_uuid);
    expect(remove).not.toHaveBeenCalled();
    expect(await q.count()).toBe(0);
  });

  it('filas antiguas sin columna method se envían como rostro', async () => {
    const send = jest.fn(async (p: AttendancePayload) => record(p));
    const { q, repo } = setup(send);
    const p = payload();
    await q.enqueue(p);
    const legacy = { ...repo.rows.get(p.client_uuid)! } as Partial<PendingMarkRow>;
    delete legacy.method;
    delete legacy.biometric_json;
    repo.rows.set(p.client_uuid, legacy as PendingMarkRow);
    await q.sync();
    expect(send.mock.calls[0]![0]).toMatchObject({ method: 'face', biometric: null });
  });
});

describe('offline queue', () => {
  it('enqueue guarda la fila y persiste la foto', async () => {
    const { q, repo, photos } = setup(jest.fn());
    const p = payload({ mocked_location: true });
    const row = await q.enqueue(p);
    expect(row.status).toBe('queued');
    expect(row.attempts).toBe(0);
    expect(row.mocked_location).toBe(1);
    expect(JSON.parse(row.liveness_json)).toEqual(p.liveness);
    expect(photos.files.has(row.photo_path)).toBe(true);
    expect(await q.count()).toBe(1);
    expect(repo.rows.get(p.client_uuid)?.photo_path).toBe(`${p.client_uuid}.jpg`);
  });

  it('sync envía en orden de creación y en 2xx borra fila y foto', async () => {
    const sent: string[] = [];
    const send = jest.fn(async (p: AttendancePayload) => {
      sent.push(p.client_uuid);
      return record(p);
    });
    const { q, photos, advance } = setup(send);
    const a = payload();
    await q.enqueue(a);
    advance(1000);
    const b = payload({ kind: 'check_out' });
    await q.enqueue(b);

    const summary = await q.sync();
    expect(sent).toEqual([a.client_uuid, b.client_uuid]);
    expect(summary.sent).toHaveLength(2);
    expect(summary.remaining).toBe(0);
    expect(await q.count()).toBe(0);
    expect(photos.files.size).toBe(0);
    // Reconstruye el payload con la foto persistida.
    expect(send.mock.calls[0]![0]).toMatchObject({
      client_uuid: a.client_uuid,
      photo_uri: `file:///docs/pending_photos/${a.client_uuid}.jpg`,
      mocked_location: false,
      liveness: a.liveness,
    });
  });

  it('error de red: incrementa intentos, aplica backoff y se detiene', async () => {
    const send = jest.fn(async (_p: AttendancePayload): Promise<AttendanceRecord> => {
      throw new ApiError(0, 'network_error', 'sin red');
    });
    const { q, repo, advance } = setup(send);
    const a = payload();
    const b = payload();
    await q.enqueue(a);
    advance(10);
    await q.enqueue(b);

    const s1 = await q.sync();
    expect(s1.stoppedBy).toBe('network');
    expect(send).toHaveBeenCalledTimes(1); // no insiste con el resto
    const row = repo.rows.get(a.client_uuid)!;
    expect(row.attempts).toBe(1);
    expect(row.status).toBe('queued');
    expect(row.last_error).toContain('network_error');
    expect(row.next_attempt_at).not.toBeNull();

    // Dentro del backoff: se salta la fila a (pero intenta b).
    advance(1_000);
    await q.sync();
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[1]![0]).toMatchObject({ client_uuid: b.client_uuid });

    // `force` ignora el backoff.
    await q.sync({ force: true });
    expect(repo.rows.get(a.client_uuid)!.attempts).toBe(2);
  });

  it('5xx se reintenta luego (no es definitivo)', async () => {
    const send = jest.fn(async () => {
      throw new ApiError(503, 'http_503', 'caído');
    });
    const { q, repo } = setup(send);
    const a = payload();
    await q.enqueue(a);
    const s = await q.sync();
    expect(s.stoppedBy).toBe('server');
    expect(repo.rows.get(a.client_uuid)).toMatchObject({ status: 'queued', attempts: 1 });
  });

  it('4xx (excepto 401/429) marca como fallida permanente y la conserva', async () => {
    const send = jest
      .fn()
      .mockRejectedValueOnce(new ApiError(409, 'face_not_enrolled', 'no enrolado'))
      .mockImplementationOnce(async (p: AttendancePayload) => record(p));
    const { q, repo, photos, advance } = setup(send);
    const a = payload();
    await q.enqueue(a);
    advance(10);
    const b = payload();
    await q.enqueue(b);

    const s = await q.sync();
    expect(s.failed).toBe(1);
    expect(s.sent).toHaveLength(1); // sigue con el resto
    const row = repo.rows.get(a.client_uuid)!;
    expect(row.status).toBe('failed');
    expect(row.last_error).toContain('face_not_enrolled');
    expect(photos.files.has(row.photo_path)).toBe(true);

    // Las fallidas no se reintentan.
    send.mockClear();
    await q.sync({ force: true });
    expect(send).not.toHaveBeenCalled();
    expect(await q.count('failed')).toBe(1);

    // Descartar borra fila y foto.
    await q.discard(a.client_uuid);
    expect(await q.count()).toBe(0);
    expect(photos.files.size).toBe(0);
  });

  it('401 conserva la fila en cola sin contar intento y detiene el sync', async () => {
    const send = jest.fn(async () => {
      throw new ApiError(401, 'invalid_refresh_token', 'sesión');
    });
    const { q, repo } = setup(send);
    const a = payload();
    await q.enqueue(a);
    await q.enqueue(payload());
    const s = await q.sync();
    expect(s.stoppedBy).toBe('unauthorized');
    expect(send).toHaveBeenCalledTimes(1);
    expect(repo.rows.get(a.client_uuid)).toMatchObject({ status: 'queued', attempts: 0 });
  });

  it('429 reintenta con backoff', async () => {
    const send = jest.fn(async () => {
      throw new ApiError(429, 'rate_limited', 'espera');
    });
    const { q, repo } = setup(send);
    const a = payload();
    await q.enqueue(a);
    const s = await q.sync();
    expect(s.stoppedBy).toBe('rate_limited');
    expect(repo.rows.get(a.client_uuid)).toMatchObject({ status: 'queued', attempts: 1 });
  });

  it('foto faltante → fallida sin llamar al servidor', async () => {
    const send = jest.fn();
    const { q, repo, photos } = setup(send);
    const a = payload();
    const row = await q.enqueue(a);
    photos.files.delete(row.photo_path);
    await q.sync();
    expect(send).not.toHaveBeenCalled();
    expect(repo.rows.get(a.client_uuid)!.status).toBe('failed');
  });

  it('sync concurrente es single-flight', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const send = jest.fn(async (p: AttendancePayload) => {
      await gate;
      return record(p);
    });
    const { q } = setup(send);
    await q.enqueue(payload());
    const s1 = q.sync();
    const s2 = q.sync();
    release();
    const [r1, r2] = await Promise.all([s1, s2]);
    expect(r1).toBe(r2);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('backoff crece exponencialmente con tope', () => {
    expect(backoffMs(1)).toBe(30_000);
    expect(backoffMs(2)).toBe(60_000);
    expect(backoffMs(3)).toBe(120_000);
    expect(backoffMs(20)).toBe(30 * 60_000);
  });
});
