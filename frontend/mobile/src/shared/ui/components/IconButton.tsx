import { Pressable, StyleSheet } from 'react-native';

import { colors, MIN_TOUCH } from '@/shared/ui/theme';

import { Icon, type IconName } from './Icon';

interface Props {
  icon: IconName;
  onPress: () => void;
  /** Obligatorio: el botón no tiene texto visible. */
  accessibilityLabel: string;
  /** `onDark`: sobre cámara o tarjeta héroe. */
  variant?: 'default' | 'onDark';
  disabled?: boolean;
}

/** Botón redondo solo con icono (48 dp), p. ej. cerrar en la cámara. */
export function IconButton({ icon, onPress, accessibilityLabel, variant = 'default', disabled = false }: Props) {
  const onDark = variant === 'onDark';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: onDark ? colors.onPrimarySoft : 'transparent' },
        pressed && { backgroundColor: onDark ? colors.onPrimarySoftPressed : colors.surfaceMuted },
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <Icon name={icon} size="lg" color={onDark ? colors.onPrimary : colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    width: MIN_TOUCH,
    height: MIN_TOUCH,
    borderRadius: MIN_TOUCH / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { transform: [{ scale: 0.96 }] },
  disabled: { opacity: 0.45 },
});
