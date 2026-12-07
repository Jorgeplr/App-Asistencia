import { Stack } from 'expo-router';

import { useOfflineAutoSync } from '@/features/attendance/offline/store';

export default function AppLayout() {
  // Sincroniza la cola offline al montar, al reconectar y al volver a primer plano.
  useOfflineAutoSync();
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="password" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="biometrics" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="help" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen
        name="mark"
        options={{ presentation: 'fullScreenModal', gestureEnabled: false, animation: 'slide_from_bottom' }}
      />
    </Stack>
  );
}
