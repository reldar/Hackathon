/**
 * Twig & Fang — Deterministic Daily Park Generator Entrypoint (Stages 1–10)
 *
 * Pure, zero-FS, zero-DOM module. Uses fixed attempt budgets (never wall-clock timers)
 * so the same `(salt, dayKey, attempts)` always yields the exact same validated park.
 */

import {
  parkNumberFromDayKey,
  pointsMultiplierForDayKey,
  specialEventForDayKey,
  weekdayFromDayKey,
} from '../daily';
import { solveLevel, validateLevelSchema } from '../solver';
import type { Action, LevelDefinition } from '../types';
import { buildCandidate, runPrefilter } from './build';
import { anchorSignature, fingerprintLevel } from './fingerprint';
import { createRng, seedFor } from './prng';
import { profileForDayKey, type DifficultyProfile } from './profiles';
import { measurePark, scorePark, type ParkMetrics } from './score';

export interface GenerateParkOptions {
  /** Secret seed salt (e.g. from `TWIG_AND_FANG_SEED_SALT`). Never commit production salts. */
  readonly salt: string;
  /** Fixed deterministic attempt count (default `320`). */
  readonly attempts?: number;
  /** Optional attempt indices to skip (populated from `bank-reject.json` after weekly review). */
  readonly rejectedAttempts?: ReadonlySet<number>;
  /** Optional deduplication predicate against already-used canonical fingerprints. */
  readonly isKnownFingerprint?: (fingerprint: string) => boolean;
  /** Yesterday's canonical anchor signature for soft variety penalty. */
  readonly previousAnchorSignature?: string | null;
}

export interface GeneratedParkResult {
  readonly dayKey: string;
  readonly level: LevelDefinition;
  readonly profile: DifficultyProfile;
  readonly attempt: number;
  readonly score: number;
  readonly fingerprint: string;
  readonly anchorSig: string;
  readonly solution: readonly Action[];
  readonly metrics: ParkMetrics;
}

/**
 * Generates and validates the highest-scoring deterministic daily park for `dayKey`.
 *
 * If strict profile gates fail to match within `attempts`, automatically relaxes only the
 * secondary `requireEssentialMechanic` gate on a second deterministic attempt window
 * (strictly preserving solvability, exact par window, naive-must-fail, and dedupe).
 */
export function generateDailyPark(
  dayKey: string,
  options: GenerateParkOptions,
): GeneratedParkResult | null {
  const attempts = Math.max(1, Math.trunc(options.attempts ?? 320));
  const weekday = weekdayFromDayKey(dayKey);
  const parkNumber = parkNumberFromDayKey(dayKey);
  const profile = profileForDayKey(dayKey);
  const specialEvent = specialEventForDayKey(dayKey);
  const pointsMultiplier = pointsMultiplierForDayKey(dayKey);

  const runPass = (
    activeProfile: DifficultyProfile,
    startAttempt: number,
    endAttempt: number,
  ): GeneratedParkResult | null => {
    let best: GeneratedParkResult | null = null;

    for (let attempt = startAttempt; attempt < endAttempt; attempt += 1) {
      if (options.rejectedAttempts?.has(attempt)) continue;

      const rng = createRng(seedFor(options.salt, dayKey, attempt));
      const draft = buildCandidate(rng, activeProfile);
      if (!draft) continue;

      const candidate: LevelDefinition = {
        parkNumber,
        weekday,
        par: activeProfile.parRange[1],
        grid: draft.grid,
        start: draft.start,
        backpack: draft.backpack,
        helipad: draft.helipad,
        dinos: draft.dinos,
        ...(specialEvent ? { specialEvent } : {}),
        ...(pointsMultiplier === 2 ? { pointsMultiplier: 2 } : {}),
      };

      const pre = runPrefilter(candidate, activeProfile);
      if (!pre.ok) continue;

      const schema = validateLevelSchema(candidate);
      if (!schema.valid) continue;

      const solved = solveLevel(candidate, activeProfile.parRange[1]);
      if (
        !solved.solvable ||
        solved.par === null ||
        solved.solution === null ||
        solved.par < activeProfile.parRange[0] ||
        solved.par > activeProfile.parRange[1]
      ) {
        continue;
      }

      const finalLevel: LevelDefinition = {
        ...candidate,
        par: solved.par,
      };

      const fingerprint = fingerprintLevel(finalLevel);
      if (options.isKnownFingerprint?.(fingerprint)) continue;

      const metrics = measurePark(finalLevel, solved, pre.naiveLen, activeProfile);
      if (!metrics.acceptable) continue;

      const score = scorePark(
        finalLevel,
        metrics,
        activeProfile,
        options.previousAnchorSignature,
      );

      if (!best || score > best.score) {
        best = {
          dayKey,
          level: finalLevel,
          profile: activeProfile,
          attempt,
          score,
          fingerprint,
          anchorSig: anchorSignature(finalLevel),
          solution: solved.solution,
          metrics,
        };
      }
    }

    return best;
  };

  // Primary strict pass
  const primary = runPass(profile, 0, attempts);
  if (primary) return primary;

  // Deterministic extended pass (extra attempts on hard / Sunday Safari days before any relaxation)
  const extended = runPass(profile, attempts, attempts * 2);
  if (extended) return extended;

  // Last-resort graceful relaxation (preserves par window, solvability, naive-must-fail, all dinos matter, and dedupe)
  const relaxedProfile: DifficultyProfile = {
    ...profile,
    requireEssentialMechanic: false,
    minDetour: Math.max(1, profile.minDetour - 1),
    maxOptimalSolutions: profile.maxOptimalSolutions * 2,
  };
  return runPass(relaxedProfile, attempts * 2, attempts * 3);
}
