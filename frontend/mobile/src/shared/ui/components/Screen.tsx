import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { colors, spacing } from '@/shared/ui/theme';

import { ScreenHeader } from './ScreenHeader';

interface Props {
  children: ReactNode;
  title?: string;
  overline?: string;
  subtitle?: string;
  onClose?: () => void;
  /** Botón atrás (pantallas apiladas). Excluyente con `onClose`. */
  onBack?: () => void;
  /** Contenido sobre el título (p. ej. StepIndicator o BrandMark). */
  top?: ReactNode;
  scroll?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  edges?: Edge[];
  contentStyle?: StyleProp<ViewStyle>;
  /** Barra inferior fija para la acción principal. */
  footer?: ReactNode;
}

/** Contenedor de pantalla: safe area, scroll, encabezado y footer de acción. */
export function Screen({
  children,
  title,
  overline,
  subtitle,
  onClose,
  onBack,
  top,
  scroll = true,
  refreshing,
  onRefresh,
  edges = ['top', 'bottom'],
  contentStyle,
  footer,
}: Props) {
  const header = (
    <>
      {top}
      {title ? <ScreenHeader
          title={title}
          overline={overline}
          subtitle={subtitle}
          onClose={onBack ?? onClose}
          closeIcon={onBack ? 'back' : 'close'}
        /> : null}
    </>
  );

  return (
    <SafeAreaView style={styles.safe} edges={footer ? edges.filter((e) => e !== 'bottom') : edges}>
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        {scroll ? (
          <ScrollView
            contentContainerStyle={[styles.content, contentStyle]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            refreshControl={
              onRefresh ? (
                <RefreshControl
                  refreshing={refreshing ?? false}
                  onRefresh={onRefresh}
                  tintColor={colors.primary}
                  colors={[colors.primary]}
                />
              ) : undefined
            }
          >
            {header}
            {children}
          </ScrollView>
        ) : (
          <View style={[styles.content, styles.flex, contentStyle]}>
            {header}
            {children}
          </View>
        )}
        {footer ? (
          <SafeAreaView edges={['bottom']} style={styles.footerSafe}>
            <View style={styles.footer}>{footer}</View>
          </SafeAreaView>
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  content: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.xl, gap: spacing.lg },
  footerSafe: {
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  footer: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.sm, gap: spacing.sm },
});
