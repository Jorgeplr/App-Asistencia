import { useMutation } from '@tanstack/react-query';
import { Fragment, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { consent } from '@/shared/api/endpoints';
import { useAuthStore } from '@/features/auth/store';
import { AppText } from '@/shared/ui/components/AppText';
import { Button } from '@/shared/ui/components/Button';
import { Card, Notice } from '@/shared/ui/components/Card';
import { Divider } from '@/shared/ui/components/Divider';
import { Icon } from '@/shared/ui/components/Icon';
import { IconTile } from '@/shared/ui/components/IconTile';
import { enterUp } from '@/shared/ui/components/motion';
import { Screen } from '@/shared/ui/components/Screen';
import { StepIndicator } from '@/shared/ui/components/StepIndicator';
import { CONSENT_VERSION } from '@/shared/config';
import { BIOMETRIC_POLICY as SECTIONS } from '@/features/biometrics/biometricPolicy';
import { errorMessage } from '@/shared/texts';
import { colors, MIN_TOUCH, radius, spacing } from '@/shared/ui/theme';

const CHECK_TEXT =
  'He leído y acepto el tratamiento de mis datos biométricos para el control de asistencia.';

export default function ConsentScreen() {
  const setEmployee = useAuthStore((s) => s.setEmployee);
  const logout = useAuthStore((s) => s.logout);
  const [checked, setChecked] = useState(false);

  const mutation = useMutation({
    mutationFn: () => consent(CONSENT_VERSION),
    onSuccess: (employee) => setEmployee(employee),
  });

  return (
    <Screen
      top={<StepIndicator current={1} />}
      overline="Datos biométricos"
      title="Tu consentimiento"
      subtitle="Para registrar tu asistencia con reconocimiento facial necesitamos tu autorización expresa. Léela con calma."
      footer={
        <>
          {mutation.error ? <Notice tone="danger" text={errorMessage(mutation.error)} /> : null}
          <Button
            title="Aceptar y continuar"
            icon="checkmark-circle-outline"
            onPress={() => mutation.mutate()}
            disabled={!checked}
            loading={mutation.isPending}
            accessibilityHint={checked ? undefined : 'Primero marca la casilla de aceptación'}
          />
          <Button title="No acepto, cerrar sesión" variant="ghost" onPress={() => void logout()} />
        </>
      }
    >
      <Animated.View entering={enterUp(0)}>
        <Card>
          {SECTIONS.map((s, i) => (
            <Fragment key={s.title}>
              {i > 0 ? <Divider /> : null}
              <View style={styles.section}>
                <IconTile name={s.icon} size="sm" />
                <View style={styles.sectionText}>
                  <AppText variant="headline">{s.title}</AppText>
                  <AppText variant="body" tone="muted">
                    {s.body}
                  </AppText>
                </View>
              </View>
            </Fragment>
          ))}
        </Card>
      </Animated.View>

      <AppText variant="caption" tone="muted">
        Versión del texto: {CONSENT_VERSION}
      </AppText>

      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        accessibilityLabel={CHECK_TEXT}
        onPress={() => setChecked((v) => !v)}
        style={({ pressed }) => [
          styles.checkRow,
          checked && styles.checkRowOn,
          pressed && styles.checkRowPressed,
        ]}
      >
        <View style={[styles.box, checked && styles.boxOn]}>
          {checked ? <Icon name="checkmark-outline" size="md" color={colors.onPrimary} /> : null}
        </View>
        <AppText variant="bodyStrong" style={styles.checkText}>
          {CHECK_TEXT}
        </AppText>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  sectionText: { flex: 1, gap: spacing.xs },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: MIN_TOUCH + 8,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  checkRowOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  checkRowPressed: { opacity: 0.9, transform: [{ scale: 0.99 }] },
  box: {
    width: 28,
    height: 28,
    borderRadius: radius.sm,
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOn: { backgroundColor: colors.primary },
  checkText: { flex: 1 },
});
