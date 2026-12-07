import {
  ALL_STEPS,
  LivenessChallenge,
  pickSteps,
  STEP_INSTRUCTIONS,
  type FaceSample,
  type LivenessStep,
} from '../challenge';

const frontal: FaceSample = {
  faces: 1,
  leftEye: 0.95,
  rightEye: 0.95,
  smile: 0.05,
  yaw: 0,
  centered: true,
};
const s = (over: Partial<FaceSample>): FaceSample => ({ ...frontal, ...over });

/** Alimenta una secuencia de muestras cada `dt` ms y devuelve el último snapshot. */
function run(c: LivenessChallenge, samples: FaceSample[], t0: number, dt = 100) {
  let t = t0;
  let snap = c.snapshot();
  for (const sample of samples) {
    snap = c.feed(sample, t);
    t += dt;
  }
  return { snap, t };
}

describe('pickSteps', () => {
  it('elige 2 pasos distintos y válidos', () => {
    for (let i = 0; i < 200; i++) {
      const steps = pickSteps();
      expect(steps).toHaveLength(2);
      expect(new Set(steps).size).toBe(2);
      steps.forEach((st) => expect(ALL_STEPS).toContain(st));
    }
  });

  it('es determinista con un random inyectado y cubre todos los pasos', () => {
    expect(pickSteps(() => 0)).toEqual(['blink', 'turn_left']);
    expect(pickSteps(() => 0.999)).toEqual(['smile', 'blink']);
    const seen = new Set<LivenessStep>();
    for (let i = 0; i < 300; i++) pickSteps().forEach((st) => seen.add(st));
    expect(seen.size).toBe(4);
  });
});

