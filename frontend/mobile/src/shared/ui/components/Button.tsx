import * as Haptics from 'expo-haptics';
import { ActivityIndicator, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { colors, MIN_TOUCH, radius, spacing } from '@/shared/ui/theme';

import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';

type Variant = 'primary' | 'secondary' | 'tonal' | 'danger' | 'ghost' | 'onDark';
type Size = 'md' | 'lg' | 'hero';

interface Props {
  title: string;
  onPress: () => void;
  variant?: Variant;
  size?: Size;
  icon?: IconName;
  /** Texto pequeño bajo el título (solo size="hero"). */
  subtitle?: string;
  disabled?: boolean;
  loading?: boolean;
  /** Vibración ligera al presionar (por defecto en primary/danger). */
  haptic?: boolean;
  /** @deprecated usar size="hero". */
  large?: boolean;
  style?: ViewStyle;
  accessibilityHint?: string;
}

const VARIANTS: Record<Variant, { bg: string; bgPressed: string; fg: string; border: string }> = {
  primary: { bg: colors.primary, bgPressed: colors.primaryPressed, fg: colors.onPrimary, border: colors.primary },
  secondary: { bg: colors.surface, bgPressed: colors.surfaceMuted, fg: colors.primary, border: colors.borderStrong },
  tonal: { bg: colors.primarySoft, bgPressed: colors.primarySoftPressed, fg: colors.primaryPressed, border: colors.primarySoft },
  danger: { bg: colors.surface, bgPressed: colors.dangerSoft, fg: colors.danger, border: colors.danger },
  ghost: { bg: 'transparent', bgPressed: colors.surfaceMuted, fg: colors.primary, border: 'transparent' },
  onDark: { bg: colors.onPrimary, bgPressed: colors.primarySoft, fg: colors.primaryDeep, border: colors.onPrimary },
};

export function Button({
  title,
  onPress,
  variant = 'primary',
  size,
  icon,
  subtitle,
  disabled = false,
  loading = false,
  haptic,
  large = false,
  style,
  accessibilityHint,
}: Props) {
  const s: Size = size ?? (large ? 'hero' : 'md');
  const inactive = disabled || loading;
  const v = VARIANTS[variant];
  const vibrate = haptic ?? (variant === 'primary' || variant === 'danger');

  const handlePress = () => {
    if (vibrate) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    onPress();
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${title}. ${subtitle}` : title}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      onPress={handlePress}
      disabled={inactive}
      style={({ pressed }) => [
        styles.base,
        SIZE_STYLE[s],
        { backgroundColor: pressed && !inactive ? v.bgPressed : v.bg, borderColor: v.border },
        pressed && !inactive && styles.pressed,
        inactive && styles.disabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={v.fg} />
      ) : (
        <View style={[styles.row, s === 'hero' && styles.heroRow]}>
          {icon ? (
            <Icon name={icon} size={s === 'hero' ? 'xl' : 'md'} color={v.fg} />
          ) : null}
          <View style={s === 'hero' ? styles.heroText : undefined}>
            <AppText
              variant={s === 'hero' ? 'title' : 'button'}
              style={{ color: v.fg }}
              accessibilityRole="none"
            >
              {title}
            </AppText>
            {subtitle && s === 'hero' ? (
              <AppText variant="caption" style={{ color: v.fg, opacity: 0.85 }}>
                {subtitle}
              </AppText>
            ) : null}
          </View>
        </View>
      )}
    </Pressable>
  );
}

const SIZE_STYLE: Record<Size, ViewStyle> = {
  md: { minHeight: MIN_TOUCH + 4, paddingHorizontal: spacing.lg, borderRadius: radius.md },
  lg: { minHeight: 60, paddingHorizontal: spacing.lg, borderRadius: radius.md },
  hero: { minHeight: 96, paddingHorizontal: spacing.lg, borderRadius: radius.xl },
};

const styles = StyleSheet.create({
  base: {
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.sm,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  heroRow: { gap: spacing.md, alignSelf: 'stretch', justifyContent: 'center' },
  heroText: { flexShrink: 1 },
  pressed: { transform: [{ scale: 0.98 }] },
  disabled: { opacity: 0.45 },
});
