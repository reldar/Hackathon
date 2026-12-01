/**
 * Dino Dash — Devvit Web Server Entry (`src/server/index.ts`)
 *
 * Runtime & API reference for Wave 2 (`H5 — Verified Server Endpoints, Anti-Tamper & Redis Layer`):
 *
 * 1. Devvit Web HTTP Bridge:
 *    - Uses `Hono` + `@hono/node-server` (`serve({ fetch: app.fetch, createServer, port: getServerPort() })`).
 *    - Web view client fetches `/api/*` on the same origin; no external domains or secrets required.
 *
 * 2. Devvit Redis (`import { redis } from '@devvit/web/server'`):
 *    - `lbKey(day)` (`lb:{day}`): Sorted set of daily escapes (`redis.zAdd`, `redis.zRange`, `redis.zRank`, `redis.zCard`).
 *      Encode composite score `steps + completedAtMs / 1e15` so fewer steps win and ties sort by earliest finish (BG §16.2).
 *    - `heatKey(day)` (`heat:{day}`): Hash mapping `"x,y"` (`toCoordKey`) -> integer catch count (`redis.hIncrBy`, `redis.hGetAll`).
 *    - `bestKey(day, user)` (`best:{day}:{user}`): JSON `UserDailyProgress` string (`redis.get`, `redis.set`).
 *    - `streakKey(user)` (`streak:{user}`): JSON `{ count, lastDayKey }` (`redis.get`, `redis.set`).
 *    - Practice runs (`isPractice === true`) MUST NOT mutate `lb:{day}`, `heat:{day}`, or `streak:{user}` (R24).
 *
 * 3. Reddit Snoovatars (`reddit.getSnoovatarUrl(username)`):
 *    - Returns `Promise<string | undefined>` for leaderboard avatars (BG §16.2, Reddit-y judging criterion).
 *    - Wrap in `try/catch`; suspended or anonymous users may return `undefined` or throw.
 *
 * 4. Optional Subreddit User Flair Bonus (`reddit.setUserFlair`):
 *    - `await reddit.setUserFlair({ subredditName, username, text: 'Escaped Park #014' })` inside a non-fatal `try/catch`
 *      so disabled subreddit flair never blocks `SubmitRunResponse`.
 *
 * 5. Share Comment Endpoint & Clipboard Fallback (`POST /api/share-comment`):
 *    - Builds the two-line spoiler-free share text strictly from server-verified Redis progress (`best:{day}:{user}`),
 *      never from client-submitted text or scores (R22, N3).
 *    - Posts via `await reddit.submitComment({ id: postId, text: shareText, runAs: 'USER' })` when `context.postId`
 *      (`t3_...`) and authenticated user permissions (`permissions.reddit.scope = "user"`, `asUser: ["SUBMIT_COMMENT"]`)
 *      are available.
 *    - If commenting is restricted, logged out, or fails, returns `200` with
 *      `{ posted: false, canPostComment: false, useClipboardFallback: true, shareText }` so the client copies to clipboard.
 */

import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import {
  context,
  createServer,
  getServerPort,
  reddit,
  redis,
} from '@devvit/web/server';
import type {
  OnAppInstallRequest,
  TriggerResponse,
  UiResponse,
} from '@devvit/web/shared';
import {
  bestKey,
  formatParkNumber,
  formatUtcDayKey,
  heatKey,
  isValidMoveList,
  lbKey,
  parseCoordKey,
  streakKey,
  type ApiErrorResponse,
  type DailyStateResponse,
  type HeatmapResponse,
  type LeaderboardEntry,
  type LeaderboardResponse,
  type LevelDefinition,
  type ShareCommentRequest,
  type ShareCommentResponse,
  type SubmitRunRequest,
  type TileCoordKey,
  type UserDailyProgress,
  type WeekdayIndex,
} from '../shared/types';

