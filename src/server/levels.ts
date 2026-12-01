/**
 * Dino Dash — Server Level Registry & Deterministic UTC Daily Selector (PRD R17–R19, R24, D9)
 *
 * Production passes the shipped parks (`../shared/levels`) via `createApp({ levels })` in `index.ts`.
 * `DEFAULT_LEVELS` stays as the test/fallback pool for `createApp` when no levels are injected.
 */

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

/**
 * Verified solvable starter park #001 (Big Rex patrol, exact BFS shortest path = 10 steps).
 *Shortest route (10 steps): U, R, U, R (pickup backpack at 3,4), U, R, R, U, U, R (helipad at 6,1).
 */
export const STARTER_PARK: LevelDefinition = {
  parkNumber: 1,
  weekday: 0,
  par: 10,
  start: { x: 1, y: 6 },
  backpack: { x: 3, y: 4 },
  helipad: { x: 6, y: 1 },
  grid: [
    ['ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground'],
    ['ground', 'fern', 'ground', 'rock', 'ground', 'ground', 'helipad', 'ground'],
    ['ground', 'ground', 'ground', 'rock', 'ground', 'fern', 'ground', 'ground'],
    ['ground', 'rock', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground'],
    ['ground', 'ground', 'fern', 'backpack', 'ground', 'rock', 'ground', 'ground'],
    ['ground', 'ground', 'ground', 'ground', 'twig', 'ground', 'ground', 'ground'],
    ['ground', 'start', 'ground', 'rock', 'ground', 'ground', 'fern', 'ground'],
    ['ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground'],
  ],
  dinos: [
    {
      id: 'rex-1',
      kind: 'trex',
      name: 'Big Rex',
      patrol: [
        { x: 4, y: 2 },
        { x: 4, y: 3 },
      ],
      initialFacing: 'D',
    },
  ],
};

/**
 * Verified solvable starter archive/practice park #002 (Dot raptor loop, exact BFS shortest path = 9 steps).
 * Shortest route (9 steps): U, U, U, R (pickup backpack at 2,3), R, U, R, R, R (helipad at 6,2).
 */
export const STARTER_PARK_2: LevelDefinition = {
  parkNumber: 2,
  weekday: 1,
  par: 9,
  start: { x: 1, y: 6 },
  backpack: { x: 2, y: 3 },
  helipad: { x: 6, y: 2 },
  grid: [
    ['ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground'],
    ['ground', 'ground', 'ground', 'rock', 'ground', 'ground', 'ground', 'ground'],
    ['ground', 'ground', 'fern', 'ground', 'ground', 'ground', 'helipad', 'ground'],
    ['ground', 'ground', 'backpack', 'ground', 'ground', 'ground', 'ground', 'ground'],
    ['ground', 'ground', 'twig', 'fern', 'ground', 'rock', 'ground', 'ground'],
    ['ground', 'ground', 'rock', 'ground', 'ground', 'ground', 'ground', 'ground'],
    ['ground', 'start', 'ground', 'ground', 'ground', 'fern', 'ground', 'ground'],
    ['ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground'],
  ],
  dinos: [
    {
      id: 'raptor-1',
      kind: 'raptor',
      name: 'Dot',
      patrol: [
        { x: 4, y: 4 },
        { x: 4, y: 5 },
      ],
      initialFacing: 'D',
    },
  ],
};

/**
 * Default shipped parks. Wave 3 (`M6`) can swap this to `LEVELS` from `../shared/levels`.
 */
export const DEFAULT_LEVELS: readonly LevelDefinition[] = [
  STARTER_PARK,
  STARTER_PARK_2,
];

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
  const pool = levels.length > 0 ? levels : [STARTER_PARK];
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
  const pool = levels.length > 0 ? levels : [STARTER_PARK];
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
  const pool = levels.length > 0 ? levels : [STARTER_PARK];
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
