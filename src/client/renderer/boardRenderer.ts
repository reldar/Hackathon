/**
 * Dino Dash — Sticker Park 8x8 Board Renderer (`src/client/renderer/boardRenderer.ts`)
 * (BRANDGUIDELINE.md v1.1 §9.1–9.5, §12.3–12.4, §16.1, §18, §20.2)
 *
 * Implements the exact 9-layer Canvas draw order (z-order 1..9; layer 10 is DOM UI):
 *   1. Ground checker
 *   2. Tile objects (rock, fern, twig, start, helipad, backpack)
 *   3. Heatmap overlay (strictly opt-in via `showHeatmap === true`)
 *   4. Vision cones & rock-occlusion shadow fade (grayscale-safe, overlap capped at 0.35)
 *   5. Patrol route dotted lines + directional chevrons + hollow next-tile silhouettes
 *   6. Ghost preview sprites & cones at 40% opacity (strictly non-spoiler: zero warnings)
 *   7. Dinosaurs
 *   8. Player (above dinos except during caught lunge)
 *   9. Effects (twig rings, caught flash + eye icon, CHOMP burst, flying hat, helicopter, leaf confetti)
 */

import { board, color, heatRamp, visionPatterns } from '../../brand/tokens';
import {
  getNextDinoPatrolPos,
  getTileAt,
  type PreviewState,
  type SimulationState,
} from '../../shared/sim';
import {
  coordsEqual,
  GRID_COLS,
  GRID_ROWS,
  isInBounds,
  parseCoordKey,
  toCoordKey,
  type Coord,
  type DinoDefinition,
  type DinoRuntimeState,
  type Direction,
  type HeatmapResponse,
  type LevelDefinition,
  type TileCoordKey,
} from '../../shared/types';
import {
  drawBackpackTile,
  drawBiteMarkIcon,
  drawCaughtEyeBadge,
  drawChompBurst,
  drawFernTile,
  drawGroundTile,
  drawHelicopter,
  drawHelipadTile,
  drawLeafConfettiPiece,
  drawPlayer,
  drawRangerHat,
  drawRaptor,
  drawRockTile,
  drawStartTile,
  drawTrex,
  drawTwigTile,
  FONT_UI,
  hexToRgba,
  roundedRectPath,
  strokeForTile,
  type ConfettiShape,
  type DinoVisualState,
  type PlayerVisualState,
} from './sprites';

// ---------------------------------------------------------------------------
// Public Effect & Render Option Contracts (Consumed by BoardCanvas & H6 Playback)
// ---------------------------------------------------------------------------

/** Grid-space coordinate (`0..7` for tile centers) or 2D pixel offset. */
export interface FractionalCoord {
  readonly x: number;
  readonly y: number;
}

export interface TwigRingEffect {
  readonly tile: Coord;
  /** Normalized `0..1` progress of the expanding concentric amber rings. */
  readonly progress: number;
}

export interface CaughtFlashEffect {
  readonly tile: Coord;
  /** `0..1` opacity for the `chomp-700` border & drawn eye icon flash. */
  readonly alpha: number;
}

export interface ChompBurstEffect {
  readonly tile: Coord;
  /** Pop scale factor (e.g. `0.4 -> 1.15 -> 1.0`). */
  readonly scale: number;
  /** `0..1` opacity. */
  readonly alpha: number;
}

export interface HatArcEffect {
  /** Starting grid coordinate (`0..7`) where the ranger lost their bucket hat. */
  readonly from: FractionalCoord;
  /** Normalized `0..1` progress along the flying parabolic arc. */
  readonly progress: number;
}

export interface HelicopterEffect {
  /** Helipad tile coordinate. */
  readonly tile: Coord;
  /**
   * Normalized `0..1` escape progress:
   * `0..0.35` drop-in from top, `0.35..0.55` hover/board, `0.55..1.0` lift-off.
   */
  readonly progress: number;
}

export interface LeafConfettiParticle {
  /** Horizontal position in normalized grid coordinates (`0..8`). */
  readonly x: number;
  /** Vertical position in normalized grid coordinates (`0..8`). */
  readonly y: number;
  /** In-plane rotation angle in radians. */
  readonly angle: number;
  /** Front paper face token color. */
  readonly color: string;
  /** Optional reverse paper face token color revealed during 3D flips. */
  readonly backColor?: string;
  /** Real-life paper shape (`rect`, `square`, `ribbon`, or `circle`). */
  readonly shape?: ConfettiShape;
  /** 3D tumble phase in radians for realistic paper flipping foreshortening. */
  readonly tilt?: number;
  /** Optional relative size scale (`0.65..1.35`, defaults to `1`). */
  readonly scale?: number;
  /** Backwards-compatible alias for `scale`. */
  readonly radius?: number;
  /** Optional fade opacity (`0..1`, defaults to `1`). */
  readonly alpha?: number;
}

export interface CrossFadeEffect {
  /** Outgoing simulation state fading `1 -> 0` while `options.state` fades `0 -> 1` (BG §12.4). */
  readonly fromState: SimulationState;
  /** Normalized `0..1` cross-fade progress over `120 ms`. */
  readonly progress: number;
}

/**
 * External animation & VFX hook interface driven by `playbackController.ts` (H6)
 * without ever modifying `boardRenderer.ts`.
 */
export interface BoardRenderEffects {
  /** Interpolated fractional grid coordinate (`0..7`) for the ranger. */
  readonly playerRenderPos?: FractionalCoord;
  /** Vertical hop height in base-48 px (`0..4`) during step motion. */
  readonly playerHopPx?: number;
  /** Explicit visual pose override for the ranger during playback. */
  readonly playerVisualState?: PlayerVisualState;
  /** 2-frame walk toggle for the ranger. */
  readonly playerWalkFrame?: 0 | 1;
  /** Hides the ranger sprite (e.g. once boarded onto the rescue helicopter). */
  readonly hidePlayer?: boolean;
  /** Interpolated fractional grid coordinates (`0..7`) keyed by dinosaur ID. */
  readonly dinoRenderPosById?: Readonly<Record<string, FractionalCoord>>;
  /** Landing squash factor (`0..1`) keyed by dinosaur ID (e.g. Big Rex stomp). */
  readonly dinoSquashById?: Readonly<Record<string, number>>;
  /** Explicit visual pose override keyed by dinosaur ID (`patrol` | `alert` | `chomp` | `pounce`). */
  readonly dinoStateById?: Readonly<Record<string, DinoVisualState>>;
  /** 2-frame walk toggle keyed by dinosaur ID. */
  readonly dinoWalkFrameById?: Readonly<Record<string, 0 | 1>>;
  /** Smooth rotation angle in radians while a dinosaur walks vertically (returns to 0 when still). */
  readonly dinoWalkRotationById?: Readonly<Record<string, number>>;
  /** Expanding concentric `amber-400` rings centered on a snapped twig tile. */
  readonly twigRing?: TwigRingEffect | null;
  /** IDs of dinosaurs displaying the `amber-400` `!` alert badge. */
  readonly alertDinoIds?: readonly string[];
  /** Caught tile flash highlight (`chomp-700` 3 px border + drawn eye icon). */
  readonly caughtFlashTile?: CaughtFlashEffect | null;
  /** Catching dinosaur ID (drawn above the player during the caught lunge, BG §9.3 #8). */
  readonly catchingDinoId?: string | null;
  /** Signature `CHOMP!` spiky bubble over the caught tile. */
  readonly chompBurst?: ChompBurstEffect | null;
  /** Ranger's bucket hat flying off in a parabolic arc. */
  readonly hatArc?: HatArcEffect | null;
  /** Decaying camera shake offset in CSS pixels (ignored when `reducedMotion` is true). */
  readonly shakeOffset?: FractionalCoord | null;
  /** Rescue helicopter drop-in and lift-off celebration over the helipad. */
  readonly helicopter?: HelicopterEffect | null;
  /** Leaf confetti particles in grid coordinates `0..8` (ignored when `reducedMotion` is true). */
  readonly confetti?: readonly LeafConfettiParticle[];
  /** Optional 120 ms reduced-motion position cross-fade between `fromState` and `state` (BG §12.4). */
  readonly crossFade?: CrossFadeEffect | null;
  /** Monotonic clock time in ms for subtle idle motion (ferns, backpack, helipad, breathing). */
  readonly idleTimeMs?: number;
  /** Honors `prefers-reduced-motion: reduce`: disables shake, confetti, hops, and idle loops. */
  readonly reducedMotion?: boolean;
}

