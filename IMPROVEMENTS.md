# Dino Dash — Improvement Backlog

Source: full-repo audit on 2026-12-01 (commit `75f24f7`). All 135 tests pass, typecheck clean,
all 7 parks solver-verified. The issues below were confirmed by running the real `createApp()`
against an in-memory Redis fake with random latency (scenario results quoted as **Evidence**).

Work top to bottom. Each item lists where, what is wrong, the smallest fix, and how to know it is done.
Line numbers refer to commit `75f24f7`.

---

## Step 1 — Data loss (fix first) — ✅ DONE 2026-12-01

All three fixed; each "done when" test is in `server.test.ts` (`Step 1 data-loss fixes`). The tests fail
on `75f24f7` and pass now.

### Review log (independent review, 2026-12-01)
- **Round 1:** Items 1 and 3 accepted. Item 2 sent back: an aborted `exec()` was only retried if it
  returned null/`[]`. If Devvit *throws* instead, the run fell into the outer `catch` and was silently
  lost (scenario with a throwing `exec`: `attemptsCount` wrong in 50/50 again).
- **Round 2:** Fixed with `await tx.exec().catch(() => null)`, and the concurrency test now runs both
  ways via `it.each` (aborted exec returns null / throws). Re-verified:
  - `npx vitest run` → 139/139 pass; `npx tsc --build --force` → clean.
  - Scenario script (real `createApp()`, fake Redis with 0–20 ms random latency, 3 concurrent runs × 50 trials):
    `exec` returns `[]` on conflict → 0/50 wrong (140 aborts retried); `exec` throws → 0/50 wrong (147 aborts retried).
  - Midnight rollover → `409 DAY_CHANGED`, nothing written. 35 anonymous runs/min → all 200.
- **Verdict:** Step 1 meets every "done when". Changes are **not committed yet**.
- **Not verified:** the client side of `DAY_CHANGED` (toast → refetch → remount) was reviewed by reading
  the code only. There are no `PlayScreen` tests and `devvit playtest` needs a Reddit login.

