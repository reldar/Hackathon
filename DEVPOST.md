# Dino Dash: Devpost Submission Write-Up

**Tagline:** Plan it. Run it. Don't get eaten.

**One-liner:** Dino Dash is a daily stealth puzzle where you plan a 14-step escape from a dinosaur park, press Run, and watch it work, or watch yourself get eaten.

**Originality Statement:** Dino Dash is a **new, original daily game** designed and built from scratch for Reddit's Game of the Day Hackathon on Devvit Web. All game mechanics, park layouts, Sticker Park vector art, procedural audio synthesis, and community features were created specifically for this hackathon (never ported from an existing game).

---

## How Dino Dash Addresses All Four Judging Criteria

### 1. Delightful UX

- **5-second onboarding with one Start button:** Opening the Interactive Post shows today's park number, the reusable Sticker Park scene, and a single Escape Orange **Start** button in the phone thumb zone. There is no forced tutorial modal.
- **Learn by tapping:** On the board screen, a single inline hint (`Grab the backpack, reach the H. Tap arrows to plan.`) fades away permanently after the first tap. Dinosaur vision cones and patrol routes are always drawn so every rule is readable at a glance.
- **Ghost step previews without spoilers:** Tapping any filled slot on the 14-slot timeline previews ghost sprites (40% opacity, dashed outline) and vision cones at that step, without flashing caught warnings during planning so pressing **Run** keeps its suspense.
- **Phone-first 375 px layout:** Designed for mobile Redditors first (verified at 375x667 and 390x844 with zero clipped controls). All tap targets are at least 44x44 px, primary controls sit in the bottom 40% thumb zone, and **Rewind** keeps your full plan intact so tweaking one bad step takes two seconds.
- **Tactile Sticker Park craft and procedural sound:** Flat vector sprites with 2 px `#10291F` outlines, hard unblurred sticker shadows, a 400 ms 4-phase step animation, and 13 procedural Web Audio API sound effects (0 KB audio assets, rising wooden "tok" pitch per timeline slot, cartoon chomp on catch, helicopter escape jingle).

### 2. Polish

- **Single shared simulation (`src/shared/sim.ts`):** Pure, zero-DOM TypeScript module shared verbatim by client and server. Both sides execute the exact same 5-stage step resolution (player action, twig alert within Manhattan distance 2, dinosaur patrol movement, caught check with rock line-of-sight occlusion, backpack + helipad escape check).
- **Twig-aware BFS level solver (`scripts/solver.ts`):** Every shipped park is verified by a breadth-first search running `sim.ts` directly to prove solvability within 14 steps and confirm exact minimum `par`.
- **Anti-tamper server verification:** `POST /api/run` accepts only the move list (`<= 14` actions), `parkNumber`, and `isPractice`. Any client-claimed `score`, `steps`, `escaped`, `rank`, or unknown field is rejected (`TAMPERED_PAYLOAD`), and the server computes the authoritative outcome itself.
- **Accessibility and color independence:** Built on WCAG 2.2 AA/AAA approved color pairs (`BRANDGUIDELINE.md` §5.6) with grayscale-safe visual patterns: diagonally hatched cones for Big Rex, dot-grid rings for Dot, leaf glyphs on ferns, sound marks on twigs, `prefers-reduced-motion` support, and full desktop keyboard controls.
- **Devvit-compliant asset budget:** Zero external CDN requests at runtime. Lilita One (400) and Nunito (600, 800) are self-hosted as Latin-subset WOFF2 files totaling 42.7 KB combined.

### 3. Reddit-y (Community-Minded)

- **One shared daily park for the thread:** Every ranger in the subreddit solves the exact same 8x8 park each UTC day, creating shared inside jokes around the same tricky twig or patrol timing.
- **"Eaten here" community heatmap:** Unlocked only after your first daily run (and off by default while planning so it never spoils safe tiles), this 5-bin colorblind-safe overlay shows where the community got caught today, complete with solid count chips (`99+` cap), bite-mark icons on the top 3 tiles, and a highlight ring around your own catch tiles.
- **Daily leaderboard with Snoovatars:** Displays `Today's best escapes` (top 10 plus a pinned `You` row with competition tie ranking) using Reddit Snoovatars fetched through the Devvit API, with a calm offline toast fallback if network calls fail.
- **Spoiler-free two-line comment sharing:** One tap posts a server-verified summary to the thread (with automatic copy-to-clipboard fallback if comments are restricted), showing step count, catches, par, and streak with zero route spoilers:

```text
🦖 Dino Dash #014 · 11 steps · eaten 3×
🟥🟥🟥🟩 · par 11 · 🦶 5
```

- **Daily streaks and zero meta-Reddit gimmicks:** Tracks consecutive UTC days played (`streak:{user}`) while keeping the game world genuine, deadpan, and focused on the puzzle itself.

### 4. Daily Content

- **Deterministic UTC rotation with weekly escalation:** Seven solver-verified parks (`Park #001` through `Park #007`) rotate cleanly by UTC day, scaling from Monday's Par 9 introduction (`Big Rex` + fern) through midweek raptors (`Dot`) and twig lures up to Saturday and Sunday Par 13 multi-dinosaur puzzles.
- **Weekday color moods:** Monday through Sunday shift the outer app frame through seven warm-to-dusk background tints via a single CSS variable while keeping the 8x8 park board strictly daytime for fairness and readability.
- **Offline-capable Practice / Archive mode:** Players and judges can open `Practice older parks` from the start screen to sample all 7 parks right away without waiting for tomorrow's UTC rollover and without affecting today's daily leaderboard or heatmap.

---

## Inspiration

