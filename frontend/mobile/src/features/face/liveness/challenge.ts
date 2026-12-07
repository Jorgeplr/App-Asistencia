// Máquina de estados de prueba de vida activa. TypeScript PURO (sin imports de React Native)
// para poder probarla en Jest. Se alimenta con muestras del detector de rostros + timestamps.

import type { LivenessResult, LivenessStep } from '@/shared/api/types';

export type { LivenessResult, LivenessStep };

export const ALL_STEPS: readonly LivenessStep[] = ['blink', 'turn_left', 'turn_right', 'smile'];

/** Muestra de un frame. `yaw` usa la convención `userYaw` de `./yaw.ts` (+ = derecha del usuario). */
export interface FaceSample {
  faces: number;
  leftEye: number | null;
  rightEye: number | null;
  smile: number | null;
  yaw: number;
  centered: boolean;
}

export interface ChallengeConfig {
  frontalMaxYaw: number;
  turnMinYaw: number;
  eyeClosedMax: number;
  eyeOpenMin: number;
  smileMin: number;
  stepTimeoutMs: number;
  totalTimeoutMs: number;
  /** Tiempo para volver al frente tras completar los pasos. */
  returnTimeoutMs: number;
}

export const DEFAULT_CONFIG: ChallengeConfig = {
  frontalMaxYaw: 10,
  turnMinYaw: 20,
  eyeClosedMax: 0.3,
  eyeOpenMin: 0.7,
  smileMin: 0.7,
  stepTimeoutMs: 6_000,
  totalTimeoutMs: 15_000,
  returnTimeoutMs: 6_000,
};

export type ChallengePhase = 'positioning' | 'step' | 'return_frontal' | 'passed' | 'failed';

export type FailureReason = 'step_timeout' | 'total_timeout' | 'multiple_faces';

export interface ChallengeSnapshot {
  phase: ChallengePhase;
  steps: LivenessStep[];
  /** Índice del paso actual (0-based); igual a `steps.length` al terminar los pasos. */
  stepIndex: number;
  currentStep: LivenessStep | null;
  /** Texto en español para mostrar al usuario. */
  instruction: string;
  failure: FailureReason | null;
  /** ms restantes del paso actual (o `null`). */
  stepRemainingMs: number | null;
}

export const STEP_INSTRUCTIONS: Record<LivenessStep, string> = {
  blink: 'Parpadea lentamente',
  turn_left: 'Gira la cabeza hacia tu izquierda',
  turn_right: 'Gira la cabeza hacia tu derecha',
  smile: 'Sonríe',
};

export const FAILURE_MESSAGES: Record<FailureReason, string> = {
  step_timeout: 'Se acabó el tiempo del paso. Inténtalo de nuevo.',
  total_timeout: 'Se acabó el tiempo de la verificación. Inténtalo de nuevo.',
  multiple_faces: 'Se detectó más de un rostro. Solo debe aparecer una persona.',
};

/** Elige `count` pasos distintos al azar (Fisher–Yates parcial). */
export function pickSteps(random: () => number = Math.random, count = 2): LivenessStep[] {
  const pool = [...ALL_STEPS];
  const n = Math.min(count, pool.length);
  for (let i = 0; i < n; i++) {
    const j = i + Math.floor(random() * (pool.length - i));
    const tmp = pool[i]!;
    pool[i] = pool[j]!;
    pool[j] = tmp;
  }
  return pool.slice(0, n);
}

export interface ChallengeOptions {
  random?: () => number;
  /** Fuerza los pasos (tests). */
  steps?: LivenessStep[];
  config?: Partial<ChallengeConfig>;
}

export class LivenessChallenge {
  readonly steps: LivenessStep[];
  private readonly cfg: ChallengeConfig;
  private phase: ChallengePhase = 'positioning';
  private stepIndex = 0;
  private startedAt: number | null = null;
  private stepStartedAt: number | null = null;
  private stepsDoneAt: number | null = null;
  private finishedAt: number | null = null;
  private eyesClosedSeen = false;
  private failure: FailureReason | null = null;
  private hint: string | null = null;
  private lastNow = 0;

  constructor(options: ChallengeOptions = {}) {
    this.cfg = { ...DEFAULT_CONFIG, ...options.config };
    this.steps = options.steps ? [...options.steps] : pickSteps(options.random);
  }

  /** Procesa un frame. */
  feed(sample: FaceSample, now: number): ChallengeSnapshot {
    this.lastNow = now;
    if (this.phase === 'passed' || this.phase === 'failed') return this.snapshot();
    if (this.checkTimeouts(now)) return this.snapshot();

    switch (this.phase) {
      case 'positioning':
        this.onPositioning(sample, now);
        break;
      case 'step':
        this.onStep(sample, now);
        break;
      case 'return_frontal':
        this.onReturnFrontal(sample, now);
        break;
    }
    return this.snapshot();
  }

  /** Revisa timeouts sin frame nuevo (p. ej. si la cámara deja de entregar muestras). */
  tick(now: number): ChallengeSnapshot {
    this.lastNow = now;
    if (this.phase !== 'passed' && this.phase !== 'failed') this.checkTimeouts(now);
    return this.snapshot();
  }

  get isPassed(): boolean {
    return this.phase === 'passed';
  }

  get isFinished(): boolean {
    return this.phase === 'passed' || this.phase === 'failed';
  }

  /** Resultado para el campo `liveness` del contrato. */
  result(): LivenessResult {
    const end = this.finishedAt ?? this.lastNow;
    return {
      passed: this.phase === 'passed',
      steps: [...this.steps],
      duration_ms: this.startedAt === null ? 0 : Math.max(0, Math.round(end - this.startedAt)),
    };
  }