export interface BoardRenderOptions {
  readonly level: LevelDefinition;
  readonly state: SimulationState;
  /** Clamped tile pixel size (`40..64` px from `tileSize()`). */
  readonly tilePx: number;
  /**
   * Optional non-spoiler ghost preview state (BG §9.5).
   * When `previewState.step > 0`, step-0 sprites dim to 60% and preview sprites +
   * preview cones render at 40% with dashed outlines and ZERO warning highlights.
   */
  readonly previewState?: PreviewState | null;
  /**
   * Heatmap data from `/api/heatmap`. Rendered ONLY when `showHeatmap === true`
   * (strict BG §16.1 puzzle rule: unlocked after first run, off while planning).
   */
  readonly heatmap?: HeatmapResponse | null;
  readonly showHeatmap?: boolean;
  /** True while in planning mode (shows subtle fern planning corner glyph & next-tile silhouettes). */
  readonly isPlanning?: boolean;
  /**
   * Ranger tile after each planned step (`planPath[i]` = after step `i + 1`), drawn as a numbered trail
   * while planning. Player-only: dino moves never affect where the ranger walks, so it spoils nothing.
   */
  readonly planPath?: readonly Coord[] | null;
  /** Zero-based timeline indices to emphasize on the board (used by select-to-delete mode). */
  readonly highlightedPlanSteps?: readonly number[] | null;
  /** Optional animation & effect overrides from `playbackController.ts` (H6). */
  readonly effects?: BoardRenderEffects;
}

// ---------------------------------------------------------------------------
// Internal Geometry & Heatmap Binning Helpers
// ---------------------------------------------------------------------------

interface TileCoverage {
  hasTrex: boolean;
  hasRaptor: boolean;
  count: number;
}

const DIRECTION_VECTORS: Readonly<
  Record<Direction, { fx: number; fy: number; px: number; py: number }>
> = {
  U: { fx: 0, fy: -1, px: 1, py: 0 },
  D: { fx: 0, fy: 1, px: -1, py: 0 },
  L: { fx: -1, fy: 0, px: 0, py: -1 },
  R: { fx: 1, fy: 0, px: 0, py: 1 },
};

function tileCenterPx(coord: FractionalCoord, tilePx: number): { cx: number; cy: number } {
  return {
    cx: (coord.x + 0.5) * tilePx,
    cy: (coord.y + 0.5) * tilePx,
  };
}

/**
 * Maps a positive catch count to a 0..4 `heatRamp` bin index using quantiles
 * when enough distinct community data exists, or BG §16.1 fixed buckets otherwise.
 */
function buildHeatmapBinClassifier(
  positiveCounts: readonly number[],
): (count: number) => 0 | 1 | 2 | 3 | 4 {
  const uniqueSorted = Array.from(new Set(positiveCounts)).sort((a, b) => a - b);
  if (positiveCounts.length >= 5 && uniqueSorted.length >= 5) {
    const sorted = [...positiveCounts].sort((a, b) => a - b);
    const n = sorted.length;
    const q1 = sorted[Math.floor(n * 0.2)]!;
    const q2 = sorted[Math.floor(n * 0.4)]!;
    const q3 = sorted[Math.floor(n * 0.6)]!;
    const q4 = sorted[Math.floor(n * 0.8)]!;
    return (count: number): 0 | 1 | 2 | 3 | 4 => {
      if (count <= q1) return 0;
      if (count <= q2) return 1;
      if (count <= q3) return 2;
      if (count <= q4) return 3;
      return 4;
    };
  }

  // BG §16.1 fixed buckets: 1, 2–5, 6–20, 21–100, 100+
  return (count: number): 0 | 1 | 2 | 3 | 4 => {
    if (count <= 1) return 0;
    if (count <= 5) return 1;
    if (count <= 20) return 2;
    if (count <= 100) return 3;
    return 4;
  };
}

/**
 * Collects in-bounds non-rock tiles that lie inside a dinosaur's theoretical
 * unobstructed vision area but were occluded by a rock (BG §9.4 5% darker shadow).
 */
function collectRockOccludedTiles(
  level: LevelDefinition,
  dinos: readonly DinoRuntimeState[],
): Coord[] {
  const shadowed = new Map<TileCoordKey, Coord>();

  for (const dino of dinos) {
    const visibleKeys = new Set<TileCoordKey>(dino.visionTiles.map(toCoordKey));
    const theoretical: Coord[] = [];

    if (dino.kind === 'trex') {
      const { fx, fy, px, py } = DIRECTION_VECTORS[dino.facing];
      theoretical.push(
        { x: dino.pos.x + fx, y: dino.pos.y + fy },
        { x: dino.pos.x + 2 * fx, y: dino.pos.y + 2 * fy },
        { x: dino.pos.x + 2 * fx - px, y: dino.pos.y + 2 * fy - py },
        { x: dino.pos.x + 2 * fx + px, y: dino.pos.y + 2 * fy + py },
      );
    } else {
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (dx === 0 && dy === 0) continue;
          theoretical.push({ x: dino.pos.x + dx, y: dino.pos.y + dy });
        }
      }
    }

    for (const candidate of theoretical) {
      if (!isInBounds(candidate)) continue;
      if (getTileAt(level.grid, candidate) === 'rock') continue;
      const key = toCoordKey(candidate);
      if (!visibleKeys.has(key)) {
        shadowed.set(key, candidate);
      }
    }
  }

  return Array.from(shadowed.values());
}

// ---------------------------------------------------------------------------
// Layer 3 — Heatmap Overlay (BG §16.1, Strict Opt-In)
// ---------------------------------------------------------------------------

