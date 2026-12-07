import * as LocalAuthentication from 'expo-local-authentication';
import { Linking, Platform } from 'react-native';

import type { BiometricResult, BiometricType } from '@/shared/api/types';

import { BiometricError, failureFromCode } from './errors';

export type BiometricAvailability =
  | { state: 'ready'; type: BiometricType; label: string }
  /** Hay sensor pero no hay huella registrada (o solo biometría débil en Android). */
  | { state: 'not_enrolled'; label: string }
  | { state: 'unavailable' };

const { AuthenticationType, SecurityLevel } = LocalAuthentication;

function primaryType(types: LocalAuthentication.AuthenticationType[]): BiometricType | null {
  if (types.includes(AuthenticationType.FINGERPRINT)) return 'fingerprint';
  if (types.includes(AuthenticationType.FACIAL_RECOGNITION)) return 'face';
  if (types.includes(AuthenticationType.IRIS)) return 'iris';
  return null;
}

/** Nombre visible del método: "huella" salvo en iPhone con Face ID. */
export function biometricLabel(type: BiometricType | null): string {
  if (type === 'face') return Platform.OS === 'ios' ? 'Face ID' : 'rostro del celular';
  if (type === 'iris') return 'iris';
  return 'huella';
}

/**
 * ¿Se puede confirmar con biometría segura en este celular?
 * En Android se exige biometría fuerte (Clase 3: huella o rostro 3D); el desbloqueo facial
 * por cámara (Clase 2) se puede engañar con una foto y no cuenta.
 */
export async function getBiometricAvailability(): Promise<BiometricAvailability> {
  const [hasHardware, types] = await Promise.all([
    LocalAuthentication.hasHardwareAsync(),
    LocalAuthentication.supportedAuthenticationTypesAsync(),
  ]);
  const type = primaryType(types);
  if (!hasHardware || !type) return { state: 'unavailable' };

  const label = biometricLabel(type);
  const level = await LocalAuthentication.getEnrolledLevelAsync();
  const enough = Platform.OS === 'android' ? level >= SecurityLevel.BIOMETRIC_STRONG : level >= SecurityLevel.BIOMETRIC_WEAK;
  return enough ? { state: 'ready', type, label } : { state: 'not_enrolled', label };
}

/**
 * Pide la huella al sistema. Sin alternativa de PIN: el PIN lo puede saber otra persona.
 * Devuelve el resultado para el servidor o lanza `BiometricError`.
 */
export async function confirmWithBiometrics(opts: { prompt: string; subtitle?: string }): Promise<BiometricResult> {
  const availability = await getBiometricAvailability();
  if (availability.state === 'unavailable') throw new BiometricError('unavailable');
  if (availability.state === 'not_enrolled') throw new BiometricError('not_enrolled');

  const result = await LocalAuthentication.authenticateAsync({
    promptMessage: opts.prompt,
    promptSubtitle: opts.subtitle,
    cancelLabel: 'Cancelar',
    disableDeviceFallback: true,
    fallbackLabel: '',
    biometricsSecurityLevel: 'strong',
    requireConfirmation: false,
  });
  if (!result.success) throw new BiometricError(failureFromCode(result.error), result.error);

  return {
    passed: true,
    type: availability.type,
    security_level: Platform.OS === 'android' ? 'strong' : null,
  };
}

/** Abre la pantalla del sistema para registrar huellas (o los ajustes generales como respaldo). */
export async function openBiometricSettings(): Promise<void> {
  if (Platform.OS === 'android') {
    for (const action of ['android.settings.BIOMETRIC_ENROLL', 'android.settings.FINGERPRINT_ENROLL', 'android.settings.SECURITY_SETTINGS']) {
      try {
        await Linking.sendIntent(action);
        return;
      } catch {
        // Esta versión de Android no tiene esa pantalla; probar la siguiente.
      }
    }
  }
  await Linking.openSettings();
}
