# Dino Dash — Product Requirements Document

Companion doc: Dino Dash — Project Plan & Workflow (schedule, roles, team process).

This PRD defines what we build and how we know it's done.

## 1. Summary

Dino Dash is a daily stealth puzzle that runs inside a Reddit post. Players plan an escape
from a dinosaur park in a 14-step timeline, press Run, and watch the plan play out step
by step. They try to grab their backpack and reach the helipad without being seen by the
T-Rex or raptors, using as few steps as possible. Every day brings a new park that's the
same for everyone. Each failure feeds a shared "eaten here" heatmap, and each success
ranks on a daily leaderboard.

## 2. Problem & opportunity

● The hackathon rewards games that bring Redditors back every day and that feel native to Reddit (community-driven, discussed in the comments).
- Most daily games are word or trivia puzzles. The hackathon summary explicitly warns against Wordle clones, trivia, simple platformers and space shooters.
- Opportunity: a visual, tactile puzzle with a funny "watch your plan fail" moment and a community heatmap stands out and suits short sessions on phones.

## 3. Goals & non-goals

### Goals
- G1. A complete daily puzzle loop (plan → run → rewind → escape) that a new player understands within 5 seconds.
- G2. A visible community layer: heatmap, leaderboard, comment share card.
- G3. A polished, phone-first experience that scores well on all four judging criteria.
- G4. Submit a stable build before Dec 8, 2026, 12:00 PM PST (6 hours before the deadline).

### Non-goals (this hackathon)
- Real-time controls or action gameplay.
- Live multiplayer.
- Procedurally generated levels.
- Accounts, upgrades, shops or monetization.

## 4. Target users

● Casual Redditor (primary): scrolling on a phone, 1–3 minutes per session. Needs instant clarity and a satisfying result to share.
- Puzzle optimizer: replays to beat par and climb the leaderboard. Needs fair, deterministic rules and visible rankings.
- Hackathon judge: opens the demo post on desktop and phone with no context. Needs a polished first screen, no bugs, and multiple days of content to try.

## 5. User stories

● US1. As a player, I can start today's park in one tap without a tutorial.
- US2. As a player, I can build and edit a 14-step plan by tapping arrows and Hide/Wait.
- US3. As a player, I can watch my plan play out and clearly see where and why I got caught.
- US4. As a player, I can rewind and edit my existing plan instead of starting over.
- US5. As a player, I can see my step count compared with par and my rank today.
- US6. As a player, I can see where other Redditors got caught today.
- US7. As a player, I can post a spoiler-free result to the comments in one tap.
- US8. As a returning player, I get a new park every day and a streak for consecutive days.
- US9. As a judge, I can try more than one day's park (practice/archive).

## 6. Functional requirements

Priority: P0 = must ship · P1 = should ship · P2 = only if time allows.

### 6.1 Game rules

| ID | Requirement | Priority |
| --- | --- | --- |
| R1 | The park is an 8×8 grid with tiles: ground, rock, fern, twig, start, backpack, helipad. | P0 |
| R2 | Player actions: move up/down/left/right, or Hide/Wait (stay in place; on a fern, the player can't be seen that step). Moving into a rock or off the grid isn't allowed. | P0 |
| R3 | Each step resolves in this fixed order: player action → twig noise (stepping on a twig turns any dinosaur within 2 tiles to face the twig for that beat without leaving its patrol tile, with a sound-wave ring) → dinosaurs move → caught check → win check. | P0 |
| R4 | Caught = a dinosaur shares the player's tile, swaps tiles head-on with the player on the same beat, or sees the player in its vision cone while not hidden on a fern. Rocks block vision. | P0 |
| R5 | Win = the player has picked up the backpack and is on the helipad within 14 steps. | P0 |
| R6 | T-Rex: fixed patrol route, vision cone 2 tiles ahead. | P0 |
| R7 | Raptor: fixed loop, sees 1 tile in every direction. | P0 |
| R8 | The simulation is fully deterministic: the same level and plan always give the same result. | P0 |
| R9 | Additional dinosaurs (Triceratops charge, Pterodactyl sees over rocks). | P2 |

### 6.2 Core experience

| ID | Requirement | Priority |
| --- | --- | --- |
| R10 | Custom first screen with park art, park number, and one Start button that drops straight into the playable park (no modal tutorial; a 1-line inline hint fades after the first tap). | P0 |
| R11 | Timeline bar with 14 slots. Tap an action to add it; tap a slot to remove, replace, or preview a ghost state of the player and dinosaurs at that step. | P0 |
| R12 | Run animates the plan step by step (about 0.4 s per step), with a skip/fast-forward option. ) | P0 (skip: P1) |
| R13 | Caught screen shows the tile, which dinosaur, and a short funny message; Rewind keeps the plan. | P0 |
| R14 | Escaped screen shows steps used, par, and today's rank. | P0 |
| R15 | Dinosaur vision cones and patrol direction are visible while planning. | P0 |
| R16 | Sound effects and juice (screen shake when caught, stomps). | P1 |

### 6.3 Daily & community

