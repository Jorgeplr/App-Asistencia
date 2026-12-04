import type { ReactNode } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { useCameraPermission } from 'react-native-vision-camera';

import { Button } from '@/components/Button';
import { colors, font, spacing } from '@/theme';

/** Muestra `children` solo si hay permiso de cámara; si no, pide el permiso. */
export function CameraPermissionGate({
  children,
  onCancel,
}: {
  children: ReactNode;
  onCancel?: () => void;
}) {
  const { hasPermission, canRequestPermission, requestPermission } = useCameraPermission();
  if (hasPermission) return <>{children}</>;
  return (
    <View style={styles.box}>
      <Text style={styles.title}>Necesitamos acceso a la cámara</Text>
      <Text style={styles.text}>
        La cámara frontal se usa para verificar tu identidad con tu rostro. No se graba video.
      </Text>
      {canRequestPermission ? (
        <Button title="Permitir cámara" onPress={() => void requestPermission()} />
      ) : (
        <>
          <Text style={styles.text}>
            El permiso fue negado. Ábrelo en Ajustes → Permisos → Cámara.
          </Text>
          <Button title="Abrir ajustes" onPress={() => void Linking.openSettings()} />
        </>
      )}
      {onCancel ? <Button title="Cancelar" variant="ghost" onPress={onCancel} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, justifyContent: 'center', padding: spacing.lg, gap: spacing.md },
  title: { fontSize: font.title, fontWeight: '700', color: colors.text },
  text: { fontSize: font.body, color: colors.text, lineHeight: 22 },
});
