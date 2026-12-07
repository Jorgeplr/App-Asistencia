import { Pressable, StyleSheet, View } from 'react-native';

import { colors, MIN_TOUCH, spacing } from '@/shared/ui/theme';

import { AppText } from './AppText';
import { Icon } from './Icon';

interface Props {
  title: string;
  overline?: string;
  subtitle?: string;
  /** Muestra botón cerrar (modales) o atrás. */
  onClose?: () => void;
  closeIcon?: 'close' | 'back';
  align?: 'left' | 'center';
}

/** Encabezado estándar: overline + título + subtítulo. */
export function ScreenHeader({ title, overline, subtitle, onClose, closeIcon = 'close', align = 'left' }: Props) {
  return (
    <View style={styles.wrap}>
      {onClose ? (
        <Pressable
          onPress={onClose}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={closeIcon === 'close' ? 'Cerrar' : 'Volver'}
          style={({ pressed }) => [styles.close, pressed && styles.closePressed]}
        >
          <Icon name={closeIcon === 'close' ? 'close-outline' : 'chevron-back-outline'} size="lg" color={colors.text} />
        </Pressable>
      ) : null}
      <View style={[styles.texts, align === 'center' && styles.center]}>
        {overline ? (
          <AppText variant="overline" tone="primary" align={align}>
            {overline}
          </AppText>
        ) : null}
        <AppText variant="title" align={align}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="body" tone="muted" align={align}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md, marginBottom: spacing.xs },
  texts: { gap: spacing.xs },
  center: { alignItems: 'center' },
  close: {
    width: MIN_TOUCH,
    height: MIN_TOUCH,
    marginLeft: -spacing.sm,
    borderRadius: MIN_TOUCH / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closePressed: { backgroundColor: colors.surfaceMuted },
});
