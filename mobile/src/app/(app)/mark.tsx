import NetInfo from '@react-native-community/netinfo';
import { useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { isApiError } from '@/api/client';
import { createAttendance } from '@/api/endpoints';
import type { AttendanceKind, AttendancePayload, AttendanceRecord } from '@/api/types';
import { useAuthStore } from '@/auth/store';
import { CameraPermissionGate } from '@/camera/CameraPermissionGate';
import { FaceCamera, type FaceCameraHandle } from '@/camera/FaceCamera';
import { OvalOverlay } from '@/camera/OvalOverlay';
import { Button } from '@/components/Button';
import { Card, Notice } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { StatusChip, type ChipStatus } from '@/components/StatusChip';
import { checkGeofence } from '@/geo/geofence';
import {
  ensureLocationPermission,
  getGpsFix,
  LocationError,
  type GpsFix,
  type PermissionResult,
} from '@/geo/location';
import {
  LivenessChallenge,
  type ChallengeSnapshot,
  type FaceSample,
} from '@/liveness/challenge';
import { useQueueStore } from '@/offline/store';
import { errorMessage, isoWithOffset, KIND_LABEL, rejectionText } from '@/texts';
import { colors, font, radius, spacing } from '@/theme';

type Outcome =
  | { type: 'server'; record: AttendanceRecord }
  | { type: 'queued'; reason: 'offline' | 'network' }
  | { type: 'error'; message: string };

type Phase =
  | { name: 'permission' }
  | { name: 'permission_denied'; blocked: boolean }
  | { name: 'locating' }
  | { name: 'location_error'; message: string }
  | { name: 'confirm'; fix: GpsFix; warnings: string[] }
  | { name: 'liveness'; fix: GpsFix }
  | { name: 'sending' }
  | { name: 'result'; outcome: Outcome };

function parseKind(v: unknown): AttendanceKind | null {
  return v === 'check_in' || v === 'check_out' ? v : null;
}

export default function MarkScreen() {
  const params = useLocalSearchParams<{ kind?: string }>();
  const employee = useAuthStore((s) => s.employee);
  const enqueue = useQueueStore((s) => s.enqueue);
  const queryClient = useQueryClient();
  const kind: AttendanceKind = parseKind(params.kind) ?? employee?.next_kind ?? 'check_in';

  const [phase, setPhase] = useState<Phase>({ name: 'permission' });

  const close = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['me'] });
    void queryClient.invalidateQueries({ queryKey: ['attendance'] });
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, [queryClient]);

  const site = employee?.site ?? null;

  const locate = useCallback(async () => {
    setPhase({ name: 'locating' });
    try {
      const fix = await getGpsFix();
      const warnings: string[] = [];
      if (fix.mocked) {
        warnings.push(
          'Tu teléfono indica que la ubicación es simulada (GPS falso). Si envías así, la marcación será rechazada.',
        );
      }
      if (site) {
        const g = checkGeofence(site, fix.latitude, fix.longitude, fix.accuracy_m);
        if (!g.within) {
          warnings.push(
            `Pareces estar fuera de tu sede (${site.name}): a unos ${Math.round(g.distance_m)} m y el máximo es ${Math.round(g.allowed_m)} m. Si envías, el servidor podría rechazarla.`,
          );
        }
      }
      if (fix.accuracy_m > 100) {
        warnings.push(
          `La precisión del GPS es baja (±${Math.round(fix.accuracy_m)} m). Si puedes, acércate a una ventana o sal a un lugar abierto.`,
        );
      }
      setPhase(warnings.length > 0 ? { name: 'confirm', fix, warnings } : { name: 'liveness', fix });
    } catch (e) {
      setPhase({
        name: 'location_error',
        message: e instanceof LocationError ? e.message : errorMessage(e),
      });
    }
  }, [site]);

  const afterPermission = useCallback(
    async (perm: PermissionResult) => {
      if (perm !== 'granted') {
        setPhase({ name: 'permission_denied', blocked: perm === 'blocked' });
        return;
      }
      await locate();
    },
    [locate],
  );

  const start = useCallback(() => {
    setPhase({ name: 'permission' });
    void ensureLocationPermission().then(afterPermission);
  }, [afterPermission]);

  useEffect(() => {
    // Solo al abrir el modal (la fase inicial ya es 'permission').
    void ensureLocationPermission().then(afterPermission);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = useCallback(
    async (payload: AttendancePayload) => {
      setPhase({ name: 'sending' });
      const queue = async (reason: 'offline' | 'network'): Promise<void> => {
        try {
          await enqueue(payload);
          setPhase({ name: 'result', outcome: { type: 'queued', reason } });
        } catch (e) {
          setPhase({
            name: 'result',
            outcome: { type: 'error', message: `No se pudo guardar la marcación: ${errorMessage(e)}` },
          });
        }
      };

      const net = await NetInfo.fetch();
      if (net.isConnected === false || net.isInternetReachable === false) {
        await queue('offline');
        return;
      }
      try {
        const record = await createAttendance(payload);
        setPhase({ name: 'result', outcome: { type: 'server', record } });
      } catch (e) {
        if (isApiError(e) && (e.isNetwork || e.status >= 500)) {
          // Sin respuesta útil: se guarda y se reenvía luego (client_uuid evita duplicados).
          await queue('network');
          return;
        }
        if (isApiError(e) && e.code === 'face_not_enrolled') {
          void queryClient.invalidateQueries({ queryKey: ['me'] });
        }
        setPhase({ name: 'result', outcome: { type: 'error', message: errorMessage(e) } });
      }
    },
    [enqueue, queryClient],
  );

  switch (phase.name) {
    case 'permission':
    case 'locating':
      return (
        <Waiting
          text={phase.name === 'permission' ? 'Revisando permisos…' : 'Obteniendo tu ubicación…'}
          onCancel={close}
        />
      );

    case 'permission_denied':
      return (
        <Screen
          title="Permiso de ubicación"
          footer={
            <>
              {phase.blocked ? (
                <Button title="Abrir ajustes" onPress={() => void Linking.openSettings()} />
              ) : (
                <Button title="Permitir ubicación" onPress={start} />
              )}
              <Button title="Cancelar" variant="ghost" onPress={close} />
            </>
          }
        >
          <Text style={styles.p}>
            Para marcar necesitamos tu ubicación en este momento, y así comprobar que estás en tu
            sede. Solo se toma al marcar; no se rastrea tu ubicación en segundo plano.
          </Text>
          {phase.blocked ? (
            <Notice tone="warning" text="El permiso fue negado. Actívalo en Ajustes → Permisos → Ubicación." />
          ) : null}
        </Screen>
      );

    case 'location_error':
      return (
        <Screen
          title="Ubicación no disponible"
          footer={
            <>
              <Button title="Reintentar" onPress={() => void locate()} />
              <Button title="Cancelar" variant="ghost" onPress={close} />
            </>
          }
        >
          <Notice tone="danger" text={phase.message} />
        </Screen>
      );

    case 'confirm':
      return (
        <Screen
          title="Antes de continuar"
          footer={
            <>
              <Button
                title="Continuar de todos modos"
                onPress={() => setPhase({ name: 'liveness', fix: phase.fix })}
              />
              <Button title="Volver a ubicarme" variant="secondary" onPress={() => void locate()} />
              <Button title="Cancelar" variant="ghost" onPress={close} />
            </>
          }
        >
          {phase.warnings.map((w) => (
            <Notice key={w} tone="warning" text={w} />
          ))}
          <Text style={styles.muted}>
            El servidor toma la decisión final y deja registrado el intento.
          </Text>
        </Screen>
      );

    case 'liveness':
      return (
        <LivenessStep
          kind={kind}
          onCancel={close}
          onCaptured={(photoUri, liveness, capturedAt) =>
            void submit({
              client_uuid: Crypto.randomUUID(),
              kind,
              captured_at: capturedAt,
              latitude: phase.fix.latitude,
              longitude: phase.fix.longitude,
              accuracy_m: phase.fix.accuracy_m,
              mocked_location: phase.fix.mocked,
              liveness,
              photo_uri: photoUri,
            })
          }
        />
      );

    case 'sending':
      return <Waiting text="Enviando marcación…" />;

    case 'result':
      return <ResultView kind={kind} outcome={phase.outcome} onDone={close} onRetry={start} />;
  }
}

// -----------------------------------------------------------------------------

function Waiting({ text, onCancel }: { text: string; onCancel?: () => void }) {
  return (
    <SafeAreaView style={styles.center}>
      <ActivityIndicator size="large" color={colors.primary} />
      <Text style={styles.waitText} accessibilityLiveRegion="polite">
        {text}
      </Text>
      {onCancel ? <Button title="Cancelar" variant="ghost" onPress={onCancel} /> : null}
    </SafeAreaView>
  );
}

function LivenessStep({
  kind,
  onCancel,
  onCaptured,
}: {
  kind: AttendanceKind;
  onCancel: () => void;
  onCaptured: (photoUri: string, liveness: ReturnType<LivenessChallenge['result']>, capturedAt: string) => void;
}) {
  const cameraRef = useRef<FaceCameraHandle>(null);
  const [initialChallenge] = useState(() => new LivenessChallenge());
  const challengeRef = useRef(initialChallenge);
  const capturingRef = useRef(false);
  const [snap, setSnap] = useState<ChallengeSnapshot>(() => initialChallenge.snapshot());
  const [captureError, setCaptureError] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const update = useCallback((next: ChallengeSnapshot) => {
    setSnap((prev) =>
      prev.phase === next.phase &&
      prev.instruction === next.instruction &&
      prev.stepIndex === next.stepIndex &&
      Math.ceil((prev.stepRemainingMs ?? 0) / 1000) === Math.ceil((next.stepRemainingMs ?? 0) / 1000)
        ? prev
        : next,
    );
  }, []);

  const capture = useCallback(async () => {
    if (capturingRef.current || !cameraRef.current) return;
    capturingRef.current = true;
    const liveness = challengeRef.current.result();
    try {
      const capturedAt = isoWithOffset(new Date());
      const uri = await cameraRef.current.takePhoto();
      onCaptured(uri, liveness, capturedAt);
    } catch (e) {
      capturingRef.current = false;
      setCaptureError(`No se pudo tomar la foto: ${errorMessage(e)}`);
    }
  }, [onCaptured]);

  const onSample = useCallback(
    (s: FaceSample) => {
      const c = challengeRef.current;
      if (c.isFinished) return;
      const next = c.feed(s, Date.now());
      update(next);
      if (next.phase === 'passed') void capture();
    },
    [update, capture],
  );

  useEffect(() => {
    const id = setInterval(() => {
      const c = challengeRef.current;
      if (!c.isFinished) update(c.tick(Date.now()));
    }, 250);
    return () => clearInterval(id);
  }, [update]);

  function retry() {
    challengeRef.current = new LivenessChallenge();
    capturingRef.current = false;
    setCaptureError(null);
    setSnap(challengeRef.current.snapshot());
  }

  const failed = snap.phase === 'failed';
  const stepNumber = Math.min(snap.stepIndex + 1, snap.steps.length);
  const seconds = snap.stepRemainingMs !== null ? Math.ceil(snap.stepRemainingMs / 1000) : null;

  return (
    <SafeAreaView style={styles.dark}>
      <CameraPermissionGate onCancel={onCancel}>
        <View style={styles.flex}>
          <FaceCamera
            ref={cameraRef}
            active={!failed}
            onSample={onSample}
            onError={(e) => setCameraError(e.message)}
            showDebug={__DEV__}
          />
          <OvalOverlay highlight={snap.phase === 'passed' || snap.phase === 'return_frontal'} />
          <View style={styles.topPanel}>
            <Text style={styles.topTitle}>{KIND_LABEL[kind]} · Verificación</Text>
            {snap.phase === 'step' ? (
              <Text style={styles.progress}>
                Paso {stepNumber} de {snap.steps.length}
                {seconds !== null ? ` · ${seconds} s` : ''}
              </Text>
            ) : null}
          </View>
          <View style={styles.bottomPanel}>
            <Text
              style={[styles.instruction, failed && styles.instructionFail]}
              accessibilityLiveRegion="assertive"
            >
              {snap.phase === 'passed' ? 'Tomando foto…' : snap.instruction}
            </Text>
            {captureError ? <Notice tone="danger" text={captureError} /> : null}
            {cameraError ? <Notice tone="danger" text={cameraError} /> : null}
            {failed || captureError ? <Button title="Intentar de nuevo" onPress={retry} /> : null}
            <Button title="Cancelar" variant="ghost" onPress={onCancel} style={styles.cancelBtn} />
          </View>
        </View>
      </CameraPermissionGate>
    </SafeAreaView>
  );
}

function ResultView({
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
  let tone: 'success' | 'warning' | 'danger' | 'info' = 'info';
  let chip: ChipStatus | null = null;
  let canRetry = false;

  if (outcome.type === 'queued') {
    title = 'Guardada sin conexión';
    body =
      outcome.reason === 'offline'
        ? 'No hay internet. Tu marcación quedó guardada en el teléfono y se enviará automáticamente cuando vuelvas a tener conexión.'
        : 'No pudimos comunicarnos con el servidor. Tu marcación quedó guardada y se reenviará automáticamente.';
    chip = 'queued';
    tone = 'warning';
  } else if (outcome.type === 'error') {
    title = 'No se pudo registrar';
    body = outcome.message;
    tone = 'danger';
    canRetry = true;
  } else {
    const r = outcome.record;
    chip = r.status;
    switch (r.status) {
      case 'verified':
        title = `¡${KIND_LABEL[kind]} registrada!`;
        tone = 'success';
        break;
      case 'pending':
        title = 'Marcación recibida';
        body = 'Estamos verificando tu identidad. Revisa el estado en Historial en unos minutos.';
        tone = 'info';
        break;
      case 'flagged':
        title = 'Registrada con observación';
        body = rejectionText(r.rejection_reason) ?? 'RRHH revisará esta marcación.';
        tone = 'warning';
        break;
      case 'rejected':
        title = 'Marcación rechazada';
        body = rejectionText(r.rejection_reason) ?? 'La marcación no pasó la verificación.';
        tone = 'danger';
        canRetry = true;
        break;
    }
  }

  return (
    <Screen
      footer={
        <>
          {canRetry ? <Button title="Intentar de nuevo" onPress={onRetry} /> : null}
          <Button title="Listo" variant={canRetry ? 'secondary' : 'primary'} onPress={onDone} />
        </>
      }
      contentStyle={styles.resultContent}
    >
      <Card style={styles.resultCard}>
        {chip ? <StatusChip status={chip} /> : null}
        <Text style={[styles.resultTitle, { color: TONE_COLOR[tone] }]} accessibilityRole="header">
          {title}
        </Text>
        {body ? <Text style={styles.p}>{body}</Text> : null}
        {outcome.type === 'server' && outcome.record.distance_m !== null ? (
          <Text style={styles.muted}>
            Distancia a la sede: {Math.round(outcome.record.distance_m)} m
          </Text>
        ) : null}
      </Card>
    </Screen>
  );
}

const TONE_COLOR = {
  success: colors.success,
  warning: colors.warning,
  danger: colors.danger,
  info: colors.info,
} as const;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  dark: { flex: 1, backgroundColor: '#000' },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    backgroundColor: colors.background,
  },
  waitText: { fontSize: font.large, color: colors.text, textAlign: 'center' },
  p: { fontSize: font.body, color: colors.text, lineHeight: 22 },
  muted: { fontSize: font.small, color: colors.textMuted },
  topPanel: { position: 'absolute', top: spacing.md, left: spacing.md, right: spacing.md, alignItems: 'center' },
  topTitle: { color: '#fff', fontSize: font.large, fontWeight: '700' },
  progress: { color: '#fff', fontSize: font.body, marginTop: spacing.xs },
  bottomPanel: { position: 'absolute', bottom: spacing.lg, left: spacing.md, right: spacing.md, gap: spacing.sm },
  instruction: {
    color: '#fff',
    fontSize: font.title,
    fontWeight: '700',
    textAlign: 'center',
    backgroundColor: colors.overlay,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  instructionFail: { color: '#FCA5A5' },
  cancelBtn: { backgroundColor: 'rgba(255,255,255,0.9)' },
  resultContent: { flexGrow: 1, justifyContent: 'center' },
  resultCard: { alignItems: 'flex-start', gap: spacing.md, padding: spacing.lg },
  resultTitle: { fontSize: font.hero, fontWeight: '800' },
});
