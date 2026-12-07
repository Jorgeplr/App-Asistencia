import { identifierProblem, normalizeIdentifier, suggestEmailFix } from '../identifier';

describe('normalizeIdentifier', () => {
  it('quita espacios y pone el correo en minúsculas', () => {
    expect(normalizeIdentifier('  Ana@Empresa.COM ')).toBe('ana@empresa.com');
  });
  it('pone el código de empleado en mayúsculas', () => {
    expect(normalizeIdentifier(' emp001 ')).toBe('EMP001');
  });
});

describe('suggestEmailFix', () => {
  it.each([
    ['ana@empresa.con', 'ana@empresa.com'],
    ['ana@empresa.cmo', 'ana@empresa.com'],
    ['ana@empresa.comm', 'ana@empresa.com'],
    ['ana@gmial.com', 'ana@gmail.com'],
    ['ana@hotmial.com', 'ana@hotmail.com'],
    ['ana@empresa,com', 'ana@empresa.com'],
    ['ana@@empresa.com', 'ana@empresa.com'],
  ])('%s → %s', (input, expected) => {
    expect(suggestEmailFix(input)).toBe(expected);
  });

  it.each(['ana@empresa.com', 'EMP001', 'luis@empresa.com.ec', 'ana@empresa.co', ''])('sin sugerencia para %p', (input) => {
    expect(suggestEmailFix(input)).toBeNull();
  });
});

describe('identifierProblem', () => {
  it('acepta códigos y correos válidos', () => {
    expect(identifierProblem('EMP001')).toBeNull();
    expect(identifierProblem('ana@empresa.com')).toBeNull();
  });
  it('detecta correo incompleto', () => {
    expect(identifierProblem('ana@empresa')).toBe('invalid_email');
    expect(identifierProblem('ana@')).toBe('invalid_email');
  });
  it('detecta espacios internos', () => {
    expect(identifierProblem('ana @empresa.com')).toBe('has_spaces');
  });
});