  snapshot(): ChallengeSnapshot {
    const currentStep = this.phase === 'step' ? (this.steps[this.stepIndex] ?? null) : null;
    let stepRemainingMs: number | null = null;
    if (this.phase === 'step' && this.stepStartedAt !== null && this.startedAt !== null) {
      stepRemainingMs = Math.max(
        0,
        Math.min(
          this.stepStartedAt + this.cfg.stepTimeoutMs - this.lastNow,
          this.startedAt + this.cfg.totalTimeoutMs - this.lastNow,
        ),
      );
    }
    return {
      phase: this.phase,
      steps: [...this.steps],
      stepIndex: this.stepIndex,
      currentStep,
      instruction: this.instruction(currentStep),
      failure: this.failure,
      stepRemainingMs,
    };
  }

  // ---------------------------------------------------------------------------

  private instruction(currentStep: LivenessStep | null): string {
    switch (this.phase) {
      case 'positioning':
        return this.hint ?? 'Ubica tu rostro dentro del óvalo y mira al frente';
      case 'step':
        return this.hint ?? (currentStep ? STEP_INSTRUCTIONS[currentStep] : '');
      case 'return_frontal':
        return this.hint ?? 'Ahora vuelve a mirar al frente';
      case 'passed':
        return 'Listo, no te muevas';
      case 'failed':
        return this.failure ? FAILURE_MESSAGES[this.failure] : 'Verificación fallida';
    }
  }

  private isFrontal(s: FaceSample): boolean {
    return s.faces === 1 && s.centered && Math.abs(s.yaw) < this.cfg.frontalMaxYaw;
  }

  private positioningHint(s: FaceSample): string | null {
    if (s.faces === 0) return 'No vemos tu rostro. Ubícalo dentro del óvalo';
    if (s.faces > 1) return 'Solo debe aparecer una persona frente a la cámara';
    if (!s.centered) return 'Centra tu rostro dentro del óvalo';
    if (Math.abs(s.yaw) >= this.cfg.frontalMaxYaw) return 'Mira de frente a la cámara';
    return null;
  }

  private onPositioning(s: FaceSample, now: number): void {
    if (!this.isFrontal(s)) {
      this.hint = this.positioningHint(s);
      return;
    }
    this.hint = null;
    this.startedAt = now;
    this.phase = 'step';
    this.startStep(now);
  }

  private startStep(now: number): void {
    this.stepStartedAt = now;
    this.eyesClosedSeen = false;
  }

  private onStep(s: FaceSample, now: number): void {
    if (s.faces > 1) {
      this.fail('multiple_faces', now);
      return;
    }
    if (s.faces === 0) {
      // Rostro perdido: se reinicia el paso actual (progreso y temporizador del paso).
      this.hint = 'No vemos tu rostro. Vuelve al óvalo';
      this.startStep(now);
      return;
    }
    this.hint = null;
    const step = this.steps[this.stepIndex];
    if (step && this.stepSatisfied(step, s)) {
      this.stepIndex += 1;
      if (this.stepIndex >= this.steps.length) {
        this.phase = 'return_frontal';
        this.stepsDoneAt = now;
        this.stepStartedAt = null;
        // Si ya está de frente (p. ej. último paso parpadeo), pasa de inmediato.
        if (this.isFrontal(s)) this.pass(now);
      } else {
        this.startStep(now);
      }
    }
  }

  private stepSatisfied(step: LivenessStep, s: FaceSample): boolean {
    switch (step) {
      case 'blink': {
        if (s.leftEye === null || s.rightEye === null) return false;
        if (s.leftEye < this.cfg.eyeClosedMax && s.rightEye < this.cfg.eyeClosedMax) {
          this.eyesClosedSeen = true;
          return false;
        }
        return (
          this.eyesClosedSeen && s.leftEye > this.cfg.eyeOpenMin && s.rightEye > this.cfg.eyeOpenMin
        );
      }
      case 'turn_left':
        return s.yaw < -this.cfg.turnMinYaw;
      case 'turn_right':
        return s.yaw > this.cfg.turnMinYaw;
      case 'smile':
        return s.smile !== null && s.smile > this.cfg.smileMin;
    }
  }

  private onReturnFrontal(s: FaceSample, now: number): void {
    if (s.faces > 1) {
      this.fail('multiple_faces', now);
      return;
    }
    if (this.isFrontal(s)) {
      this.pass(now);
      return;
    }
    this.hint =
      s.faces === 0 ? 'No vemos tu rostro. Vuelve al óvalo' : 'Ahora vuelve a mirar al frente';
  }

  /** Devuelve `true` si terminó por timeout. */
  private checkTimeouts(now: number): boolean {
    if (this.phase === 'step' && this.startedAt !== null && this.stepStartedAt !== null) {
      if (now - this.startedAt > this.cfg.totalTimeoutMs) {
        this.fail('total_timeout', now);
        return true;
      }
      if (now - this.stepStartedAt > this.cfg.stepTimeoutMs) {
        this.fail('step_timeout', now);
        return true;
      }
    }
    if (this.phase === 'return_frontal' && this.stepsDoneAt !== null) {
      if (now - this.stepsDoneAt > this.cfg.returnTimeoutMs) {
        this.fail('step_timeout', now);
        return true;
      }
    }
    return false;
  }

  private pass(now: number): void {
    this.phase = 'passed';
    this.finishedAt = now;
    this.hint = null;
  }

  private fail(reason: FailureReason, now: number): void {
    this.phase = 'failed';
    this.failure = reason;
    this.finishedAt = now;
    this.hint = null;
  }
}