### Step 1 follow-ups (non-blocking, no data loss — pick up with Step 4/5) — a, b, d ✅ done in Step 4; c open
- **a. Transaction left open on corrupt data:** if `JSON.parse` of the stored progress throws between
  `watch()` and `exec()`, the transaction is never closed (Devvit times it out). Call `tx.unwatch()` /
  `tx.discard()` in that path. `src/server/storage.ts` (`recordDailyRunInRedis` loop).
  ✅ **Done (Step 4):** reads + `JSON.parse` between `watch()` and `multi()` are wrapped; on failure
  `tx.unwatch()` runs, then the error goes to the existing fallback. `unwatch` added to `RedisTxLike`.
  Test `(follow-up a)`. (A corrupt record still makes that day's runs unsaved, as before; not changed.)
- **b. Stuck after a failed refetch:** if `/api/daily` fails after `DAY_CHANGED`, the player stays on
  the old park and gets the "new park" toast on every run until they reload. `src/client/App.tsx` (`loadDaily`).
  ✅ **Done (Step 4):** `loadDaily` now resolves true/false; after `DAY_CHANGED` a failed reload shows
  "A new park opened but didn't load. Reload to play it." The next run's 409 retries the reload on its own.
  No automated test (no component test setup); checked by reading the code.
- **c. Rollover is detected by park number, not by day:** this works only because consecutive days never
  share a park (7-park cycle). Sending `dayKey` with the run and comparing it is exact. Same root: a run
  with `isPractice` left out is still silently filed as practice (scenario S3b → 200, `isPractice=true`).
  The current client always sends `isPractice`, so no live impact.
- **d. Heatmap/leaderboard over midnight:** a tab left open past midnight still fetches the *new* day's
  heatmap and leaderboard and draws them on the old board. Step 1 fixed only the run path.
  `src/client/screens/PlayScreen.tsx` (`openHeatmap`), `src/client/components/LeaderboardSheet.tsx`.
  ✅ **Done (Step 4):** both compare the response's `parkNumber` with the park on screen. On mismatch:
  toast "A new park just opened. Loading it now.", close, and reload the daily (same path as `DAY_CHANGED`).
  Safe because both are daily-only (`!isPractice`). No automated test (no component test setup).

### 1. ✅ Run finished after UTC midnight is silently dropped
- **Status:** Done. Server returns `409 DAY_CHANGED`; `PlayScreen` shows a toast, goes back to planning
  and calls `onDayChanged`, which makes `App` refetch `/api/daily` (the new park number remounts the screen).
  It also shows a toast and the server's result if the server's `escaped`/`isPractice` differs from the local run.
- **Where:** `src/server/app.ts:343-349`, `src/client/screens/PlayScreen.tsx:219-228`
- **Problem:** Client always sends the `parkNumber` it loaded. After midnight that no longer equals
  today's park, so the server quietly treats the run as practice and saves nothing. The client ignores
  `isPractice` / `result` in the response and still shows "Escaped!".
- **Evidence:** Loaded park #2 at 23:59:30, escaped at 00:00:20 → `isPractice=true`, 0 leaderboard
  entries, no streak written.
- **Fix:** In `/api/run`, if `rawBody.isPractice === false` and `parkNumber !== todayLevel.parkNumber`,
  return `409 { code: 'DAY_CHANGED' }`. Client: on 409 show a toast ("A new park just opened") and
  refetch `/api/daily`. Also toast if server `result.escaped` or `isPractice` differs from the local result.
- **Done when:** a test that loads at 23:59:30 and submits at 00:00:20 gets `DAY_CHANGED`.

### 2. ✅ Simultaneous runs corrupt progress and leaderboard
- **Status:** Done. `recordDailyRunInRedis` does `watch(best)` → read → `multi` → set best/streak + zAdd +
  hIncrBy → `exec`, with up to 5 retries. Rank and flair run after the commit. `RedisLike.watch` / `RedisTxLike` added.
  Test: 3 concurrent runs × 10 trials with random Redis latency, run twice: once with an aborted `exec()`
  returning null and once with it throwing. Both count as "retry" (`tx.exec().catch(() => null)`), so it
  doesn't matter which one Devvit does.
- **Where:** `src/server/storage.ts:536-660` (`recordDailyRunInRedis`)
- **Problem:** Read-modify-write of `best:{day}:{user}` with no transaction; `zAdd` overwrites the score
  unconditionally. Triggered by two tabs, or rewind + re-run on slow network.
- **Evidence:** 3 concurrent runs × 50 trials → `attemptsCount` wrong in 50/50; leaderboard steps ≠
  stored best in 9/50.
- **Fix:** Use Devvit `redis.watch(bestKey)` → `multi()` → `exec()`, retry when `exec` returns null
  (all available in `@devvit/redis`). Extend `RedisLike` accordingly.
- **Done when:** a test firing 3 runs via `Promise.all` ends with `attemptsCount === 3` and
  `floor(lb score) === bestSteps`.

### 3. ✅ All logged-out players share one rate-limit bucket
- **Status:** Done (`if (!isPractice && username)`).
- **Where:** `src/server/storage.ts:335`, `src/server/app.ts:353`
- **Problem:** `username === null` → key `ratelimit:run:anon:*`, shared by everyone logged out.
- **Evidence:** 31st anonymous run (from anyone) got 429.
- **Fix:** `if (!isPractice && username)` at `app.ts:353`. Anonymous runs are never persisted anyway.
- **Done when:** 35 anonymous runs in one minute all return 200.

---

## Step 2 — Player-facing annoyances — ✅ DONE 2026-12-01

Tests in `server.test.ts` (`Step 2 player-facing fixes`). The share and flair tests fail without the fix.
142/142 tests pass, typecheck clean, build OK.

### Review log (independent review, 2026-12-01)
- `npx vitest run` → 142/142 pass; `npx tsc --build --force` → clean.
- Scenario script (real `createApp()`, fake Redis with random latency):
  - 3 share calls in a row → 1 comment. **3 simultaneous share taps → 1 comment** (`posted` = false,false,true).
  - Redis down during share → clipboard fallback, 0 comments (fails safe).
  - 3 escapes on the same day → `setUserFlair` called once.
- **Verdict:** Items 4, 5, 6 meet their "done when". Accepted. Changes are **not committed yet**.
- Item 6 checked by reading the code only (no component tests).
- **Round 2 (follow-ups e–h), 2026-12-01:** All four accepted.
  - `npx vitest run` → 145/145 pass (new: `(e)`, `(g)`, `(h)` tests); `npx tsc --build --force` → clean (enforces f).
  - Scenario S5d (tap 1 rejected by Reddit while tap 2 overlaps), which failed in round 1, now passes:
    retry `posted=true`, counter `1`. Regression re-run: 3 simultaneous taps → 1 comment; Redis down → clipboard,
    0 comments; 3 escapes → flair once; Step 1 scenarios (rollover 409, concurrent runs 0/50 wrong both
    `exec` modes, anonymous 35/35 → 200) unchanged.
  - Code review: share counter logic checked against every interleaving of 2 taps + 1 failure: at most one
    comment can be posted, and a failed post always frees the slot. The flair marker approach (instead of a
    flag in the progress record) is the right call: it keeps the run transaction from item 2 intact.
  - Known limits (accepted, no action): (1) if Reddit errors *after* actually posting the comment (timeout),
    the slot is freed and a retry posts a second comment; this was already true before Step 2. (2) If the `-1`
    after a losing tap fails, that day is clipboard-only (needs two Redis failures in a row).

### Step 2 follow-ups (non-blocking) — ✅ ALL DONE 2026-12-01
Tests in `server.test.ts` (`Step 2 follow-ups`). Tests e and g fail on the previous code; h guards a path that
already worked; f is enforced by the typecheck. 145/145 tests pass, typecheck clean, build OK. Not committed.
- **e. Share can get stuck for the day (rare):** if Reddit rejects tap 1 while tap 2 is in flight (two tabs),
  tap 2 increments the counter to 2 and never decrements it, so tap 1's `-1` leaves it at 1 and every later
  retry that day gets the clipboard fallback. **Evidence:** scenario S5d → retry `posted=false`, counter `2`.
  **Fix (1 line):** also `incrBy(sharedKey, -1)` in the `alreadyShared` branch (only when the `+1` succeeded),
  so the counter only counts in-flight or successful posts. `src/server/app.ts` (share-comment handler).
  ✅ **Done** as suggested. Test: tap 1's comment is rejected after 20 ms while tap 2 overlaps → counter
  ends at `0` and a retry posts. Remaining edge: if the `-1` itself fails (Redis error right after a
  successful `+1`), the counter stays high for the day → clipboard only. Needs two failures in a row.
- **f. Share guard silently off without `incrBy`:** `incrBy` is optional on `RedisLike`, and
  `incrBy?.(...) ?? 1` treats "missing" as "first share", so every tap posts. Real Devvit Redis has `incrBy`,
  so no live impact. Make `incrBy`/`expire` required on `RedisLike` and drop the `?.`.
  ✅ **Done.** Both are required; all `?.` removed. That made the `get`+`set` fallback in `checkRunRateLimit`
  dead code, so it is deleted (~8 lines).
- **g. Flair failure is not retried:** if `setUserFlair` fails on the day's first escape (Reddit hiccup),
  later escapes skip it (`prevEscaped` is now true), so no flair that day. Acceptable; to fix, store a
  `flairSet` flag in the progress record and retry while it's false.
  ✅ **Done, differently:** not a flag in the progress record. Writing it after the Reddit call would be a
  second write outside the run transaction, which brings back the item-2 race. Instead a separate marker
  key `flair:{day}:{user}` is written only after `setUserFlair` succeeds (expires after 8 days). Escapes call
  flair while the marker is missing. If the marker can't be read, flair is skipped (never re-flair on doubt).
  Trade-off: two *simultaneous* first escapes can both call `setUserFlair` with the same text (harmless,
  idempotent), and each escape costs one extra `get`. Test: flair fails on escape 1 → set on escape 2 → none on escape 3.
- **h. Missing test:** no test for the Redis-down share path (should return clipboard fallback, 0 comments).
  ✅ **Done:** `incrBy` mocked to reject → 200, `posted: false`, `useClipboardFallback: true`, 0 comments.

### 4. ✅ Share button posts a new Reddit comment on every tap
- **Status:** Done, but with `incrBy` on `shared:{day}:{user}` instead of `SET NX`: `incrBy` returns 1 only to
  the first caller, while what Devvit's `set(..., { nx })` returns when the key exists is undocumented. Key
  expires after 8 days. If Reddit rejects the comment the counter is decremented, so a retry can still post.
  If Redis errors, the call falls back to the clipboard (never risks a duplicate). No client change needed:
  `ShareButton` already copies when `posted: false`.
- **Where:** `src/server/app.ts:707-712`
- **Evidence:** 3 calls → 3 comments.
- **Fix:** Before `submitComment`, `redis.set('shared:'+dayKey+':'+username, '1', { nx: true })`
  (`SetOptions.nx` exists in `@devvit/redis`). If the key already existed, return the clipboard fallback
  instead of posting. Add an expiry (~8 days).
- **Done when:** second share call the same day returns `posted: false`, `useClipboardFallback: true`.

### 5. ✅ User flair overwritten on every escape
- **Status:** Done: flair once per day; repeat escapes leave `flairUpdated` out of the response. (Was `!prevEscaped`;
  follow-up g replaced it with a `flair:{day}:{user}` marker so a failed flair is retried.)
  **Still open (team decision):** whether to set flair at all when the user already has custom flair.
- **Where:** `src/server/storage.ts:610-623`
- **Evidence:** 3 escapes same day → 3 `setUserFlair` calls; replaces the user's own flair.
- **Fix:** Only call when `!prevEscaped` (once per day). Team decision: whether to overwrite custom flair at all.
- **Done when:** repeat escapes on the same day make 0 extra flair calls.

### 6. ✅ Practice escape message uses today's daily catch count
- **Status:** Done in `ResultSheet.tsx` (`catchesToday` passed only when `!isPractice`). No test: there is no
  DOM/component test setup; the change is a one-line conditional.
- **Where:** `src/client/screens/PlayScreen.tsx:222` → `src/client/components/ResultSheet.tsx:76-83`
- **Problem:** In practice, `progress` is the daily progress, so "5+ catches" copy shows on a first-try
  archive escape.
- **Fix:** Pass `catchesToday` to `pickEscapedMessage` only when `!isPractice`.

---

## Step 3 — Fairness (before a real public launch; fine for hackathon judging) — ⏸ DEFERRED until after judging

**Decision (2026-12-01):** implemented, then reverted at the team's request. The fix conflicts with PRD R24 /
US9 (P0) and the README/DEVPOST promise that judges can "sample all 7 parks right away, including offline".
With it, the archive on 2026-12-01 shows only Park #001, and all 7 parks are only open from 2026-12-06.
No Step 3 *gating* code is in the tree; Steps 1–2 are on branch `fix/step-1-2-data-loss` (`8eb0d2e`).
**Done since (judging-safe):** the `DAY_CHANGED` check now runs before the park lookup (see notes below). The
archive and practice still offer all 7 parks, as promised to judges.

**Review of the revert (independent, 2026-12-01):** verified. Code is identical to `8eb0d2e` (only this file
differs), 145/145 tests pass. PRD R24 is P0, and README.md:53 / DEVPOST.md:47,59 promise all 7 parks
"anytime, including offline", so deferring is the right call for judging. Client bundle leak confirmed:
`dist/client/default.js` contains `parkNumber:1`…`parkNumber:7` with full grids. That only matters once
Step 3 is done (today every park is open by design). One correction to the notes below: yesterday's park
equals tomorrow's only in a **2-park pool** (the test pool). With the 7 shipped parks it never does, even
after cycling, so the 404-instead-of-409 risk is test-only. Moving the `DAY_CHANGED` check first is
still a good, harmless change.

### 7. Tomorrow's daily is playable in today's archive
- **Where:** `src/server/levels.ts:174-221` (`getArchiveParks`), `selectDailyLevel` (cycles 7 parks)
- **Problem:** With a 7-park weekly cycle every park is always in the archive. Players can rehearse
  tomorrow's park; since nearly everyone hits par, ties go to earliest finish, so rehearsing + submitting
  at 00:00:01 UTC wins #1. Archive also labels parks with dates before launch.
- **Evidence:** Tomorrow's park #3 listed in today's archive with dayKey `2026-11-25`.
- **Fix:** Stop cycling. Index parks by days since `DAILY_EPOCH_UTC_MS`; archive = only parks whose
  day already passed. Requires authoring new parks before day 8.
- **Notes from the reverted attempt (reuse when picking this up; tested, 146/146 passed):**
  - `selectDailyLevel` needs no change: for days 0..6 it already serves one new park per day. The fix is
    entirely in what the archive and practice endpoints allow.
  - `getArchiveParks`: walk back days 1..pool.length-1 from today and stop at `DAILY_EPOCH_UTC_MS`
    (nothing ran before launch). List each park that `selectDailyLevel` served on that day, dated by that
    day, and **never tomorrow's park**. Once the parks cycle (day 7+), this still hides tomorrow's park.
  - **Also gate practice, not just the list:** `/api/daily?park=N` and `/api/run {parkNumber}` used
    `findLevelByParkNumber`, which serves *any* park. Add `findOpenPark` (today's park or in the archive,
    else `404 PARK_NOT_FOUND` "That park is not open yet.").
  - ✅ **Done now (2026-12-01, judging-safe):** the `DAY_CHANGED` check in `/api/run` runs **before** the park
    lookup, so a daily run for a park the server won't serve gets `409` (client reloads), not `404`. Practice
    runs for unknown parks still get `404`. Test: `answers DAY_CHANGED before looking the park up…` (fails on
    the old order). 146/146 tests pass, typecheck clean, build OK. Not committed.
    *Corrected per review:* the 404-instead-of-409 risk is **test-only**. Yesterday's park equals tomorrow's only
    when the pool size divides 2 (the 2-park `DEFAULT_LEVELS`), never with the 7 shipped parks, even after cycling.
    My earlier note ("true for any pool once it cycles") was wrong.
    **Reviewed (independent, 2026-12-01): accepted.** 146/146 pass, typecheck clean. The check sits after the
    integer validation, so bad park numbers (`1.5`, `0`, strings) still get `400`; with no `parkNumber` it
    behaves as before. Scenario re-run: rollover `409`, tamper cases unchanged (`parkNumber 999` without
    `isPractice` still `404`), Steps 1–2 scenarios unchanged, 14-day rotation escapes at par daily.
    Only behaviour change: a *daily* run naming a park that doesn't exist now gets `409 DAY_CHANGED` instead of
    `404`. The real client never sends that, and after a reload it sends today's park, so there's no reload loop.
    No live impact today; it's groundwork for when Step 3 is redone.
  - **Client bundle leak (not in the original audit):** `App.tsx` and `ArchiveScreen.tsx` import `LEVELS`, so
    all 7 parks are in `dist/client/default.js`. Anyone can read tomorrow's board in devtools.
    `ArchiveScreen` also lists every park when `/api/daily` fails. Fix: `ArchiveScreen` lists only the
    server's `archiveParks` and loads the board via `/api/daily?park=N` on pick; `App.tsx` imports only
    `park-001.json` for the offline fallback. Verified: client bundle then contains only park #1.
  - Tests to update: the 2-park pool (`DEFAULT_LEVELS`) has no archive park on any day (yesterday's is
    always tomorrow's), so the practice-isolation test needs a 3-park pool on day 1, and the
    launch-day `archiveParks` length becomes 0. Item 14 (test against the shipped `LEVELS`) makes this easier.
  - Update README.md:53 and DEVPOST.md:47/59 ("all 7 parks playable anytime, including offline").
  - Still open: what to serve on day 7+ if no new parks are authored (the cycling fallback brings back
    memorised boards).

---

## Step 4 — Scale and reliability — ✅ DONE 2026-12-01

Tests in `server.test.ts` (`Step 4 scale & reliability`): items 8, 9, 10, 11 and follow-up a. All five fail on
the previous commit (`b26cee0`). 151/151 tests pass, typecheck clean, build OK, `devvit.json` checked against
Devvit's schema (`@devvit/shared-types/schemas/config-file.v1.json`). Not committed.
Client changes (item 12, follow-ups b and d) have no automated tests (no component test setup); checked by reading the code.

### Review log (independent review, 2026-12-01)
- `npx vitest run` → 151/151 pass; `npx tsc --build --force` → clean.
- Scenario script (real `createApp()`, fake Redis extended with `hSet`, tx `expire`/`unwatch`):
  - **Item 8:** rank vs brute force on 20 random leaderboards × 200 players (5 step counts, random finish
    times) → **0/800 wrong**, every rank lookup reads ≤ 1 row. 5000 players at par + 1 slower: rows read per
    request went `/daily` 5000 → **1**, `/heatmap` 5000 → **0**, `/leaderboard` 5010 → **11** (the top 10 + 1).
  - **Item 9:** after real runs, `best:` / `lb:` / `avatars:` have an 8-day TTL (691200 s); `streak:` has none.
    (`heat:` TTL is covered by the agent's test.)
  - **Item 11:** 5 real escapes, then leaderboard open → **0** snoovatar calls (was 10). Players seeded
    without a stored avatar still get a live lookup, as designed (only matters on the day this ships).
  - **Regression:** Steps 1–3 scenarios unchanged (rollover 409, concurrent runs 0/50 wrong in both `exec`
    modes, anonymous 35/35 → 200, share/flair once, tamper cases, 14-day rotation escapes at par).
- Code review: rank math is right (scores are `steps + time/1e15`, time fraction ≈ 0.0018, so
  `[steps, steps + 0.5]` holds exactly one step count, and the first member's zRank = players with fewer steps).
  `expire` is queued inside the run transaction, so it can't bring back the item-2 race. `unwatch` on read
  failure closes follow-up a. Client: the server answer is applied right after the fetch (item 12), progress only
  moves forward by `attemptsCount`, and heatmap/leaderboard detect a park change (follow-up d). All
  match the code.
- **Verdict:** Items 8–12 and follow-ups a, b, d meet their goals. Accepted. **Not committed yet.**
- **Still needed (not blockers for the code):**
  1. **Team decision (N8):** the new cron posts once a day in *every* subreddit where the app is installed,
     including the demo subreddit during judging. Keep it or delete the `scheduler` block in `devvit.json`.
  2. **Verify on Devvit:** that the cron really fires at 00:00 UTC, and a quick manual run in a real browser of
     rewind mid-run, heatmap/leaderboard across midnight, and the `DAY_CHANGED` reload. None of the client
     changes from Steps 1–4 have automated tests; `devvit playtest` needs a Reddit login.
  3. **Follow-up c** (rollover detected by park number, not `dayKey`) is still open; no live impact with 7 parks.

### PRD check (PRD.md, 2026-12-01)
- **R14 / R20 (P0) — escape screen rank, daily leaderboard:** ✅ rank stays exact and drops the old
  100,000-row cap (item 8); leaderboard ordering and ties are unchanged (existing tie test still passes).
- **R21 (P0) — heatmap:** ✅ unchanged data; it can no longer draw the next day's heatmap on the old board (follow-up d).
- **R17 (P0) + acceptance "level changes at the daily reset and is identical for all players":** ✅ kept.
  This decided item 10: posts are **not** pinned to their creation day (judges' single demo post must roll
  over daily, and everyone must get the same park), so the title is made date-free instead.
- **US4 / R13 (P0) — rewind keeps the plan:** ✅ rewinding mid-run no longer loses the server's answer (item 12).
- **N6 — works when leaderboard/heatmap fail, no console errors:** ✅ avatar-hash read failure → live lookups;
  avatar write failure is ignored; scheduler failure returns JSON 500. No new console output.
- **N2 — performance:** ✅ leaderboard open drops from up to 11 Reddit calls to 0 for stored players.
- **N8 — compliance / app stays private during the hackathon:** ⚠ **team check.** The new cron posts once a
  day in every subreddit where the app is installed (test sub + demo sub). That is normal Devvit behaviour
  and needs no extra permission, but it adds a new post to the demo subreddit every day during judging. To
  turn it off, delete the `scheduler` block from `devvit.json` (the endpoint can stay).
- **Acceptance "demo post has real play data before judging":** unaffected. Only *today's* data is ever
  shown, and the 8-day expiry removes only older days.

### 8. Rank calculation pulls the whole faster part of the leaderboard
- **Where:** `src/server/storage.ts:181-206` (`computeCompetitionRank`), called from
  `safeReadUserProgress` (every `/daily`, `/heatmap`, `/share-comment`, practice run) and `app.ts:472`
- **Evidence:** 5000 players at par, one slower player → 5000 rows fetched per request. Hard cap 100,000
  makes ranks wrong beyond that.
- **Fix:** `zRange(lb, steps, steps + 0.999, { by: 'score', limit: { offset: 0, count: 1 } })` to get the
  first member with equal steps; its `zRank` = number strictly better; rank = that + 1. (An escaped user
  is always in that range themselves, so the lookup never comes back empty.) Two small calls. `/api/heatmap` only needs `catchTiles` —
  skip rank there.
- ✅ **Done.** `computeCompetitionRank` reads at most 1 row: first member in `[steps, steps + 0.5]` (scores
  are `steps + time/1e15`, so +0.5 stays inside the same step count), then its `zRank`. Falls back to the
  caller's zRank if the lookup is empty or fails. `safeReadUserProgress(..., { withRank: false })` is used by
  `/api/heatmap`. Test: 50 players at par + 1 slower → rank 51, every `zRange` returns ≤ 1 row, and
  `/api/heatmap` makes no `zRange` call.

### 9. Daily Redis keys never expire
- **Where:** `src/server/storage.ts:591, 603, 632, 660`
- **Problem:** `lb:{day}`, `heat:{day}`, `best:{day}:{user}` grow forever; Devvit Redis has per-install limits.
- **Fix:** `expire(key, 8 * 86400)` after each write (`expire` already on `RedisLike`). Streak key can stay.
  Note: the `best`/`lb`/`heat` writes now go through the run transaction (item 2), so add `expire` to
  `RedisTxLike` and queue it there. The `shared:` and `flair:` keys (item 4, follow-up g) already expire, using
  `DAILY_KEY_TTL_SECONDS` (8 days) exported from `storage.ts`: reuse it here.
- ✅ **Done.** `expire` added to `RedisTxLike` and queued in the run transaction: `best:` on every run,
  `lb:` with each new best, `heat:` with each new heat tile. `streak:` keeps no TTL. The new `avatars:` hash
  (item 11) expires too. Test checks the TTL on all four and that `streak:` has none.

### 10. No automatic daily post; old posts show the wrong park
- **Where:** `src/server/app.ts:128-138`, `devvit.json`
- **Problem:** Posts are only created via mod menu or on install. Every post always serves *today's*
  park, so last week's "#002 · Can you escape in 10?" post now shows a different park.
- **Fix:** Add a Devvit `scheduler` cron (00:00 UTC) that calls `createDailyInteractivePost`. Either
  store `post:{postId} → dayKey` at creation and serve that day's park, or use a generic post title.
- ✅ **Done: generic title + daily cron.**
  - Title is now `Dino Dash · Today's park: plan your escape, don't get eaten` (`POST_TITLE` in `app.ts`). It has
    no park number, weekday or par, so it stays true on any day. I didn't pin posts to a day: see the PRD check
    above (R17, judges' demo post).
  - `devvit.json` `scheduler.tasks.daily-post` (cron `0 0 * * *`) → `POST /internal/scheduler/daily-post`,
    which reuses `createDailyInteractivePost`. Returns JSON 200 / 500.
  - Test: the endpoint creates one post with `POST_TITLE`; the title has no digits or weekday; a failure returns 500.
  - **Not verified:** that Devvit actually fires the cron at 00:00 UTC; needs `devvit playtest`/upload.
    See the N8 note in the PRD check.
  - Trade-off: every daily post has the same title.

### 11. Leaderboard makes 10 Reddit avatar calls per open
- **Where:** `src/server/app.ts:437-455`
- **Fix:** On escape, store the snoovatar URL in hash `avatars:{day}`; leaderboard reads it with one `hGetAll`.
- ✅ **Done.** Stored when the player enters or improves their leaderboard spot (not on every escape), `''`
  meaning "no snoovatar". The leaderboard reads `avatars:{day}` once. Only players missing from the hash
  (escaped before this shipped, or the write failed) cost a live lookup. `hSet` added to `RedisLike`.
  Test: 3 escapes → opening the leaderboard makes 0 `getSnoovatarUrl` calls; avatars and "none" come out right.
  **Trade-off:** an avatar changed later that day shows up only after the player improves their spot. One
  existing test was adjusted for this: the avatar is now set before the escape, not after.

### 12. Rewinding mid-animation discards the server response
- **Where:** `src/client/screens/PlayScreen.tsx:217-229, 234-236`
- **Problem:** `submitted.then(...)` only runs inside `onDone`; rewind stops the controller so `onDone`
  never fires. Server recorded the run but client `attempts`, `hasRun` (heatmap unlock), streak and rank stay stale.
- **Fix:** Attach `submitted.then(setProgress / setAttempts / setHasRun / error toast)` right after the
  fetch; keep only `setPhase('result')` (awaiting `submitted`) in `onDone`.
- ✅ **Done** as suggested. Plus: `setProgress` only moves forward (by `attemptsCount`), so a slower response from
  an earlier run after rewind + re-run can't roll progress back. A `DAY_CHANGED` reloads at once, even mid-animation.
  The result-mismatch toast stays in `onDone`, since it only matters when the result is shown.
  No automated test (no component test setup); checked by reading the code.

---

## Step 5 — Tests and cleanup — ✅ DONE 2026-12-01

152/152 tests pass, typecheck clean, build OK (now without source maps), `npm run validate-levels` 7/7 PASS.
Not committed.

### Review log (independent review, 2026-12-01)
- `npx vitest run` → 152/152 pass; `npx tsc --build --force` → clean; `validate-levels` → 7/7 PASS.
- **Item 14:** `STARTER_PARK`, `STARTER_PARK_2`, `DEFAULT_LEVELS` gone; no references left in `src`, `scripts`
  or docs (`DEFAULT_LEVELS_DIR` in `validate-levels.ts` is an unrelated constant). Deleting the server test's
  own BFS solver loses no coverage: `scripts/__tests__/solver.test.ts:741` checks every shipped park
  against its declared par. The new move sequences are pinned by the first registry test, so a park edit
  fails there with a clear message. Side effect: the 2-park test pool is gone, so the Step 3 note about
  "yesterday's park = tomorrow's" in tests no longer applies.
- **Item 15:** `bodyLimit` sits on the `api` router only (`/internal/*` triggers and scheduler unaffected). 4096 B
  is ~25× the largest real body (14-move run ≈ 150 B). Scenario: 5 MB body → **413** (was 400 after a full parse);
  all other tamper cases unchanged. Fresh `dist/` (22:21) has **0** `.map` files and **0** `sourceMappingURL` comments.
- **Regression:** full scenario re-run unchanged for Steps 1–4 (rollover 409, concurrent runs 0/50 wrong
  in both `exec` modes, anonymous 35/35 → 200, share/flair once, rank 0/800 wrong with ≤ 1 row, TTLs,
  0 avatar calls, 14-day rotation escapes at par).
- **Verdict:** Items 14 and 15 meet their goals. Accepted. **Not committed yet.**
- Agree with leaving follow-up c open: no live impact, and changing the "`isPractice` left out" contract
  is a product call.
- **Before submitting (not code):** (1) team decision on the daily cron (N8); (2) one `devvit playtest`
  pass: cron at 00:00 UTC, rewind mid-run, heatmap/leaderboard across midnight, `DAY_CHANGED` reload;
  (3) merge `fix/step-1-2-data-loss` into `main` and push, so the submitted code includes Steps 1–5.

### PRD check (PRD.md, 2026-12-01)
- **R18 + acceptance "every shipped level passes the solver, par matches":** ✅ unchanged (`validate-levels`,
  `scripts/__tests__/solver.test.ts`). The server tests now also run on the shipped parks, not on test-only copies.
- **Acceptance criteria now proven on real parks (item 14):** tampered score rejected; two accounts see each
  other on today's leaderboard and heatmap (park #001); level changes at the daily reset and is the same for
  all (7-park rotation); share comment is spoiler-free (park #001 card). Before, these ran on `STARTER_PARK`
  (par 10), which players never see.
- **R24 / US9 (P0) — judges can try other parks:** ✅ the archive test now asserts all 6 other shipped parks are
  listed (Step 3 stays deferred, so nothing is hidden).
- **N3 / N5 — integrity, validated input:** ✅ plus a 4 KB body limit on `/api/*` (item 15).
- **N6 — no console errors:** ✅ no `sourceMappingURL` comments are left pointing at missing maps.
- **N2 — performance:** no change for players (browsers fetch maps only with devtools open); upload is ~7.9 MB smaller.

### 13. ✅ Add missing tests
- ✅ Done as part of Step 1 (midnight rollover + concurrent runs).
- Midnight rollover (item 1) and concurrent runs (item 2) in `src/server/__tests__/server.test.ts`.
  Current tests freeze time at one instant and submit sequentially, so both bugs pass today.

### 14. Delete duplicate test-only parks (~90 lines)
- **Where:** `src/server/levels.ts:29-106` (`STARTER_PARK`, `STARTER_PARK_2`, `DEFAULT_LEVELS`),
  re-exports in `src/server/index.ts:20-28`, `server.test.ts:27-29, 293, 337+`
- **Problem:** `STARTER_PARK` (par 10) ≠ shipped `park-001.json` (par 9). Server tests validate parks
  players never see.
- **Fix:** Default to `LEVELS` from `src/shared/levels`; rewrite test move sequences using the shortest
  paths from `npm run validate-levels`.
- ✅ **Done** (−236 / +69 lines).
  - Deleted `STARTER_PARK`, `STARTER_PARK_2`, `DEFAULT_LEVELS` and their re-exports. `createApp` and the
    empty-list fallbacks in `levels.ts` now use `LEVELS`.
  - Also deleted the server test's own BFS solver (~45 lines): `scripts/__tests__/solver.test.ts` already
    checks every shipped park's par.
  - New move sequences: park #001 par `D U L L D D D D R`, slower `HIDE HIDE` + par (11), caught `D D`
    (Big Rex's cone at (3,2), step 2). Park #002 par `D D D HIDE D D U U U L`, caught `D D D D`. Park #004 par
    for the streak test, which now lands on park #4 on Dec 3 (7-park rotation).
  - The first registry test proves each sequence does what its name says, so a park edit fails there
    first, with a clear message.
  - Expected numbers updated: par 10 → 9, slower 12 → 11, catch tile `3,5` → `3,2`, launch-day archive 1 → 6 parks.

### 15. ✅ Small hardening
- Request size limit: `app.use('/api/*', bodyLimit({ maxSize: 4096 }))` from `hono/body-limit`
  (5 MB body is currently parsed fully before rejection).
  ✅ **Done:** on the `api` router (`API_BODY_LIMIT_BYTES = 4096`, about 25× the largest legit body), JSON
  `413 PAYLOAD_TOO_LARGE`. `/internal/*` (Devvit triggers/scheduler) is not limited. Test: oversized
  `/api/run` and `/api/share-comment` → 413 with no Redis writes; a normal run → 200. The test fails without the limit.
- Drop source maps from the upload build (`dist/server/index.cjs.map` 6.3 MB, `dist/client/default.js.map` 1.2 MB).
  ✅ **Done:** `sourcemap: false` for both builds via the `devvit()` plugin options in `vite.config.ts`. Build
  output has 0 `.map` files and no `sourceMappingURL` comments. **Trade-off:** server stack traces in
  `devvit logs` are minified; flip it back to `true` while debugging.

### Still open after Step 5
- **Step 1 follow-up c** (rollover by park number, not `dayKey`): left open. No live impact: the 7 shipped
  parks never repeat on consecutive days, and the client always sends `isPractice`. Its second half
  ("`isPractice` left out + other park = practice") is a contract the archive-practice test relies on, so
  changing it is a product call, not cleanup.
- **Step 3** (fair archive): deferred until after judging (see Step 3).
- **Team decision** on the daily cron (Step 4, N8), and **manual Devvit checks**: cron fires at 00:00 UTC;
  rewind mid-run, heatmap/leaderboard across midnight and the `DAY_CHANGED` reload in a real browser.

---

## Step 6 — New feature: planned-path trail (2026-12-02) — ✅ BUILT, needs a real-device look

### 16. ✅ Show where the ranger will walk while planning, without showing where dinosaurs go
- **Idea (team):** pressing an arrow should show where you're going, without revealing dino movement.
- **Decision:** option A, which fits PRD R11. The trail is added; tapping a timeline slot still shows the
  dino ghost, as R11 (P0) requires. Option B (also hide the dino ghost) was rejected: it breaks R11.
- **Why it's spoiler-free:** in the sim, the player's move (phase 1) reads only the grid, never the dinos,
  so the trail shows only what the player could work out themselves. It also keeps going past a step
  where the run would be caught, so it never hints "you die here".
- **What it looks like:** while planning, a dashed ranger-green line runs from the start through each step's
  tile. Each tile gets a small numbered badge in its lower-right corner (the last step that lands there).
  The final tile's badge is filled green. Drawn under all sprites, so dinos and the ranger stay readable.
  Hidden during the run and result.
- **Where:**
  - `src/client/screens/PlayScreen.tsx`: `planPath` = `getPreviewState(level, plan, i + 1).playerPos` for each step
    (shared sim, so it matches the real run; ≤ 105 sim steps per edit, trivial).
  - `src/client/renderer/BoardCanvas.tsx`: new optional `planPath` prop, passed to the renderer and the aria label.
  - `src/client/renderer/boardRenderer.ts`: `drawPlanPathLayer` (layer 5b, after patrol routes, before the
    ghost preview); `buildBoardAriaLabel` adds "Planned path: N steps, ending at row R, column C."
    (accessibility, N7).
- **Tests:** `src/client/renderer/__tests__/planPath.test.ts`: the trail equals the real run's `playerAfter`
  on park #001's par path; the trail continues past a catch; the aria text appears, and is absent for an
  empty plan. 155/155 pass, typecheck clean, build OK. No server, sim or API change. Not committed.
- **Not verified:** how it looks on a real phone (40 px tiles, badge readability next to sprites). Check in
  the local preview (`http://localhost:8787`) and in `devvit playtest`.
- Committed as `a20c5cb`.

### 17. ✅ Bug (found by the team while play-testing): after "Remove step", arrows don't add a new step
- **Report:** after the first attempt, pressing remove and then an arrow didn't add a new movement.
- **Root cause:** `removeStep` in `src/client/screens/PlayScreen.tsx` moved the slot selection to the
  neighbouring step instead of clearing it. While a slot is selected, an arrow *replaces* that slot. So the
  next arrow either silently overwrote a different step (the one after the removed one) or was blocked
  as an illegal move from there. The plan never grew. This happens on any attempt, not just after the first;
  it shows up after a run because that's when players remove steps to fix the plan.
- **Fix (1 line):** `setSelected(null)` after removing. The next arrow appends at the end. Replacing a step
  still works as before: tap the slot, then press an arrow.
- **Test:** `src/client/screens/__tests__/PlayScreen.remove.test.tsx`: the first component test in the repo
  (jsdom, real `PlayScreen`). It plans D U L, selects step 2, removes it, presses Down, and expects 3 steps with
  the old step 3 untouched. It fails on the old code (`2 of 14 steps planned`) and passes with the fix.
  156/156 pass, typecheck clean, build OK. Not committed.
- Note: jsdom is only in `node_modules` as a transitive dependency, not in `package.json`. If a future
  `npm install` drops it, this test fails to start. Add `jsdom` to `devDependencies` if more component
  tests are written.

### 18. ✅ New feature (team request): "Clear all" and select mode for deleting several steps
- **Request:** a reset button that deletes every step, and a way to choose several steps and delete them.
- **Decision (team, 2026-12-02):** select mode with tick-boxes ("pick any steps"), chosen over the
  simpler "delete from this step to the end".
- **How it works (planning only, shown once the plan has at least 1 step):**
  - Timeline header: `[Select] [Clear all]` next to the `4/14` counter.
  - **Clear all:** opens an "Are you sure?" pop-up (team request): a centred card over a dimmed background,
    "This deletes all 9 steps in your plan.", buttons `[Keep]` and red `[Yes, clear]`. Focus starts on Keep (the
    safe choice); Esc, Keep or tapping outside closes it; Tab stays inside the card; focus returns to Clear all.
    Arrows, Run and slot taps pause while it's open. Yes empties the plan with "Plan cleared. Tap an arrow to
    start again." Built in (`src/client/components/ConfirmDialog.tsx`, `role="alertdialog"`), not `window.confirm`:
    native pop-ups are often blocked inside Reddit's sandboxed iframe and silently answer "no".
  - **Select:** turns on select mode. Tapping a step ticks or unticks it (red border + tick badge in the top-left
    corner; the par flag stays top-right). The header becomes `[Delete N steps] [Cancel]`, and the hint line
    says "Tap the steps you want to delete." Arrows and Run are disabled while picking, so a tap can't
    add a step by accident. Keyboard: Backspace deletes the ticked steps, Esc cancels.
  - Remaining steps keep their order. The trail (item 16) updates from the new plan.
- **Where:** `src/client/screens/PlayScreen.tsx` (`picked` state, `clearAll`, `startSelecting`, `cancelSelecting`,
  `deletePicked`, guards in `addAction`/`run`, keyboard), `src/client/components/Timeline.tsx` (`picked` and
  `actions` props, `dd-slot-picked`/`dd-slot-tick` styles, aria-pressed/label "marked to delete"),
  `src/brand/copy.ts` (`clearAllButton`, `selectStepsButton`, `cancelButton`, `selectStepsHint`, `planCleared`,
  `formatDeleteStepsLabel`; passes the copy guardrail tests: no emoji, no em dash).
- **Tests:** `PlayScreen.remove.test.tsx` (jsdom, real screen): Clear all opens the pop-up (alertdialog, text,
  focus on Keep, plan unchanged, arrows paused), "Yes, clear" → 0 steps and arrows work again; Keep, Esc and
  tapping outside each close it with the plan unchanged; select steps
  2+4, untick 4, tick 3, delete → exactly D L remain, arrows re-enabled; Cancel leaves the plan untouched.
  160/160 pass, typecheck clean, build OK. No server/sim change. Not committed.
- **Not verified:** the look on a 375 × 667 phone. The 44 px header buttons make the timeline header about
  26 px taller, which may push the action pad down on short screens. Check in the preview with a phone-sized window.

### 19. ✅ New feature (team idea): checkpoint, "Safe so far!" and Keep going
- **Idea:** if a short plan runs out without a dinosaur catch, keep that progress and continue from there
  instead of starting over.
- **Problems it also fixes:** a short safe run used to show the red CAUGHT banner ("Out of steps. The helicopter
  left without you.") and counted as *eaten* on the server, so the share card said "eaten N×" with no catch.
- **Decisions (team, 2026-12-02):** a safe partial run **counts as an attempt, not as eaten**. On Keep going,
  Run **replays the whole plan, zipping fast through the played steps**, then normal speed for new ones.
- **Rule (shared, `isSafePartialRun` in `src/shared/sim.ts`):** not escaped, ended `out_of_steps`, fewer than 14
  steps. Using all 14 steps without escaping is still "out of steps" (caught), as before. Server and client
  use the same function, so they can't disagree.
- **How it works:**
  - Result sheet: green "Safe so far!", "3 steps in and nobody saw you.", **[Keep going]** (focused) and Rewind.
  - Keep going: back to planning with the board where the run stopped (ranger and dinos at step N). The
    played steps are tinted green in the timeline (aria ", played"), with the line "Checkpoint saved. Add steps,
    then press Run." New arrows add steps after them.
  - Next Run: the full plan is sent to the server (integrity unchanged: the server re-simulates from step 1);
    the animation zips through steps 1..N at fast speed with no step sounds, then plays new steps at normal
    speed (fast-forward still works).
  - The checkpoint holds only while the plan still starts with those exact moves. It's *derived*, not reset:
    editing, removing or deleting a played step, Clear all, or Rewind drops it, and the board returns to the start.
- **Server:** `recordDailyRunInRedis`: safe partial → `attemptsCount + 1` only (no `catchesCount`, no
  `attemptHistory` entry, so no 🟥 on the share card, and no heatmap entry as before). `synthesizeEphemeralProgress`
  (logged-out / Redis down) matches.
- **Where:** `src/shared/sim.ts`, `src/server/storage.ts`, `src/client/game/playbackController.ts` (`fastThroughStep`
  option, internal `changeSpeed`), `src/client/screens/PlayScreen.tsx` (`checkpointMoves`, derived
  `checkpointSteps`/`checkpointState`, `keepGoing`), `src/client/components/ResultSheet.tsx` (safe branch,
  `onKeepGoing`), `src/client/components/Timeline.tsx` (`playedThrough`), `src/brand/copy.ts`.
- **Tests (all new, all pass):** sim: `isSafePartialRun` true/false cases incl. 14-step out-of-steps; server: a
  safe run → attempts 1, catches 0, no history; a later catch → attempts 2, catches 1; controller: with
  `fastThroughStep: 3`, steps 1–3 take 3 fast steps and step 4 runs at normal speed (first test of the rAF
  controller itself); play screen: Run 3 safe steps → "Safe so far!" → Keep going → 3 played steps, 4th added
  unplayed, removing a played step drops the checkpoint. 164/164 pass, typecheck clean, build OK; server
  scenarios unchanged. Not committed.
- **Trade-off to watch:** players can now advance a few steps at a time. It doesn't change the leaderboard
  (rank is still the escape's step count, verified on the server), but it softens the "commit to a whole plan"
  tension. The ghost preview already shows dino positions per step, so no new information is revealed.
- **Not verified:** look and feel in a browser (the zip speed, the green "played" tint on phone).

---

## Open decisions — settled by PRD.md (2026-12-01)

The team chose to follow PRD.md for every open decision.

| Decision | PRD basis | Outcome |
|---|---|---|
| Daily auto-post cron (Step 4, N8) | N8: "submit via a **public demo post**"; judge persona "opens **the** demo post"; no requirement for automatic posts; M7 freeze (Dec 7) is bug fixes only. | **Turned off.** `scheduler` block removed from `devvit.json`. The `/internal/scheduler/daily-post` endpoint and its test stay, so it can be switched back on after judging by re-adding the 8-line block. The date-free post title (item 10) stays: it's still correct for the one demo post. |
| Fair archive (Step 3) | R24 / US9 (P0): judges can try other parks. | **Deferred** until after judging (already done). |
| Overwrite a user's custom flair (Step 2, item 5) | Not in the PRD (R23 is the in-game streak badge, not Reddit flair). Nothing requires or forbids it. | **No change:** flair is set at most once per day and fails quietly. Revisit after judging. |
| Follow-up c (rollover by park number) | No PRD requirement affected. | **Left open**, no live impact. |
| Manual `devvit playtest` | Judge persona: "no bugs"; N6: no console errors in the submitted build. | **Required** before submitting. |
| Merge to `main` + push | Acceptance: "Devpost submission complete: **repo link**…". | **Required** before submitting. |

**Heads-up from the PRD check:** the acceptance criterion "the demo post has real play data (heatmap and
leaderboard not empty) before judging" conflicts with the per-day design. `lb:{day}` / `heat:{day}` start
empty at every 00:00 UTC, so data played on Dec 7 (risk table: "team and friends play the demo post on Day 7")
is gone by the time judges open the post on a later day. No code change made. Options: the team plays the demo
post once each day of the judging window, or the team decides to show the most recent non-empty day when
today's board is empty.

---

## Verified OK (no action needed)
- Shared sim is deterministic; server re-simulation matches client; 14-day rotation escapes at par daily.
- Anti-tamper: 15 moves, forbidden keys (`score` etc.), `__proto__`, bad actions, non-integer/unknown
  park numbers, non-boolean `isPractice`, array bodies and broken JSON all correctly rejected (400/404).
- Idle canvas loop is capped at ~30 fps and stops when the tab is hidden.

## Not verified
- `devvit playtest` (needs Reddit login): real Reddit/Redis APIs and real browser UI were not exercised.
- No full accessibility audit.

---

## 2026-12-03 — Park guide and planning controls — ✅ DONE

- Added a **Park guide** button and modal explaining Big Rex, Dot, rocks, ferns, twigs, the backpack,
  helipad and ranger start. Guide illustrations reuse the board's Canvas sprite functions; the fern
  sway and twig alert ring animate and respect reduced-motion preferences.
- Removed the separate overlapping-vision explanation and the board's overlapping-dino count badge
  and extra outline. Each dinosaur's normal vision pattern remains visible.
- Renamed the in-place action from **Hide** to **Hide/Wait** in the action pad, timeline labels,
  tutorial, feedback and player-facing documentation. Clarified that waiting only hides the ranger
  when standing on a fern.
- Reworked the tutorial to explain the objective, hazards and editing flow more directly.
- Added **Delete last**, using the same removal behavior as Backspace; selecting a timeline move still
  offers removal of that selected step. Delete last, Select and Clear all now have stronger,
  color-coded styling and 44 px tap targets.
- In multi-delete mode, selected moves are highlighted on their corresponding board positions.
- Updated the README and Devpost/PRD action descriptions.

**Validation:** `npm run typecheck` passed. Focused Park guide, renderer and PlayScreen tests passed.
The production build was not rerun because an existing Devvit `vite build --watch` process held the
build lock; restart the playtest and verify the updated UI in the live client.

**Setup note:** Devvit initialization also changed the package/app slug to `dino-dash-dev-fase` and
added a local test-subreddit setting. Confirm these account-specific settings are intended for the
shared branch before merging.