function drawHeatmapLayer(
  ctx: CanvasRenderingContext2D,
  heatmap: HeatmapResponse,
  tilePx: number,
): void {
  const s = tilePx / board.artBase;
  const entries: { key: TileCoordKey; coord: Coord; count: number }[] = [];

  const rawTileCounts =
    heatmap.tileCounts &&
    typeof heatmap.tileCounts === 'object' &&
    !Array.isArray(heatmap.tileCounts)
      ? Object.entries(heatmap.tileCounts)
      : [];

  for (const [rawKey, rawCount] of rawTileCounts) {
    const count = Number(rawCount);
    if (!Number.isFinite(count) || count <= 0) continue;
    const coord = parseCoordKey(rawKey);
    if (!coord) continue;
    entries.push({ key: toCoordKey(coord), coord, count: Math.trunc(count) });
  }

  // Deterministic sort: highest counts first, tie-break by y then x
  entries.sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    if (a.coord.y !== b.coord.y) return a.coord.y - b.coord.y;
    return a.coord.x - b.coord.x;
  });

  const classifyBin = buildHeatmapBinClassifier(entries.map((e) => e.count));
  const topThreeKeys = new Set<TileCoordKey>(entries.slice(0, 3).map((e) => e.key));

  ctx.save();

  for (const entry of entries) {
    const bin = classifyBin(entry.count);
    const binHex = heatRamp[bin];
    const tx = entry.coord.x * tilePx;
    const ty = entry.coord.y * tilePx;
    const textColor = bin <= 2 ? color.canopy900 : color.white;

    // 70% opacity tile fill so rocks and ferns remain readable underneath
    ctx.fillStyle = hexToRgba(binHex, 0.7);
    ctx.fillRect(tx, ty, tilePx, tilePx);

    // Subtle tile divider outline for clarity
    ctx.strokeStyle = hexToRgba(color.canopy900, 0.16);
    ctx.lineWidth = 1;
    ctx.strokeRect(tx + 0.5, ty + 0.5, tilePx - 1, tilePx - 1);

    // Solid bin-color count chip (`99+` cap, caption >= 12 px, BG §16.1)
    const label = entry.count > 99 ? '99+' : String(entry.count);
    const fontSize = Math.max(12, Math.round(tilePx * 0.24));
    ctx.font = `800 ${fontSize}px ${FONT_UI}`;
    const textWidth = ctx.measureText(label).width;
    const chipW = Math.min(tilePx - 4 * s, Math.max(18 * s, textWidth + 7 * s));
    const chipH = Math.max(15, fontSize + 3);
    const chipX = tx + (tilePx - chipW) / 2;
    const chipY = ty + tilePx - chipH - 3 * s;

    roundedRectPath(ctx, chipX, chipY, chipW, chipH, 4 * s);
    ctx.fillStyle = binHex;
    ctx.fill();
    ctx.strokeStyle = hexToRgba(color.canopy900, 0.45);
    ctx.lineWidth = Math.max(1, 1 * s);
    ctx.stroke();

    ctx.fillStyle = textColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, chipX + chipW / 2, chipY + chipH / 2 + 0.5);

    // Bite-mark badge on top-3 deadliest tiles (non-color cue, N7)
    if (topThreeKeys.has(entry.key)) {
      const badgeR = 6.5 * s;
      const bx = tx + tilePx - badgeR - 2.5 * s;
      const by = ty + badgeR + 2.5 * s;
      ctx.beginPath();
      ctx.arc(bx, by, badgeR, 0, Math.PI * 2);
      ctx.fillStyle = binHex;
      ctx.fill();
      ctx.strokeStyle = color.canopy900;
      ctx.lineWidth = Math.max(1, 1.1 * s);
      ctx.stroke();
      drawBiteMarkIcon(ctx, bx, by, badgeR * 1.45, textColor);
    }
  }

  // Player's own catch tile(s): 3 px `pack-500` ring + high-contrast "You" chip (BG §16.1)
  const seenUserTiles = new Set<TileCoordKey>();
  const userCatchTiles = Array.isArray(heatmap.userCatchTiles) ? heatmap.userCatchTiles : [];
  for (const catchTile of userCatchTiles) {
    if (
      !catchTile ||
      typeof catchTile.x !== 'number' ||
      typeof catchTile.y !== 'number' ||
      !isInBounds(catchTile)
    ) {
      continue;
    }
    const key = toCoordKey(catchTile);
    if (seenUserTiles.has(key)) continue;
    seenUserTiles.add(key);

    const tx = catchTile.x * tilePx;
    const ty = catchTile.y * tilePx;
    const ringW = Math.max(3, 3 * s);
    const inset = ringW / 2 + 0.5;

    roundedRectPath(
      ctx,
      tx + inset,
      ty + inset,
      tilePx - inset * 2,
      tilePx - inset * 2,
      5 * s,
    );
    ctx.strokeStyle = color.pack500;
    ctx.lineWidth = ringW;
    ctx.setLineDash([]);
    ctx.stroke();

    // High-contrast "You" chip (canopy-900 on sand-50 with pack-500 border -> 14.32:1 AAA)
    const tagFontSize = Math.max(11, Math.round(tilePx * 0.21));
    ctx.font = `800 ${tagFontSize}px ${FONT_UI}`;
    const tagW = Math.min(tilePx - 4, ctx.measureText('You').width + 7);
    const tagH = Math.max(14, tagFontSize + 3);
    const tagX = tx + 2.5 * s;
    const tagY = ty + 2.5 * s;

    roundedRectPath(ctx, tagX, tagY, tagW, tagH, 4 * s);
    ctx.fillStyle = color.sand50;
    ctx.fill();
    ctx.strokeStyle = color.pack500;
    ctx.lineWidth = Math.max(1.5, 1.8 * s);
    ctx.stroke();

    ctx.fillStyle = color.canopy900;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('You', tagX + tagW / 2, tagY + tagH / 2 + 0.5);
  }

  ctx.restore();
}

// ---------------------------------------------------------------------------
// Layer 4 & Layer 6 — Vision Cones (BG §9.4, Grayscale-Safe, Overlap-Capped)
// ---------------------------------------------------------------------------

