import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { Alert, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { listAttendance } from '@/api/endpoints';
import type { AttendanceKind, AttendanceRecord } from '@/api/types';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Card';
import { StatusChip, type ChipStatus } from '@/components/StatusChip';
import { useQueueStore } from '@/offline/store';
import { errorMessage, formatDateTime, KIND_LABEL, rejectionText, storedErrorText, ymd } from '@/texts';
import { colors, font, radius, spacing } from '@/theme';

const HISTORY_DAYS = 31;

interface Row {
  key: string;
  kind: AttendanceKind;
  captured_at: string;
  chip: ChipStatus;
  detail: string | null;
  offline: boolean;
  localUuid: string | null;
}

function fromRecord(r: AttendanceRecord): Row {
  return {
    key: `srv-${r.id}`,
    kind: r.kind,
    captured_at: r.captured_at,
    chip: r.status,
    detail: rejectionText(r.rejection_reason),
    offline: r.offline,
    localUuid: null,
  };
}

export default function HistoryScreen() {
  const { items, discard } = useQueueStore();
  const range = useMemo(() => {
    const to = new Date();
    const from = new Date(to.getTime() - HISTORY_DAYS * 24 * 3600 * 1000);
    return { from: ymd(from), to: ymd(to) };
  }, []);

  const query = useQuery({
    queryKey: ['attendance', range.from, range.to],
    queryFn: () => listAttendance(range.from, range.to),
  });

  const rows: Row[] = useMemo(() => {
    const serverUuids = new Set((query.data ?? []).map((r) => r.client_uuid));
    const local: Row[] = items
      .filter((i) => !serverUuids.has(i.client_uuid))
      .map((i) => ({
        key: `local-${i.client_uuid}`,
        kind: i.kind,
        captured_at: i.captured_at,
        chip: i.status === 'failed' ? 'failed_local' : 'queued',
        detail:
          i.status === 'failed'
            ? storedErrorText(i.last_error)
            : i.attempts > 0
              ? `Se reintentará automáticamente (${i.attempts} ${i.attempts === 1 ? 'intento' : 'intentos'}).`
              : 'Se enviará cuando haya conexión.',
        offline: true,
        localUuid: i.client_uuid,
      }));
    const all = [...local, ...(query.data ?? []).map(fromRecord)];
    return all.sort(
      (a, b) => new Date(b.captured_at).getTime() - new Date(a.captured_at).getTime(),
    );
  }, [items, query.data]);

  function confirmDiscard(uuid: string) {
    Alert.alert(
      'Descartar marcación',
      'Esta marcación no se pudo enviar. ¿Quieres borrarla del teléfono?',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Descartar', style: 'destructive', onPress: () => void discard(uuid) },
      ],
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlatList
        data={rows}
        keyExtractor={(r) => r.key}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} />
        }
        ListHeaderComponent={
          <View style={styles.headerBox}>
            <Text style={styles.title} accessibilityRole="header">
              Historial
            </Text>
            <Text style={styles.sub}>Últimos {HISTORY_DAYS} días</Text>
            {query.error ? <Notice tone="warning" text={`${errorMessage(query.error)} Se muestran solo las marcaciones guardadas en el teléfono.`} /> : null}
          </View>
        }
        ListEmptyComponent={
          query.isLoading ? undefined : <Text style={styles.empty}>No hay marcaciones en este periodo.</Text>
        }
        renderItem={({ item }) => (
          <View style={styles.item}>
            <View style={styles.itemTop}>
              <View style={styles.flex}>
                <Text style={styles.kind}>{KIND_LABEL[item.kind]}</Text>
                <Text style={styles.date}>
                  {formatDateTime(item.captured_at)}
                  {item.offline ? ' · sin conexión' : ''}
                </Text>
              </View>
              <StatusChip status={item.chip} />
            </View>
            {item.detail ? <Text style={styles.detail}>{item.detail}</Text> : null}
            {item.chip === 'failed_local' && item.localUuid ? (
              <Button
                title="Descartar"
                variant="ghost"
                onPress={() => confirmDiscard(item.localUuid!)}
                style={styles.discard}
              />
            ) : null}
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  list: { padding: spacing.lg, gap: spacing.sm },
  headerBox: { gap: spacing.xs, marginBottom: spacing.sm },
  title: { fontSize: font.hero, fontWeight: '700', color: colors.text },
  sub: { fontSize: font.body, color: colors.textMuted },
  empty: { fontSize: font.body, color: colors.textMuted, textAlign: 'center', marginTop: spacing.xl },
  item: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.xs,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  itemTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  kind: { fontSize: font.large, fontWeight: '700', color: colors.text },
  date: { fontSize: font.body, color: colors.textMuted },
  detail: { fontSize: font.body, color: colors.text },
  discard: { alignSelf: 'flex-end' },
});
