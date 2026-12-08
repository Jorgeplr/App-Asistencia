import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { ActivityIndicator, Alert, RefreshControl, SectionList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { listAttendance } from '@/shared/api/endpoints';
import type { AttendanceKind, AttendanceRecord } from '@/shared/api/types';
import { AppText, type TextTone } from '@/shared/ui/components/AppText';
import { Button } from '@/shared/ui/components/Button';
import { Notice } from '@/shared/ui/components/Card';
import { EmptyState } from '@/shared/ui/components/EmptyState';
import { Icon } from '@/shared/ui/components/Icon';
import { IconTile } from '@/shared/ui/components/IconTile';
import { ScreenHeader } from '@/shared/ui/components/ScreenHeader';
import { STATUS_VISUAL, StatusChip, type ChipStatus } from '@/shared/ui/components/StatusChip';
import { useQueueStore } from '../offline/store';
import {
  dayLabel,
  errorMessage,
  formatDateTime,
  formatTime,
  KIND_LABEL,
  punctualityText,
  rejectionText,
  storedErrorText,
  ymd,
} from '@/shared/texts';
import { KIND_ICON } from '../kinds';
import { colors, radius, spacing, type Tone } from '@/shared/ui/theme';

const HISTORY_DAYS = 31;

const TONE_TEXT: Record<Tone, TextTone> = {
  primary: 'primary',
  success: 'success',
  warning: 'warning',
  danger: 'danger',
  neutral: 'muted',
};

interface Row {
  key: string;
  kind: AttendanceKind;
  captured_at: string;
  chip: ChipStatus;
  detail: string | null;
  /** "Atraso 12 min", "A tiempo"… si el empleado tiene horario. */
  punctuality: string | null;
  offline: boolean;
  /** Registrada por RRHH desde el panel. */
  manual: boolean;
  localUuid: string | null;
}

interface Section {
  key: string;
  title: string;
  /** Sección de marcaciones aún en el teléfono. */
  local: boolean;
  data: Row[];
}

function fromRecord(r: AttendanceRecord): Row {
  return {
    key: `srv-${r.id}`,
    kind: r.kind,
    captured_at: r.captured_at,
    chip: r.status,
    detail: rejectionText(r.rejection_reason),
    punctuality: punctualityText(r),
    offline: r.offline,
    manual: r.verification_method === 'manual',
    localUuid: null,
  };
}

const byNewest = (a: Row, b: Row) => new Date(b.captured_at).getTime() - new Date(a.captured_at).getTime();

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

  const sections: Section[] = useMemo(() => {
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
        punctuality: null,
        offline: true,
        manual: false,
        localUuid: i.client_uuid,
      }));

    const out: Section[] = [];
    if (local.length > 0) {
      out.push({ key: 'local', title: 'Por enviar', local: true, data: local.sort(byNewest) });
    }
    const server = (query.data ?? []).map(fromRecord).sort(byNewest);
    const now = new Date();
    for (const row of server) {
      const key = ymd(new Date(row.captured_at));
      const lastSection = out[out.length - 1];
      if (lastSection && !lastSection.local && lastSection.key === key) lastSection.data.push(row);
      else out.push({ key, title: dayLabel(row.captured_at, now), local: false, data: [row] });
    }
    return out;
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
      <SectionList
        sections={sections}
        keyExtractor={(r) => r.key}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        stickySectionHeadersEnabled={false}
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching}
            onRefresh={() => void query.refetch()}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
        ListHeaderComponent={
          <View style={styles.header}>
            <ScreenHeader title="Historial" subtitle={`Tus marcaciones de los últimos ${HISTORY_DAYS} días`} />
            {query.error ? (
              <Notice
                tone="warning"
                icon="cloud-offline-outline"
                text={`${errorMessage(query.error)} Se muestran solo las marcaciones guardadas en el teléfono.`}
              />
            ) : null}
          </View>
        }
        ListEmptyComponent={
          query.isLoading ? (
            <ActivityIndicator color={colors.primary} style={styles.loading} />
          ) : (
            <EmptyState
              icon="calendar-outline"
              tone="neutral"
              title="Sin marcaciones"
              text="No hay marcaciones en este periodo."
            />
          )
        }
        renderSectionHeader={({ section }) => (
          <View style={[styles.sectionHeader, section.local && styles.localHeader]}>
            {section.local ? (
              <Icon name="cloud-upload-outline" size="sm" color={colors.textMuted} />
            ) : null}
            <AppText variant="overline" tone="muted" accessibilityRole="header">
              {section.title}
            </AppText>
          </View>
        )}
        renderItem={({ item, index, section }) => {
          const first = index === 0;
          const lastItem = index === section.data.length - 1;
          const visual = STATUS_VISUAL[item.chip];
          // Las pendientes pueden ser de días distintos: se muestra fecha y hora.
          const when = section.local ? formatDateTime(item.captured_at) : formatTime(item.captured_at);
          return (
            <View
              style={[
                styles.item,
                first && styles.itemFirst,
                lastItem && styles.itemLast,
                !first && styles.itemDivider,
              ]}
            >
              <View
                style={styles.itemTop}
                accessible
                accessibilityLabel={`${KIND_LABEL[item.kind]}, ${when}${
                  item.offline ? ', sin conexión' : ''
                }${item.manual ? ', registrada por RRHH' : ''}${item.punctuality ? `, ${item.punctuality}` : ''}. Estado: ${visual.label}.${item.detail ? ` ${item.detail}` : ''}`}
              >
                <IconTile
                  name={KIND_ICON[item.kind]}
                  tone={section.local ? 'neutral' : 'primary'}
                  size="md"
                />
                <View style={styles.flex}>
                  <AppText variant="bodyStrong">{KIND_LABEL[item.kind]}</AppText>
                  <AppText variant="caption" tone="muted" style={styles.time}>
                    {when}
                    {item.offline ? ' · sin conexión' : ''}
                    {item.manual ? ' · registrada por RRHH' : ''}
                    {item.punctuality ? ` · ${item.punctuality}` : ''}
                  </AppText>
                </View>
                <StatusChip status={item.chip} />
              </View>
              {item.detail ? (
                <AppText
                  variant="caption"
                  tone={section.local && item.chip === 'queued' ? 'muted' : TONE_TEXT[visual.tone]}
                  style={styles.detail}
                >
                  {item.detail}
                </AppText>
              ) : null}
              {item.chip === 'failed_local' && item.localUuid ? (
                <Button
                  title="Descartar"
                  icon="trash-outline"
                  variant="ghost"
                  onPress={() => confirmDiscard(item.localUuid!)}
                  style={styles.discard}
                />
              ) : null}
            </View>
          );
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  list: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.xl },
  header: { gap: spacing.md, marginBottom: spacing.sm },
  loading: { marginTop: spacing.xl },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    paddingTop: spacing.lg,
    paddingBottom: spacing.sm,
  },
  localHeader: { paddingTop: spacing.md },
  item: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 4,
    gap: spacing.xs,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  itemFirst: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
  },
  itemLast: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomLeftRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
  },
  itemDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  itemTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48 },
  time: { fontVariant: ['tabular-nums'] },
  detail: { marginLeft: 44 + spacing.md },
  discard: { alignSelf: 'flex-end' },
});
