# Twig & Fang: Devpost Submission Write-Up

**Tagline:** Plan it. Run it. Don't get eaten.

**One-liner:** Twig & Fang is a daily stealth puzzle where you plan a 14-step escape from a dinosaur park, press Run, and watch it work, or watch yourself get eaten.

**Originality Statement:** Twig & Fang is a **new, original daily game** designed and built from scratch for Reddit's Game of the Day Hackathon on Devvit Web. All game mechanics, park layouts, procedural park generation, Sticker Park vector art, procedural audio synthesis, and community features were created specifically for this hackathon (never ported from an existing game).

---

## How Twig & Fang Addresses All Four Judging Criteria

### 1. Delightful UX

- **5-second onboarding with one Start button:** Opening the Interactive Post shows today's park number, the framed Sticker Park diorama scene, and a single Escape Orange **Start** button in the phone thumb zone. There is no forced tutorial modal.
- **Learn by tapping:** On the board screen, a single inline hint (`Grab the backpack, reach the H. Tap arrows to plan.`) fades away permanently after the first tap. Dinosaur vision cones and patrol routes are always drawn so every rule is readable at a glance.
- **Ghost step previews without spoilers:** As you build a plan, a numbered dashed trail traces your ranger's path on the board. Tapping any filled slot on the 14-slot timeline previews ghost sprites (40% opacity, dashed outline) and vision cones at that step, without flashing caught warnings during planning so pressing **Run** keeps its suspense.
- **Checkpoints, Select mode, and instant Rewind:** If a short plan (fewer than 14 steps) finishes safely without escaping, **Safe so far** lets you **Keep going** from that checkpoint. **Rewind** keeps your plan intact after a catch so tweaking one bad step takes two seconds, while **Select** mode and a confirmed **Clear all** dialog handle multi-step edits cleanly.
- **Phone-first 375 px layout and desktop shortcuts:** Designed for mobile Redditors first (verified at 375x667 and 390x844 with zero clipped controls). All tap targets are at least 44x44 px and primary controls sit in the bottom 40% thumb zone. Desktop players get full WASD/Arrow, Space/H, Backspace, Select, and Enter controls.
- **Tactile Sticker Park craft, 3D confetti, and procedural sound:** Flat vector sprites with 2 px `#10291F` outlines, hard unblurred sticker shadows, a 400 ms 4-phase step animation, realistic 3D tumbling paper confetti with twin side cannons on escape, and 13 procedural Web Audio API sound effects (0 KB audio assets, rising wooden "tok" pitch per slot, cartoon chomp on catch, and an instant brass/chime victory fanfare with a Par sparkle).

### 2. Polish

- **Single shared simulation (`src/shared/sim.ts`):** Pure, zero-DOM TypeScript module shared verbatim by client and server. Both sides execute the exact same 5-stage step resolution (player action, twig alert within Manhattan distance 2, dinosaur patrol movement, caught check with rock line-of-sight occlusion, backpack + helipad escape check).
- **Twig-aware BFS level solver (`src/shared/solver.ts`):** Every hand-made tutorial park and every one of the 90 generated daily parks is verified by breadth-first search running `sim.ts` directly (196 passing Vitest tests) to prove solvability within 14 steps and confirm exact minimum `par`.
- **Anti-tamper server verification:** `POST /api/run` accepts only the move list (`<= 14` actions), `parkNumber`, and `isPractice`. Any client-claimed `score`, `steps`, `escaped`, `rank`, or unknown field is rejected (`TAMPERED_PAYLOAD`), and the server computes the authoritative outcome, Ranger Points, and streak updates itself.
- **Accessibility and color independence:** Built on WCAG 2.2 AA/AAA approved color pairs (`BRANDGUIDELINE.md` §5.6) with grayscale-safe visual patterns: diagonally hatched cones for Big Rex, dot-grid rings for Dot, leaf glyphs on ferns, sound marks on twigs, `prefers-reduced-motion` support, and visible 3 px keyboard focus rings.
- **Devvit-compliant asset budget:** Zero external CDN requests at runtime. Lilita One (400) and Nunito (600, 800) are self-hosted as Latin-subset WOFF2 files totaling 42.7 KB combined, and the entire gzipped client bundle stays under 172 KB (0 KB audio assets).

### 3. Reddit-y (Community-Minded)

