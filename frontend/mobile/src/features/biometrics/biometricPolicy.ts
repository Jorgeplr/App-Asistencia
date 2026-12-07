import type { IconName } from '@/shared/ui/components/Icon';

/** Política de datos biométricos: la muestran el consentimiento y el perfil. */
export const BIOMETRIC_POLICY: { title: string; body: string; icon: IconName }[] = [
  {
    title: '¿Qué datos usamos?',
    icon: 'images-outline',
    body:
      'Fotografías de tu rostro y una plantilla biométrica (un vector numérico calculado a partir de ellas), ' +
      'la ubicación GPS del momento de cada marcación y el identificador de este celular.',
  },
  {
    title: '¿Para qué?',
    icon: 'finger-print-outline',
    body:
      'Exclusivamente para verificar que eres tú quien registra la entrada y salida de tu jornada, ' +
      'que lo haces en tu sede de trabajo y desde tu propio celular. No se usan para ningún otro fin ' +
      'ni se comparten con terceros.',
  },
  {
    title: '¿Cómo se procesan?',
    icon: 'server-outline',
    body:
      'El reconocimiento facial se hace en los servidores de la empresa, no en el teléfono. ' +
      'La prueba de vida (parpadear, girar, sonreír) se evalúa en tu celular y solo se envía su resultado.',
  },
  {
    title: '¿Cuánto tiempo se conservan?',
    icon: 'time-outline',
    body:
      'Tu plantilla biométrica se conserva mientras mantengas relación laboral con la empresa y se elimina ' +
      'al terminarla o cuando RRHH restablece tu registro facial. Las fotos de marcación se conservan el ' +
      'tiempo que exija la normativa laboral para el control de asistencia.',
  },
  {
    title: 'Tus derechos',
    icon: 'shield-checkmark-outline',
    body:
      'Puedes solicitar a RRHH el acceso, la rectificación o la eliminación de tus datos biométricos, ' +
      'y retirar este consentimiento en cualquier momento. Si lo retiras, RRHH te indicará un método ' +
      'alternativo para registrar tu asistencia.',
  },
];
