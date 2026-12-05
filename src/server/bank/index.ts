/**
 * Twig & Fang — Server-Only Validated Daily Park Bank (`src/server/bank/index.ts`)
 *
 * Strictly imported by `src/server/**` and offline scripts ONLY.
 * Never import this module from `src/client/**` so future parks never leak into client bundles.
 */

import { dayKeyFromParkNumber, parkNumberFromDayKey } from '../../shared/daily';
import type { LevelDefinition } from '../../shared/types';
import rawBank from './bank-v1.json';

export type DailyParkBank = Readonly<Record<string, LevelDefinition>>;

export const DAILY_BANK: DailyParkBank = rawBank as unknown as DailyParkBank;

/** Sorted UTC `YYYY-MM-DD` keys available in the bundled daily bank. */
export const BANK_DAY_KEYS: readonly string[] = Object.keys(DAILY_BANK).sort();

/** Returns the bank park for `dayKey`, or `null` if that date is outside the bundled bank. */
export function getBankLevelByDayKey(
  bank: DailyParkBank,
  dayKey: string,
): LevelDefinition | null {
  return bank[dayKey] ?? null;
}

/** Returns the bank park for 1-based `parkNumber`, or `null` if absent. */
export function getBankLevelByParkNumber(
  bank: DailyParkBank,
  parkNumber: number,
): LevelDefinition | null {
  if (!Number.isInteger(parkNumber) || parkNumber < 1) return null;
  const dayKey = dayKeyFromParkNumber(parkNumber);
  const found = bank[dayKey];
  if (found && found.parkNumber === parkNumber) {
    return found;
  }
  return null;
}

/** Convenience helper returning the park number range covered by `bank`. */
export function getBankParkRange(
  bank: DailyParkBank,
): { readonly firstParkNumber: number; readonly lastParkNumber: number } | null {
  const keys = Object.keys(bank).sort();
  if (keys.length === 0) return null;
  return {
    firstParkNumber: parkNumberFromDayKey(keys[0]!),
    lastParkNumber: parkNumberFromDayKey(keys[keys.length - 1]!),
  };
}
