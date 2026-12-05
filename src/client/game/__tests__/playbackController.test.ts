import { describe, expect, it, vi } from 'vitest';
import { motion } from '../../../brand/tokens';
import { createInitialState, isSafePartialRun, simulateRun } from '../../../shared/sim';
import type { Action, LevelDefinition } from '../../../shared/types';
import { renderBoard } from '../../renderer/boardRenderer';
import { drawLeafConfettiPiece } from '../../renderer/sprites';
import {
  CAUGHT_SEQUENCE_MS,
  computePlaybackFrame,
  computeRewindFrame,
  createPlaybackController,
  createRewindController,
  ESCAPED_SEQUENCE_MS,
  playbackDurationMs,
  REDUCED_FADE_MS,
  REWIND_DURATION_MS,
} from '../playbackController';

const g = (rows: string[]) =>
  rows.map((r) => [...r].map((c) => ({ '.': 'ground', '#': 'rock', f: 'fern', t: 'twig', S: 'start', B: 'backpack', H: 'helipad' })[c]!)) as LevelDefinition['grid'];

// Ranger walks right along row 7; Big Rex paces row 0 far away (escape), or stands in the way (caught).
const level: LevelDefinition = {
  parkNumber: 99,
  weekday: 0,
  par: 3,
  start: { x: 0, y: 7 },
  backpack: { x: 1, y: 7 },
  helipad: { x: 3, y: 7 },
  grid: g(['........', '........', '........', '........', '........', '........', '........', 'SB.H....']),
  dinos: [{ id: 'rex-1', kind: 'trex', name: 'Big Rex', patrol: [{ x: 6, y: 0 }, { x: 7, y: 0 }], initialFacing: 'R' }],
};
const escapePlan: Action[] = ['R', 'R', 'R'];
const caughtLevel: LevelDefinition = {
  ...level,
  dinos: [{ id: 'rex-1', kind: 'trex', name: 'Big Rex', patrol: [{ x: 4, y: 7 }], initialFacing: 'L' }],
};

const timing = { stepMs: motion.stepMs, reducedMotion: false };

