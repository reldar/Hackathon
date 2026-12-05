/**
 * Twig & Fang — Server-Only Validated Daily Park Bank (`src/server/bank/index.ts`)
 *
 * Strictly imported by `src/server/**` and offline scripts ONLY.
 * Never import this module from `src/client/**` so future parks never leak into client bundles.
 */
import { dayKeyFromParkNumber, parkNumberFromDayKey } from '../../shared/daily';
import rawBank from './bank-v1.json';
export const DAILY_BANK = rawBank;
/** Sorted UTC `YYYY-MM-DD` keys available in the bundled daily bank. */
export const BANK_DAY_KEYS = Object.keys(DAILY_BANK).sort();
/** Returns the bank park for `dayKey`, or `null` if that date is outside the bundled bank. */
export function getBankLevelByDayKey(bank, dayKey) {
    return bank[dayKey] ?? null;
}
/** Returns the bank park for 1-based `parkNumber`, or `null` if absent. */
export function getBankLevelByParkNumber(bank, parkNumber) {
    if (!Number.isInteger(parkNumber) || parkNumber < 1)
        return null;
    const dayKey = dayKeyFromParkNumber(parkNumber);
    const found = bank[dayKey];
    if (found && found.parkNumber === parkNumber) {
        return found;
    }
    return null;
}
/** Convenience helper returning the park number range covered by `bank`. */
export function getBankParkRange(bank) {
    const keys = Object.keys(bank).sort();
    if (keys.length === 0)
        return null;
    return {
        firstParkNumber: parkNumberFromDayKey(keys[0]),
        lastParkNumber: parkNumberFromDayKey(keys[keys.length - 1]),
    };
}
//# sourceMappingURL=index.js.map