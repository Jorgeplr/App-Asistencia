import type { ApiErrorBody, AuthResponse } from './types';

/** Error tipado de la API. `status === 0` indica fallo de red/timeout (reintentable). */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: Record<string, unknown> | undefined;

  constructor(status: number, code: string, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }

  get isNetwork(): boolean {
    return this.status === 0;
  }
}

export function isApiError(e: unknown): e is ApiError {
  return e instanceof ApiError;
}

export interface TokenStore {
  getAccessToken(): string | null;
  getRefreshToken(): string | null;
  saveTokens(auth: AuthResponse): Promise<void>;
  clear(): Promise<void>;
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface ApiClientDeps {
  baseUrl: string;
  fetch: FetchLike;
  getDeviceId: () => Promise<string>;
  tokens: TokenStore;
  /** Se llama cuando el refresh token ya no sirve y la sesión se cerró localmente. */
  onSessionExpired?: () => void;
  timeoutMs?: number;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** Cuerpo JSON. */
  json?: unknown;
  /** Fábrica de FormData (se reconstruye si hay que reintentar tras refrescar). */
  form?: () => FormData;
  /** `false` para rutas públicas (login/refresh). Por defecto `true`. */
  auth?: boolean;
  query?: Record<string, string | number | undefined>;
  timeoutMs?: number;
}

export interface ApiClient {
  request<T>(path: string, options?: RequestOptions): Promise<T>;
  /** Fuerza un refresh (single-flight). Devuelve `true` si se obtuvo un token nuevo. */
  refresh(): Promise<boolean>;
}

/** Archivo para multipart al estilo React Native. */
export interface MultipartFile {
  uri: string;
  name: string;
  type: string;
}

export function jpegPart(uri: string, name: string): MultipartFile {
  return { uri, name, type: 'image/jpeg' };
}

/** Añade un archivo a un FormData de React Native (`{ uri, name, type }`). */
export function appendFile(form: FormData, field: string, file: MultipartFile): void {
  // RN acepta este objeto en FormData; el tipo DOM no lo modela.
  form.append(field, file as unknown as Blob);
}

const DEFAULT_TIMEOUT_MS = 20_000;

const NETWORK_MESSAGE = 'No se pudo conectar con el servidor. Revisa tu conexión.';
const TIMEOUT_MESSAGE = 'El servidor tardó demasiado en responder.';

function buildUrl(base: string, path: string, query?: RequestOptions['query']): string {
  const url = `${base.replace(/\/+$/, '')}${path.startsWith('/') ? path : `/${path}`}`;
  if (!query) return url;
  const qs = Object.entries(query)
    .filter((entry): entry is [string, string | number] => entry[1] !== undefined)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  return qs ? `${url}?${qs}` : url;
}

async function parseBody(res: Response): Promise<unknown> {
  if (res.status === 204) return undefined;
  const text = await res.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

function toApiError(status: number, body: unknown): ApiError {
  const b = (typeof body === 'object' && body !== null ? body : {}) as ApiErrorBody;
  const code = typeof b.error === 'string' ? b.error : `http_${status}`;
  const message =
    typeof b.message === 'string' && b.message.length > 0
      ? b.message
      : status >= 500
        ? 'Error del servidor. Intenta de nuevo en unos minutos.'
        : 'No se pudo completar la solicitud.';
  return new ApiError(status, code, message, b.details);
}

export function createApiClient(deps: ApiClientDeps): ApiClient {
  let refreshInFlight: Promise<boolean> | null = null;

  async function rawFetch(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await deps.fetch(url, { ...init, signal: controller.signal });
    } catch (e) {
      if (controller.signal.aborted) throw new ApiError(0, 'timeout', TIMEOUT_MESSAGE);
      throw new ApiError(0, 'network_error', NETWORK_MESSAGE, {
        cause: e instanceof Error ? e.message : String(e),
      });
    } finally {
      clearTimeout(timer);
    }
  }

  async function send<T>(path: string, options: RequestOptions): Promise<T> {
    const { method = 'GET', json, form, auth = true, query } = options;
    const headers: Record<string, string> = { Accept: 'application/json' };
    headers['X-Device-Id'] = await deps.getDeviceId();
    if (auth) {
      const token = deps.tokens.getAccessToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    }
    let body: BodyInit | undefined;
    if (form) {
      body = form();
      // No fijar Content-Type: fetch añade el boundary.
    } else if (json !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(json);
    }
    const res = await rawFetch(
      buildUrl(deps.baseUrl, path, query),
      { method, headers, body },
      options.timeoutMs ?? deps.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    );
    const parsed = await parseBody(res);
    if (!res.ok) throw toApiError(res.status, parsed);
    return parsed as T;
  }

  async function doRefresh(): Promise<boolean> {
    const refreshToken = deps.tokens.getRefreshToken();
    if (!refreshToken) return false;
    try {
      const auth = await send<AuthResponse>('/api/v1/auth/refresh', {
        method: 'POST',
        auth: false,
        json: { refresh_token: refreshToken, device_uuid: await deps.getDeviceId() },
      });
      await deps.tokens.saveTokens(auth);
      return true;
    } catch (e) {
      // Falla de red/5xx/429: no cerramos sesión (puede estar offline). 401/403: sesión inválida
      // (invalid_refresh_token, device_mismatch, employee_inactive).
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) {
        await deps.tokens.clear();
        deps.onSessionExpired?.();
        return false;
      }
      throw e;
    }
  }

  function refresh(): Promise<boolean> {
    if (!refreshInFlight) {
      refreshInFlight = doRefresh().finally(() => {
        refreshInFlight = null;
      });
    }
    return refreshInFlight;
  }

  async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const tokenUsed = deps.tokens.getAccessToken();
    try {
      return await send<T>(path, options);
    } catch (e) {
      const auth = options.auth ?? true;
      if (!(auth && e instanceof ApiError && e.status === 401 && e.code === 'token_expired')) {
        throw e;
      }
      // Si otra petición ya rotó el token mientras esta volaba, basta con reintentar.
      const current = deps.tokens.getAccessToken();
      const refreshed = current && current !== tokenUsed ? true : await refresh();
      if (!refreshed) throw e;
      return send<T>(path, options);
    }
  }

  return { request, refresh };
}
