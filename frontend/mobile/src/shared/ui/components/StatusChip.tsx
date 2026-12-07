import { StyleSheet, View } from 'react-native';

import type { AttendanceStatus } from '@/shared/api/types';
import { STATUS_LABEL } from '@/shared/texts';
import { radius, spacing, tones, type Tone } from '@/shared/ui/theme';

import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';

export type ChipStatus = AttendanceStatus | 'queued' | 'failed_local';

/** Mapa estado → (texto, icono, tono). Ver design-system/MASTER.md. */
export const STATUS_VISUAL: Record<ChipStatus, { label: string; icon: IconName; tone: Tone }> = {
  verified: { label: STATUS_LABEL.verified, icon: 'checkmark-circle-outline', tone: 'success' },
  pending: { label: STATUS_LABEL.pending, icon: 'time-outline', tone: 'primary' },
  flagged: { label: STATUS_LABEL.flagged, icon: 'alert-circle-outline', tone: 'warning' },
  rejected: { label: STATUS_LABEL.rejected, icon: 'close-circle-outline', tone: 'danger' },
  queued: { label: 'Por enviar', icon: 'cloud-upload-outline', tone: 'neutral' },
  failed_local: { label: 'No enviada', icon: 'cloud-offline-outline', tone: 'danger' },
};

export function StatusChip({ status }: { status: ChipStatus }) {
  const v = STATUS_VISUAL[status];
  const t = tones[v.tone];
  return (
    <View
      style={[styles.chip, { backgroundColor: t.bg }]}
      accessible
      accessibilityLabel={`Estado: ${v.label}`}
    >
      <Icon name={v.icon} size="sm" color={t.fg} />
      <AppText variant="label" style={{ color: t.fg }}>
        {v.label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
  },
});
