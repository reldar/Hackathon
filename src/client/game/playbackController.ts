/**
 * Dino Dash — 400 ms Step Playback Controller (H6 · PRD R12, R13, R16 · BG §12)
 *
 * `computePlaybackFrame` is a pure function of (level, server-verified result, elapsed ms):
 * it never re-implements rules, it only reads the `sim.ts` trace. `createPlaybackController`
 * is a thin requestAnimationFrame driver around it with fast-forward and skip.
 *
 * Step phases follow `motion.phases` (0–160 player, 160–220 twig, 220–360 dinos, 360–400 check),
 * scaled to `motion.stepFastMs` while fast-forwarding.
 */

import { color, motion } from '../../brand/tokens';
import type { SimulationState } from '../../shared/sim';
import type {
  Coord,
  DinoRuntimeState,
  LevelDefinition,
  SimulationResult,
  StepTrace,
} from '../../shared/types';
import type {
  BoardRenderEffects,
  FractionalCoord,
  LeafConfettiParticle,
} from '../renderer/boardRenderer';

export type PlaybackPhase =
  | 'player'
  | 'twig'
  | 'dinos'
  | 'check'
  | 'caught'
  | 'escaped'
  | 'rewind'
  | 'done';

export interface PlaybackFrame {
  readonly state: SimulationState;
  readonly effects: BoardRenderEffects;
  readonly phase: PlaybackPhase;
  /** 1-based step currently animating (0 before the first step or during rewind). */
  readonly step: number;
  readonly done: boolean;
}

export interface PlaybackTiming {
  readonly stepMs: number;
  readonly reducedMotion: boolean;
}

/** Caught sequence: 150 ms freeze, flash, lunge, CHOMP, shake, hat arc. */
export const CAUGHT_SEQUENCE_MS = 900;
/** Escaped sequence: helicopter drop-in, board, lift-off, leaf confetti. */
export const ESCAPED_SEQUENCE_MS = 1400;
/** Reduced motion: per-step position cross-fade window (BG §12.4). */
export const REDUCED_FADE_MS = 120;
/** Reduced motion: outcome is shown as a single 120 ms cross-fade step (BG §12.4). */
export const REDUCED_OUTCOME_MS = 120;
/** Rewind slide-back duration from current/final board positions to step 0 (BG §12.3). */
export const REWIND_DURATION_MS = 240;

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpCoord = (a: Coord, b: Coord, t: number): FractionalCoord => ({
  x: lerp(a.x, b.x, t),
  y: lerp(a.y, b.y, t),
});
const easeOut = (t: number) => 1 - (1 - t) * (1 - t);

function stateAt(
  trace: StepTrace,
  dinos: readonly DinoRuntimeState[],
  playerPos: Coord,
): SimulationState {
  return {
    step: trace.step,
    playerPos,
    playerFacing: trace.playerFacing,
    hasBackpack: trace.hasBackpack,
    isHidden: trace.isHidden,
    dinos,
  };
}

const CONFETTI_PALETTE: ReadonlyArray<readonly [string, string]> = [
  [color.escape500, color.amber400],
  [color.amber400, color.sand50],
  [color.pack500, color.raptor500],
  [color.mint500, color.fern200],
  [color.fern400, color.ranger500],
  [color.white, color.sand200],
];

const CONFETTI_SHAPES = ['rect', 'rect', 'rect', 'square', 'rect', 'ribbon', 'circle', 'rect', 'square', 'ribbon'] as const;

