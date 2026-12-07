import { StyleSheet, View } from 'react-native';

import { spacing } from '@/shared/ui/theme';

import { AppText } from './AppText';
import { IconTile } from './IconTile';

interface Props {
  size?: 'md' | 'lg';
  /** Sobre fondo oscuro (panel de marca). */
  onDark?: boolean;
}

/** Marca de la app: tile sólido con icono de escaneo + nombre. */
export function BrandMark({ size = 'md', onDark = false }: Props) {
  return (
    <View style={styles.row} accessible accessibilityLabel="Asistencia, registro de personal">
      <IconTile name="scan-outline" tone="primary" solid={!onDark} size={size === 'lg' ? 'lg' : 'md'} />
      <View>
        <AppText
          variant={size === 'lg' ? 'title' : 'headline'}
          tone={onDark ? 'onPrimary' : 'default'}
          accessibilityRole="none"
        >
          Asistencia
        </AppText>
        <AppText variant="caption" tone={onDark ? 'onPrimaryMuted' : 'muted'}>
          Registro de personal
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 4 },
});
