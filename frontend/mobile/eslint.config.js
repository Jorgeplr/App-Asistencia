// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

// Fronteras de la arquitectura por funcionalidad (ver docs/architecture/ADR-001-estructura-monorepo.md):
// - Otra funcionalidad se importa solo por su API pública: '@/features/<f>' (su index.ts).
// - Dentro de una funcionalidad se usan rutas relativas.
// - shared/ es la base: no depende de ninguna funcionalidad.
// - app/ (rutas de expo-router) puede además reexportar pantallas: '@/features/<f>/screens/<Pantalla>'.
const DEEP_FEATURE_IMPORT = {
  group: ['@/features/*/**'],
  message: "Importa otra funcionalidad por su API pública ('@/features/<f>'); dentro de la misma, usa rutas relativas.",
};

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'android/*', 'ios/*', '.expo/*'],
  },
  {
    files: ['src/features/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [DEEP_FEATURE_IMPORT] }],
    },
  },
  {
    files: ['src/app/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [{ message: DEEP_FEATURE_IMPORT.message, regex: '^@/features/[^/]+/(?!screens/[^/]+$)' }],
        },
      ],
    },
  },
  {
    files: ['src/shared/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [{ group: ['@/features', '@/features/**'], message: 'shared/ no puede depender de features/.' }],
        },
      ],
    },
  },
]);
