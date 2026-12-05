import { describe, expect, it, vi } from 'vitest';
import { motion } from '../../../brand/tokens';
import { simulateRun } from '../../../shared/sim';
import type {
  DinoRuntimeState,
  LevelDefinition,
  SimulationResult,
  StepTrace,
} from '../../../shared/types';
import {
  createSoundEngine,
  MASTER_GAIN_CAP,
  MUTE_STORAGE_KEY,
  soundEngine,
  type AudioBufferLike,
  type AudioBufferSourceNodeLike,
  type AudioContextLike,
  type AudioNodeLike,
  type AudioParamLike,
  type BiquadFilterNodeLike,
  type GainNodeLike,
  type OscillatorNodeLike,
  type StorageLike,
} from '../synth';

// ---------------------------------------------------------------------------
// Deterministic Fake Web Audio Context & Fake Storage
// ---------------------------------------------------------------------------

interface ParamEvent {
  readonly kind: 'set' | 'linear' | 'exp' | 'cancel';
  readonly value: number;
  readonly time: number;
}

class FakeAudioParam implements AudioParamLike {
  value: number;
  readonly events: ParamEvent[] = [];

  constructor(initial = 0) {
    this.value = initial;
  }

  setValueAtTime(value: number, startTime: number): this {
    this.value = value;
    this.events.push({ kind: 'set', value, time: startTime });
    return this;
  }

  linearRampToValueAtTime(value: number, endTime: number): this {
    this.value = value;
    this.events.push({ kind: 'linear', value, time: endTime });
    return this;
  }

  exponentialRampToValueAtTime(value: number, endTime: number): this {
    if (value <= 0) {
      throw new RangeError('exponentialRampToValueAtTime target must be > 0');
    }
    this.value = value;
    this.events.push({ kind: 'exp', value, time: endTime });
    return this;
  }

  cancelScheduledValues(cancelTime: number): this {
    this.events.push({ kind: 'cancel', value: this.value, time: cancelTime });
    return this;
  }
}

class FakeAudioNode implements AudioNodeLike {
  readonly connections: AudioNodeLike[] = [];
  disconnected = false;

  connect(destinationNode: AudioNodeLike): AudioNodeLike {
    this.connections.push(destinationNode);
    return destinationNode;
  }

  disconnect(): void {
    this.disconnected = true;
  }
}

class FakeGainNode extends FakeAudioNode implements GainNodeLike {
  readonly gain = new FakeAudioParam(1);
}

class FakeBiquadFilterNode extends FakeAudioNode implements BiquadFilterNodeLike {
  type: BiquadFilterType = 'lowpass';
  readonly frequency = new FakeAudioParam(350);
  readonly Q = new FakeAudioParam(1);
}

class FakeOscillatorNode extends FakeAudioNode implements OscillatorNodeLike {
  type: OscillatorType = 'sine';
  readonly frequency = new FakeAudioParam(440);
  onended: ((this: never, ev: Event) => unknown) | null = null;
  startedAt: number | null = null;
  stoppedAt: number | null = null;
  stopCalls: number[] = [];

  start(when = 0): void {
    this.startedAt = when;
  }

  stop(when = 0): void {
    this.stoppedAt = when;
    this.stopCalls.push(when);
  }
}

class FakeAudioBuffer implements AudioBufferLike {
  readonly sampleRate: number;
  readonly length: number;
  private readonly channels: Float32Array[];

  constructor(numberOfChannels: number, length: number, sampleRate: number) {
    this.sampleRate = sampleRate;
    this.length = length;
    this.channels = Array.from(
      { length: numberOfChannels },
      () => new Float32Array(length),
    );
  }

  getChannelData(channel: number): Float32Array {
    return this.channels[channel]!;
  }
}

class FakeBufferSourceNode
  extends FakeAudioNode
  implements AudioBufferSourceNodeLike
{
  buffer: AudioBufferLike | null = null;
  onended: ((this: never, ev: Event) => unknown) | null = null;
  startedAt: number | null = null;
  stoppedAt: number | null = null;
  stopCalls: number[] = [];

  start(when = 0): void {
    this.startedAt = when;
  }

  stop(when = 0): void {
    this.stoppedAt = when;
    this.stopCalls.push(when);
  }
}

class FakeAudioContext implements AudioContextLike {
  state: AudioContextState = 'suspended';
  currentTime = 1.0;
  readonly sampleRate = 44100;
  readonly destination = new FakeAudioNode();

  readonly gains: FakeGainNode[] = [];
  readonly oscillators: FakeOscillatorNode[] = [];
  readonly filters: FakeBiquadFilterNode[] = [];
  readonly buffers: FakeAudioBuffer[] = [];
  readonly bufferSources: FakeBufferSourceNode[] = [];

  resume = vi.fn(async () => {
    this.state = 'running';
  });

  createGain(): GainNodeLike {
    const node = new FakeGainNode();
    this.gains.push(node);
    return node;
  }

