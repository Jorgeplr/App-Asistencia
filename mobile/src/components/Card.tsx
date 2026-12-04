import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { colors, font, radius, spacing } from '@/theme';

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

type Tone = 'info' | 'warning' | 'danger' | 'success';

const TONES: Record<Tone, { fg: string; bg: string }> = {
  info: { fg: colors.info, bg: colors.infoBg },
  warning: { fg: colors.warning, bg: colors.warningBg },
  danger: { fg: colors.danger, bg: colors.dangerBg },
  success: { fg: colors.success, bg: colors.successBg },
};

/** Aviso destacado (errores, advertencias). */
export function Notice({ tone = 'info', text }: { tone?: Tone; text: string }) {
  const t = TONES[tone];
  return (
    <View
      style={[styles.notice, { backgroundColor: t.bg }]}
      accessibilityRole={tone === 'danger' ? 'alert' : undefined}
    >
      <Text style={[styles.noticeText, { color: t.fg }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  notice: { borderRadius: radius.md, padding: spacing.md },
  noticeText: { fontSize: font.body, lineHeight: 22 },
});
