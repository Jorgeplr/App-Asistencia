import { ApiError, CLIENT_ERROR_STATUS, createApiClient, type FetchLike, type TokenStore } from '../client';
import type { AuthResponse, Employee } from '../types';

const employee = { id: 1, code: 'EMP001' } as unknown as Employee;

function json(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (body === undefined ? '' : JSON.stringify(body)),
  } as unknown as Response;
}

function memoryTokens(access: string | null, refresh: string | null) {
  const state = { access, refresh, cleared: false };
  const store: TokenStore = {
    getAccessToken: () => state.access,
    getRefreshToken: () => state.refresh,
    saveTokens: async (a: AuthResponse) => {
      state.access = a.access_token;
      state.refresh = a.refresh_token;
    },
    clear: async () => {
      state.access = null;
      state.refresh = null;
      state.cleared = true;
    },
  };
  return { state, store };
}

const authBody = (n: number): AuthResponse => ({
  access_token: `access-${n}`,
  refresh_token: `refresh-${n}`,
  expires_in: 900,
  employee,
});

type Call = { url: string; init: RequestInit };

/** fetch falso: `/me` devuelve 401 token_expired si el token no es el renovado. */
function fakeServer(opts: { refreshStatus?: number; refreshDelayMs?: number } = {}) {
  const calls: Call[] = [];
  let refreshCount = 0;
  const fetchFn: FetchLike = async (url, init = {}) => {
    calls.push({ url, init });
    const headers = init.headers as Record<string, string>;
    if (url.endsWith('/api/v1/auth/refresh')) {
      refreshCount += 1;
      if (opts.refreshDelayMs) await new Promise((r) => setTimeout(r, opts.refreshDelayMs));
      if (opts.refreshStatus && opts.refreshStatus !== 200) {
        return json(opts.refreshStatus, { error: 'invalid_refresh_token', message: 'Sesión vencida' });
      }
      return json(200, authBody(refreshCount + 1));
    }
    if (headers.Authorization === `Bearer access-${refreshCount + 1}` && refreshCount > 0) {
      return json(200, { ok: true, url });
    }
    return json(401, { error: 'token_expired', message: 'Token vencido' });
  };
  return { fetchFn, calls, refreshCount: () => refreshCount };
}

function makeClient(fetchFn: FetchLike, tokens: TokenStore, onSessionExpired = jest.fn()) {
  return {
    client: createApiClient({
      baseUrl: 'http://api.test/',
      fetch: fetchFn,
      getDeviceId: async () => 'device-123',
      tokens,
      onSessionExpired,
    }),
    onSessionExpired,
  };
}

