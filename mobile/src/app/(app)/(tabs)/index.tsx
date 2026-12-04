import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { useAuthStore } from '@/auth/store';
import { useMe } from '@/auth/useMe';
import { Button } from '@/components/Button';
import { Card, Notice } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { StatusChip } from '@/components/StatusChip';
import { effectiveNextKind } from '@/offline/nextKind';
import { useQueueStore } from '@/offline/store';
import { formatDateTime, KIND_LABEL, rejectionText } from '@/texts';
import { colors, font, radius, spacing } from '@/theme';

function greeting(date = new Date()): string {
  const h = date.getHours();
  if (h < 12) return 'Buenos días';
  if (h < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

export default function HomeScreen() {
  const employee = useAuthStore((s) => s.employee);
  const meQuery = useMe();
  const queryClient = useQueryClient();
  const { items, queued, failed, syncing, sync } = useQueueStore();

  if (!employee) return null;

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

  return (
    <Screen
      edges={['top']}
      refreshing={meQuery.isRefetching}
      onRefresh={() => void meQuery.refetch()}
    >
      <View style={styles.header}>
        <Text style={styles.greeting}>{greeting()},</Text>
        <Text style={styles.name} accessibilityRole="header">
          {employee.first_name}
        </Text>
        <Text style={styles.site}>
          {employee.site ? `Sede: ${employee.site.name}` : 'Sin sede asignada'}
        </Text>
      </View>

      <Card>
        <Text style={styles.cardTitle}>Última marcación</Text>
        {lastQueued ? (
          <View style={styles.lastRow}>
            <Text style={styles.lastText}>
              {KIND_LABEL[lastQueued.kind]} · {formatDateTime(lastQueued.captured_at)}
            </Text>
            <StatusChip status="queued" />
          </View>
        ) : last ? (
          <>
            <View style={styles.lastRow}>
              <Text style={styles.lastText}>
                {KIND_LABEL[last.kind]} · {formatDateTime(last.captured_at)}
              </Text>
              <StatusChip status={last.status} />
            </View>
            {last.rejection_reason ? (
              <Text style={styles.reason}>{rejectionText(last.rejection_reason)}</Text>
            ) : null}
          </>
        ) : (
          <Text style={styles.lastText}>Aún no tienes marcaciones.</Text>
        )}
      </Card>

      <Button
        large
        title={nextKind === 'check_in' ? 'Marcar entrada' : 'Marcar salida'}
        onPress={() => router.push({ pathname: '/mark', params: { kind: nextKind } })}
        accessibilityHint="Abre la cámara para verificar tu rostro y ubicación"
        style={styles.markBtn}
      />

      {queued > 0 ? (
        <View style={styles.pending}>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{queued}</Text>
          </View>
          <Text style={styles.pendingText}>
            {queued === 1
              ? 'Marcación guardada sin conexión'
              : 'Marcaciones guardadas sin conexión'}
          </Text>
          <Button title="Sincronizar" variant="secondary" onPress={() => void onSync()} loading={syncing} />
        </View>
      ) : null}
      {failed > 0 ? (
        <Notice
          tone="danger"
          text={`${failed === 1 ? 'Una marcación no pudo enviarse' : `${failed} marcaciones no pudieron enviarse`}. Revisa el Historial.`}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: 2, marginBottom: spacing.sm },
  greeting: { fontSize: font.large, color: colors.textMuted },
  name: { fontSize: font.hero, fontWeight: '800', color: colors.text },
  site: { fontSize: font.body, color: colors.textMuted },
  cardTitle: { fontSize: font.small, fontWeight: '700', color: colors.textMuted, textTransform: 'uppercase' },
  lastRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  lastText: { fontSize: font.large, color: colors.text, flexShrink: 1 },
  reason: { fontSize: font.body, color: colors.danger },
  markBtn: { marginTop: spacing.md },
  pending: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.warningBg,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  badge: {
    minWidth: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.warning,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  badgeText: { color: '#fff', fontWeight: '800' },
  pendingText: { flex: 1, fontSize: font.body, color: colors.warning, fontWeight: '600' },
});