describe('playbackController', () => {
  it('ends every step on the exact sim.ts trace state, in R3 phase order', () => {
    const result = simulateRun(level, escapePlan);
    const init = createInitialState(level);
    result.steps.forEach((trace, i) => {
      const at = (ms: number) => computePlaybackFrame(level, init, result, i * motion.stepMs + ms, timing);
      expect(at(10).phase).toBe('player');
      expect(at(10).state.dinos).toBe(trace.dinosBefore);
      expect(at(180).phase).toBe('twig');
      expect(at(300).phase).toBe('dinos');
      const end = at(380);
      expect(end.phase).toBe('check');
      expect(end.state.playerPos).toEqual(trace.playerAfter);
      expect(end.state.dinos).toBe(trace.dinosAfter);
      expect(end.step).toBe(trace.step);
    });
  });

  it('plays the escaped sequence then reports done', () => {
    const result = simulateRun(level, escapePlan);
    expect(result.escaped).toBe(true);
    const init = createInitialState(level);
    const total = playbackDurationMs(result, timing);
    expect(total).toBe(3 * motion.stepMs + ESCAPED_SEQUENCE_MS);
    const mid = computePlaybackFrame(level, init, result, 3 * motion.stepMs + 1000, timing);
    expect(mid.phase).toBe('escaped');
    expect(mid.effects.helicopter?.tile).toEqual(level.helipad);
    expect(mid.effects.confetti?.length).toBeGreaterThan(0);
    expect(computePlaybackFrame(level, init, result, total, timing).done).toBe(true);
  });

  it('plays the caught sequence with chomp, shake and hat arc', () => {
    const result = simulateRun(caughtLevel, escapePlan);
    expect(result.outcome).toBe('caught');
    const init = createInitialState(caughtLevel);
    const stepsMs = result.steps.length * motion.stepMs;
    const f = computePlaybackFrame(caughtLevel, init, result, stepsMs + 450, timing);
    expect(f.phase).toBe('caught');
    expect(f.effects.catchingDinoId).toBe('rex-1');
    expect(f.effects.chompBurst).not.toBeNull();
    expect(f.effects.shakeOffset).not.toBeNull();
    expect(f.effects.hatArc).not.toBeNull();
    expect(computePlaybackFrame(caughtLevel, init, result, stepsMs + CAUGHT_SEQUENCE_MS, timing).done).toBe(true);
  });

  it('emits 120 ms crossFade progress (0 -> 1) per step and drops shake, confetti, and hops under reducedMotion', () => {
    const rm = { stepMs: motion.stepMs, reducedMotion: true };
    const esc = simulateRun(level, escapePlan);
    const init = createInitialState(level);

    // Step 1 cross-fade (0 -> 120 ms from initial state to step-1 trace)
    const start1 = computePlaybackFrame(level, init, esc, 0, rm);
    const mid1 = computePlaybackFrame(level, init, esc, REDUCED_FADE_MS / 2, rm);
    const endFade1 = computePlaybackFrame(level, init, esc, REDUCED_FADE_MS, rm);
    const hold1 = computePlaybackFrame(level, init, esc, 240, rm);

    expect(start1.effects.crossFade).toBeDefined();
    expect(start1.effects.crossFade?.fromState).toEqual(init);
    expect(start1.effects.crossFade?.progress).toBe(0);
    expect(mid1.effects.crossFade?.progress).toBeCloseTo(0.5, 5);
    expect(endFade1.effects.crossFade?.progress).toBe(1);
    expect(hold1.effects.crossFade).toBeUndefined();
    expect(start1.effects.playerHopPx).toBeUndefined();
    expect(start1.effects.shakeOffset).toBeUndefined();

    // Step 2 cross-fade starts from exact step-1 end state
    const start2 = computePlaybackFrame(level, init, esc, motion.stepMs, rm);
    expect(start2.effects.crossFade?.fromState.playerPos).toEqual(esc.steps[0]!.playerAfter);
    expect(start2.effects.crossFade?.progress).toBe(0);

    // Caught & Escaped outcome checks under reducedMotion
    const caught = simulateRun(caughtLevel, escapePlan);
    const caughtInit = createInitialState(caughtLevel);
    const cf = computePlaybackFrame(caughtLevel, caughtInit, caught, caught.steps.length * motion.stepMs + 60, rm);
    expect(cf.effects.shakeOffset).toBeUndefined();
    expect(cf.effects.hatArc).toBeUndefined();
    expect(cf.effects.caughtFlashTile).toEqual({ tile: caught.caught!.tile, alpha: 1 });
    expect(cf.effects.chompBurst).toEqual({ tile: caught.caught!.tile, scale: 1, alpha: 1 });

    const ef = computePlaybackFrame(level, init, esc, esc.steps.length * motion.stepMs + 60, rm);
    expect(ef.effects.confetti).toEqual([]);

    // Verify boardRenderer crossFade hook blends outgoing (1 -> 0) and incoming (0 -> 1) sprite alphas without shake
    const recordedAlphas: number[] = [];
    const translateSpy = vi.fn();
    const mockCtx = new Proxy(
      {
        globalAlpha: 1,
        translate: translateSpy,
        measureText: () => ({ width: 16 }),
      },
      {
        get(target, prop) {
          if (prop in target) return (target as Record<string | symbol, unknown>)[prop];
          return () => {};
        },
        set(target, prop, value) {
          if (prop === 'globalAlpha') recordedAlphas.push(Number(value));
          (target as Record<string | symbol, unknown>)[prop] = value;
          return true;
        },
      },
    ) as unknown as CanvasRenderingContext2D;

    renderBoard(mockCtx, {
      level,
      state: mid1.state,
      tilePx: 48,
      isPlanning: false,
      effects: { ...mid1.effects, shakeOffset: { x: 6, y: 0 }, confetti: [{ x: 1, y: 1, angle: 0, color: '#4CAF6A' }] },
    });
    expect(translateSpy).not.toHaveBeenCalledWith(6, 0);
    expect(recordedAlphas.some((a) => Math.abs(a - 0.5) < 1e-6)).toBe(true);
  });

  it('interpolates 240 ms Rewind smoothly from fromState (0 ms) to exact step-0 positions (240 ms) and resets instantly under reducedMotion', () => {
    const result = simulateRun(level, escapePlan);
    const init = createInitialState(level);
    const lastTrace = result.steps[result.steps.length - 1]!;
    const fromState = {
      step: lastTrace.step,
      playerPos: lastTrace.playerAfter,
      playerFacing: lastTrace.playerFacing,
      hasBackpack: lastTrace.hasBackpack,
      isHidden: lastTrace.isHidden,
      dinos: lastTrace.dinosAfter,
    };

    // 0 ms -> exact fromState positions
    const f0 = computeRewindFrame(init, fromState, 0, false);
    expect(f0.phase).toBe('rewind');
    expect(f0.done).toBe(false);
    expect(f0.effects.playerRenderPos).toEqual(fromState.playerPos);
    expect(f0.effects.dinoRenderPosById?.['rex-1']).toEqual(fromState.dinos[0]!.pos);

    // Midpoint (120 ms) -> strictly between fromState and initial
    const fMid = computeRewindFrame(init, fromState, REWIND_DURATION_MS / 2, false);
    expect(fMid.phase).toBe('rewind');
    expect(fMid.done).toBe(false);
    expect(fMid.effects.playerRenderPos!.x).toBeGreaterThan(init.playerPos.x);
    expect(fMid.effects.playerRenderPos!.x).toBeLessThan(fromState.playerPos.x);

    // 240 ms -> exact step-0 positions and done === true
    const fEnd = computeRewindFrame(init, fromState, REWIND_DURATION_MS, false);
    expect(fEnd.phase).toBe('done');
    expect(fEnd.done).toBe(true);
    expect(fEnd.state).toBe(init);
    expect(fEnd.effects.playerRenderPos).toEqual(init.playerPos);
    expect(fEnd.effects.dinoRenderPosById?.['rex-1']).toEqual(init.dinos[0]!.pos);

    // Reduced motion -> instant 0 ms reset to exact step-0 positions
    const frames: ReturnType<typeof computeRewindFrame>[] = [];
    let finished = false;
    createRewindController({
      initial: init,
      fromState,
      reducedMotion: true,
      onFrame: (f) => frames.push(f),
      onDone: () => {
        finished = true;
      },
    });
    expect(finished).toBe(true);
    expect(frames).toHaveLength(1);
    expect(frames[0]!.done).toBe(true);
    expect(frames[0]!.state).toBe(init);
    expect(frames[0]!.effects.playerRenderPos).toEqual(init.playerPos);
    expect(frames[0]!.effects.dinoRenderPosById?.['rex-1']).toEqual(init.dinos[0]!.pos);
  });
});

