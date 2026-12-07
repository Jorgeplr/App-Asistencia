import { Lexend_500Medium, Lexend_600SemiBold, Lexend_700Bold } from '@expo-google-fonts/lexend';
import {
  SourceSans3_400Regular,
  SourceSans3_600SemiBold,
} from '@expo-google-fonts/source-sans-3';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { SplashScreen, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { isApiError } from '@/shared/api/client';
import { useAuthStore } from '@/features/auth/store';
import { useMe } from '@/features/auth/useMe';
import { Button } from '@/shared/ui/components/Button';
import { EmptyState } from '@/shared/ui/components/EmptyState';
import { errorMessage } from '@/shared/texts';
import { colors, spacing } from '@/shared/ui/theme';

void SplashScreen.preventAutoHideAsync();

function makeQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: (count, error) => {
          // No reintentar errores 4xx (sesión, validación…); sí red/5xx un par de veces.
          if (isApiError(error) && error.status >= 400 && error.status < 500) return false;
          return count < 2;
        },
      },
    },
  });
}

export default function RootLayout() {
  const [queryClient] = useState(makeQueryClient);
  // Si la carga de fuentes falla, seguimos con la fuente del sistema.
  const [fontsLoaded, fontError] = useFonts({
    Lexend_500Medium,
    Lexend_600SemiBold,
    Lexend_700Bold,
    SourceSans3_400Regular,
    SourceSans3_600SemiBold,
  });
  if (!fontsLoaded && !fontError) return null;
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <StatusBar style="dark" />
        <AppNavigator />
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

function AppNavigator() {
  const status = useAuthStore((s) => s.status);
  const employee = useAuthStore((s) => s.employee);
  const hydrate = useAuthStore((s) => s.hydrate);
  const meQuery = useMe();

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  const booting = status === 'loading';
  useEffect(() => {
    if (!booting) void SplashScreen.hideAsync();
  }, [booting]);

  if (booting) return null;

  // Sesión válida pero sin datos del empleado (primer arranque sin red / error de /me).
  if (status === 'signedIn' && !employee) {
    return <BootFallback loading={meQuery.isFetching} error={meQuery.error} onRetry={() => void meQuery.refetch()} />;
  }

  const signedIn = status === 'signedIn' && employee !== null;
  // Con huella no hay consentimiento facial ni enrolamiento: se entra directo a la app.
  const fingerprint = signedIn && employee.attendance_method === 'fingerprint';
  const consented = signedIn && !fingerprint && Boolean(employee.consent_at);
  const face = fingerprint ? undefined : employee?.face_status;

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={fingerprint || (consented && face === 'approved')}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      <Stack.Protected guard={consented && (face === 'pending' || face === 'rejected')}>
        <Stack.Screen name="enroll-pending" />
      </Stack.Protected>
      <Stack.Protected guard={consented && (face === 'none' || face === 'rejected')}>
        <Stack.Screen name="enroll" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && !fingerprint && !consented}>
        <Stack.Screen name="consent" />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
    </Stack>
  );
}

function BootFallback({
  loading,
  error,
  onRetry,
}: {
  loading: boolean;
  error: unknown;
  onRetry: () => void;
}) {
  const clearLocal = useAuthStore((s) => s.clearLocal);
  return (
    <View style={styles.boot}>
      {loading || !error ? (
        <ActivityIndicator size="large" color={colors.primary} />
      ) : (
        <>
          <EmptyState
            icon="cloud-offline-outline"
            tone="warning"
            title="No pudimos cargar tus datos"
            text={errorMessage(error)}
          />
          <Button title="Reintentar" icon="refresh-outline" onPress={onRetry} />
          <Button title="Cerrar sesión" variant="ghost" onPress={() => void clearLocal()} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  boot: {
    flex: 1,
    alignItems: 'stretch',
    justifyContent: 'center',
    padding: spacing.lg,
    gap: spacing.md,
    backgroundColor: colors.background,
  },
});
