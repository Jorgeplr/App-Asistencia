import { useRef, useState, type ComponentRef } from 'react';
import { Pressable, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { isApiError } from '@/shared/api/client';
import { identifierProblem, normalizeIdentifier, suggestEmailFix } from '@/features/auth/identifier';
import { useAuthStore } from '@/features/auth/store';
import { AppText } from '@/shared/ui/components/AppText';
import { BrandMark } from '@/shared/ui/components/BrandMark';
import { Button } from '@/shared/ui/components/Button';
import { Card, Notice } from '@/shared/ui/components/Card';
import { Icon, type IconName } from '@/shared/ui/components/Icon';
import { enterUp } from '@/shared/ui/components/motion';
import { Screen } from '@/shared/ui/components/Screen';
import { ScreenHeader } from '@/shared/ui/components/ScreenHeader';
import { TextField } from '@/shared/ui/components/TextField';
import { useKeyboardVisible } from '@/shared/hooks/useKeyboardVisible';
import { errorMessage } from '@/shared/texts';
import { colors, elevation, radius, spacing } from '@/shared/ui/theme';

/** Ancho a partir del cual el login usa dos columnas (tablets, plegables abiertos). */
const WIDE_BREAKPOINT = 840;
/** Altura por debajo de la cual se compacta (teléfonos pequeños o teclado abierto). */
const COMPACT_HEIGHT = 700;
/** Ancho máximo legible del formulario. */
const FORM_MAX_WIDTH = 440;

const FEATURES: { icon: IconName; text: string }[] = [
  { icon: 'finger-print-outline', text: 'Confirmas tu identidad en segundos' },
  { icon: 'location-outline', text: 'Confirmación de ubicación en la sede' },
  { icon: 'cloud-offline-outline', text: 'Funciona aunque no tengas conexión' },
];

const PROBLEM_TEXT = {
  invalid_email: 'Correo incompleto. Ejemplo: nombre@empresa.com',
  has_spaces: 'Quita los espacios.',
} as const;

type LoginError = { kind: 'device' | 'credentials' | 'other'; text: string };

export default function LoginScreen() {
  const login = useAuthStore((s) => s.login);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);
  const { width, height } = useWindowDimensions();
  const keyboardOpen = useKeyboardVisible();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [touched, setTouched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<LoginError | null>(null);

  const wide = width >= WIDE_BREAKPOINT;
  const compact = !wide && (height < COMPACT_HEIGHT || keyboardOpen);

  const problem = identifierProblem(identifier);
  const suggestion = suggestEmailFix(identifier);
  const canSubmit = identifier.trim().length > 0 && password.length > 0 && !problem && !loading;

  function applySuggestion() {
    if (!suggestion) return;
    setIdentifier(suggestion);
    setError(null);
  }

  async function onSubmit() {
    if (!canSubmit) {
      setTouched(true);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await login(normalizeIdentifier(identifier), password);
      // La navegación la decide el layout raíz según el estado del empleado.
    } catch (e) {
      if (isApiError(e) && e.code === 'device_mismatch') {
        setError({
          kind: 'device',
          text: 'Este usuario está vinculado a otro celular. Pide a RRHH que lo restablezca.',
        });
      } else if (isApiError(e) && e.code === 'invalid_credentials') {
        setError({
          kind: 'credentials',
          text: 'Revisa que el correo o código y la contraseña estén bien escritos. La cuenta del panel de RRHH no sirve en esta app.',
        });
      } else {
        setError({ kind: 'other', text: errorMessage(e) });
      }
    } finally {
      setLoading(false);
    }
  }

  const form = (
    <View style={styles.form}>
      <Card>
        <View style={styles.fieldGroup}>
          <TextField
            label="Código de empleado o correo"
            icon="person-outline"
            value={identifier}
            onChangeText={(v) => {
              setIdentifier(v);
              if (error?.kind === 'credentials') setError(null);
            }}
            onBlur={() => setTouched(true)}
            error={touched && problem ? PROBLEM_TEXT[problem] : null}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username"
            textContentType="username"
            keyboardType="email-address"
            placeholder="EMP001 o nombre@empresa.com"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => passwordRef.current?.focus()}
            editable={!loading}
          />
          {suggestion ? (
            <Pressable
              onPress={applySuggestion}
              accessibilityRole="button"
              accessibilityLabel={`¿Quisiste decir ${suggestion}? Toca para corregir`}
              hitSlop={8}
              style={({ pressed }) => [styles.suggestion, pressed && styles.suggestionPressed]}
            >
              <Icon name="sparkles-outline" size="sm" color={colors.primary} />
              <AppText variant="caption" tone="muted" style={styles.flexShrink}>
                ¿Quisiste decir{' '}
                <AppText variant="caption" tone="primary">
                  {suggestion}
                </AppText>
                ?
              </AppText>
            </Pressable>
          ) : null}
        </View>

        <TextField
          ref={passwordRef}
          label="Contraseña"
          icon="lock-closed-outline"
          password
          value={password}
          onChangeText={(v) => {
            setPassword(v);
            if (error?.kind === 'credentials') setError(null);
          }}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="current-password"
          textContentType="password"
          placeholder="Tu contraseña"
          returnKeyType="go"
          onSubmitEditing={() => void onSubmit()}
          editable={!loading}
        />
      </Card>

      {error ? (
        error.kind === 'device' ? (
          <Notice tone="danger" icon="phone-portrait-outline" title="Celular no autorizado" text={error.text} />
        ) : error.kind === 'credentials' ? (
          <Notice
            tone="danger"
            title="Usuario o contraseña incorrectos"
            text={error.text}
            action={suggestion ? { label: `Usar ${suggestion}`, icon: 'checkmark-outline', onPress: applySuggestion } : undefined}
          />
        ) : (
          <Notice tone="danger" text={error.text} />
        )
      ) : null}

      <Button
        title="Ingresar"
        icon="log-in-outline"
        size="lg"
        onPress={() => void onSubmit()}
        disabled={!canSubmit}
        loading={loading}
      />

      {!compact ? (
        <View style={styles.help}>
          <Icon name="shield-checkmark-outline" size="sm" color={colors.textMuted} />
          <AppText variant="caption" tone="muted" style={styles.flexShrink}>
            Tu celular quedará vinculado a tu cuenta por seguridad.
          </AppText>
        </View>
      ) : null}
    </View>
  );

  if (wide) {
    return (
      <Screen contentStyle={styles.wideContent}>
        <View style={styles.wideRow}>
          <Animated.View entering={enterUp(0)} style={styles.brandPanel}>
            <BrandMark size="lg" onDark />
            <View style={styles.brandBody}>
              <AppText variant="display" tone="onPrimary">
                Marca tu asistencia en segundos
              </AppText>
              <View style={styles.features}>
                {FEATURES.map((f) => (
                  <View key={f.icon} style={styles.featureRow}>
                    <View style={styles.featureIcon}>
                      <Icon name={f.icon} size="md" color={colors.onPrimary} />
                    </View>
                    <AppText variant="body" tone="onPrimaryMuted" style={styles.flexShrink}>
                      {f.text}
                    </AppText>
                  </View>
                ))}
              </View>
            </View>
          </Animated.View>

          <Animated.View entering={enterUp(1)} style={styles.wideForm}>
            <ScreenHeader
              title="Bienvenido"
              subtitle="Ingresa con tu código de empleado o correo."
            />
            {form}
          </Animated.View>
        </View>
      </Screen>
    );
  }

  return (
    <Screen contentStyle={[styles.content, compact && styles.contentCompact]}>
      <View style={styles.column}>
        <Animated.View entering={enterUp(0)}>
          <BrandMark size={compact ? 'md' : 'lg'} />
        </Animated.View>

        <Animated.View entering={enterUp(1)}>
          <ScreenHeader
            title="Bienvenido"
            subtitle={
              compact
                ? undefined
                : 'Ingresa con tu código de empleado o correo para marcar tu entrada y salida.'
            }
          />
        </Animated.View>

        <Animated.View entering={enterUp(2)}>{form}</Animated.View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: 'center' },
  contentCompact: { justifyContent: 'flex-start', paddingTop: spacing.md },
  column: {
    width: '100%',
    maxWidth: FORM_MAX_WIDTH,
    alignSelf: 'center',
    gap: spacing.lg,
  },
  form: { gap: spacing.md },
  fieldGroup: { gap: spacing.sm },
  suggestion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    alignSelf: 'flex-start',
    minHeight: 32,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
    backgroundColor: colors.primarySoft,
  },
  suggestionPressed: { backgroundColor: colors.primarySoftPressed },
  help: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs + 2,
    paddingHorizontal: spacing.md,
  },
  flexShrink: { flexShrink: 1 },

  // Dos columnas (≥ 840 dp)
  wideContent: { flexGrow: 1, justifyContent: 'center', paddingVertical: spacing.xl },
  wideRow: {
    flexDirection: 'row',
    gap: spacing.xl,
    width: '100%',
    maxWidth: 1040,
    alignSelf: 'center',
    alignItems: 'stretch',
  },
  brandPanel: {
    flex: 1,
    minHeight: 480,
    backgroundColor: colors.primaryDeep,
    borderRadius: radius.xl,
    padding: spacing.xl,
    justifyContent: 'space-between',
    ...elevation.raised,
  },
  brandBody: { gap: spacing.lg },
  features: { gap: spacing.md },
  featureRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  featureIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.onPrimarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wideForm: { width: FORM_MAX_WIDTH, justifyContent: 'center', gap: spacing.lg },
});
