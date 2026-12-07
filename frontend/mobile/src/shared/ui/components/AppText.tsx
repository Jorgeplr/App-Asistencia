import { Text, type TextProps } from 'react-native';

import { colors, type TypeVariant, type } from '@/shared/ui/theme';

export type TextTone =
  | 'default'
  | 'muted'
  | 'subtle'
  | 'primary'
  | 'success'
  | 'warning'
  | 'danger'
  | 'onPrimary'
  | 'onPrimaryMuted';

const TONE_COLOR: Record<TextTone, string> = {
  default: colors.text,
  muted: colors.textMuted,
  subtle: colors.textSubtle,
  primary: colors.primary,
  success: colors.success,
  warning: colors.warning,
  danger: colors.danger,
  onPrimary: colors.onPrimary,
  onPrimaryMuted: colors.onPrimaryMuted,
};

interface Props extends TextProps {
  variant?: TypeVariant;
  tone?: TextTone;
  align?: 'left' | 'center' | 'right';
}

/** Único componente de texto de la app: aplica la escala tipográfica del sistema de diseño. */
export function AppText({ variant = 'body', tone = 'default', align, style, ...rest }: Props) {
  const isHeading = variant === 'display' || variant === 'title' || variant === 'headline';
  return (
    <Text
      accessibilityRole={isHeading ? 'header' : undefined}
      maxFontSizeMultiplier={1.6}
      {...rest}
      style={[type[variant], { color: TONE_COLOR[tone] }, align && { textAlign: align }, style]}
    />
  );
}