function drawVisionCones(
  ctx: CanvasRenderingContext2D,
  level: LevelDefinition,
  dinos: readonly DinoRuntimeState[],
  tilePx: number,
  options: {
    readonly alphaScale: number;
    readonly forceDashedEdge: boolean;
    readonly drawRockShadows: boolean;
  },
): void {
  const { trexHatch, raptorDots } = visionPatterns;
  const s = tilePx / board.artBase;
  const { alphaScale, forceDashedEdge, drawRockShadows } = options;

  // Aggregate tile coverage across all dinos so overlaps cap fill at 0.35 & draw BOTH patterns
  const coverageMap = new Map<TileCoordKey, { coord: Coord; cov: TileCoverage }>();

  for (const dino of dinos) {
    for (const tileCoord of dino.visionTiles) {
      if (!isInBounds(tileCoord)) continue;
      const key = toCoordKey(tileCoord);
      let entry = coverageMap.get(key);
      if (!entry) {
        entry = {
          coord: tileCoord,
          cov: { hasTrex: false, hasRaptor: false, count: 0 },
        };
        coverageMap.set(key, entry);
      }
      if (dino.kind === 'trex') {
        entry.cov.hasTrex = true;
      } else {
        entry.cov.hasRaptor = true;
      }
      entry.cov.count += 1;
    }
  }

  ctx.save();

  // Optional 5% rock-occlusion shadow behind rocks (BG §9.4)
  if (drawRockShadows) {
    const occludedTiles = collectRockOccludedTiles(level, dinos);
    ctx.fillStyle = hexToRgba(color.canopy900, 0.05 * alphaScale);
    for (const tileCoord of occludedTiles) {
      if (!coverageMap.has(toCoordKey(tileCoord))) {
        ctx.fillRect(tileCoord.x * tilePx, tileCoord.y * tilePx, tilePx, tilePx);
      }
    }
  }

  for (const { coord, cov } of coverageMap.values()) {
    const tx = coord.x * tilePx;
    const ty = coord.y * tilePx;

    // 1. Base translucent fills — strictly capped at `board.coneOverlapMaxAlpha` (0.35)
    if (cov.hasTrex && cov.hasRaptor) {
      // Two layers of 0.18 source-over yield effective alpha 1 - (0.82^2) = 0.328 <= 0.35
      const splitAlpha = 0.18 * alphaScale;
      ctx.fillStyle = hexToRgba(trexHatch.color, splitAlpha);
      ctx.fillRect(tx, ty, tilePx, tilePx);
      ctx.fillStyle = hexToRgba(raptorDots.color, splitAlpha);
      ctx.fillRect(tx, ty, tilePx, tilePx);
    } else if (cov.hasTrex) {
      const fillAlpha =
        (cov.count > 1 ? board.coneOverlapMaxAlpha : trexHatch.fillAlpha) * alphaScale;
      ctx.fillStyle = hexToRgba(trexHatch.color, fillAlpha);
      ctx.fillRect(tx, ty, tilePx, tilePx);
    } else if (cov.hasRaptor) {
      const fillAlpha =
        (cov.count > 1 ? board.coneOverlapMaxAlpha : raptorDots.fillAlpha) * alphaScale;
      ctx.fillStyle = hexToRgba(raptorDots.color, fillAlpha);
      ctx.fillRect(tx, ty, tilePx, tilePx);
    }

    // 2. Non-color patterns clipped cleanly to the tile (draw BOTH when overlapping)
    ctx.save();
    ctx.beginPath();
    ctx.rect(tx, ty, tilePx, tilePx);
    ctx.clip();

    if (cov.hasTrex) {
      // 45° diagonal hatch (`chomp-500`, 4 px spacing, 1.5 px lines, 55% opacity)
      const spacing = Math.max(4, trexHatch.spacingPx * s * 1.45);
      ctx.strokeStyle = hexToRgba(trexHatch.color, trexHatch.patternAlpha * alphaScale);
      ctx.lineWidth = trexHatch.lineWidthPx * Math.max(0.85, s);
      ctx.setLineDash([]);
      ctx.beginPath();
      for (let offset = -tilePx; offset <= tilePx * 2; offset += spacing) {
        ctx.moveTo(tx + offset, ty);
        ctx.lineTo(tx + offset - tilePx, ty + tilePx);
      }
      ctx.stroke();
    }

    if (cov.hasRaptor) {
      // Dot grid (`amber-400`, 3 px dots, 6 px spacing, 70% opacity)
      const spacing = Math.max(6, raptorDots.spacingPx * s * 1.35);
      const radius = (raptorDots.dotSizePx / 2) * Math.max(0.85, s);
      ctx.fillStyle = hexToRgba(raptorDots.color, raptorDots.patternAlpha * alphaScale);
      for (let py = ty + spacing * 0.5; py < ty + tilePx; py += spacing) {
        for (let px = tx + spacing * 0.5; px < tx + tilePx; px += spacing) {
          ctx.beginPath();
          ctx.arc(px, py, radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    ctx.restore();

    // 3. Tile edges (solid 2 px for T-Rex; dashed 2 px for Raptor; dashed in ghost preview)
    if (cov.hasTrex) {
      const edgeW = trexHatch.edgeWidthPx * Math.max(0.85, s);
      const inset = edgeW / 2;
      ctx.strokeStyle = hexToRgba(trexHatch.color, 0.85 * alphaScale);
      ctx.lineWidth = edgeW;
      ctx.setLineDash(forceDashedEdge ? [4 * s, 3 * s] : []);
      ctx.strokeRect(tx + inset, ty + inset, tilePx - edgeW, tilePx - edgeW);
    }

    if (cov.hasRaptor) {
      const edgeW = raptorDots.edgeWidthPx * Math.max(0.85, s);
      const inset = cov.hasTrex ? edgeW * 1.6 : edgeW / 2;
      ctx.strokeStyle = hexToRgba(raptorDots.color, 0.9 * alphaScale);
      ctx.lineWidth = edgeW;
      ctx.setLineDash([4.5 * s, 3 * s]);
      ctx.strokeRect(tx + inset, ty + inset, tilePx - inset * 2, tilePx - inset * 2);
    }

  }

  ctx.setLineDash([]);
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Layer 5 — Patrol Routes & Hollow Next-Tile Silhouettes (BG §9.4)
// ---------------------------------------------------------------------------

/**
 * Draws a crisp, subtle turn-around tick + center dot at a back-and-forth
 * patrol endpoint, perpendicular to the track, so the dotted route terminates
 * cleanly without colliding with dinosaurs or vision cones.
 */
function drawPatrolEndpointTick(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  angle: number,
  tilePx: number,
): void {
  const s = tilePx / board.artBase;
  const tickHalf = 5.2 * s;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle + Math.PI / 2);
  ctx.setLineDash([]);
  ctx.strokeStyle = hexToRgba(visionPatterns.patrolLine.color, visionPatterns.patrolLine.alpha + 0.2);
  ctx.lineWidth = 2.4 * s;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-tickHalf, 0);
  ctx.lineTo(tickHalf, 0);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, 2.6 * s, 0, Math.PI * 2);
  ctx.fillStyle = hexToRgba(visionPatterns.patrolLine.color, visionPatterns.patrolLine.alpha + 0.2);
  ctx.fill();
  ctx.restore();
}

/**
 * Draws a subtle waypoint dot at corners of closed-loop patrols.
 */
function drawPatrolCornerDot(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  tilePx: number,
): void {
  const s = tilePx / board.artBase;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 2.8 * s, 0, Math.PI * 2);
  ctx.fillStyle = hexToRgba(visionPatterns.patrolLine.color, visionPatterns.patrolLine.alpha + 0.16);
  ctx.fill();
  ctx.restore();
}

function drawPatrolRoutesLayer(
  ctx: CanvasRenderingContext2D,
  level: LevelDefinition,
  state: SimulationState,
  tilePx: number,
  showNextSilhouettes: boolean,
): void {
  const { patrolLine } = visionPatterns;
  const s = tilePx / board.artBase;

  ctx.save();

  for (const dinoDef of level.dinos) {
    const patrol = dinoDef.patrol;
    if (patrol.length <= 1) continue;

    // 1. Dotted patrol line through tile centers (`canopy-900`, 35% alpha)
    ctx.strokeStyle = hexToRgba(patrolLine.color, patrolLine.alpha);
    ctx.lineWidth = patrolLine.dotSizePx * Math.max(0.9, s);
    ctx.lineCap = 'round';
    ctx.setLineDash([patrolLine.dotSizePx * s, patrolLine.gapPx * s]);

    const drawnSegments = new Set<string>();
    const neighbors = new Map<TileCoordKey, Map<TileCoordKey, Coord>>();
    const coordsByKey = new Map<TileCoordKey, Coord>();

    for (let i = 0; i < patrol.length; i += 1) {
      const from = patrol[i]!;
      const to = patrol[(i + 1) % patrol.length]!;
      if (coordsEqual(from, to)) continue;

      const fromKey = toCoordKey(from);
      const toKey = toCoordKey(to);
      coordsByKey.set(fromKey, from);
      coordsByKey.set(toKey, to);

      if (!neighbors.has(fromKey)) neighbors.set(fromKey, new Map());
      if (!neighbors.has(toKey)) neighbors.set(toKey, new Map());
      neighbors.get(fromKey)!.set(toKey, to);
      neighbors.get(toKey)!.set(fromKey, from);

      const segA = `${fromKey}->${toKey}`;
      const segB = `${toKey}->${fromKey}`;
      const p1 = tileCenterPx(from, tilePx);
      const p2 = tileCenterPx(to, tilePx);

      if (!drawnSegments.has(segA) && !drawnSegments.has(segB)) {
        ctx.beginPath();
        ctx.moveTo(p1.cx, p1.cy);
        ctx.lineTo(p2.cx, p2.cy);
        ctx.stroke();
        drawnSegments.add(segA);
      }
    }

    ctx.setLineDash([]);

    // 2. Clean endpoint turn-around ticks (linear patrols) or subtle corner dots (closed loops)
    let hasEndpoints = false;
    for (const [key, adj] of neighbors) {
      if (adj.size !== 1) continue;
      hasEndpoints = true;
      const coord = coordsByKey.get(key)!;
      const [onlyNeighbor] = adj.values();
      if (!onlyNeighbor) continue;
      const p1 = tileCenterPx(coord, tilePx);
      const p2 = tileCenterPx(onlyNeighbor, tilePx);
      const angle = Math.atan2(p2.cy - p1.cy, p2.cx - p1.cx);
      drawPatrolEndpointTick(ctx, p1.cx, p1.cy, angle, tilePx);
    }

    if (!hasEndpoints) {
      for (const [key, adj] of neighbors) {
        if (adj.size !== 2) continue;
        const coord = coordsByKey.get(key)!;
        const [n1, n2] = [...adj.values()];
        if (!n1 || !n2) continue;
        // Mark corners where the loop turns (non-collinear neighbors)
        const isCollinear =
          (n1.x === coord.x && n2.x === coord.x) || (n1.y === coord.y && n2.y === coord.y);
        if (!isCollinear) {
          const { cx, cy } = tileCenterPx(coord, tilePx);
          drawPatrolCornerDot(ctx, cx, cy, tilePx);
        }
      }
    }
  }

  // 2. Hollow next-tile silhouette at 40% opacity (BG §9.4)
  if (showNextSilhouettes) {
    ctx.save();
    ctx.globalAlpha = board.ghostAlpha;
    for (const dino of state.dinos) {
      if (dino.alertedByTwig) continue;
      const dinoDef = level.dinos.find((d) => d.id === dino.id);
      if (!dinoDef || dinoDef.patrol.length <= 1) continue;

      const currentIdx = dino.patrolIndex ?? 0;
      const nextPos = getNextDinoPatrolPos(dinoDef, currentIdx);
      if (coordsEqual(nextPos, dino.pos)) continue;

      const nextFacing = resolveTravelFacing(dino.pos, nextPos, dino.facing);
      const { cx, cy } = tileCenterPx(nextPos, tilePx);
      if (dino.kind === 'trex') {
        drawTrex(ctx, cx, cy, tilePx, { facing: nextFacing, hollowOutline: true });
      } else {
        drawRaptor(ctx, cx, cy, tilePx, { facing: nextFacing, hollowOutline: true });
      }
    }
    ctx.restore();
  }

  ctx.restore();
}

function resolveTravelFacing(from: Coord, to: Coord, fallback: Direction): Direction {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (dx === 0 && dy === 0) return fallback;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx > 0 ? 'R' : 'L';
  }
  return dy > 0 ? 'D' : 'U';
}