  createOscillator(): OscillatorNodeLike {
    const node = new FakeOscillatorNode();
    this.oscillators.push(node);
    return node;
  }

  createBiquadFilter(): BiquadFilterNodeLike {
    const node = new FakeBiquadFilterNode();
    this.filters.push(node);
    return node;
  }

  createBuffer(
    numberOfChannels: number,
    length: number,
    sampleRate: number,
  ): AudioBufferLike {
    const buf = new FakeAudioBuffer(numberOfChannels, length, sampleRate);
    this.buffers.push(buf);
    return buf;
  }

  createBufferSource(): AudioBufferSourceNodeLike {
    const node = new FakeBufferSourceNode();
    this.bufferSources.push(node);
    return node;
  }

  /** Master gain is always the first GainNode created and connected to `destination`. */
  get masterGain(): FakeGainNode | undefined {
    return this.gains.find((g) => g.connections.includes(this.destination));
  }

  snapshotCounts() {
    return {
      oscillators: this.oscillators.length,
      bufferSources: this.bufferSources.length,
      filters: this.filters.length,
    };
  }
}

function createFakeStorage(initial: Record<string, string> = {}): StorageLike & {
  readonly data: Map<string, string>;
} {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    data,
    getItem(key: string): string | null {
      return data.has(key) ? data.get(key)! : null;
    },
    setItem(key: string, value: string): void {
      data.set(key, value);
    },
  };
}

