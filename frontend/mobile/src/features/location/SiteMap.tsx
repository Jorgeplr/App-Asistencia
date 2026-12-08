import { memo, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Camera, GeoJSONSource, Layer, Map, Marker, type LngLatBounds } from '@maplibre/maplibre-react-native';

import { AppText } from '@/shared/ui/components/AppText';
import { Icon, type IconName } from '@/shared/ui/components/Icon';
import { boundsOf, checkGeofence, circleRing, isPolygonSite, type GeofenceSite, type LngLatPair } from './geofence';
import { colors, elevation, radius, spacing } from '@/shared/ui/theme';

interface Props {
  site: GeofenceSite & { name: string };
  /** Posición del empleado y su precisión GPS en metros. */
  position: { latitude: number; longitude: number; accuracy_m: number | null };
  height?: number;
}

/**
 * Estilo vectorial de OpenFreeMap: datos de OpenStreetMap, gratis, sin API key ni límite de vistas.
 * Se puede cambiar por otro estilo MapLibre (MapTiler, Stadia, uno propio) con EXPO_PUBLIC_MAP_STYLE_URL.
 */
export const MAP_STYLE_URL = process.env.EXPO_PUBLIC_MAP_STYLE_URL || 'https://tiles.openfreemap.org/styles/liberty';

/** Margen en puntos alrededor de la geocerca y la posición para que nada quede pegado al borde. */
const PADDING = { top: 48, right: 32, bottom: 32, left: 32 };
/** Encuadre mínimo (~100 m) para que una geocerca chica no quede con un zoom exagerado. */
const MIN_SPAN_DEG = 0.0009;

const SITE_FILL = 'rgba(3, 105, 161, 0.12)';

type Ring = LngLatPair[];

function closeRing(ring: Ring): Ring {
  const first = ring[0];
  const last = ring[ring.length - 1];
  if (!first || !last || (first[0] === last[0] && first[1] === last[1])) return ring;
  return [...ring, [first[0], first[1]]];
}

function polygonFeature(ring: Ring): GeoJSON.Feature<GeoJSON.Polygon> {
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [closeRing(ring)] } };
}

/** Encuadre `[oeste, sur, este, norte]` con un tamaño mínimo alrededor de su centro. */
function paddedBounds(points: Ring): LngLatBounds {
  const [w, s, e, n] = boundsOf(points);
  const halfLng = Math.max(e - w, MIN_SPAN_DEG) / 2;
  const halfLat = Math.max(n - s, MIN_SPAN_DEG) / 2;
  const cLng = (w + e) / 2;
  const cLat = (s + n) / 2;
  return [cLng - halfLng, cLat - halfLat, cLng + halfLng, cLat + halfLat];
}

/**
 * Mapa de solo lectura con MapLibre y OpenStreetMap: geocerca de la sede, posición del empleado
 * y su margen de precisión. Es informativo: la geocerca la decide el servidor (AttendanceVerifier).
 * Estado siempre con icono + texto + color; si el mapa no carga (sin internet), la leyenda basta.
 */
