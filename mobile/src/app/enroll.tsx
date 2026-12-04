import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { isApiError } from '@/api/client';
import { enroll } from '@/api/endpoints';
import type { EnrollmentPose } from '@/api/types';
import { useAuthStore } from '@/auth/store';
import { CameraPermissionGate } from '@/camera/CameraPermissionGate';
import { FaceCamera, type FaceCameraHandle } from '@/camera/FaceCamera';
import { OvalOverlay } from '@/camera/OvalOverlay';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Card';
import { Screen } from '@/components/Screen';
import type { FaceSample } from '@/liveness/challenge';
import { POSE_INSTRUCTION, POSE_LABEL, POSES, poseHint } from '@/liveness/poses';
import { errorMessage, POSE_ISSUE_TEXT } from '@/texts';
import { colors, font, radius, spacing } from '@/theme';

/** Tiempo que la pose debe mantenerse correcta para la captura automática. */
const AUTO_CAPTURE_HOLD_MS = 1_000;

type Mode = 'capture' | 'preview' | 'review';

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
        title="Revisa tus fotos"
        footer={
          <>
            {enrollError ? <Notice tone="danger" text={enrollError} /> : null}
            <Button
              title="Enviar a RRHH"
              onPress={() => upload.mutate()}
              loading={upload.isPending}
              disabled={POSES.some((p) => !photos[p])}
            />
          </>
        }
      >
        <Text style={styles.p}>
          Asegúrate de que se vea bien tu rostro en las tres fotos. Toca una para repetirla.
        </Text>
        <View style={styles.thumbs}>
          {POSES.map((p) => (
            <Pressable
              key={p}
              style={styles.thumbBox}
              onPress={() => retake(p)}
              accessibilityRole="button"
              accessibilityLabel={`Repetir foto: ${POSE_LABEL[p]}`}
            >
              {photos[p] ? <Image source={{ uri: photos[p] }} style={styles.thumb} /> : null}
              <Text style={styles.thumbLabel}>{POSE_LABEL[p]}</Text>
              <Text style={styles.retake}>Repetir</Text>
            </Pressable>
          ))}
        </View>
      </Screen>
    );
  }

  if (mode === 'preview' && previewUri) {
    return (
      <SafeAreaView style={styles.dark}>
        <Text style={styles.stepTitle}>
          Foto {poseIndex + 1} de 3 · {POSE_LABEL[pose]}
        </Text>
        <Image source={{ uri: previewUri }} style={styles.preview} resizeMode="contain" />
        <View style={styles.row}>
          <Button title="Repetir" variant="secondary" onPress={() => retake(pose)} style={styles.flex} />
          <Button title="Usar foto" onPress={acceptPreview} style={styles.flex} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.dark}>
      <CameraPermissionGate onCancel={router.canGoBack() ? cancel : undefined}>
        <View style={styles.flex}>
          <FaceCamera
            ref={cameraRef}
            active={mode === 'capture'}
            onSample={onSample}
            onError={(e) => setCameraError(e.message)}
            showDebug={__DEV__}
          />
          <OvalOverlay highlight={ready} />
          <View style={styles.topPanel}>
            <Text style={styles.stepTitle}>
              Foto {poseIndex + 1} de 3 · {POSE_LABEL[pose]}
            </Text>
            <Text style={styles.instruction}>{POSE_INSTRUCTION[pose]}</Text>
            {poseErrors[pose] ? <Notice tone="danger" text={`Repite esta foto: ${poseErrors[pose]}`} /> : null}
          </View>
          <View style={styles.bottomPanel}>
            <Text style={styles.hint} accessibilityLiveRegion="polite">
              {ready ? 'Perfecto, quédate quieto…' : (hint ?? 'Buscando tu rostro…')}
            </Text>
            {cameraError ? <Notice tone="danger" text={cameraError} /> : null}
            <Button
              title="Capturar"
              onPress={() => void capture()}
              disabled={!ready}
              loading={capturing}
            />
            {router.canGoBack() ? <Button title="Cancelar" variant="ghost" onPress={cancel} /> : null}
          </View>
        </View>
      </CameraPermissionGate>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  dark: { flex: 1, backgroundColor: '#000' },
  p: { fontSize: font.body, color: colors.text, lineHeight: 22 },
  topPanel: { position: 'absolute', top: spacing.md, left: spacing.md, right: spacing.md, gap: spacing.sm },
  bottomPanel: {
    position: 'absolute',
    bottom: spacing.lg,
    left: spacing.md,
    right: spacing.md,
    gap: spacing.sm,
  },
  stepTitle: { color: '#fff', fontSize: font.large, fontWeight: '700', textAlign: 'center', padding: spacing.sm },
  instruction: { color: '#fff', fontSize: font.title, fontWeight: '600', textAlign: 'center' },
  hint: {
    color: '#fff',
    fontSize: font.large,
    textAlign: 'center',
    backgroundColor: colors.overlay,
    borderRadius: radius.md,
    padding: spacing.sm,
  },
  preview: { flex: 1, margin: spacing.md, borderRadius: radius.md },
  row: { flexDirection: 'row', gap: spacing.md, padding: spacing.md },
  thumbs: { flexDirection: 'row', gap: spacing.sm },
  thumbBox: { flex: 1, alignItems: 'center', gap: spacing.xs, minHeight: 48 },
  thumb: { width: '100%', aspectRatio: 3 / 4, borderRadius: radius.sm, backgroundColor: colors.neutralBg },
  thumbLabel: { fontSize: font.small, color: colors.text, textAlign: 'center' },
  retake: { fontSize: font.small, color: colors.primary, fontWeight: '700' },
});
