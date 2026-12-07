import type { AttendanceKind, AttendanceRecord } from '@/shared/api/types';

export const opposite = (k: AttendanceKind): AttendanceKind =>
  k === 'check_in' ? 'check_out' : 'check_in';

/**
 * `next_kind` del servidor no conoce las marcaciones aún en cola. Si hay una en cola más reciente
 * que la última registrada en el servidor, la siguiente es la opuesta a esa.
 */
export function effectiveNextKind(
  serverNext: AttendanceKind,
  lastServer: Pick<AttendanceRecord, 'captured_at'> | null,
  queued: readonly { kind: AttendanceKind; captured_at: string; status: string }[],
): AttendanceKind {
  const lastServerTime = lastServer ? new Date(lastServer.captured_at).getTime() : -Infinity;
  const newest = queued
    .filter((q) => q.status === 'queued' && new Date(q.captured_at).getTime() > lastServerTime)
    .sort((a, b) => new Date(b.captured_at).getTime() - new Date(a.captured_at).getTime())[0];
  return newest ? opposite(newest.kind) : serverNext;
}