- **One shared daily park for the thread:** Every ranger in the subreddit solves the exact same 8x8 park each UTC day, creating shared inside jokes around the same tricky twig or patrol timing. Past and future daily parks are locked server-side (`404`) so the whole community stays synchronized on today's puzzle.
- **"Eaten here" community heatmap:** Unlocked only after your first daily run (and off by default while planning so it never spoils safe tiles), this 5-bin colorblind-safe overlay shows where the community got caught today, complete with solid count chips (`99+` cap), bite-mark icons on the top 3 tiles, and a highlight ring around your own catch tiles.
- **Daily leaderboard with Snoovatars:** Displays `Today's best escapes` (top 10 plus a pinned `You` row with competition tie ranking) using Reddit Snoovatars fetched through the Devvit API, with a calm offline toast fallback if network calls fail.
- **Spoiler-free two-line comment sharing:** One tap posts a server-verified summary to the thread (with automatic copy-to-clipboard fallback if comments are restricted), showing step count, catches, par, and streak with zero route spoilers:

```text
🦖 Twig & Fang #014 · 11 steps · eaten 3×
🟥🟥🟥🟩 · par 11 · 🦶 5
```

- **Daily streaks, Ranger Points, and Sunday Safari flair:** Tracks consecutive UTC days played (`streak:{user}`), awards authoritative Ranger Points (`pts:{user}`) with a **`2x` Sunday Safari multiplier**, and grants subreddit flair (`Escaped Park #NNN` or `Escaped Sunday Safari #NNN`) while keeping the game world genuine, deadpan, and free of meta-Reddit gimmicks.

### 4. Daily Content

- **Automated 90-day server-only daily park bank:** A deterministic procedural generator (`src/shared/generator/`, seeded with a secret `TWIG_AND_FANG_SEED_SALT` and canonical 8-symmetry layout deduplication) produces a validated 90-day bank (`src/server/bank/bank-v1.json`, `2026-11-30` through `2027-02-27`) that never ships to the browser bundle, paired with a midnight UTC `daily-post` scheduler (`0 0 * * *`) in `devvit.json`.
- **Weekly escalation and bi-weekly Sunday Safari:** Weekday parks climb from Monday Easy to Friday Medium, weekends turn up the heat to Hard, and every second Sunday (`2026-12-06` onward) triggers **Sunday Safari**: an extra-hard event park awarding double Ranger Points on escape. Outer-frame color moods shift across the week while the 8x8 park board stays daytime for fairness and readability.
- **Offline Tutorial & practice parks:** Players and judges can open **Tutorial & practice** from the start screen to play all 7 hand-made progressive parks (`Tutorial #001` through `Tutorial #007`, Easy to Hard) anytime offline without waiting for UTC rollover and without affecting today's leaderboard or heatmap.

---

## Inspiration

We wanted a daily Reddit puzzle built around **funny failure**. Most daily games end in quiet frustration when you miss a guess. In Twig & Fang, committing a 14-step escape plan and watching your ranger walk straight into a T-Rex's vision cone (or accidentally snap a twig that turns two dinosaurs around) turns losing into a quick laugh that makes you hit **Rewind** and tell the thread where you got eaten.

## What it does

Twig & Fang runs directly inside a Reddit Interactive Post. Each UTC day presents a single shared 8x8 dinosaur park from the server-side daily bank. You queue up to 14 steps (`U`, `D`, `L`, `R`, or **Hide/Wait**) on a visual timeline, tap slots to inspect ghost previews of future patrol positions, and press **Run**.

During playback, each 400 ms step resolves in strict deterministic order: your ranger moves or hides on a fern, twigs alert dinosaurs within Manhattan distance 2, dinosaurs advance along fixed patrols, and the board checks for catches or a backpack-plus-helipad escape. Short safe plans pause at a **Safe so far** checkpoint so you can keep planning from where you stopped. After your first daily run, you can toggle the community **"Eaten here" heatmap**, compare your step count on the **Snoovatar leaderboard**, earn **Ranger Points** (`2x` on bi-weekly **Sunday Safari** events), post a spoiler-free two-line result comment to the thread, or practice the 7 offline tutorial parks.

## How we built it

- **Platform:** Devvit Web `0.15.6` Interactive Post (`tall` height) with Redis persistence, `SUBMIT_COMMENT` user permission, and a `0 0 * * *` UTC `daily-post` scheduler.
- **Frontend:** React 19, TypeScript 5.9, Vite 8, and a custom Canvas 2D Sticker Park vector renderer + 3D confetti overlay driven by centralized design tokens (`src/brand/tokens.css`, `src/brand/tokens.ts`) and self-hosted WOFF2 fonts (42.7 KB total).
- **Game Engine, Solver, and Generator:** Pure deterministic simulation (`src/shared/sim.ts`) shared between browser and server, backed by a twig-aware BFS solver (`src/shared/solver.ts`), a deterministic procedural park generator (`src/shared/generator/`), and 196 Vitest tests verifying every tutorial park and every one of the 90 daily bank parks.
- **Backend and Storage:** Hono API server (`src/server/app.ts`, `storage.ts`, `levels.ts`, `bank/bank-v1.json`) enforcing move-only payload validation, today-only daily park access, and server re-simulation across optimistic Redis transactions (`lb:{day}`, `heat:{day}`, `best:{day}:{user}`, `avatars:{day}`, `shared:{day}:{user}`, `flair:{day}:{user}`, `streak:{user}`, `pts:{user}`).
- **Audio:** Procedural Web Audio API synth (`src/client/audio/synth.ts`) generating all 13 sound effects in code with 0 KB of bundled audio files and master gain capped at 0.35.

