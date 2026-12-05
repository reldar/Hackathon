# Twig & Fang

Twig & Fang is a daily stealth puzzle where you plan a 14-step escape from a dinosaur park, press Run, and watch it work, or watch yourself get eaten.

**Plan it. Run it. Don't get eaten.**

Built on **Devvit Web** as a Reddit Interactive Post for Reddit's Game of the Day Hackathon.

## How Today's Park Works

Every UTC day loads the same 8x8 **Park** for every ranger. You do not steer in real time. Instead, you build a complete **Plan** on a 14-slot **Timeline**, preview future positions by tapping slots, then press **Run** to watch the whole escape play out.

- **Goal:** Pick up the **Backpack**, then finish on the **Helipad** (`H`) within 14 steps. Reaching the helipad without the backpack does not escape.
- **Timeline & Planned Path:** Up to 14 steps (`U`, `D`, `L`, `R`, or **Hide/Wait**). As you plan, a numbered dashed trail traces your ranger's path on the board. Tapping a filled slot previews ghost positions (40% opacity, dashed outline) and dinosaur vision cones at that step without giving away caught warnings.
- **Checkpoints ("Safe so far"):** If a short plan (fewer than 14 steps) finishes with no catch and no escape, you can **Keep going** from that checkpoint and continue planning from where you stopped.
- **Rewind:** Getting caught never clears your work. Pressing **Rewind** keeps your plan in place so you can tweak one or two steps and try again right away.
- **Par:** Every park has an exact solver-verified **Par** (minimum steps needed to escape).

### Park Tiles and Dinosaurs

| Element | Rule |
|---|---|
| **Big Rex** (T-Rex) | Walks a fixed **Patrol**. Sees a 2-tile forward **Vision cone** (4 tiles: 1 ahead, plus 3 across at depth 2), drawn with a diagonal hatch pattern. |
| **Dot** (Raptor) | Walks a fixed **Patrol** loop. Sees a 1-tile 8-direction **Vision cone** ring around its tile, drawn with a dot-grid pattern. |
| **Fern** | Using **Hide/Wait** while standing on a fern keeps you unseen even inside a vision cone. Waiting on bare ground does not hide you. |
| **Twig** | Stepping onto a twig snaps it and alerts any dinosaur within Manhattan distance 2, turning them to face the twig for that step without leaving their patrol tile. |
| **Rock** | Impassable obstacle that blocks movement and blocks dinosaur line of sight. |
| **Backpack** | Required pickup before the helipad opens. |
| **Helipad** | Exit tile once you carry the backpack. |

### Exact Step Resolution Order

Client and server execute the exact same pure simulation module (`src/shared/sim.ts`). Every step resolves in this fixed order:

1. **Player action:** Move one orthogonal tile (`U`, `D`, `L`, `R`) or **Hide/Wait** in place. Moves into rocks or outside the 8x8 grid are rejected.
2. **Twig noise:** If you stepped onto a twig, dinosaurs within Manhattan distance 2 turn to face that twig for this step without leaving their patrol tile.
3. **Dinosaur movement:** Non-alerted dinosaurs advance one tile along their fixed patrol.
4. **Caught check:** You are **Caught** if you share a tile with a dinosaur, swap tiles head-on with a dinosaur on the same step, or stand inside an unblocked vision cone while not hidden on a fern.
5. **Escape check:** You **Escaped** if you carry the backpack and stand on the helipad within 14 steps.

## Community and Reddit-Native Features

- **Shared daily UTC park & Sunday Safari:** Every UTC day (`Park #001` starting `2026-11-30`) serves a unique validated daily park from the bundled daily bank (`src/server/bank/bank-v1.json`) with rising weekday difficulty and outer-frame color moods while the 8x8 board stays daytime. Every second Sunday (`2026-12-06` onward) is a **Sunday Safari** event with an extra-hard park and `2x` points.
- **"Eaten here" community heatmap:** Unlocked after your first daily run and kept off by default while planning so it never spoils safe tiles. Shows where other rangers got caught today using a 5-bin colorblind-safe ramp, solid count chips (`99+` cap), bite-mark icons on the top 3 tiles, and a ring marking your own catch tiles.
- **Daily leaderboard:** `Today's best escapes` displays the top 10 rangers plus a pinned `You` row, competition ranking (same steps share rank, earlier finish breaks ties), and Reddit Snoovatars via the Devvit API with a clean drawn fallback.
- **Spoiler-free share card:** One tap posts a server-verified two-line summary to the post comments (with automatic copy-to-clipboard fallback if commenting is restricted). Zero moves, coordinates, or routes appear in the output:

