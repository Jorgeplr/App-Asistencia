import { effectiveNextKind, nextKindAfter } from '../nextKind';

describe('nextKindAfter', () => {
  it('sigue entrada → almuerzo → regreso → salida', () => {
    expect(nextKindAfter(null, true)).toBe('check_in');
    expect(nextKindAfter('check_in', true)).toBe('lunch_out');
    expect(nextKindAfter('lunch_out', true)).toBe('lunch_in');
    expect(nextKindAfter('lunch_in', true)).toBe('check_out');
    expect(nextKindAfter('check_out', true)).toBe('check_in');
  });

  it('sin almuerzo pendiente va directo a la salida', () => {
    expect(nextKindAfter('check_in', false)).toBe('check_out');
  });
});

describe('effectiveNextKind con horario', () => {
  const last = { captured_at: '2026-12-07T07:00:00-05:00' };
  const lunch = { hasLunchToday: true, lunchDoneToday: false };

  it('tras una entrada en cola propone salir a almorzar', () => {
    const queued = [{ kind: 'check_in' as const, captured_at: '2026-12-07T08:00:00-05:00', status: 'queued' }];
    expect(effectiveNextKind('check_in', last, queued, lunch)).toBe('lunch_out');
  });

  it('si el almuerzo ya está en cola o en el servidor, propone la salida', () => {
    const queued = [
      { kind: 'lunch_out' as const, captured_at: '2026-12-07T13:00:00-05:00', status: 'queued' },
      { kind: 'lunch_in' as const, captured_at: '2026-12-07T14:00:00-05:00', status: 'queued' },
    ];
    expect(effectiveNextKind('check_in', last, queued, lunch)).toBe('check_out');
    const reentry = [{ kind: 'check_in' as const, captured_at: '2026-12-07T15:00:00-05:00', status: 'queued' }];
    expect(effectiveNextKind('check_in', last, reentry, { hasLunchToday: true, lunchDoneToday: true })).toBe('check_out');
  });

  it('sin cola usa la sugerencia del servidor', () => {
    expect(effectiveNextKind('lunch_in', last, [], lunch)).toBe('lunch_in');
  });
});
