/**
 * Twig & Fang — Server Level Registry, Daily Bank Resolver & Archive Helpers
 * (PRD R17–R19, R24, D9)
 *
 * Production serves unique validated daily parks from `DAILY_BANK` (keyed by UTC `dayKey`),
 * with the 7 hand-made parks (`../shared/levels`) acting as offline tutorial/practice samples
 * and fallback if a date falls outside the bundled bank window.
 */

import {
  DAILY_EPOCH_UTC_MS,
  MS_PER_UTC_DAY,
  dayKeyFromParkNumber,
  parkNumberFromDayKey,
  pointsMultiplierForDayKey,
  specialEventForDayKey,
} from '../shared/daily';
import { LEVELS } from '../shared/levels';
import {
  formatUtcDayKey,
  type ArchiveParkSummary,
  type LevelDefinition,
  type WeekdayIndex,
} from '../shared/types';
import type { DailyParkBank } from './bank';

export { DAILY_EPOCH_UTC_MS, MS_PER_UTC_DAY };

export const WEEKDAY_NAMES = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const;

/** Converts JS `Date.getUTCDay()` (`0=Sun..6=Sat`) to `WeekdayIndex` (`0=Mon..6=Sun`). */
export function getUtcWeekdayIndex(utcDate: Date = new Date()): WeekdayIndex {
  return ((utcDate.getUTCDay() + 6) % 7) as WeekdayIndex;
}

/** Returns a new UTC midnight `Date` shifted by `deltaDays`. */
export function addUtcDays(utcDate: Date, deltaDays: number): Date {
  return new Date(
    Date.UTC(
      utcDate.getUTCFullYear(),
      utcDate.getUTCMonth(),
      utcDate.getUTCDate() + Math.trunc(deltaDays),
    ),
  );
}

/** Formats yesterday's UTC `YYYY-MM-DD` key relative to `utcDate` for consecutive-day streak checks. */
export function formatYesterdayUtcDayKey(utcDate: Date = new Date()): string {
  return formatUtcDayKey(addUtcDays(utcDate, -1));
}

/**
 * Deterministically selects today's daily `LevelDefinition` by UTC calendar date (PRD R17, D9).
 * When `dailyBank` is provided, looks up `dailyBank[dayKey]` first before falling back to `levels`.
 */
export function selectDailyLevel(
  levels: readonly LevelDefinition[],
  utcDate: Date = new Date(),
  dailyBank?: DailyParkBank,
): LevelDefinition {
  const dayKey = formatUtcDayKey(utcDate);
  const weekday = getUtcWeekdayIndex(utcDate);
  const event = specialEventForDayKey(dayKey);
  const multiplier = pointsMultiplierForDayKey(dayKey);

  if (dailyBank) {
    const banked = dailyBank[dayKey];
    if (banked) {
      return {
        ...banked,
        weekday,
        isPractice: false,
        ...(event ? { specialEvent: event } : {}),
        ...(multiplier === 2 ? { pointsMultiplier: 2 } : {}),
      };
    }
  }

  const pool = levels.length > 0 ? levels : LEVELS;
  const utcMidnightMs = Date.UTC(
    utcDate.getUTCFullYear(),
    utcDate.getUTCMonth(),
    utcDate.getUTCDate(),
  );
  const daysSinceEpoch = Math.floor(
    (utcMidnightMs - DAILY_EPOCH_UTC_MS) / MS_PER_UTC_DAY,
  );
  const index = ((daysSinceEpoch % pool.length) + pool.length) % pool.length;
  const base = pool[index]!;

  // If dailyBank mode is active but the date is past the end of the bank, keep unique date-derived numbering.
  const parkNumber = dailyBank
    ? Math.max(1, parkNumberFromDayKey(dayKey))
    : base.parkNumber;

  return {
    ...base,
    parkNumber,
    weekday,
    isPractice: false,
    ...(dailyBank && event ? { specialEvent: event } : {}),
    ...(dailyBank && multiplier === 2 ? { pointsMultiplier: 2 } : {}),
  };
}

/**
 * Finds a park by its integer `parkNumber`, or `null` if absent.
 * In `dailyBank` mode, only today's daily park (`allowedParkNumber`) is served —
 * past and future daily parks stay locked (Wordle-style one daily park per day).
 */
export function findLevelByParkNumber(
  levels: readonly LevelDefinition[],
  parkNumber: number,
  dailyBank?: DailyParkBank,
  allowedParkNumber?: number,
): LevelDefinition | null {
  if (!Number.isInteger(parkNumber) || parkNumber < 1) return null;
  if (dailyBank) {
    if (allowedParkNumber !== undefined && parkNumber !== allowedParkNumber) {
      return null;
    }
    const dayKey = dayKeyFromParkNumber(parkNumber);
    const banked = dailyBank[dayKey];
    if (banked && banked.parkNumber === parkNumber) {
      return banked;
    }
    return null;
  }

  const pool = levels.length > 0 ? levels : LEVELS;
  return pool.find((level) => level.parkNumber === parkNumber) ?? null;
}

/**
 * Returns archive park summaries.
 * - In `dailyBank` mode: returns `[]` so only today's daily park is playable (past daily parks
 *   are not shown; players use the 7 hand-made Tutorial & practice parks instead).
 * - In legacy pool mode (e.g. unit tests with `LEVELS`): returns non-today parks from `levels`.
 */
export function getArchiveParks(
  levels: readonly LevelDefinition[],
  todayParkNumber: number,
  utcDate: Date = new Date(),
  dailyBank?: DailyParkBank,
): ArchiveParkSummary[] {
  if (dailyBank) {
    return [];
  }

  const pool = levels.length > 0 ? levels : LEVELS;
  if (pool.length <= 1) {
    return [];
  }

  const todayIdx = pool.findIndex(
    (level) => level.parkNumber === todayParkNumber,
  );
  const summaries: ArchiveParkSummary[] = [];
  const seenParkNumbers = new Set<number>([todayParkNumber]);

  if (todayIdx >= 0) {
    for (let offset = 1; offset < pool.length; offset += 1) {
      const idx =
        (((todayIdx - offset) % pool.length) + pool.length) % pool.length;
      const candidate = pool[idx]!;
      if (seenParkNumbers.has(candidate.parkNumber)) {
        continue;
      }
      seenParkNumbers.add(candidate.parkNumber);
      const pastDate = addUtcDays(utcDate, -offset);
      summaries.push({
        parkNumber: candidate.parkNumber,
        dayKey: formatUtcDayKey(pastDate),
        weekday: getUtcWeekdayIndex(pastDate),
        par: candidate.par,
      });
    }
    return summaries;
  }

  let offset = 1;
  for (const candidate of pool) {
    if (seenParkNumbers.has(candidate.parkNumber)) {
      continue;
    }
    seenParkNumbers.add(candidate.parkNumber);
    const pastDate = addUtcDays(utcDate, -offset);
    summaries.push({
      parkNumber: candidate.parkNumber,
      dayKey: formatUtcDayKey(pastDate),
      weekday: getUtcWeekdayIndex(pastDate),
      par: candidate.par,
    });
    offset += 1;
  }

  return summaries;
}
