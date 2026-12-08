import { useQueryClient } from '@tanstack/react-query';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Linking, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { useAuthStore } from '@/features/auth';
import { openBiometricSettings, useBiometricAvailability } from '@/features/biometrics';
import { AppText } from '@/shared/ui/components/AppText';
import { Avatar } from '@/shared/ui/components/Avatar';
import { Button } from '@/shared/ui/components/Button';
import { Icon } from '@/shared/ui/components/Icon';
import { Badge, ListSection, SettingsRow } from '@/shared/ui/components/ListSection';
import { enterUp } from '@/shared/ui/components/motion';
import { Screen } from '@/shared/ui/components/Screen';
import { FACE_STATUS_VISUAL } from '@/features/face';
import { isPolygonSite } from '@/features/location';
import { getDeviceId } from '@/shared/device/deviceId';
import { useQueueStore } from '@/features/attendance';
import { colors, elevation, radius, spacing } from '@/shared/ui/theme';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export default function ProfileScreen() {
  const router = useRouter();
  const employee = useAuthStore((s) => s.employee);
  const logout = useAuthStore((s) => s.logout);
  const queued = useQueueStore((s) => s.queued);
  const failed = useQueueStore((s) => s.failed);
  const syncing = useQueueStore((s) => s.syncing);
  const sync = useQueueStore((s) => s.sync);
  const queryClient = useQueryClient();
  const [deviceId, setDeviceId] = useState('');
  const [loggingOut, setLoggingOut] = useState(false);
  const fingerprint = employee?.attendance_method === 'fingerprint';
  const { availability } = useBiometricAvailability(fingerprint);

  useEffect(() => {
    void getDeviceId().then(setDeviceId);
  }, []);

  if (!employee) return null;

  const pending = queued + failed;
  const face = FACE_STATUS_VISUAL[employee.face_status];
  const fullName = `${employee.first_name} ${employee.last_name}`;
  const version = Constants.expoConfig?.version ?? '—';
  const deviceLabel = [Device.modelName, deviceId ? `ID ${deviceId.slice(0, 8)}` : null]
    .filter(Boolean)
    .join(' · ');

  async function syncNow() {
    const summary = await sync(true);
    if (!summary) return;
    if (summary.sent.length > 0) {
      await queryClient.invalidateQueries({ queryKey: ['me'] });
      await queryClient.invalidateQueries({ queryKey: ['attendance'] });
    }
    if (summary.stoppedBy === 'network') {
      Alert.alert('Sin conexión', 'No pudimos enviar tus marcaciones. Se enviarán solas cuando vuelva la conexión.');
    } else if (summary.remaining === 0 && summary.failed === 0) {
      Alert.alert('Todo enviado', `Se ${summary.sent.length === 1 ? 'envió 1 marcación' : `enviaron ${summary.sent.length} marcaciones`}.`);
    }
  }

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
      pending > 0
        ? `\n\nTienes ${plural(pending, 'marcación', 'marcaciones')} sin enviar. Se enviarán cuando vuelvas a iniciar sesión en este celular.`
        : '';
    Alert.alert('Cerrar sesión', `¿Seguro que quieres cerrar sesión?${extra}`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Cerrar sesión', style: 'destructive', onPress: () => void doLogout() },
    ]);
  }

  return (
    <Screen edges={['top']}>
      <Animated.View entering={enterUp(0)}>
        <AppText variant="title" accessibilityRole="header">
          Perfil
        </AppText>
      </Animated.View>

      {/* Tarjeta de identidad */}
      <Animated.View
        entering={enterUp(1)}
        style={styles.hero}
        accessible
        accessibilityLabel={`${fullName}, código ${employee.code}${employee.site ? `, sede ${employee.site.name}` : ''}.${fingerprint ? ' Marca con huella.' : ` Rostro ${face.label}.`}`}
      >
        <View style={styles.heroTop}>
          <Avatar firstName={employee.first_name} lastName={employee.last_name} size={64} onDark />
          <View style={styles.heroText}>
            <AppText variant="headline" tone="onPrimary" numberOfLines={2}>
              {fullName}
            </AppText>
            <AppText variant="body" tone="onPrimaryMuted">
              {employee.code}
            </AppText>
          </View>
        </View>
        <View style={styles.heroMeta}>
          <View style={styles.heroPill}>
            <Icon name="business-outline" size="sm" color={colors.onPrimary} />
            <AppText variant="label" tone="onPrimary" numberOfLines={1}>
              {employee.site?.name ?? 'Sin sede'}
            </AppText>
          </View>
          <View style={styles.heroPill}>
            <Icon name={fingerprint ? 'finger-print-outline' : face.icon} size="sm" color={colors.onPrimary} />
            <AppText variant="label" tone="onPrimary">
              {fingerprint ? 'Marca con huella' : `Rostro ${face.label.toLowerCase()}`}
            </AppText>
          </View>
        </View>
      </Animated.View>

      <Animated.View entering={enterUp(2)}>
        <ListSection title="Mi cuenta">
          <SettingsRow
            icon="mail-outline"
            title="Correo"
            description={employee.email ?? 'Sin correo registrado'}
          />
          <SettingsRow icon="id-card-outline" title="Código de empleado" description={employee.code} />
          <SettingsRow
            icon="business-outline"
            title="Sede"
            description={
              employee.site
                ? `${employee.site.name} · ${isPolygonSite(employee.site) ? 'marcas dentro del área dibujada' : `marcas dentro de ${employee.site.radius_m} m`}`
                : 'Sin sede asignada. Comunícate con RRHH.'
            }
            tone={employee.site ? 'primary' : 'warning'}
          />
        </ListSection>
      </Animated.View>

      <Animated.View entering={enterUp(3)}>
        <ListSection title="Seguridad y privacidad">
          <SettingsRow
            icon="key-outline"
            title="Cambiar contraseña"
            description="Cierra tu sesión en otros lugares"
            onPress={() => router.push('/password')}
          />
          {fingerprint ? (
            <SettingsRow
              icon="finger-print-outline"
              title={availability?.state === 'ready' && availability.label !== 'huella' ? availability.label : 'Huella del celular'}
              description={
                availability?.state === 'ready'
                  ? 'Se pide en cada marcación · no sale del celular'
                  : availability?.state === 'not_enrolled'
                    ? 'No hay huella registrada: toca para configurarla'
                    : availability?.state === 'unavailable'
                      ? 'Este celular no tiene sensor de huella seguro'
                      : 'Comprobando…'
              }
              tone={availability?.state === 'ready' ? 'success' : availability ? 'warning' : 'neutral'}
              trailing={
                availability?.state === 'ready' ? (
                  <Badge label="Lista" tone="success" icon="checkmark-outline" />
                ) : availability?.state === 'not_enrolled' ? (
                  <Badge label="Configurar" tone="warning" />
                ) : null
              }
              external
              onPress={() => void openBiometricSettings()}
              accessibilityHint="Abre los ajustes de seguridad del celular para gestionar tus huellas"
            />
          ) : (
            <SettingsRow
              icon="scan-outline"
              title="Datos biométricos"
              description="Registro facial y consentimiento"
              trailing={<Badge label={face.label} tone={face.tone} />}
              onPress={() => router.push('/biometrics')}
            />
          )}
        </ListSection>
      </Animated.View>

      <Animated.View entering={enterUp(4)}>
        <ListSection
          title="Este celular"
          footer="Tu usuario está vinculado a este celular. Si cambias de teléfono o reinstalas la app, pide a RRHH que restablezca el dispositivo."
        >
          <SettingsRow
            icon="phone-portrait-outline"
            title="Dispositivo vinculado"
            description={deviceLabel || '…'}
            tone="success"
          />
          {pending > 0 ? (
            <SettingsRow
              icon="cloud-upload-outline"
              title="Marcaciones por enviar"
              description={
                failed > 0
                  ? `${queued} en cola · ${failed} con error · toca para reintentar`
                  : `${plural(queued, 'pendiente', 'pendientes')} · toca para enviar ahora`
              }
              tone="warning"
              trailing={<Badge label={String(pending)} tone="warning" />}
              busy={syncing}
              onPress={() => void syncNow()}
              accessibilityHint="Intenta enviar ahora las marcaciones guardadas sin conexión"
            />
          ) : (
            <SettingsRow
              icon="cloud-done-outline"
              title="Marcaciones sincronizadas"
              description="No tienes marcaciones pendientes de envío"
              tone="success"
            />
          )}
          <SettingsRow
            icon="settings-outline"
            title="Permisos de la app"
            description={fingerprint ? 'Ubicación' : 'Cámara y ubicación'}
            tone="neutral"
            external
            onPress={() => void Linking.openSettings()}
            accessibilityHint="Abre los ajustes del sistema para esta app"
          />
        </ListSection>
      </Animated.View>

      <Animated.View entering={enterUp(5)}>
        <ListSection title="Ayuda">
          <SettingsRow
            icon="help-circle-outline"
            title="Preguntas frecuentes"
            description={fingerprint ? 'Huella, sin conexión, ubicación y más' : 'Prueba de vida, sin conexión, ubicación y más'}
            onPress={() => router.push('/help')}
          />
        </ListSection>
      </Animated.View>

      <View style={styles.footer}>
        <Button
          title="Cerrar sesión"
          icon="log-out-outline"
          variant="danger"
          onPress={confirmLogout}
          loading={loggingOut}
        />
        <AppText variant="caption" tone="subtle" align="center">
          Asistencia · versión {version}
        </AppText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: {
    backgroundColor: colors.primaryDeep,
    borderRadius: radius.xl,
    padding: spacing.lg,
    gap: spacing.md,
    ...elevation.raised,
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  heroText: { flex: 1, gap: 2 },
  heroMeta: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  heroPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    maxWidth: '100%',
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs + 2,
    borderRadius: radius.pill,
    backgroundColor: colors.onPrimarySoft,
  },
  footer: { gap: spacing.md, marginTop: spacing.sm },
});
