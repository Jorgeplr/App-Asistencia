/** URL base de la API Rails. Se inyecta en build vía `EXPO_PUBLIC_API_URL` (ver `.env.example`). */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'http://192.168.1.50:3000').replace(
  /\/+$/,
  '',
);

/** Versión del texto de consentimiento biométrico (contrato §2 `/consent`). */
export const CONSENT_VERSION = '2026-12';

/**
 * Estilo de mapa (MapLibre). Por defecto OpenFreeMap: gratis, sin API key ni registro.
 * Para cambiar de proveedor (MapTiler, Stadia, servidor propio) basta con esta URL:
 * `EXPO_PUBLIC_MAP_STYLE_URL` (ver `.env.example`).
 */
export const MAP_STYLE_URL =
  process.env.EXPO_PUBLIC_MAP_STYLE_URL ?? 'https://tiles.openfreemap.org/styles/liberty';
