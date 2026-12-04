import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { colors } from '@/theme';

/** Máscara oscura con hueco ovalado (tipo "estadio") para guiar la posición del rostro. */
export function OvalOverlay({ highlight = false }: { highlight?: boolean }) {
  const { width, height } = useWindowDimensions();
  const ovalW = Math.min(width * 0.72, 320);
  const ovalH = ovalW * 1.32;
  const thick = Math.max(width, height);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center]}>
      <View
        style={{
          width: ovalW + thick * 2,
          height: ovalH + thick * 2,
          borderRadius: ovalW / 2 + thick,
          borderWidth: thick,
          borderColor: colors.overlay,
        }}
      />
      <View
        style={[
          styles.ring,
          {
            width: ovalW,
            height: ovalH,
            borderRadius: ovalW / 2,
            borderColor: highlight ? '#4ADE80' : '#FFFFFF',
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', borderWidth: 4 },
});
