import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { isApiError } from '@/api/client';
import { useAuthStore } from '@/auth/store';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { errorMessage } from '@/texts';
import { colors, font, MIN_TOUCH, radius, spacing } from '@/theme';

export default function LoginScreen() {
  const login = useAuthStore((s) => s.login);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ text: string; tone: 'danger' | 'warning' } | null>(null);

  const canSubmit = identifier.trim().length > 0 && password.length > 0 && !loading;

  async function onSubmit() {
    if (!canSubmit) return;
    setLoading(true);
    setError(null);
    try {
      await login(identifier, password);
      // La navegación la decide el layout raíz según el estado del empleado.
    } catch (e) {
      const deviceMismatch = isApiError(e) && e.code === 'device_mismatch';
      setError({
        text: deviceMismatch
          ? 'Este usuario está vinculado a otro celular. Pide a RRHH que lo restablezca.'
          : errorMessage(e),
        tone: deviceMismatch ? 'warning' : 'danger',
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen contentStyle={styles.content}>
      <View style={styles.header}>
        <Text style={styles.brand} accessibilityRole="header">
          Asistencia
        </Text>
        <Text style={styles.subtitle}>Marca tu entrada y salida desde tu celular</Text>
      </View>

      <View style={styles.field}>
        <Text style={styles.label} nativeID="lbl-identifier">
          Código de empleado o correo
        </Text>
        <TextInput
          accessibilityLabelledBy="lbl-identifier"
          style={styles.input}
          value={identifier}
          onChangeText={setIdentifier}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="username"
          textContentType="username"
          placeholder="EMP001 o nombre@empresa.com"
          placeholderTextColor={colors.textMuted}
          returnKeyType="next"
          editable={!loading}
        />
      </View>

      <View style={styles.field}>
        <Text style={styles.label} nativeID="lbl-password">
          Contraseña
        </Text>
        <TextInput
          accessibilityLabelledBy="lbl-password"
          style={styles.input}
          value={password}
          onChangeText={setPassword}
          secureTextEntry={!showPassword}
          autoCapitalize="none"
          autoComplete="current-password"
          textContentType="password"
          placeholder="Tu contraseña"
          placeholderTextColor={colors.textMuted}
          returnKeyType="go"
          onSubmitEditing={() => void onSubmit()}
          editable={!loading}
        />
        <Button
          title={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          variant="ghost"
          onPress={() => setShowPassword((v) => !v)}
          style={styles.toggle}
        />
      </View>

      {error ? <Notice tone={error.tone} text={error.text} /> : null}

      <Button title="Ingresar" onPress={() => void onSubmit()} disabled={!canSubmit} loading={loading} />

      <Text style={styles.help}>
        Al ingresar, este celular quedará vinculado a tu usuario. Si cambias de teléfono, pide a RRHH
        que restablezca el dispositivo.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: 'center' },
  header: { marginBottom: spacing.lg, gap: spacing.xs },
  brand: { fontSize: 34, fontWeight: '800', color: colors.primary },
  subtitle: { fontSize: font.body, color: colors.textMuted },
  field: { gap: spacing.xs },
  label: { fontSize: font.body, fontWeight: '600', color: colors.text },
  input: {
    minHeight: MIN_TOUCH,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    fontSize: font.large,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  toggle: { alignSelf: 'flex-end', paddingHorizontal: spacing.sm },
  help: { fontSize: font.small, color: colors.textMuted, textAlign: 'center' },
});
