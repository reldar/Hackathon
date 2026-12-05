import { describe, expect, it } from 'vitest';
import {
  dayKeyFromParkNumber,
  isSundaySafariDayKey,
  parkNumberFromDayKey,
  pointsMultiplierForDayKey,
  specialEventForDayKey,
  weekdayFromDayKey,
} from '../../daily';
import { LEVELS as TUTORIAL_PARKS } from '../../levels';
import { calculateEscapePoints } from '../../scoring';
import { countSolutions } from '../../solver';
import type { Coord, Direction, LevelDefinition, TileType } from '../../types';
import { fingerprintLevel } from '../fingerprint';
import { generateDailyPark } from '../generate';
import { createRng, hashSeed, seedFor } from '../prng';

function rotateLevelCW(level: LevelDefinition): LevelDefinition {
  const max = 7;
  const rotC = (c: Coord): Coord => ({ x: max - c.y, y: c.x });
  const rotD: Record<Direction, Direction> = { U: 'R', R: 'D', D: 'L', L: 'U' };
  const grid: TileType[][] = Array.from({ length: 8 }, () => Array<TileType>(8).fill('ground'));
  for (let y = 0; y < 8; y += 1) {
    for (let x = 0; x < 8; x += 1) {
      const dst = rotC({ x, y });
      grid[dst.y]![dst.x] = level.grid[y]![x]!;
    }
  }
  return {
    ...level,
    grid,
    start: rotC(level.start),
    backpack: rotC(level.backpack),
    helipad: rotC(level.helipad),
    dinos: level.dinos.map((d) => ({
      ...d,
      patrol: d.patrol.map(rotC),
      initialFacing: rotD[d.initialFacing],
    })),
  };
}

function mirrorLevelX(level: LevelDefinition): LevelDefinition {
  const max = 7;
  const mirC = (c: Coord): Coord => ({ x: max - c.x, y: c.y });
  const mirD: Record<Direction, Direction> = { U: 'U', D: 'D', L: 'R', R: 'L' };
  const grid = level.grid.map((row) => [...row].reverse());
  return {
    ...level,
    grid,
    start: mirC(level.start),
    backpack: mirC(level.backpack),
    helipad: mirC(level.helipad),
    dinos: level.dinos.map((d) => ({
      ...d,
      patrol: d.patrol.map(mirC),
      initialFacing: mirD[d.initialFacing],
    })),
  };
}

describe('daily calendar, Sunday Safari schedule & Ranger Points', () => {
  it('maps dayKey <-> parkNumber bijectively from epoch Monday 2026-11-30', () => {
    expect(parkNumberFromDayKey('2026-11-30')).toBe(1);
    expect(weekdayFromDayKey('2026-11-30')).toBe(0);
    expect(parkNumberFromDayKey('2026-12-05')).toBe(6);
    expect(parkNumberFromDayKey('2026-12-06')).toBe(7);
    for (let n = 1; n <= 120; n += 1) {
      const dk = dayKeyFromParkNumber(n);
      expect(parkNumberFromDayKey(dk)).toBe(n);
    }
  });

  it('schedules Sunday Safari strictly every 2nd Sunday with 2x points', () => {
    // Alternating Sundays: Dec 6 (Safari), Dec 13 (normal), Dec 20 (Safari), Dec 27 (normal), Jan 3 (Safari)
    expect(isSundaySafariDayKey('2026-12-06')).toBe(true);
    expect(specialEventForDayKey('2026-12-06')).toBe('sunday_safari');
    expect(pointsMultiplierForDayKey('2026-12-06')).toBe(2);

    expect(isSundaySafariDayKey('2026-12-13')).toBe(false);
    expect(specialEventForDayKey('2026-12-13')).toBeUndefined();
    expect(pointsMultiplierForDayKey('2026-12-13')).toBe(1);

    expect(isSundaySafariDayKey('2026-12-20')).toBe(true);
    expect(isSundaySafariDayKey('2026-12-27')).toBe(false);
    expect(isSundaySafariDayKey('2027-01-03')).toBe(true);

    // Never on Mon–Sat
    expect(isSundaySafariDayKey('2026-12-05')).toBe(false);
    expect(isSundaySafariDayKey('2026-12-07')).toBe(false);
  });

  it('doubles Ranger Points on Sunday Safari escapes', () => {
    const base = calculateEscapePoints({
      escaped: true,
      stepsUsed: 13,
      par: 13,
      catchesCount: 0,
      pointsMultiplier: 1,
    });
    const safari = calculateEscapePoints({
      escaped: true,
      stepsUsed: 13,
      par: 13,
      catchesCount: 0,
      pointsMultiplier: 2,
    });
    // 100 base + (14-13)*10 efficiency + 50 par + 25 clean = 185
    expect(base).toBe(185);
    expect(safari).toBe(370);
    expect(
      calculateEscapePoints({ escaped: false, stepsUsed: 13, par: 13, catchesCount: 1, pointsMultiplier: 2 }),
    ).toBe(0);
  });
});

