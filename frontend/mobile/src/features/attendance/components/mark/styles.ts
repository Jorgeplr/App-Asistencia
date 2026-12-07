import { StyleSheet } from 'react-native';

import { spacing } from '@/shared/ui/theme';

/** Estilos comunes a las etapas centradas (Stage y ResultView). */
export const stageStyles = StyleSheet.create({
  stageContent: { flexGrow: 1, justifyContent: 'center' },
  stageHead: { alignItems: 'center', gap: spacing.md },
  stageText: { gap: spacing.xs, alignItems: 'center' },
});
