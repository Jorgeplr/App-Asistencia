import * as Haptics from 'expo-haptics';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import type { AttendanceKind, AttendanceRecord, Punctuality } from '@/shared/api/types';
import { AppText } from '@/shared/ui/components/AppText';
import { Button } from '@/shared/ui/components/Button';
import { Card } from '@/shared/ui/components/Card';
import { Divider } from '@/shared/ui/components/Divider';
import type { IconName } from '@/shared/ui/components/Icon';
import { IconTile } from '@/shared/ui/components/IconTile';
import { InfoRow } from '@/shared/ui/components/InfoRow';
import { enterUp } from '@/shared/ui/components/motion';
import { Screen } from '@/shared/ui/components/Screen';
import { STATUS_VISUAL, StatusChip, type ChipStatus } from '@/shared/ui/components/StatusChip';
import { formatTime, KIND_DONE, KIND_LABEL, punctualityText, rejectionText } from '@/shared/texts';
import { spacing, type Tone } from '@/shared/ui/theme';

import { stageStyles } from './styles';

import { KIND_ICON } from '../../kinds';

const PUNCTUALITY_TONE: Record<Punctuality, Tone> = {
  on_time: 'success',
  late: 'warning',
  lunch_exceeded: 'warning',
  early_leave: 'danger',
  unscheduled: 'neutral',
};

/** Divisor alineado con el texto de las filas (tile sm 32 + gap md). */
const ROW_INSET = 32 + spacing.md;

/** Resultado del envío: aceptada por el servidor, guardada sin conexión o error. */
export type Outcome =
  | { type: 'server'; record: AttendanceRecord }
  | { type: 'queued'; reason: 'offline' | 'network' }
  | { type: 'error'; message: string };

type HapticType = Haptics.NotificationFeedbackType;

export function ResultView({
  kind,
  outcome,
  onDone,
  onRetry,
}: {
  kind: AttendanceKind;
  outcome: Outcome;
  onDone: () => void;
  onRetry: () => void;
}) {
  let title: string;
  let body: string | null = null;
  let tone: Tone;
  let icon: IconName;
  let chip: ChipStatus | null = null;
  let canRetry = false;
  let haptic: HapticType;

  if (outcome.type === 'queued') {
    title = 'Guardada sin conexión';
    body =
      outcome.reason === 'offline'
        ? 'No hay internet. Tu marcación quedó guardada en el teléfono y se enviará automáticamente cuando vuelvas a tener conexión.'
        : 'No pudimos comunicarnos con el servidor. Tu marcación quedó guardada y se reenviará automáticamente.';
    chip = 'queued';
    tone = 'neutral';
    icon = 'cloud-upload-outline';
    haptic = Haptics.NotificationFeedbackType.Warning;
  } else if (outcome.type === 'error') {
    title = 'No se pudo registrar';
    body = outcome.message;
    tone = 'danger';
    icon = 'alert-circle-outline';
    canRetry = true;
    haptic = Haptics.NotificationFeedbackType.Error;
  } else {
    const r = outcome.record;
    chip = r.status;
    tone = STATUS_VISUAL[r.status].tone;
    icon = STATUS_VISUAL[r.status].icon;
    switch (r.status) {
      case 'verified':
        title = KIND_DONE[kind];
        haptic = Haptics.NotificationFeedbackType.Success;
        break;
      case 'pending':
        title = 'Marcación recibida';
        body = 'Estamos verificando tu identidad. Revisa el estado en Historial en unos minutos.';
        haptic = Haptics.NotificationFeedbackType.Success;
        break;
      case 'flagged':
        title = 'Registrada con observación';
        body = rejectionText(r.rejection_reason) ?? 'RRHH revisará esta marcación.';
        haptic = Haptics.NotificationFeedbackType.Warning;
        break;
      case 'rejected':
        title = 'Marcación rechazada';
        body = rejectionText(r.rejection_reason) ?? 'La marcación no pasó la verificación.';
        canRetry = true;
        haptic = Haptics.NotificationFeedbackType.Error;
        break;
    }
  }

  useEffect(() => {
    void Haptics.notificationAsync(haptic).catch(() => undefined);
  }, [haptic]);

  const record = outcome.type === 'server' ? outcome.record : null;

  return (
    <Screen
      footer={
        <>
          {canRetry ? <Button title="Intentar de nuevo" icon="refresh-outline" onPress={onRetry} /> : null}
          <Button
            title="Listo"
            icon={canRetry ? undefined : 'checkmark-outline'}
            variant={canRetry ? 'secondary' : 'primary'}
            onPress={onDone}
          />
        </>
      }
      contentStyle={styles.stageContent}
    >
      <Animated.View entering={enterUp(0)} style={styles.stageHead} accessibilityLiveRegion="polite">
        <IconTile name={icon} tone={tone} size="xl" />
        <View style={styles.stageText}>
          <AppText variant="title" align="center">
            {title}
          </AppText>
          {body ? (
            <AppText variant="body" tone="muted" align="center">
              {body}
            </AppText>
          ) : null}
        </View>
        {chip ? <StatusChip status={chip} /> : null}
      </Animated.View>

      {outcome.type !== 'error' ? (
        <Animated.View entering={enterUp(1)}>
          <Card style={styles.details}>
            <InfoRow icon={KIND_ICON[kind]} label="Tipo" value={KIND_LABEL[kind]} />
            {record ? (
              <>
                <Divider inset={ROW_INSET} />
                <InfoRow icon="time-outline" label="Hora" value={formatTime(record.captured_at)} />
                {punctualityText(record) ? (
                  <>
                    <Divider inset={ROW_INSET} />
                    <InfoRow
                      icon={record.punctuality === 'on_time' ? 'checkmark-circle-outline' : 'alarm-outline'}
                      tone={PUNCTUALITY_TONE[record.punctuality ?? 'unscheduled']}
                      label="Horario"
                      value={punctualityText(record)!}
                    />
                  </>
                ) : null}
                {record.verification_method === 'fingerprint' ? (
                  <>
                    <Divider inset={ROW_INSET} />
                    <InfoRow icon="finger-print-outline" tone="success" label="Identidad" value="Confirmada con huella" />
                  </>
                ) : null}
                {record.distance_m !== null ? (
                  <>
                    <Divider inset={ROW_INSET} />
                    <InfoRow
                      icon="location-outline"
                      label="Distancia a la sede"
                      value={`${Math.round(record.distance_m)} m`}
                    />
                  </>
                ) : null}
                {record.match_score !== null ? (
                  <>
                    <Divider inset={ROW_INSET} />
                    <InfoRow
                      icon="scan-outline"
                      label="Coincidencia facial"
                      value={`${Math.round(record.match_score * 100)} %`}
                    />
                  </>
                ) : null}
                <Divider inset={ROW_INSET} />
                <InfoRow
                  icon={record.offline ? 'cloud-offline-outline' : 'cloud-done-outline'}
                  tone="neutral"
                  label="Modo offline"
                  value={record.offline ? 'Sí' : 'No'}
                />
              </>
            ) : (
              <>
                <Divider inset={ROW_INSET} />
                <InfoRow
                  icon="cloud-offline-outline"
                  tone="neutral"
                  label="Modo offline"
                  value="Sí · se enviará al reconectar"
                />
              </>
            )}
          </Card>
        </Animated.View>
      ) : null}
    </Screen>
  );
}

const styles = {
  ...stageStyles,
  ...StyleSheet.create({
    details: { gap: 0, paddingVertical: spacing.xs },
  }),
};