describe('checkpoint replay (fastThroughStep)', () => {
  it('zips through the already-played steps, then plays new steps at normal speed', () => {
    const queue: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => queue.push(cb));
    vi.stubGlobal('cancelAnimationFrame', () => {});
    const tick = (t: number) => queue.splice(0).forEach((cb) => cb(t));

    const plan: Action[] = ['HIDE', 'HIDE', 'HIDE', 'HIDE', 'HIDE']; // Big Rex is far away: safe so far
    const result = simulateRun(level, plan);
    expect(isSafePartialRun(result)).toBe(true);
    const steps: number[] = [];
    createPlaybackController({
      level, initial: createInitialState(level), result, reducedMotion: false,
      onFrame: (f) => steps.push(f.step), onDone: () => {}, fastThroughStep: 3,
    });

    const zip = 3 * motion.stepFastMs + 1;
    tick(0);
    tick(zip);
    expect(steps.at(-1)).toBe(4); // 3 played steps took only 3 fast steps (normal speed would still be on step 1)
    tick(zip + motion.stepMs / 2);
    expect(steps.at(-1)).toBe(4); // step 4 (new) now runs at normal speed
    tick(zip + motion.stepMs + 1);
    expect(steps.at(-1)).toBe(5);
    vi.unstubAllGlobals();
  });

  it('rotates a vertically walking Big Rex toward travel direction and returns upright when still', () => {
    const verticalLevel: LevelDefinition = {
      ...level,
      dinos: [
        {
          id: 'rex-v',
          kind: 'trex',
          name: 'Big Rex',
          patrol: [{ x: 6, y: 2 }, { x: 6, y: 1 }, { x: 6, y: 2 }],
          initialFacing: 'U',
        },
        {
          id: 'rex-h',
          kind: 'trex',
          name: 'Big Rex',
          patrol: [{ x: 4, y: 0 }, { x: 5, y: 0 }],
          initialFacing: 'R',
        },
      ],
    };
    const init = createInitialState(verticalLevel);
    const result = simulateRun(verticalLevel, ['HIDE', 'HIDE']);

    // Step 1: rex-v walks Up (6,2 -> 6,1); rex-h walks Right (4,0 -> 5,0)
    const tiltRad = (24 * Math.PI) / 180;
    const midWalkUp = computePlaybackFrame(verticalLevel, init, result, 280, timing);
    expect(midWalkUp.phase).toBe('dinos');
    expect(midWalkUp.effects.dinoWalkRotationById?.['rex-v']).toBeCloseTo(-tiltRad, 5);
    expect(midWalkUp.effects.dinoWalkRotationById?.['rex-h']).toBe(0);

    // After landing (check phase): returns upright (no walk rotation)
    const landed = computePlaybackFrame(verticalLevel, init, result, 380, timing);
    expect(landed.phase).toBe('check');
    expect(landed.effects.dinoWalkRotationById).toBeUndefined();

    // Step 2: rex-v walks Down (6,1 -> 6,2)
    const midWalkDown = computePlaybackFrame(verticalLevel, init, result, motion.stepMs + 280, timing);
    expect(midWalkDown.phase).toBe('dinos');
    expect(midWalkDown.effects.dinoWalkRotationById?.['rex-v']).toBeCloseTo(tiltRad, 5);

    // Under reduced motion: never rotates
    const reduced = computePlaybackFrame(verticalLevel, init, result, 280, { stepMs: motion.stepMs, reducedMotion: true });
    expect(reduced.effects.dinoWalkRotationById).toBeUndefined();
  });

  it('emits 52 mixed real-life 3D-tumbling paper confetti pieces that fade out and never draw oval ellipses', () => {
    const result = simulateRun(level, escapePlan);
    const init = createInitialState(level);
    const stepsMs = result.steps.length * motion.stepMs;

    const early = computePlaybackFrame(level, init, result, stepsMs + ESCAPED_SEQUENCE_MS * 0.3, timing);
    expect(early.effects.confetti).toEqual([]);

    const burst = computePlaybackFrame(level, init, result, stepsMs + ESCAPED_SEQUENCE_MS * 0.65, timing);
    const pieces = burst.effects.confetti ?? [];
    expect(pieces).toHaveLength(52);
    const shapes = new Set(pieces.map((p) => p.shape));
    expect(shapes).toEqual(new Set(['rect', 'square', 'ribbon', 'circle']));
    for (const piece of pieces) {
      expect(piece.scale).toBeGreaterThan(0.5);
      expect(piece.backColor).toBeDefined();
      expect(typeof piece.tilt).toBe('number');
      expect(piece.alpha).toBe(1);
    }

    const tail = computePlaybackFrame(level, init, result, stepsMs + ESCAPED_SEQUENCE_MS * 0.96, timing);
    expect(tail.effects.confetti).toHaveLength(52);
    expect((tail.effects.confetti ?? []).every((p) => (p.alpha ?? 1) < 1)).toBe(true);

    const arcSpy = vi.fn();
    const bezierSpy = vi.fn();
    const ellipseSpy = vi.fn();
    const fillStyles: string[] = [];
    const mockCtx = new Proxy(
      {
        globalAlpha: 1,
        fillStyle: '',
        arc: arcSpy,
        bezierCurveTo: bezierSpy,
        ellipse: ellipseSpy,
      },
      {
        get(target, prop) {
          if (prop in target) return (target as Record<string | symbol, unknown>)[prop];
          return () => {};
        },
        set(target, prop, value) {
          if (prop === 'fillStyle') fillStyles.push(String(value));
          (target as Record<string | symbol, unknown>)[prop] = value;
          return true;
        },
      },
    ) as unknown as CanvasRenderingContext2D;

    // Front face rect, flipped back-face square, curled ribbon, and punched circle
    drawLeafConfettiPiece(mockCtx, 100, 100, 48, 0.4, '#FF7A1A', {
      shape: 'rect',
      tilt: 0.2,
      backColor: '#B84A00',
      scale: 1.1,
      alpha: 1,
    });
    drawLeafConfettiPiece(mockCtx, 120, 100, 48, 0.9, '#FF7A1A', {
      shape: 'square',
      tilt: Math.PI,
      backColor: '#B84A00',
      scale: 1,
      alpha: 0.9,
    });
    drawLeafConfettiPiece(mockCtx, 140, 100, 48, 0.1, '#2BB673', {
      shape: 'ribbon',
      tilt: 0.8,
      backColor: '#2E7D57',
    });
    drawLeafConfettiPiece(mockCtx, 160, 100, 48, 0.2, '#2F80ED', {
      shape: 'circle',
      tilt: 0.3,
      backColor: '#3B7EA1',
    });

    expect(fillStyles).toContain('#FF7A1A');
    expect(fillStyles).toContain('#B84A00'); // reverse paper color used when cos(tilt) < 0
    expect(bezierSpy).toHaveBeenCalled();
    expect(arcSpy).toHaveBeenCalled();
    expect(ellipseSpy).not.toHaveBeenCalled();
  });

  it('fires onOutcome once when entering the escape celebration before onDone', () => {
    const queue: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => queue.push(cb));
    vi.stubGlobal('cancelAnimationFrame', () => {});
    const tick = (t: number) => queue.splice(0).forEach((cb) => cb(t));

    const result = simulateRun(level, escapePlan);
    const events: string[] = [];
    createPlaybackController({
      level,
      initial: createInitialState(level),
      result,
      reducedMotion: false,
      onFrame: () => {},
      onOutcome: () => events.push('outcome'),
      onDone: () => events.push('done'),
    });

    const stepsMs = result.steps.length * motion.stepMs;
    tick(0);
    tick(stepsMs - 10);
    expect(events).toEqual([]);
    tick(stepsMs + 50);
    expect(events).toEqual(['outcome']);
    tick(stepsMs + 400);
    expect(events).toEqual(['outcome']);
    tick(stepsMs + ESCAPED_SEQUENCE_MS + 10);
    expect(events).toEqual(['outcome', 'done']);
    vi.unstubAllGlobals();
  });
});
