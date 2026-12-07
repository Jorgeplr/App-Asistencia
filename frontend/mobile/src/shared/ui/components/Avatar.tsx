import { StyleSheet, View } from 'react-native';

import { colors } from '@/shared/ui/theme';

import { AppText } from './AppText';

interface Props {
  firstName?: string | null;
  lastName?: string | null;
  size?: number;
  /** Sobre fondo oscuro (tarjeta héroe). */
  onDark?: boolean;
}

/** Iniciales del empleado en círculo. */
export function Avatar({ firstName, lastName, size = 48, onDark = false }: Props) {
  const initials = `${firstName?.[0] ?? ''}${lastName?.[0] ?? ''}`.toUpperCase() || '?';
  return (
    <View
      style={[
        styles.circle,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: onDark ? colors.onPrimarySoft : colors.primarySoft,
        },
      ]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <AppText
        variant="headline"
        style={{ color: onDark ? colors.onPrimary : colors.primary, fontSize: size * 0.38, lineHeight: size * 0.48 }}
      >
        {initials}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center' },
});