```text
🦖 Twig & Fang #014 · 11 steps · eaten 3×
🟥🟥🟥🟩 · par 11 · 🦶 5
```

- **Daily streaks:** Tracks consecutive UTC days with a completed daily run.
- **Tutorial & practice mode:** Daily mode shows today's single shared park only (past and future daily parks are locked server-side). All 7 hand-made tutorial parks (`Tutorial #001` through `Tutorial #007`, Easy to Hard) are playable anytime offline without writing to today's leaderboard or heatmap.

## Controls

### Mobile and Touch (375 px phone-first)

- Tap the directional action pad (`Up`, `Down`, `Left`, `Right`, `Hide/Wait`, `Undo`) in the lower thumb zone to append or undo steps. Every tap target is at least 44x44 px.
- Tap any slot on the 14-slot timeline to inspect its ghost preview, replace the action, or remove that step.
- Use **Select** to mark multiple steps and delete them together, or **Clear all** (with an in-game confirmation dialog) to reset the plan.
- Tap **Run** to execute the plan, fast-forward during playback, and **Rewind** after a run to edit without losing your plan.

### Desktop Keyboard

| Key | Action |
|---|---|
| `Enter` / `Space` (home screen) | **Start** today's park |
| `ArrowUp` / `ArrowDown` / `ArrowLeft` / `ArrowRight` or `W` / `A` / `S` / `D` | Add directional step, navigate steps in **Select** mode (with live board preview), or switch buttons in **Clear all** |
| `H` or `Space` | Add **Hide/Wait** step (or toggle step in **Select** mode) |
| `Enter` | **Run** plan, toggle step in **Select** mode, or confirm focused dialog button |
| `Backspace` | **Undo** last step (or delete marked steps in **Select** mode) |
| `Shift + Delete` / `Shift + Backspace` | Open **Clear all** confirmation |
| `Shift + /` (`?`) | Toggle **Select** mode |
| `Esc` | Close modal/dialog, exit **Select** mode, clear preview, or go **Back** |

## Architecture

Twig & Fang runs on **Devvit Web 0.15.6** as a tall Interactive Post (`devvit.json`) with zero external runtime CDN requests.

- **Client (`src/client/`):** React 19 + TypeScript + Vite 8.
  - **Sticker Park renderer (`src/client/renderer/boardRenderer.ts`, `sprites.ts`):** Canvas 2D flat-vector renderer using design tokens from `src/brand/tokens.ts`, 2 px scaled `#10291F` outlines, grayscale-safe vision patterns (hatch for Big Rex, dots for Dot), ghost preview layer, and heatmap overlay.
  - **Playback choreography (`src/client/game/playbackController.ts`):** 400 ms 4-phase step loop synced strictly to `sim.ts` trace data (`0-160 ms` player, `160-220 ms` twig alert, `220-360 ms` dino patrol, `360-400 ms` caught/escaped check), with fast-forward and `prefers-reduced-motion` support.
  - **Procedural audio (`src/client/audio/synth.ts`):** Web Audio API synthesizer generating all 13 sound effects in code (0 KB bundled audio files, master gain capped at 0.35, mute toggle persisted locally).
  - **Self-hosted typography (`public/fonts/`):** Latin-subset WOFF2 files for Lilita One (400) and Nunito (600, 800) totaling 42.7 KB combined.
