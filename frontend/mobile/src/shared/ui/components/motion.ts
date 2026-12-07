import { FadeIn, FadeInDown, ReduceMotion } from 'react-native-reanimated';

import { motion } from '@/shared/ui/theme';

/** Paso entre elementos escalonados (ms). */
const STAGGER = 50;

/**
 * Entrada estándar para bloques de pantalla: fundido + leve desplazamiento hacia arriba.
 * `index` escalona bloques consecutivos. Se omite si el sistema pide reducir movimiento.
 */
export function enterUp(index = 0) {
  return FadeInDown.duration(motion.normal)
    .delay(index * STAGGER)
    .reduceMotion(ReduceMotion.System);
}

/** Fundido simple (cambios de estado dentro de la misma pantalla). */
export function enterFade(index = 0) {
  return FadeIn.duration(motion.fast)
    .delay(index * STAGGER)
    .reduceMotion(ReduceMotion.System);
}
