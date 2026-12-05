/**
 * Twig & Fang — Authoritative Ranger Points Calculation
 *
 * Pure, zero-DOM module shared by server and client display helpers.
 * Server always computes points authoritatively from `sim.ts` output; client claims are ignored.
 */

import { MAX_STEPS, type LevelDefinition } from './types';

export const ESCAPE_BASE_POINTS = 100 as const;
export const STEP_SAVED_BONUS = 10 as const;
export const PAR_ESCAPE_BONUS = 50 as const;
export const FIRST_TRY_CLEAN_BONUS = 25 as const;

export interface EscapePointsInput {
  readonly escaped: boolean;
  readonly stepsUsed: number;
  readonly par: number;
  readonly catchesCount: number;
  readonly pointsMultiplier?: 1 | 2;
}

/**
 * Computes Ranger Points earned for a daily park escape:
 * - Base escape: 100 pts
 * - Efficiency bonus: +10 pts per step saved under `MAX_STEPS` (14)
 * - Par bonus: +50 pts when `stepsUsed <= par`
 * - Clean run bonus: +25 pts when escaped with 0 catches
 * - Multiplier: `2x` on bi-weekly Sunday Safari events (`pointsMultiplier === 2`)
 */
export function calculateEscapePoints(input: EscapePointsInput): number {
  if (!input.escaped) return 0;
  const steps = Math.max(1, Math.min(MAX_STEPS, Math.trunc(input.stepsUsed)));
  const par = Math.max(1, Math.trunc(input.par));
  const catches = Math.max(0, Math.trunc(input.catchesCount));
  const multiplier = input.pointsMultiplier === 2 ? 2 : 1;

  const savedBonus = Math.max(0, MAX_STEPS - steps) * STEP_SAVED_BONUS;
  const parBonus = steps <= par ? PAR_ESCAPE_BONUS : 0;
  const cleanBonus = catches === 0 ? FIRST_TRY_CLEAN_BONUS : 0;

  return (ESCAPE_BASE_POINTS + savedBonus + parBonus + cleanBonus) * multiplier;
}

/** Returns the active points multiplier for a `LevelDefinition` (`2` for Sunday Safari, else `1`). */
export function getLevelPointsMultiplier(level: Pick<LevelDefinition, 'specialEvent' | 'pointsMultiplier'>): 1 | 2 {
  if (level.pointsMultiplier === 2 || level.specialEvent === 'sunday_safari') {
    return 2;
  }
  return 1;
}
