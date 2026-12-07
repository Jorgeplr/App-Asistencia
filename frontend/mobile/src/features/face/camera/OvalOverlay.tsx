import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';

import { colors } from '@/shared/ui/theme';

/** Proporción alto/ancho del óvalo. */
const OVAL_RATIO = 1.32;

/**
 * Máscara oscura con hueco ovalado (tipo "estadio") para guiar la posición del rostro.
 * Se dimensiona según su contenedor (cámara a pantalla completa o dentro de una tarjeta).
 */
export function OvalOverlay({ highlight = false }: { highlight?: boolean }) {
  const win = useWindowDimensions();
  const [box, setBox] = useState<{ width: number; height: number } | null>(null);
  const width = box?.width ?? win.width;
  const height = box?.height ?? win.height;

  const ovalW = Math.min(width * 0.72, (height * 0.82) / OVAL_RATIO, 320);
  const ovalH = ovalW * OVAL_RATIO;
  const thick = Math.max(width, height);

  const onLayout = (e: LayoutChangeEvent) => {
    const { width: w, height: h } = e.nativeEvent.layout;
    setBox((prev) => (prev && prev.width === w && prev.height === h ? prev : { width: w, height: h }));
  };

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center]} onLayout={onLayout}>
      <View
        style={{
          width: ovalW + thick * 2,
          height: ovalH + thick * 2,
          borderRadius: ovalW / 2 + thick,
          borderWidth: thick,
          borderColor: colors.scrim,
        }}
      />
      <View
        style={[
          styles.ring,
          {
            width: ovalW,
            height: ovalH,
            borderRadius: ovalW / 2,
            borderColor: highlight ? colors.ringActive : colors.ringIdle,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  ring: { position: 'absolute', borderWidth: 4 },
});
