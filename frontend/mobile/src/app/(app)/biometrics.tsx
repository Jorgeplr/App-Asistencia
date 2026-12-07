import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { useAuthStore } from '@/auth/store';
import { Accordion } from '@/components/Accordion';
import { AppText } from '@/components/AppText';
import { Card, Notice } from '@/components/Card';
import { IconTile } from '@/components/IconTile';
import { Badge, ListSection, SettingsRow } from '@/components/ListSection';
import { enterUp } from '@/components/motion';
import { Screen } from '@/components/Screen';
import { CONSENT_VERSION } from '@/config';
import { BIOMETRIC_POLICY } from '@/content/biometricPolicy';
import { FACE_STATUS_VISUAL } from '@/content/faceStatus';
import { formatDateTime } from '@/texts';
import { spacing } from '@/theme';

export default function BiometricsScreen() {
  const router = useRouter();
  const employee = useAuthStore((s) => s.employee);
  if (!employee) return null;

  const face = FACE_STATUS_VISUAL[employee.face_status];

  return (
    <Screen
      onBack={() => router.back()}
      overline="Seguridad y privacidad"
      title="Datos biométricos"
      subtitle="Qué guardamos de tu rostro, para qué se usa y cómo ejercer tus derechos."
    >
      <Animated.View entering={enterUp(0)}>
        <Card style={styles.statusCard}>
          <IconTile name={face.icon} tone={face.tone} size="lg" />
          <View style={styles.statusText}>
            <View style={styles.statusHead}>
              <AppText variant="headline">Registro facial</AppText>
              <Badge label={face.label} tone={face.tone} />
            </View>
            <AppText variant="body" tone="muted">
              {face.text}
            </AppText>
          </View>
        </Card>
      </Animated.View>

      <Animated.View entering={enterUp(1)}>
        <ListSection title="Consentimiento">
          <SettingsRow
            icon="document-text-outline"
            title="Aceptado el"
            description={employee.consent_at ? formatDateTime(employee.consent_at) : 'Pendiente'}
            tone={employee.consent_at ? 'success' : 'warning'}
          />
          <SettingsRow icon="pricetag-outline" title="Versión del texto" description={CONSENT_VERSION} tone="neutral" />
        </ListSection>
      </Animated.View>

      <Animated.View entering={enterUp(2)} style={styles.block}>
        <AppText variant="overline" tone="muted" accessibilityRole="header" style={styles.overline}>
          Cómo tratamos tus datos
        </AppText>
        <Accordion items={BIOMETRIC_POLICY} />
      </Animated.View>

      <Animated.View entering={enterUp(3)}>
        <Notice
          tone="info"
          icon="people-outline"
          title="¿Quieres actualizar o eliminar tus datos?"
          text="Pide a RRHH que restablezca tu registro facial o retire tu consentimiento. Te indicarán cómo seguir marcando asistencia."
        />
      </Animated.View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  statusCard: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  statusText: { flex: 1, gap: spacing.xs },
  statusHead: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  block: { gap: spacing.sm },
  overline: { paddingHorizontal: spacing.xs },
});