- **Shared (`src/shared/`):** Zero-DOM TypeScript shared by client and server (`sim.ts`, `solver.ts`, `daily.ts`, `scoring.ts`, `types.ts`, `shareFormat.ts`, `generator/`, and `levels/park-001.json` through `park-007.json`).
- **Server (`src/server/`):** Hono HTTP app (`app.ts`, `storage.ts`, `levels.ts`, `bank/`) handling:
  - `GET /api/daily` (today's UTC park from the daily bank, player progress, and daily player count; past and future daily `?park=` queries return `404` in daily-bank mode)
  - `POST /api/run` (anti-tamper verification: accepts only `moves`, `parkNumber`, and `isPractice`; rejects any client-claimed `score`, `steps`, `escaped`, `rank`, or unknown fields with `TAMPERED_PAYLOAD`, then re-runs `sim.ts` on the server; returns `409 DAY_CHANGED` if a daily run crosses UTC midnight)
  - `GET /api/leaderboard` (top 10 + pinned current ranger + cached Snoovatars)
  - `GET /api/heatmap` (community catch counts per tile)
  - `POST /api/share-comment` (formats server-verified progress and posts once per day to the Reddit thread via `SUBMIT_COMMENT`, returning fallback copy text on failure or repeat)
  - Devvit internal hooks: `POST /internal/menu/post-create`, `POST /internal/triggers/on-app-install`, and `POST /internal/scheduler/daily-post` (`0 0 * * *` UTC cron)
- **Redis key schema (`src/shared/types.ts`, `src/server/storage.ts`):**
  - Daily run recording uses optimistic `WATCH`/`MULTI`/`EXEC` transactions with retry and an 8-day TTL on per-day keys.
  - `lb:{day}`: Sorted set with composite score `steps + completedAtMs / 1e15` so fewer steps rank higher and ties break by earliest finish.
  - `heat:{day}`: Hash mapping `"x,y"` tile coordinates to catch counts (counted once per ranger per tile per day).
  - `best:{day}:{user}`: JSON record of the ranger's daily attempts, best steps, catch tiles, and escape status.
  - `avatars:{day}`: Hash caching Snoovatar URLs on escape.
  - `shared:{day}:{user}` / `flair:{day}:{user}`: Daily idempotency markers for share comments and escape flair.
  - `streak:{user}`: JSON record of consecutive UTC days played and last completed day key.
  - `pts:{user}`: Cumulative Ranger Points awarded on verified daily escapes (`2x` on bi-weekly **Sunday Safari** events).
- **BFS Level Solver & Park Generator (`src/shared/solver.ts`, `src/shared/generator/`, `scripts/`):** Twig-aware breadth-first search over `(playerPos, hasBackpack, stepIndex)` calling `sim.ts` directly to verify solvability within 14 steps and exact `par`, plus a deterministic procedural generator (`npm run generate-parks`, `npm run preview-parks`, `npm run validate-levels`).

### Project Structure

```text
assets/
  brand/          Dash Print mark and horizontal logo lockup SVGs
  icons/          Custom 24x24 game icons (hide, bite mark, footprint trail)
  social/         Devpost thumbnail, social card, and video title/end cards (SVG + PNG)
  splash/         Framed Morning Mist Sticker Park splash scene SVG
public/
  fonts/          Self-hosted subsetted WOFF2 fonts (Lilita One 400, Nunito 600 & 800)
scripts/
  generate-parks.ts   Procedural daily park bank generator
  preview-parks.ts    ASCII preview tool for generated parks
  solver.ts           CLI wrapper for src/shared/solver.ts
  validate-levels.ts  CLI validator for all shipped park JSON files
src/
  brand/          Design tokens (tokens.css, tokens.ts), fonts.css, and copy bank (copy.ts)
  client/         React 19 screens, components (ActionPad, Timeline, ConfirmDialog, ParkGuideModal, HowToPlayModal, ConfettiOverlay, SplashParkScene, ResultSheet, LeaderboardSheet), Canvas 2D renderer, playback, audio synth, theme
  server/         Hono routes, anti-tamper gate, Redis storage, daily bank & UTC park resolver
  shared/         Pure sim.ts engine, solver, daily calendar, scoring, procedural generator, share formatter, and parks #001-#007
```

## Local Development and Deployment

### Prerequisites

- Node.js `>= 20.19.0`
- A Reddit developer account for Devvit playtest and upload

### Install and Verify Locally

```bash
npm install
npm run typecheck
npm test
npm run validate-levels -- --require-levels
npm run build
```

### Run on Devvit Playtest and Private Upload

```bash
npx devvit login
npm run dev
```

To upload a private build for hackathon judging:

```bash
npm run upload:private
```

> **Hackathon judging note:** Do **not** submit Twig & Fang to Public App Review during judging. Keep the app uploaded privately on Devvit and demo it via a live Interactive Post in a public test subreddit (under 200 members recommended) so judges can play immediately.

## Credits and Licensing

- **Project license:** BSD-3-Clause (see [LICENSE](LICENSE) and `package.json`).
- **Third-party assets and original art log:** See [CREDITS.md](CREDITS.md) for full attribution of Lilita One (SIL OFL 1.1), Nunito (SIL OFL 1.1), Lucide Icons (ISC), and all project-authored and AI-assisted assets.
