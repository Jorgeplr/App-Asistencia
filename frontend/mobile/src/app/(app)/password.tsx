import { useRouter } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { Alert, StyleSheet, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { isApiError } from '@/shared/api/client';
import { changePassword } from '@/shared/api/endpoints';
import {
  canSubmitPassword,
  checkPasswordRules,
  PASSWORD_RULE_TEXT,
  PASSWORD_SERVER_ERROR,
  type PasswordRule,
} from '@/features/auth/passwordRules';
import { tokenStore } from '@/shared/api/tokens';
import { AppText } from '@/shared/ui/components/AppText';
import { Button } from '@/shared/ui/components/Button';
import { Card, Notice } from '@/shared/ui/components/Card';
import { Icon } from '@/shared/ui/components/Icon';
import { enterUp } from '@/shared/ui/components/motion';
import { Screen } from '@/shared/ui/components/Screen';
import { TextField } from '@/shared/ui/components/TextField';
import { errorMessage } from '@/shared/texts';
import { colors, spacing } from '@/shared/ui/theme';

type FieldErrors = { current?: string; next?: string; form?: string };

const RULES: PasswordRule[] = ['length', 'different', 'matches'];

export default function ChangePasswordScreen() {
  const router = useRouter();
  const nextRef = useRef<ComponentRef<typeof TextInput>>(null);
  const confirmRef = useRef<ComponentRef<typeof TextInput>>(null);

  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saving, setSaving] = useState(false);

  const form = { current, next, confirm };
  const rules = checkPasswordRules(form);
  const canSubmit = canSubmitPassword(form) && !saving;
  const confirmMismatch = confirm.length > 0 && confirm.length >= next.length && !rules.matches;

  async function onSubmit() {
    if (!canSubmit) return;
    setSaving(true);
    setErrors({});
    try {
      const auth = await changePassword(current, next);
      // El servidor revocó las demás sesiones y entregó tokens nuevos para este celular.
      await tokenStore.saveTokens(auth);
      Alert.alert(
        'Contraseña actualizada',
        'Usa tu nueva contraseña la próxima vez que inicies sesión.',
        [{ text: 'Listo', onPress: () => router.back() }],
        { cancelable: false },
      );
    } catch (e) {
      if (isApiError(e) && e.code === 'invalid_current_password') {
        setErrors({ current: 'La contraseña actual no es correcta.' });
      } else if (isApiError(e) && e.code === 'validation_failed') {
        const code = typeof e.details?.password === 'string' ? e.details.password : '';
        setErrors({ next: PASSWORD_SERVER_ERROR[code] ?? errorMessage(e) });
      } else {
        setErrors({ form: errorMessage(e) });
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen
      onBack={() => router.back()}
      overline="Seguridad"
      title="Cambiar contraseña"
      subtitle="Por seguridad, se cerrará la sesión en cualquier otro lugar donde hayas ingresado."
      footer={
        <Button
          title="Guardar contraseña"
          icon="checkmark-outline"
          size="lg"
          onPress={() => void onSubmit()}
          disabled={!canSubmit}
          loading={saving}
        />
      }
    >
      <Animated.View entering={enterUp(0)}>
        <Card>
          <TextField
            label="Contraseña actual"
            icon="lock-closed-outline"
            password
            value={current}
            onChangeText={(v) => {
              setCurrent(v);
              if (errors.current) setErrors((e) => ({ ...e, current: undefined }));
            }}
            error={errors.current}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="current-password"
            textContentType="password"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => nextRef.current?.focus()}
            editable={!saving}
          />
          <TextField
            ref={nextRef}
            label="Nueva contraseña"
            icon="key-outline"
            password
            value={next}
            onChangeText={(v) => {
              setNext(v);
              if (errors.next) setErrors((e) => ({ ...e, next: undefined }));
            }}
            error={errors.next}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => confirmRef.current?.focus()}
            editable={!saving}
          />
          <TextField
            ref={confirmRef}
            label="Confirmar nueva contraseña"
            icon="key-outline"
            password
            value={confirm}
            onChangeText={setConfirm}
            error={confirmMismatch ? 'Las contraseñas no coinciden.' : null}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="done"
            onSubmitEditing={() => void onSubmit()}
            editable={!saving}
          />
        </Card>
      </Animated.View>

      <Animated.View entering={enterUp(1)} style={styles.rules} accessibilityRole="summary">
        <AppText variant="overline" tone="muted">
          Tu nueva contraseña debe tener
        </AppText>
        {RULES.map((rule) => {
          const ok = rules[rule];
          return (
            <View
              key={rule}
              style={styles.rule}
              accessible
              accessibilityLabel={`${PASSWORD_RULE_TEXT[rule]}: ${ok ? 'cumplido' : 'pendiente'}`}
            >
              <Icon
                name={ok ? 'checkmark-circle' : 'ellipse-outline'}
                size="sm"
                color={ok ? colors.success : colors.textSubtle}
              />
              <AppText variant="body" tone={ok ? 'default' : 'muted'}>
                {PASSWORD_RULE_TEXT[rule]}
              </AppText>
            </View>
          );
        })}
        <AppText variant="caption" tone="muted">
          Consejo: combina palabras, números y símbolos. Evita tu nombre, código o fecha de nacimiento.
        </AppText>
      </Animated.View>

      {errors.form ? <Notice tone="danger" title="No se pudo guardar" text={errors.form} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  rules: { gap: spacing.sm, paddingHorizontal: spacing.xs },
  rule: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