function deterministicRandom(): () => number {
  let seed = 42;
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

function makeDino(overrides: Partial<DinoRuntimeState>): DinoRuntimeState {
  return {
    id: 'rex-1',
    kind: 'trex',
    name: 'Big Rex',
    pos: { x: 4, y: 4 },
    facing: 'L',
    alertedByTwig: false,
    visionTiles: [],
    ...overrides,
  };
}

function makeTrace(overrides: Partial<StepTrace> = {}): StepTrace {
  return {
    step: 1,
    action: 'R',
    playerBefore: { x: 0, y: 7 },
    playerAfter: { x: 1, y: 7 },
    playerFacing: 'R',
    hasBackpack: false,
    isHidden: false,
    pickedUpBackpack: false,
    triggeredTwig: false,
    alertedDinoIds: [],
    dinosBefore: [],
    dinosAfter: [],
    caught: null,
    escaped: false,
    ...overrides,
  };
}

const gridFromRows = (rows: string[]): LevelDefinition['grid'] =>
  rows.map((r) =>
    [...r].map(
      (c) =>
        ({
          '.': 'ground',
          '#': 'rock',
          f: 'fern',
          t: 'twig',
          S: 'start',
          B: 'backpack',
          H: 'helipad',
        })[c]!,
    ),
  ) as LevelDefinition['grid'];

const testLevel: LevelDefinition = {
  parkNumber: 1,
  weekday: 0,
  par: 3,
  start: { x: 0, y: 7 },
  backpack: { x: 1, y: 7 },
  helipad: { x: 3, y: 7 },
  grid: gridFromRows([
    '........',
    '........',
    '........',
    '........',
    '........',
    '........',
    '........',
    'SB.H....',
  ]),
  dinos: [
    {
      id: 'rex-1',
      kind: 'trex',
      name: 'Big Rex',
      patrol: [
        { x: 6, y: 0 },
        { x: 7, y: 0 },
      ],
      initialFacing: 'R',
    },
  ],
};

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('Web Audio procedural synth (M7 · src/client/audio/synth.ts)', () => {
  describe('lifecycle, unlock, and master gain cap', () => {
    it('does NOT create AudioContext on init, and creates + resumes on unlock()', () => {
      const fakeCtx = new FakeAudioContext();
      const createContext = vi.fn(() => fakeCtx);
      const storage = createFakeStorage();

      const engine = createSoundEngine({
        createContext,
        storage,
        random: deterministicRandom(),
      });

      expect(createContext).not.toHaveBeenCalled();
      expect(engine.isMuted()).toBe(false);

      engine.unlock();
      expect(createContext).toHaveBeenCalledTimes(1);
      expect(fakeCtx.resume).toHaveBeenCalledTimes(1);

      // Subsequent unlocks reuse the same context.
      engine.unlock();
      expect(createContext).toHaveBeenCalledTimes(1);
    });

    it('strictly caps master gain at <= 0.35 (BG §13.3)', () => {
      const ctxDefault = new FakeAudioContext();
      const engineDefault = createSoundEngine({
        createContext: () => ctxDefault,
        storage: null,
      });
      engineDefault.unlock();
      expect(ctxDefault.masterGain).toBeDefined();
      expect(ctxDefault.masterGain!.gain.value).toBeGreaterThan(0);
      expect(ctxDefault.masterGain!.gain.value).toBeLessThanOrEqual(
        MASTER_GAIN_CAP,
      );

      // Attempting to exceed the cap is clamped strictly to 0.35.
      const ctxLoud = new FakeAudioContext();
      const engineLoud = createSoundEngine({
        createContext: () => ctxLoud,
        storage: null,
        masterGain: 0.95,
      });
      engineLoud.unlock();
      expect(ctxLoud.masterGain!.gain.value).toBe(MASTER_GAIN_CAP);
      expect(ctxLoud.masterGain!.gain.value).toBeLessThanOrEqual(0.35);

      // Negative gain clamps cleanly to 0; NaN falls back to default <= 0.35.
      const ctxNeg = new FakeAudioContext();
      const engineNeg = createSoundEngine({
        createContext: () => ctxNeg,
        storage: null,
        masterGain: -0.5,
      });
      engineNeg.unlock();
      expect(ctxNeg.masterGain!.gain.value).toBe(0);

      const ctxNan = new FakeAudioContext();
      const engineNan = createSoundEngine({
        createContext: () => ctxNan,
        storage: null,
        masterGain: Number.NaN,
      });
      engineNan.unlock();
      expect(ctxNan.masterGain!.gain.value).toBeLessThanOrEqual(0.35);
      expect(ctxNan.masterGain!.gain.value).toBeGreaterThan(0);
    });
  });

  describe('mute persistence and zero-node silence', () => {
    it('loads initial mute state from storage ("1" -> muted, "0" or missing -> unmuted)', () => {
      const sMuted = createFakeStorage({ [MUTE_STORAGE_KEY]: '1' });
      const sUnmuted = createFakeStorage({ [MUTE_STORAGE_KEY]: '0' });
      const sEmpty = createFakeStorage();

      expect(
        createSoundEngine({ createContext: () => null, storage: sMuted }).isMuted(),
      ).toBe(true);
      expect(
        createSoundEngine({ createContext: () => null, storage: sUnmuted }).isMuted(),
      ).toBe(false);
      expect(
        createSoundEngine({ createContext: () => null, storage: sEmpty }).isMuted(),
      ).toBe(false);
    });

    it('creates zero AudioContext, oscillators, or buffer sources while muted', () => {
      const fakeCtx = new FakeAudioContext();
      const createContext = vi.fn(() => fakeCtx);
      const storage = createFakeStorage({ [MUTE_STORAGE_KEY]: '1' });
      const engine = createSoundEngine({ createContext, storage });

      engine.unlock();
      engine.playAddStep(1);
      engine.playRemoveStep(1);
      engine.playBlocked();
      engine.playRunStart();
      engine.playPlayerStep();
      engine.playHide();
      engine.playTwig();
      engine.playTrexStomp();
      engine.playRaptorStep();
      engine.playAlert();
      engine.playCaught();
      engine.playBackpack();
      engine.playEscaped(true);
      engine.playStepTrace(makeTrace({ triggeredTwig: true, pickedUpBackpack: true }));

      expect(createContext).not.toHaveBeenCalled();
      expect(fakeCtx.oscillators).toHaveLength(0);
      expect(fakeCtx.bufferSources).toHaveLength(0);
    });

    it('persists setMuted and toggleMute, zeros gain, stops active cues, and blocks further nodes', () => {
      const fakeCtx = new FakeAudioContext();
      const storage = createFakeStorage();
      const engine = createSoundEngine({
        createContext: () => fakeCtx,
        storage,
        random: deterministicRandom(),
      });

      engine.unlock();
      engine.playEscaped(true);
      const activeCountBeforeMute =
        fakeCtx.oscillators.length + fakeCtx.bufferSources.length;
      expect(activeCountBeforeMute).toBeGreaterThan(0);

      const nowMuted = engine.toggleMute();
      expect(nowMuted).toBe(true);
      expect(engine.isMuted()).toBe(true);
      expect(storage.getItem(MUTE_STORAGE_KEY)).toBe('1');
      expect(fakeCtx.masterGain!.gain.value).toBe(0);

      // Every previously scheduled node was stopped immediately on mute.
      for (const osc of fakeCtx.oscillators) {
        expect(osc.stopCalls.length).toBeGreaterThanOrEqual(2);
      }
      for (const src of fakeCtx.bufferSources) {
        expect(src.stopCalls.length).toBeGreaterThanOrEqual(2);
      }

      // Calling SFX while muted spawns zero new nodes.
      const before = fakeCtx.snapshotCounts();
      engine.playAddStep(5);
      engine.playCaught();
      expect(fakeCtx.snapshotCounts()).toEqual(before);

      // Unmuting restores gain (<= 0.35), persists '0', and re-enables sound.
      engine.setMuted(false);
      expect(engine.isMuted()).toBe(false);
      expect(storage.getItem(MUTE_STORAGE_KEY)).toBe('0');
      expect(fakeCtx.masterGain!.gain.value).toBeGreaterThan(0);
      expect(fakeCtx.masterGain!.gain.value).toBeLessThanOrEqual(MASTER_GAIN_CAP);

      engine.playAddStep(3);
      expect(fakeCtx.oscillators.length).toBeGreaterThan(before.oscillators);
    });
  });

  describe('graceful degradation when Web Audio or storage fails', () => {
    it('no-ops cleanly when AudioContext is missing or constructor throws', () => {
      const engineNull = createSoundEngine({
        createContext: () => null,
        storage: null,
      });
      const engineThrows = createSoundEngine({
        createContext: () => {
          throw new Error('AudioContext blocked');
        },
        storage: null,
      });

      for (const engine of [engineNull, engineThrows]) {
        expect(() => {
          engine.unlock();
          engine.playAddStep(1);
          engine.playRemoveStep();
          engine.playBlocked();
          engine.playRunStart();
          engine.playPlayerStep();
          engine.playHide();
          engine.playTwig();
          engine.playTrexStomp();
          engine.playRaptorStep();
          engine.playAlert();
          engine.playCaught();
          engine.playBackpack();
          engine.playEscaped(true);
          engine.playStepTrace(makeTrace());
          engine.stopAll();
        }).not.toThrow();
      }
    });

    it('handles throwing localStorage and rejecting AudioContext.resume() without throwing', () => {
      const fakeCtx = new FakeAudioContext();
      fakeCtx.resume = vi.fn(() => Promise.reject(new Error('Autoplay blocked')));

      const brokenStorage: StorageLike = {
        getItem: () => {
          throw new Error('SecurityError');
        },
        setItem: () => {
          throw new Error('QuotaExceededError');
        },
      };

      const engine = createSoundEngine({
        createContext: () => fakeCtx,
        storage: brokenStorage,
      });

      expect(engine.isMuted()).toBe(false);
      expect(() => engine.unlock()).not.toThrow();
      expect(() => engine.playAddStep(2)).not.toThrow();
      expect(engine.toggleMute()).toBe(true);
      expect(engine.isMuted()).toBe(true);
      expect(engine.toggleMute()).toBe(false);
      expect(engine.isMuted()).toBe(false);
    });
  });

  describe('all 13 procedural SFX (BG §13.2)', () => {
    it('playAddStep rises monotonically in pitch from step 1 to step 14 and clamps out-of-range steps', () => {
      const fakeCtx = new FakeAudioContext();
      const engine = createSoundEngine({
        createContext: () => fakeCtx,
        storage: null,
        random: deterministicRandom(),
      });
      engine.unlock();

      const primaryStartFreqs: number[] = [];
      for (let step = 1; step <= 14; step += 1) {
        const startIdx = fakeCtx.oscillators.length;
        engine.playAddStep(step);
        const primaryOsc = fakeCtx.oscillators[startIdx]!;
        const initialSet = primaryOsc.frequency.events.find((e) => e.kind === 'set');
        expect(initialSet).toBeDefined();
        primaryStartFreqs.push(initialSet!.value);
      }

      for (let i = 1; i < primaryStartFreqs.length; i += 1) {
        expect(primaryStartFreqs[i]!).toBeGreaterThan(primaryStartFreqs[i - 1]!);
      }

      // Clamping checks: step 0 matches step 1; step 99 matches step 14.
      const beforeClamp = fakeCtx.oscillators.length;
      engine.playAddStep(0);
      const lowFreq = fakeCtx.oscillators[beforeClamp]!.frequency.events[0]!.value;
      expect(lowFreq).toBeCloseTo(primaryStartFreqs[0]!, 4);

      const beforeHigh = fakeCtx.oscillators.length;
      engine.playAddStep(99);
      const highFreq = fakeCtx.oscillators[beforeHigh]!.frequency.events[0]!.value;
      expect(highFreq).toBeCloseTo(primaryStartFreqs[13]!, 4);
    });

    it('synthesizes every individual SFX within BG §13.1/§13.2 duration and spectral rules', () => {
      const runCue = (fn: (e: ReturnType<typeof createSoundEngine>) => void) => {
        const fakeCtx = new FakeAudioContext();
        const engine = createSoundEngine({
          createContext: () => fakeCtx,
          storage: null,
          random: deterministicRandom(),
        });
        engine.unlock();
        fn(engine);
        const allEndTimes = [
          ...fakeCtx.oscillators.map((o) => o.stoppedAt ?? 0),
          ...fakeCtx.bufferSources.map((b) => b.stoppedAt ?? 0),
        ];
        const maxDuration =
          allEndTimes.length > 0
            ? Math.max(...allEndTimes) - fakeCtx.currentTime
            : 0;
        return { fakeCtx, maxDuration };
      };

      // 2. playRemoveStep: downward pitch sweep, ~60 ms
      const remove = runCue((e) => e.playRemoveStep(8));
      expect(remove.fakeCtx.oscillators).toHaveLength(1);
      const remFreqs = remove.fakeCtx.oscillators[0]!.frequency.events;
      expect(remFreqs[1]!.value).toBeLessThan(remFreqs[0]!.value);
      expect(remove.maxDuration).toBeLessThanOrEqual(0.08);

      // playRemoveStep() with default omitted stepNumber also works
      const removeDefault = runCue((e) => e.playRemoveStep());
      expect(removeDefault.fakeCtx.oscillators).toHaveLength(1);

      // 3. playBlocked: dull low wood/stone thud (~90 ms, lowpass filtered)
      const blocked = runCue((e) => e.playBlocked());
      expect(blocked.fakeCtx.oscillators.length).toBeGreaterThanOrEqual(1);
      expect(blocked.fakeCtx.bufferSources.length).toBeGreaterThanOrEqual(1);
      expect(blocked.fakeCtx.filters.some((f) => f.type === 'lowpass')).toBe(true);
      expect(blocked.maxDuration).toBeLessThanOrEqual(0.12);

      // 4. playRunStart: quick drum roll (~300 ms, multiple staggered hits)
      const runStart = runCue((e) => e.playRunStart());
      expect(runStart.fakeCtx.oscillators.length).toBeGreaterThanOrEqual(5);
      expect(runStart.fakeCtx.bufferSources.length).toBeGreaterThanOrEqual(5);
      expect(runStart.maxDuration).toBeGreaterThanOrEqual(0.25);
      expect(runStart.maxDuration).toBeLessThanOrEqual(0.35);

      // 5. playPlayerStep: soft pat (~50 ms)
      const step = runCue((e) => e.playPlayerStep());
      expect(step.fakeCtx.oscillators.length).toBeGreaterThanOrEqual(1);
      expect(step.fakeCtx.bufferSources.length).toBeGreaterThanOrEqual(1);
      expect(step.maxDuration).toBeLessThanOrEqual(0.08);

      // 6. playHide: filtered-noise leaf rustle (~200 ms)
      const hide = runCue((e) => e.playHide());
      expect(hide.fakeCtx.bufferSources.length).toBeGreaterThanOrEqual(2);
      expect(hide.fakeCtx.filters.every((f) => f.type === 'bandpass')).toBe(true);
      expect(hide.maxDuration).toBeGreaterThanOrEqual(0.18);
      expect(hide.maxDuration).toBeLessThanOrEqual(0.25);

      // 7. playTwig: crisp snap + small upward "?" chirp (~250 ms)
      const twig = runCue((e) => e.playTwig());
      expect(twig.fakeCtx.bufferSources.length).toBeGreaterThanOrEqual(1);
      const chirp = twig.fakeCtx.oscillators.find((o) => {
        const ev = o.frequency.events;
        return ev.length >= 2 && ev[1]!.value > ev[0]!.value;
      });
      expect(chirp).toBeDefined();
      expect(twig.maxDuration).toBeGreaterThanOrEqual(0.22);
      expect(twig.maxDuration).toBeLessThanOrEqual(0.3);

      // 8. playTrexStomp: low stomp with highpass roll-off for phone speakers (~150 ms)
      const stomp = runCue((e) => e.playTrexStomp());
      expect(stomp.fakeCtx.oscillators.length).toBeGreaterThanOrEqual(1);
      expect(stomp.fakeCtx.filters.some((f) => f.type === 'highpass')).toBe(true);
      expect(stomp.maxDuration).toBeGreaterThanOrEqual(0.14);
      expect(stomp.maxDuration).toBeLessThanOrEqual(0.2);

      // 9. playRaptorStep: quick double claw clicks (~80 ms)
      const raptor = runCue((e) => e.playRaptorStep());
      expect(raptor.fakeCtx.oscillators).toHaveLength(2);
      expect(raptor.fakeCtx.bufferSources).toHaveLength(2);
      expect(raptor.fakeCtx.oscillators[1]!.startedAt!).toBeGreaterThan(
        raptor.fakeCtx.oscillators[0]!.startedAt!,
      );
      expect(raptor.maxDuration).toBeLessThanOrEqual(0.11);

      // 10. playAlert: comedic instrument "huh?" honk (~200 ms)
      const alert = runCue((e) => e.playAlert());
      expect(alert.fakeCtx.oscillators.length).toBeGreaterThanOrEqual(1);
      expect(alert.fakeCtx.filters.some((f) => f.type === 'bandpass')).toBe(true);
      expect(alert.maxDuration).toBeGreaterThanOrEqual(0.18);
      expect(alert.maxDuration).toBeLessThanOrEqual(0.25);

      // 11. playCaught: chomp crunch + low bite + downward slide whistle (~700 ms)
      const caught = runCue((e) => e.playCaught());
      expect(caught.fakeCtx.bufferSources.length).toBeGreaterThanOrEqual(1);
      const slideWhistle = caught.fakeCtx.oscillators.find((o) => {
        const ev = o.frequency.events;
        return o.type === 'sine' && ev.length >= 2 && ev[1]!.value < ev[0]!.value;
      });
      expect(slideWhistle).toBeDefined();
      expect(caught.maxDuration).toBeGreaterThanOrEqual(0.68);
      expect(caught.maxDuration).toBeLessThanOrEqual(0.75);

      // 12. playBackpack: zip sweep + bright ding (~300 ms)
      const backpack = runCue((e) => e.playBackpack());
      expect(backpack.fakeCtx.bufferSources.length).toBeGreaterThanOrEqual(1);
      expect(backpack.fakeCtx.oscillators.length).toBeGreaterThanOrEqual(3);
      expect(backpack.maxDuration).toBeGreaterThanOrEqual(0.28);
      expect(backpack.maxDuration).toBeLessThanOrEqual(0.35);

      // 13a. playEscaped(false): helicopter whirr + confetti pop + 4-note fanfare chord (~1.5 s)
      const escapedNormal = runCue((e) => e.playEscaped(false));
      expect(escapedNormal.fakeCtx.bufferSources.length).toBeGreaterThanOrEqual(10);
      expect(escapedNormal.fakeCtx.oscillators.length).toBeGreaterThanOrEqual(12);
      const confettiPop = escapedNormal.fakeCtx.oscillators.find((o) => {
        const ev = o.frequency.events;
        return o.type === 'sine' && ev.length >= 2 && ev[0]!.value === 240 && ev[1]!.value === 920;
      });
      expect(confettiPop).toBeDefined();
      expect(escapedNormal.maxDuration).toBeGreaterThanOrEqual(1.45);
      expect(escapedNormal.maxDuration).toBeLessThanOrEqual(1.56);

      // 13b. playEscaped(true): adds extra high chime sparkle (+300 ms -> ~1.8 s)
      const escapedPar = runCue((e) => e.playEscaped(true));
      expect(escapedPar.fakeCtx.oscillators.length).toBeGreaterThan(
        escapedNormal.fakeCtx.oscillators.length,
      );
      expect(escapedPar.maxDuration).toBeGreaterThanOrEqual(1.75);
      expect(escapedPar.maxDuration).toBeLessThanOrEqual(1.86);
    });
  });

  describe('playback integration: playStepTrace, playOutcome, and stopAll', () => {
    it('schedules all 4 step phases on AudioContext.currentTime at exact motion.phases offsets', () => {
      const fakeCtx = new FakeAudioContext();
      fakeCtx.currentTime = 2.0;
      const engine = createSoundEngine({
        createContext: () => fakeCtx,
        storage: null,
        random: deterministicRandom(),
      });
      engine.unlock();

      const rexBefore = makeDino({ id: 'rex-1', kind: 'trex', pos: { x: 4, y: 2 } });
      const rexAfter = makeDino({ id: 'rex-1', kind: 'trex', pos: { x: 5, y: 2 } });
      const rapBefore = makeDino({
        id: 'rap-1',
        kind: 'raptor',
        name: 'Dot',
        pos: { x: 6, y: 5 },
      });
      const rapAfter = makeDino({
        id: 'rap-1',
        kind: 'raptor',
        name: 'Dot',
        pos: { x: 6, y: 6 },
      });
      const alertedBefore = makeDino({ id: 'rex-2', kind: 'trex', pos: { x: 2, y: 6 } });
      const alertedAfter = makeDino({
        id: 'rex-2',
        kind: 'trex',
        pos: { x: 2, y: 6 },
        alertedByTwig: true,
      });

      const richTrace = makeTrace({
        step: 4,
        action: 'R',
        playerBefore: { x: 1, y: 7 },
        playerAfter: { x: 2, y: 7 },
        pickedUpBackpack: true,
        triggeredTwig: true,
        alertedDinoIds: ['rex-2'],
        dinosBefore: [rexBefore, rapBefore, alertedBefore],
        dinosAfter: [rexAfter, rapAfter, alertedAfter],
        caught: {
          reason: 'cone',
          step: 4,
          tile: { x: 2, y: 7 },
          dinoId: 'rex-1',
          dinoKind: 'trex',
          dinoName: 'Big Rex',
        },
      });

      engine.playStepTrace(richTrace, motion.stepMs);

      const startTimes = [
        ...fakeCtx.oscillators.map((o) => o.startedAt!),
        ...fakeCtx.bufferSources.map((b) => b.startedAt!),
      ];

      // Phase 1 (0 ms -> 2.00 s), Phase 2 (160 ms -> 2.16 s), Phase 3 (220 ms -> 2.22 s), Phase 4 (360 ms -> 2.36 s)
      expect(startTimes.some((t) => Math.abs(t - 2.0) < 0.001)).toBe(true);
      expect(startTimes.some((t) => Math.abs(t - 2.16) < 0.001)).toBe(true);
      expect(startTimes.some((t) => Math.abs(t - 2.22) < 0.001)).toBe(true);
      expect(startTimes.some((t) => Math.abs(t - 2.36) < 0.001)).toBe(true);
    });

    it('scales playStepTrace phase offsets cleanly for fast-forward stepMs (120 ms)', () => {
      const fakeCtx = new FakeAudioContext();
      fakeCtx.currentTime = 5.0;
      const engine = createSoundEngine({
        createContext: () => fakeCtx,
        storage: null,
        random: deterministicRandom(),
      });
      engine.unlock();

      const rexBefore = makeDino({ id: 'rex-1', kind: 'trex', pos: { x: 4, y: 2 } });
      const rexAfter = makeDino({ id: 'rex-1', kind: 'trex', pos: { x: 5, y: 2 } });

      engine.playStepTrace(
        makeTrace({
          action: 'HIDE',
          playerBefore: { x: 1, y: 7 },
          playerAfter: { x: 1, y: 7 },
          triggeredTwig: false,
          alertedDinoIds: ['rex-alert'],
          dinosBefore: [rexBefore],
          dinosAfter: [rexAfter],
        }),
        motion.stepFastMs,
      );

      const startTimes = [
        ...fakeCtx.oscillators.map((o) => o.startedAt!),
        ...fakeCtx.bufferSources.map((b) => b.startedAt!),
      ];

      // 160/400 * 0.12 = 0.048 s; 220/400 * 0.12 = 0.066 s
      expect(startTimes.some((t) => Math.abs(t - 5.0) < 0.001)).toBe(true);
      expect(startTimes.some((t) => Math.abs(t - 5.048) < 0.001)).toBe(true);
      expect(startTimes.some((t) => Math.abs(t - 5.066) < 0.001)).toBe(true);
    });

    it('plays at most one stomp/claw cue per dino kind and skips alerted or stationary dinos', () => {
      const fakeCtx = new FakeAudioContext();
      const engine = createSoundEngine({
        createContext: () => fakeCtx,
        storage: null,
        random: deterministicRandom(),
      });
      engine.unlock();

      // Alerted T-Rex held its tile -> zero dino stomp/claw nodes when player did not move either.
      const alertedTrace = makeTrace({
        action: 'R',
        playerBefore: { x: 0, y: 0 },
        playerAfter: { x: 0, y: 0 },
        alertedDinoIds: ['rex-1'],
        dinosBefore: [makeDino({ id: 'rex-1', pos: { x: 3, y: 3 } })],
        dinosAfter: [
          makeDino({ id: 'rex-1', pos: { x: 3, y: 3 }, alertedByTwig: true }),
        ],
      });
      engine.playStepTrace(alertedTrace);
      // Only alert honk at phase 2, NO highpass stomp at phase 3.
      expect(fakeCtx.filters.some((f) => f.type === 'highpass')).toBe(false);

      // Two moving T-Rexes on the same step -> only ONE stomp (one highpass filter).
      const before = fakeCtx.filters.length;
      engine.playStepTrace(
        makeTrace({
          playerBefore: { x: 0, y: 0 },
          playerAfter: { x: 0, y: 0 },
          dinosBefore: [
            makeDino({ id: 'rex-1', pos: { x: 2, y: 2 } }),
            makeDino({ id: 'rex-2', pos: { x: 4, y: 4 } }),
          ],
          dinosAfter: [
            makeDino({ id: 'rex-1', pos: { x: 3, y: 2 } }),
            makeDino({ id: 'rex-2', pos: { x: 5, y: 4 } }),
          ],
        }),
      );
      const newHighpassFilters = fakeCtx.filters
        .slice(before)
        .filter((f) => f.type === 'highpass');
      expect(newHighpassFilters).toHaveLength(1);
    });

    it('playOutcome plays escaped (with/without par sparkle), avoids double-playing caught, and handles out_of_steps softly', () => {
      const fakeCtx = new FakeAudioContext();
      const engine = createSoundEngine({
        createContext: () => fakeCtx,
        storage: null,
        random: deterministicRandom(),
      });
      engine.unlock();

      // 1. Escaped at par (stepsUsed <= par) vs over par
      const escapedRes = simulateRun(testLevel, ['R', 'R', 'R']);
      expect(escapedRes.escaped).toBe(true);

      const beforeAtPar = fakeCtx.oscillators.length;
      engine.playOutcome(escapedRes, 3);
      const atParOscCount = fakeCtx.oscillators.length - beforeAtPar;

      const beforeOverPar = fakeCtx.oscillators.length;
      engine.playOutcome(escapedRes, 2);
      const overParOscCount = fakeCtx.oscillators.length - beforeOverPar;
      expect(atParOscCount).toBeGreaterThan(overParOscCount);

      // 2. Caught after playStepTrace already played caught -> playOutcome does NOT double-play!
      const caughtTrace = makeTrace({
        step: 2,
        caught: {
          reason: 'same_tile',
          step: 2,
          tile: { x: 2, y: 7 },
          dinoId: 'rex-1',
          dinoKind: 'trex',
          dinoName: 'Big Rex',
        },
      });
      const caughtResult: SimulationResult = {
        outcome: 'caught',
        escaped: false,
        stepsUsed: 2,
        hasBackpack: true,
        playerPos: { x: 2, y: 7 },
        playerFacing: 'R',
        dinos: [],
        steps: [caughtTrace],
        caught: caughtTrace.caught,
      };

      engine.playRunStart();
      engine.playStepTrace(caughtTrace);
      const afterTraceCounts = fakeCtx.snapshotCounts();
      engine.playOutcome(caughtResult, 3);
      expect(fakeCtx.snapshotCounts()).toEqual(afterTraceCounts);

      // 3. Caught via standalone playOutcome (e.g. after skip / stopAll) DOES play caught once.
      engine.stopAll();
      const beforeStandalone = fakeCtx.snapshotCounts();
      engine.playOutcome(caughtResult, 3);
      expect(fakeCtx.oscillators.length).toBeGreaterThan(
        beforeStandalone.oscillators,
      );
      expect(fakeCtx.bufferSources.length).toBeGreaterThan(
        beforeStandalone.bufferSources,
      );

      // 4. out_of_steps plays soft downward slide whistle only (zero chomp noise bursts).
      const outOfStepsRes = simulateRun(testLevel, ['R', 'R']);
      expect(outOfStepsRes.caught?.reason).toBe('out_of_steps');
      const beforeOos = fakeCtx.snapshotCounts();
      engine.playOutcome(outOfStepsRes, 3);
      expect(fakeCtx.oscillators.length - beforeOos.oscillators).toBe(1);
      expect(fakeCtx.bufferSources.length - beforeOos.bufferSources).toBe(0);
    });

    it('stopAll immediately stops and disconnects scheduled sources and keeps engine usable afterward', () => {
      const fakeCtx = new FakeAudioContext();
      const engine = createSoundEngine({
        createContext: () => fakeCtx,
        storage: null,
        random: deterministicRandom(),
      });

      // Safe no-op before unlock.
      expect(() => engine.stopAll()).not.toThrow();

      engine.unlock();
      engine.playEscaped(true);
      const createdOscs = [...fakeCtx.oscillators];
      const createdBufs = [...fakeCtx.bufferSources];
      expect(createdOscs.length).toBeGreaterThan(0);
      expect(createdBufs.length).toBeGreaterThan(0);

      fakeCtx.currentTime = 1.25;
      engine.stopAll();

      for (const osc of createdOscs) {
        expect(osc.disconnected).toBe(true);
        expect(osc.stopCalls[osc.stopCalls.length - 1]).toBe(1.25);
      }
      for (const src of createdBufs) {
        expect(src.disconnected).toBe(true);
        expect(src.stopCalls[src.stopCalls.length - 1]).toBe(1.25);
      }

      // Playing again after stopAll creates new nodes routed through a fresh connected bus.
      const beforeReplay = fakeCtx.oscillators.length;
      engine.playAddStep(1);
      expect(fakeCtx.oscillators.length).toBeGreaterThan(beforeReplay);
    });

    it('reuses a single noise buffer, cleans up nodes on onended, and recovers from a closed AudioContext', () => {
      const ctx1 = new FakeAudioContext();
      const ctx2 = new FakeAudioContext();
      let calls = 0;
      const engine = createSoundEngine({
        createContext: () => {
          calls += 1;
          return calls === 1 ? ctx1 : ctx2;
        },
        storage: null,
        random: deterministicRandom(),
      });

      engine.unlock();
      engine.playHide();
      engine.playTwig();
      engine.playCaught();
      expect(ctx1.buffers).toHaveLength(1);

      // Firing onended disconnects the finished source cleanly.
      const osc = ctx1.oscillators[0]!;
      expect(osc.disconnected).toBe(false);
      expect(osc.onended).not.toBeNull();
      (osc.onended as () => void)();
      expect(osc.disconnected).toBe(true);

      // If the browser closes the context, the next play creates a fresh context cleanly.
      ctx1.state = 'closed';
      engine.playAddStep(4);
      expect(calls).toBe(2);
      expect(ctx2.oscillators.length).toBeGreaterThan(0);
      expect(ctx2.masterGain!.gain.value).toBeLessThanOrEqual(MASTER_GAIN_CAP);
    });
  });

  describe('default soundEngine singleton', () => {
    it('exports a ready-to-wire SoundEngine singleton safely in Node/SSR environments', () => {
      expect(typeof soundEngine.unlock).toBe('function');
      expect(typeof soundEngine.isMuted).toBe('function');
      expect(typeof soundEngine.setMuted).toBe('function');
      expect(typeof soundEngine.toggleMute).toBe('function');
      expect(typeof soundEngine.playStepTrace).toBe('function');
      expect(typeof soundEngine.playOutcome).toBe('function');
      expect(typeof soundEngine.stopAll).toBe('function');
      expect(() => soundEngine.unlock()).not.toThrow();
    });
  });
});
