import type { AttendanceMethod } from '@/shared/api/types';
import type { AccordionItem } from '@/shared/ui/components/Accordion';

const FINGERPRINT_FAQ: AccordionItem[] = [
  {
    icon: 'finger-print-outline',
    title: '¿Por qué me pide la huella?',
    body:
      'Confirma que eres tú quien marca desde tu celular vinculado. La huella la valida el propio teléfono: ' +
      'nunca se envía ni se guarda en el servidor de la empresa.',
  },
  {
    icon: 'hand-left-outline',
    title: 'No reconoce mi huella',
    body:
      'Limpia y seca el dedo y el sensor, y apoya el dedo completo. Si se bloquea por muchos intentos, ' +
      'desbloquea el celular con tu PIN y vuelve a intentar. También puedes registrar otro dedo en los ajustes del teléfono.',
  },
  {
    icon: 'settings-outline',
    title: 'Me dice que configure mi huella',
    body:
      'Tu celular necesita al menos una huella registrada (en Ajustes › Seguridad). ' +
      'Registra solo tus propias huellas: cualquiera con una huella guardada en este celular podría marcar por ti.',
  },
];

const FACE_FAQ: AccordionItem = {
  icon: 'happy-outline',
  title: '¿Por qué me pide parpadear, girar o sonreír?',
  body:
    'Es la prueba de vida: confirma que hay una persona real frente a la cámara y no una foto o un video. ' +
    'Hazlo con buena luz, sin gorra ni lentes oscuros, y con el rostro dentro del óvalo.',
};

const COMMON_FAQ: AccordionItem[] = [
  {
    icon: 'cloud-offline-outline',
    title: '¿Puedo marcar sin internet?',
    body:
      'Sí. La marcación se guarda en el celular con la hora real y se envía sola cuando vuelva la conexión. ' +
      'Mientras tanto la verás como "Por enviar" en Historial. No borres la app ni cierres sesión hasta que se envíe.',
  },
  {
    icon: 'location-outline',
    title: 'Me dice que estoy fuera de la sede',
    body:
      'Activa la ubicación en modo de alta precisión y espera unos segundos a que el GPS se estabilice. ' +
      'Si estás en un sótano o lejos de ventanas, acércate a una salida. Las apps que simulan ubicación hacen que la marcación se rechace.',
  },
  {
    icon: 'alert-circle-outline',
    title: 'Mi marcación salió "Observada"',
    body:
      'Se guardó, pero algo requiere revisión (por ejemplo, GPS poco preciso o una marcación offline muy antigua). ' +
      'RRHH la revisará y la aprobará o rechazará; no necesitas volver a marcar.',
  },
  {
    icon: 'phone-portrait-outline',
    title: 'Cambié de celular o reinstalé la app',
    body:
      'Por seguridad tu usuario queda vinculado a un solo celular. Pide a RRHH que restablezca el dispositivo ' +
      'y luego inicia sesión en el nuevo.',
  },
  {
    icon: 'key-outline',
    title: 'Olvidé mi contraseña',
    body:
      'RRHH puede asignarte una contraseña temporal desde el panel. Después, cámbiala en Perfil › Cambiar contraseña.',
  },
];

/** Preguntas frecuentes del empleado (pantalla Ayuda). */
export function helpFaq(method: AttendanceMethod): AccordionItem[] {
  return method === 'fingerprint' ? [...FINGERPRINT_FAQ, ...COMMON_FAQ] : [FACE_FAQ, ...COMMON_FAQ];
}
