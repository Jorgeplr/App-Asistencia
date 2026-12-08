import NetInfo from '@react-native-community/netinfo';
import { useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Linking } from 'react-native';

import { isApiError } from '@/shared/api/client';
import { createAttendance } from '@/shared/api/endpoints';
import type { AttendanceKind, AttendancePayload, Site } from '@/shared/api/types';
import { useAuthStore } from '@/features/auth';
import { AppText } from '@/shared/ui/components/AppText';
import { Button } from '@/shared/ui/components/Button';
import { Notice } from '@/shared/ui/components/Card';
import {
  checkGeofence,
  ensureLocationPermission,
  getGpsFix,
  isPolygonSite,
  LocationError,
  SiteMap,
  type GpsFix,
  type PermissionResult,
} from '@/features/location';
import { useQueueStore } from '../offline/store';
import { errorMessage } from '@/shared/texts';

import { BiometricStep } from '../components/mark/BiometricStep';
import { LivenessStep } from '../components/mark/LivenessStep';
import { ResultView, type Outcome } from '../components/mark/ResultView';
import { Stage, Waiting } from '../components/mark/Stage';
import { isAttendanceKind } from '../kinds';

type Phase =
  | { name: 'permission' }
  | { name: 'permission_denied'; blocked: boolean }
  | { name: 'locating' }
  | { name: 'location_error'; message: string }
  | { name: 'confirm'; fix: GpsFix; warnings: string[] }
  | { name: 'liveness'; fix: GpsFix }
  | { name: 'biometric'; fix: GpsFix }
  | { name: 'sending' }
  | { name: 'result'; outcome: Outcome };

function parseKind(v: unknown): AttendanceKind | null {
  return isAttendanceKind(v) ? v : null;
}

