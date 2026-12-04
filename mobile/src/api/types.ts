// Tipos del contrato `docs/CONTRATO-API.md` §2 (API móvil Rails /api/v1).

export type FaceStatus = 'none' | 'pending' | 'approved' | 'rejected';
export type AttendanceKind = 'check_in' | 'check_out';
export type AttendanceStatus = 'pending' | 'verified' | 'rejected' | 'flagged';

export type RejectionReason =
  | 'mocked_location'
  | 'liveness_failed'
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

export interface Site {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  radius_m: number;
  timezone: string;
}

export interface AttendanceRecord {
  id: number;
  client_uuid: string;
  kind: AttendanceKind;
  status: AttendanceStatus;
  rejection_reason: RejectionReason | null;
  captured_at: string;
  received_at: string;
  within_geofence: boolean | null;
  distance_m: number | null;
  match_score: number | null;
  spoof_score: number | null;
  offline: boolean;
}

export interface Employee {
  id: number;
  code: string;
  first_name: string;
  last_name: string;
  email: string | null;
  face_status: FaceStatus;
  consent_at: string | null;
  site: Site | null;
  last_attendance: AttendanceRecord | null;
  next_kind: AttendanceKind;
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
  liveness: LivenessResult;
  /** URI local `file://` del JPEG. */
  photo_uri: string;
}
