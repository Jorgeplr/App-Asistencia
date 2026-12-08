// Tipos del contrato `docs/api/CONTRATO-API.md` §2 (API móvil Rails /api/v1).

/** Cómo prueba el empleado su identidad al marcar (lo decide el servidor: `ATTENDANCE_METHOD`). */
export type AttendanceMethod = 'fingerprint' | 'face';

export type FaceStatus = 'none' | 'pending' | 'approved' | 'rejected';
/** Orden del día: entrada → salida a almuerzo → regreso de almuerzo → salida. */
export type AttendanceKind = 'check_in' | 'lunch_out' | 'lunch_in' | 'check_out';
/** Calificación contra el horario del empleado (null si no tiene horario). */
export type Punctuality = 'on_time' | 'late' | 'early_leave' | 'lunch_exceeded' | 'unscheduled';
export type AttendanceStatus = 'pending' | 'verified' | 'rejected' | 'flagged';

export type RejectionReason =
  | 'mocked_location'
  | 'liveness_failed'
  | 'biometric_failed'
  | 'outside_geofence'
  | 'no_face'
  | 'multiple_faces'
  | 'spoof_detected'
  | 'face_mismatch'
  // Motivos de `flagged`:
  | 'clock_drift'
  | 'offline_too_old'
  | 'accuracy_low';

export type LivenessStep = 'blink' | 'turn_left' | 'turn_right' | 'smile';

export interface LivenessResult {
  passed: boolean;
  steps: LivenessStep[];
  duration_ms: number;
}

export type BiometricType = 'fingerprint' | 'face' | 'iris';

/** Resultado de la biometría del celular (la huella nunca sale del teléfono). */
export interface BiometricResult {
  passed: boolean;
  type: BiometricType | null;
  security_level: 'strong' | 'weak' | null;
}

export interface Site {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  radius_m: number;
  /** `circle` (centro + radius_m) o `polygon` (vértices en `polygon`). Ausente en servidores viejos = circle. */
  shape?: 'circle' | 'polygon';
  /** `[[lat, lng], …]` si `shape = polygon`; `null` en círculos. */
  polygon?: [number, number][] | null;
  timezone: string;
}

export interface AttendanceRecord {
  id: number;
  client_uuid: string;
  kind: AttendanceKind;
  /** `manual`: la registró RRHH desde el panel (marca olvidada o falla del teléfono). */
  verification_method?: AttendanceMethod | 'manual';
  status: AttendanceStatus;
  rejection_reason: RejectionReason | null;
  captured_at: string;
  received_at: string;
  within_geofence: boolean | null;
  distance_m: number | null;
  match_score: number | null;
  spoof_score: number | null;
  offline: boolean;
  /** Ausentes en servidores anteriores a los horarios. */
  punctuality?: Punctuality | null;
  punctuality_min?: number | null;
  scheduled_at?: string | null;
}

/** Horas de un día laborable en `HH:MM` (zona de la sede). Sin almuerzo: `lunch_*` null. */
export interface ScheduleDay {
  start: string;
  end: string;
  lunch_start: string | null;
  lunch_end: string | null;
}

export interface WorkSchedule {
  name: string;
  tolerance_min: number;
  /** null si hoy es día libre o feriado. */
  today: ScheduleDay | null;
}

/** Por qué hoy no se trabaja: feriado o ausencia registrada por RRHH (vacaciones, permiso…). */
export interface TodayOff {
  reason: 'holiday' | 'absence';
  /** Texto listo para mostrar: "Feriado: Navidad", "Vacaciones". */
  label: string;
}

export interface Employee {
  id: number;
  code: string;
  first_name: string;
  last_name: string;
  email: string | null;
  /** Ausente en respuestas de servidores anteriores: se asume `face`. */
  attendance_method?: AttendanceMethod;
  face_status: FaceStatus;
  consent_at: string | null;
  site: Site | null;
  last_attendance: AttendanceRecord | null;
  next_kind: AttendanceKind;
  /** null si no tiene horario asignado; ausente en servidores anteriores. */
  schedule?: WorkSchedule | null;
  /** Ya marcó salida a almuerzo hoy (según el servidor). */
  lunch_done_today?: boolean;
  /** null en un día normal; ausente en servidores anteriores. */
  today_off?: TodayOff | null;
}

export interface AuthResponse {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  employee: Employee;
}

export interface AttendanceListResponse {
  records: AttendanceRecord[];
}

/** Cuerpo de error estándar: `{ error, message, details? }`. */
export interface ApiErrorBody {
  error?: string;
  message?: string;
  details?: Record<string, unknown>;
}

export type EnrollmentPose = 'front' | 'left' | 'right';

/** Datos de una marcación lista para enviar (en línea o desde la cola offline). */
export interface AttendancePayload {
  client_uuid: string;
  kind: AttendanceKind;
  captured_at: string;
  latitude: number;
  longitude: number;
  accuracy_m: number;
  mocked_location: boolean;
  method: AttendanceMethod;
  /** Solo con rostro. */
  liveness: LivenessResult | null;
  /** Solo con huella. */
  biometric: BiometricResult | null;
  /** URI local `file://` del JPEG (solo con rostro). */
  photo_uri: string | null;
}
