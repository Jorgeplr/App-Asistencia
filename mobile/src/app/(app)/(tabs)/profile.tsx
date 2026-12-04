import { useQueryClient } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { useAuthStore } from '@/auth/store';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { API_URL } from '@/config';
import { getDeviceId } from '@/device/deviceId';
import { useQueueStore } from '@/offline/store';
import { formatDateTime } from '@/texts';
import { colors, font, spacing } from '@/theme';

function Field({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value} selectable>
        {value}
      </Text>
    </View>
  );
}

export default function ProfileScreen() {
  const employee = useAuthStore((s) => s.employee);
  const logout = useAuthStore((s) => s.logout);
  const queued = useQueueStore((s) => s.queued);
  const queryClient = useQueryClient();
  const [deviceId, setDeviceId] = useState('');
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    void getDeviceId().then(setDeviceId);
  }, []);

  if (!employee) return null;

  async function doLogout() {
    setLoggingOut(true);
    try {
      await logout();
      queryClient.clear();
    } finally {
      setLoggingOut(false);
    }
  }

  function confirmLogout() {
    const extra =
      queued > 0
        ? `\n\nTienes ${queued} ${queued === 1 ? 'marcación' : 'marcaciones'} sin enviar. Se enviarán cuando vuelvas a iniciar sesión en este celular.`
        : '';
    Alert.alert('Cerrar sesión', `¿Seguro que quieres cerrar sesión?${extra}`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Cerrar sesión', style: 'destructive', onPress: () => void doLogout() },
    ]);
  }

  return (
    <Screen title="Perfil" edges={['top']}>
      <Card>
        <Field label="Nombre" value={`${employee.first_name} ${employee.last_name}`} />
        <Field label="Código" value={employee.code} />
        {employee.email ? <Field label="Correo" value={employee.email} /> : null}
        <Field label="Sede" value={employee.site?.name ?? 'Sin sede asignada'} />
        {employee.site ? (
          <Field label="Radio permitido" value={`${employee.site.radius_m} m`} />
        ) : null}
        {employee.consent_at ? (
          <Field label="Consentimiento biométrico" value={formatDateTime(employee.consent_at)} />
        ) : null}
      </Card>

      <Card>
        <Field label="ID de este dispositivo" value={deviceId || '…'} />
        <Text style={styles.help}>
          Tu usuario está vinculado a este celular. Si cambias de teléfono o reinstalas la app, pide a
          RRHH que restablezca el dispositivo.
        </Text>
        <Field label="Servidor" value={API_URL} />
        <Field label="Versión de la app" value={Constants.expoConfig?.version ?? '—'} />
      </Card>

      <Button title="Cerrar sesión" variant="danger" onPress={confirmLogout} loading={loggingOut} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  field: { gap: 2, paddingVertical: spacing.xs },
  label: { fontSize: font.small, color: colors.textMuted, fontWeight: '600' },
  value: { fontSize: font.body, color: colors.text },
  help: { fontSize: font.small, color: colors.textMuted, lineHeight: 18 },
});
