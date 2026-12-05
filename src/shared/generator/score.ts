/**
 * Twig & Fang — Park Fairness Gates, Ablation Tests & Fun-Scoring Engine (Stage 9)
 */

import { simulateRun } from '../sim';
import { countSolutions, solveLevel, type SolveResult } from '../solver';
import {
  GRID_COLS,
  GRID_ROWS,
  MAX_STEPS,
  type LevelDefinition,
  type TileType,
} from '../types';
import { anchorSignature, gridSymmetryRatio } from './fingerprint';
import type { DifficultyProfile } from './profiles';

export interface ParkMetrics {
  readonly acceptable: boolean;
  readonly rejectReason?: string;
  readonly par: number;
  readonly naiveLen: number;
  readonly detour: number;
  readonly optimalCount: number;
  readonly nearCount: number;
  readonly exploredStates: number;
  readonly coverage: number;
  readonly usesHide: boolean;
  readonly usesFern: boolean;
  readonly usesTwig: boolean;
  readonly fernEssential: boolean;
  readonly twigEssential: boolean;
  readonly allDinosMatter: boolean;
  readonly symmetry: number;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function replaceTileType(
  level: LevelDefinition,
  from: TileType,
  to: TileType,
): LevelDefinition {
  return {
    ...level,
    grid: level.grid.map((row) => row.map((cell) => (cell === from ? to : cell))),
  };
}

function countTileType(level: LevelDefinition, target: TileType): number {
  let count = 0;
  for (let y = 0; y < GRID_ROWS; y += 1) {
    for (let x = 0; x < GRID_COLS; x += 1) {
      if (level.grid[y]![x] === target) count += 1;
    }
  }
  return count;
}

function measureCoverage(level: LevelDefinition, solution: readonly import('../types').Action[]): number {
  const sim = simulateRun(level, solution);
  const visited = new Set<string>([`${level.start.x},${level.start.y}`]);
  for (const step of sim.steps) {
    visited.add(`${step.playerAfter.x},${step.playerAfter.y}`);
  }
  let walkable = 0;
  for (let y = 0; y < GRID_ROWS; y += 1) {
    for (let x = 0; x < GRID_COLS; x += 1) {
      if (level.grid[y]![x] !== 'rock') walkable += 1;
    }
  }
  return walkable > 0 ? visited.size / walkable : 0;
}

/**
 * Evaluates fairness gates, solution counts, mechanic usage, and ablation checks for a solved park.
 */
export function measurePark(
  level: LevelDefinition,
  solved: SolveResult,
  naiveLen: number,
  profile: DifficultyProfile,
): ParkMetrics {
  const par = solved.par!;
  const solution = solved.solution!;
  const detour = par - naiveLen;

  const reject = (reason: string): ParkMetrics => ({
    acceptable: false,
    rejectReason: reason,
    par,
    naiveLen,
    detour,
    optimalCount: 0,
    nearCount: 0,
    exploredStates: solved.exploredStates,
    coverage: 0,
    usesHide: false,
    usesFern: false,
    usesTwig: false,
    fernEssential: false,
    twigEssential: false,
    allDinosMatter: false,
    symmetry: 0,
  });

  if (detour < profile.minDetour) {
    return reject(`detour ${detour} < ${profile.minDetour}`);
  }

  const nearLimit = Math.min(MAX_STEPS, par + 2);
  const counts = countSolutions(level, nearLimit, Math.max(64, profile.maxOptimalSolutions + 4));
  const optimalCount = counts[par] ?? 0;
  let nearCount = 0;
  for (let len = par; len <= nearLimit; len += 1) {
    nearCount += counts[len] ?? 0;
  }

  if (optimalCount === 0 || optimalCount > profile.maxOptimalSolutions) {
    return reject(`optimalCount ${optimalCount} outside 1..${profile.maxOptimalSolutions}`);
  }
  if (nearCount < profile.minNearSolutions) {
    return reject(`nearCount ${nearCount} < ${profile.minNearSolutions}`);
  }

  // Inspect optimal solution trace for mechanic usage
  const sim = simulateRun(level, solution);
  const usesHide = sim.steps.some((s) => s.action === 'HIDE');
  const usesFern = sim.steps.some((s) => s.isHidden);
  const usesTwig = sim.steps.some((s) => s.triggeredTwig);

  // Ablation 1: fern & twig essentiality
  let fernEssential = false;
  if (countTileType(level, 'fern') > 0) {
    const noFerns = solveLevel(replaceTileType(level, 'fern', 'ground'), par);
    fernEssential = !noFerns.solvable || (noFerns.par ?? 99) > par;
  }

  let twigEssential = false;
  if (countTileType(level, 'twig') > 0) {
    const noTwigs = solveLevel(replaceTileType(level, 'twig', 'ground'), par);
    twigEssential = !noTwigs.solvable || (noTwigs.par ?? 99) > par;
  }

  if (profile.requireEssentialMechanic && !fernEssential && !twigEssential) {
    return reject('missing required essential fern/twig mechanic');
  }

  // Ablation 2: every dinosaur must materially change par or optimal solution count
  let allDinosMatter = true;
  for (let i = 0; i < level.dinos.length; i += 1) {
    const withoutDino: LevelDefinition = {
      ...level,
      dinos: level.dinos.filter((_, idx) => idx !== i),
    };
    const subSolve = solveLevel(withoutDino, par);
    if (subSolve.solvable && subSolve.par !== null && subSolve.par < par) {
      continue; // removing dino shortened par -> clearly matters
    }
    const subCounts = countSolutions(withoutDino, par, optimalCount + 2);
    const subOptimal = subCounts[par] ?? 0;
    if (subOptimal <= optimalCount) {
      allDinosMatter = false;
      break;
    }
  }

  if (!allDinosMatter) {
    return reject('contains a decorative dinosaur');
  }

  const coverage = measureCoverage(level, solution);
  const symmetry = gridSymmetryRatio(level);

  return {
    acceptable: true,
    par,
    naiveLen,
    detour,
    optimalCount,
    nearCount,
    exploredStates: solved.exploredStates,
    coverage,
    usesHide,
    usesFern,
    usesTwig,
    fernEssential,
    twigEssential,
    allDinosMatter,
    symmetry,
  };
}

/**
 * Ranks acceptable parks so the generator selects the most fun, distinctive puzzle
 * across all candidate attempts for a given UTC day.
 */
export function scorePark(
  level: LevelDefinition,
  metrics: ParkMetrics,
  profile: DifficultyProfile,
  previousAnchorSig?: string | null,
): number {
  const tightness = clamp01(
    (profile.maxOptimalSolutions - metrics.optimalCount) /
      Math.max(1, profile.maxOptimalSolutions),
  );
  const detourScore = clamp01(metrics.detour / 4);
  const mechanicScore =
    (metrics.fernEssential ? 1.0 : 0) +
    (metrics.twigEssential ? 1.2 : 0) +
    (metrics.usesFern || metrics.usesTwig ? 0.35 : 0);
  const coverageScore = clamp01(metrics.coverage / 0.42);
  const thinkyScore = clamp01(Math.log2(Math.max(2, metrics.exploredStates)) / 11);

  // Encourage mechanic variety across weekdays (e.g. twigs Thu, ferns Fri)
  const varietyBonus =
    (level.weekday === 3 && metrics.usesTwig ? 0.6 : 0) +
    (level.weekday === 4 && metrics.usesFern ? 0.6 : 0) +
    (level.specialEvent === 'sunday_safari' && metrics.fernEssential && metrics.twigEssential
      ? 1.0
      : 0);

  const symmetryPenalty = metrics.symmetry > 0.72 ? (metrics.symmetry - 0.72) * 3.5 : 0;
  const repeatAnchorPenalty =
    previousAnchorSig && anchorSignature(level) === previousAnchorSig ? 1.25 : 0;

  return (
    3.0 * tightness +
    2.0 * detourScore +
    1.5 * Math.min(1.5, mechanicScore) +
    1.0 * coverageScore +
    1.0 * thinkyScore +
    varietyBonus -
    symmetryPenalty -
    repeatAnchorPenalty
  );
}
