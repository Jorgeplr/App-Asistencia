import { BIOMETRIC_FAILURE_TEXT, BiometricError, failureFromCode } from '../errors';

describe('errores de biometría', () => {
  it.each([
    ['user_cancel', 'cancelled'],
    ['system_cancel', 'cancelled'],
    ['app_cancel', 'cancelled'],
    ['user_fallback', 'cancelled'],
    ['authentication_failed', 'mismatch'],
    ['lockout', 'lockout'],
    ['not_enrolled', 'not_enrolled'],
    ['passcode_not_set', 'not_enrolled'],
    ['not_available', 'unavailable'],
    ['timeout', 'unknown'],
    [undefined, 'unknown'],
  ])('%s → %s', (code, failure) => {
    expect(failureFromCode(code)).toBe(failure);
  });

  it('cada fallo tiene título y texto en español', () => {
    Object.values(BIOMETRIC_FAILURE_TEXT).forEach(({ title, text }) => {
      expect(title.length).toBeGreaterThan(0);
      expect(text.length).toBeGreaterThan(0);
    });
  });

  it('BiometricError conserva el fallo y el código original', () => {
    const e = new BiometricError('lockout', 'lockout');
    expect(e.failure).toBe('lockout');
    expect(e.code).toBe('lockout');
    expect(e.message).toBe(BIOMETRIC_FAILURE_TEXT.lockout.text);
  });
});
