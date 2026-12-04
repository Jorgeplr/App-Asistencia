import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { consent } from '@/api/endpoints';
import { useAuthStore } from '@/auth/store';
import { Button } from '@/components/Button';
import { Card, Notice } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { CONSENT_VERSION } from '@/config';
import { errorMessage } from '@/texts';
import { colors, font, MIN_TOUCH, radius, spacing } from '@/theme';

const SECTIONS: { title: string; body: string }[] = [
  {
    title: '¿Qué datos usamos?',
    body:
      'Fotografías de tu rostro y una plantilla biométrica (un vector numérico calculado a partir de ellas), ' +
      'la ubicación GPS del momento de cada marcación y el identificador de este celular.',
  },
  {
    title: '¿Para qué?',
    body:
      'Exclusivamente para verificar que eres tú quien registra la entrada y salida de tu jornada, ' +
      'que lo haces en tu sede de trabajo y desde tu propio celular. No se usan para ningún otro fin ' +
      'ni se comparten con terceros.',
  },
  {
    title: '¿Cómo se procesan?',
    body:
      'El reconocimiento facial se hace en los servidores de la empresa, no en el teléfono. ' +
      'La prueba de vida (parpadear, girar, sonreír) se evalúa en tu celular y solo se envía su resultado.',
  },
  {
    title: '¿Cuánto tiempo se conservan?',
    body:
      'Tu plantilla biométrica se conserva mientras mantengas relación laboral con la empresa y se elimina ' +
      'al terminarla o cuando RRHH restablece tu registro facial. Las fotos de marcación se conservan el ' +
      'tiempo que exija la normativa laboral para el control de asistencia.',
  },
  {
    title: 'Tus derechos',
    body:
      'Puedes solicitar a RRHH el acceso, la rectificación o la eliminación de tus datos biométricos, ' +
      'y retirar este consentimiento en cualquier momento. Si lo retiras, RRHH te indicará un método ' +
      'alternativo para registrar tu asistencia.',
  },
];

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
      title="Consentimiento de datos biométricos"
      footer={
        <>
          {mutation.error ? <Notice tone="danger" text={errorMessage(mutation.error)} /> : null}
          <Button
            title="Acepto"
            onPress={() => mutation.mutate()}
            disabled={!checked}
            loading={mutation.isPending}
          />
          <Button title="No acepto, cerrar sesión" variant="ghost" onPress={() => void logout()} />
        </>
      }
    >
      <Text style={styles.intro}>
        Para registrar tu asistencia con reconocimiento facial necesitamos tu autorización expresa.
        Léela con calma.
      </Text>
      {SECTIONS.map((s) => (
        <Card key={s.title}>
          <Text style={styles.h}>{s.title}</Text>
          <Text style={styles.p}>{s.body}</Text>
        </Card>
      ))}
      <Text style={styles.version}>Versión del texto: {CONSENT_VERSION}</Text>

      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        onPress={() => setChecked((v) => !v)}
        style={styles.checkRow}
      >
        <View style={[styles.box, checked && styles.boxOn]}>
          {checked ? <Text style={styles.tick}>✓</Text> : null}
        </View>
        <Text style={styles.checkText}>
          He leído y acepto el tratamiento de mis datos biométricos para el control de asistencia.
        </Text>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { fontSize: font.body, color: colors.text, lineHeight: 22 },
  h: { fontSize: font.large, fontWeight: '700', color: colors.text },
  p: { fontSize: font.body, color: colors.text, lineHeight: 22 },
  version: { fontSize: font.small, color: colors.textMuted },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: MIN_TOUCH,
    paddingVertical: spacing.sm,
  },
  box: {
    width: 28,
    height: 28,
    borderRadius: radius.sm,
    borderWidth: 2,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOn: { backgroundColor: colors.primary },
  tick: { color: colors.primaryText, fontWeight: '800', fontSize: font.large },
  checkText: { flex: 1, fontSize: font.body, color: colors.text },
});