| ID | Requirement | Priority |
| --- | --- | --- |
| R17 | The level is chosen by date (one fixed reset time; UTC proposed), the same for all players. | P0 |
| R18 | At least 7 hand-made levels at launch, each verified solvable by the solver, with par from the solver. | P0 |
| R19 | Difficulty rises through the week (calmer early in the week, harder at the weekend). | P1 |
| R20 | Daily leaderboard of best (lowest) verified step counts. | P0 |
| R21 | "Eaten here" heatmap of every caught position for today's level, shown after a player's first run. | P0 |
| R22 | Share button posts a spoiler-free comment, e.g. 🦖 Dino Dash #014 · 11 steps · eaten 3×. | P0 |
| R23 | Streak badge for consecutive days played. | P1 |
| R24 | Practice/archive mode for earlier levels (for judges and new players). | P0 |
| R25 | Players design and submit tomorrow's park. | P2 |

## 7. Non-functional requirements

| ID | Requirement |
| --- | --- |
| N1 | Phone first: fully usable on a 375 px-wide phone screen, with touch targets of at least 44 px. Also works on desktop. |
| N2 | Performance: first screen interactive in under 3 s on a typical phone; animation stays smooth. |
| N3 | Integrity: the client submits the move list, not the score. The server re-runs the shared simulation and stores only verified results. |
| N4 | Correctness: one shared simulation module for client and server, with unit tests for every rule in 6.1. |
| N5 | Security: no API keys or secrets in the repo or client; input from the client is validated (length 14 or less, allowed actions only). |
| N6 | Reliability: no console errors in the submitted build; the game still works if a leaderboard or heatmap request fails (with a friendly message). |
| N7 | Accessibility: vision cones and important states don't rely on color alone (use shapes/icons); readable text sizes. |
| N8 | Compliance: built on Devvit Web and follows Devvit rules; keep app uploaded/private during the hackathon (do not submit for public App Review until after judging) and submit via a public demo post; no "Jurassic Park" name, logos, or assets; all art original or properly licensed. |

## 8. Technical approach (summary)

● Stack: Devvit Web + TypeScript + React + HTML5 Canvas/SVG (preferred over Phaser for fast 375 px mobile layout and <3 s load time).
- Modules: sim.ts (rules, shared) · renderer (draws state only) · level JSON files · solver script (BFS; checks solvability, computes par) · server endpoints (submit run, fetch leaderboard/heatmap).
- Data (Redis, draft): lb:{day} sorted set · heat:{day} hash of "x,y" → count · best:{day}:{user} · streak:{user}.
- Full detail lives in the Project Plan doc, section 3.

## 9. Acceptance criteria (definition of done for the MVP)

● A first-time player completes a level on a phone without help (verified in a playtest with 3+ outsiders).
- All 6.1 rules have passing unit tests (including twig-turn alerts and head-on tile-swap collisions).
- Every shipped level passes the solver, and par matches the solver's result.
- A tampered score submission is rejected by the server.
- Two different accounts see each other on today's leaderboard and heatmap.
- The level changes at the daily reset time and is identical for all players.
- The share comment posts correctly and contains no solution spoilers.
- No console errors and no layout clipping on iOS and Android phones and on desktop.
- The demo post has real play data (heatmap and leaderboard not empty) before judging.
- Devpost submission complete: repo link, demo post link, write-up, demo video (<3 min, if required).

## 10. Success metrics

### For the hackathon
- Submitted on time with all P0 requirements met.
- Playtest: at least 80% of outsiders finish a level; most choose to retry to beat par.

### After launch (if the game stays live)
- Day-1 → Day-2 return rate.
- Average runs per player per day (shows the retry loop works).
- Share-comment rate (shows the community loop works).

## 11. Assumptions & dependencies

● Assumption: hackathon rules match the Gemini summary (Devvit Web, Dec 8 6 PM PST deadline, four judging criteria). Must be checked on the official Devpost page on Day 1.
- Assumption: at least one teammate can write TypeScript.
- Dependency: Devvit Web, Devvit Redis, and the ability to post comments from the app. Confirm on Day 1 that comment posting is allowed; if not, fall back to a copy-to-clipboard result card.
- Dependency: a private test subreddit and a public demo post for judges.

## 12. Risks

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Client and server rules diverge | Wrong scores, rejected runs | One shared sim.ts; tests run on both |
| Levels too easy or impossible | Bad first impression | Solver + playtests |
| Empty community data at judging | Game feels dead | Team and friends play the demo post on Day 7 |
| Feels like a copy of other stealth puzzles | Lower originality | Distinct art style, humor, new dinosaur rules |
| Devvit learning curve | Lost days | Setup on Day 1, Devvit Discord office hours |
| Scope creep | Unfinished build | P0 first; feature freeze on Day 7 |

## 13. Milestones

| Milestone | Target date | Exit criteria |
| --- | --- | --- |
| M1 Setup | Dec 1 | Template deployed and running on everyone's phone; rules confirmed |
| M2 Engine | Dec 2 | sim.ts + tests pass |
| M3 Playable | Dec 3 | One level end to end (plan, run, rewind, win/caught) |
| M4 Playtest | Dec 4 | Outsider feedback applied; solver working; 3 levels |
| M5 Community | Dec 5 | Validated leaderboard + heatmap; daily rotation; 7 levels |
| M6 Polish | Dec 6 | Art, first screen, phone layout, share comment |
| M7 Freeze | Dec 7 | Bug fixes only; demo data; video recorded |
| M8 Submit | Dec 8, 12 PM | Submission confirmed |
