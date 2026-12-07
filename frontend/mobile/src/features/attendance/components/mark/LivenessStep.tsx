import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { AttendanceKind } from '@/shared/api/types';
import { CameraPermissionGate } from '@/features/face/camera/CameraPermissionGate';
import { FaceCamera, type FaceCameraHandle } from '@/features/face/camera/FaceCamera';
import { OvalOverlay } from '@/features/face/camera/OvalOverlay';
import {
  LivenessChallenge,
  type ChallengeSnapshot,
  type FaceSample,
  type LivenessStep as ChallengeStep,
} from '@/features/face/liveness/challenge';
import { AppText } from '@/shared/ui/components/AppText';
import { Button } from '@/shared/ui/components/Button';
import { Notice } from '@/shared/ui/components/Card';
import { Icon, type IconName } from '@/shared/ui/components/Icon';
import { IconButton } from '@/shared/ui/components/IconButton';
import { IconTile } from '@/shared/ui/components/IconTile';
import { enterFade } from '@/shared/ui/components/motion';
import { errorMessage, isoWithOffset, KIND_LABEL } from '@/shared/texts';
import { colors, radius, spacing, type Tone } from '@/shared/ui/theme';

/** Icono de cada reto de la prueba de vida (la vista de cámara es espejo). */
const STEP_ICON: Record<ChallengeStep, IconName> = {
  blink: 'eye-outline',
  turn_left: 'arrow-back-outline',
  turn_right: 'arrow-forward-outline',
  smile: 'happy-outline',
};

/** Cámara frontal + prueba de vida; al superarla toma la foto. */
export function LivenessStep({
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

const styles = StyleSheet.create({
  flex: { flex: 1 },
  dark: { flex: 1, backgroundColor: colors.cameraBg },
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
});
