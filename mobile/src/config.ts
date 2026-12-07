/** URL base de la API Rails. Se inyecta en build vía `EXPO_PUBLIC_API_URL` (ver `.env.example`). */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'http://192.168.1.50:3000').replace(
  /\/+$/,
  '',
);

/** Versión del texto de consentimiento biométrico (contrato §2 `/consent`). */
export const CONSENT_VERSION = '2026-12';

