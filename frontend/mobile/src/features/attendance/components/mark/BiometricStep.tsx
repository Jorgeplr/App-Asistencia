import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useRef, useState } from 'react';

import type { AttendanceKind, BiometricResult } from '@/shared/api/types';
import { confirmWithBiometrics, getBiometricAvailability, openBiometricSettings } from '@/features/biometrics/biometrics';
import { BIOMETRIC_FAILURE_TEXT, BiometricError, type BiometricFailure } from '@/features/biometrics/errors';
import { AppText } from '@/shared/ui/components/AppText';
import { Button } from '@/shared/ui/components/Button';
import { Notice } from '@/shared/ui/components/Card';
import { isoWithOffset, KIND_LABEL } from '@/shared/texts';
import type { Tone } from '@/shared/ui/theme';

import { Stage } from './Stage';

type BiometricUi =
  | { state: 'checking' }
  | { state: 'prompting' }
  | { state: 'failed'; failure: BiometricFailure };

/** Confirma la identidad con la huella del celular (el sistema muestra su propio diálogo). */
export function BiometricStep({
  kind,
  distanceText: locationText,
  onCancel,
  onConfirmed,
}: {
  kind: AttendanceKind;
  distanceText: string | null;
  onCancel: () => void;
  onConfirmed: (biometric: BiometricResult, capturedAt: string) => void;
}) {
  const [ui, setUi] = useState<BiometricUi>({ state: 'checking' });
  const [label, setLabel] = useState('huella');
  const busyRef = useRef(false);

  const prompt = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setUi({ state: 'prompting' });
    try {
      const biometric = await confirmWithBiometrics({
        prompt: `Confirma tu ${KIND_LABEL[kind].toLowerCase()}`,
        subtitle: 'Coloca tu dedo en el sensor',
      });
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
      onConfirmed(biometric, isoWithOffset(new Date()));
    } catch (e) {
      busyRef.current = false;
      setUi({ state: 'failed', failure: e instanceof BiometricError ? e.failure : 'unknown' });
    }
  }, [kind, onConfirmed]);

  useEffect(() => {
    // Al entrar: comprobar que hay huella registrada y abrir el diálogo directamente.
    void getBiometricAvailability()
      .then((a) => {
        if (a.state === 'ready') {
          setLabel(a.label);
          void prompt();
        } else {
          if (a.state === 'not_enrolled') setLabel(a.label);
          setUi({ state: 'failed', failure: a.state });
        }
      })
      .catch(() => setUi({ state: 'failed', failure: 'unknown' }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const failure = ui.state === 'failed' ? ui.failure : null;
  const info = failure ? BIOMETRIC_FAILURE_TEXT[failure] : null;
  const blocking = failure === 'not_enrolled' || failure === 'unavailable';
  const softFailure = failure === 'cancelled';

  let title = `Confirma con tu ${label}`;
  let text = `Coloca tu dedo en el sensor para registrar tu ${KIND_LABEL[kind].toLowerCase()}.`;
  let tone: Tone = 'primary';
  if (ui.state === 'checking') {
    title = 'Preparando el sensor…';
  } else if (info && !softFailure) {
    title = info.title;
    text = info.text;
    tone = blocking ? 'warning' : 'danger';
  }

  return (
    <Stage
      icon={failure && !softFailure && !blocking ? 'alert-circle-outline' : 'finger-print-outline'}
      tone={tone}
      title={title}
      text={text}
      busy={ui.state === 'checking'}
      footer={
        <>
          {failure === 'not_enrolled' ? (
            <>
              <Button
                title="Configurar huella"
                icon="settings-outline"
                onPress={() => void openBiometricSettings()}
              />
              <Button
                title="Ya la configuré"
                icon="finger-print-outline"
                variant="secondary"
                onPress={() => void prompt()}
              />
            </>
          ) : failure !== 'unavailable' ? (
            <Button
              title={`Usar ${label}`}
              icon="finger-print-outline"
              size="lg"
              onPress={() => void prompt()}
              loading={ui.state === 'prompting'}
              disabled={ui.state === 'checking'}
            />
          ) : null}
          <Button title="Cancelar" variant="ghost" onPress={onCancel} />
        </>
      }
    >
      {locationText ? (
        <Notice tone={locationText.startsWith('Fuera') ? 'warning' : 'success'} icon="location-outline" text={locationText} />
      ) : null}
      <AppText variant="caption" tone="subtle" align="center">
        Tu huella se valida en este celular y nunca se envía al servidor.
      </AppText>
    </Stage>
  );
}
