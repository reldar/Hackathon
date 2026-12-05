/**
 * Dino Dash — Procedural Web Audio API SFX Synthesizer (M7 · PRD R16 · BG §13)
 *
 * 100% code-only synthesis (0 KB audio assets, zero external fetches):
 * - Lazily creates/resumes `AudioContext` only on user gesture (`unlock()` or a `play*()` call).
 * - Hard-caps master gain at `<= 0.35` (BG §13.3) so mobile speakers never clip.
 * - Persists mute state safely in `localStorage` (`'twig-and-fang:muted'`), falling back cleanly
 *   when storage or Web Audio is unavailable or restricted.
 * - Schedules multi-phase `StepTrace` cues directly on `AudioContext.currentTime` aligned with
 *   `motion.phases` (`src/brand/tokens.ts`).
 */

import { motion } from '../../brand/tokens';
import {
  coordsEqual,
  MAX_STEPS,
  type SimulationResult,
  type StepTrace,
} from '../../shared/types';

// ---------------------------------------------------------------------------
// Public Constants & Minimal Structural Web Audio Contracts
// ---------------------------------------------------------------------------

/** Hard ceiling for master gain per BRANDGUIDELINE.md §13.3. */
export const MASTER_GAIN_CAP = 0.35 as const;

/** Default master gain (safely under `MASTER_GAIN_CAP` for phone speaker headroom). */
export const DEFAULT_MASTER_GAIN = 0.3 as const;

/** Persistent mute preference key (`'1'` = muted, `'0'` = unmuted). */
export const MUTE_STORAGE_KEY = 'twig-and-fang:muted' as const;

const MIN_EXP = 0.0001;
const MIN_FREQ_HZ = 20;

export interface AudioParamLike {
  value: number;
  setValueAtTime(value: number, startTime: number): unknown;
  linearRampToValueAtTime(value: number, endTime: number): unknown;
  exponentialRampToValueAtTime(value: number, endTime: number): unknown;
  cancelScheduledValues(cancelTime: number): unknown;
}

export interface AudioNodeLike {
  connect(destinationNode: AudioNodeLike): unknown;
  disconnect(): void;
}

export interface GainNodeLike extends AudioNodeLike {
  readonly gain: AudioParamLike;
}

export interface OscillatorNodeLike extends AudioNodeLike {
  type: OscillatorType;
  readonly frequency: AudioParamLike;
  onended: ((this: never, ev: Event) => unknown) | null;
  start(when?: number): void;
  stop(when?: number): void;
}

export interface BiquadFilterNodeLike extends AudioNodeLike {
  type: BiquadFilterType;
  readonly frequency: AudioParamLike;
  readonly Q: AudioParamLike;
}

export interface AudioBufferLike {
  readonly sampleRate: number;
  readonly length: number;
  getChannelData(channel: number): Float32Array;
}

export interface AudioBufferSourceNodeLike extends AudioNodeLike {
  buffer: AudioBufferLike | null;
  onended: ((this: never, ev: Event) => unknown) | null;
  start(when?: number): void;
  stop(when?: number): void;
}

export interface AudioContextLike {
  readonly state: AudioContextState;
  readonly currentTime: number;
  readonly sampleRate: number;
  readonly destination: AudioNodeLike;
  resume(): Promise<void>;
  createGain(): GainNodeLike;
  createOscillator(): OscillatorNodeLike;
  createBiquadFilter(): BiquadFilterNodeLike;
  createBuffer(
    numberOfChannels: number,
    length: number,
    sampleRate: number,
  ): AudioBufferLike;
  createBufferSource(): AudioBufferSourceNodeLike;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface SoundEngineDeps {
  /** Custom `AudioContext` factory (useful for deterministic unit tests). */
  readonly createContext?: () => AudioContextLike | null;
  /** Custom key-value storage (pass `null` to disable persistence). */
  readonly storage?: StorageLike | null;
  /** Override storage key; defaults to `MUTE_STORAGE_KEY`. */
  readonly storageKey?: string;
  /** Desired master gain; always clamped to `[0, MASTER_GAIN_CAP]` (`<= 0.35`). */
  readonly masterGain?: number;
  /** Optional RNG for noise buffer generation (defaults to `Math.random`). */
  readonly random?: () => number;
}

export interface SoundEngine {
  /** Lazily creates/resumes `AudioContext` on first user gesture (no-op if muted or unavailable). */
  unlock(): void;
  isMuted(): boolean;
  setMuted(muted: boolean): void;
  toggleMute(): boolean;
  /** Immediately stops and disconnects any active or scheduled playback cues. */
  stopAll(): void;

  // Planning & UI cues (BG §13.2)
  playAddStep(stepNumber: number): void;
  playRemoveStep(stepNumber?: number): void;
  playBlocked(): void;
  playRunStart(): void;

