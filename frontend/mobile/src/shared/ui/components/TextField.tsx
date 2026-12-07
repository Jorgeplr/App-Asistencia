import { useState, type ComponentRef, type Ref } from 'react';
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { colors, MIN_TOUCH, radius, spacing, type } from '@/shared/ui/theme';

import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';

interface Props extends Omit<TextInputProps, 'style' | 'ref'> {
  ref?: Ref<ComponentRef<typeof TextInput>>;
  label: string;
  icon?: IconName;
  helper?: string;
  error?: string | null;
  /** Campo de contraseña con botón mostrar/ocultar. */
  password?: boolean;
}

/** Input con etiqueta visible, ayuda y error bajo el campo. */
export function TextField({
  ref,
  label,
  icon,
  helper,
  error,
  password = false,
  onFocus,
  onBlur,
  editable = true,
  ...rest
}: Props) {
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);
  const borderColor = error ? colors.danger : focused ? colors.primary : colors.border;

  return (
    <View style={styles.wrap}>
      <AppText variant="label" tone="default">
        {label}
      </AppText>
      <View
        style={[
          styles.field,
          { borderColor },
          focused && styles.focused,
          !editable && styles.readOnly,
        ]}
      >
        {icon ? <Icon name={icon} size="md" color={focused ? colors.primary : colors.textSubtle} /> : null}
        <TextInput
          ref={ref}
          {...rest}
          editable={editable}
          accessibilityLabel={label}
          accessibilityHint={error ?? helper}
          secureTextEntry={password && hidden}
          placeholderTextColor={colors.textSubtle}
          selectionColor={colors.primary}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={styles.input}
        />
        {password ? (
          <Pressable
            onPress={() => setHidden((h) => !h)}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Mostrar contraseña' : 'Ocultar contraseña'}
            style={styles.toggle}
          >
            <Icon name={hidden ? 'eye-outline' : 'eye-off-outline'} size="md" color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <View style={styles.msgRow} accessibilityLiveRegion="polite">
          <Icon name="alert-circle-outline" size="sm" color={colors.danger} />
          <AppText variant="caption" tone="danger" style={styles.flex}>
            {error}
          </AppText>
        </View>
      ) : helper ? (
        <AppText variant="caption" tone="muted">
          {helper}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs + 2 },
  field: {
    minHeight: MIN_TOUCH + 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderWidth: 1.5,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  focused: { backgroundColor: colors.surface },
  readOnly: { backgroundColor: colors.surfaceMuted },
  input: { ...type.body, flex: 1, color: colors.text, paddingVertical: spacing.sm },
  toggle: { minWidth: 32, minHeight: 32, alignItems: 'center', justifyContent: 'center' },
  msgRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  flex: { flex: 1 },
});
