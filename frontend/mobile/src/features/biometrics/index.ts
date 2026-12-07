// API pública de la funcionalidad "biometrics": lo único que otras funcionalidades y app/ pueden importar.

export { BIOMETRIC_POLICY } from './biometricPolicy';
export { confirmWithBiometrics, getBiometricAvailability, openBiometricSettings } from './biometrics';
export { BIOMETRIC_FAILURE_TEXT, BiometricError, type BiometricFailure } from './errors';
export { useBiometricAvailability } from './useBiometricAvailability';
