/** Mínimo exigido por el servidor (`MeController::MIN_PASSWORD_LENGTH`). */
export const MIN_PASSWORD_LENGTH = 8;

export type PasswordRule = 'length' | 'different' | 'matches';

export const PASSWORD_RULE_TEXT: Record<PasswordRule, string> = {
  length: `Al menos ${MIN_PASSWORD_LENGTH} caracteres`,
  different: 'Distinta de la contraseña actual',
  matches: 'Ambas contraseñas coinciden',
};

export interface PasswordForm {
  current: string;
  next: string;
  confirm: string;
}

/** Estado de cada regla. Las que dependen de campos vacíos se consideran no cumplidas. */
export function checkPasswordRules({ current, next, confirm }: PasswordForm): Record<PasswordRule, boolean> {
  return {
    length: next.length >= MIN_PASSWORD_LENGTH,
    different: next.length > 0 && next !== current,
    matches: confirm.length > 0 && next === confirm,
  };
}

export function canSubmitPassword(form: PasswordForm): boolean {
  const rules = checkPasswordRules(form);
  return form.current.length > 0 && rules.length && rules.different && rules.matches;
}

/** Códigos de `details.password` del `422 validation_failed` (contrato §2). */
export const PASSWORD_SERVER_ERROR: Record<string, string> = {
  too_short: `Debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`,
  same_as_current: 'Debe ser distinta de la contraseña actual.',
};
