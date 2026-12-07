import NetInfo from '@react-native-community/netinfo';
import { useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Linking, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { isApiError } from '@/shared/api/client';
import { createAttendance } from '@/shared/api/endpoints';
import type { AttendanceKind, AttendancePayload, AttendanceRecord, BiometricResult, Site } from '@/shared/api/types';
import { useAuthStore } from '@/features/auth/store';
import { confirmWithBiometrics, getBiometricAvailability, openBiometricSettings } from '@/features/biometrics/biometrics';
import { BIOMETRIC_FAILURE_TEXT, BiometricError, type BiometricFailure } from '@/features/biometrics/errors';
import { CameraPermissionGate } from '@/features/face/camera/CameraPermissionGate';
import { FaceCamera, type FaceCameraHandle } from '@/features/face/camera/FaceCamera';
import { OvalOverlay } from '@/features/face/camera/OvalOverlay';
import { AppText } from '@/shared/ui/components/AppText';
import { Button } from '@/shared/ui/components/Button';
import { Card, Notice } from '@/shared/ui/components/Card';
import { Divider } from '@/shared/ui/components/Divider';
import { Icon, type IconName } from '@/shared/ui/components/Icon';
import { IconButton } from '@/shared/ui/components/IconButton';
import { IconTile } from '@/shared/ui/components/IconTile';
import { InfoRow } from '@/shared/ui/components/InfoRow';
import { enterFade, enterUp } from '@/shared/ui/components/motion';
import { Screen } from '@/shared/ui/components/Screen';
import { STATUS_VISUAL, StatusChip, type ChipStatus } from '@/shared/ui/components/StatusChip';
import { checkGeofence } from '@/features/location/geofence';
import {
  ensureLocationPermission,
  getGpsFix,
  LocationError,
  type GpsFix,
  type PermissionResult,
} from '@/features/location/location';
import { SiteMap } from '@/features/location/SiteMap';
import {
  LivenessChallenge,
  type ChallengeSnapshot,
  type FaceSample,
  type LivenessStep as ChallengeStep,
} from '@/features/face/liveness/challenge';
import { useQueueStore } from '@/features/attendance/offline/store';
import { errorMessage, formatTime, isoWithOffset, KIND_LABEL, rejectionText } from '@/shared/texts';
import { colors, radius, spacing, type Tone } from '@/shared/ui/theme';

const KIND_ICON: Record<AttendanceKind, IconName> = {
  check_in: 'log-in-outline',
  check_out: 'log-out-outline',
};

/** Icono de cada reto de la prueba de vida (la vista de cámara es espejo). */
const STEP_ICON: Record<ChallengeStep, IconName> = {
  blink: 'eye-outline',
  turn_left: 'arrow-back-outline',
  turn_right: 'arrow-forward-outline',
  smile: 'happy-outline',
};

/** Divisor alineado con el texto de las filas (tile sm 32 + gap md). */
const ROW_INSET = 32 + spacing.md;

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
  | { name: 'biometric'; fix: GpsFix }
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
  const method = employee?.attendance_method ?? 'face';
  /** Paso de identidad tras ubicar: huella del celular o cámara + prueba de vida. */
  const identityPhase = useCallback(
    (fix: GpsFix): Phase => (method === 'fingerprint' ? { name: 'biometric', fix } : { name: 'liveness', fix }),
    [method],
  );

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
      setPhase(warnings.length > 0 ? { name: 'confirm', fix, warnings } : identityPhase(fix));
    } catch (e) {
      setPhase({
        name: 'location_error',
        message: e instanceof LocationError ? e.message : errorMessage(e),
      });
    }
  }, [site, identityPhase]);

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
      return phase.name === 'permission' ? (
        <Waiting
          icon="location-outline"
          text="Revisando permisos…"
          caption="Necesitamos tu ubicación solo en el momento de marcar."
          onCancel={close}
        />
      ) : (
        <Waiting
          icon="locate-outline"
          text="Obteniendo tu ubicación…"
          caption="Comprobamos que estás en tu sede de trabajo."
          onCancel={close}
        />
      );

    case 'permission_denied':
      return (
        <Stage
          icon="location-outline"
          tone="warning"
          title="Permiso de ubicación"
          text="Para marcar necesitamos tu ubicación en este momento, y así comprobar que estás en tu sede. Solo se toma al marcar; no se rastrea tu ubicación en segundo plano."
          footer={
            <>
              {phase.blocked ? (
                <Button
                  title="Abrir ajustes"
                  icon="settings-outline"
                  onPress={() => void Linking.openSettings()}
                />
              ) : (
                <Button title="Permitir ubicación" icon="location-outline" onPress={start} />
              )}
              <Button title="Cancelar" variant="ghost" onPress={close} />
            </>
          }
        >
          {phase.blocked ? (
            <Notice tone="warning" text="El permiso fue negado. Actívalo en Ajustes → Permisos → Ubicación." />
          ) : null}
        </Stage>
      );

    case 'location_error':
      return (
        <Stage
          icon="location-outline"
          tone="danger"
          title="Ubicación no disponible"
          text={phase.message}
          footer={
            <>
              <Button title="Reintentar" icon="refresh-outline" onPress={() => void locate()} />
              <Button title="Cancelar" variant="ghost" onPress={close} />
            </>
          }
        />
      );

    case 'confirm':
      return (
        <Stage
          icon="warning-outline"
          tone="warning"
          title="Antes de continuar"
          text="Revisa estos avisos sobre tu ubicación."
          footer={
            <>
              <Button
                title="Continuar de todos modos"
                icon="arrow-forward-outline"
                onPress={() => setPhase(identityPhase(phase.fix))}
              />
              <Button
                title="Volver a ubicarme"
                icon="locate-outline"
                variant="secondary"
                onPress={() => void locate()}
              />
              <Button title="Cancelar" variant="ghost" onPress={close} />
            </>
          }
        >
          {site ? (
            <SiteMap site={site} position={phase.fix} />
          ) : null}
          {phase.warnings.map((w) => (
            <Notice key={w} tone="warning" text={w} />
          ))}
          <AppText variant="caption" tone="muted" align="center">
            El servidor toma la decisión final y deja registrado el intento.
          </AppText>
        </Stage>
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
              method: 'face',
              liveness,
              biometric: null,
              photo_uri: photoUri,
            })
          }
        />
      );

    case 'biometric':
      return (
        <BiometricStep
          kind={kind}
          distanceText={site ? distanceText(site, phase.fix) : null}
          onCancel={close}
          onConfirmed={(biometric, capturedAt) =>
            void submit({
              client_uuid: Crypto.randomUUID(),
              kind,
              captured_at: capturedAt,
              latitude: phase.fix.latitude,
              longitude: phase.fix.longitude,
              accuracy_m: phase.fix.accuracy_m,
              mocked_location: phase.fix.mocked,
              method: 'fingerprint',
              liveness: null,
              biometric,
              photo_uri: null,
            })
          }
        />
      );

    case 'sending':
      return (
        <Waiting
          icon="cloud-upload-outline"
          text="Enviando marcación…"
          caption="No cierres la app; tomará unos segundos."
        />
      );

    case 'result':
      return <ResultView kind={kind} outcome={phase.outcome} onDone={close} onRetry={start} />;
  }
}