  // Step simulation cues (BG §13.2)
  playPlayerStep(): void;
  playHide(): void;
  playTwig(): void;
  playTrexStomp(): void;
  playRaptorStep(): void;
  playAlert(): void;
  playCaught(): void;
  playBackpack(): void;
  playEscaped(atPar?: boolean): void;

  // Playback integration helpers (`PlayScreen.tsx` / `playbackController.ts`)
  playStepTrace(trace: StepTrace, stepMs?: number): void;
  playOutcome(result: SimulationResult, par: number): void;
}

// ---------------------------------------------------------------------------
// Internal Helpers
// ---------------------------------------------------------------------------

type StoppableSource = OscillatorNodeLike | AudioBufferSourceNodeLike;

interface WindowWithWebkitAudio extends Window {
  readonly webkitAudioContext?: new () => AudioContextLike;
}

function createBrowserAudioContext(): AudioContextLike | null {
  if (typeof window === 'undefined') return null;
  try {
    if (typeof window.AudioContext === 'function') {
      return new window.AudioContext();
    }
    const webkitCtor = (window as WindowWithWebkitAudio).webkitAudioContext;
    if (typeof webkitCtor === 'function') {
      return new webkitCtor();
    }
  } catch {
    // Blocked or quota-exhausted AudioContext: degrade silently.
  }
  return null;
}

function getBrowserStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function clampMasterGain(value: number | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_MASTER_GAIN;
  }
  return Math.max(0, Math.min(MASTER_GAIN_CAP, value));
}

function clampStepNumber(stepNumber: number | undefined, fallback = 1): number {
  const n =
    typeof stepNumber === 'number' && Number.isFinite(stepNumber)
      ? Math.round(stepNumber)
      : fallback;
  return Math.max(1, Math.min(MAX_STEPS, n));
}

/** Monotonic rising pitch table for steps 1..14 (330 Hz E4 -> ~741 Hz F#5). */
function stepPitchHz(stepNumber: number): number {
  const clamped = clampStepNumber(stepNumber, 1);
  const ratio = (clamped - 1) / (MAX_STEPS - 1);
  return 330 * Math.pow(2, ratio * (14 / 12));
}

function safeFreq(hz: number): number {
  return Math.max(MIN_FREQ_HZ, hz);
}

interface ToneSpec {
  readonly type: OscillatorType;
  readonly freqStart: number;
  readonly freqEnd?: number;
  readonly freqRamp?: 'exp' | 'linear';
  readonly freqCurve?: ReadonlyArray<readonly [number, number]>;
  readonly duration: number;
  readonly gain: number;
  readonly attack?: number;
  readonly filter?: {
    readonly type: BiquadFilterType;
    readonly freqStart: number;
    readonly freqEnd?: number;
    readonly q?: number;
  };
}

interface NoiseSpec {
  readonly duration: number;
  readonly gain: number;
  readonly attack?: number;
  readonly filterType: BiquadFilterType;
  readonly freqStart: number;
  readonly freqEnd?: number;
  readonly q?: number;
}

// ---------------------------------------------------------------------------
// Factory
// ---------------------------------------------------------------------------

/**
 * Creates an isolated, testable Web Audio procedural sound engine.
 * Never instantiates `AudioContext` until `unlock()` or a `play*()` call occurs.
 */
