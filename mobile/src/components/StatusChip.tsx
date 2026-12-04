import { StyleSheet, Text, View } from 'react-native';

import type { AttendanceStatus } from '@/api/types';
import { STATUS_LABEL } from '@/texts';
import { colors, font, radius, spacing } from '@/theme';

export type ChipStatus = AttendanceStatus | 'queued' | 'failed_local';

const CHIP: Record<ChipStatus, { label: string; fg: string; bg: string }> = {
  verified: { label: STATUS_LABEL.verified, fg: colors.success, bg: colors.successBg },
  pending: { label: STATUS_LABEL.pending, fg: colors.info, bg: colors.infoBg },
  flagged: { label: STATUS_LABEL.flagged, fg: colors.warning, bg: colors.warningBg },
  rejected: { label: STATUS_LABEL.rejected, fg: colors.danger, bg: colors.dangerBg },
  queued: { label: 'Por enviar', fg: colors.textMuted, bg: colors.neutralBg },
  failed_local: { label: 'No enviada', fg: colors.danger, bg: colors.dangerBg },
};

export function StatusChip({ status }: { status: ChipStatus }) {
  const c = CHIP[status];
  return (
    <View
      style={[styles.chip, { backgroundColor: c.bg }]}
      accessible
      accessibilityLabel={`Estado: ${c.label}`}
    >
      <Text style={[styles.text, { color: c.fg }]}>{c.label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
  },
  text: { fontSize: font.small, fontWeight: '700' },
});