// -----------------------------------------------------------------------------

/** Layout centrado común a las etapas sin cámara: IconTile + título + texto + acciones abajo. */
function Stage({
  icon,
  tone = 'primary',
  title,
  text,
  busy = false,
  footer,
  children,
}: {
  icon: IconName;
  tone?: Tone;
  title: string;
  text?: string;
  busy?: boolean;
  footer?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Screen footer={footer} contentStyle={styles.stageContent}>
      <Animated.View entering={enterUp()} style={styles.stageHead} accessibilityLiveRegion="polite">
        <IconTile name={icon} tone={tone} size="xl" />
        <View style={styles.stageText}>
          <AppText variant="headline" align="center">
            {title}
          </AppText>
          {text ? (
            <AppText variant="body" tone="muted" align="center">
              {text}
            </AppText>
          ) : null}
        </View>
        {busy ? <ActivityIndicator size="large" color={colors.primary} /> : null}
      </Animated.View>
      {children}
    </Screen>
  );
}

function Waiting({
  icon,
  text,
  caption,
  onCancel,
}: {
  icon: IconName;
  text: string;
  caption?: string;
  onCancel?: () => void;
}) {
  return (
    <Stage
      icon={icon}
      title={text}
      text={caption}
      busy
      footer={onCancel ? <Button title="Cancelar" variant="ghost" onPress={onCancel} /> : undefined}
    />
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

  let challengeIcon: IconName = 'scan-outline';
  let challengeTone: Tone = 'primary';
  let overline = 'Prepárate';
  if (snap.phase === 'step' && snap.currentStep) {
    challengeIcon = STEP_ICON[snap.currentStep];
    overline = `Paso ${stepNumber} de ${snap.steps.length}`;
  } else if (snap.phase === 'return_frontal') {
    challengeIcon = 'person-outline';
    overline = 'Último paso';
  } else if (snap.phase === 'passed') {
    challengeIcon = 'camera-outline';
    challengeTone = 'success';
    overline = 'Verificación superada';
  } else if (failed) {
    challengeIcon = 'alert-circle-outline';
    challengeTone = 'danger';
    overline = 'Verificación no superada';
  }

  return (
    <CameraPermissionGate safeArea onCancel={onCancel}>
      <View style={styles.dark}>
        <StatusBar style="light" />
        <View style={styles.flex}>
          <FaceCamera
            ref={cameraRef}
            active={!failed}
            onSample={onSample}
            onError={(e) => setCameraError(e.message)}
            showDebug={__DEV__}
          />
          <OvalOverlay highlight={snap.phase === 'passed' || snap.phase === 'return_frontal'} />
          <SafeAreaView edges={['top']} style={styles.topBar}>
            <IconButton icon="close-outline" variant="onDark" accessibilityLabel="Cancelar marcación" onPress={onCancel} />
            <View style={styles.topText}>
              <AppText variant="overline" tone="onPrimaryMuted" align="center">
                Verificación facial
              </AppText>
              <AppText variant="label" tone="onPrimary" align="center">
                {KIND_LABEL[kind]}
              </AppText>
            </View>
            <View style={styles.topSpacer} />
          </SafeAreaView>
        </View>

        <SafeAreaView edges={['bottom']} style={styles.panel}>
          <View style={styles.challengeRow}>
            <Animated.View key={challengeIcon} entering={enterFade()}>
              <IconTile name={challengeIcon} tone={challengeTone} size="lg" />
            </Animated.View>
            <View style={styles.challengeText}>
              <AppText variant="overline" tone={failed ? 'danger' : 'primary'}>
                {overline}
              </AppText>
              <AppText
                variant="headline"
                tone={failed ? 'danger' : 'default'}
                accessibilityRole="text"
                accessibilityLiveRegion="assertive"
              >
                {snap.phase === 'passed' ? 'Tomando foto…' : snap.instruction}
              </AppText>
            </View>
            {snap.phase === 'step' && seconds !== null ? (
              <View style={styles.countdown} accessible accessibilityLabel={`Quedan ${seconds} segundos`}>
                <Icon name="timer-outline" size="sm" color={colors.primary} />
                <AppText variant="label" tone="primary" style={styles.tabular}>
                  {seconds} s
                </AppText>
              </View>
            ) : null}
          </View>

          {snap.steps.length > 0 ? (
            <View
              style={styles.dots}
              accessible
              accessibilityRole="progressbar"
              accessibilityLabel={`Paso ${stepNumber} de ${snap.steps.length}`}
              accessibilityValue={{ min: 0, max: snap.steps.length, now: Math.min(snap.stepIndex, snap.steps.length) }}
            >
              {snap.steps.map((s, i) => {
                const done = i < snap.stepIndex || snap.phase === 'passed';
                const current = i === snap.stepIndex && snap.phase === 'step';
                return (
                  <View
                    key={s}
                    style={[
                      styles.dot,
                      current && styles.dotCurrent,
                      { backgroundColor: done ? colors.success : current ? colors.primary : colors.border },
                    ]}
                  />
                );
              })}
            </View>
          ) : null}

          {captureError ? <Notice tone="danger" text={captureError} /> : null}
          {cameraError ? <Notice tone="danger" text={cameraError} /> : null}
          {failed || captureError ? (
            <Button title="Intentar de nuevo" icon="refresh-outline" onPress={retry} />
          ) : null}
        </SafeAreaView>
      </View>
    </CameraPermissionGate>
  );
}

function distanceText(site: Site, fix: GpsFix): string {
  const g = checkGeofence(site, fix.latitude, fix.longitude, fix.accuracy_m);
  return g.within
    ? `Ubicación confirmada · a ${Math.round(g.distance_m)} m de ${site.name}`
    : `Fuera de tu sede · a ${Math.round(g.distance_m)} m de ${site.name}`;
}

type BiometricUi =
  | { state: 'checking' }
  | { state: 'prompting' }
  | { state: 'failed'; failure: BiometricFailure };

/** Confirma la identidad con la huella del celular (el sistema muestra su propio diálogo). */
function BiometricStep({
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

type HapticType = Haptics.NotificationFeedbackType;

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
        title = `¡${KIND_LABEL[kind]} registrada!`;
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

const styles = StyleSheet.create({
  flex: { flex: 1 },
  dark: { flex: 1, backgroundColor: colors.cameraBg },
  stageContent: { flexGrow: 1, justifyContent: 'center' },
  stageHead: { alignItems: 'center', gap: spacing.md },
  stageText: { gap: spacing.xs, alignItems: 'center' },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
  },
  topText: { flex: 1, gap: 2, paddingTop: spacing.sm },
  topSpacer: { width: 48 },
  panel: {
    marginTop: -radius.xl,
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
    gap: spacing.md,
  },
  challengeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  challengeText: { flex: 1, gap: 2 },
  countdown: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
  },
  tabular: { fontVariant: ['tabular-nums'] },
  dots: { flexDirection: 'row', gap: spacing.xs + 2, alignItems: 'center' },
  dot: { width: 8, height: 8, borderRadius: radius.pill },
  dotCurrent: { width: 24 },
  details: { gap: 0, paddingVertical: spacing.xs },
});
