import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { isApiError } from '@/shared/api/client';
import { enroll } from '@/shared/api/endpoints';
import type { EnrollmentPose } from '@/shared/api/types';
import { useAuthStore } from '@/features/auth/store';
import { CameraPermissionGate } from '@/features/face/camera/CameraPermissionGate';
import { FaceCamera, type FaceCameraHandle } from '@/features/face/camera/FaceCamera';
import { OvalOverlay } from '@/features/face/camera/OvalOverlay';
import { AppText } from '@/shared/ui/components/AppText';
import { Button } from '@/shared/ui/components/Button';
import { Card, Notice } from '@/shared/ui/components/Card';
import { Icon, type IconName } from '@/shared/ui/components/Icon';
import { IconTile } from '@/shared/ui/components/IconTile';
import { enterFade, enterUp } from '@/shared/ui/components/motion';
import { Screen } from '@/shared/ui/components/Screen';
import { StepIndicator } from '@/shared/ui/components/StepIndicator';
import type { FaceSample } from '@/features/face/liveness/challenge';
import { POSE_INSTRUCTION, POSE_LABEL, POSES, poseHint } from '@/features/face/liveness/poses';
import { errorMessage, POSE_ISSUE_TEXT } from '@/shared/texts';
import { colors, radius, spacing } from '@/shared/ui/theme';

/** Tiempo que la pose debe mantenerse correcta para la captura automática. */
const AUTO_CAPTURE_HOLD_MS = 1_000;

type Mode = 'capture' | 'preview' | 'review';

/** Etiqueta corta para el seguimiento de poses. */
const POSE_SHORT: Record<EnrollmentPose, string> = {
  front: 'Frente',
  left: 'Izquierda',
  right: 'Derecha',
};

/** La vista de cámara es espejo: "tu izquierda" se ve a la izquierda de la pantalla. */
const POSE_ICON: Record<EnrollmentPose, IconName> = {
  front: 'person-outline',
  left: 'arrow-back-outline',
  right: 'arrow-forward-outline',
};

type PoseState = 'done' | 'current' | 'todo';

/** Seguimiento de las 3 fotos: hecha / actual / pendiente (icono + texto + color). */
function PoseTracker({
  current,
  photos,
}: {
  current: EnrollmentPose | null;
  photos: Partial<Record<EnrollmentPose, string>>;
}) {
  return (
    <View style={styles.tracker}>
      {POSES.map((p) => {
        const state: PoseState = p === current ? 'current' : photos[p] ? 'done' : 'todo';
        const stateText = state === 'done' ? 'lista' : state === 'current' ? 'en curso' : 'pendiente';
        return (
          <View
            key={p}
            style={[styles.poseChip, state === 'current' && styles.poseChipCurrent]}
            accessible
            accessibilityLabel={`Foto ${POSE_SHORT[p]}: ${stateText}`}
          >
            <IconTile
              name={state === 'done' ? 'checkmark-outline' : POSE_ICON[p]}
              tone={state === 'done' ? 'success' : state === 'current' ? 'primary' : 'neutral'}
              solid={state === 'current'}
              size="sm"
            />
            <AppText
              variant="caption"
              tone={state === 'todo' ? 'muted' : state === 'done' ? 'success' : 'primary'}
              numberOfLines={1}
            >
              {POSE_SHORT[p]}
            </AppText>
          </View>
        );
      })}
    </View>
  );
}

function issueText(value: unknown): string {
  const codes = Array.isArray(value) ? value : [value];
  return codes
    .map((c) => (typeof c === 'string' ? (POSE_ISSUE_TEXT[c] ?? c) : String(c)))
    .join(' ');
}