describe('LivenessChallenge', () => {
  it('no arranca hasta tener un rostro centrado y de frente', () => {
    const c = new LivenessChallenge({ steps: ['smile', 'blink'] });
    expect(c.feed(s({ faces: 0 }), 0).phase).toBe('positioning');
    expect(c.feed(s({ faces: 2 }), 100).phase).toBe('positioning');
    expect(c.feed(s({ centered: false }), 200).instruction).toMatch(/Centra/);
    expect(c.feed(s({ yaw: 15 }), 300).instruction).toMatch(/de frente/);
    const snap = c.feed(frontal, 400);
    expect(snap.phase).toBe('step');
    expect(snap.currentStep).toBe('smile');
    expect(snap.instruction).toBe(STEP_INSTRUCTIONS.smile);
  });

  it('camino feliz: parpadeo + giro a la izquierda + volver al frente', () => {
    const c = new LivenessChallenge({ steps: ['blink', 'turn_left'] });
    const { snap: afterBlink, t } = run(
      c,
      [
        frontal, // arranca (t=1000)
        s({ leftEye: 0.5, rightEye: 0.5 }),
        s({ leftEye: 0.1, rightEye: 0.2 }), // ojos cerrados
        s({ leftEye: 0.9, rightEye: 0.85 }), // abiertos → parpadeo OK
      ],
      1000,
    );
    expect(afterBlink.stepIndex).toBe(1);
    expect(afterBlink.currentStep).toBe('turn_left');

    // Girar a la derecha NO cumple "izquierda".
    expect(c.feed(s({ yaw: 30 }), t).stepIndex).toBe(1);
    const turned = c.feed(s({ yaw: -25, centered: false }), t + 100);
    expect(turned.phase).toBe('return_frontal');
    expect(turned.instruction).toMatch(/frente/);

    // Aún girado: no pasa.
    expect(c.feed(s({ yaw: -15 }), t + 200).phase).toBe('return_frontal');
    const done = c.feed(frontal, t + 300);
    expect(done.phase).toBe('passed');

    const result = c.result();
    expect(result).toEqual({ passed: true, steps: ['blink', 'turn_left'], duration_ms: t + 300 - 1000 });
  });

  it('parpadeo requiere ojos cerrados y luego abiertos (no basta con ojos abiertos)', () => {
    const c = new LivenessChallenge({ steps: ['blink', 'smile'] });
    run(c, [frontal, frontal, frontal, s({ leftEye: 0.1, rightEye: 0.9 })], 0);
    expect(c.snapshot().stepIndex).toBe(0);
    c.feed(s({ leftEye: 0.2, rightEye: 0.25 }), 500);
    expect(c.feed(frontal, 600).stepIndex).toBe(1);
  });

  it('giro a la derecha y sonrisa', () => {
    const c = new LivenessChallenge({ steps: ['turn_right', 'smile'] });
    const { snap } = run(c, [frontal, s({ yaw: 21 }), s({ smile: 0.69 }), s({ smile: 0.8 })], 0);
    // La sonrisa se cumple de frente → pasa directo.
    expect(snap.phase).toBe('passed');
    expect(c.result().passed).toBe(true);
  });

  it('falla por timeout de paso (6 s)', () => {
    const c = new LivenessChallenge({ steps: ['smile', 'blink'] });
    c.feed(frontal, 0);
    expect(c.feed(frontal, 5_900).phase).toBe('step');
    const snap = c.feed(frontal, 6_001);
    expect(snap.phase).toBe('failed');
    expect(snap.failure).toBe('step_timeout');
    expect(c.result().passed).toBe(false);
  });

  it('falla por timeout total (15 s) aunque cada paso esté en plazo', () => {
    const c = new LivenessChallenge({ steps: ['turn_left', 'blink'] });
    c.feed(frontal, 0);
    // Pierde el rostro periódicamente: reinicia el paso (y su reloj) pero el total sigue corriendo.
    for (let t = 1_000; t <= 15_000; t += 1_000) {
      c.feed(s({ faces: t % 5_000 === 0 ? 0 : 1 }), t);
    }
    const snap = c.feed(frontal, 15_100);
    expect(snap.phase).toBe('failed');
    expect(snap.failure).toBe('total_timeout');
  });

  it('tick() detecta timeouts sin frames nuevos', () => {
    const c = new LivenessChallenge({ steps: ['smile', 'blink'] });
    c.feed(frontal, 0);
    expect(c.tick(3_000).phase).toBe('step');
    expect(c.tick(6_500).failure).toBe('step_timeout');
  });

  it('más de un rostro durante un paso → falla', () => {
    const c = new LivenessChallenge({ steps: ['smile', 'blink'] });
    c.feed(frontal, 0);
    const snap = c.feed(s({ faces: 2 }), 100);
    expect(snap.phase).toBe('failed');
    expect(snap.failure).toBe('multiple_faces');
    // Una vez terminado ignora más muestras.
    expect(c.feed(s({ smile: 0.99 }), 200).phase).toBe('failed');
  });

  it('más de un rostro al volver al frente → falla', () => {
    const c = new LivenessChallenge({ steps: ['turn_left', 'turn_right'] });
    run(c, [frontal, s({ yaw: -30 }), s({ yaw: 30 })], 0);
    expect(c.snapshot().phase).toBe('return_frontal');
    expect(c.feed(s({ faces: 3 }), 500).failure).toBe('multiple_faces');
  });

  it('perder el rostro reinicia el paso actual (progreso y reloj del paso)', () => {
    const c = new LivenessChallenge({ steps: ['blink', 'smile'] });
    c.feed(frontal, 0);
    c.feed(s({ leftEye: 0.1, rightEye: 0.1 }), 1_000); // ojos cerrados vistos
    const lost = c.feed(s({ faces: 0 }), 5_000); // se pierde el rostro → reinicia paso
    expect(lost.phase).toBe('step');
    expect(lost.instruction).toMatch(/No vemos tu rostro/);
    // Abrir ojos ya no completa el parpadeo: el cierre previo se olvidó.
    expect(c.feed(frontal, 5_100).stepIndex).toBe(0);
    // El reloj del paso se reinició en t=5000: a t=10500 (>6 s desde 0, <6 s desde 5000) sigue vivo.
    expect(c.feed(frontal, 10_500).phase).toBe('step');
    c.feed(s({ leftEye: 0.1, rightEye: 0.1 }), 10_600);
    expect(c.feed(frontal, 10_700).stepIndex).toBe(1);
  });

  it('timeout al no volver al frente tras los pasos', () => {
    const c = new LivenessChallenge({ steps: ['turn_left', 'turn_right'] });
    run(c, [frontal, s({ yaw: -30 }), s({ yaw: 30 })], 0);
    expect(c.feed(s({ yaw: 30 }), 6_000).phase).toBe('return_frontal');
    expect(c.feed(s({ yaw: 30 }), 6_300).failure).toBe('step_timeout');
  });

  it('usa pasos aleatorios distintos por defecto', () => {
    const c = new LivenessChallenge({ random: () => 0.5 });
    expect(c.steps).toHaveLength(2);
    expect(new Set(c.steps).size).toBe(2);
  });

  it('duration_ms es 0 si nunca empezó', () => {
    const c = new LivenessChallenge({ steps: ['smile', 'blink'] });
    c.feed(s({ faces: 0 }), 1234);
    expect(c.result()).toEqual({ passed: false, steps: ['smile', 'blink'], duration_ms: 0 });
  });
});
