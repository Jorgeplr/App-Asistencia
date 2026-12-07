import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import type { AttendanceKind } from '@/shared/api/types';
import { useAuthStore } from '@/features/auth/store';
import { useMe } from '@/features/auth/useMe';
import { AppText, type TextTone } from '@/shared/ui/components/AppText';
import { Avatar } from '@/shared/ui/components/Avatar';
import { Button } from '@/shared/ui/components/Button';
import { Card, Notice } from '@/shared/ui/components/Card';
import { Icon, type IconName } from '@/shared/ui/components/Icon';
import { IconTile } from '@/shared/ui/components/IconTile';
import { InfoRow } from '@/shared/ui/components/InfoRow';
import { enterUp } from '@/shared/ui/components/motion';
import { Screen } from '@/shared/ui/components/Screen';
import { STATUS_VISUAL, StatusChip } from '@/shared/ui/components/StatusChip';
import { effectiveNextKind } from '@/features/attendance/offline/nextKind';
import { useQueueStore } from '@/features/attendance/offline/store';
import { formatDateTime, formatLongDate, greeting, KIND_LABEL, rejectionText } from '@/shared/texts';
import { colors, elevation, radius, spacing, type Tone } from '@/shared/ui/theme';

const KIND_ICON: Record<AttendanceKind, IconName> = {
  check_in: 'log-in-outline',
  check_out: 'log-out-outline',
};

const TONE_TEXT: Record<Tone, TextTone> = {
  primary: 'primary',
  success: 'success',
  warning: 'warning',
  danger: 'danger',
  neutral: 'muted',
};

/** Hora actual; re-renderiza solo cuando cambia el minuto. */
function useMinuteClock(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => {
      const next = new Date();
      setNow((prev) =>
        prev.getMinutes() === next.getMinutes() && prev.getHours() === next.getHours() ? prev : next,
      );
    }, 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

function hhmm(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export default function HomeScreen() {
  const employee = useAuthStore((s) => s.employee);
  const meQuery = useMe();
  const queryClient = useQueryClient();
  const { items, queued, failed, syncing, sync } = useQueueStore();
  const now = useMinuteClock();

  if (!employee) return null;
  const fingerprint = employee.attendance_method === 'fingerprint';

  const last = employee.last_attendance;
  const nextKind = effectiveNextKind(employee.next_kind, last, items);
  const lastQueued = items.find((i) => i.status === 'queued');

  async function onSync() {
    const summary = await sync(true);
    if (summary && summary.sent.length > 0) {
      await queryClient.invalidateQueries({ queryKey: ['me'] });
      await queryClient.invalidateQueries({ queryKey: ['attendance'] });
    }
  }

  const reason = last && !lastQueued ? rejectionText(last.rejection_reason) : null;

  return (
    <Screen
      edges={['top']}
      refreshing={meQuery.isRefetching}
      onRefresh={() => void meQuery.refetch()}
    >
      <Animated.View entering={enterUp(0)} style={styles.hero}>
        <View style={styles.heroTop}>
          <Avatar firstName={employee.first_name} lastName={employee.last_name} size={52} onDark />
          <View style={styles.heroNames}>
            <AppText variant="headline" tone="onPrimary" numberOfLines={1}>
              {greeting(now)}, {employee.first_name}
            </AppText>
            <AppText variant="caption" tone="onPrimaryMuted">
              {formatLongDate(now)}
            </AppText>
          </View>
        </View>

        <AppText
          variant="clock"
          tone="onPrimary"
          accessibilityRole="text"
          accessibilityLabel={`Hora actual ${hhmm(now)}`}
        >
          {hhmm(now)}
        </AppText>

        <View style={styles.sitePill}>
          <Icon name="location-outline" size="sm" color={colors.onPrimaryMuted} />
          <AppText variant="label" tone="onPrimary" numberOfLines={1} style={styles.siteText}>
            {employee.site ? employee.site.name : 'Sin sede asignada'}
          </AppText>
        </View>
      </Animated.View>

      <Animated.View entering={enterUp(1)}>
        <Button
          size="hero"
          title={nextKind === 'check_in' ? 'Marcar entrada' : 'Marcar salida'}
          subtitle={fingerprint ? 'Huella y ubicación' : 'Verificación facial y ubicación'}
          icon={nextKind === 'check_in' ? 'log-in-outline' : 'log-out-outline'}
          onPress={() => router.push({ pathname: '/mark', params: { kind: nextKind } })}
          accessibilityHint={
            fingerprint
              ? 'Verifica tu ubicación y pide tu huella para registrar la marcación'
              : 'Abre la cámara para verificar tu rostro y ubicación'
          }
          style={styles.markBtn}
        />
      </Animated.View>

      {queued > 0 ? (
        <Notice
          tone="warning"
          icon="cloud-upload-outline"
          title={queued === 1 ? '1 marcación por enviar' : `${queued} marcaciones por enviar`}
          text={
            queued === 1
              ? 'Marcación guardada sin conexión. Se enviará automáticamente al reconectar.'
              : 'Marcaciones guardadas sin conexión. Se enviarán automáticamente al reconectar.'
          }
          action={{
            label: 'Sincronizar ahora',
            icon: 'sync-outline',
            onPress: () => void onSync(),
            loading: syncing,
          }}
        />
      ) : null}
      {failed > 0 ? (
        <Notice
          tone="danger"
          icon="cloud-offline-outline"
          text={`${failed === 1 ? 'Una marcación no pudo enviarse' : `${failed} marcaciones no pudieron enviarse`}. Revisa el Historial.`}
        />
      ) : null}

      <Animated.View entering={enterUp(2)}>
        <Card>
          <AppText variant="overline" tone="muted">
            Última marcación
          </AppText>
          {lastQueued ? (
            <InfoRow
              icon={KIND_ICON[lastQueued.kind]}
              tone="neutral"
              label={KIND_LABEL[lastQueued.kind]}
              value={formatDateTime(lastQueued.captured_at)}
              trailing={<StatusChip status="queued" />}
            />
          ) : last ? (
            <>
              <InfoRow
                icon={KIND_ICON[last.kind]}
                label={KIND_LABEL[last.kind]}
                value={formatDateTime(last.captured_at)}
                trailing={<StatusChip status={last.status} />}
              />
              {reason ? (
                <AppText variant="caption" tone={TONE_TEXT[STATUS_VISUAL[last.status].tone]}>
                  {reason}
                </AppText>
              ) : null}
            </>
          ) : (
            <View style={styles.emptyRow}>
              <IconTile name="calendar-outline" tone="neutral" size="sm" />
              <AppText variant="body" tone="muted" style={styles.flex}>
                Aún no tienes marcaciones.
              </AppText>
            </View>
          )}
        </Card>
      </Animated.View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hero: {
    backgroundColor: colors.primaryDeep,
    borderRadius: radius.xl,
    padding: spacing.lg,
    gap: spacing.md,
    ...elevation.raised,
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  heroNames: { flex: 1, gap: 2 },
  sitePill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    maxWidth: '100%',
    gap: spacing.xs + 2,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: spacing.xs + 2,
    borderRadius: radius.pill,
    backgroundColor: colors.onPrimarySoft,
  },
  siteText: { flexShrink: 1 },
  markBtn: { ...elevation.raised },
  emptyRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48 },
});