export default function EnrollScreen() {
  const setEmployee = useAuthStore((s) => s.setEmployee);
  const queryClient = useQueryClient();
  const cameraRef = useRef<FaceCameraHandle>(null);

  const [poseIndex, setPoseIndex] = useState(0);
  const [mode, setMode] = useState<Mode>('capture');
  const [photos, setPhotos] = useState<Partial<Record<EnrollmentPose, string>>>({});
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [poseErrors, setPoseErrors] = useState<Partial<Record<EnrollmentPose, string>>>({});
  const [cameraError, setCameraError] = useState<string | null>(null);

  const pose = POSES[poseIndex] ?? 'front';
  const okSince = useRef<number | null>(null);
  const capturingRef = useRef(false);

  const capture = useCallback(async () => {
    if (capturingRef.current || !cameraRef.current) return;
    capturingRef.current = true;
    setCapturing(true);
    try {
      const uri = await cameraRef.current.takePhoto();
      setPreviewUri(uri);
      setReady(false);
      setHint(null);
      setMode('preview');
    } catch (e) {
      setCameraError(`No se pudo tomar la foto: ${errorMessage(e)}`);
    } finally {
      capturingRef.current = false;
      setCapturing(false);
      okSince.current = null;
    }
  }, []);

  const onSample = useCallback(
    (s: FaceSample) => {
      if (mode !== 'capture') return;
      const h = poseHint(pose, s);
      setHint((prev) => (prev === h ? prev : h));
      setReady((prev) => (prev === (h === null) ? prev : h === null));
      if (h !== null) {
        okSince.current = null;
        return;
      }
      const now = Date.now();
      if (okSince.current === null) okSince.current = now;
      else if (now - okSince.current >= AUTO_CAPTURE_HOLD_MS) void capture();
    },
    [mode, pose, capture],
  );

  /** Cambia de pose/modo y reinicia el estado de detección. */
  const goTo = useCallback((index: number, nextMode: Mode) => {
    okSince.current = null;
    setReady(false);
    setHint(null);
    setPoseIndex(index);
    setMode(nextMode);
  }, []);

  const upload = useMutation({
    mutationFn: () =>
      enroll({ front: photos.front ?? '', left: photos.left ?? '', right: photos.right ?? '' }),
    onSuccess: (employee) => {
      setEmployee(employee); // face_status = pending → el layout navega a "en revisión"
      void queryClient.invalidateQueries({ queryKey: ['me'] });
    },
    onError: (e) => {
      if (isApiError(e) && e.code === 'enrollment_failed' && e.details) {
        const errs: Partial<Record<EnrollmentPose, string>> = {};
        for (const p of POSES) {
          if (e.details[p] !== undefined) errs[p] = issueText(e.details[p]);
        }
        setPoseErrors(errs);
        const firstBad = POSES.findIndex((p) => errs[p] !== undefined);
        if (firstBad >= 0) {
          setPhotos((prev) => {
            const next = { ...prev };
            for (const p of POSES) if (errs[p] !== undefined) delete next[p];
            return next;
          });
          goTo(firstBad, 'capture');
        }
      } else if (isApiError(e) && e.code === 'already_enrolled') {
        void queryClient.invalidateQueries({ queryKey: ['me'] });
      }
    },
  });

  function acceptPreview() {
    if (!previewUri) return;
    const nextPhotos = { ...photos, [pose]: previewUri };
    setPhotos(nextPhotos);
    setPoseErrors((prev) => {
      const next = { ...prev };
      delete next[pose];
      return next;
    });
    setPreviewUri(null);
    const nextMissing = POSES.findIndex((p) => !nextPhotos[p]);
    if (nextMissing >= 0) goTo(nextMissing, 'capture');
    else goTo(poseIndex, 'review');
  }

  function retake(p: EnrollmentPose) {
    setPreviewUri(null);
    goTo(POSES.indexOf(p), 'capture');
  }

  const cancel = () => (router.canGoBack() ? router.back() : undefined);

  if (mode === 'review') {
    const enrollError =
      upload.error && !(isApiError(upload.error) && upload.error.code === 'enrollment_failed')
        ? errorMessage(upload.error)
        : null;
    return (
      <Screen
        top={<StepIndicator current={2} />}
        overline="Registro facial"
        title="Revisa tus fotos"
        subtitle="Asegúrate de que se vea bien tu rostro en las tres fotos. Toca una para repetirla."
        footer={
          <>
            {enrollError ? <Notice tone="danger" text={enrollError} /> : null}
            <Button
              title="Enviar a RRHH"
              icon="cloud-upload-outline"
              onPress={() => upload.mutate()}
              loading={upload.isPending}
              disabled={POSES.some((p) => !photos[p])}
            />
          </>
        }
      >
        <Animated.View entering={enterUp(0)} style={styles.thumbs}>
          {POSES.map((p) => (
            <Pressable
              key={p}
              style={({ pressed }) => [styles.thumbBox, pressed && styles.pressed]}
              onPress={() => retake(p)}
              accessibilityRole="button"
              accessibilityLabel={`Repetir foto: ${POSE_LABEL[p]}`}
            >
              <View style={styles.thumbFrame}>
                {photos[p] ? <Image source={{ uri: photos[p] }} style={styles.thumb} /> : null}
                <View style={styles.thumbBadge}>
                  <Icon name="checkmark-outline" size="sm" color={colors.onPrimary} />
                </View>
              </View>
              <AppText variant="label" align="center">
                {POSE_SHORT[p]}
              </AppText>
              <View style={styles.retakeRow}>
                <Icon name="refresh-outline" size="sm" color={colors.primary} />
                <AppText variant="caption" tone="primary">
                  Repetir
                </AppText>
              </View>
            </Pressable>
          ))}
        </Animated.View>
        <Notice
          tone="primary"
          icon="people-outline"
          text="RRHH revisará tus fotos antes de que puedas marcar asistencia."
        />
      </Screen>
    );
  }

  if (mode === 'preview' && previewUri) {
    return (
      <Screen
        scroll={false}
        top={<StepIndicator current={2} />}
        footer={
          <View style={styles.row}>
            <Button
              title="Repetir"
              icon="refresh-outline"
              variant="secondary"
              onPress={() => retake(pose)}
              style={styles.flex}
            />
            <Button title="Usar foto" icon="checkmark-outline" onPress={acceptPreview} style={styles.flex} />
          </View>
        }
      >
        <PoseTracker current={pose} photos={photos} />
        <Animated.View entering={enterFade()} style={styles.cameraBox}>
          <Image
            source={{ uri: previewUri }}
            style={styles.preview}
            resizeMode="cover"
            accessibilityLabel={`Foto ${poseIndex + 1} de 3: ${POSE_LABEL[pose]}`}
          />
        </Animated.View>
        <Card>
          <View style={styles.instructionRow}>
            <IconTile name="eye-outline" size="md" />
            <View style={styles.instructionText}>
              <AppText variant="overline" tone="primary">
                Foto {poseIndex + 1} de 3 · {POSE_SHORT[pose]}
              </AppText>
              <AppText variant="bodyStrong">¿Se ve bien tu rostro?</AppText>
              <AppText variant="caption" tone="muted">
                Con buena luz, enfocado y sin lentes oscuros, gorra ni mascarilla.
              </AppText>
            </View>
          </View>
        </Card>
      </Screen>
    );
  }

  return (
    <CameraPermissionGate safeArea onCancel={router.canGoBack() ? cancel : undefined}>
      <Screen
        scroll={false}
        top={<StepIndicator current={2} />}
        footer={
          <>
            <Button
              title="Capturar"
              icon="camera-outline"
              onPress={() => void capture()}
              disabled={!ready}
              loading={capturing}
              accessibilityHint="La foto también se toma sola al mantener la pose un segundo"
            />
            {router.canGoBack() ? <Button title="Cancelar" variant="ghost" onPress={cancel} /> : null}
          </>
        }
      >
        <View style={styles.captureBody}>
          <PoseTracker current={pose} photos={photos} />
          <View style={styles.cameraBox}>
            <FaceCamera
              ref={cameraRef}
              active={mode === 'capture'}
              onSample={onSample}
              onError={(e) => setCameraError(e.message)}
              showDebug={__DEV__}
            />
            <OvalOverlay highlight={ready} />
            <View style={styles.hintWrap} pointerEvents="none">
              <View style={styles.hintPill}>
                <Icon
                  name={ready ? 'checkmark-circle-outline' : 'scan-outline'}
                  size="sm"
                  color={ready ? colors.ringActive : colors.onPrimary}
                />
                <AppText
                  variant="label"
                  tone="onPrimary"
                  accessibilityLiveRegion="polite"
                  style={styles.hintText}
                >
                  {ready ? 'Perfecto, quédate quieto…' : (hint ?? 'Buscando tu rostro…')}
                </AppText>
              </View>
            </View>
          </View>

          {poseErrors[pose] ? (
            <Notice tone="danger" title="Repite esta foto" text={poseErrors[pose]} />
          ) : null}
          {cameraError ? <Notice tone="danger" text={cameraError} /> : null}

          <Card>
            <View style={styles.instructionRow}>
              <IconTile name={POSE_ICON[pose]} tone={ready ? 'success' : 'primary'} size="md" />
              <View style={styles.instructionText}>
                <AppText variant="overline" tone="primary">
                  Foto {poseIndex + 1} de 3 · {POSE_SHORT[pose]}
                </AppText>
                <AppText variant="bodyStrong">{POSE_INSTRUCTION[pose]}</AppText>
              </View>
            </View>
          </Card>
        </View>
      </Screen>
    </CameraPermissionGate>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pressed: { opacity: 0.9, transform: [{ scale: 0.98 }] },
  row: { flexDirection: 'row', gap: spacing.md },
  captureBody: { flex: 1, gap: spacing.md },
  tracker: { flexDirection: 'row', gap: spacing.sm },
  poseChip: {
    flex: 1,
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  poseChipCurrent: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  cameraBox: {
    flex: 1,
    minHeight: 220,
    borderRadius: radius.xl,
    overflow: 'hidden',
    backgroundColor: colors.cameraBg,
  },
  hintWrap: { position: 'absolute', left: 0, right: 0, bottom: spacing.md, alignItems: 'center' },
  hintPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    maxWidth: '90%',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.scrim,
  },
  hintText: { flexShrink: 1 },
  instructionRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  instructionText: { flex: 1, gap: 2 },
  preview: { flex: 1, width: '100%' },
  thumbs: { flexDirection: 'row', gap: spacing.sm },
  thumbBox: { flex: 1, alignItems: 'center', gap: spacing.xs, minHeight: 48 },
  thumbFrame: {
    width: '100%',
    aspectRatio: 3 / 4,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.surfaceMuted,
    borderWidth: 2,
    borderColor: colors.success,
  },
  thumb: { width: '100%', height: '100%' },
  thumbBadge: {
    position: 'absolute',
    top: spacing.xs + 2,
    right: spacing.xs + 2,
    width: 24,
    height: 24,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.success,
  },
  retakeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: 24 },
});
