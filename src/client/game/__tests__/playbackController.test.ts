import { describe, expect, it } from 'vitest';
import { motion } from '../../../brand/tokens';
import { createInitialState, simulateRun } from '../../../shared/sim';
import type { Action, LevelDefinition } from '../../../shared/types';
import {
  CAUGHT_SEQUENCE_MS,
  computePlaybackFrame,
  ESCAPED_SEQUENCE_MS,
  playbackDurationMs,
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

  it('reduced motion drops shake, confetti, hops and keeps rule info', () => {
    const rm = { stepMs: motion.stepMs, reducedMotion: true };
    const caught = simulateRun(caughtLevel, escapePlan);
    const init = createInitialState(caughtLevel);
    const f = computePlaybackFrame(caughtLevel, init, caught, caught.steps.length * motion.stepMs + 60, rm);
    expect(f.effects.shakeOffset).toBeUndefined();
    expect(f.effects.chompBurst).toBeUndefined();
    expect(f.effects.caughtFlashTile?.tile).toEqual(caught.caught!.tile);
    const esc = simulateRun(level, escapePlan);
    const e = computePlaybackFrame(level, createInitialState(level), esc, esc.steps.length * motion.stepMs + 60, rm);
    expect(e.effects.confetti).toEqual([]);
    expect(computePlaybackFrame(level, createInitialState(level), esc, 10, rm).effects.playerHopPx).toBeUndefined();
  });
});