// ---------------------------------------------------------------------------
// Layer 5b — Planned ranger trail (dashed line + step badge on each tile, last step wins)
function drawPlanPathLayer(
  ctx: CanvasRenderingContext2D,
  start: Coord,
  path: readonly Coord[],
  highlightedPlanSteps: readonly number[] | null,
  tilePx: number,
): void {
  if (path.length === 0) return;
  const stroke = strokeForTile(tilePx);

  ctx.save();
  ctx.strokeStyle = hexToRgba(color.ranger500, 0.75);
  ctx.lineWidth = stroke * 1.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.setLineDash([stroke * 3, stroke * 2.5]);
  ctx.beginPath();
  const origin = tileCenterPx(start, tilePx);
  ctx.moveTo(origin.cx, origin.cy);
  for (const coord of path) {
    const { cx, cy } = tileCenterPx(coord, tilePx);
    ctx.lineTo(cx, cy);
  }
  ctx.stroke();
  ctx.setLineDash([]);

  const lastStepOnTile = new Map<TileCoordKey, number>();
  path.forEach((coord, i) => lastStepOnTile.set(toCoordKey(coord), i + 1));
  const finalKey = toCoordKey(path[path.length - 1]!);
  const radius = tilePx * 0.17;
  ctx.font = `800 ${Math.round(tilePx * 0.2)}px ${FONT_UI}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const [key, step] of lastStepOnTile) {
    const coord = parseCoordKey(key);
    if (!coord) continue;
    const { cx, cy } = tileCenterPx(coord, tilePx);
    // Badge sits in the tile's lower-right corner so sprites on the tile stay readable.
    const bx = cx + tilePx * 0.26;
    const by = cy + tilePx * 0.26;
    const isFinal = key === finalKey;
    ctx.beginPath();
    ctx.arc(bx, by, radius, 0, Math.PI * 2);
    ctx.fillStyle = isFinal ? color.ranger500 : color.white;
    ctx.fill();
    ctx.lineWidth = stroke;
    ctx.strokeStyle = color.canopy900;
    ctx.stroke();
    ctx.fillStyle = isFinal ? color.white : color.canopy900;
    ctx.fillText(String(step), bx, by + stroke * 0.25);
  }

  // Select-to-delete: emphasize the exact plan steps on the board, not only in the timeline.
  if (highlightedPlanSteps && highlightedPlanSteps.length > 0) {
    const highlightedByTile = new Map<TileCoordKey, number[]>();
    highlightedPlanSteps.forEach((index) => {
      const coord = path[index];
      if (!coord) return;
      const key = toCoordKey(coord);
      const steps = highlightedByTile.get(key) ?? [];
      steps.push(index + 1);
      highlightedByTile.set(key, steps);
    });

    for (const [key, steps] of highlightedByTile) {
      const coord = parseCoordKey(key);
      if (!coord) continue;
      const { cx, cy } = tileCenterPx(coord, tilePx);
      const tx = coord.x * tilePx;
      const ty = coord.y * tilePx;
      const inset = Math.max(2, stroke);

      ctx.beginPath();
      roundedRectPath(ctx, tx + inset, ty + inset, tilePx - inset * 2, tilePx - inset * 2, stroke * 2);
      ctx.lineWidth = Math.max(3, stroke * 1.8);
      ctx.strokeStyle = color.chomp700;
      ctx.stroke();

      const label = steps.length === 1 ? String(steps[0]) : steps.join(',');
      ctx.font = `800 ${Math.round(tilePx * 0.16)}px ${FONT_UI}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const badgeW = Math.max(tilePx * 0.31, ctx.measureText(label).width + tilePx * 0.12);
      const badgeH = tilePx * 0.28;
      const bx = cx - tilePx * 0.22;
      const by = cy - tilePx * 0.22;
      ctx.beginPath();
      roundedRectPath(ctx, bx - badgeW / 2, by - badgeH / 2, badgeW, badgeH, badgeH / 2);
      ctx.fillStyle = color.chomp700;
      ctx.fill();
      ctx.lineWidth = Math.max(1.5, stroke);
      ctx.strokeStyle = color.white;
      ctx.stroke();
      ctx.fillStyle = color.white;
      ctx.fillText(label, bx, by + stroke * 0.15);
    }
  }
  ctx.restore();
}

