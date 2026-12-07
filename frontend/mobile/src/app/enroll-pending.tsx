import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { useAuthStore } from '@/features/auth/store';
import { useMe } from '@/features/auth/useMe';
import { AppText } from '@/shared/ui/components/AppText';
import { Button } from '@/shared/ui/components/Button';
import { Card, Notice } from '@/shared/ui/components/Card';
import { EmptyState } from '@/shared/ui/components/EmptyState';
import type { IconName } from '@/shared/ui/components/Icon';
import { IconTile } from '@/shared/ui/components/IconTile';
import { enterUp } from '@/shared/ui/components/motion';
import { Screen } from '@/shared/ui/components/Screen';
import { ONBOARDING_STEPS, StepIndicator } from '@/shared/ui/components/StepIndicator';
import { errorMessage } from '@/shared/texts';
import { colors, spacing, type Tone } from '@/shared/ui/theme';

interface TimelineStep {
  title: string;
  caption: string;
  icon: IconName;
  tone: Tone;
  state: string;
}

function timeline(rejected: boolean): TimelineStep[] {
  const [account, consent, face, approval] = ONBOARDING_STEPS;
  const done = (title: string, caption: string): TimelineStep => ({
    title,
    caption,
    icon: 'checkmark-outline',
    tone: 'success',
    state: 'completado',
  });
  return [
    done(account, 'Celular vinculado a tu cuenta'),
    done(consent, 'Autorización aceptada'),
    rejected
      ? {
          title: face,
          caption: 'Vuelve a tomar las 3 fotos siguiendo las indicaciones.',
          icon: 'close-outline',
          tone: 'danger',
          state: 'rechazado',
        }
      : done(face, 'Fotos enviadas'),
    rejected
      ? {
          title: approval,
          caption: 'Se revisará cuando envíes las nuevas fotos',
          icon: 'ellipsis-horizontal-outline',
          tone: 'neutral',
          state: 'pendiente',
        }
      : {
          title: approval,
          caption: 'RRHH está revisando tus fotos',
          icon: 'hourglass-outline',
          tone: 'warning',
          state: 'en espera',
        },
  ];
}

export default function EnrollPendingScreen() {
  const employee = useAuthStore((s) => s.employee);
  const logout = useAuthStore((s) => s.logout);
  const meQuery = useMe();
  const rejected = employee?.face_status === 'rejected';
  const steps = timeline(rejected);

  return (
    <Screen
      top={<StepIndicator current={3} />}
      refreshing={meQuery.isRefetching}
      onRefresh={() => void meQuery.refetch()}
      footer={
        <>
          {rejected ? (
            <Button
              title="Registrar mi rostro de nuevo"
              icon="camera-outline"
              onPress={() => router.push('/enroll')}
            />
          ) : (
            <Button
              title="Consultar estado"
              icon="refresh-outline"
              variant="secondary"
              onPress={() => void meQuery.refetch()}
              loading={meQuery.isFetching}
            />
          )}
          <Button
            title="Cerrar sesión"
            icon="log-out-outline"
            variant="ghost"
            onPress={() => void logout()}
          />
        </>
      }
    >
      <Animated.View entering={enterUp(0)}>
        {rejected ? (
          <EmptyState
            icon="close-circle-outline"
            tone="danger"
            title="Registro facial rechazado"
            text="RRHH revisó tus fotos y no las aprobó. Suele deberse a poca luz, fotos borrosas, accesorios que cubren el rostro (lentes oscuros, gorra, mascarilla) o a que la persona no coincide."
          />
        ) : (
          <EmptyState
            icon="hourglass-outline"
            tone="warning"
            title="Esperando aprobación de RRHH"
            text={`Hola ${employee?.first_name ?? ''}, recibimos tus fotos. RRHH debe aprobarlas antes de que puedas marcar asistencia.`}
          />
        )}
      </Animated.View>

      {meQuery.error ? <Notice tone="danger" text={errorMessage(meQuery.error)} /> : null}

      <Animated.View entering={enterUp(1)}>
        <Card>
          <AppText variant="overline" tone="muted">
            Tu alta
          </AppText>
          <View>
            {steps.map((s, i) => (
              <View
                key={s.title}
                style={styles.stepRow}
                accessible
                accessibilityLabel={`${s.title}: ${s.state}. ${s.caption}`}
              >
                <View style={styles.rail}>
                  <IconTile name={s.icon} tone={s.tone} size="sm" />
                  {i < steps.length - 1 ? <View style={styles.connector} /> : null}
                </View>
                <View style={styles.stepText}>
                  <AppText variant="bodyStrong">{s.title}</AppText>
                  <AppText
                    variant="caption"
                    tone={s.tone === 'danger' ? 'danger' : 'muted'}
                  >
                    {s.caption}
                  </AppText>
                </View>
              </View>
            ))}
          </View>
        </Card>
      </Animated.View>

      {!rejected ? (
        <AppText variant="caption" tone="muted" align="center">
          Desliza hacia abajo para actualizar el estado.
        </AppText>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  stepRow: { flexDirection: 'row', gap: spacing.md },
  rail: { alignItems: 'center' },
  connector: {
    flex: 1,
    width: 2,
    minHeight: spacing.md,
    marginVertical: spacing.xs,
    borderRadius: 1,
    backgroundColor: colors.border,
  },
  stepText: { flex: 1, gap: 2, paddingBottom: spacing.md, paddingTop: spacing.xs },
});
