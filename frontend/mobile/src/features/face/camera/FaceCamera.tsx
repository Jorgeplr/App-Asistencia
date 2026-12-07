import { useIsFocused } from 'expo-router';
import {
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type Ref,
} from 'react';
import { AppState, Platform, StyleSheet, View } from 'react-native';
import {
  Camera,
  CommonResolutions,
  useCameraDevice,
  usePhotoOutput,
} from 'react-native-vision-camera';
import { createFaceDetectorOutput, type Face } from 'react-native-vision-camera-face-detector';

import { AppText } from '@/shared/ui/components/AppText';
import { EmptyState } from '@/shared/ui/components/EmptyState';
import type { FaceSample } from '@/features/face/liveness/challenge';
import { colors, radius, spacing } from '@/shared/ui/theme';

import { toFaceSample, type SampleDebug } from './faceSample';
import { preparePhoto, toFileUri } from './photo';

export interface FaceCameraHandle {
  /** Toma la foto, la redimensiona (1024 px, JPEG 0.8) y devuelve su URI `file://`. */
  takePhoto(): Promise<string>;
}

interface Props {
  ref?: Ref<FaceCameraHandle>;
  /** Pausa la cámara (además se pausa sola en segundo plano / pantalla sin foco). */
  active?: boolean;
  onSample: (sample: FaceSample, debug: SampleDebug | null) => void;
  onError?: (error: Error) => void;
  /** Muestra yaw crudo/normalizado (solo builds de desarrollo). */
  showDebug?: boolean;
}

function useAppActive(): boolean {
  const [active, setActive] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setActive(s === 'active'));
    return () => sub.remove();
  }, []);
  return active;
}

/**
 * Cámara frontal con detección de rostros en vivo (ML Kit) + salida de foto.
 *
 * Cableado (VisionCamera v5 + face-detector v2, ambos Nitro Modules):
 * - La detección usa la *CameraOutput* nativa del detector (`createFaceDetectorOutput`), que entrega
 *   las caras al hilo JS vía callback Nitro: no hace falta escribir frame processors/worklets.
 * - Creamos la output una sola vez (useMemo []) con callbacks estables por ref, porque el hook
 *   `useFaceDetectorOutput` de la librería recrea la output en cada render.
 */
export function FaceCamera({ ref, active = true, onSample, onError, showDebug = false }: Props) {
  const device = useCameraDevice('front');
  const focused = useIsFocused();
  const appActive = useAppActive();
  const [debug, setDebug] = useState<SampleDebug | null>(null);

  // Callbacks "siempre actuales" para la output nativa (que se crea una sola vez).
  const onSampleRef = useRef(onSample);
  const onErrorRef = useRef(onError);
  const showDebugRef = useRef(showDebug);
  useLayoutEffect(() => {
    onSampleRef.current = onSample;
    onErrorRef.current = onError;
    showDebugRef.current = showDebug;
  });

  const faceOutput = useMemo(
    () =>
      // Los refs solo se leen dentro de los callbacks nativos, nunca durante el render.
      // eslint-disable-next-line react-hooks/refs
      createFaceDetectorOutput({
        performanceMode: 'fast',
        runClassifications: true,
        runLandmarks: false,
        runContours: false,
        trackingEnabled: false,
        minFaceSize: 0.15,
        cameraFacing: 'front',
        autoMode: false,
        outputResolution: 'preview',
        onFacesDetected: (faces: Face[]) => {
          const { sample, debug: d } = toFaceSample(faces, Platform.OS);
          if (showDebugRef.current) setDebug(d);
          onSampleRef.current(sample, d);
        },
        onError: (error: Error) => onErrorRef.current?.(error),
      }),
    [],
  );

  const photoOutput = usePhotoOutput({
    targetResolution: CommonResolutions.FHD_4_3,
    containerFormat: 'jpeg',
    quality: 0.9,
    qualityPrioritization: 'speed',
  });

  useImperativeHandle(
    ref,
    () => ({
      async takePhoto() {
        const file = await photoOutput.capturePhotoToFile(
          { flashMode: 'off', enableShutterSound: false },
          {},
        );
        return preparePhoto(toFileUri(file.filePath));
      },
    }),
    [photoOutput],
  );

  if (!device) {
    return (
      <View style={[StyleSheet.absoluteFill, styles.center]}>
        <EmptyState
          icon="camera-reverse-outline"
          tone="neutral"
          title="Cámara no disponible"
          text="No se encontró una cámara frontal en este dispositivo."
        />
      </View>
    );
  }

  return (
    <View style={StyleSheet.absoluteFill}>
      <Camera
        style={StyleSheet.absoluteFill}
        device={device}
        isActive={active && focused && appActive}
        outputs={[faceOutput, photoOutput]}
        mirrorMode="auto"
        resizeMode="cover"
        onError={(e) => onError?.(e)}
      />
      {showDebug && debug ? (
        <AppText variant="caption" tone="onPrimary" style={styles.debug}>
          yaw ML Kit {debug.rawYaw.toFixed(1)}° · userYaw {debug.userYaw.toFixed(1)}° (+ = derecha)
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  debug: {
    position: 'absolute',
    top: spacing.md,
    alignSelf: 'center',
    backgroundColor: colors.scrim,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
    overflow: 'hidden',
  },
});