We wanted a daily Reddit puzzle built around **funny failure**. Most daily games end in quiet frustration when you miss a guess. In Dino Dash, committing a 14-step escape plan and watching your ranger walk straight into a T-Rex's vision cone (or accidentally snap a twig that turns two dinosaurs around) turns losing into a quick laugh that makes you hit **Rewind** and tell the thread where you got eaten.

## What it does

Dino Dash runs directly inside a Reddit Interactive Post. Each day presents a shared 8x8 dinosaur park. You queue up to 14 steps (`U`, `D`, `L`, `R`, or **Hide/Wait**) on a visual timeline, tap slots to inspect ghost previews of future patrol positions, and press **Run**.

During playback, each 400 ms step resolves in strict deterministic order: your ranger moves or hides on a fern, twigs alert dinosaurs within Manhattan distance 2, dinosaurs advance along fixed patrols, and the board checks for catches or a backpack-plus-helipad escape. After your first run, you can toggle the community **"Eaten here" heatmap**, compare your step count on the **Snoovatar leaderboard**, post a spoiler-free two-line result comment to the thread, or practice any of the 7 archived parks.

## How we built it

- **Platform:** Devvit Web `0.15.6` Interactive Post (`tall` height) with Redis persistence and `SUBMIT_COMMENT` user permission.
- **Frontend:** React 19, TypeScript 5.9, Vite 8, and a custom Canvas 2D Sticker Park vector renderer driven by centralized design tokens (`src/brand/tokens.css`, `src/brand/tokens.ts`) and self-hosted WOFF2 fonts (42.7 KB total).
- **Game Engine and Verification:** Pure deterministic simulation (`src/shared/sim.ts`) shared between browser and server, backed by unit tests in Vitest and a twig-aware BFS level solver (`scripts/solver.ts`) that validates every park's exact par inside `npm test`.
- **Backend and Storage:** Hono API server (`src/server/app.ts`, `storage.ts`) enforcing move-only payload validation and server re-simulation, storing daily state in four clean Redis keys (`lb:{day}`, `heat:{day}`, `best:{day}:{user}`, `streak:{user}`).
- **Audio:** Procedural Web Audio API synth (`src/client/audio/synth.ts`) generating all 13 sound effects in code with 0 KB of bundled audio files.

## Challenges we ran into

- **Fitting a full puzzle board, 14-slot timeline, and 44 px touch pad on a 375x667 phone screen:** We solved this with ordered responsive height fallbacks (fading the hint after tap one, collapsing the action pad to a single row on short screens, and clamping tile size between 40 px and 64 px) so every control stays reachable without clipping.
- **Keeping ghost previews and heatmaps fair:** Early prototypes risked turning ghost previews or community heatmaps into answer keys. Locking strict puzzle rules (ghost previews never highlight catches; the heatmap stays locked until after your first daily run and defaults to off while planning) preserved the tension of pressing **Run**.
- **Verifying twig-aware shortest paths:** Because stepping on a twig changes dinosaur facing without moving the dinosaur off its patrol tile, a naive solver could miscalculate par. Running our BFS directly against `sim.ts` guaranteed exact par counts with zero duplicated rule logic.
- **Anti-tamper scoring on a fast interactive client:** Ensuring clients can play instantaneously while keeping leaderboards honest meant running the same `sim.ts` module on both client and Hono server, rejecting any payload that includes client-claimed scores or win flags.

## Accomplishments that we're proud of

- **Zero external runtime dependencies or CDNs:** Self-hosted 42.7 KB fonts, pure vector Canvas/SVG art, and 0 KB procedural Web Audio keep first load fast and compliant with Devvit Rules.
- **Distinct visual identity ("Sticker Park"):** Every screen follows a strict flat-vector design system with WCAG 2.2 checked contrast pairs, grayscale-safe vision patterns, and deadpan park-ranger microcopy.
- **Complete vertical slice of solo + social play:** Deterministic daily puzzles, solver-verified difficulty progression, anti-tamper server scoring, Snoovatar leaderboards, community heatmaps, and spoiler-free comment sharing all work together inside one Interactive Post.

## What we learned

- Designing for a 375 px phone screen first makes desktop layout straightforward, whereas shrinking a desktop board down to mobile always breaks thumb reach.
- Sharing a single pure TypeScript simulation file between the browser renderer, the BFS level validator, and the Hono server eliminates entire classes of client/server desync bugs.
- Procedural Web Audio synthesis gives mobile web games responsive, tactile feedback without adding audio downloads or licensing overhead.

## What's next for Dino Dash

- **New dinosaur types:** Adding a charging Triceratops (arrowhead lane cue) and a rock-ignoring Pterodactyl (ground shadow + dashed cone) for higher-difficulty weekend parks.
- **Community Park Designer:** Letting rangers build 8x8 parks in-post, auto-verify solvability and par with the BFS solver, and submit winning parks for future daily rotations.
- **Subreddit user flair milestones:** Automatically awarding ranger streak flairs on milestone days inside participating communities.

---

## Submission Links Checklist (Fill Before Final Devpost Submit)

- [ ] **Devvit App Page:** `https://developers.reddit.com/apps/dino-dash`
- [ ] **Public Test Subreddit (< 200 members):** `https://www.reddit.com/r/<TEST_SUBREDDIT_NAME>/`
- [ ] **Live Demo Interactive Post URL:** `https://www.reddit.com/r/<TEST_SUBREDDIT_NAME>/comments/<POST_ID>/`
- [ ] **Public GitHub Repository URL:** `https://github.com/<ORG_OR_USER>/<REPO_NAME>` (includes root `README.md`)
- [ ] **Demo Video (< 1 min, YouTube or Vimeo):** `https://youtu.be/<VIDEO_ID>`
- [ ] **Hackathon Gate Confirmed:** App is uploaded privately on Devvit (`npm run upload:private`) and **NOT** submitted to Public App Review during judging.
