import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { useAuthStore } from '@/auth/store';
import { Accordion } from '@/components/Accordion';
import { AppText } from '@/components/AppText';
import { ListSection, SettingsRow } from '@/components/ListSection';
import { enterUp } from '@/components/motion';
import { Screen } from '@/components/Screen';
import { API_URL } from '@/config';
import { helpFaq } from '@/content/helpFaq';
import { getDeviceId } from '@/device/deviceId';
import { spacing } from '@/theme';

export default function HelpScreen() {
  const router = useRouter();
  const method = useAuthStore((s) => s.employee?.attendance_method ?? 'face');
  const [deviceId, setDeviceId] = useState('');

  useEffect(() => {
    void getDeviceId().then(setDeviceId);
  }, []);

  return (
    <Screen
      onBack={() => router.back()}
      overline="Ayuda"
      title="Preguntas frecuentes"
      subtitle="Respuestas rápidas a los problemas más comunes al marcar asistencia."
    >
      <Animated.View entering={enterUp(0)}>
        <Accordion items={helpFaq(method)} />
      </Animated.View>

      <Animated.View entering={enterUp(1)}>
        <ListSection
          title="Acerca de la app"
          footer="Si RRHH te pide datos técnicos para revisar un problema, mantén presionado un valor para copiarlo."
        >
          <SettingsRow
            icon="information-circle-outline"
            title="Versión"
            description={Constants.expoConfig?.version ?? '—'}
            tone="neutral"
          />
          <SettingsRow icon="server-outline" title="Servidor" description={API_URL} tone="neutral" selectable />
          <SettingsRow
            icon="finger-print-outline"
            title="Identificador del celular"
            description={deviceId || '…'}
            tone="neutral"
            selectable
          />
        </ListSection>
      </Animated.View>

      <View style={styles.foot}>
        <AppText variant="caption" tone="subtle" align="center">
          ¿No encontraste tu respuesta? Comunícate con Recursos Humanos.
        </AppText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  foot: { paddingHorizontal: spacing.md },
});
