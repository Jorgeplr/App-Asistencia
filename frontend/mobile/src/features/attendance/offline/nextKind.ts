import type { AttendanceKind, AttendanceRecord } from '@/shared/api/types';

/**
 * Orden del día: entrada → (salida a almuerzo → regreso) → salida → entrada…
 * Misma regla que el servidor (backend/api/app/services/attendance_sequence.rb).
 * `lunchPending`: hoy hay almuerzo en el horario y aún no salió a almorzar.
 */
export function nextKindAfter(last: AttendanceKind | null, lunchPending: boolean): AttendanceKind {
  switch (last) {
    case 'check_in':
      return lunchPending ? 'lunch_out' : 'check_out';
    case 'lunch_out':
      return 'lunch_in';
    case 'lunch_in':
      return 'check_out';
    default:
      return 'check_in';
  }
}

export interface TodayLunch {
  /** El horario de hoy tiene almuerzo. */
  hasLunchToday: boolean;
  /** El servidor ya registró la salida a almuerzo de hoy. */
  lunchDoneToday: boolean;
}

const NO_LUNCH: TodayLunch = { hasLunchToday: false, lunchDoneToday: false };

/**
 * `next_kind` del servidor no conoce las marcaciones aún en cola. Si hay una en cola más reciente
 * que la última registrada en el servidor, la siguiente se calcula a partir de esa.
 */
export function effectiveNextKind(
  serverNext: AttendanceKind,
  lastServer: Pick<AttendanceRecord, 'captured_at'> | null,
  queued: readonly { kind: AttendanceKind; captured_at: string; status: string }[],
  lunch: TodayLunch = NO_LUNCH,
): AttendanceKind {
  const lastServerTime = lastServer ? new Date(lastServer.captured_at).getTime() : -Infinity;
  const pending = queued
    .filter((q) => q.status === 'queued' && new Date(q.captured_at).getTime() > lastServerTime)
    .sort((a, b) => new Date(b.captured_at).getTime() - new Date(a.captured_at).getTime());
  const newest = pending[0];
  if (!newest) return serverNext;
  const lunchDone = lunch.lunchDoneToday || pending.some((q) => q.kind === 'lunch_out');
  return nextKindAfter(newest.kind, lunch.hasLunchToday && !lunchDone);
}