// Starter 8x8 fallback park used by the Wave 0 shell until Wave 2–3 (`M6` / `H5`) wires `src/shared/levels/`.
const STARTER_PARK: LevelDefinition = {
  parkNumber: 1,
  weekday: 0,
  par: 8,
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

const EMPTY_PROGRESS: UserDailyProgress = {
  hasPlayedToday: false,
  attemptsCount: 0,
  catchesCount: 0,
  escaped: false,
  bestSteps: null,
  rank: null,
  streak: 0,
  attemptHistory: [],
  catchTiles: [],
};

function getUtcWeekdayIndex(date: Date = new Date()): WeekdayIndex {
  // JS getUTCDay(): 0 = Sun .. 6 = Sat -> Dino Dash WeekdayIndex: 0 = Mon .. 6 = Sun
  return ((date.getUTCDay() + 6) % 7) as WeekdayIndex;
}

async function safeGetUsername(): Promise<string | null> {
  try {
    const username = await reddit.getCurrentUsername();
    return username ?? null;
  } catch {
    return null;
  }
}

async function safeGetSnoovatar(username: string | null): Promise<string | undefined> {
  if (!username) return undefined;
  try {
    return await reddit.getSnoovatarUrl(username);
  } catch {
    return undefined;
  }
}

async function safeReadUserProgress(
  dayKey: string,
  username: string | null,
): Promise<UserDailyProgress> {
  if (!username) return EMPTY_PROGRESS;
  try {
    const [rawBest, rawStreak] = await Promise.all([
      redis.get(bestKey(dayKey, username)),
      redis.get(streakKey(username)),
    ]);

    const parsedStreak = rawStreak
      ? (JSON.parse(rawStreak) as { count?: number }).count ?? 0
      : 0;

    if (!rawBest) {
      return { ...EMPTY_PROGRESS, streak: parsedStreak };
    }

    const parsed = JSON.parse(rawBest) as Partial<UserDailyProgress>;
    return {
      hasPlayedToday: Boolean(parsed.hasPlayedToday),
      attemptsCount: parsed.attemptsCount ?? 0,
      catchesCount: parsed.catchesCount ?? 0,
      escaped: Boolean(parsed.escaped),
      bestSteps: parsed.bestSteps ?? null,
      rank: parsed.rank ?? null,
      streak: parsed.streak ?? parsedStreak,
      attemptHistory: Array.isArray(parsed.attemptHistory) ? parsed.attemptHistory : [],
      catchTiles: Array.isArray(parsed.catchTiles) ? parsed.catchTiles : [],
    };
  } catch {
    return EMPTY_PROGRESS;
  }
}

function formatFallbackShareCard(
  parkNumber: number,
  par: number,
  progress: UserDailyProgress,
): string {
  const parkTag = formatParkNumber(parkNumber);
  const stepsPart =
    progress.escaped && progress.bestSteps !== null
      ? `${progress.bestSteps} steps`
      : 'not yet';
  const catchesPart =
    progress.catchesCount === 0
      ? 'eaten 0× 😎'
      : `eaten ${progress.catchesCount}×`;

  const squares = progress.attemptHistory.map((entry) =>
    entry === 'escaped' ? '🟩' : '🟥',
  );
  const cappedSquares =
    squares.length > 10
      ? `${squares.slice(0, 10).join('')}+${squares.length - 10}`
      : squares.length > 0
        ? squares.join('')
        : '🟥';
  const streakPart = progress.streak > 0 ? ` · 🦶 ${progress.streak}` : '';

  return `🦖 Dino Dash #${parkTag} · ${stepsPart} · ${catchesPart}\n${cappedSquares} · par ${par}${streakPart}`;
}

async function createDailyInteractivePost() {
  const now = new Date();
  const weekdayNames = [
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
    'Sunday',
  ] as const;
  const weekday = getUtcWeekdayIndex(now);
  const title = `Dino Dash #${formatParkNumber(STARTER_PARK.parkNumber)} · ${weekdayNames[weekday]} park · Can you escape in ${STARTER_PARK.par}?`;

  return reddit.submitCustomPost({ title });
}

const api = new Hono();
const internal = new Hono();

api.get('/daily', async (c) => {
  const now = new Date();
  const dayKey = formatUtcDayKey(now);
  const weekday = getUtcWeekdayIndex(now);
  const username = await safeGetUsername();
  const [snoovatarUrl, userProgress] = await Promise.all([
    safeGetSnoovatar(username),
    safeReadUserProgress(dayKey, username),
  ]);

  let dailyPlayerCount: number | undefined;
  try {
    const escapeCount = await redis.zCard(lbKey(dayKey));
    if (escapeCount > 0) {
      dailyPlayerCount = escapeCount;
    }
  } catch {
    dailyPlayerCount = undefined;
  }

  const canPostComment = Boolean(username && context.postId?.startsWith('t3_'));

  const payload: DailyStateResponse = {
    dayKey,
    level: { ...STARTER_PARK, weekday },
    isPractice: false,
    username,
    ...(snoovatarUrl ? { snoovatarUrl } : {}),
    ...(dailyPlayerCount ? { dailyPlayerCount } : {}),
    userProgress,
    canPostComment,
  };

  return c.json<DailyStateResponse>(payload, 200);
});

api.post('/run', async (c) => {
  let body: SubmitRunRequest;
  try {
    body = await c.req.json<SubmitRunRequest>();
  } catch {
    return c.json<ApiErrorResponse>(
      {
        status: 'error',
        code: 'INVALID_JSON',
        message: 'Something tripped over a twig. Try again.',
      },
      400,
    );
  }

  // Strict N3 / N5 anti-tamper gate: accept ONLY a valid 1..14 Action array.
  if (!isValidMoveList(body?.moves)) {
    return c.json<ApiErrorResponse>(
      {
        status: 'error',
        code: 'INVALID_MOVES',
        message: 'Plan must contain between 1 and 14 valid steps.',
      },
      400,
    );
  }

  // Wave 2 (`H5`) replaces this stub by invoking `simulateRun(level, body.moves)` from `src/shared/sim.ts`
  // and persisting verified results to `lb:{day}`, `heat:{day}`, `best:{day}:{user}`, and `streak:{user}`.
  return c.json<ApiErrorResponse>(
    {
      status: 'error',
      code: 'SIM_PENDING_WAVE_1',
      message: 'Simulation engine wiring arrives in H2 and H5.',
    },
    501,
  );
});

api.get('/leaderboard', async (c) => {
  const dayKey = formatUtcDayKey();
  const currentUsername = await safeGetUsername();

  try {
    const rawEntries = await redis.zRange(lbKey(dayKey), 0, 9, { by: 'rank' });
    const totalEscapes = await redis.zCard(lbKey(dayKey));

    const entries: LeaderboardEntry[] = await Promise.all(
      rawEntries.map(async (item, idx) => {
        const steps = Math.floor(item.score);
        const snoovatarUrl = await safeGetSnoovatar(item.member);
        return {
          rank: idx + 1,
          username: item.member,
          steps,
          par: STARTER_PARK.par,
          ...(snoovatarUrl ? { snoovatarUrl } : {}),
          ...(currentUsername === item.member ? { isCurrentUser: true } : {}),
        };
      }),
    );

    const userEntry =
      entries.find((entry) => entry.isCurrentUser) ?? null;

    return c.json<LeaderboardResponse>(
      {
        dayKey,
        parkNumber: STARTER_PARK.parkNumber,
        par: STARTER_PARK.par,
        entries,
        userEntry,
        totalEscapes,
      },
      200,
    );
  } catch {
    return c.json<ApiErrorResponse>(
      {
        status: 'error',
        code: 'LEADERBOARD_UNAVAILABLE',
        message: 'The leaderboard is napping. Your run still counts.',
      },
      503,
    );
  }
});

api.get('/heatmap', async (c) => {
  const dayKey = formatUtcDayKey();
  const username = await safeGetUsername();

  try {
    const [rawHeat, progress] = await Promise.all([
      redis.hGetAll(heatKey(dayKey)),
      safeReadUserProgress(dayKey, username),
    ]);

    const tileCounts: Record<TileCoordKey, number> = {};
    let totalCatches = 0;

    for (const [key, rawCount] of Object.entries(rawHeat)) {
      const coord = parseCoordKey(key);
      const count = Number(rawCount);
      if (coord && Number.isFinite(count) && count > 0) {
        tileCounts[`${coord.x},${coord.y}`] = count;
        totalCatches += count;
      }
    }

    return c.json<HeatmapResponse>(
      {
        dayKey,
        parkNumber: STARTER_PARK.parkNumber,
        tileCounts,
        totalCatches,
        userCatchTiles: progress.catchTiles,
      },
      200,
    );
  } catch {
    return c.json<HeatmapResponse>(
      {
        dayKey,
        parkNumber: STARTER_PARK.parkNumber,
        tileCounts: {},
        totalCatches: 0,
        userCatchTiles: [],
      },
      200,
    );
  }
});

api.post('/share-comment', async (c) => {
  let _req: ShareCommentRequest = {};
  try {
    _req = await c.req.json<ShareCommentRequest>();
  } catch {
    // Empty body defaults to today's park.
  }

  const dayKey = formatUtcDayKey();
  const username = await safeGetUsername();
  const progress = await safeReadUserProgress(dayKey, username);

  if (!progress.hasPlayedToday) {
    return c.json<ApiErrorResponse>(
      {
        status: 'error',
        code: 'NO_VERIFIED_RUN',
        message: 'Finish a run first before sharing your result.',
      },
      400,
    );
  }

  const shareText = formatFallbackShareCard(
    _req.parkNumber ?? STARTER_PARK.parkNumber,
    STARTER_PARK.par,
    progress,
  );

  const postId = context.postId;
  if (!username || !postId || !postId.startsWith('t3_')) {
    return c.json<ShareCommentResponse>(
      {
        posted: false,
        canPostComment: false,
        useClipboardFallback: true,
        shareText,
        message: 'Copied. Paste it in the comments.',
      },
      200,
    );
  }

  try {
    const comment = await reddit.submitComment({
      id: postId as `t3_${string}`,
      text: shareText,
      runAs: 'USER',
    });

    return c.json<ShareCommentResponse>(
      {
        posted: true,
        canPostComment: true,
        useClipboardFallback: false,
        shareText,
        commentId: comment.id,
        message: 'Posted! Go see who beat you.',
      },
      200,
    );
  } catch {
    return c.json<ShareCommentResponse>(
      {
        posted: false,
        canPostComment: false,
        useClipboardFallback: true,
        shareText,
        message: 'Copied. Paste it in the comments.',
      },
      200,
    );
  }
});

internal.post('/menu/post-create', async (c) => {
  try {
    const post = await createDailyInteractivePost();
    return c.json<UiResponse>(
      {
        navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${post.id}`,
      },
      200,
    );
  } catch (error) {
    console.error('Failed to create Dino Dash post:', error);
    return c.json<UiResponse>(
      {
        showToast: 'Could not create Dino Dash post. Try again.',
      },
      400,
    );
  }
});

internal.post('/triggers/on-app-install', async (c) => {
  try {
    const input = await c.req.json<OnAppInstallRequest>().catch(() => null);
    const post = await createDailyInteractivePost();
    return c.json<TriggerResponse>(
      {
        status: 'success',
        message: `Created Dino Dash post ${post.id} in r/${context.subredditName} (${input?.type ?? 'install'})`,
      },
      200,
    );
  } catch (error) {
    console.error('Failed on-app-install trigger:', error);
    return c.json<TriggerResponse>(
      {
        status: 'error',
        message: 'Failed to create initial Dino Dash post on install.',
      },
      400,
    );
  }
});

const app = new Hono();
app.route('/api', api);
app.route('/internal', internal);

serve({
  fetch: app.fetch,
  createServer,
  port: getServerPort(),
});
