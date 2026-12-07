import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';

import { colors, icon } from '@/shared/ui/theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];
export type IconSize = keyof typeof icon;

interface Props {
  name: IconName;
  size?: IconSize;
  color?: string;
  /** Si el icono transmite información, pasa una etiqueta; si es decorativo, omítela. */
  accessibilityLabel?: string;
}

/** Ionicons con tamaños del sistema. Usar la variante `-outline` salvo estados activos. */
export function Icon({ name, size = 'md', color = colors.text, accessibilityLabel }: Props) {
  return (
    <Ionicons
      name={name}
      size={icon[size]}
      color={color}
      accessible={Boolean(accessibilityLabel)}
      accessibilityLabel={accessibilityLabel}
      importantForAccessibility={accessibilityLabel ? 'yes' : 'no-hide-descendants'}
    />
  );
}
