import { router } from 'expo-router';
import { StyleSheet, Text } from 'react-native';

import { useAuthStore } from '@/auth/store';
import { useMe } from '@/auth/useMe';
import { Button } from '@/components/Button';
import { Card, Notice } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { errorMessage } from '@/texts';
import { colors, font } from '@/theme';

export default function EnrollPendingScreen() {
  const employee = useAuthStore((s) => s.employee);
  const logout = useAuthStore((s) => s.logout);
  const meQuery = useMe();
  const rejected = employee?.face_status === 'rejected';

  return (
    <Screen
      title={rejected ? 'Registro facial rechazado' : 'Registro en revisión'}
      refreshing={meQuery.isRefetching}
      onRefresh={() => void meQuery.refetch()}
      footer={
        <>
          {rejected ? (
            <Button title="Registrar mi rostro de nuevo" onPress={() => router.push('/enroll')} />
          ) : (
            <Button
              title="Consultar estado"
              variant="secondary"
              onPress={() => void meQuery.refetch()}
              loading={meQuery.isFetching}
            />
          )}
          <Button title="Cerrar sesión" variant="ghost" onPress={() => void logout()} />
        </>
      }
    >
      {rejected ? (
        <Card>
          <Text style={styles.p}>
            RRHH revisó tus fotos y no las aprobó. Suele deberse a poca luz, fotos borrosas, accesorios
            que cubren el rostro (lentes oscuros, gorra, mascarilla) o a que la persona no coincide.
          </Text>
          <Text style={styles.p}>Vuelve a tomar las 3 fotos siguiendo las indicaciones.</Text>
        </Card>
      ) : (
        <Card>
          <Text style={styles.p}>
            Hola {employee?.first_name ?? ''}, recibimos tus fotos. RRHH debe aprobarlas antes de que
            puedas marcar asistencia.
          </Text>
          <Text style={styles.muted}>Desliza hacia abajo para actualizar el estado.</Text>
        </Card>
      )}
      {meQuery.error ? <Notice tone="danger" text={errorMessage(meQuery.error)} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  p: { fontSize: font.body, color: colors.text, lineHeight: 22 },
  muted: { fontSize: font.small, color: colors.textMuted },
});
