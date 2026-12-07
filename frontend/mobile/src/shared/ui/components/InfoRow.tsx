import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { colors, MIN_TOUCH, spacing, type Tone } from '@/shared/ui/theme';

import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { IconTile } from './IconTile';

interface Props {
  icon: IconName;
  label: string;
  value?: string | null;
  tone?: Tone;
  /** Elemento a la derecha (chip, switch…). */
  trailing?: ReactNode;
  onPress?: () => void;
  /** Texto de valor seleccionable/monoespaciado (IDs). */
  selectable?: boolean;
}

/** Fila icono + etiqueta + valor. Base de listas en perfil, inicio y resultados. */
export function InfoRow({ icon, label, value, tone = 'primary', trailing, onPress, selectable }: Props) {
  const body = (
    <>
      <IconTile name={icon} tone={tone} size="sm" />
      <View style={styles.texts}>
        <AppText variant="caption" tone="muted">
          {label}
        </AppText>
        {value ? (
          <AppText variant="bodyStrong" selectable={selectable} numberOfLines={selectable ? 2 : undefined}>
            {value}
          </AppText>
        ) : null}
      </View>
      {trailing}
      {onPress ? <Icon name="chevron-forward-outline" size="md" color={colors.textSubtle} /> : null}
    </>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={value ? `${label}: ${value}` : label}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        {body}
      </Pressable>
    );
  }
  return (
    <View style={styles.row} accessible accessibilityLabel={value ? `${label}: ${value}` : label}>
      {body}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: MIN_TOUCH + 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  pressed: { opacity: 0.7 },
  texts: { flex: 1, gap: 2 },
});