// Layer 6 — Ghost Preview (STRICT BG §9.5 — Zero Spoiler Warnings)
// ---------------------------------------------------------------------------

function drawGhostPreviewLayer(
  ctx: CanvasRenderingContext2D,
  level: LevelDefinition,
  previewState: PreviewState,
  tilePx: number,
): void {
  // 1. Preview vision cones at 40% opacity with dashed edges
  drawVisionCones(ctx, level, previewState.dinos, tilePx, {
    alphaScale: board.ghostAlpha,
    forceDashedEdge: true,
    drawRockShadows: false,
  });

  // 2. Preview dinos & player at 40% opacity with dashed outlines
  ctx.save();
  ctx.globalAlpha = board.ghostAlpha;

  for (const dino of previewState.dinos) {
    const { cx, cy } = tileCenterPx(dino.pos, tilePx);
    const dinoState: DinoVisualState = dino.alertedByTwig ? 'alert' : 'patrol';
    if (dino.kind === 'trex') {
      drawTrex(ctx, cx, cy, tilePx, {
        facing: dino.facing,
        state: dinoState,
        ghost: true,
        reducedMotion: true,
      });
    } else {
      drawRaptor(ctx, cx, cy, tilePx, {
        facing: dino.facing,
        state: dinoState,
        ghost: true,
        reducedMotion: true,
      });
    }
  }

  const playerCenter = tileCenterPx(previewState.playerPos, tilePx);
  const ghostPlayerState: PlayerVisualState = previewState.isHidden
    ? 'hidden'
    : previewState.hasBackpack
      ? 'carrying'
      : 'idle';

  drawPlayer(ctx, playerCenter.cx, playerCenter.cy, tilePx, {
    facing: previewState.playerFacing,
    state: ghostPlayerState,
    hasBackpack: previewState.hasBackpack,
    ghost: true,
    reducedMotion: true,
  });

  ctx.restore();
}

// ---------------------------------------------------------------------------
// Layer 9 — Signature Effects (BG §9.4, §12.3, §12.4)
// ---------------------------------------------------------------------------

function drawEffectsLayer(
  ctx: CanvasRenderingContext2D,
  effects: BoardRenderEffects,
  playerFacing: Direction,
  tilePx: number,
  reducedMotion: boolean,
): void {
  const s = tilePx / board.artBase;

  // 1. Expanding concentric amber twig rings (2–3 rings, 100% -> 0%)
  if (effects.twigRing && effects.twigRing.progress >= 0 && effects.twigRing.progress <= 1) {
    const { tile, progress } = effects.twigRing;
    const { cx, cy } = tileCenterPx(tile, tilePx);
    const ringCount = 3;

    ctx.save();
    for (let i = 0; i < ringCount; i += 1) {
      const ringProgress = Math.max(0, Math.min(1, progress - i * 0.16));
      if (ringProgress <= 0) continue;
      const radius = (8 + ringProgress * 34) * s;
      const alpha = Math.max(0, 1 - ringProgress);
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.strokeStyle = hexToRgba(color.amber400, alpha);
      ctx.lineWidth = Math.max(1.5, 2.6 * s * (1 - ringProgress * 0.4));
      ctx.stroke();
    }
    ctx.restore();
  }

  // 2. Caught tile highlight: solid 3 px `chomp-700` border + drawn eye icon (BG §9.4)
  if (effects.caughtFlashTile && effects.caughtFlashTile.alpha > 0) {
    const { tile, alpha } = effects.caughtFlashTile;
    const clampedAlpha = Math.max(0, Math.min(1, alpha));
    const tx = tile.x * tilePx;
    const ty = tile.y * tilePx;
    const borderW = Math.max(3, 3 * s);
    const inset = borderW / 2;

    ctx.save();
    ctx.globalAlpha = clampedAlpha;
    ctx.fillStyle = hexToRgba(color.chomp700, 0.24);
    ctx.fillRect(tx, ty, tilePx, tilePx);

    roundedRectPath(ctx, tx + inset, ty + inset, tilePx - borderW, tilePx - borderW, 4 * s);
    ctx.strokeStyle = color.chomp700;
    ctx.lineWidth = borderW;
    ctx.stroke();

    drawCaughtEyeBadge(ctx, tx + tilePx - 9 * s, ty + 9 * s, tilePx);
    ctx.restore();
  }

  // 3. Flying bucket hat arc when caught (BG §12.3)
  if (effects.hatArc && effects.hatArc.progress >= 0 && effects.hatArc.progress <= 1) {
    const { from, progress } = effects.hatArc;
    const start = tileCenterPx(from, tilePx);
    const dx = reducedMotion ? 10 * s : progress * 34 * s;
    const arcLift = reducedMotion ? 14 * s : Math.sin(progress * Math.PI) * 32 * s + 10 * s;
    const angle = reducedMotion ? 0.35 : progress * Math.PI * 2.2;
    drawRangerHat(ctx, start.cx + dx, start.cy - arcLift, tilePx, playerFacing, {
      angleRad: angle,
    });
  }

  // 4. CHOMP comic burst bubble (`sand-50` Lilita One on `chomp-500` spiky bubble)
  if (effects.chompBurst && effects.chompBurst.alpha > 0) {
    const { cx, cy } = tileCenterPx(effects.chompBurst.tile, tilePx);
    drawChompBurst(
      ctx,
      cx,
      cy - 6 * s,
      tilePx,
      effects.chompBurst.scale,
      effects.chompBurst.alpha,
    );
  }

  // 5. Rescue helicopter drop-in & lift-off (BG §12.3)
  if (effects.helicopter && effects.helicopter.progress >= 0 && effects.helicopter.progress <= 1) {
    const { tile, progress } = effects.helicopter;
    const pad = tileCenterPx(tile, tilePx);
    let heliX = pad.cx;
    let heliY = pad.cy - 10 * s;

    if (!reducedMotion) {
      if (progress < 0.35) {
        // Drop in from above the board
        const t = progress / 0.35;
        const easeOut = 1 - (1 - t) * (1 - t);
        heliY = -tilePx + (pad.cy - 10 * s + tilePx) * easeOut;
      } else if (progress > 0.55) {
        // Lift off up and right
        const t = (progress - 0.55) / 0.45;
        const easeIn = t * t;
        heliX = pad.cx + easeIn * tilePx * 2.2;
        heliY = pad.cy - 10 * s - easeIn * (pad.cy + tilePx * 1.4);
      }
    }

    drawHelicopter(ctx, heliX, heliY, tilePx, progress, reducedMotion);
  }

  // 6. Realistic 3D tumbling paper confetti burst (strictly disabled when `reducedMotion` is true, BG §12.4)
  if (!reducedMotion && effects.confetti && effects.confetti.length > 0) {
    for (const piece of effects.confetti) {
      drawLeafConfettiPiece(ctx, piece.x * tilePx, piece.y * tilePx, tilePx, piece.angle, piece.color, {
        ...(piece.shape !== undefined ? { shape: piece.shape } : {}),
        ...(piece.tilt !== undefined ? { tilt: piece.tilt } : {}),
        ...(piece.backColor !== undefined ? { backColor: piece.backColor } : {}),
        scale: piece.scale ?? piece.radius ?? 1,
        alpha: piece.alpha ?? 1,
      });
    }
  }
}