describe('api client', () => {
  it('envía Authorization y X-Device-Id, y arma la URL con query', async () => {
    const calls: Call[] = [];
    const fetchFn: FetchLike = async (url, init = {}) => {
      calls.push({ url, init });
      return json(200, { records: [] });
    };
    const { store } = memoryTokens('tok', 'ref');
    const { client } = makeClient(fetchFn, store);
    await client.request('/api/v1/attendance', { query: { from: '2026-12-01', to: '2026-12-31' } });
    expect(calls[0]!.url).toBe('http://api.test/api/v1/attendance?from=2026-12-01&to=2026-12-31');
    const h = calls[0]!.init.headers as Record<string, string>;
    expect(h.Authorization).toBe('Bearer tok');
    expect(h['X-Device-Id']).toBe('device-123');
  });

  it('en 401 token_expired refresca una vez y reintenta', async () => {
    const server = fakeServer();
    const { store, state } = memoryTokens('access-1', 'refresh-1');
    const { client } = makeClient(server.fetchFn, store);

    const res = await client.request<{ ok: boolean }>('/api/v1/me');
    expect(res.ok).toBe(true);
    expect(server.refreshCount()).toBe(1);
    expect(state.access).toBe('access-2');
    expect(state.refresh).toBe('refresh-2');

    const refreshCall = server.calls.find((c) => c.url.endsWith('/auth/refresh'))!;
    expect(JSON.parse(refreshCall.init.body as string)).toEqual({
      refresh_token: 'refresh-1',
      device_uuid: 'device-123',
    });
    // me (401) → refresh → me (200)
    expect(server.calls.map((c) => c.url.replace('http://api.test', ''))).toEqual([
      '/api/v1/me',
      '/api/v1/auth/refresh',
      '/api/v1/me',
    ]);
  });

  it('peticiones concurrentes comparten un solo refresh (single-flight)', async () => {
    const server = fakeServer({ refreshDelayMs: 20 });
    const { store } = memoryTokens('access-1', 'refresh-1');
    const { client } = makeClient(server.fetchFn, store);

    const results = await Promise.all([
      client.request('/api/v1/me'),
      client.request('/api/v1/attendance'),
      client.request('/api/v1/me'),
    ]);
    expect(results).toHaveLength(3);
    expect(server.refreshCount()).toBe(1);
  });

  it('si el refresh es inválido limpia tokens, avisa y lanza el error original', async () => {
    const server = fakeServer({ refreshStatus: 401 });
    const { store, state } = memoryTokens('access-1', 'refresh-1');
    const { client, onSessionExpired } = makeClient(server.fetchFn, store);

    await expect(client.request('/api/v1/me')).rejects.toMatchObject({
      status: 401,
      code: 'token_expired',
    });
    expect(state.cleared).toBe(true);
    expect(onSessionExpired).toHaveBeenCalledTimes(1);
  });

  it('no refresca en otros 401 (p. ej. invalid_credentials) ni en rutas sin auth', async () => {
    const fetchFn = jest.fn<Promise<Response>, Parameters<FetchLike>>(async () =>
      json(401, { error: 'invalid_credentials', message: 'Credenciales inválidas' }),
    );
    const { store } = memoryTokens(null, null);
    const { client } = makeClient(fetchFn, store);
    const err = await client
      .request('/api/v1/auth/login', { method: 'POST', auth: false, json: {} })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).code).toBe('invalid_credentials');
    expect((err as ApiError).message).toBe('Credenciales inválidas');
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('solo reintenta una vez: si tras refrescar vuelve 401, lanza', async () => {
    let refreshed = 0;
    const fetchFn: FetchLike = async (url) => {
      if (url.endsWith('/auth/refresh')) {
        refreshed += 1;
        return json(200, authBody(9));
      }
      return json(401, { error: 'token_expired', message: 'x' });
    };
    const { store } = memoryTokens('a', 'r');
    const { client } = makeClient(fetchFn, store);
    await expect(client.request('/api/v1/me')).rejects.toMatchObject({ code: 'token_expired' });
    expect(refreshed).toBe(1);
  });

  it('errores de red se convierten en ApiError status 0 y no cierran sesión', async () => {
    const fetchFn: FetchLike = async () => {
      throw new TypeError('Network request failed');
    };
    const { store, state } = memoryTokens('a', 'r');
    const { client } = makeClient(fetchFn, store);
    const err = (await client.request('/api/v1/me').catch((e: unknown) => e)) as ApiError;
    expect(err.status).toBe(0);
    expect(err.code).toBe('network_error');
    expect(err.isNetwork).toBe(true);
    expect(state.cleared).toBe(false);
  });

  it('el FetchError de expo/fetch ("fetch failed: …") también es error de red', async () => {
    const fetchFn: FetchLike = async () => {
      throw new Error('fetch failed: java.net.ConnectException: Failed to connect');
    };
    const { store } = memoryTokens('a', 'r');
    const { client } = makeClient(fetchFn, store);
    const err = (await client.request('/api/v1/me').catch((e: unknown) => e)) as ApiError;
    expect(err.code).toBe('network_error');
    expect(err.isNetwork).toBe(true);
  });

  it('un fallo al armar la petición NO se disfraza de error de red', async () => {
    // Así falla expo/fetch con un FormData que no sabe serializar: antes de tocar la red.
    const fetchFn: FetchLike = async () => {
      throw new Error('Unsupported FormDataPart implementation');
    };
    const { store, state } = memoryTokens('a', 'r');
    const { client } = makeClient(fetchFn, store);
    const err = (await client.request('/api/v1/attendance', { method: 'POST' }).catch((e: unknown) => e)) as ApiError;
    expect(err.status).toBe(CLIENT_ERROR_STATUS);
    expect(err.code).toBe('request_build_failed');
    expect(err.isNetwork).toBe(false);
    expect(err.details).toMatchObject({ cause: 'Unsupported FormDataPart implementation' });
    expect(state.cleared).toBe(false);
  });

  it('propaga details en 422 y devuelve undefined en 204', async () => {
    const fetchFn: FetchLike = async (url) =>
      url.includes('logout')
        ? json(204, undefined)
        : json(422, {
            error: 'enrollment_failed',
            message: 'Falló',
            details: { left: 'no_face' },
          });
    const { store } = memoryTokens('a', 'r');
    const { client } = makeClient(fetchFn, store);
    await expect(client.request('/api/v1/auth/logout', { method: 'DELETE' })).resolves.toBeUndefined();
    await expect(client.request('/api/v1/face/enrollment', { method: 'POST' })).rejects.toMatchObject({
      status: 422,
      code: 'enrollment_failed',
      details: { left: 'no_face' },
    });
  });

  it('reconstruye el FormData al reintentar tras refrescar', async () => {
    const server = fakeServer();
    const { store } = memoryTokens('access-1', 'refresh-1');
    const { client } = makeClient(server.fetchFn, store);
    const form = jest.fn(() => new FormData());
    await client.request('/api/v1/attendance', { method: 'POST', form });
    expect(form).toHaveBeenCalledTimes(2);
  });
});
