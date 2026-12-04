// Traducción de los errores de expo-local-authentication a mensajes y acciones de la app.
// Sin imports nativos para poder probarlo con Jest.

export type BiometricFailure =
  /** El usuario cerró el diálogo: no es un error, se ofrece reintentar. */
  | 'cancelled'
  /** La huella no coincidió (el sistema ya permitió varios intentos). */
  | 'mismatch'
  /** Demasiados intentos: el sistema bloqueó la biometría temporalmente. */
  | 'lockout'
  /** No hay huella registrada (o falta bloqueo de pantalla). */
  | 'not_enrolled'
  /** El celular no tiene sensor biométrico utilizable. */
  | 'unavailable'
  | 'unknown';

const CODE_TO_FAILURE: Record<string, BiometricFailure> = {
  user_cancel: 'cancelled',
  system_cancel: 'cancelled',
  app_cancel: 'cancelled',
  user_fallback: 'cancelled',
  authentication_failed: 'mismatch',
  lockout: 'lockout',
  not_enrolled: 'not_enrolled',
  passcode_not_set: 'not_enrolled',
  not_available: 'unavailable',
};

export function failureFromCode(code: string | undefined): BiometricFailure {
  return (code && CODE_TO_FAILURE[code]) || 'unknown';
}

export const BIOMETRIC_FAILURE_TEXT: Record<BiometricFailure, { title: string; text: string }> = {
  cancelled: {
    title: 'Confirmación cancelada',
    text: 'Necesitamos tu huella para registrar la marcación. Toca "Usar huella" cuando estés listo.',
  },
  mismatch: {
    title: 'La huella no coincide',
    text: 'Limpia y seca tu dedo, colócalo completo sobre el sensor e inténtalo de nuevo.',
  },
  lockout: {
    title: 'Huella bloqueada temporalmente',
    text: 'Hubo demasiados intentos. Bloquea y desbloquea el celular con tu PIN o patrón, y vuelve a intentarlo.',
  },
  not_enrolled: {
    title: 'Configura tu huella',
    text: 'Este celular no tiene una huella registrada. Agrégala en los ajustes de seguridad del teléfono para poder marcar.',
  },
  unavailable: {
    title: 'Sin sensor de huella',
    text: 'Este celular no tiene un sensor de huella seguro disponible. Comunícate con RRHH.',
  },
  unknown: {
    title: 'No se pudo leer la huella',
    text: 'Ocurrió un problema con el sensor. Inténtalo de nuevo en unos segundos.',
  },
};

export class BiometricError extends Error {
  constructor(
    readonly failure: BiometricFailure,
    readonly code?: string,
  ) {
    super(BIOMETRIC_FAILURE_TEXT[failure].text);
    this.name = 'BiometricError';
  }
}
