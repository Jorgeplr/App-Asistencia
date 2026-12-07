import * as Device from 'expo-device';
import { Platform } from 'react-native';

import { getDeviceId } from '@/shared/device/deviceId';

import { type ApiClient } from './client';
import { api } from './http';
import { appendPhoto } from './photoPart';
import type {
  AttendanceListResponse,
  AttendancePayload,
  AttendanceRecord,
  AuthResponse,
  Employee,
  EnrollmentPose,
} from './types';

/** Construye el multipart de `POST /api/v1/attendance` (contrato §2). */
export function buildAttendanceForm(payload: AttendancePayload, offline: boolean): FormData {
  const form = new FormData();
  if (payload.photo_uri) appendPhoto(form, 'photo', payload.photo_uri);
  form.append('verification_method', payload.method);
  form.append('kind', payload.kind);
  form.append('client_uuid', payload.client_uuid);
  form.append('captured_at', payload.captured_at);
  form.append('latitude', String(payload.latitude));
  form.append('longitude', String(payload.longitude));
  form.append('accuracy_m', String(payload.accuracy_m));
  form.append('mocked_location', payload.mocked_location ? 'true' : 'false');
  if (payload.liveness) form.append('liveness', JSON.stringify(payload.liveness));
  if (payload.biometric) form.append('biometric', JSON.stringify(payload.biometric));
  form.append('offline', offline ? 'true' : 'false');
  return form;
}

export function sendAttendance(
  client: ApiClient,
  payload: AttendancePayload,
  offline: boolean,
): Promise<AttendanceRecord> {
  return client.request<AttendanceRecord>('/api/v1/attendance', {
    method: 'POST',
    form: () => buildAttendanceForm(payload, offline),
    timeoutMs: 45_000,
  });
}

export async function login(identifier: string, password: string): Promise<AuthResponse> {
  return api.request<AuthResponse>('/api/v1/auth/login', {
    method: 'POST',
    auth: false,
    json: {
      identifier: identifier.trim(),
      password,
      device_uuid: await getDeviceId(),
      platform: Platform.OS === 'ios' ? 'ios' : 'android',
      model: Device.modelName ?? 'Desconocido',
    },
  });
}

export function logout(refreshToken: string): Promise<void> {
  return api.request<void>('/api/v1/auth/logout', {
    method: 'DELETE',
    json: { refresh_token: refreshToken },
    timeoutMs: 8_000,
  });
}

export function me(): Promise<Employee> {
  return api.request<Employee>('/api/v1/me');
}

/**
 * `PATCH /api/v1/me/password`: cambia la contraseña. El servidor revoca las demás sesiones
 * y devuelve tokens nuevos para este celular.
 */
export function changePassword(currentPassword: string, password: string): Promise<AuthResponse> {
  return api.request<AuthResponse>('/api/v1/me/password', {
    method: 'PATCH',
    json: { current_password: currentPassword, password },
  });
}

export function consent(version: string): Promise<Employee> {
  return api.request<Employee>('/api/v1/consent', {
    method: 'POST',
    json: { accepted: true, version },
  });
}

export function enroll(photos: Record<EnrollmentPose, string>): Promise<Employee> {
  return api.request<Employee>('/api/v1/face/enrollment', {
    method: 'POST',
    form: () => {
      const form = new FormData();
      (Object.keys(photos) as EnrollmentPose[]).forEach((pose) => {
        appendPhoto(form, pose, photos[pose]);
      });
      return form;
    },
    timeoutMs: 60_000,
  });
}

export function createAttendance(payload: AttendancePayload): Promise<AttendanceRecord> {
  return sendAttendance(api, payload, false);
}

export async function listAttendance(from: string, to: string): Promise<AttendanceRecord[]> {
  const res = await api.request<AttendanceListResponse>('/api/v1/attendance', {
    query: { from, to },
  });
  return res.records;
}
