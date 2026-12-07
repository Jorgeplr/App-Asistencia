import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { getBiometricAvailability, type BiometricAvailability } from './biometrics';

function load(): Promise<BiometricAvailability> {
  return getBiometricAvailability().catch((): BiometricAvailability => ({ state: 'unavailable' }));
}

/** Disponibilidad de la huella; se vuelve a consultar al regresar de los ajustes del sistema. */
export function useBiometricAvailability(enabled = true) {
  const [availability, setAvailability] = useState<BiometricAvailability | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const update = () => {
      void load().then((a) => {
        if (alive) setAvailability(a);
      });
    };
    update();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') update();
    });
    return () => {
      alive = false;
      sub.remove();
    };
  }, [enabled]);

  return { availability };
}
