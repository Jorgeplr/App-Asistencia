import type { AttendanceKind } from '@/shared/api/types';
import type { IconName } from '@/shared/ui/components/Icon';

/** Orden del día, para el menú "Otra marcación". */
export const KINDS: readonly AttendanceKind[] = ['check_in', 'lunch_out', 'lunch_in', 'check_out'];

export const KIND_ICON: Record<AttendanceKind, IconName> = {
  check_in: 'log-in-outline',
  lunch_out: 'restaurant-outline',
  lunch_in: 'return-down-back-outline',
  check_out: 'log-out-outline',
};

export function isAttendanceKind(value: unknown): value is AttendanceKind {
  return typeof value === 'string' && (KINDS as readonly string[]).includes(value);
}
