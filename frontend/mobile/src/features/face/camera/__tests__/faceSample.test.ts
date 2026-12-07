import { poseHint } from '@/features/face/liveness/poses';
import { ML_KIT_YAW_SIGN, toUserYaw } from '@/features/face/liveness/yaw';
import { effectiveNextKind } from '@/features/attendance/offline/nextKind';

import { toFaceSample, type DetectedFace } from '../faceSample';

const face = (over: Partial<DetectedFace> = {}): DetectedFace => ({
  bounds: { x: 120, y: 200, width: 240, height: 300 },
  leftEyeOpenProbability: 0.9,
  rightEyeOpenProbability: 0.8,
  smilingProbability: 0.1,
  yawAngle: 0,
  frameWidth: 480,
  frameHeight: 700,
  ...over,
});

describe('toUserYaw (convención única de signo)', () => {
  it('aplica el signo por plataforma', () => {
    expect(toUserYaw(25, 'android')).toBe(25 * ML_KIT_YAW_SIGN.android);
    expect(toUserYaw(25, 'ios')).toBe(25 * ML_KIT_YAW_SIGN.ios);
    expect(Object.is(toUserYaw(0, 'android'), -0)).toBe(false);
  });
});

describe('toFaceSample', () => {
  it('sin rostros', () => {
    expect(toFaceSample([], 'android').sample).toMatchObject({ faces: 0, centered: false });
  });

  it('rostro centrado', () => {
    const { sample } = toFaceSample([face()], 'android');
    expect(sample).toMatchObject({ faces: 1, leftEye: 0.9, rightEye: 0.8, smile: 0.1, centered: true });
  });

  it('rostro desplazado o muy lejos no está centrado', () => {
    expect(toFaceSample([face({ bounds: { x: 0, y: 200, width: 150, height: 200 } })], 'android').sample.centered).toBe(false);
    expect(toFaceSample([face({ bounds: { x: 220, y: 330, width: 40, height: 50 } })], 'android').sample.centered).toBe(false);
  });

  it('probabilidades ausentes → null', () => {
    const { sample } = toFaceSample(
      [face({ leftEyeOpenProbability: undefined, smilingProbability: undefined })],
      'ios',
    );
    expect(sample.leftEye).toBeNull();
    expect(sample.smile).toBeNull();
  });

  it('cuenta múltiples rostros', () => {
    expect(toFaceSample([face(), face()], 'android').sample.faces).toBe(2);
  });
});

describe('poseHint', () => {
  const base = { faces: 1, leftEye: 0.9, rightEye: 0.9, smile: 0, yaw: 0, centered: true };
  it('valida frente / izquierda / derecha', () => {
    expect(poseHint('front', base)).toBeNull();
    expect(poseHint('front', { ...base, yaw: 12 })).toMatch(/frente/);
    expect(poseHint('left', { ...base, yaw: -30 })).toBeNull();
    expect(poseHint('left', { ...base, yaw: 30 })).toMatch(/izquierda/);
    expect(poseHint('right', { ...base, yaw: 30 })).toBeNull();
    expect(poseHint('right', { ...base, yaw: 70 })).toMatch(/Demasiado/);
    expect(poseHint('front', { ...base, faces: 2 })).toMatch(/una persona/);
  });
});

describe('effectiveNextKind', () => {
  it('usa next_kind del servidor si no hay cola', () => {
    expect(effectiveNextKind('check_out', null, [])).toBe('check_out');
  });
  it('invierte según la marcación en cola más reciente', () => {
    const last = { captured_at: '2026-12-04T08:00:00-05:00' };
    const queued = [
      { kind: 'check_out' as const, captured_at: '2026-12-04T17:00:00-05:00', status: 'queued' },
      { kind: 'check_in' as const, captured_at: '2026-12-05T08:00:00-05:00', status: 'failed' },
    ];
    expect(effectiveNextKind('check_out', last, queued)).toBe('check_in');
  });
});