describe('seeded PRNG, solution counter & 8-symmetry fingerprinting', () => {
  it('produces golden deterministic PRNG sequences and requires a non-empty secret salt', () => {
    expect(hashSeed('twig-and-fang')).toBe(hashSeed('twig-and-fang'));
    const a = createRng(123456);
    const b = createRng(123456);
    const seqA = Array.from({ length: 8 }, () => a.next());
    const seqB = Array.from({ length: 8 }, () => b.next());
    expect(seqA).toEqual(seqB);
    expect(() => seedFor('', '2026-12-06', 0)).toThrow();
    expect(seedFor('secret-a', '2026-12-06', 0)).not.toBe(seedFor('secret-b', '2026-12-06', 0));
  });

  it('counts exact optimal solutions on a minimal board', () => {
    const g = (rows: string[]) =>
      rows.map((r) => [...r].map((c) => ({ '.': 'ground', '#': 'rock', S: 'start', B: 'backpack', H: 'helipad' })[c]!)) as LevelDefinition['grid'];
    // (0,0) -> B(1,0) -> H(2,0): exact unique 2-step plan ['R','R']; 3-step plans include HIDE before/after
    const tiny: LevelDefinition = {
      parkNumber: 1,
      weekday: 0,
      par: 2,
      start: { x: 0, y: 0 },
      backpack: { x: 1, y: 0 },
      helipad: { x: 2, y: 0 },
      grid: g(['SBH#####', '########', '########', '########', '########', '########', '########', '########']),
      dinos: [],
    };
    const counts = countSolutions(tiny, 3, 64);
    expect(counts[2]).toBe(1);
    expect(counts[3]).toBe(2); // ['HIDE','R','R'] and ['R','HIDE','R']
  });

  it('produces identical fingerprints under rotation and mirroring', () => {
    const base = TUTORIAL_PARKS[0]!;
    const fpBase = fingerprintLevel(base);
    expect(fingerprintLevel(rotateLevelCW(base))).toBe(fpBase);
    expect(fingerprintLevel(rotateLevelCW(rotateLevelCW(base)))).toBe(fpBase);
    expect(fingerprintLevel(mirrorLevelX(base))).toBe(fpBase);
    expect(fingerprintLevel(TUTORIAL_PARKS[1]!)).not.toBe(fpBase);
  });

  it('generates deterministically and skips rejected attempts when curated', () => {
    const first = generateDailyPark('2026-12-08', { salt: 'unit-test-secret', attempts: 50 });
    const second = generateDailyPark('2026-12-08', { salt: 'unit-test-secret', attempts: 50 });
    expect(first).not.toBeNull();
    expect(second).toEqual(first);

    const rerolled = generateDailyPark('2026-12-08', {
      salt: 'unit-test-secret',
      attempts: 50,
      rejectedAttempts: new Set([first!.attempt]),
    });
    expect(rerolled).not.toBeNull();
    expect(rerolled!.attempt).not.toBe(first!.attempt);
  }, 15_000);
});
