import type { FaceStatus } from '@/shared/api/types';
import type { IconName } from '@/shared/ui/components/Icon';
import type { Tone } from '@/shared/ui/theme';

/** Estado del registro facial → texto, tono e icono (perfil y datos biométricos). */
export const FACE_STATUS_VISUAL: Record<FaceStatus, { label: string; tone: Tone; icon: IconName; text: string }> = {
  approved: {
    label: 'Aprobado',
    tone: 'success',
    icon: 'shield-checkmark-outline',
    text: 'RRHH aprobó tu registro facial. Cada marcación se compara con estas fotos.',
  },
  pending: {
    label: 'En revisión',
    tone: 'warning',
    icon: 'hourglass-outline',
    text: 'RRHH está revisando tus fotos. Podrás marcar cuando las apruebe.',
  },
  rejected: {
    label: 'Rechazado',
    tone: 'danger',
    icon: 'close-circle-outline',
    text: 'RRHH rechazó tus fotos. Debes registrar tu rostro de nuevo.',
  },
  none: {
    label: 'Sin registrar',
    tone: 'neutral',
    icon: 'scan-outline',
    text: 'Aún no registras tu rostro.',
  },
};
