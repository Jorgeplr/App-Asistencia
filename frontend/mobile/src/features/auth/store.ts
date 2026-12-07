import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';

import * as endpoints from '@/shared/api/endpoints';
import { setSessionExpiredHandler } from '@/shared/api/http';
import type { Employee } from '@/shared/api/types';
import { getDeviceId } from '@/shared/device/deviceId';

import { loadTokens, onTokensSaved, tokenStore } from '../../shared/api/tokens';

const EMPLOYEE_KEY = 'employee_cache';

export type AuthStatus = 'loading' | 'signedOut' | 'signedIn';

interface AuthState {
  status: AuthStatus;
  employee: Employee | null;
  /** Carga tokens y el empleado cacheado al arrancar. */
  hydrate: () => Promise<void>;
  login: (identifier: string, password: string) => Promise<Employee>;
  setEmployee: (employee: Employee) => void;
  logout: () => Promise<void>;
  /** Limpia la sesión local sin llamar al servidor (refresh inválido). */
  clearLocal: () => Promise<void>;
}

async function persistEmployee(employee: Employee | null): Promise<void> {
  try {
    if (employee) await Storage.setItemAsync(EMPLOYEE_KEY, JSON.stringify(employee));
    else await Storage.removeItemAsync(EMPLOYEE_KEY);
  } catch {
    // La caché es solo para arrancar sin red; no es crítica.
  }
}

async function readCachedEmployee(): Promise<Employee | null> {
  try {
    const raw = await Storage.getItemAsync(EMPLOYEE_KEY);
    return raw ? (JSON.parse(raw) as Employee) : null;
  } catch {
    return null;
  }
}

export const useAuthStore = create<AuthState>()((set, get) => ({
  status: 'loading',
  employee: null,

  hydrate: async () => {
    try {
      await getDeviceId();
      const { refresh } = await loadTokens();
      if (!refresh) {
        set({ status: 'signedOut', employee: null });
        return;
      }
      const employee = await readCachedEmployee();
      set({ status: 'signedIn', employee });
    } catch {
      // Si el almacenamiento seguro falla, se pide iniciar sesión de nuevo.
      set({ status: 'signedOut', employee: null });
    }
  },

  login: async (identifier, password) => {
    const auth = await endpoints.login(identifier, password);
    await tokenStore.saveTokens(auth);
    return auth.employee;
  },

  setEmployee: (employee) => {
    // Evita que una respuesta tardía de /me "reviva" la sesión tras cerrar sesión.
    if (!tokenStore.getRefreshToken()) return;
    set({ employee, status: 'signedIn' });
    void persistEmployee(employee);
  },

  logout: async () => {
    const refresh = tokenStore.getRefreshToken();
    if (refresh) {
      try {
        await endpoints.logout(refresh);
      } catch {
        // Si no hay red igual cerramos la sesión local.
      }
    }
    await get().clearLocal();
  },

  clearLocal: async () => {
    await tokenStore.clear();
    await persistEmployee(null);
    set({ status: 'signedOut', employee: null });
  },
}));

// Cada vez que se guardan tokens (login o refresh rotativo) llega el empleado actualizado.
onTokensSaved((auth) => useAuthStore.getState().setEmployee(auth.employee));

setSessionExpiredHandler(() => {
  void useAuthStore.getState().clearLocal();
});
