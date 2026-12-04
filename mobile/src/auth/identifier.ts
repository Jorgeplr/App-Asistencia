/**
 * Ayudas para el campo "código de empleado o correo" del login.
 * El servidor ya normaliza (strip + downcase/upcase); aquí solo damos feedback temprano.
 */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Mismo criterio que Employee.find_by_identifier en Rails. */
export function normalizeIdentifier(value: string): string {
  const v = value.trim();
  return v.includes('@') ? v.toLowerCase() : v.toUpperCase();
}

export type IdentifierProblem = 'invalid_email' | 'has_spaces';

/** Problema evidente de formato, o null si se ve bien (un código siempre pasa). */
export function identifierProblem(value: string): IdentifierProblem | null {
  const v = value.trim();
  if (!v) return null;
  if (/\s/.test(v)) return 'has_spaces';
  if (v.includes('@') && !EMAIL_RE.test(v)) return 'invalid_email';
  return null;
}

/** Errores de tipeo frecuentes en el TLD (".con" → ".com"). */
const TLD_FIXES: Record<string, string> = {
  con: 'com',
  cmo: 'com',
  comm: 'com',
  vom: 'com',
  xom: 'com',
  ocm: 'com',
};

/** Dominios públicos mal escritos. */
const DOMAIN_FIXES: Record<string, string> = {
  'gmial.com': 'gmail.com',
  'gmal.com': 'gmail.com',
  'gmai.com': 'gmail.com',
  'hotmial.com': 'hotmail.com',
  'hotmal.com': 'hotmail.com',
  'outlok.com': 'outlook.com',
  'yahooo.com': 'yahoo.com',
};

/**
 * Sugiere una corrección si el correo tiene un error de tipeo típico.
 * Devuelve null si no hay sugerencia o si no parece un correo.
 */
export function suggestEmailFix(value: string): string | null {
  let v = value.trim().toLowerCase();
  if (!v.includes('@')) return null;

  v = v.replace(/@{2,}/g, '@').replace(/,/g, '.');
  const at = v.lastIndexOf('@');
  const local = v.slice(0, at);
  let domain = v.slice(at + 1);
  if (!local || !domain.includes('.')) return null;

  const parts = domain.split('.');
  const tld = parts[parts.length - 1] ?? '';
  const fixedTld = TLD_FIXES[tld];
  if (fixedTld) {
    parts[parts.length - 1] = fixedTld;
    domain = parts.join('.');
  }
  domain = DOMAIN_FIXES[domain] ?? domain;

  const suggestion = `${local}@${domain}`;
  return suggestion !== value.trim().toLowerCase() ? suggestion : null;
}
