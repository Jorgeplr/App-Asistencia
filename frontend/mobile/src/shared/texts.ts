// Textos en español asociados a códigos del contrato.

import { ApiError } from '@/shared/api/client';
import type { AttendanceKind, AttendanceRecord, AttendanceStatus, Punctuality, RejectionReason, ScheduleDay } from '@/shared/api/types';

export const KIND_LABEL: Record<AttendanceKind, string> = {
  check_in: 'Entrada',
  lunch_out: 'Salida a almuerzo',
  lunch_in: 'Regreso de almuerzo',
  check_out: 'Salida',
};

/** Texto del botón principal. */
export const KIND_ACTION: Record<AttendanceKind, string> = {
  check_in: 'Marcar entrada',
  lunch_out: 'Salir a almorzar',
  lunch_in: 'Regresar del almuerzo',
  check_out: 'Marcar salida',
};

/** Título al registrar con éxito (con el género correcto de cada tipo). */
export const KIND_DONE: Record<AttendanceKind, string> = {
  check_in: '¡Entrada registrada!',
  lunch_out: '¡Salida a almuerzo registrada!',
  lunch_in: '¡Regreso de almuerzo registrado!',
  check_out: '¡Salida registrada!',
};

export const PUNCTUALITY_LABEL: Record<Punctuality, string> = {
  on_time: 'A tiempo',
  late: 'Atraso',
  early_leave: 'Salida anticipada',
  lunch_exceeded: 'Almuerzo excedido',
  unscheduled: 'Fuera de horario',
};

/** "Atraso 12 min", "A tiempo"; null si el empleado no tiene horario o el servidor no lo informa. */
export function punctualityText(record: Pick<AttendanceRecord, 'punctuality' | 'punctuality_min'>): string | null {
  if (!record.punctuality) return null;
  const label = PUNCTUALITY_LABEL[record.punctuality];
  return record.punctuality_min && record.punctuality_min > 0 ? `${label} ${record.punctuality_min} min` : label;
}

/** "08:00–17:00 · Almuerzo 13:00–14:00" */
export function scheduleDayText(day: ScheduleDay): string {
  const base = `${day.start}–${day.end}`;
  return day.lunch_start && day.lunch_end ? `${base} · Almuerzo ${day.lunch_start}–${day.lunch_end}` : base;
}

export const STATUS_LABEL: Record<AttendanceStatus, string> = {
  pending: 'En revisión',
  verified: 'Verificada',
  rejected: 'Rechazada',
  flagged: 'Observada',
};

/** Explicación para cada `rejection_reason` del contrato (incluye motivos de `flagged`). */
export const REJECTION_REASON_TEXT: Record<RejectionReason, string> = {
  mocked_location:
    'Se detectó una ubicación simulada (GPS falso). Desactiva cualquier app de ubicación simulada e inténtalo de nuevo.',
  liveness_failed:
    'No se superó la prueba de vida. Sigue las instrucciones en pantalla (parpadear, girar, sonreír).',
  biometric_failed:
    'No se confirmó tu huella en el celular. Vuelve a intentarlo con el dedo limpio y seco.',
  outside_geofence: 'Estás fuera del área permitida de tu sede.',
  no_face: 'No se encontró un rostro en la foto. Asegúrate de tener buena luz y mirar a la cámara.',
  multiple_faces: 'Aparece más de un rostro en la foto. Solo debes aparecer tú.',
  spoof_detected:
    'La foto parece ser de una pantalla o una imagen impresa. Debes marcar con tu rostro en vivo.',
  face_mismatch: 'Tu rostro no coincide con el registrado. Si crees que es un error, contacta a RRHH.',
  clock_drift:
    'La hora de tu teléfono difiere de la del servidor. Activa la hora automática en tu celular. RRHH revisará la marcación.',
  offline_too_old:
    'La marcación se envió mucho tiempo después de realizarse (sin conexión). RRHH la revisará.',
  accuracy_low: 'La precisión del GPS era baja. RRHH revisará la marcación.',
};

export function rejectionText(reason: string | null | undefined): string | null {
  if (!reason) return null;
  return (
    (REJECTION_REASON_TEXT as Record<string, string | undefined>)[reason] ??
    `Motivo: ${reason}`
  );
}

