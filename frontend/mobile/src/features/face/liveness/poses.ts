// Validación de poses para el enrolamiento (front / left / right). Puro, sin RN.
// `left`/`right` = la persona gira la cabeza hacia SU izquierda/derecha (convención userYaw).

import type { EnrollmentPose } from '@/shared/api/types';

import type { FaceSample } from './challenge';

export const POSES: readonly EnrollmentPose[] = ['front', 'left', 'right'];

export const POSE_LABEL: Record<EnrollmentPose, string> = {
  front: 'De frente',
  left: 'Girado a tu izquierda',
  right: 'Girado a tu derecha',
};

export const POSE_INSTRUCTION: Record<EnrollmentPose, string> = {
  front: 'Mira de frente a la cámara, con el rostro dentro del óvalo',
  left: 'Gira un poco la cabeza hacia tu izquierda (unos 30°)',
  right: 'Gira un poco la cabeza hacia tu derecha (unos 30°)',
};

export const FRONT_MAX_YAW = 10;
export const SIDE_MIN_YAW = 20;
export const SIDE_MAX_YAW = 50;

/** Devuelve `null` si la muestra cumple la pose, o una indicación en español. */
export function poseHint(pose: EnrollmentPose, s: FaceSample): string | null {
  if (s.faces === 0) return 'No vemos tu rostro. Ubícalo dentro del óvalo';
  if (s.faces > 1) return 'Solo debe aparecer una persona frente a la cámara';
  switch (pose) {
    case 'front':
      if (!s.centered) return 'Centra tu rostro dentro del óvalo';
      if (Math.abs(s.yaw) >= FRONT_MAX_YAW) return 'Mira de frente a la cámara';
      return null;
    case 'left':
      if (s.yaw > -SIDE_MIN_YAW) return 'Gira un poco más hacia tu izquierda';
      if (s.yaw < -SIDE_MAX_YAW) return 'Demasiado girado: vuelve un poco hacia el frente';
      return null;
    case 'right':
      if (s.yaw < SIDE_MIN_YAW) return 'Gira un poco más hacia tu derecha';
      if (s.yaw > SIDE_MAX_YAW) return 'Demasiado girado: vuelve un poco hacia el frente';
      return null;
  }
}
