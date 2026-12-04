# Credits & Licensing

All third-party assets used in **Twig & Fang** are listed below per [BRANDGUIDELINE.md](BRANDGUIDELINE.md) §19.3.

## Third-Party Assets

| Asset | Author | Source | License | Where Used |
|---|---|---|---|---|
| **Lilita One** | Juan Montoreano | https://fonts.google.com/specimen/Lilita+One | SIL Open Font License 1.1 | Self-hosted WOFF2 display typography (wordmark, park numbers, result banners, stat numbers) |
| **Nunito** | Vernon Adams, Cyreal, Jacques Le Bailly | https://fonts.google.com/specimen/Nunito | SIL Open Font License 1.1 | Self-hosted WOFF2 UI and body typography (weights 600 and 800) |
| **Lucide Icons** | Lucide Contributors | https://lucide.dev (`lucide-react`) | ISC License | 24x24 UI chrome icons rendered at 2.5 px stroke (`strokeWidth={2.5}`) |

## Original Assets (100% Project-Authored)

- **Sticker Park vectors:** All board tiles, character sprites (Ranger, Big Rex, Dot), vision patterns, and custom 24x24 game icons (Hide, Bite Mark, Footprint Trail) are original geometric SVG/Canvas art created for Twig & Fang.
- **The Dash Print brand mark:** Original 8x8-grid geometric footprint mark (`assets/brand/dd_logo_mark.svg`) created for Twig & Fang.
- **Park splash scene (`assets/splash/dd_splash_park.svg`, Wave 4 M3):** AI-assisted. Hand-written geometric SVG authored with Claude Code from brand primitives only (ferns, rocks, helipad, a friendly T-Rex head peeking over a rock, a bucket hat behind a fern). Uses no skeleton, no circular badge, no film or Reddit marks (BG §19). 3.5 KB, transparent sky.
- **Daily parks #001–#007 (`src/shared/levels/park-00N.json`):** AI-assisted. Layouts were produced by a seeded candidate generator written with Claude Code (Wave 3), then filtered and checked with the project's own BFS solver (`scripts/solver.ts`). Each shipped park must pass these checks: exact par within 14 steps, the no-dino shortest route gets caught, every dino changes the optimal route, and the weekday mechanic matters (fern on Tue/Fri, twig on Wed/Sat). No third-party level data was used. Human playtesting is still pending (human gate, Dec 4).
- **Audio SFX (planned, M7; `src/client/audio/synth.ts` does not exist yet):** 100% procedural Web Audio API synthesis. Zero third-party audio files and 0 KB of audio assets are bundled.

## Adding New Assets

Record any new third-party asset in the table above immediately when you add it (name, author, source URL, license, and where it is used). Do not wait until submission.

If any AI-assisted visual asset is ever approved to ship (beyond reference-only concepting), verify it has zero likeness to protected characters or logos (`BRANDGUIDELINE.md` §19) and add an entry for it in this file immediately.