/** Mensajes para códigos de error comunes de la API. */
export const ERROR_CODE_TEXT: Record<string, string> = {
  invalid_credentials: 'Usuario o contraseña incorrectos.',
  device_mismatch: 'Este usuario está vinculado a otro celular. Pide a RRHH que lo restablezca.',
  employee_inactive: 'Tu usuario está inactivo. Comunícate con RRHH.',
  rate_limited: 'Demasiados intentos. Espera un momento y vuelve a intentar.',
  unauthorized: 'Tu sesión no es válida. Inicia sesión de nuevo.',
  token_expired: 'Tu sesión expiró. Inicia sesión de nuevo.',
  invalid_refresh_token: 'Tu sesión expiró. Inicia sesión de nuevo.',
  face_not_enrolled: 'Tu rostro aún no está aprobado por RRHH.',
  already_enrolled: 'Tu rostro ya está aprobado. Si necesitas registrarlo otra vez, pide a RRHH que lo restablezca.',
  enrollment_failed: 'Alguna de las fotos no sirvió. Revisa las indicaciones y repítela.',
  consent_required: 'Primero debes aceptar el consentimiento de datos biométricos.',
  face_service_unavailable: 'El servicio de reconocimiento no está disponible. Inténtalo en unos minutos.',
  network_error: 'No se pudo conectar con el servidor. Revisa tu conexión.',
  timeout: 'El servidor tardó demasiado en responder.',
  photo_missing: 'La foto de la marcación ya no existe en el teléfono.',
  invalid_current_password: 'La contraseña actual no es correcta.',
};

/** Motivos por pose devueltos en `details` de `422 enrollment_failed`. */
export const POSE_ISSUE_TEXT: Record<string, string> = {
  no_face: 'No se detectó un rostro.',
  multiple_faces: 'Aparece más de un rostro.',
  blurry: 'La foto salió borrosa.',
  too_dark: 'La foto está muy oscura.',
  too_bright: 'La foto tiene demasiada luz.',
  face_too_small: 'El rostro está muy lejos; acércate.',
  unsupported_image: 'Formato de imagen no válido.',
  image_too_large: 'La imagen es demasiado grande.',
  spoof_detected: 'Parece una foto de una foto o de una pantalla. Usa tu rostro real.',
};

export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) {
    return ERROR_CODE_TEXT[e.code] ?? e.message;
  }
  if (e instanceof Error && e.message) return e.message;
  return 'Ocurrió un error inesperado.';
}

/** Formatea el mensaje guardado en `last_error` (`codigo: mensaje`). */
export function storedErrorText(lastError: string | null): string | null {
  if (!lastError) return null;
  const code = lastError.split(':')[0]?.trim() ?? '';
  return ERROR_CODE_TEXT[code] ?? lastError;
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** ISO-8601 con zona local, p. ej. `2026-12-04T08:01:12-05:00` (formato del contrato). */
export function isoWithOffset(date: Date): string {
  const pad = (n: number) => String(Math.floor(Math.abs(n))).padStart(2, '0');
  const offsetMin = -date.getTimezoneOffset();
  const sign = offsetMin >= 0 ? '+' : '-';
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}` +
    `${sign}${pad(offsetMin / 60)}:${pad(offsetMin % 60)}`
  );
}

/** `YYYY-MM-DD` en hora local. */
export function ymd(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MONTHS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** "Viernes, 4 de diciembre" (sin depender de Intl). */
export function formatLongDate(date: Date): string {
  return capitalize(`${WEEKDAYS[date.getDay()]}, ${date.getDate()} de ${MONTHS[date.getMonth()]}`);
}

/** Encabezado de día para listas: "Hoy", "Ayer" o la fecha larga (con año si no es el actual). */
export function dayLabel(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const today = ymd(now);
  const yesterday = ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  const key = ymd(d);
  if (key === today) return 'Hoy';
  if (key === yesterday) return 'Ayer';
  const long = formatLongDate(d);
  return d.getFullYear() === now.getFullYear() ? long : `${long} de ${d.getFullYear()}`;
}

/** Saludo según la hora local. */
export function greeting(date: Date = new Date()): string {
  const h = date.getHours();
  if (h < 12) return 'Buenos días';
  if (h < 19) return 'Buenas tardes';
  return 'Buenas noches';
}
