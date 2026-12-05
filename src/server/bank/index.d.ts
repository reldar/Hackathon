/**
 * Twig & Fang — Server-Only Validated Daily Park Bank (`src/server/bank/index.ts`)
 *
 * Strictly imported by `src/server/**` and offline scripts ONLY.
 * Never import this module from `src/client/**` so future parks never leak into client bundles.
 */
import type { LevelDefinition } from '../../shared/types';
export type DailyParkBank = Readonly<Record<string, LevelDefinition>>;
export declare const DAILY_BANK: DailyParkBank;
/** Sorted UTC `YYYY-MM-DD` keys available in the bundled daily bank. */
export declare const BANK_DAY_KEYS: readonly string[];
/** Returns the bank park for `dayKey`, or `null` if that date is outside the bundled bank. */
export declare function getBankLevelByDayKey(bank: DailyParkBank, dayKey: string): LevelDefinition | null;
/** Returns the bank park for 1-based `parkNumber`, or `null` if absent. */
export declare function getBankLevelByParkNumber(bank: DailyParkBank, parkNumber: number): LevelDefinition | null;
/** Convenience helper returning the park number range covered by `bank`. */
export declare function getBankParkRange(bank: DailyParkBank): {
    readonly firstParkNumber: number;
    readonly lastParkNumber: number;
} | null;
