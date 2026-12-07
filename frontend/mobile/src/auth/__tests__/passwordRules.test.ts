import { canSubmitPassword, checkPasswordRules } from '../passwordRules';

describe('reglas de contraseña', () => {
  it('con todo vacío no cumple ninguna regla', () => {
    expect(checkPasswordRules({ current: '', next: '', confirm: '' })).toEqual({
      length: false,
      different: false,
      matches: false,
    });
  });

  it('exige mínimo 8 caracteres', () => {
    expect(checkPasswordRules({ current: 'a', next: 'Corta1!', confirm: '' }).length).toBe(false);
    expect(checkPasswordRules({ current: 'a', next: 'Larga123', confirm: '' }).length).toBe(true);
  });

  it('la nueva debe ser distinta de la actual', () => {
    expect(checkPasswordRules({ current: 'Igual1234', next: 'Igual1234', confirm: '' }).different).toBe(false);
    expect(checkPasswordRules({ current: 'Vieja1234', next: 'Nueva1234', confirm: '' }).different).toBe(true);
  });

  it('la confirmación debe coincidir', () => {
    expect(checkPasswordRules({ current: 'x', next: 'Nueva1234', confirm: 'Nueva123' }).matches).toBe(false);
    expect(checkPasswordRules({ current: 'x', next: 'Nueva1234', confirm: 'Nueva1234' }).matches).toBe(true);
  });

  it('solo permite enviar si hay actual y se cumplen todas las reglas', () => {
    const ok = { current: 'Vieja1234', next: 'Nueva1234', confirm: 'Nueva1234' };
    expect(canSubmitPassword(ok)).toBe(true);
    expect(canSubmitPassword({ ...ok, current: '' })).toBe(false);
    expect(canSubmitPassword({ ...ok, confirm: 'otra' })).toBe(false);
    expect(canSubmitPassword({ ...ok, next: 'Vieja1234', confirm: 'Vieja1234' })).toBe(false);
  });
});
