import NetInfo from '@react-native-community/netinfo';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';

import { sendAttendance } from '@/shared/api/endpoints';
import { api } from '@/shared/api/http';
import type { AttendancePayload } from '@/shared/api/types';

import { createPhotoStorage, createSqliteRepo } from './adapters';
import { createOfflineQueue, type PendingMarkRow, type SyncSummary } from './queue';

export const offlineQueue = createOfflineQueue({
  repo: createSqliteRepo(),
  photos: createPhotoStorage(),
  send: (payload) => sendAttendance(api, payload, true),
});

interface QueueState {
  items: PendingMarkRow[];
  queued: number;
  failed: number;
  syncing: boolean;
  lastSummary: SyncSummary | null;
  refresh: () => Promise<void>;
  enqueue: (payload: AttendancePayload) => Promise<void>;
  discard: (clientUuid: string) => Promise<void>;
  sync: (force?: boolean) => Promise<SyncSummary | null>;
}

export const useQueueStore = create<QueueState>()((set, get) => ({
  items: [],
  queued: 0,
  failed: 0,
  syncing: false,
  lastSummary: null,

  refresh: async () => {
    const items = await offlineQueue.list();
    set({
      items,
      queued: items.filter((i) => i.status === 'queued').length,
      failed: items.filter((i) => i.status === 'failed').length,
    });
  },

  enqueue: async (payload) => {
    await offlineQueue.enqueue(payload);
    await get().refresh();
  },

  discard: async (clientUuid) => {
    await offlineQueue.discard(clientUuid);
    await get().refresh();
  },

  sync: async (force = false) => {
    set({ syncing: true });
    try {
      const summary = await offlineQueue.sync({ force });
      set({ lastSummary: summary });
      return summary;
    } catch {
      return null;
    } finally {
      set({ syncing: false });
      await get().refresh();
    }
  },
}));

/**
 * Sincroniza automáticamente al montar, al recuperar conexión y al volver la app a primer plano.
 * Montar solo cuando hay sesión iniciada.
 */
export function useOfflineAutoSync(): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    let wasConnected: boolean | null = null;

    const run = async (): Promise<void> => {
      const summary = await useQueueStore.getState().sync();
      if (summary && summary.sent.length > 0) {
        await queryClient.invalidateQueries({ queryKey: ['me'] });
        await queryClient.invalidateQueries({ queryKey: ['attendance'] });
      }
    };

    void offlineQueue
      .init()
      .then(() => useQueueStore.getState().refresh())
      .then(run)
      .catch(() => undefined);

    const unsubscribeNet = NetInfo.addEventListener((state) => {
      const connected = state.isConnected === true && state.isInternetReachable !== false;
      if (connected && wasConnected === false) void run();
      wasConnected = connected;
    });

    const appStateSub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void run();
    });

    return () => {
      unsubscribeNet();
      appStateSub.remove();
    };
  }, [queryClient]);
}