export function createSoundEngine(deps?: SoundEngineDeps): SoundEngine {
  const storageKey = deps?.storageKey ?? MUTE_STORAGE_KEY;
  const masterGainLevel = clampMasterGain(deps?.masterGain);
  const contextFactory = deps?.createContext ?? createBrowserAudioContext;
  const rng = deps?.random ?? Math.random;

  const resolveStorage = (): StorageLike | null => {
    if (deps && 'storage' in deps) {
      return deps.storage ?? null;
    }
    return getBrowserStorage();
  };

  const readMutedFromStorage = (): boolean => {
    const store = resolveStorage();
    if (!store) return false;
    try {
      return store.getItem(storageKey) === '1';
    } catch {
      return false;
    }
  };

  const writeMutedToStorage = (value: boolean): void => {
    const store = resolveStorage();
    if (!store) return;
    try {
      store.setItem(storageKey, value ? '1' : '0');
    } catch {
      // Ignore storage failures in private browsing / sandboxed webviews.
    }
  };

  let muted = readMutedFromStorage();
  let ctx: AudioContextLike | null = null;
  let masterGain: GainNodeLike | null = null;
  let sfxBus: GainNodeLike | null = null;
  let noiseBuffer: AudioBufferLike | null = null;
  let caughtPlayedForStep: number | null = null;
  const activeSources = new Set<StoppableSource>();

  const resumeIfSuspended = (audioCtx: AudioContextLike): void => {
    if (audioCtx.state !== 'suspended') return;
    try {
      const result = audioCtx.resume();
      if (result && typeof result.catch === 'function') {
        result.catch(() => {
          // Autoplay restriction before gesture; ignore silently.
        });
      }
    } catch {
      // Ignore synchronous resume errors.
    }
  };

  const applyMasterGain = (target: number): void => {
    if (!ctx || !masterGain) return;
    const clamped = Math.max(0, Math.min(MASTER_GAIN_CAP, target));
    const now = ctx.currentTime;
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setValueAtTime(clamped, now);
    masterGain.gain.value = clamped;
  };

  const ensureReady = (): { ctx: AudioContextLike; bus: GainNodeLike } | null => {
    if (muted) return null;
    if (ctx && ctx.state === 'closed') {
      ctx = null;
      masterGain = null;
      sfxBus = null;
      noiseBuffer = null;
      activeSources.clear();
    }
    if (!ctx) {
      let created: AudioContextLike | null = null;
      try {
        created = contextFactory();
      } catch {
        created = null;
      }
      if (!created) return null;
      ctx = created;
      masterGain = ctx.createGain();
      applyMasterGain(masterGainLevel);
      masterGain.connect(ctx.destination);
      sfxBus = ctx.createGain();
      sfxBus.gain.value = 1;
      sfxBus.connect(masterGain);
    }
    if (!sfxBus && masterGain) {
      sfxBus = ctx.createGain();
      sfxBus.gain.value = 1;
      sfxBus.connect(masterGain);
    }
    resumeIfSuspended(ctx);
    return sfxBus ? { ctx, bus: sfxBus } : null;
  };

  const getNoiseBuffer = (audioCtx: AudioContextLike): AudioBufferLike => {
    if (noiseBuffer) return noiseBuffer;
    const sampleRate = Math.max(8000, Math.round(audioCtx.sampleRate || 44100));
    const length = sampleRate; // 1.0 s reusable buffer
    const buf = audioCtx.createBuffer(1, length, sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) {
      data[i] = rng() * 2 - 1;
    }
    noiseBuffer = buf;
    return buf;
  };

  const trackSource = (
    source: StoppableSource,
    auxNodes: readonly AudioNodeLike[],
  ): void => {
    activeSources.add(source);
    source.onended = () => {
      activeSources.delete(source);
      try {
        source.disconnect();
      } catch {
        // Already disconnected.
      }
      for (const node of auxNodes) {
        try {
          node.disconnect();
        } catch {
          // Already disconnected.
        }
      }
    };
  };

  const scheduleTone = (
    audioCtx: AudioContextLike,
    bus: GainNodeLike,
    startTime: number,
    spec: ToneSpec,
  ): void => {
    const dur = Math.max(0.015, spec.duration);
    const attack = Math.max(0.002, Math.min(spec.attack ?? 0.005, dur * 0.45));
    const endTime = startTime + dur;
    const peak = Math.max(MIN_EXP, spec.gain);

    const osc = audioCtx.createOscillator();
    osc.type = spec.type;

    const f0 = safeFreq(spec.freqStart);
    osc.frequency.setValueAtTime(f0, startTime);
    if (spec.freqCurve && spec.freqCurve.length > 0) {
      for (const [offset, targetHz] of spec.freqCurve) {
        const pointTime = startTime + Math.max(0.002, Math.min(dur, offset));
        osc.frequency.exponentialRampToValueAtTime(safeFreq(targetHz), pointTime);
      }
    } else if (spec.freqEnd !== undefined && spec.freqEnd !== spec.freqStart) {
      const f1 = safeFreq(spec.freqEnd);
      if (spec.freqRamp === 'linear') {
        osc.frequency.linearRampToValueAtTime(f1, endTime);
      } else {
        osc.frequency.exponentialRampToValueAtTime(f1, endTime);
      }
    }

    const env = audioCtx.createGain();
    env.gain.setValueAtTime(MIN_EXP, startTime);
    env.gain.linearRampToValueAtTime(peak, startTime + attack);
    env.gain.exponentialRampToValueAtTime(MIN_EXP, endTime);

    const auxNodes: AudioNodeLike[] = [env];
    if (spec.filter) {
      const filter = audioCtx.createBiquadFilter();
      filter.type = spec.filter.type;
      filter.frequency.setValueAtTime(safeFreq(spec.filter.freqStart), startTime);
      if (
        spec.filter.freqEnd !== undefined &&
        spec.filter.freqEnd !== spec.filter.freqStart
      ) {
        filter.frequency.exponentialRampToValueAtTime(
          safeFreq(spec.filter.freqEnd),
          endTime,
        );
      }
      if (spec.filter.q !== undefined) {
        filter.Q.setValueAtTime(spec.filter.q, startTime);
      }
      osc.connect(filter);
      filter.connect(env);
      auxNodes.push(filter);
    } else {
      osc.connect(env);
    }

    env.connect(bus);
    trackSource(osc, auxNodes);
    osc.start(startTime);
    osc.stop(endTime + 0.01);
  };

  const scheduleNoise = (
    audioCtx: AudioContextLike,
    bus: GainNodeLike,
    startTime: number,
    spec: NoiseSpec,
  ): void => {
    const dur = Math.max(0.015, spec.duration);
    const attack = Math.max(0.002, Math.min(spec.attack ?? 0.006, dur * 0.45));
    const endTime = startTime + dur;
    const peak = Math.max(MIN_EXP, spec.gain);

    const src = audioCtx.createBufferSource();
    src.buffer = getNoiseBuffer(audioCtx);

    const filter = audioCtx.createBiquadFilter();
    filter.type = spec.filterType;
    filter.frequency.setValueAtTime(safeFreq(spec.freqStart), startTime);
    if (spec.freqEnd !== undefined && spec.freqEnd !== spec.freqStart) {
      filter.frequency.exponentialRampToValueAtTime(
        safeFreq(spec.freqEnd),
        endTime,
      );
    }
    if (spec.q !== undefined) {
      filter.Q.setValueAtTime(spec.q, startTime);
    }

    const env = audioCtx.createGain();
    env.gain.setValueAtTime(MIN_EXP, startTime);
    env.gain.linearRampToValueAtTime(peak, startTime + attack);
    env.gain.exponentialRampToValueAtTime(MIN_EXP, endTime);

    src.connect(filter);
    filter.connect(env);
    env.connect(bus);

    trackSource(src, [filter, env]);
    src.start(startTime);
    src.stop(endTime + 0.01);
  };

  // -------------------------------------------------------------------------
  // Individual Synthesized Cues (BG §13.2) — parameterized by start time `t`
  // -------------------------------------------------------------------------

  // 1. Soft wooden "tok" (60 ms), rising pitch from step 1 -> step 14.
  const cueAddStep = (
    audioCtx: AudioContextLike,
    bus: GainNodeLike,
    t: number,
    stepNumber: number,
  ): void => {
    const baseHz = stepPitchHz(stepNumber);
    scheduleTone(audioCtx, bus, t, {
      type: 'triangle',
      freqStart: baseHz * 1.12,
      freqEnd: baseHz,
      duration: 0.06,
      gain: 0.65,
      attack: 0.003,
    });
    scheduleTone(audioCtx, bus, t, {
      type: 'sine',
      freqStart: baseHz * 2.4,
      freqEnd: baseHz * 2.1,
      duration: 0.024,
      gain: 0.2,
      attack: 0.002,
    });
  };

  // 2. Reverse "tok" (60 ms, downward pitch sweep).
  const cueRemoveStep = (
    audioCtx: AudioContextLike,
    bus: GainNodeLike,
    t: number,
    stepNumber?: number,
  ): void => {
    const baseHz = stepPitchHz(clampStepNumber(stepNumber, 6));
    scheduleTone(audioCtx, bus, t, {
      type: 'triangle',
      freqStart: baseHz,
      freqEnd: baseHz * 0.62,
      duration: 0.06,
      gain: 0.55,
      attack: 0.012,
    });
  };

  // 3. Dull low wood/stone thud (90 ms) for blocked rock/fence tap.
  const cueBlocked = (
    audioCtx: AudioContextLike,
    bus: GainNodeLike,
    t: number,
  ): void => {
    scheduleTone(audioCtx, bus, t, {
      type: 'triangle',
      freqStart: 165,
      freqEnd: 88,
      duration: 0.09,
      gain: 0.6,
      attack: 0.004,
      filter: { type: 'lowpass', freqStart: 320, q: 0.8 },
    });
    scheduleNoise(audioCtx, bus, t, {
      duration: 0.036,
      gain: 0.25,
      attack: 0.002,
      filterType: 'bandpass',
      freqStart: 280,
      q: 1.5,
    });
  };

  // 4. Quick snare/wood drum roll (300 ms).
  const cueRunStart = (
    audioCtx: AudioContextLike,
    bus: GainNodeLike,
    t: number,
  ): void => {
    const hits = [0, 0.045, 0.09, 0.135, 0.18, 0.225] as const;
    hits.forEach((offset, idx) => {
      const isFinal = idx === hits.length - 1;
      const level = 0.22 + (idx / (hits.length - 1)) * 0.3;
      const bodyDur = isFinal ? 0.075 : 0.04;
      scheduleNoise(audioCtx, bus, t + offset, {
        duration: isFinal ? 0.065 : 0.032,
        gain: level,
        attack: 0.002,
        filterType: 'bandpass',
        freqStart: isFinal ? 1650 : 1350,
        q: 2.0,
      });
      scheduleTone(audioCtx, bus, t + offset, {
        type: 'triangle',
        freqStart: isFinal ? 300 : 210 + idx * 10,
        freqEnd: isFinal ? 180 : 145,
        duration: bodyDur,
        gain: level * 0.6,
        attack: 0.002,
      });
    });
  };

  // 5. Soft player pat (50 ms).
  const cuePlayerStep = (
    audioCtx: AudioContextLike,
    bus: GainNodeLike,
    t: number,
  ): void => {
    scheduleTone(audioCtx, bus, t, {
      type: 'sine',
      freqStart: 190,
      freqEnd: 115,
      duration: 0.045,
      gain: 0.35,
      attack: 0.004,
    });
    scheduleNoise(audioCtx, bus, t, {
      duration: 0.05,
      gain: 0.22,
      attack: 0.005,
      filterType: 'bandpass',
      freqStart: 920,
      freqEnd: 680,
      q: 1.2,
    });
  };

  // 6. Filtered-noise leaf rustle (200 ms).
  const cueHide = (
    audioCtx: AudioContextLike,
    bus: GainNodeLike,
    t: number,
  ): void => {
    scheduleNoise(audioCtx, bus, t, {
      duration: 0.13,
      gain: 0.42,
      attack: 0.025,
      filterType: 'bandpass',
      freqStart: 1550,
      freqEnd: 2900,
      q: 2.2,
    });
    scheduleNoise(audioCtx, bus, t + 0.06, {
      duration: 0.14,
      gain: 0.32,
      attack: 0.022,
      filterType: 'bandpass',
      freqStart: 2600,
      freqEnd: 1350,
      q: 2.0,
    });
  };

  // 7. Crisp twig snap + small upward "?" chirp (250 ms).
  const cueTwig = (
    audioCtx: AudioContextLike,
    bus: GainNodeLike,
    t: number,
  ): void => {
    scheduleNoise(audioCtx, bus, t, {
      duration: 0.045,
      gain: 0.55,
      attack: 0.002,
      filterType: 'bandpass',
      freqStart: 2800,
      freqEnd: 1500,
      q: 1.8,
    });
    scheduleTone(audioCtx, bus, t, {
      type: 'triangle',
      freqStart: 1120,
      freqEnd: 340,
      duration: 0.036,
      gain: 0.35,
      attack: 0.002,
    });
    // Upward "?" chirp (80..250 ms)
    scheduleTone(audioCtx, bus, t + 0.08, {
      type: 'sine',
      freqStart: 520,
      freqEnd: 880,
      duration: 0.17,
      gain: 0.38,
      attack: 0.015,
    });
  };

  // 8. T-Rex low stomp with gentle high-pass roll-off so mobile speakers never distort (150 ms).
  const cueTrexStomp = (
    audioCtx: AudioContextLike,
    bus: GainNodeLike,
    t: number,
  ): void => {
    scheduleTone(audioCtx, bus, t, {
      type: 'sine',
      freqStart: 125,
      freqEnd: 68,
      duration: 0.15,
      gain: 0.62,
      attack: 0.006,
      filter: { type: 'highpass', freqStart: 75, q: 0.7 },
    });
    scheduleNoise(audioCtx, bus, t, {
      duration: 0.075,
      gain: 0.24,
      attack: 0.004,
      filterType: 'bandpass',
      freqStart: 420,
      freqEnd: 260,
      q: 1.4,
    });
  };

  // 9. Raptor quick double claw clicks (80 ms).
  const cueRaptorStep = (
    audioCtx: AudioContextLike,
    bus: GainNodeLike,
    t: number,
  ): void => {
    const clicks = [
      { offset: 0, toneStart: 1280, toneEnd: 760, noiseHz: 3400, gain: 0.34 },
      { offset: 0.038, toneStart: 1480, toneEnd: 880, noiseHz: 3800, gain: 0.36 },
    ] as const;
    for (const c of clicks) {
      scheduleTone(audioCtx, bus, t + c.offset, {
        type: 'triangle',
        freqStart: c.toneStart,
        freqEnd: c.toneEnd,
        duration: 0.036,
        gain: c.gain,
        attack: 0.002,
      });
      scheduleNoise(audioCtx, bus, t + c.offset, {
        duration: 0.024,
        gain: c.gain * 0.9,
        attack: 0.002,
        filterType: 'bandpass',
        freqStart: c.noiseHz,
        q: 3.8,
      });
    }
  };

  // 10. Comedic instrument "huh?" honk (200 ms, never a voice sample).
  const cueAlert = (
    audioCtx: AudioContextLike,
    bus: GainNodeLike,
    t: number,
  ): void => {
    scheduleTone(audioCtx, bus, t, {
      type: 'sawtooth',
      freqStart: 290,
      freqCurve: [
        [0.045, 265],
        [0.2, 435],
      ],
      duration: 0.2,
      gain: 0.48,
      attack: 0.012,
      filter: { type: 'bandpass', freqStart: 950, freqEnd: 1550, q: 3.0 },
    });
    scheduleTone(audioCtx, bus, t, {
      type: 'triangle',
      freqStart: 580,
      freqEnd: 860,
      duration: 0.18,
      gain: 0.18,
      attack: 0.014,
    });
  };

  // 11. Cartoon chomp (crunch + low bite) + slide whistle down (700 ms; zero screams/gore).
  const cueCaught = (
    audioCtx: AudioContextLike,
    bus: GainNodeLike,
    t: number,
  ): void => {
    // Chomp crunch (0..150 ms)
    scheduleNoise(audioCtx, bus, t, {
      duration: 0.15,
      gain: 0.52,
      attack: 0.004,
      filterType: 'bandpass',
      freqStart: 2400,
      freqEnd: 650,
      q: 1.5,
    });
    // Low cartoon bite snap (0..160 ms)
    scheduleTone(audioCtx, bus, t, {
      type: 'sawtooth',
      freqStart: 340,
      freqEnd: 95,
      duration: 0.16,
      gain: 0.42,
      attack: 0.004,
      filter: { type: 'lowpass', freqStart: 920, freqEnd: 340, q: 1.0 },
    });
    // Slide whistle down (180..700 ms)
    scheduleTone(audioCtx, bus, t + 0.18, {
      type: 'sine',
      freqStart: 1080,
      freqEnd: 260,
      duration: 0.52,
      gain: 0.45,
      attack: 0.015,
    });
  };

  // Soft downward slide for running out of steps (no chomp; helicopter left without you).
  const cueOutOfSteps = (
    audioCtx: AudioContextLike,
    bus: GainNodeLike,
    t: number,
  ): void => {
    scheduleTone(audioCtx, bus, t, {
      type: 'sine',
      freqStart: 620,
      freqEnd: 250,
      duration: 0.36,
      gain: 0.32,
      attack: 0.015,
    });
  };

  // 12. Backpack pickup: zip sweep + bright ding (300 ms).
  const cueBackpack = (
    audioCtx: AudioContextLike,
    bus: GainNodeLike,
    t: number,
  ): void => {
    // Zip sweep (0..105 ms)
    scheduleNoise(audioCtx, bus, t, {
      duration: 0.105,
      gain: 0.35,
      attack: 0.008,
      filterType: 'bandpass',
      freqStart: 1200,
      freqEnd: 5200,
      q: 3.5,
    });
    scheduleTone(audioCtx, bus, t, {
      type: 'triangle',
      freqStart: 620,
      freqEnd: 1760,
      duration: 0.095,
      gain: 0.24,
      attack: 0.006,
    });
    // Bright ding (100..300 ms)
    scheduleTone(audioCtx, bus, t + 0.1, {
      type: 'sine',
      freqStart: 1046.5, // C6
      duration: 0.2,
      gain: 0.45,
      attack: 0.004,
    });
    scheduleTone(audioCtx, bus, t + 0.1, {
      type: 'triangle',
      freqStart: 1567.98, // G6
      duration: 0.17,
      gain: 0.22,
      attack: 0.004,
    });
  };

  // 13. Escaped: helicopter whirr + confetti pop + triumphant 4-note fanfare chord (~1.5 s) + optional Par sparkle (+300 ms).
  const cueEscaped = (
    audioCtx: AudioContextLike,
    bus: GainNodeLike,
    t: number,
    atPar: boolean,
  ): void => {
    // Rhythmic helicopter rotor whirr across 0..1.13 s (9 soft accelerating chops)
    const rotorOffsets = [0, 0.15, 0.29, 0.42, 0.54, 0.66, 0.78, 0.9, 1.02] as const;
    rotorOffsets.forEach((offset, idx) => {
      const progress = idx / (rotorOffsets.length - 1);
      scheduleNoise(audioCtx, bus, t + offset, {
        duration: 0.11,
        gain: 0.2 * (1 - progress * 0.35),
        attack: 0.015,
        filterType: 'bandpass',
        freqStart: 250 + progress * 210,
        freqEnd: 210 + progress * 190,
        q: 2.0,
      });
    });

    // Crisp celebratory confetti pop right as the circular confetti bursts (t + 0.62 s)
    scheduleTone(audioCtx, bus, t + 0.62, {
      type: 'sine',
      freqStart: 240,
      freqEnd: 920,
      duration: 0.075,
      gain: 0.42,
      attack: 0.004,
    });
    scheduleNoise(audioCtx, bus, t + 0.63, {
      duration: 0.09,
      gain: 0.28,
      attack: 0.005,
      filterType: 'highpass',
      freqStart: 2600,
      freqEnd: 4800,
      q: 1.4,
    });

    // Joyful 4-note ascending victory fanfare: C5 -> E5 -> G5 -> C6 (0.22..1.50 s)
    const jingle: ReadonlyArray<readonly [number, number, number, number]> = [
      [0.22, 523.25, 0.22, 0.52], // C5
      [0.42, 659.25, 0.22, 0.54], // E5
      [0.62, 783.99, 0.24, 0.58], // G5
      [0.84, 1046.5, 0.66, 0.62], // C6 (triumphant resolve -> ends cleanly at 1.50 s)
    ];
    for (const [offset, hz, dur, noteGain] of jingle) {
      scheduleTone(audioCtx, bus, t + offset, {
        type: 'triangle',
        freqStart: hz,
        duration: dur,
        gain: noteGain,
        attack: 0.008,
      });
      scheduleTone(audioCtx, bus, t + offset, {
        type: 'sine',
        freqStart: hz * 2,
        duration: dur * 0.82,
        gain: noteGain * 0.3,
        attack: 0.006,
      });
    }

    // Warm C-major backing harmony chord underneath the final C6 resolve (0.84..1.50 s)
    for (const chordHz of [523.25, 659.25, 783.99] as const) {
      scheduleTone(audioCtx, bus, t + 0.84, {
        type: 'sine',
        freqStart: chordHz,
        duration: 0.66,
        gain: 0.24,
        attack: 0.014,
      });
    }

    // Extra glittering high chime sparkle (+300 ms -> ends cleanly at 1.80 s) when Par is achieved.
    if (atPar) {
      const sparkle: ReadonlyArray<readonly [number, number, number]> = [
        [1.4, 1046.5, 0.22], // C6
        [1.46, 1318.51, 0.22], // E6
        [1.52, 1567.98, 0.22], // G6
        [1.58, 2093.0, 0.22], // C7 (ends cleanly at 1.80 s)
      ];
      for (const [offset, hz, dur] of sparkle) {
        scheduleTone(audioCtx, bus, t + offset, {
          type: 'sine',
          freqStart: hz,
          duration: dur,
          gain: 0.34,
          attack: 0.005,
        });
      }
    }
  };

  // -------------------------------------------------------------------------
  // Engine Methods
  // -------------------------------------------------------------------------

  const stopAll = (): void => {
    caughtPlayedForStep = null;
    if (!ctx) return;

    const now = ctx.currentTime;
    for (const source of Array.from(activeSources)) {
      source.onended = null;
      try {
        source.stop(now);
      } catch {
        // Ignore nodes that have already stopped.
      }
      try {
        source.disconnect();
      } catch {
        // Ignore already disconnected nodes.
      }
    }
    activeSources.clear();

    // Swap out the voice bus so any in-flight scheduled nodes are immediately severed.
    if (sfxBus) {
      try {
        sfxBus.disconnect();
      } catch {
        // Ignore disconnect error.
      }
      if (masterGain) {
        sfxBus = ctx.createGain();
        sfxBus.gain.value = 1;
        sfxBus.connect(masterGain);
      } else {
        sfxBus = null;
      }
    }
  };

  const setMuted = (nextMuted: boolean): void => {
    muted = Boolean(nextMuted);
    writeMutedToStorage(muted);
    if (muted) {
      stopAll();
      applyMasterGain(0);
    } else {
      applyMasterGain(masterGainLevel);
      if (ctx) {
        resumeIfSuspended(ctx);
      }
    }
  };

  const unlock = (): void => {
    if (muted) return;
    ensureReady();
  };

  const playStepTrace = (trace: StepTrace, stepMs = motion.stepMs): void => {
    const ready = ensureReady();
    if (!ready) return;

    const safeStepMs =
      Number.isFinite(stepMs) && stepMs > 0 ? stepMs : motion.stepMs;
    const stepSec = safeStepMs / 1000;
    const base = ready.ctx.currentTime;

    const tPlayer = base + (motion.phases.player[0] / motion.stepMs) * stepSec;
    const tTwig = base + (motion.phases.twig[0] / motion.stepMs) * stepSec;
    const tDinos = base + (motion.phases.dinos[0] / motion.stepMs) * stepSec;
    const tCheck = base + (motion.phases.check[0] / motion.stepMs) * stepSec;

    // Phase 1: Player action & backpack pickup
    if (trace.action === 'HIDE') {
      cueHide(ready.ctx, ready.bus, tPlayer);
    } else if (!coordsEqual(trace.playerBefore, trace.playerAfter)) {
      cuePlayerStep(ready.ctx, ready.bus, tPlayer);
    }
    if (trace.pickedUpBackpack) {
      cueBackpack(ready.ctx, ready.bus, tPlayer);
    }

    // Phase 2: Twig noise & dinosaur alerts
    if (trace.triggeredTwig) {
      cueTwig(ready.ctx, ready.bus, tTwig);
    }
    if (trace.alertedDinoIds.length > 0) {
      cueAlert(ready.ctx, ready.bus, tTwig);
    }

    // Phase 3: Non-alerted dinosaur patrol steps (max one cue per dino kind)
    const alertedSet = new Set(trace.alertedDinoIds);
    let trexMoved = false;
    let raptorMoved = false;
    for (let i = 0; i < trace.dinosAfter.length; i += 1) {
      const after = trace.dinosAfter[i]!;
      if (alertedSet.has(after.id) || after.alertedByTwig) continue;
      const before =
        trace.dinosBefore[i]?.id === after.id
          ? trace.dinosBefore[i]
          : trace.dinosBefore.find((d) => d.id === after.id);
      if (!before || coordsEqual(before.pos, after.pos)) continue;
      if (after.kind === 'trex') trexMoved = true;
      else if (after.kind === 'raptor') raptorMoved = true;
    }
    if (trexMoved) {
      cueTrexStomp(ready.ctx, ready.bus, tDinos);
    }
    if (raptorMoved) {
      cueRaptorStep(ready.ctx, ready.bus, tDinos);
    }

    // Phase 4: Caught check (skip out_of_steps, which is handled softly in playOutcome)
    if (trace.caught && trace.caught.reason !== 'out_of_steps') {
      caughtPlayedForStep = trace.step;
      cueCaught(ready.ctx, ready.bus, tCheck);
    } else {
      caughtPlayedForStep = null;
    }
  };

  const playOutcome = (result: SimulationResult, par: number): void => {
    const ready = ensureReady();
    if (!ready) {
      caughtPlayedForStep = null;
      return;
    }

    if (result.escaped) {
      caughtPlayedForStep = null;
      cueEscaped(ready.ctx, ready.bus, ready.ctx.currentTime, result.stepsUsed <= par);
      return;
    }

    if (result.caught?.reason === 'out_of_steps') {
      caughtPlayedForStep = null;
      cueOutOfSteps(ready.ctx, ready.bus, ready.ctx.currentTime);
      return;
    }

    if (result.caught) {
      if (caughtPlayedForStep === result.caught.step) {
        caughtPlayedForStep = null;
        return;
      }
      caughtPlayedForStep = null;
      cueCaught(ready.ctx, ready.bus, ready.ctx.currentTime);
    }
  };

  return {
    unlock,
    isMuted: () => muted,
    setMuted,
    toggleMute: () => {
      setMuted(!muted);
      return muted;
    },
    stopAll,
    playAddStep(stepNumber: number) {
      const ready = ensureReady();
      if (!ready) return;
      cueAddStep(ready.ctx, ready.bus, ready.ctx.currentTime, stepNumber);
    },
    playRemoveStep(stepNumber?: number) {
      const ready = ensureReady();
      if (!ready) return;
      cueRemoveStep(ready.ctx, ready.bus, ready.ctx.currentTime, stepNumber);
    },
    playBlocked() {
      const ready = ensureReady();
      if (!ready) return;
      cueBlocked(ready.ctx, ready.bus, ready.ctx.currentTime);
    },
    playRunStart() {
      caughtPlayedForStep = null;
      const ready = ensureReady();
      if (!ready) return;
      cueRunStart(ready.ctx, ready.bus, ready.ctx.currentTime);
    },
    playPlayerStep() {
      const ready = ensureReady();
      if (!ready) return;
      cuePlayerStep(ready.ctx, ready.bus, ready.ctx.currentTime);
    },
    playHide() {
      const ready = ensureReady();
      if (!ready) return;
      cueHide(ready.ctx, ready.bus, ready.ctx.currentTime);
    },
    playTwig() {
      const ready = ensureReady();
      if (!ready) return;
      cueTwig(ready.ctx, ready.bus, ready.ctx.currentTime);
    },
    playTrexStomp() {
      const ready = ensureReady();
      if (!ready) return;
      cueTrexStomp(ready.ctx, ready.bus, ready.ctx.currentTime);
    },
    playRaptorStep() {
      const ready = ensureReady();
      if (!ready) return;
      cueRaptorStep(ready.ctx, ready.bus, ready.ctx.currentTime);
    },
    playAlert() {
      const ready = ensureReady();
      if (!ready) return;
      cueAlert(ready.ctx, ready.bus, ready.ctx.currentTime);
    },
    playCaught() {
      const ready = ensureReady();
      if (!ready) return;
      cueCaught(ready.ctx, ready.bus, ready.ctx.currentTime);
    },
    playBackpack() {
      const ready = ensureReady();
      if (!ready) return;
      cueBackpack(ready.ctx, ready.bus, ready.ctx.currentTime);
    },
    playEscaped(atPar = false) {
      const ready = ensureReady();
      if (!ready) return;
      cueEscaped(ready.ctx, ready.bus, ready.ctx.currentTime, atPar);
    },
    playStepTrace,
    playOutcome,
  };
}

/** Default lazy browser singleton (does not touch `AudioContext` until user interaction). */
export const soundEngine: SoundEngine = createSoundEngine();
