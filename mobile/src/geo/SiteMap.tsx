import { Camera, GeoJSONSource, Layer, Map as MapView } from '@maplibre/maplibre-react-native';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { MAP_STYLE_URL } from '@/config';
import { boundsOf, circleRing, type GeofenceSite, type LngLatPair } from '@/geo/geofence';
import { colors, radius, spacing } from '@/theme';

interface Props {
  site: GeofenceSite & { name: string };
  /** Posición del empleado y su precisión GPS en metros. */
  position: { latitude: number; longitude: number; accuracy_m: number | null };
  within: boolean;
  height?: number;
}

/**
 * Mapa de solo lectura: geocerca de la sede, posición del empleado y su margen de precisión.
 * Es informativo: la geocerca la decide el servidor (AttendanceVerifier).
 * Si el mapa no carga (sin internet), se oculta y queda el aviso en texto.
 */
export function SiteMap({ site, position, within, height = 220 }: Props) {
  const [failed, setFailed] = useState(false);

  const data = useMemo(() => {
    const fence = circleRing(site, site.radius_m);
    const me: LngLatPair = [position.longitude, position.latitude];
    const accuracy = position.accuracy_m && position.accuracy_m > 0 ? circleRing(position, position.accuracy_m) : null;
    const [w, s, e, n] = boundsOf([...fence, me, ...(accuracy ?? [])]);
    return {
      fence: polygon(fence),
      accuracy: accuracy ? polygon(accuracy) : null,
      points: {
        type: 'FeatureCollection' as const,
        features: [
          point([site.longitude, site.latitude], 'site'),
          point(me, 'me'),
        ],
      },
      bounds: [w, s, e, n] as [number, number, number, number],
    };
  }, [site, position]);

  if (failed) return null;

  const meColor = within ? colors.success : colors.warning;

  return (
    <View
      style={styles.wrap}
      accessible
      accessibilityLabel={`Mapa: tu ubicación ${within ? 'dentro' : 'fuera'} de la geocerca de ${site.name}`}
    >
      <MapView
        style={{ height }}
        mapStyle={MAP_STYLE_URL}
        logo={false}
        compass={false}
        attribution
        dragPan={false}
        touchZoom={false}
        doubleTapZoom={false}
        doubleTapHoldZoom={false}
        touchRotate={false}
        touchPitch={false}
        onDidFailLoadingMap={() => setFailed(true)}
      >
        <Camera initialViewState={{ bounds: data.bounds, padding: { top: 32, right: 32, bottom: 32, left: 32 } }} />

        <GeoJSONSource id="fence" data={data.fence}>
          <Layer type="fill" id="fence-fill" paint={{ 'fill-color': colors.primary, 'fill-opacity': 0.12 }} />
          <Layer type="line" id="fence-line" paint={{ 'line-color': colors.primary, 'line-width': 2 }} />
        </GeoJSONSource>

        {data.accuracy ? (
          <GeoJSONSource id="accuracy" data={data.accuracy}>
            <Layer type="fill" id="accuracy-fill" paint={{ 'fill-color': meColor, 'fill-opacity': 0.12 }} />
          </GeoJSONSource>
        ) : null}

        <GeoJSONSource id="points" data={data.points}>
          <Layer
            type="circle"
            id="points-circle"
            paint={{
              'circle-radius': ['match', ['get', 'kind'], 'me', 8, 5],
              'circle-color': ['match', ['get', 'kind'], 'me', meColor, colors.primary],
              'circle-stroke-color': colors.surface,
              'circle-stroke-width': 2,
            }}
          />
        </GeoJSONSource>
      </MapView>

      <View style={styles.legend}>
        <Legend color={colors.primary} text={`${site.name} · radio ${Math.round(site.radius_m)} m`} />
        <Legend color={meColor} text="Tú" />
      </View>
    </View>
  );
}

function Legend({ color, text }: { color: string; text: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <AppText variant="caption" tone="muted" numberOfLines={1}>
        {text}
      </AppText>
    </View>
  );
}

function polygon(ring: LngLatPair[]): GeoJSON.Feature<GeoJSON.Polygon> {
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring] } };
}

function point(coords: LngLatPair, kind: 'site' | 'me'): GeoJSON.Feature<GeoJSON.Point> {
  return { type: 'Feature', properties: { kind }, geometry: { type: 'Point', coordinates: coords } };
}

const styles = StyleSheet.create({
  wrap: {
    borderRadius: radius.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceMuted,
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexShrink: 1 },
  dot: { width: 10, height: 10, borderRadius: radius.pill },
});
