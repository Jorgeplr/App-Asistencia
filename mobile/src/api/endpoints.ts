import * as Device from 'expo-device';
import { Platform } from 'react-native';

import { getDeviceId } from '@/device/deviceId';

import { appendFile, jpegPart, type ApiClient } from './client';
import { api } from './http';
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
  appendFile(form, 'photo', jpegPart(payload.photo_uri, `${payload.client_uuid}.jpg`));
  form.append('kind', payload.kind);
  form.append('client_uuid', payload.client_uuid);
  form.append('captured_at', payload.captured_at);
  form.append('latitude', String(payload.latitude));
  form.append('longitude', String(payload.longitude));
  form.append('accuracy_m', String(payload.accuracy_m));
  form.append('mocked_location', payload.mocked_location ? 'true' : 'false');
  form.append('liveness', JSON.stringify(payload.liveness));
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
        appendFile(form, pose, jpegPart(photos[pose], `${pose}.jpg`));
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