// ---------------------------------------------------------------------------
// Main Layered Board Render Entrypoint (Exact BG §9.3 z-order 1..9)
// ---------------------------------------------------------------------------

function drawDinoSprite(
  ctx: CanvasRenderingContext2D,
  dino: DinoRuntimeState,
  tilePx: number,
  effects: BoardRenderEffects | undefined,
  reducedMotion: boolean,
  isPreviewDimmed: boolean,
): void {
  const renderPos = effects?.dinoRenderPosById?.[dino.id] ?? dino.pos;
  const { cx, cy } = tileCenterPx(renderPos, tilePx);
  const explicitState = effects?.dinoStateById?.[dino.id];
  const isAlerted =
    dino.alertedByTwig || Boolean(effects?.alertDinoIds?.includes(dino.id));
  const resolvedState: DinoVisualState =
    explicitState ?? (isAlerted ? 'alert' : 'patrol');

  const drawOpts = {
    facing: dino.facing,
    state: resolvedState,
    squash: reducedMotion ? 0 : (effects?.dinoSquashById?.[dino.id] ?? 0),
    idleTimeMs: isPreviewDimmed ? undefined : effects?.idleTimeMs,
    reducedMotion: reducedMotion || isPreviewDimmed,
    walkFrame: effects?.dinoWalkFrameById?.[dino.id] ?? 0,
    rotationRad: reducedMotion || isPreviewDimmed ? 0 : (effects?.dinoWalkRotationById?.[dino.id] ?? 0),
  };

  if (dino.kind === 'trex') {
    drawTrex(ctx, cx, cy, tilePx, drawOpts);
  } else {
    drawRaptor(ctx, cx, cy, tilePx, drawOpts);
  }
}

/**
 * Renders the complete 8×8 Sticker Park board onto a 2D canvas context using
 * exact BG §9.3 z-order (`1..9`), grayscale-safe vision cones, strict non-spoiler
 * ghost preview, and opt-in community heatmap overlay.
 */