function SiteMapBase({ site, position, height = 220 }: Props) {
  const geofence = checkGeofence(site, position.latitude, position.longitude, position.accuracy_m);
  const within = geofence.within;
  const tone = within ? colors.success : colors.warning;
  const accuracy = position.accuracy_m && position.accuracy_m > 0 ? position.accuracy_m : 0;
  const polygon = isPolygonSite(site) ? site.polygon : null;
  const [failed, setFailed] = useState(false);

  const { fence, accuracyArea, bounds } = useMemo(() => {
    const fenceRing: Ring = polygon
      ? polygon.map(([la, ln]): LngLatPair => [ln, la])
      : circleRing(site, site.radius_m, 64);
    const accuracyRing: Ring = accuracy > 0 ? circleRing(position, accuracy, 48) : [];
    return {
      fence: polygonFeature(fenceRing),
      accuracyArea: accuracyRing.length ? polygonFeature(accuracyRing) : null,
      bounds: paddedBounds([...fenceRing, ...accuracyRing, [position.longitude, position.latitude]]),
    };
  }, [site, position, accuracy, polygon]);

  const statusText = within ? 'Dentro de la geocerca' : 'Fuera de la geocerca';
  const distance = polygon
    ? within
      ? `dentro del área de ${site.name}`
      : `a ${Math.round(geofence.outside_by_m)} m del área de ${site.name}`
    : `a ${Math.round(geofence.distance_m)} m de ${site.name}`;
  const youText = polygon
    ? within
      ? 'dentro del área'
      : `a ${Math.round(geofence.outside_by_m)} m del área`
    : `a ${Math.round(geofence.distance_m)} m`;

  return (
    <View
      style={styles.card}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Mapa. ${statusText}: estás ${distance}.${polygon ? '' : ` El máximo permitido es ${Math.round(geofence.allowed_m)} m.`}`}
    >
      <View style={{ height }} importantForAccessibility="no-hide-descendants">
        <Map
          style={StyleSheet.absoluteFill}
          mapStyle={MAP_STYLE_URL}
          dragPan={false}
          touchZoom={false}
          doubleTapZoom={false}
          doubleTapHoldZoom={false}
          touchRotate={false}
          touchPitch={false}
          compass={false}
          logo={false}
          scaleBar={false}
          attribution
          attributionPosition={{ bottom: 4, right: 4 }}
          onDidFailLoadingMap={() => setFailed(true)}
        >
          <Camera initialViewState={{ bounds, padding: PADDING }} />
          <GeoJSONSource id="geofence" data={fence}>
            <Layer type="fill" id="geofence-fill" paint={{ 'fill-color': SITE_FILL }} />
            <Layer type="line" id="geofence-line" paint={{ 'line-color': colors.primary, 'line-width': 2 }} />
          </GeoJSONSource>
          {accuracyArea ? (
            <GeoJSONSource id="accuracy" data={accuracyArea}>
              <Layer
                type="fill"
                id="accuracy-fill"
                paint={{ 'fill-color': within ? 'rgba(21, 128, 61, 0.16)' : 'rgba(180, 83, 9, 0.16)' }}
              />
            </GeoJSONSource>
          ) : null}
          <Marker lngLat={[site.longitude, site.latitude]} anchor="center">
            <Pin icon="business-outline" color={colors.primary} />
          </Marker>
          <Marker lngLat={[position.longitude, position.latitude]} anchor="center">
            <Pin icon="person" color={tone} />
          </Marker>
        </Map>

        {failed ? (
          <View style={styles.offline}>
            <Icon name="cloud-offline-outline" size="md" color={colors.textMuted} />
            <AppText variant="caption" tone="muted">
              No se pudo cargar el mapa. La distancia de abajo sigue siendo válida.
            </AppText>
          </View>
        ) : null}

        <View style={[styles.badge, { borderColor: tone }]}>
          <Icon name={within ? 'checkmark-circle-outline' : 'alert-circle-outline'} size="sm" color={tone} />
          <AppText variant="label" style={{ color: tone }}>
            {statusText}
          </AppText>
        </View>
      </View>

      <View style={styles.legend}>
        <Legend icon="business-outline" color={colors.primary} text={polygon ? `${site.name} · área dibujada` : `${site.name} · radio ${Math.round(site.radius_m)} m`} />
        <Legend
          icon="person"
          color={tone}
          text={`Tú · ${youText}${accuracy ? ` (±${Math.round(accuracy)} m)` : ''}`}
        />
      </View>
    </View>
  );
}

export const SiteMap = memo(SiteMapBase);

function Pin({ icon, color }: { icon: IconName; color: string }) {
  return (
    <View style={[styles.pin, { backgroundColor: color }]}>
      <Icon name={icon} size="sm" color={colors.onPrimary} />
    </View>
  );
}

function Legend({ icon, color, text }: { icon: IconName; color: string; text: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color }]}>
        <Icon name={icon} size="sm" color={colors.onPrimary} />
      </View>
      <AppText variant="caption" tone="muted" style={styles.legendText}>
        {text}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    ...elevation.card,
  },
  badge: {
    position: 'absolute',
    top: spacing.sm,
    left: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    borderWidth: 1,
    backgroundColor: colors.surface,
  },
  pin: {
    width: 30,
    height: 30,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  legend: {
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  legendDot: {
    width: 24,
    height: 24,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  legendText: { flex: 1 },
  offline: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    padding: spacing.lg,
    backgroundColor: colors.surfaceMuted,
  },
});