export default function MarkScreen() {
  const params = useLocalSearchParams<{ kind?: string }>();
  const employee = useAuthStore((s) => s.employee);
  const enqueue = useQueueStore((s) => s.enqueue);
  const queryClient = useQueryClient();
  const kind: AttendanceKind = parseKind(params.kind) ?? employee?.next_kind ?? 'check_in';
  const method = employee?.attendance_method ?? 'face';
  /** Paso de identidad tras ubicar: huella del celular o cámara + prueba de vida. */
  const identityPhase = useCallback(
    (fix: GpsFix): Phase => (method === 'fingerprint' ? { name: 'biometric', fix } : { name: 'liveness', fix }),
    [method],
  );

  const [phase, setPhase] = useState<Phase>({ name: 'permission' });

  const close = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['me'] });
    void queryClient.invalidateQueries({ queryKey: ['attendance'] });
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, [queryClient]);

  const site = employee?.site ?? null;

  const locate = useCallback(async () => {
    setPhase({ name: 'locating' });
    try {
      const fix = await getGpsFix();
      const warnings: string[] = [];
      if (fix.mocked) {
        warnings.push(
          'Tu teléfono indica que la ubicación es simulada (GPS falso). Si envías así, la marcación será rechazada.',
        );
      }
      if (site) {
        const g = checkGeofence(site, fix.latitude, fix.longitude, fix.accuracy_m);
        if (!g.within) {
          warnings.push(
            isPolygonSite(site)
              ? `Pareces estar fuera del área de tu sede (${site.name}): a unos ${Math.round(g.outside_by_m)} m del borde. Si envías, el servidor podría rechazarla.`
              : `Pareces estar fuera de tu sede (${site.name}): a unos ${Math.round(g.distance_m)} m y el máximo es ${Math.round(g.allowed_m)} m. Si envías, el servidor podría rechazarla.`,
          );
        }
      }
      if (fix.accuracy_m > 100) {
        warnings.push(
          `La precisión del GPS es baja (±${Math.round(fix.accuracy_m)} m). Si puedes, acércate a una ventana o sal a un lugar abierto.`,
        );
      }
      setPhase(warnings.length > 0 ? { name: 'confirm', fix, warnings } : identityPhase(fix));
    } catch (e) {
      setPhase({
        name: 'location_error',
        message: e instanceof LocationError ? e.message : errorMessage(e),
      });
    }
  }, [site, identityPhase]);

  const afterPermission = useCallback(
    async (perm: PermissionResult) => {
      if (perm !== 'granted') {
        setPhase({ name: 'permission_denied', blocked: perm === 'blocked' });
        return;
      }
      await locate();
    },
    [locate],
  );

  const start = useCallback(() => {
    setPhase({ name: 'permission' });
    void ensureLocationPermission().then(afterPermission);
  }, [afterPermission]);

  useEffect(() => {
    // Solo al abrir el modal (la fase inicial ya es 'permission').
    void ensureLocationPermission().then(afterPermission);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = useCallback(
    async (payload: AttendancePayload) => {
      setPhase({ name: 'sending' });
      const queue = async (reason: 'offline' | 'network'): Promise<void> => {
        try {
          await enqueue(payload);
          setPhase({ name: 'result', outcome: { type: 'queued', reason } });
        } catch (e) {
          setPhase({
            name: 'result',
            outcome: { type: 'error', message: `No se pudo guardar la marcación: ${errorMessage(e)}` },
          });
        }
      };

      const net = await NetInfo.fetch();
      if (net.isConnected === false || net.isInternetReachable === false) {
        await queue('offline');
        return;
      }
      try {
        const record = await createAttendance(payload);
        setPhase({ name: 'result', outcome: { type: 'server', record } });
      } catch (e) {
        if (isApiError(e) && (e.isNetwork || e.status >= 500)) {
          // Sin respuesta útil: se guarda y se reenvía luego (client_uuid evita duplicados).
          await queue('network');
          return;
        }
        if (isApiError(e) && e.code === 'face_not_enrolled') {
          void queryClient.invalidateQueries({ queryKey: ['me'] });
        }
        setPhase({ name: 'result', outcome: { type: 'error', message: errorMessage(e) } });
      }
    },
    [enqueue, queryClient],
  );

  switch (phase.name) {
    case 'permission':
    case 'locating':
      return phase.name === 'permission' ? (
        <Waiting
          icon="location-outline"
          text="Revisando permisos…"
          caption="Necesitamos tu ubicación solo en el momento de marcar."
          onCancel={close}
        />
      ) : (
        <Waiting
          icon="locate-outline"
          text="Obteniendo tu ubicación…"
          caption="Comprobamos que estás en tu sede de trabajo."
          onCancel={close}
        />
      );

    case 'permission_denied':
      return (
        <Stage
          icon="location-outline"
          tone="warning"
          title="Permiso de ubicación"
          text="Para marcar necesitamos tu ubicación en este momento, y así comprobar que estás en tu sede. Solo se toma al marcar; no se rastrea tu ubicación en segundo plano."
          footer={
            <>
              {phase.blocked ? (
                <Button
                  title="Abrir ajustes"
                  icon="settings-outline"
                  onPress={() => void Linking.openSettings()}
                />
              ) : (
                <Button title="Permitir ubicación" icon="location-outline" onPress={start} />
              )}
              <Button title="Cancelar" variant="ghost" onPress={close} />
            </>
          }
        >
          {phase.blocked ? (
            <Notice tone="warning" text="El permiso fue negado. Actívalo en Ajustes → Permisos → Ubicación." />
          ) : null}
        </Stage>
      );

    case 'location_error':
      return (
        <Stage
          icon="location-outline"
          tone="danger"
          title="Ubicación no disponible"
          text={phase.message}
          footer={
            <>
              <Button title="Reintentar" icon="refresh-outline" onPress={() => void locate()} />
              <Button title="Cancelar" variant="ghost" onPress={close} />
            </>
          }
        />
      );

    case 'confirm':
      return (
        <Stage
          icon="warning-outline"
          tone="warning"
          title="Antes de continuar"
          text="Revisa estos avisos sobre tu ubicación."
          footer={
            <>
              <Button
                title="Continuar de todos modos"
                icon="arrow-forward-outline"
                onPress={() => setPhase(identityPhase(phase.fix))}
              />
              <Button
                title="Volver a ubicarme"
                icon="locate-outline"
                variant="secondary"
                onPress={() => void locate()}
              />
              <Button title="Cancelar" variant="ghost" onPress={close} />
            </>
          }
        >
          {site ? (
            <SiteMap site={site} position={phase.fix} />
          ) : null}
          {phase.warnings.map((w) => (
            <Notice key={w} tone="warning" text={w} />
          ))}
          <AppText variant="caption" tone="muted" align="center">
            El servidor toma la decisión final y deja registrado el intento.
          </AppText>
        </Stage>
      );

    case 'liveness':
      return (
        <LivenessStep
          kind={kind}
          onCancel={close}
          onCaptured={(photoUri, liveness, capturedAt) =>
            void submit({
              client_uuid: Crypto.randomUUID(),
              kind,
              captured_at: capturedAt,
              latitude: phase.fix.latitude,
              longitude: phase.fix.longitude,
              accuracy_m: phase.fix.accuracy_m,
              mocked_location: phase.fix.mocked,
              method: 'face',
              liveness,
              biometric: null,
              photo_uri: photoUri,
            })
          }
        />
      );

    case 'biometric':
      return (
        <BiometricStep
          kind={kind}
          distanceText={site ? distanceText(site, phase.fix) : null}
          onCancel={close}
          onConfirmed={(biometric, capturedAt) =>
            void submit({
              client_uuid: Crypto.randomUUID(),
              kind,
              captured_at: capturedAt,
              latitude: phase.fix.latitude,
              longitude: phase.fix.longitude,
              accuracy_m: phase.fix.accuracy_m,
              mocked_location: phase.fix.mocked,
              method: 'fingerprint',
              liveness: null,
              biometric,
              photo_uri: null,
            })
          }
        />
      );

    case 'sending':
      return (
        <Waiting
          icon="cloud-upload-outline"
          text="Enviando marcación…"
          caption="No cierres la app; tomará unos segundos."
        />
      );

    case 'result':
      return <ResultView kind={kind} outcome={phase.outcome} onDone={close} onRetry={start} />;
  }
}

function distanceText(site: Site, fix: GpsFix): string {
  const g = checkGeofence(site, fix.latitude, fix.longitude, fix.accuracy_m);
  if (isPolygonSite(site)) {
    return g.within
      ? `Ubicación confirmada · dentro del área de ${site.name}`
      : `Fuera de tu sede · a ${Math.round(g.outside_by_m)} m del área de ${site.name}`;
  }
  return g.within
    ? `Ubicación confirmada · a ${Math.round(g.distance_m)} m de ${site.name}`
    : `Fuera de tu sede · a ${Math.round(g.distance_m)} m de ${site.name}`;
}
