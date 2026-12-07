import { StyleSheet, View } from 'react-native';

import { colors, radius, spacing } from '@/shared/ui/theme';

import { AppText } from './AppText';

/** Pasos del alta del empleado; compartidos por login, consentimiento, enrolamiento y espera. */
export const ONBOARDING_STEPS = ['Cuenta', 'Consentimiento', 'Rostro', 'Aprobación'] as const;

interface Props {
  /** Índice del paso actual (0-based). */
  current: number;
  steps?: readonly string[];
}

/** Barra segmentada + "Paso X de N · Nombre". */
export function StepIndicator({ current, steps = ONBOARDING_STEPS }: Props) {
  const name = steps[current] ?? '';
  return (
    <View
      style={styles.wrap}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`Paso ${current + 1} de ${steps.length}: ${name}`}
      accessibilityValue={{ min: 1, max: steps.length, now: current + 1 }}
    >
      <View style={styles.bars}>
        {steps.map((s, i) => (
          <View
            key={s}
            style={[styles.bar, { backgroundColor: i <= current ? colors.primary : colors.border }]}
          />
        ))}
      </View>
      <AppText variant="caption" tone="muted">
        Paso {current + 1} de {steps.length} · <AppText variant="caption" tone="primary">{name}</AppText>
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  bars: { flexDirection: 'row', gap: spacing.xs + 2 },
  bar: { flex: 1, height: 4, borderRadius: radius.pill },
});