## Challenges we ran into

- **Fitting a full puzzle board, 14-slot timeline, and 44 px touch pad on a 375x667 phone screen:** We solved this with ordered responsive height fallbacks (fading the hint after tap one, collapsing the action pad to a single row on short screens, and clamping tile size between 40 px and 64 px) so every control stays reachable without clipping.
- **Guaranteeing every procedurally generated daily park is genuinely fun and solvable:** Random grids either allow trivial straight-line dashes or have zero solutions. Running our exact twig-aware BFS solver (`src/shared/solver.ts`) inside the generator pipeline rejects any layout where the naive shortest route survives, verifies every dinosaur impacts the solution, enforces exact par bounds per weekday profile, and deduplicates layouts across all 8 board symmetries.
- **Keeping ghost previews, heatmaps, and future daily parks spoiler-free:** Ghost previews never highlight catches, the heatmap stays locked until after your first daily run and defaults to off while planning, and the 90-day park bank lives exclusively in `src/server/bank/` (enforced by an automated bundle-leak test) so no future parks can be inspected in browser code.
- **Anti-tamper scoring on a fast interactive client:** Running the same `sim.ts` module on both client and Hono server keeps playback instant while rejecting any payload with client-claimed scores or win flags.

## Accomplishments that we're proud of

- **Zero external runtime dependencies or CDNs:** Self-hosted 42.7 KB fonts, pure vector Canvas/SVG art, and 0 KB procedural Web Audio keep the full gzipped client bundle at 171.1 KB and strictly compliant with Devvit Rules.
- **Distinct visual identity ("Sticker Park"):** Every screen follows a strict flat-vector design system with WCAG 2.2 checked contrast pairs, grayscale-safe vision patterns, deadpan park-ranger microcopy, and zero mechanical UI audit findings.
- **Complete vertical slice of daily solo + social play:** A 90-day solver-verified daily park bank, bi-weekly Sunday Safari `2x` events, 7 offline tutorial parks, anti-tamper server scoring, Snoovatar leaderboards, community heatmaps, and spoiler-free comment sharing all run inside one Interactive Post.

## What we learned

- Designing for a 375 px phone screen first makes desktop layout straightforward, whereas shrinking a desktop board down to mobile breaks thumb reach.
- Sharing a single pure TypeScript simulation file across the browser renderer, the BFS level validator, the procedural park generator, and the Hono server eliminates client/server desync bugs.
- Procedural Web Audio synthesis gives mobile web games crisp, tactile feedback without adding audio downloads or licensing overhead.

## What's next for Twig & Fang

- **New dinosaur types:** Adding a charging Triceratops (arrowhead lane cue) and a rock-ignoring Pterodactyl (ground shadow + dashed cone) for higher-difficulty weekend parks.
- **Community Park Designer:** Letting rangers build 8x8 parks in-post, auto-verify solvability and par with the BFS solver, and submit winning parks for future daily rotations.
- **Seasonal Sunday Safari leaderboards:** Monthly and seasonal Ranger Points standings alongside daily fastest escapes.

---

## Submission Links Checklist (Fill Before Final Devpost Submit)

- [ ] **Devvit App Page:** `https://developers.reddit.com/apps/twig-and-fang`
- [ ] **Public Test Subreddit (< 200 members):** `https://www.reddit.com/r/twig_and_fang_dev/`
- [ ] **Live Demo Interactive Post URL:** `https://www.reddit.com/r/twig_and_fang_dev/comments/<POST_ID>/`
- [ ] **Public GitHub Repository URL:** `https://github.com/reldar/Hackathon` (includes root `README.md` and `LICENSE`)
- [ ] **Demo Video (< 1 min, YouTube or Vimeo):** `https://youtu.be/<VIDEO_ID>`
- [ ] **Hackathon Gate Confirmed:** App is uploaded privately on Devvit (`npm run upload:private`) and **NOT** submitted to Public App Review during judging.
