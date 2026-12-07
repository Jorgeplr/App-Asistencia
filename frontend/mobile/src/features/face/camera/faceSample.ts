import type { FaceSample } from '@/features/face/liveness/challenge';
import { toUserYaw } from '@/features/face/liveness/yaw';

/** Subconjunto de `Face` (react-native-vision-camera-face-detector) que usamos. */
export interface DetectedFace {
  bounds: { x: number; y: number; width: number; height: number };
  leftEyeOpenProbability?: number;
  rightEyeOpenProbability?: number;
  smilingProbability?: number;
  yawAngle: number;
  frameWidth: number;
  frameHeight: number;
}

/** Tolerancias para considerar el rostro "centrado" (fracción del frame). */
export const CENTER_TOLERANCE_X = 0.17;
export const CENTER_TOLERANCE_Y = 0.2;
/** Ancho mínimo del rostro respecto al frame (más chico = muy lejos). */
export const MIN_FACE_WIDTH_RATIO = 0.2;

export interface SampleDebug {
  rawYaw: number;
  userYaw: number;
}

/**
 * Convierte la salida del detector a la muestra que consume la máquina de liveness.
 * `bounds` llega en coordenadas del frame ya rotado por ML Kit (`frameWidth`×`frameHeight`, autoMode
 * desactivado); el centrado es simétrico, así que el espejado no afecta.
 */
export function toFaceSample(
  faces: readonly DetectedFace[],
  platform: string,
): { sample: FaceSample; debug: SampleDebug | null } {
  const face = faces[0];
  if (faces.length === 0 || !face) {
    return {
      sample: { faces: 0, leftEye: null, rightEye: null, smile: null, yaw: 0, centered: false },
      debug: null,
    };
  }
  const { x, y, width, height } = face.bounds;
  const fw = face.frameWidth > 0 ? face.frameWidth : 1;
  const fh = face.frameHeight > 0 ? face.frameHeight : 1;
  const cx = (x + width / 2) / fw;
  const cy = (y + height / 2) / fh;
  const centered =
    Math.abs(cx - 0.5) <= CENTER_TOLERANCE_X &&
    Math.abs(cy - 0.5) <= CENTER_TOLERANCE_Y &&
    width / fw >= MIN_FACE_WIDTH_RATIO;
  const userYaw = toUserYaw(face.yawAngle, platform);
  return {
    sample: {
      faces: faces.length,
      leftEye: face.leftEyeOpenProbability ?? null,
      rightEye: face.rightEyeOpenProbability ?? null,
      smile: face.smilingProbability ?? null,
      yaw: userYaw,
      centered,
    },
    debug: { rawYaw: face.yawAngle, userYaw },
  };
}