function hash01(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Real-life party-popper paper confetti physics:
 * explosive upward-biased launch cone -> strong exponential air drag -> buoyant low-terminal flutter
 * with coupled sideways pendulum rock and 3D end-over-end tumbling.
 */
function confettiAt(tile: Coord, t: number): LeafConfettiParticle[] {
  const progress = clamp01(t);
  const sec = progress * 0.9; // ~900 ms active flight over the board
  const count = 52;

  return Array.from({ length: count }, (_, i) => {
    const r1 = hash01(i * 3 + 1);
    const r2 = hash01(i * 3 + 2);
    const r3 = hash01(i * 3 + 3);
    const r4 = hash01(i * 5 + 7);

    // Upward party-popper spray cone (-164 deg .. -16 deg) fanning generously around the helicopter
    const spreadAngle = -Math.PI * 0.91 + r1 * (Math.PI * 0.82);
    const speed = 5.0 + r2 * 8.4; // tiles/sec initial pop impulse
    const vx0 = Math.cos(spreadAngle) * speed;
    const vy0 = Math.sin(spreadAngle) * speed - (1.8 + r3 * 2.6);

    // Paper aerodynamics: strong air drag kills launch impulse fast, then gentle terminal drift down
    const drag = 3.2 + r4 * 2.0;
    const dragIntegral = (1 - Math.exp(-drag * sec)) / drag;
    const terminalFall = 1.85 + r3 * 1.4; // slow buoyant paper descent (tiles/sec)
    const fallY = terminalFall * Math.max(0, sec - dragIntegral * 0.72);

    // Coupled aerodynamic leaf-flutter sway as pieces slow down near apex & descend
    const flutterRamp = clamp01((progress - 0.14) / 0.36);
    const flutterFreq = 7.5 + r2 * 6.5;
    const flutterPhase = r1 * Math.PI * 2;
    const flutterAmp = (0.14 + r4 * 0.22) * flutterRamp;
    const swayX = Math.sin(flutterFreq * sec + flutterPhase) * flutterAmp;
    const bankAngle = Math.cos(flutterFreq * sec + flutterPhase) * 0.65 * flutterRamp;

    // 3D tumbling flip + spin
    const shape = CONFETTI_SHAPES[i % CONFETTI_SHAPES.length]!;
    const tilt = r3 * Math.PI * 2 + (8.5 + r4 * 9.5) * sec;
    const spin = (r1 - 0.5) * 6.5 * dragIntegral;
    const angle = spreadAngle + Math.PI * 0.5 + spin + bankAngle;

    // Individual staggered tail fade so pieces finish naturally instead of vanishing together
    const fadeStart = 0.66 + r4 * 0.16;
    const alpha = progress < fadeStart ? 1 : clamp01((1 - progress) / Math.max(0.08, 1 - fadeStart));
    const scale = 0.88 + r2 * 0.5; // 0.88x..1.38x depth variation
    const [front, back] = CONFETTI_PALETTE[i % CONFETTI_PALETTE.length]!;

    return {
      x: tile.x + 0.5 + vx0 * dragIntegral + swayX,
      y: tile.y + 0.45 + vy0 * dragIntegral + fallY,
      angle,
      color: front,
      backColor: back,
      shape,
      tilt,
      scale,
      radius: scale,
      alpha,
    };
  });
}

/** Total playback length in ms for a result at the given timing. */
export function playbackDurationMs(result: SimulationResult, timing: PlaybackTiming): number {
  const outcomeMs = timing.reducedMotion
    ? REDUCED_OUTCOME_MS
    : result.escaped
      ? ESCAPED_SEQUENCE_MS
      : result.caught && result.caught.reason !== 'out_of_steps'
        ? CAUGHT_SEQUENCE_MS
        : 0;
  return result.steps.length * timing.stepMs + outcomeMs;
}

/**
 * Pure frame for `elapsedMs` into playback. Step-0 state comes from `initial`
 * (`createInitialState(level)`), so a zero-step result still renders.
 */
export function computePlaybackFrame(
  level: LevelDefinition,
  initial: SimulationState,
  result: SimulationResult,
  elapsedMs: number,
  timing: PlaybackTiming,
): PlaybackFrame {
  const { stepMs, reducedMotion } = timing;
  const steps = result.steps;
  const stepsMs = steps.length * stepMs;
  const reduced = { reducedMotion };

  if (steps.length === 0) {
    return { state: initial, effects: reduced, phase: 'done', step: 0, done: true };
  }

  const total = playbackDurationMs(result, timing);
  if (elapsedMs < stepsMs) {
    const index = Math.max(0, Math.floor(elapsedMs / stepMs));
    const trace = steps[index]!;
    const local = (elapsedMs - index * stepMs) / stepMs; // 0..1 within the step
    const scale = (ms: number) => ms / motion.stepMs;
    const [, playerEnd] = motion.phases.player;
    const [, twigEnd] = motion.phases.twig;
    const [, dinosEnd] = motion.phases.dinos;

    if (reducedMotion) {
      const prevTrace = index > 0 ? steps[index - 1]! : null;
      const fromState = prevTrace
        ? stateAt(prevTrace, prevTrace.dinosAfter, prevTrace.playerAfter)
        : initial;
      const toState = stateAt(trace, trace.dinosAfter, trace.playerAfter);
      const localMs = elapsedMs - index * stepMs;
      const fadeMs = Math.min(REDUCED_FADE_MS, stepMs);
      const isFading = fadeMs > 0 && localMs <= fadeMs;
      const fadeProgress = fadeMs > 0 ? clamp01(localMs / fadeMs) : 1;

      return {
        state: toState,
        effects: {
          ...reduced,
          alertDinoIds: trace.alertedDinoIds,
          ...(isFading ? { crossFade: { fromState, progress: fadeProgress } } : {}),
        },
        phase: local < scale(dinosEnd) ? 'player' : 'check',
        step: trace.step,
        done: false,
      };
    }

    const moved = trace.playerBefore.x !== trace.playerAfter.x || trace.playerBefore.y !== trace.playerAfter.y;

    if (local < scale(playerEnd)) {
      const t = local / scale(playerEnd);
      return {
        state: stateAt(trace, trace.dinosBefore, trace.playerAfter),
        effects: {
          ...reduced,
          playerRenderPos: lerpCoord(trace.playerBefore, trace.playerAfter, easeOut(t)),
          playerHopPx: moved ? Math.sin(t * Math.PI) * 4 : 0,
          playerVisualState: trace.isHidden ? 'hidden' : moved ? 'walk' : 'idle',
          playerWalkFrame: t < 0.5 ? 0 : 1,
        },
        phase: 'player',
        step: trace.step,
        done: false,
      };
    }

    // Twig phase onward: alerted dinos have snapped to face the twig (they hold their tile).
    const alerted = new Set(trace.alertedDinoIds);
    const twigDinos = trace.dinosBefore.map((d, i) =>
      alerted.has(d.id) ? trace.dinosAfter[i] ?? d : d,
    );

    if (local < scale(twigEnd)) {
      const t = (local - scale(playerEnd)) / (scale(twigEnd) - scale(playerEnd));
      return {
        state: stateAt(trace, twigDinos, trace.playerAfter),
        effects: {
          ...reduced,
          twigRing: trace.triggeredTwig ? { tile: trace.playerAfter, progress: t } : null,
          alertDinoIds: trace.alertedDinoIds,
          dinoStateById: Object.fromEntries(trace.alertedDinoIds.map((id) => [id, 'alert' as const])),
        },
        phase: 'twig',
        step: trace.step,
        done: false,
      };
    }

    if (local < scale(dinosEnd)) {
      const t = (local - scale(twigEnd)) / (scale(dinosEnd) - scale(twigEnd));
      // Smooth rotation envelope: turns into vertical travel (0 -> 1) and rotates back upright (1 -> 0) as it lands.
      const rotEnv =
        t <= 0 || t >= 1
          ? 0
          : t < 0.2
            ? easeOut(t / 0.2)
            : t > 0.78
              ? easeOut((1 - t) / 0.22)
              : 1;
      const verticalTiltRad = (24 * Math.PI) / 180;
      const dinoWalkRotationById = Object.fromEntries(
        trace.dinosAfter.map((d, i) => {
          const prev = trace.dinosBefore[i]!.pos;
          const dx = d.pos.x - prev.x;
          const dy = d.pos.y - prev.y;
          const targetRad = dx === 0 && dy !== 0 ? (dy < 0 ? -verticalTiltRad : verticalTiltRad) : 0;
          return [d.id, targetRad * rotEnv] as const;
        }),
      );
      return {
        state: stateAt(trace, trace.dinosAfter, trace.playerAfter),
        effects: {
          ...reduced,
          alertDinoIds: trace.alertedDinoIds,
          dinoRenderPosById: Object.fromEntries(
            trace.dinosAfter.map((d, i) => [d.id, lerpCoord(trace.dinosBefore[i]!.pos, d.pos, easeOut(t))]),
          ),
          dinoWalkFrameById: Object.fromEntries(trace.dinosAfter.map((d) => [d.id, t < 0.5 ? 0 : 1] as const)),
          dinoWalkRotationById,
          dinoSquashById: Object.fromEntries(
            trace.dinosAfter.filter((d) => d.kind === 'trex').map((d) => [d.id, t > 0.85 ? 1 - t : 0]),
          ),
        },
        phase: 'dinos',
        step: trace.step,
        done: false,
      };
    }

    return {
      state: stateAt(trace, trace.dinosAfter, trace.playerAfter),
      effects: { ...reduced, alertDinoIds: trace.alertedDinoIds },
      phase: 'check',
      step: trace.step,
      done: false,
    };
  }

  // Outcome sequences play on the final trace.
  const last = steps[steps.length - 1]!;
  const finalState = stateAt(last, last.dinosAfter, last.playerAfter);
  const done = elapsedMs >= total;
  const outMs = elapsedMs - stepsMs;

  if (result.escaped) {
    const t = clamp01(outMs / (reducedMotion ? REDUCED_OUTCOME_MS : ESCAPED_SEQUENCE_MS));
    return {
      state: finalState,
      effects: {
        ...reduced,
        playerVisualState: 'escaped',
        hidePlayer: !reducedMotion && t >= 0.55,
        helicopter: { tile: level.helipad, progress: reducedMotion ? 1 : t },
        confetti: reducedMotion || t < 0.42 ? [] : confettiAt(level.helipad, (t - 0.42) / 0.58),
      },
      phase: done ? 'done' : 'escaped',
      step: last.step,
      done,
    };
  }

  const caught = result.caught;
  if (!caught || caught.reason === 'out_of_steps') {
    return { state: finalState, effects: reduced, phase: 'done', step: last.step, done: true };
  }

  const dinoId = caught.dinoId;
  if (reducedMotion) {
    return {
      state: finalState,
      effects: {
        ...reduced,
        playerVisualState: 'caught',
        catchingDinoId: dinoId,
        caughtFlashTile: { tile: caught.tile, alpha: 1 },
        chompBurst: { tile: caught.tile, scale: 1, alpha: 1 },
      },
      phase: done ? 'done' : 'caught',
      step: last.step,
      done,
    };
  }

  // 0–150 freeze + cone flash · 150–400 half-tile lunge · 300–700 CHOMP burst + 6 px shake · 400–900 hat arc.
  const ms = Math.min(outMs, CAUGHT_SEQUENCE_MS);
  const dino = last.dinosAfter.find((d) => d.id === dinoId);
  const lungeT = clamp01((ms - 150) / 250);
  const lungePos = dino ? lerpCoord(dino.pos, lerpCoord(dino.pos, caught.tile, 0.5), easeOut(lungeT)) : null;
  const burstT = clamp01((ms - 300) / 400);
  const shakeT = clamp01((ms - 300) / motion.shake.ms);
  const shakeAmp = motion.shake.px * (1 - shakeT);
  return {
    state: finalState,
    effects: {
      ...reduced,
      playerVisualState: 'caught',
      catchingDinoId: dinoId,
      caughtFlashTile: { tile: caught.tile, alpha: ms < 150 ? (Math.floor(ms / 50) % 2 === 0 ? 1 : 0.4) : 1 },
      ...(dino && lungePos ? { dinoRenderPosById: { [dino.id]: lungePos }, dinoStateById: { [dino.id]: 'chomp' as const } } : {}),
      chompBurst: ms >= 300 ? { tile: caught.tile, scale: burstT < 0.3 ? lerp(0.4, 1.15, burstT / 0.3) : lerp(1.15, 1, (burstT - 0.3) / 0.7), alpha: 1 } : null,
      shakeOffset: shakeT > 0 && shakeT < 1 ? { x: Math.sin(shakeT * Math.PI * 2 * motion.shake.cycles) * shakeAmp, y: 0 } : null,
      hatArc: ms >= 400 ? { from: caught.tile, progress: clamp01((ms - 400) / 500) } : null,
    },
    phase: done ? 'done' : 'caught',
    step: last.step,
    done,
  };
}

/**
 * Pure interpolation frame sliding ranger and dinosaur sprites smoothly back
 * from `fromState` to step-0 `initial` positions over `REWIND_DURATION_MS` (240 ms),
 * or resetting in 0 ms when `reducedMotion` is true (BG §12.3, §12.4).
 */
export function computeRewindFrame(
  initial: SimulationState,
  fromState: SimulationState,
  elapsedMs: number,
  reducedMotion: boolean,
): PlaybackFrame {
  if (reducedMotion || elapsedMs >= REWIND_DURATION_MS) {
    const exactDinos = Object.fromEntries(
      initial.dinos.map((d) => [d.id, { x: d.pos.x, y: d.pos.y }]),
    );
    return {
      state: initial,
      effects: {
        reducedMotion,
        playerRenderPos: { x: initial.playerPos.x, y: initial.playerPos.y },
        dinoRenderPosById: exactDinos,
      },
      phase: 'done',
      step: 0,
      done: true,
    };
  }

  const t = easeOut(clamp01(Math.max(0, elapsedMs) / REWIND_DURATION_MS));
  const fromDinoById = new Map(fromState.dinos.map((d) => [d.id, d]));
  const dinoRenderPosById = Object.fromEntries(
    initial.dinos.map((d, idx) => {
      const fromDino = fromDinoById.get(d.id) ?? fromState.dinos[idx] ?? d;
      return [d.id, lerpCoord(fromDino.pos, d.pos, t)];
    }),
  );

  return {
    state: initial,
    effects: {
      reducedMotion: false,
      playerRenderPos: lerpCoord(fromState.playerPos, initial.playerPos, t),
      dinoRenderPosById,
    },
    phase: 'rewind',
    step: 0,
    done: false,
  };
}

export interface RewindControllerOptions {
  readonly initial: SimulationState;
  readonly fromState: SimulationState;
  readonly reducedMotion: boolean;
  readonly onFrame: (frame: PlaybackFrame) => void;
  readonly onDone: () => void;
}

export interface RewindController {
  stop(): void;
}

/** rAF driver for the 240 ms Rewind slide-back (instant 0 ms under reduced motion). */
export function createRewindController(opts: RewindControllerOptions): RewindController {
  let rafId = 0;
  let stopped = false;
  let elapsed = 0;
  let lastNow: number | null = null;

  const emit = (): boolean => {
    const frame = computeRewindFrame(opts.initial, opts.fromState, elapsed, opts.reducedMotion);
    opts.onFrame(frame);
    if (frame.done) {
      stopped = true;
      opts.onDone();
    }
    return frame.done;
  };

  if (opts.reducedMotion) {
    emit();
    return {
      stop() {
        stopped = true;
      },
    };
  }

  if (!emit()) {
    const tick = (now: number) => {
      if (stopped) return;
      if (lastNow !== null) elapsed += now - lastNow;
      lastNow = now;
      if (!emit()) rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
  }

  return {
    stop() {
      if (stopped) return;
      stopped = true;
      cancelAnimationFrame(rafId);
    },
  };
}

export interface PlaybackControllerOptions {
  readonly level: LevelDefinition;
  readonly initial: SimulationState;
  readonly result: SimulationResult;
  readonly reducedMotion: boolean;
  readonly onFrame: (frame: PlaybackFrame) => void;
  readonly onDone: () => void;
  /** Optional per-step hook (step sounds, M7). */
  readonly onStep?: (trace: StepTrace) => void;
  /** Optional hook fired once right as the outcome celebration/catch sequence starts (for synced win audio). */
  readonly onOutcome?: () => void;
  /** Checkpoint replay: steps `1..fastThroughStep` zip by at fast speed, then normal speed resumes. */
  readonly fastThroughStep?: number;
}

export interface PlaybackController {
  /** Toggle 120 ms steps (P1 fast-forward). */
  setFast(fast: boolean): void;
  /** Jump straight to the final frame. */
  skip(): void;
  stop(): void;
}

/** rAF driver. Elapsed time is re-based when speed changes so the current step never jumps. */
export function createPlaybackController(opts: PlaybackControllerOptions): PlaybackController {
  const fastThroughStep = Math.max(0, Math.trunc(opts.fastThroughStep ?? 0));
  let fast = fastThroughStep > 0;
  let autoFast = fast; // fast only because of the checkpoint zip
  let userFast = false; // the player pressed fast-forward
  let rafId = 0;
  let stopped = false;
  let elapsed = 0; // in "playback ms" at current speed
  let lastNow: number | null = null;
  let lastStep = 0;
  let outcomeFired = false;

  const timing = (): PlaybackTiming => ({
    stepMs: fast ? motion.stepFastMs : motion.stepMs,
    reducedMotion: opts.reducedMotion,
  });

  // Keep the same position in the step list when changing step length.
  const changeSpeed = (next: boolean) => {
    if (next === fast) return;
    const before = timing();
    const stepsMs = opts.result.steps.length * before.stepMs;
    const progress = elapsed < stepsMs ? elapsed / before.stepMs : null;
    fast = next;
    if (progress !== null) elapsed = progress * timing().stepMs;
    else elapsed = opts.result.steps.length * timing().stepMs + (elapsed - stepsMs);
  };

  const emit = (): boolean => {
    const frame = computePlaybackFrame(opts.level, opts.initial, opts.result, elapsed, timing());
    if (autoFast && frame.step > fastThroughStep) {
      autoFast = false;
      if (!userFast) changeSpeed(false); // past the checkpoint: back to normal speed
    }
    if (frame.step > lastStep && opts.onStep) {
      for (let s = lastStep + 1; s <= frame.step; s += 1) opts.onStep(opts.result.steps[s - 1]!);
    }
    lastStep = Math.max(lastStep, frame.step);
    if (!outcomeFired && (frame.phase === 'escaped' || frame.phase === 'caught')) {
      outcomeFired = true;
      opts.onOutcome?.();
    }
    opts.onFrame(frame);
    if (frame.done) {
      stopped = true;
      opts.onDone();
    }
    return frame.done;
  };

  const tick = (now: number) => {
    if (stopped) return;
    if (lastNow !== null) elapsed += now - lastNow;
    lastNow = now;
    if (!emit()) rafId = requestAnimationFrame(tick);
  };
  rafId = requestAnimationFrame(tick);

  return {
    setFast(next) {
      if (stopped) return;
      userFast = next;
      changeSpeed(next || autoFast);
    },
    skip() {
      if (stopped) return;
      cancelAnimationFrame(rafId);
      elapsed = playbackDurationMs(opts.result, timing());
      emit();
    },
    stop() {
      stopped = true;
      cancelAnimationFrame(rafId);
    },
  };
}