export function renderBoard(
  ctx: CanvasRenderingContext2D,
  options: BoardRenderOptions,
): void {
  const {
    level,
    state,
    tilePx,
    previewState = null,
    heatmap = null,
    showHeatmap = false,
    isPlanning = true,
    planPath = null,
    highlightedPlanSteps = null,
    effects,
  } = options;

  const boardPx = GRID_COLS * tilePx;
  const crossFade = ! (previewState !== null && previewState.step > 0) && effects?.crossFade
    ? effects.crossFade
    : null;
  const cfProgress = crossFade ? Math.max(0, Math.min(1, crossFade.progress)) : 1;
  const reducedMotion = Boolean(effects?.reducedMotion) || crossFade !== null;
  const isGhostActive = previewState !== null && previewState.step > 0;
  const idleTimeMs = reducedMotion || isGhostActive ? undefined : effects?.idleTimeMs;

  ctx.save();
  ctx.clearRect(0, 0, boardPx, boardPx);

  // Camera shake (only when !reducedMotion, BG §12.4)
  if (!reducedMotion && effects?.shakeOffset) {
    ctx.translate(effects.shakeOffset.x, effects.shakeOffset.y);
  }

  // --- Z-Layer 1: Ground checker ---
  for (let row = 0; row < GRID_ROWS; row += 1) {
    for (let col = 0; col < GRID_COLS; col += 1) {
      drawGroundTile(ctx, col * tilePx, row * tilePx, tilePx, col, row);
    }
  }

  // --- Z-Layer 2: Tile objects (start, fern, twig, rock, helipad, backpack) ---
  const hasBackpackNow = state.hasBackpack;
  for (let row = 0; row < GRID_ROWS; row += 1) {
    for (let col = 0; col < GRID_COLS; col += 1) {
      const tile = level.grid[row]?.[col] ?? 'ground';
      const tx = col * tilePx;
      const ty = row * tilePx;

      switch (tile) {
        case 'ground':
          break;
        case 'start':
          drawStartTile(ctx, tx, ty, tilePx);
          break;
        case 'rock':
          drawRockTile(ctx, tx, ty, tilePx, col + row);
          break;
        case 'fern':
          drawFernTile(ctx, tx, ty, tilePx, {
            idleTimeMs,
            reducedMotion,
            showPlanningGlyph: isPlanning,
          });
          break;
        case 'twig':
          drawTwigTile(ctx, tx, ty, tilePx);
          break;
        case 'backpack':
          drawBackpackTile(ctx, tx, ty, tilePx, {
            collected: hasBackpackNow,
            idleTimeMs,
            reducedMotion,
          });
          break;
        case 'helipad':
          drawHelipadTile(ctx, tx, ty, tilePx, {
            hasBackpack: hasBackpackNow,
            idleTimeMs,
            reducedMotion,
          });
          break;
      }
    }
  }

  // --- Z-Layer 3: Heatmap overlay (ONLY when showHeatmap === true & heatmap provided, BG §16.1) ---
  if (showHeatmap && heatmap !== null) {
    drawHeatmapLayer(ctx, heatmap, tilePx);
  }

  // --- Z-Layer 4: Vision cones & rock-occlusion shadow fade ---
  const baseConeAlpha = isGhostActive ? 0.55 : 1;
  if (crossFade !== null && cfProgress < 1) {
    const outConeAlpha = baseConeAlpha * (1 - cfProgress);
    const inConeAlpha = baseConeAlpha * cfProgress;
    if (outConeAlpha > 0) {
      drawVisionCones(ctx, level, crossFade.fromState.dinos, tilePx, {
        alphaScale: outConeAlpha,
        forceDashedEdge: false,
        drawRockShadows: true,
      });
    }
    if (inConeAlpha > 0) {
      drawVisionCones(ctx, level, state.dinos, tilePx, {
        alphaScale: inConeAlpha,
        forceDashedEdge: false,
        drawRockShadows: true,
      });
    }
  } else {
    drawVisionCones(ctx, level, state.dinos, tilePx, {
      alphaScale: baseConeAlpha,
      forceDashedEdge: false,
      drawRockShadows: true,
    });
  }

  // --- Z-Layer 5: Patrol routes + endpoint ticks + hollow next-tile silhouettes ---
  const isMidStepAnimation =
    (crossFade !== null && cfProgress < 1) ||
    effects?.playerRenderPos !== undefined ||
    (effects?.dinoRenderPosById !== undefined &&
      Object.keys(effects.dinoRenderPosById).length > 0);
  drawPatrolRoutesLayer(ctx, level, state, tilePx, isPlanning && !isMidStepAnimation);

  // --- Z-Layer 5b: Planned ranger trail (planning only, under all sprites) ---
  if (isPlanning && planPath) {
    drawPlanPathLayer(ctx, level.start, planPath, highlightedPlanSteps, tilePx);
  }

  // --- Z-Layer 6: Ghost preview sprites & cones (STRICT BG §9.5 — no warnings!) ---
  if (isGhostActive) {
    drawGhostPreviewLayer(ctx, level, previewState, tilePx);
  }

  // --- Z-Layers 7 & 8: Dinosaurs & Player (player above dinos except during caught lunge) ---
  const realSpriteAlpha = isGhostActive ? 0.6 : 1;
  const catchingDinoId = isGhostActive ? null : (effects?.catchingDinoId ?? null);

  const drawActorsPass = (
    passState: SimulationState,
    passEffects: BoardRenderEffects | undefined,
    alpha: number,
    passCatchingId: string | null,
  ) => {
    if (alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha = alpha;

    let catchingDino: DinoRuntimeState | null = null;
    for (const dino of passState.dinos) {
      if (passCatchingId && dino.id === passCatchingId) {
        catchingDino = dino;
        continue;
      }
      drawDinoSprite(ctx, dino, tilePx, passEffects, reducedMotion, isGhostActive);
    }

    if (!passEffects?.hidePlayer) {
      const playerPos = passEffects?.playerRenderPos ?? passState.playerPos;
      const { cx, cy } = tileCenterPx(playerPos, tilePx);
      const derivedPlayerState: PlayerVisualState = passState.isHidden
        ? 'hidden'
        : passState.hasBackpack
          ? 'carrying'
          : 'idle';
      const resolvedPlayerState = passEffects?.playerVisualState ?? derivedPlayerState;

      drawPlayer(ctx, cx, cy, tilePx, {
        facing: passState.playerFacing,
        state: resolvedPlayerState,
        hasBackpack: passState.hasBackpack,
        hopPx: reducedMotion ? 0 : (passEffects?.playerHopPx ?? 0),
        idleTimeMs,
        reducedMotion: reducedMotion || isGhostActive,
        walkFrame: passEffects?.playerWalkFrame ?? 0,
      });
    }

    if (catchingDino !== null) {
      drawDinoSprite(ctx, catchingDino, tilePx, passEffects, reducedMotion, false);
    }

    ctx.restore();
  };

  if (crossFade !== null && cfProgress < 1) {
    // BG §12.4: 120 ms reduced-motion cross-fade (`fromState` 1 -> 0, `state` 0 -> 1, zero hop/shake/confetti)
    drawActorsPass(
      crossFade.fromState,
      { reducedMotion: true },
      realSpriteAlpha * (1 - cfProgress),
      null,
    );
    const incomingEffects: BoardRenderEffects = {
      ...effects,
      playerHopPx: 0,
      reducedMotion: true,
    };
    drawActorsPass(
      state,
      incomingEffects,
      realSpriteAlpha * cfProgress,
      catchingDinoId,
    );
  } else {
    drawActorsPass(state, effects, realSpriteAlpha, catchingDinoId);
  }

  // --- Z-Layer 9: Effects (never draw caught warnings during ghost preview!) ---
  if (!isGhostActive && effects) {
    drawEffectsLayer(ctx, effects, state.playerFacing, tilePx, reducedMotion);
  }

  ctx.restore();
}

// ---------------------------------------------------------------------------
// Screen-Reader Board Summary Helper (BG §17.1)
// ---------------------------------------------------------------------------

function relativeDirectionPhrase(from: Coord, to: Coord): string {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (dx === 0 && dy === 0) return 'on your tile';
  const parts: string[] = [];
  if (dy !== 0) {
    parts.push(`${Math.abs(dy)} ${dy < 0 ? 'up' : 'down'}`);
  }
  if (dx !== 0) {
    parts.push(`${Math.abs(dx)} ${dx > 0 ? 'right' : 'left'}`);
  }
  return parts.join(', ');
}

function facingWord(facing: Direction): string {
  switch (facing) {
    case 'U':
      return 'up';
    case 'D':
      return 'down';
    case 'L':
      return 'left';
    case 'R':
      return 'right';
  }
}

/**
 * Generates a concise, plain-English screen-reader description of the current
 * 8×8 park board (BG §17.1) without leaking caught/seen spoilers during preview.
 */
export function buildBoardAriaLabel(
  level: LevelDefinition,
  state: SimulationState,
  previewState?: PreviewState | null,
  showHeatmap: boolean = false,
  heatmap?: HeatmapResponse | null,
  planPath?: readonly Coord[] | null,
): string {
  const active = previewState && previewState.step > 0 ? previewState : state;
  const parts: string[] = [];

  parts.push(`Park ${String(level.parkNumber).padStart(3, '0')}.`);
  if (previewState && previewState.step > 0) {
    parts.push(`Previewing step ${previewState.step} of ${previewState.totalSteps}.`);
  }

  const row = active.playerPos.y + 1;
  const col = active.playerPos.x + 1;
  if (coordsEqual(active.playerPos, level.start) && state.step === 0 && !previewState) {
    parts.push(`You are at the start (row ${row}, column ${col}).`);
  } else {
    parts.push(`You are at row ${row}, column ${col}.`);
  }

  if (active.isHidden) {
    parts.push('You are hidden in a fern.');
  }

  if (active.hasBackpack) {
    parts.push(
      `You have the backpack. Helipad is ${relativeDirectionPhrase(active.playerPos, level.helipad)}.`,
    );
  } else {
    parts.push(
      `Backpack is ${relativeDirectionPhrase(active.playerPos, level.backpack)}. Helipad is ${relativeDirectionPhrase(active.playerPos, level.helipad)}.`,
    );
  }

  for (const dino of active.dinos) {
    const species = dino.kind === 'trex' ? 'T-Rex' : 'Raptor';
    const dRow = dino.pos.y + 1;
    const dCol = dino.pos.x + 1;
    const facingText = dino.kind === 'trex' ? ` facing ${facingWord(dino.facing)}` : '';
    parts.push(`${dino.name} (${species}) at row ${dRow}, column ${dCol}${facingText}.`);
  }

  if (showHeatmap && heatmap) {
    parts.push(
      `Eaten here heatmap shown with ${heatmap.totalCatches} total catches today.`,
    );
  }

  const planEnd = planPath?.[planPath.length - 1];
  if (planPath && planEnd) {
    parts.push(
      `Planned path: ${planPath.length} ${planPath.length === 1 ? 'step' : 'steps'}, ending at row ${planEnd.y + 1}, column ${planEnd.x + 1}.`,
    );
  }

  return parts.join(' ');
}

export type { DinoDefinition };
export { strokeForTile };
