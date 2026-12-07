import type { ReactNode } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useCameraPermission } from 'react-native-vision-camera';

import { Button } from '@/shared/ui/components/Button';
import { EmptyState } from '@/shared/ui/components/EmptyState';
import { colors, spacing } from '@/shared/ui/theme';

/** Muestra `children` solo si hay permiso de cámara; si no, pide el permiso. */
export function CameraPermissionGate({
  children,
  onCancel,
  safeArea = false,
}: {
  children: ReactNode;
  onCancel?: () => void;
  /** Aplica los márgenes seguros (cuando la pantalla que lo contiene no lo hace). */
  safeArea?: boolean;
}) {
  const { hasPermission, canRequestPermission, requestPermission } = useCameraPermission();
  if (hasPermission) return <>{children}</>;

  const Container = safeArea ? SafeAreaView : View;
  return (
    <Container style={[styles.box, safeArea && styles.padded]}>
      <View style={styles.body}>
        <EmptyState
          icon="camera-outline"
          title="Necesitamos acceso a la cámara"
          text={
            canRequestPermission
              ? 'La cámara frontal se usa para verificar tu identidad con tu rostro. No se graba video.'
              : 'La cámara frontal se usa para verificar tu identidad con tu rostro. No se graba video. El permiso fue negado: ábrelo en Ajustes → Permisos → Cámara.'
          }
          tone={canRequestPermission ? 'primary' : 'warning'}
        />
      </View>
      <View style={styles.actions}>
        {canRequestPermission ? (
          <Button
            title="Permitir cámara"
            icon="camera-outline"
            size="lg"
            onPress={() => void requestPermission()}
          />
        ) : (
          <Button
            title="Abrir ajustes"
            icon="settings-outline"
            size="lg"
            onPress={() => void Linking.openSettings()}
          />
        )}
        {onCancel ? <Button title="Cancelar" variant="ghost" onPress={onCancel} /> : null}
      </View>
    </Container>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, backgroundColor: colors.background },
  padded: { paddingHorizontal: spacing.lg },
  body: { flex: 1, justifyContent: 'center' },
  actions: { gap: spacing.sm, paddingBottom: spacing.md },
});
