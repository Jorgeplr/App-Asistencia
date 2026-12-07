import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { colors, elevation, radius, spacing, tones, type Tone } from '@/shared/ui/theme';

import { AppText } from './AppText';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';

interface CardProps {
  children: ReactNode;
  style?: ViewStyle;
  /** Sin padding interno (listas con filas a ancho completo). */
  flush?: boolean;
}

/** Superficie blanca estándar. */
export function Card({ children, style, flush = false }: CardProps) {
  return <View style={[styles.card, flush && styles.flush, style]}>{children}</View>;
}

const NOTICE_ICON: Record<Tone, IconName> = {
  primary: 'information-circle-outline',
  success: 'checkmark-circle-outline',
  warning: 'warning-outline',
  danger: 'alert-circle-outline',
  neutral: 'information-circle-outline',
};

type NoticeTone = Tone | 'info';

interface NoticeProps {
  tone?: NoticeTone;
  title?: string;
  text: string;
  icon?: IconName;
  action?: { label: string; onPress: () => void; icon?: IconName; loading?: boolean };
}

/** Aviso con icono + texto (nunca solo color). */
export function Notice({ tone = 'primary', title, text, icon, action }: NoticeProps) {
  const key: Tone = tone === 'info' ? 'primary' : tone;
  const t = tones[key];
  return (
    <View
      style={[styles.notice, { backgroundColor: t.bg, borderColor: t.fg + '33' }]}
      accessibilityRole={key === 'danger' ? 'alert' : undefined}
      accessibilityLiveRegion={key === 'danger' ? 'assertive' : 'polite'}
    >
      <Icon name={icon ?? NOTICE_ICON[key]} size="md" color={t.fg} />
      <View style={styles.noticeBody}>
        {title ? (
          <AppText variant="bodyStrong" style={{ color: t.fg }}>
            {title}
          </AppText>
        ) : null}
        <AppText variant="body" tone="default">
          {text}
        </AppText>
        {action ? (
          <Button
            title={action.label}
            onPress={action.onPress}
            icon={action.icon}
            loading={action.loading}
            variant="ghost"
            style={styles.noticeAction}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    ...elevation.card,
  },
  flush: { padding: 0, gap: 0, overflow: 'hidden' },
  notice: {
    flexDirection: 'row',
    gap: spacing.sm + 4,
    borderRadius: radius.md,
    borderWidth: 1,
    padding: spacing.md,
  },
  noticeBody: { flex: 1, gap: spacing.xs },
  noticeAction: { alignSelf: 'flex-start', marginLeft: -spacing.md, paddingHorizontal: spacing.md },
});
