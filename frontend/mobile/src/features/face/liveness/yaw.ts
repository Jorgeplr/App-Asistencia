/**
 * Convención ÚNICA de giro de cabeza en toda la app ("userYaw"):
 *
 *   userYaw > 0  ⇒ la persona giró la cabeza hacia SU PROPIA DERECHA
 *   userYaw < 0  ⇒ la persona giró la cabeza hacia SU PROPIA IZQUIERDA
 *
 * Es independiente del espejado de la vista previa (la cámara frontal se muestra como espejo:
 * si giras a tu derecha, en pantalla tu cara se mueve hacia la derecha también).
 *
 * ML Kit (`Face.yawAngle`, Euler Y) es positivo cuando el rostro mira hacia el lado DERECHO
 * de la IMAGEN que procesa. Esa imagen no está espejada en Android (buffer del sensor rotado),
 * pero en iOS el detector le pasa a ML Kit una orientación `*Mirrored` para la cámara frontal,
 * por lo que el signo se invierte entre plataformas:
 *
 *   Android: imagen sin espejar → tu izquierda queda a la derecha de la imagen → ML Kit + = tu izquierda.
 *   iOS:     imagen espejada    → tu derecha queda a la derecha de la imagen   → ML Kit + = tu derecha.
 *
 * ⚠ Verificar en dispositivo real: en builds de desarrollo la pantalla de marcación muestra el
 * yaw crudo y el normalizado. Si "Gira a tu izquierda" se cumple girando a la derecha, cambia
 * SOLO el signo de la plataforma afectada aquí.
 */
export const ML_KIT_YAW_SIGN: Record<'android' | 'ios', 1 | -1> = {
  android: -1,
  ios: 1,
};

export function toUserYaw(mlKitYaw: number, platform: string): number {
  const sign = platform === 'ios' ? ML_KIT_YAW_SIGN.ios : ML_KIT_YAW_SIGN.android;
  // `+ 0` evita devolver -0 cuando el yaw es 0.
  return sign * mlKitYaw + 0;
}
