/**
 * Twig & Fang — Weekday Difficulty Curve & Bi-Weekly Sunday Safari Event Profile
 *
 * Calibrated directly against the 7 hand-made tutorial parks (`src/shared/levels/`):
 * - Monday–Tuesday: Easy (1 dino, par 8–10)
 * - Wednesday–Friday: Medium (1–2 dinos, par 9–12)
 * - Saturday & Regular Sunday: Hard (2–3 dinos, par 11–13, essential fern/twig mechanic)
 * - Bi-weekly Sunday Safari: Extra Hard (3 dinos, par 13–14, essential mechanic, 2x points)
 */

import { isSundaySafariDayKey, weekdayFromDayKey } from '../daily';
import type { SpecialEventKind, WeekdayIndex } from '../types';

export type DifficultyTier = 'easy' | 'medium' | 'hard' | 'extra_hard';

export interface DifficultyProfile {
  readonly label: string;
  readonly tier: DifficultyTier;
  readonly parRange: readonly [number, number];
  readonly dinoCount: readonly [number, number];
  readonly raptorChance: number;
  readonly rockCount: readonly [number, number];
  readonly fernCount: readonly [number, number];
  readonly twigCount: readonly [number, number];
  readonly minDetour: number;
  readonly maxOptimalSolutions: number;
  readonly minNearSolutions: number;
  readonly requireEssentialMechanic: boolean;
  readonly allowSentry: boolean;
  readonly specialEvent?: SpecialEventKind;
  readonly pointsMultiplier: 1 | 2;
}

export const WEEKDAY_PROFILES: Readonly<Record<WeekdayIndex, DifficultyProfile>> = {
  // Monday — Easy ("Morning mist")
  0: {
    label: 'Monday Easy',
    tier: 'easy',
    parRange: [8, 9],
    dinoCount: [1, 1],
    raptorChance: 0.0,
    rockCount: [5, 8],
    fernCount: [1, 2],
    twigCount: [0, 1],
    minDetour: 1,
    maxOptimalSolutions: 48,
    minNearSolutions: 2,
    requireEssentialMechanic: false,
    allowSentry: false,
    pointsMultiplier: 1,
  },
  // Tuesday — Easy ("Bright day")
  1: {
    label: 'Tuesday Easy',
    tier: 'easy',
    parRange: [8, 10],
    dinoCount: [1, 1],
    raptorChance: 0.35,
    rockCount: [5, 9],
    fernCount: [1, 2],
    twigCount: [0, 1],
    minDetour: 1,
    maxOptimalSolutions: 38,
    minNearSolutions: 2,
    requireEssentialMechanic: false,
    allowSentry: false,
    pointsMultiplier: 1,
  },
  // Wednesday — Medium ("Warm noon")
  2: {
    label: 'Wednesday Medium',
    tier: 'medium',
    parRange: [9, 11],
    dinoCount: [1, 2],
    raptorChance: 0.45,
    rockCount: [6, 9],
    fernCount: [2, 3],
    twigCount: [1, 2],
    minDetour: 1,
    maxOptimalSolutions: 28,
    minNearSolutions: 2,
    requireEssentialMechanic: false,
    allowSentry: false,
    pointsMultiplier: 1,
  },
  // Thursday — Medium ("Golden hour")
  3: {
    label: 'Thursday Medium',
    tier: 'medium',
    parRange: [10, 11],
    dinoCount: [2, 2],
    raptorChance: 0.5,
    rockCount: [6, 10],
    fernCount: [2, 3],
    twigCount: [1, 2],
    minDetour: 2,
    maxOptimalSolutions: 22,
    minNearSolutions: 2,
    requireEssentialMechanic: false,
    allowSentry: false,
    pointsMultiplier: 1,
  },
  // Friday — Medium+ ("Sunset")
  4: {
    label: 'Friday Medium',
    tier: 'medium',
    parRange: [10, 12],
    dinoCount: [2, 2],
    raptorChance: 0.45,
    rockCount: [7, 10],
    fernCount: [2, 3],
    twigCount: [1, 2],
    minDetour: 2,
    maxOptimalSolutions: 18,
    minNearSolutions: 2,
    requireEssentialMechanic: false,
    allowSentry: true,
    pointsMultiplier: 1,
  },
  // Saturday — Hard ("Dusk")
  5: {
    label: 'Saturday Hard',
    tier: 'hard',
    parRange: [11, 13],
    dinoCount: [2, 3],
    raptorChance: 0.5,
    rockCount: [7, 11],
    fernCount: [2, 3],
    twigCount: [1, 3],
    minDetour: 2,
    maxOptimalSolutions: 14,
    minNearSolutions: 2,
    requireEssentialMechanic: true,
    allowSentry: true,
    pointsMultiplier: 1,
  },
  // Regular Sunday — Hard ("Night watch")
  6: {
    label: 'Sunday Hard',
    tier: 'hard',
    parRange: [12, 13],
    dinoCount: [2, 3],
    raptorChance: 0.5,
    rockCount: [7, 11],
    fernCount: [2, 4],
    twigCount: [1, 3],
    minDetour: 2,
    maxOptimalSolutions: 12,
    minNearSolutions: 2,
    requireEssentialMechanic: true,
    allowSentry: true,
    pointsMultiplier: 1,
  },
};

/** Bi-weekly Sunday Safari event profile: extra hard, 3 dinos, double points (2x). */
export const SUNDAY_SAFARI_PROFILE: DifficultyProfile = {
  label: 'Sunday Safari',
  tier: 'extra_hard',
  parRange: [13, 14],
  dinoCount: [3, 3],
  raptorChance: 0.5,
  rockCount: [7, 11],
  fernCount: [2, 4],
  twigCount: [2, 3],
  minDetour: 3,
  maxOptimalSolutions: 10,
  minNearSolutions: 1,
  requireEssentialMechanic: true,
  allowSentry: true,
  specialEvent: 'sunday_safari',
  pointsMultiplier: 2,
};

/** Resolves the difficulty profile for any UTC `YYYY-MM-DD` `dayKey`. */
export function profileForDayKey(dayKey: string): DifficultyProfile {
  if (isSundaySafariDayKey(dayKey)) {
    return SUNDAY_SAFARI_PROFILE;
  }
  return WEEKDAY_PROFILES[weekdayFromDayKey(dayKey)];
}
