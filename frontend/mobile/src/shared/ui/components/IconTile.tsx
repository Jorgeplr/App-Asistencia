import { StyleSheet, View } from 'react-native';

import { colors, radius, tones, type Tone } from '@/shared/ui/theme';

import { Icon, type IconName, type IconSize } from './Icon';

const BOX: Record<'sm' | 'md' | 'lg' | 'xl', { box: number; icon: IconSize; r: number }> = {
  sm: { box: 32, icon: 'sm', r: radius.sm },
  md: { box: 44, icon: 'md', r: radius.md },
  lg: { box: 56, icon: 'lg', r: radius.md },
  xl: { box: 88, icon: 'hero', r: radius.xl },
};

interface Props {
  name: IconName;
  tone?: Tone;
  size?: keyof typeof BOX;
  /** Fondo sólido (icono blanco) en vez de suave. */
  solid?: boolean;
}

/** Motivo visual común: icono dentro de un cuadrado redondeado con fondo del tono. */
export function IconTile({ name, tone = 'primary', size = 'md', solid = false }: Props) {
  const b = BOX[size];
  const t = tones[tone];
  return (
    <View
      style={[
        styles.tile,
        { width: b.box, height: b.box, borderRadius: b.r, backgroundColor: solid ? t.fg : t.bg },
      ]}
    >
      <Icon name={name} size={b.icon} color={solid ? colors.onPrimary : t.fg} />
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { alignItems: 'center', justifyContent: 'center' },
});
