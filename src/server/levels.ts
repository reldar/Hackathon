/**
 * Dino Dash — Server Level Registry & Deterministic UTC Daily Selector (PRD R17–R19, R24, D9)
 *
 * The shipped parks (`../shared/levels`) are the only pool: `createApp` defaults to them, and an empty
 * injected list falls back to them too, so server and tests always use the parks players actually see.
 */

import { LEVELS } from '../shared/levels';
import {
  formatUtcDayKey,
  type ArchiveParkSummary,
  type LevelDefinition,
  type WeekdayIndex,
} from '../shared/types';

/** Monday 2026-11-30T00:00:00.000Z — aligns index 0 with Monday (`weekday === 0`). */
export const DAILY_EPOCH_UTC_MS = Date.UTC(2026, 10, 30);
export const MS_PER_UTC_DAY = 86_400_000 as const;

export const WEEKDAY_NAMES = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const;

/** Converts JS `Date.getUTCDay()` (`0=Sun..6=Sat`) to Dino Dash `WeekdayIndex` (`0=Mon..6=Sun`). */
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
 * Sets `weekday` to today's UTC weekday (`0..6`) and `isPractice: false`.
 */
export function selectDailyLevel(
  levels: readonly LevelDefinition[],
  utcDate: Date = new Date(),
): LevelDefinition {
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

  return {
    ...base,
    weekday: getUtcWeekdayIndex(utcDate),
    isPractice: false,
  };
}

/** Finds a park in `levels` by its integer `parkNumber`, or `null` if absent. */
export function findLevelByParkNumber(
  levels: readonly LevelDefinition[],
  parkNumber: number,
): LevelDefinition | null {
  const pool = levels.length > 0 ? levels : LEVELS;
  return pool.find((level) => level.parkNumber === parkNumber) ?? null;
}

/**
 * Returns non-today parks from `levels` as `ArchiveParkSummary[]` ordered most-recent first (PRD R24),
 * so players and hackathon judges can sample multiple parks on any day of the week.
 */
export function getArchiveParks(
  levels: readonly LevelDefinition[],
  todayParkNumber: number,
  utcDate: Date = new Date(),
): ArchiveParkSummary[] {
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
