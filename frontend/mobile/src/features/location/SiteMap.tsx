import { memo, useEffect, useMemo, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import MapView, { Circle, Marker, Polygon, PROVIDER_GOOGLE, type Region } from 'react-native-maps';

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

/** Margen alrededor de la geocerca y la posición para que nada quede pegado al borde. */
const REGION_PADDING = 1.5;

/**
 * Mapa de solo lectura (Google Maps en Android, Apple Maps en iOS): geocerca de la sede,
 * posición del empleado y su margen de precisión. Es informativo: la geocerca la decide
 * el servidor (AttendanceVerifier). Estado siempre con icono + texto + color.
 */
function SiteMapBase({ site, position, height = 220 }: Props) {
  const geofence = checkGeofence(site, position.latitude, position.longitude, position.accuracy_m);
  const within = geofence.within;
  const tone = within ? colors.success : colors.warning;
  const accuracy = position.accuracy_m && position.accuracy_m > 0 ? position.accuracy_m : 0;
  const polygon = isPolygonSite(site) ? site.polygon : null;

  const region = useMemo<Region>(() => {
    const points: LngLatPair[] = [
      ...(polygon ? polygon.map(([la, ln]): LngLatPair => [ln, la]) : circleRing(site, site.radius_m, 16)),
      ...circleRing(position, accuracy, 16),
    ];
    const [w, s, e, n] = boundsOf(points);
    return {
      latitude: (s + n) / 2,
      longitude: (w + e) / 2,
      latitudeDelta: Math.max((n - s) * REGION_PADDING, 0.002),
      longitudeDelta: Math.max((e - w) * REGION_PADDING, 0.002),
    };
  }, [site, position, accuracy, polygon]);

  // Los marcadores con vista propia se dibujan una vez y luego se congelan (rendimiento en Android).
  const [tracks, setTracks] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setTracks(false), 600);
    return () => clearTimeout(t);
  }, []);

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
        <MapView
          style={StyleSheet.absoluteFill}
          provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
          initialRegion={region}
          scrollEnabled={false}
          zoomEnabled={false}
          rotateEnabled={false}
          pitchEnabled={false}
          toolbarEnabled={false}
          moveOnMarkerPress={false}
          showsPointsOfInterests={false}
          showsCompass={false}
          loadingEnabled
          loadingIndicatorColor={colors.primary}
          loadingBackgroundColor={colors.surfaceMuted}
        >
          {polygon ? (
            <Polygon
              coordinates={polygon.map(([la, ln]) => ({ latitude: la, longitude: ln }))}
              strokeColor={colors.primary}
              strokeWidth={2}
              fillColor="rgba(3, 105, 161, 0.12)"
            />
          ) : (
            <Circle
              center={site}
              radius={site.radius_m}
              strokeColor={colors.primary}
              strokeWidth={2}
              fillColor="rgba(3, 105, 161, 0.12)"
            />
          )}
          {accuracy > 0 ? (
            <Circle
              center={position}
              radius={accuracy}
              strokeColor="transparent"
              fillColor={within ? 'rgba(21, 128, 61, 0.16)' : 'rgba(180, 83, 9, 0.16)'}
            />
          ) : null}
          <Marker coordinate={site} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={tracks}>
            <Pin icon="business-outline" color={colors.primary} />
          </Marker>
          <Marker coordinate={position} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={tracks}>
            <Pin icon="person" color={tone} />
          </Marker>
        </MapView>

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
});
