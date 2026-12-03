/**
 * Dino Dash — Sticker Park Canvas 2D Sprite & Tile Drawing Helpers
 * (BRANDGUIDELINE.md v1.1 §5.7, §7.3, §8, §9.2, §9.4, §12.3, §16.1, §18)
 *
 * Pure Canvas 2D vector drawing helpers using ONLY design tokens from
 * `src/brand/tokens.ts`. Zero stray hex codes, zero gradients, zero blurred glows.
 */

import { board, color } from '../../brand/tokens';
import type { Direction } from '../../shared/types';

// ---------------------------------------------------------------------------
// Typography & Color Token Utilities
// ---------------------------------------------------------------------------

export const FONT_DISPLAY =
  '"Lilita One", "Arial Rounded MT Bold", "Trebuchet MS", system-ui, sans-serif';

export const FONT_UI =
  '"Nunito", ui-rounded, "SF Pro Rounded", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

const rgbaCache = new Map<string, string>();

/**
 * Converts a `#RRGGBB` token from `src/brand/tokens.ts` into an `rgba()` string.
 * Keeps every color anchored to `tokens.ts` with zero hardcoded literals.
 */
export function hexToRgba(hex: string, alpha: number): string {
  const clamped = Math.max(0, Math.min(1, alpha));
  const roundedAlpha = Math.round(clamped * 1000) / 1000;
  const cacheKey = `${hex}:${roundedAlpha}`;
  const cached = rgbaCache.get(cacheKey);
  if (cached !== undefined) {
    return cached;
  }

  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  const parsed = Number.parseInt(clean, 16);
  const r = (parsed >> 16) & 255;
  const g = (parsed >> 8) & 255;
  const b = parsed & 255;
  const result = `rgba(${r}, ${g}, ${b}, ${roundedAlpha})`;
  rgbaCache.set(cacheKey, result);
  return result;
}

/**
 * Scales the Sticker Park outline width proportionally from the 48 px art base
 * (`2 px` at `48 px` tile size; BRANDGUIDELINE §5.7 & §7.3).
 */
export function strokeForTile(tile: number): number {
  return board.strokeAtBase * (tile / board.artBase);
}

/** Hard unblurred Sticker Park shadow fill (`canopy-900` at 18% opacity, §7.3). */
export function stickerShadowColor(): string {
  return hexToRgba(color.canopy900, 0.18);
}

/** Top-left Sticker Park crescent highlight fill (`white` at 25% opacity, §7.3). */
export function stickerHighlightColor(): string {
  return hexToRgba(color.white, 0.25);
}

/**
 * Builds a rounded-rectangle subpath with corner radius clamped safely.
 * Guarantees rounded corners (`>= 3 px` scaled) across all Canvas 2D engines.
 */
export function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
): void {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

function applyStickerStroke(
  ctx: CanvasRenderingContext2D,
  tile: number,
  dashed: boolean = false,
  strokeColor: string = color.canopy900,
  widthMultiplier: number = 1,
): void {
  const s = tile / board.artBase;
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = strokeForTile(tile) * widthMultiplier;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (dashed) {
    ctx.setLineDash([4 * s, 3 * s]);
  } else {
    ctx.setLineDash([]);
  }
}

// ---------------------------------------------------------------------------
// Tile Drawing Helpers (All 7 Park Tiles — BG §9.2, N7)
// ---------------------------------------------------------------------------

/**
 * 1. Ground tile: subtle `sand-200` / `sand-300` checkerboard + deterministic
 * tiny pebble dots so players can count tiles easily without visual clutter.
 */
export function drawGroundTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tile: number,
  col: number,
  row: number,
): void {
  const isLight = (col + row) % 2 === 0;
  ctx.fillStyle = isLight ? color.sand200 : color.sand300;
  ctx.fillRect(x, y, tile, tile);

  // Deterministic subtle pebble dots (flat, zero outline)
  const hash = (col * 29 + row * 53 + col * row * 7) % 11;
  if (hash < 6) {
    const s = tile / board.artBase;
    ctx.fillStyle = hexToRgba(color.canopy900, 0.08);
    const p1x = x + (10 + ((hash * 7) % 14)) * s;
    const p1y = y + (12 + ((hash * 11) % 22)) * s;
    ctx.beginPath();
    ctx.arc(p1x, p1y, 1.3 * s, 0, Math.PI * 2);
    ctx.fill();

    if (hash % 2 === 0) {
      const p2x = x + (28 + ((hash * 5) % 12)) * s;
      const p2y = y + (26 + ((hash * 9) % 12)) * s;
      ctx.beginPath();
      ctx.arc(p2x, p2y, 1.0 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/**
 * 2. Rock tile: chunky rounded boulder filling ~85% of the tile, `rock-500`
 * body, `rock-700` shade band, top-left 25% white crescent highlight, hard
 * unblurred drop shadow, and scaled `canopy-900` outline.
 */
export function drawRockTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tile: number,
): void {
  const s = tile / board.artBase;
  const cx = x + tile / 2;
  const cy = y + tile / 2;

  const traceBoulder = (ox: number, oy: number) => {
    ctx.beginPath();
    ctx.moveTo(cx - 14 * s + ox, cy - 15 * s + oy);
    ctx.quadraticCurveTo(cx + 2 * s + ox, cy - 21 * s + oy, cx + 15 * s + ox, cy - 12 * s + oy);
    ctx.quadraticCurveTo(cx + 21 * s + ox, cy - 1 * s + oy, cx + 17 * s + ox, cy + 12 * s + oy);
    ctx.quadraticCurveTo(cx + 6 * s + ox, cy + 20 * s + oy, cx - 12 * s + ox, cy + 17 * s + oy);
    ctx.quadraticCurveTo(cx - 21 * s + ox, cy + 8 * s + oy, cx - 18 * s + ox, cy - 6 * s + oy);
    ctx.quadraticCurveTo(cx - 17 * s + ox, cy - 12 * s + oy, cx - 14 * s + ox, cy - 15 * s + oy);
    ctx.closePath();
  };

  ctx.save();

  // Hard unblurred sticker shadow (0 / +2 px scaled)
  traceBoulder(0, 2 * s);
  ctx.fillStyle = stickerShadowColor();
  ctx.fill();

  // Main rock body
  traceBoulder(0, 0);
  ctx.fillStyle = color.rock500;
  ctx.fill();

  // Clipped lower-right shade & top-left highlight (max 2 internal regions)
  ctx.save();
  ctx.clip();

  // Lower-right shade band (`rock-700`)
  ctx.beginPath();
  ctx.moveTo(cx - 22 * s, cy + 9 * s);
  ctx.quadraticCurveTo(cx + 2 * s, cy + 6 * s, cx + 12 * s, cy - 16 * s);
  ctx.lineTo(cx + 24 * s, cy - 16 * s);
  ctx.lineTo(cx + 24 * s, cy + 24 * s);
  ctx.lineTo(cx - 22 * s, cy + 24 * s);
  ctx.closePath();
  ctx.fillStyle = color.rock700;
  ctx.fill();

  // Top-left 25% white crescent highlight
  ctx.beginPath();
  ctx.ellipse(cx - 6 * s, cy - 10 * s, 9.5 * s, 4.5 * s, -0.35, 0, Math.PI * 2);
  ctx.fillStyle = stickerHighlightColor();
  ctx.fill();

  // Single chunky facet line (within 3-line detail budget)
  ctx.beginPath();
  ctx.moveTo(cx - 7 * s, cy + 4 * s);
  ctx.quadraticCurveTo(cx + 1 * s, cy + 1 * s, cx + 6 * s, cy - 4 * s);
  ctx.strokeStyle = color.rock700;
  ctx.lineWidth = 1.6 * s;
  ctx.lineCap = 'round';
  ctx.stroke();

  ctx.restore();

  // 2 px scaled canopy-900 outline
  traceBoulder(0, 0);
  applyStickerStroke(ctx, tile);
  ctx.stroke();

  ctx.restore();
}

export interface FernTileOptions {
  readonly idleTimeMs?: number;
  readonly reducedMotion?: boolean;
  readonly showPlanningGlyph?: boolean;
}

/**
 * 3. Fern tile: 5-leaf fan (`fern-400` + `fern-200` leaf highlights + top-left
 * highlight + `canopy-900` outline) with gentle idle sway and a subtle corner
 * leaf glyph while planning (N7).
 */
export function drawFernTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tile: number,
  options: FernTileOptions = {},
): void {
  const s = tile / board.artBase;
  const cx = x + tile / 2;
  const baseY = y + tile * 0.78;
  const { idleTimeMs, reducedMotion = false, showPlanningGlyph = true } = options;

  const swayRad =
    !reducedMotion && idleTimeMs !== undefined
      ? Math.sin((idleTimeMs / 3000) * Math.PI * 2) * ((2 * Math.PI) / 180)
      : 0;

  const leafSpecs: readonly { angle: number; len: number; rx: number }[] = [
    { angle: -1.08, len: 20 * s, rx: 5.2 * s },
    { angle: -0.54, len: 24 * s, rx: 5.8 * s },
    { angle: 0, len: 27 * s, rx: 6.2 * s },
    { angle: 0.54, len: 24 * s, rx: 5.8 * s },
    { angle: 1.08, len: 20 * s, rx: 5.2 * s },
  ];

  const drawLeafShape = (len: number, rx: number) => {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-rx, -len * 0.35, -rx * 0.9, -len * 0.85, 0, -len);
    ctx.bezierCurveTo(rx * 0.9, -len * 0.85, rx, -len * 0.35, 0, 0);
    ctx.closePath();
  };

  ctx.save();
  ctx.translate(cx, baseY);
  ctx.rotate(swayRad);

  // Hard unblurred drop shadow under the 5-leaf fan
  ctx.save();
  ctx.translate(0, 2 * s);
  ctx.fillStyle = stickerShadowColor();
  for (const leaf of leafSpecs) {
    ctx.save();
    ctx.rotate(leaf.angle);
    drawLeafShape(leaf.len, leaf.rx);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // Draw outer leaves first, center leaf last so it layers naturally
  const drawOrder = [0, 4, 1, 3, 2];
  for (const idx of drawOrder) {
    const leaf = leafSpecs[idx]!;
    ctx.save();
    ctx.rotate(leaf.angle);

    drawLeafShape(leaf.len, leaf.rx);
    ctx.fillStyle = color.fern400;
    ctx.fill();

    // Inner fern-200 leaf highlight on inner 3 leaves
    if (idx >= 1 && idx <= 3) {
      drawLeafShape(leaf.len * 0.72, leaf.rx * 0.48);
      ctx.fillStyle = color.fern200;
      ctx.fill();
    }

    // Top-left 25% white crescent highlight on left-facing leaves
    if (idx <= 2) {
      ctx.beginPath();
      ctx.ellipse(-leaf.rx * 0.32, -leaf.len * 0.58, leaf.rx * 0.24, leaf.len * 0.22, -0.15, 0, Math.PI * 2);
      ctx.fillStyle = stickerHighlightColor();
      ctx.fill();
    }

    drawLeafShape(leaf.len, leaf.rx);
    applyStickerStroke(ctx, tile);
    ctx.stroke();

    ctx.restore();
  }

  // Stem knot base
  ctx.beginPath();
  ctx.arc(0, -1 * s, 3.2 * s, 0, Math.PI * 2);
  ctx.fillStyle = color.ranger500;
  ctx.fill();
  applyStickerStroke(ctx, tile, false, color.canopy900, 0.85);
  ctx.stroke();

  ctx.restore();

  // Subtle corner leaf glyph while planning (non-color hiding cue, N7)
  if (showPlanningGlyph) {
    ctx.save();
    const gx = x + tile - 8 * s;
    const gy = y + 8 * s;
    ctx.translate(gx, gy);
    ctx.rotate(0.5);
    ctx.beginPath();
    ctx.ellipse(0, 0, 2.6 * s, 4.2 * s, 0, 0, Math.PI * 2);
    ctx.fillStyle = color.fern200;
    ctx.fill();
    applyStickerStroke(ctx, tile, false, color.canopy900, 0.65);
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * 4. Twig tile: two crossed sticks forming a crisp `V` (`twig-600`, outlined,
 * top-left highlight) + crisp `)))` sound-wave mark (N7).
 */
export function drawTwigTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tile: number,
): void {
  const s = tile / board.artBase;
  const cx = x + tile * 0.46;
  const cy = y + tile * 0.56;

  const drawStick = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    thickness: number,
    fill: string,
    withOutline: boolean,
  ) => {
    const angle = Math.atan2(y2 - y1, x2 - x1);
    const len = Math.hypot(x2 - x1, y2 - y1);
    ctx.save();
    ctx.translate(x1, y1);
    ctx.rotate(angle);
    roundedRectPath(ctx, -thickness / 2, -thickness / 2, len + thickness, thickness, thickness / 2);
    ctx.fillStyle = fill;
    ctx.fill();
    if (withOutline) {
      // Top-left 25% highlight line
      ctx.beginPath();
      ctx.moveTo(2 * s, -thickness * 0.22);
      ctx.lineTo(len - 2 * s, -thickness * 0.22);
      ctx.strokeStyle = stickerHighlightColor();
      ctx.lineWidth = 1.2 * s;
      ctx.lineCap = 'round';
      ctx.stroke();

      roundedRectPath(ctx, -thickness / 2, -thickness / 2, len + thickness, thickness, thickness / 2);
      applyStickerStroke(ctx, tile, false, color.canopy900, 0.9);
      ctx.stroke();
    }
    ctx.restore();
  };

  ctx.save();

  // Hard shadow under crossed V sticks
  drawStick(cx - 12 * s, cy - 9 * s + 2 * s, cx + 2 * s, cy + 10 * s + 2 * s, 5.2 * s, stickerShadowColor(), false);
  drawStick(cx - 2 * s, cy + 10 * s + 2 * s, cx + 12 * s, cy - 8 * s + 2 * s, 5.2 * s, stickerShadowColor(), false);

  // Two crossed sticks forming a V
  drawStick(cx - 12 * s, cy - 9 * s, cx + 2 * s, cy + 10 * s, 5.2 * s, color.twig600, true);
  drawStick(cx - 2 * s, cy + 10 * s, cx + 12 * s, cy - 8 * s, 5.2 * s, color.twig600, true);

  // Crisp `)))` sound-wave mark in upper-right corner (non-color noise cue, N7)
  const waveX = x + tile * 0.64;
  const waveY = y + tile * 0.30;
  ctx.lineCap = 'round';
  const radii = [4 * s, 7.5 * s, 11 * s];
  for (let i = 0; i < radii.length; i += 1) {
    ctx.beginPath();
    ctx.arc(waveX, waveY, radii[i]!, -0.78, 0.52);
    ctx.strokeStyle = color.canopy900;
    ctx.lineWidth = 1.7 * s;
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * 5. Start tile: crisp white outer halo with hard drop shadow, soft sky-blue
 * interior tint (separating the Ranger's warm face/shirt from the base ring),
 * warm `amber-400` dashed ring, and small start flag (N7).
 */
export function drawStartTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tile: number,
): void {
  const s = tile / board.artBase;
  const cx = x + tile / 2;
  const cy = y + tile / 2;

  ctx.save();

  // Hard unblurred sticker shadow beneath the start pad
  ctx.beginPath();
  ctx.arc(cx, cy + 2.2 * s, 19.2 * s, 0, Math.PI * 2);
  ctx.fillStyle = stickerShadowColor();
  ctx.fill();

  // Crisp white circular outer halo with dark canopy outline
  ctx.beginPath();
  ctx.arc(cx, cy, 19 * s, 0, Math.PI * 2);
  ctx.fillStyle = color.white;
  ctx.fill();
  applyStickerStroke(ctx, tile, false, color.canopy900, 0.95);
  ctx.stroke();

  // Soft pale sky-blue inner tint so the Ranger's warm face & cream shirt pop cleanly
  ctx.beginPath();
  ctx.arc(cx, cy, 15.2 * s, 0, Math.PI * 2);
  ctx.fillStyle = hexToRgba(color.pack500, 0.16);
  ctx.fill();

  // Warm golden-amber dashed ring framing the inner disk
  ctx.beginPath();
  ctx.arc(cx, cy, 15.2 * s, 0, Math.PI * 2);
  ctx.strokeStyle = color.amber400;
  ctx.lineWidth = 2.6 * s;
  ctx.lineCap = 'round';
  ctx.setLineDash([5.5 * s, 3.2 * s]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Small start pennant flag (visible once the ranger steps off start)
  const poleX = cx - 4 * s;
  const poleTopY = cy - 8.5 * s;
  const poleBotY = cy + 8.5 * s;

  // Pole
  ctx.beginPath();
  ctx.moveTo(poleX, poleBotY);
  ctx.lineTo(poleX, poleTopY);
  applyStickerStroke(ctx, tile, false, color.canopy900, 0.9);
  ctx.stroke();

  // Rounded warm amber pennant
  ctx.beginPath();
  ctx.moveTo(poleX, poleTopY);
  ctx.quadraticCurveTo(poleX + 9.5 * s, poleTopY + 1 * s, poleX + 12.5 * s, poleTopY + 4.2 * s);
  ctx.quadraticCurveTo(poleX + 8.5 * s, poleTopY + 8 * s, poleX, poleTopY + 8.5 * s);
  ctx.closePath();
  ctx.fillStyle = color.amber400;
  ctx.fill();
  applyStickerStroke(ctx, tile, false, color.canopy900, 0.8);
  ctx.stroke();

  ctx.restore();
}

export interface BackpackTileOptions {
  readonly collected?: boolean;
  readonly idleTimeMs?: number;
  readonly reducedMotion?: boolean;
}

/**
 * 6. Backpack tile: `pack-500` backpack silhouette with strap & buckle, gentle
 * vertical bob (`1.5 px`, `1.6 s` loop) when active, or dashed `✓` ghost outline
 * after pickup (BG §9.2, N7).
 */
export function drawBackpackTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tile: number,
  options: BackpackTileOptions = {},
): void {
  const s = tile / board.artBase;
  const cx = x + tile / 2;
  const cy = y + tile / 2;
  const { collected = false, idleTimeMs, reducedMotion = false } = options;

  ctx.save();

  if (collected) {
    // Dashed ghost outline + ✓ check mark after pickup
    roundedRectPath(ctx, cx - 12 * s, cy - 13 * s, 24 * s, 26 * s, 6 * s);
    ctx.fillStyle = hexToRgba(color.pack500, 0.08);
    ctx.fill();
    applyStickerStroke(ctx, tile, true, hexToRgba(color.canopy900, 0.55), 0.85);
    ctx.stroke();

    // Crisp check mark
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(cx - 5.5 * s, cy + 0.5 * s);
    ctx.lineTo(cx - 1.5 * s, cy + 5 * s);
    ctx.lineTo(cx + 6.5 * s, cy - 4.5 * s);
    ctx.strokeStyle = color.ranger500;
    ctx.lineWidth = 2.6 * s;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();

    ctx.restore();
    return;
  }

  const bobY =
    !reducedMotion && idleTimeMs !== undefined
      ? Math.sin((idleTimeMs / 1600) * Math.PI * 2) * 1.5 * s
      : 0;

  // Hard unblurred sticker shadow on ground (stays anchored while pack bobs)
  roundedRectPath(ctx, cx - 12 * s, cy - 11 * s + 2 * s, 24 * s, 26 * s, 7 * s);
  ctx.fillStyle = stickerShadowColor();
  ctx.fill();

  ctx.translate(0, bobY);

  // Top carry loop
  ctx.beginPath();
  ctx.arc(cx, cy - 14 * s, 4.5 * s, Math.PI, 0);
  applyStickerStroke(ctx, tile, false, color.canopy900, 1);
  ctx.stroke();

  // Side strap ears
  roundedRectPath(ctx, cx - 15 * s, cy - 5 * s, 5 * s, 14 * s, 2.5 * s);
  ctx.fillStyle = color.sand50;
  ctx.fill();
  applyStickerStroke(ctx, tile, false, color.canopy900, 0.85);
  ctx.stroke();

  roundedRectPath(ctx, cx + 10 * s, cy - 5 * s, 5 * s, 14 * s, 2.5 * s);
  ctx.fillStyle = color.sand50;
  ctx.fill();
  applyStickerStroke(ctx, tile, false, color.canopy900, 0.85);
  ctx.stroke();

  // Main rounded pack body (`pack-500`)
  roundedRectPath(ctx, cx - 12 * s, cy - 13 * s, 24 * s, 26 * s, 7 * s);
  ctx.fillStyle = color.pack500;
  ctx.fill();

  // Top-left 25% white crescent highlight
  ctx.beginPath();
  ctx.ellipse(cx - 5 * s, cy - 8 * s, 5.5 * s, 2.6 * s, -0.25, 0, Math.PI * 2);
  ctx.fillStyle = stickerHighlightColor();
  ctx.fill();

  // Outline of main body
  roundedRectPath(ctx, cx - 12 * s, cy - 13 * s, 24 * s, 26 * s, 7 * s);
  applyStickerStroke(ctx, tile);
  ctx.stroke();

  // Top flap curve (detail line #1)
  ctx.beginPath();
  ctx.moveTo(cx - 11 * s, cy - 3 * s);
  ctx.quadraticCurveTo(cx, cy + 1 * s, cx + 11 * s, cy - 3 * s);
  applyStickerStroke(ctx, tile, false, color.canopy900, 0.85);
  ctx.stroke();

  // Front pocket outline (detail line #2)
  roundedRectPath(ctx, cx - 7.5 * s, cy + 3 * s, 15 * s, 7.5 * s, 3 * s);
  ctx.fillStyle = hexToRgba(color.white, 0.18);
  ctx.fill();
  applyStickerStroke(ctx, tile, false, color.canopy900, 0.75);
  ctx.stroke();

  // Center amber buckle (detail #3)
  roundedRectPath(ctx, cx - 3 * s, cy - 3.5 * s, 6 * s, 5 * s, 1.8 * s);
  ctx.fillStyle = color.amber400;
  ctx.fill();
  applyStickerStroke(ctx, tile, false, color.canopy900, 0.75);
  ctx.stroke();

  ctx.restore();
}

export interface HelipadTileOptions {
  readonly hasBackpack?: boolean;
  readonly idleTimeMs?: number;
  readonly reducedMotion?: boolean;
}

/**
 * 7. Helipad tile: `escape-500` circle with white dashed inner ring + `H` in
 * `canopy-900` Lilita One. Pulses an outer `escape-500` ring once the backpack
 * is collected (static double ring under reduced motion, BG §9.2 & §12.3).
 */
export function drawHelipadTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tile: number,
  options: HelipadTileOptions = {},
): void {
  const s = tile / board.artBase;
  const cx = x + tile / 2;
  const cy = y + tile / 2;
  const radius = 19.5 * s;
  const { hasBackpack = false, idleTimeMs, reducedMotion = false } = options;

  ctx.save();

  // Pulsing outer ring when backpack is collected (1.2 s loop, BG §12.3)
  if (hasBackpack) {
    if (!reducedMotion && idleTimeMs !== undefined) {
      const phase = (idleTimeMs % 1200) / 1200;
      const pulseRadius = radius + phase * 4.5 * s;
      const pulseAlpha = (1 - phase) * 0.85;
      ctx.beginPath();
      ctx.arc(cx, cy, pulseRadius, 0, Math.PI * 2);
      ctx.strokeStyle = hexToRgba(color.escape500, pulseAlpha);
      ctx.lineWidth = 2.6 * s;
      ctx.stroke();
    } else {
      // Static ready halo for reduced motion / static frames
      ctx.beginPath();
      ctx.arc(cx, cy, radius + 2.5 * s, 0, Math.PI * 2);
      ctx.strokeStyle = color.escape500;
      ctx.lineWidth = 2 * s;
      ctx.stroke();
    }
  }

  // Hard unblurred sticker shadow
  ctx.beginPath();
  ctx.arc(cx, cy + 2 * s, radius, 0, Math.PI * 2);
  ctx.fillStyle = stickerShadowColor();
  ctx.fill();

  // Main escape-500 pad circle
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = color.escape500;
  ctx.fill();

  // Top-left 25% white crescent highlight
  ctx.save();
  ctx.clip();
  ctx.beginPath();
  ctx.ellipse(cx - 6 * s, cy - 10 * s, 10 * s, 5 * s, -0.4, 0, Math.PI * 2);
  ctx.fillStyle = stickerHighlightColor();
  ctx.fill();
  ctx.restore();

  // Canopy-900 scaled outline
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  applyStickerStroke(ctx, tile);
  ctx.stroke();

  // White dashed inner ring
  ctx.beginPath();
  ctx.arc(cx, cy, radius - 4 * s, 0, Math.PI * 2);
  ctx.strokeStyle = color.white;
  ctx.lineWidth = 1.8 * s;
  ctx.lineCap = 'round';
  ctx.setLineDash([4.2 * s, 3.2 * s]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Crisp 'H' in canopy-900 Lilita One (5.92:1 contrast on escape-500)
  ctx.fillStyle = color.canopy900;
  ctx.font = `400 ${Math.round(21 * s)}px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('H', cx, cy + 1 * s);

  ctx.restore();
}

// ---------------------------------------------------------------------------
// Character Sprites (1–2 Frame Geometric Sticker Park — BG §8)
// ---------------------------------------------------------------------------

export type PlayerVisualState =
  | 'idle'
  | 'walk'
  | 'hidden'
  | 'carrying'
  | 'caught'
  | 'escaped';

export interface PlayerDrawOptions {
  readonly facing: Direction;
  readonly state?: PlayerVisualState;
  readonly hasBackpack?: boolean;
  readonly hopPx?: number;
  readonly idleTimeMs?: number;
  readonly reducedMotion?: boolean;
  readonly ghost?: boolean;
  readonly walkFrame?: 0 | 1;
}

function directionVector(facing: Direction): { dx: number; dy: number } {
  switch (facing) {
    case 'U':
      return { dx: 0, dy: -1 };
    case 'D':
      return { dx: 0, dy: 1 };
    case 'L':
      return { dx: -1, dy: 0 };
    case 'R':
      return { dx: 1, dy: 0 };
  }
}

/**
 * Draws the closed-eye hiding badge in the top-right corner of a tile (BG §8.1, N7).
 */
export function drawClosedEyeBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  tile: number,
): void {
  const s = tile / board.artBase;
  const r = 7.2 * s;

  ctx.save();
  // Hard sticker shadow
  ctx.beginPath();
  ctx.arc(cx, cy + 1.2 * s, r, 0, Math.PI * 2);
  ctx.fillStyle = stickerShadowColor();
  ctx.fill();

  // Fern-200 pill circle for crisp contrast with canopy-900 closed eyelid
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = color.fern200;
  ctx.fill();
  applyStickerStroke(ctx, tile, false, color.canopy900, 0.75);
  ctx.stroke();

  // Closed eye curve (downward U) + 2 tiny lashes
  ctx.beginPath();
  ctx.arc(cx, cy - 1 * s, 3.8 * s, 0.2, Math.PI - 0.2);
  ctx.strokeStyle = color.canopy900;
  ctx.lineWidth = 1.6 * s;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Two lashes
  ctx.beginPath();
  ctx.moveTo(cx - 2 * s, cy + 2.4 * s);
  ctx.lineTo(cx - 2.8 * s, cy + 4.1 * s);
  ctx.moveTo(cx + 2 * s, cy + 2.4 * s);
  ctx.lineTo(cx + 2.8 * s, cy + 4.1 * s);
  ctx.lineWidth = 1.2 * s;
  ctx.stroke();

  ctx.restore();
}

/**
 * Draws the Ranger's bucket hat standalone (used by `drawPlayer` and the caught
 * flying-hat arc effect in `boardRenderer.ts`).
 */
export function drawRangerHat(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  tile: number,
  facing: Direction,
  options: { readonly angleRad?: number; readonly dashed?: boolean } = {},
): void {
  const s = tile / board.artBase;
  const { dx, dy } = directionVector(facing);
  const { angleRad = 0, dashed = false } = options;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angleRad);

  // Trim directional brim (sits cleanly above the eyes so the Ranger's face reads clearly)
  ctx.beginPath();
  ctx.ellipse(dx * 2.4 * s, dy * 1.4 * s + 1.2 * s, 14.0 * s, 6.2 * s, 0, 0, Math.PI * 2);
  ctx.fillStyle = color.ranger500;
  ctx.fill();
  applyStickerStroke(ctx, tile, dashed);
  ctx.stroke();

  // Hat crown
  ctx.beginPath();
  ctx.ellipse(0, -2.4 * s, 9.6 * s, 6.6 * s, 0, 0, Math.PI * 2);
  ctx.fillStyle = color.ranger500;
  ctx.fill();

  // Top-left 25% white crescent highlight
  ctx.beginPath();
  ctx.ellipse(-3.0 * s, -5.0 * s, 4.0 * s, 1.9 * s, -0.35, 0, Math.PI * 2);
  ctx.fillStyle = stickerHighlightColor();
  ctx.fill();

  // Warm gold hat band (amber-400) curved along crown base
  ctx.beginPath();
  ctx.ellipse(0, -0.5 * s, 9.1 * s, 3.8 * s, 0, 0.12, Math.PI - 0.12);
  ctx.strokeStyle = color.amber400;
  ctx.lineWidth = 2.4 * s;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Crown outline
  ctx.beginPath();
  ctx.ellipse(0, -2.4 * s, 9.6 * s, 6.6 * s, 0, 0, Math.PI * 2);
  applyStickerStroke(ctx, tile, dashed, color.canopy900, 0.9);
  ctx.stroke();

  ctx.restore();
}

/**
 * Draws the Ranger (player avatar) centered on `(cx, cy)` (BG §8.1).
 * Oversized `ranger-500` bucket hat with directional brim, `sand-50` shirt,
 * big round upright eyes, optional blue backpack strap, hidden fern squat +
 * closed-eye badge, caught `× ×` eyes, or escaped wave.
 */
export function drawPlayer(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  tile: number,
  options: PlayerDrawOptions,
): void {
  const s = tile / board.artBase;
  const {
    facing,
    state = 'idle',
    hasBackpack = false,
    hopPx = 0,
    idleTimeMs,
    reducedMotion = false,
    ghost = false,
    walkFrame = 0,
  } = options;

  const { dx, dy } = directionVector(facing);
  const carrying = hasBackpack || state === 'carrying';
  const idleBob =
    !reducedMotion && idleTimeMs !== undefined && state !== 'hidden' && state !== 'caught'
      ? Math.sin((idleTimeMs / 1800) * Math.PI * 2) * 1.1 * s
      : 0;
  const totalLift = (reducedMotion ? 0 : hopPx * s) + idleBob;

  ctx.save();

  // Ground drop shadow (hard unblurred, shrinks subtly while hopping)
  const shadowScale = Math.max(0.7, 1 - totalLift / (16 * s));
  ctx.beginPath();
  ctx.ellipse(
    cx,
    cy + 14.5 * s,
    12.5 * s * shadowScale,
    5.5 * s * shadowScale,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fillStyle = stickerShadowColor();
  ctx.fill();

  const bodyY = cy - totalLift;

  if (state === 'hidden') {
    // Squat low inside fern: warm face + peeking eyes clearly visible under hat brim
    const squatY = bodyY + 4.5 * s;

    ctx.beginPath();
    ctx.arc(cx, squatY + 1.8 * s, 8.4 * s, 0, Math.PI * 2);
    ctx.fillStyle = color.sand200;
    ctx.fill();
    applyStickerStroke(ctx, tile, ghost);
    ctx.stroke();

    // Crisp dot eyes peeking directly below the front hat brim
    const eyeShiftX = dx * 2.0 * s;
    const eyeY = squatY + 3.4 * s;
    for (const ex of [-3.1 * s, 3.1 * s]) {
      ctx.beginPath();
      ctx.arc(cx + ex + eyeShiftX, eyeY, 2.0 * s, 0, Math.PI * 2);
      ctx.fillStyle = color.canopy900;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx + ex + eyeShiftX - 0.6 * s, eyeY - 0.6 * s, 0.7 * s, 0, Math.PI * 2);
      ctx.fillStyle = color.white;
      ctx.fill();
    }

    drawRangerHat(ctx, cx, squatY - 5.5 * s, tile, facing, { dashed: ghost });

    // Drawn closed-eye SVG-style badge at top-right of tile (BG §8.1, N7)
    if (!ghost) {
      drawClosedEyeBadge(ctx, cx + 14.5 * s, cy - 14.5 * s, tile);
    }

    ctx.restore();
    return;
  }

  // Optional backpack peeking behind ranger when carrying
  if (carrying) {
    const packOffsetX = facing === 'R' ? -10 * s : facing === 'L' ? 10 * s : 0;
    const packOffsetY = facing === 'U' ? 7 * s : 4 * s;
    roundedRectPath(
      ctx,
      cx + packOffsetX - 6.5 * s,
      bodyY + packOffsetY - 6 * s,
      13 * s,
      13 * s,
      4 * s,
    );
    ctx.fillStyle = color.pack500;
    ctx.fill();
    applyStickerStroke(ctx, tile, ghost, color.canopy900, 0.9);
    ctx.stroke();
  }

  // Little boots (2-frame stride offset when walking)
  const footSwing = state === 'walk' ? (walkFrame === 0 ? 1.8 * s : -1.8 * s) : 0;
  ctx.fillStyle = color.canopy900;
  ctx.beginPath();
  ctx.ellipse(cx - 4.2 * s, bodyY + 12.6 * s + footSwing * 0.4, 3.1 * s, 2.2 * s, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + 4.2 * s, bodyY + 12.6 * s - footSwing * 0.4, 3.1 * s, 2.2 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  // Escaped waving arm
  if (state === 'escaped') {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx + 8.5 * s, bodyY + 4 * s);
    ctx.lineTo(cx + 14.5 * s, bodyY - 5 * s);
    ctx.strokeStyle = color.canopy900;
    ctx.lineWidth = 5.2 * s;
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx + 8.5 * s, bodyY + 4 * s);
    ctx.lineTo(cx + 14.5 * s, bodyY - 5 * s);
    ctx.strokeStyle = color.sand50;
    ctx.lineWidth = 2.6 * s;
    ctx.stroke();
    ctx.restore();
  }

  // Compact ranger shirt / shoulders (`sand-50`) cleanly below the head
  roundedRectPath(ctx, cx - 9.5 * s, bodyY + 2.2 * s, 19 * s, 10.2 * s, 5 * s);
  ctx.fillStyle = color.sand50;
  ctx.fill();

  // Crisp ranger-500 neckerchief V below the chin so the shirt reads unmistakably as clothing
  ctx.beginPath();
  ctx.moveTo(cx - 3.8 * s, bodyY + 5.2 * s);
  ctx.lineTo(cx + 3.8 * s, bodyY + 5.2 * s);
  ctx.lineTo(cx, bodyY + 9.2 * s);
  ctx.closePath();
  ctx.fillStyle = color.ranger500;
  ctx.fill();

  // Blue backpack strap across shirt when carrying
  if (carrying) {
    ctx.beginPath();
    ctx.moveTo(cx - 6.8 * s, bodyY + 3 * s);
    ctx.lineTo(cx + 6.2 * s, bodyY + 11.4 * s);
    ctx.strokeStyle = color.pack500;
    ctx.lineWidth = 3.0 * s;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Tiny amber buckle accent on strap
    ctx.beginPath();
    ctx.arc(cx - 0.3 * s, bodyY + 7.2 * s, 1.4 * s, 0, Math.PI * 2);
    ctx.fillStyle = color.amber400;
    ctx.fill();
  }

  roundedRectPath(ctx, cx - 9.5 * s, bodyY + 2.2 * s, 19 * s, 10.2 * s, 5 * s);
  applyStickerStroke(ctx, tile, ghost);
  ctx.stroke();

  // Warm biscuit-toned character face (`sand-200`) distinct from the shirt and token background
  ctx.beginPath();
  ctx.arc(cx, bodyY - 2.0 * s, 8.2 * s, 0, Math.PI * 2);
  ctx.fillStyle = color.sand200;
  ctx.fill();
  applyStickerStroke(ctx, tile, ghost, color.canopy900, 0.9);
  ctx.stroke();

  // Character eyes & subtle cheeks peeking clearly beneath the front hat brim
  const eyeShiftX = dx * 1.2 * s;
  const eyeY = bodyY + 0.4 * s + (dy > 0 ? 0.8 * s : 0);

  if (state === 'caught') {
    // Caught `× ×` eyes + surprised O mouth
    ctx.strokeStyle = color.canopy900;
    ctx.lineWidth = 1.8 * s;
    ctx.lineCap = 'round';
    for (const ex of [-3.2 * s, 3.2 * s]) {
      const x0 = cx + ex;
      ctx.beginPath();
      ctx.moveTo(x0 - 1.7 * s, eyeY - 1.7 * s);
      ctx.lineTo(x0 + 1.7 * s, eyeY + 1.7 * s);
      ctx.moveTo(x0 + 1.7 * s, eyeY - 1.7 * s);
      ctx.lineTo(x0 - 1.7 * s, eyeY + 1.7 * s);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(cx, eyeY + 3.6 * s, 1.6 * s, 0, Math.PI * 2);
    ctx.fillStyle = color.canopy900;
    ctx.fill();
  } else if (facing !== 'U' || state === 'escaped') {
    // Subtle warm cheek blush dots tucked cleanly inside the face edge
    ctx.fillStyle = hexToRgba(color.rex500, 0.28);
    for (const chx of [-4.2 * s, 4.2 * s]) {
      ctx.beginPath();
      ctx.arc(cx + chx + eyeShiftX * 0.5, eyeY + 2.1 * s, 1.35 * s, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp solid dark eyes with white catchlights — legible even at 40 px tile size
    for (const ex of [-2.9 * s, 2.9 * s]) {
      ctx.beginPath();
      ctx.arc(cx + ex + eyeShiftX, eyeY, 2.0 * s, 0, Math.PI * 2);
      ctx.fillStyle = color.canopy900;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(cx + ex + eyeShiftX - 0.55 * s, eyeY - 0.6 * s, 0.7 * s, 0, Math.PI * 2);
      ctx.fillStyle = color.white;
      ctx.fill();
    }
  }

  // Bucket hat sits clearly above the eyes (flies off via hatArc when caught)
  if (state !== 'caught') {
    drawRangerHat(ctx, cx, bodyY - 10.4 * s, tile, facing, { dashed: ghost });
  }

  ctx.restore();
}

// ---------------------------------------------------------------------------
// Dinosaurs — Big Rex & Dot (BG §8.2, §8.3)
// ---------------------------------------------------------------------------

export type DinoVisualState = 'patrol' | 'alert' | 'chomp' | 'pounce';

export interface DinoDrawOptions {
  readonly facing: Direction;
  readonly state?: DinoVisualState;
  readonly squash?: number;
  readonly idleTimeMs?: number;
  readonly reducedMotion?: boolean;
  readonly ghost?: boolean;
  readonly walkFrame?: 0 | 1;
  /** Hollow outlined silhouette used on the dino's next patrol tile (BG §9.4). */
  readonly hollowOutline?: boolean;
}

/**
 * Draws an `amber-400` exclamation badge (`!`) above an alerted dinosaur (BG §8.2, §9.4).
 */
export function drawAlertBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  tile: number,
): void {
  const s = tile / board.artBase;
  const r = 7.5 * s;

  ctx.save();
  // Hard sticker shadow
  ctx.beginPath();
  ctx.arc(cx, cy + 1.5 * s, r, 0, Math.PI * 2);
  ctx.fillStyle = stickerShadowColor();
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = color.amber400;
  ctx.fill();
  applyStickerStroke(ctx, tile, false, color.canopy900, 0.85);
  ctx.stroke();

  // Crisp `!` in canopy-900 (8.18:1 AAA contrast on amber-400)
  ctx.fillStyle = color.canopy900;
  ctx.font = `400 ${Math.round(12 * s)}px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('!', cx, cy + 0.5 * s);
  ctx.restore();
}

/**
 * Draws Big Rex (T-Rex) centered on `(cx, cy)` (BG §8.2).
 * Heavy rounded `rex-500` body, `sand-50` belly patch, tiny arms, sleepy-grumpy
 * upright brows, and unmistakable snout facing direction.
 */
export function drawTrex(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  tile: number,
  options: DinoDrawOptions,
): void {
  const s = tile / board.artBase;
  const {
    facing,
    state = 'patrol',
    squash = 0,
    idleTimeMs,
    reducedMotion = false,
    ghost = false,
    walkFrame = 0,
    hollowOutline = false,
  } = options;

  const breathScale =
    !reducedMotion && idleTimeMs !== undefined && !hollowOutline
      ? 1 + Math.sin((idleTimeMs / 2400) * Math.PI * 2) * 0.02
      : 1;
  const squashY = 1 - Math.max(0, Math.min(1, squash)) * 0.10;
  const squashX = 1 + Math.max(0, Math.min(1, squash)) * 0.08;

  ctx.save();

  if (hollowOutline) {
    // 40% hollow silhouette on next patrol tile (BG §9.4)
    ctx.beginPath();
    ctx.ellipse(cx, cy, 17.5 * s, 15.5 * s, 0, 0, Math.PI * 2);
    applyStickerStroke(ctx, tile, true, color.rex500, 1.0);
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Ground sticker shadow (sized to anchor the larger main hazard)
  ctx.beginPath();
  ctx.ellipse(cx, cy + 17.8 * s, 18.8 * s, 6.2 * s, 0, 0, Math.PI * 2);
  ctx.fillStyle = stickerShadowColor();
  ctx.fill();

  ctx.translate(cx, cy);
  ctx.scale(breathScale * squashX, breathScale * squashY);

  const isHorizontal = facing === 'L' || facing === 'R';
  const flipX = facing === 'L' ? -1 : 1;
  const stompOffset = state === 'patrol' ? (walkFrame === 0 ? 1.4 * s : -1.4 * s) : 0;

  if (isHorizontal) {
    // --- Side 3/4 view (L / R) — mirror body X, keep eyes/brows upright ---
    ctx.save();
    ctx.scale(flipX, 1);

    // Longer, tapering T-Rex tail extending clearly behind the torso to balance the big head
    ctx.beginPath();
    ctx.moveTo(-6.5 * s, 10.2 * s);
    ctx.quadraticCurveTo(-17.8 * s, 10.6 * s, -23.0 * s, 0.2 * s);
    ctx.quadraticCurveTo(-16.5 * s, 2.2 * s, -7.2 * s, -1.6 * s);
    ctx.closePath();
    ctx.fillStyle = color.rex500;
    ctx.fill();
    applyStickerStroke(ctx, tile, ghost);
    ctx.stroke();

    // Heavy stomp feet (scaled up for boss presence)
    roundedRectPath(ctx, -9.2 * s, 10.2 * s + stompOffset * 0.5, 7.6 * s, 7.6 * s, 3.4 * s);
    ctx.fillStyle = color.rex500;
    ctx.fill();
    applyStickerStroke(ctx, tile, ghost, color.canopy900, 0.95);
    ctx.stroke();

    roundedRectPath(ctx, 2.2 * s, 10.2 * s - stompOffset * 0.5, 7.6 * s, 7.6 * s, 3.4 * s);
    ctx.fillStyle = color.rex500;
    ctx.fill();
    applyStickerStroke(ctx, tile, ghost, color.canopy900, 0.95);
    ctx.stroke();

    // Heavy rounded body (~17% larger to hold the tile with stronger presence)
    ctx.beginPath();
    ctx.ellipse(-0.5 * s, 4.6 * s, 14.0 * s, 12.2 * s, -0.1, 0, Math.PI * 2);
    ctx.fillStyle = color.rex500;
    ctx.fill();

    // Sand-50 belly patch clipped smoothly on the front flank
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(-0.5 * s, 4.6 * s, 14.0 * s, 12.2 * s, -0.1, 0, Math.PI * 2);
    ctx.clip();
    ctx.beginPath();
    ctx.ellipse(5.2 * s, 7.8 * s, 8.2 * s, 6.8 * s, 0.14, 0, Math.PI * 2);
    ctx.fillStyle = color.sand50;
    ctx.fill();
    ctx.restore();

    ctx.beginPath();
    ctx.ellipse(-0.5 * s, 4.6 * s, 14.0 * s, 12.2 * s, -0.1, 0, Math.PI * 2);
    applyStickerStroke(ctx, tile, ghost);
    ctx.stroke();

    // Clearly defined filled foreground T-Rex arm with sharp dark outline & tiny two-finger claws
    ctx.beginPath();
    ctx.moveTo(4.0 * s, 2.6 * s);
    ctx.quadraticCurveTo(9.2 * s, 2.2 * s, 12.6 * s, 4.4 * s);
    ctx.lineTo(14.8 * s, 3.9 * s);
    ctx.lineTo(13.8 * s, 5.7 * s);
    ctx.lineTo(15.0 * s, 6.9 * s);
    ctx.lineTo(12.2 * s, 7.5 * s);
    ctx.quadraticCurveTo(8.2 * s, 7.8 * s, 3.8 * s, 6.2 * s);
    ctx.closePath();
    ctx.fillStyle = color.rex500;
    ctx.fill();
    applyStickerStroke(ctx, tile, ghost, color.canopy900, 1.0);
    ctx.stroke();

    // Huge rounded head & snout pointing +X (~17% larger, crisp facial readability on mobile)
    if (state === 'chomp') {
      // Wide open chomp jaws with crisp teeth
      roundedRectPath(ctx, -6.5 * s, -19.2 * s, 26.8 * s, 12.6 * s, 6.2 * s);
      ctx.fillStyle = color.rex500;
      ctx.fill();
      applyStickerStroke(ctx, tile, ghost);
      ctx.stroke();

      // Lower jaw swung down
      roundedRectPath(ctx, -0.5 * s, -3.2 * s, 18.6 * s, 7.4 * s, 3.6 * s);
      ctx.fillStyle = color.rex500;
      ctx.fill();
      applyStickerStroke(ctx, tile, ghost);
      ctx.stroke();

      // Bold white teeth nubs
      ctx.fillStyle = color.white;
      for (const tx of [5.0 * s, 10.6 * s, 16.0 * s]) {
        ctx.beginPath();
        ctx.arc(tx, -6.6 * s, 2.3 * s, 0, Math.PI);
        ctx.fill();
        applyStickerStroke(ctx, tile, ghost, color.canopy900, 0.55);
        ctx.stroke();
      }
    } else {
      roundedRectPath(ctx, -6.5 * s, -18.4 * s, 26.8 * s, 16.0 * s, 7.4 * s);
      ctx.fillStyle = color.rex500;
      ctx.fill();

      // Top-left 25% white highlight on snout/head
      ctx.beginPath();
      ctx.ellipse(2.8 * s, -13.8 * s, 8.6 * s, 3.2 * s, -0.12, 0, Math.PI * 2);
      ctx.fillStyle = stickerHighlightColor();
      ctx.fill();

      roundedRectPath(ctx, -6.5 * s, -18.4 * s, 26.8 * s, 16.0 * s, 7.4 * s);
      applyStickerStroke(ctx, tile, ghost);
      ctx.stroke();

      // Crisp smile line + two bold white outlined teeth nubs
      ctx.beginPath();
      ctx.moveTo(6.2 * s, -6.0 * s);
      ctx.lineTo(18.6 * s, -6.0 * s);
      applyStickerStroke(ctx, tile, ghost, color.canopy900, 0.85);
      ctx.stroke();

      ctx.fillStyle = color.white;
      for (const tx of [10.4 * s, 15.2 * s]) {
        ctx.beginPath();
        ctx.arc(tx, -5.6 * s, 2.0 * s, 0, Math.PI);
        ctx.closePath();
        ctx.fill();
        applyStickerStroke(ctx, tile, ghost, color.canopy900, 0.55);
        ctx.stroke();
      }
    }

    // Nostril dot on snout
    ctx.beginPath();
    ctx.arc(15.2 * s, -13.2 * s, 1.5 * s, 0, Math.PI * 2);
    ctx.fillStyle = color.canopy900;
    ctx.fill();

    ctx.restore();

    // Upright sleepy-grumpy eye & brow (drawn in un-flipped coordinates so never upside down)
    const eyeX = flipX * 4.5 * s;
    const eyeY = -12.0 * s;
    ctx.beginPath();
    ctx.arc(eyeX, eyeY, 3.6 * s, 0, Math.PI * 2);
    ctx.fillStyle = color.white;
    ctx.fill();
    applyStickerStroke(ctx, tile, ghost, color.canopy900, 0.55);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(eyeX + flipX * 1.1 * s, eyeY, 1.95 * s, 0, Math.PI * 2);
    ctx.fillStyle = color.canopy900;
    ctx.fill();

    // Sleepy-grumpy angled eyebrow
    ctx.beginPath();
    ctx.moveTo(eyeX - flipX * 4.3 * s, eyeY - 4.1 * s);
    ctx.lineTo(eyeX + flipX * 3.9 * s, eyeY - 2.4 * s);
    ctx.strokeStyle = color.canopy900;
    ctx.lineWidth = 2.3 * s;
    ctx.lineCap = 'round';
    ctx.stroke();
  } else {
    // --- Vertical 3/4 view (U / D) — scaled up ~16% with longer tail & outlined tiny side arms ---
    const facingDown = facing === 'D';
    const snoutDir = facingDown ? 1 : -1;

    // Longer tapering tail protruding opposite snout
    ctx.beginPath();
    ctx.moveTo(-4.8 * s, -snoutDir * 8.5 * s);
    ctx.quadraticCurveTo(0, -snoutDir * 23.2 * s, 4.8 * s, -snoutDir * 8.5 * s);
    ctx.closePath();
    ctx.fillStyle = color.rex500;
    ctx.fill();
    applyStickerStroke(ctx, tile, ghost);
    ctx.stroke();

    // Heavy round body
    ctx.beginPath();
    ctx.ellipse(0, -snoutDir * 1 * s, 16.0 * s, 13.8 * s, 0, 0, Math.PI * 2);
    ctx.fillStyle = color.rex500;
    ctx.fill();

    if (facingDown) {
      // Sand-50 belly patch visible from front
      ctx.beginPath();
      ctx.ellipse(0, 6.8 * s, 8.2 * s, 6.4 * s, 0, 0, Math.PI * 2);
      ctx.fillStyle = color.sand50;
      ctx.fill();
    }

    ctx.beginPath();
    ctx.ellipse(0, -snoutDir * 1 * s, 16.0 * s, 13.8 * s, 0, 0, Math.PI * 2);
    applyStickerStroke(ctx, tile, ghost);
    ctx.stroke();

    // Defined filled tiny side arms with crisp dark outlines
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 12.2 * s, snoutDir * 1.0 * s);
      ctx.quadraticCurveTo(side * 17.5 * s, snoutDir * 2.5 * s, side * 18.2 * s, snoutDir * 6.4 * s);
      ctx.lineTo(side * 15.0 * s, snoutDir * 7.0 * s);
      ctx.quadraticCurveTo(side * 13.8 * s, snoutDir * 4.5 * s, side * 11.4 * s, snoutDir * 4.2 * s);
      ctx.closePath();
      ctx.fillStyle = color.rex500;
      ctx.fill();
      applyStickerStroke(ctx, tile, ghost, color.canopy900, 0.95);
      ctx.stroke();
    }

    // Large rounded snout/head protruding toward facing direction
    const headY = facingDown ? -3.8 * s : -12.8 * s;
    const headH = state === 'chomp' ? 19.6 * s : 17.0 * s;
    roundedRectPath(ctx, -13.0 * s, headY, 26.0 * s, headH, 8.4 * s);
    ctx.fillStyle = color.rex500;
    ctx.fill();

    // Top-left 25% white highlight
    ctx.beginPath();
    ctx.ellipse(-4.5 * s, headY + 5.0 * s, 6.2 * s, 2.8 * s, -0.25, 0, Math.PI * 2);
    ctx.fillStyle = stickerHighlightColor();
    ctx.fill();

    roundedRectPath(ctx, -13.0 * s, headY, 26.0 * s, headH, 8.4 * s);
    applyStickerStroke(ctx, tile, ghost);
    ctx.stroke();

    // Upright eyes + sleepy-grumpy brows
    const eyeY = facingDown ? headY + 6.2 * s : headY + 10.6 * s;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(side * 5.8 * s, eyeY, 3.2 * s, 0, Math.PI * 2);
      ctx.fillStyle = color.white;
      ctx.fill();
      applyStickerStroke(ctx, tile, ghost, color.canopy900, 0.55);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(side * 5.8 * s, eyeY + snoutDir * 0.8 * s, 1.75 * s, 0, Math.PI * 2);
      ctx.fillStyle = color.canopy900;
      ctx.fill();

      // Grumpy brow angled inward
      ctx.beginPath();
      ctx.moveTo(side * 9.2 * s, eyeY - 3.6 * s);
      ctx.lineTo(side * 2.4 * s, eyeY - 2.0 * s);
      ctx.strokeStyle = color.canopy900;
      ctx.lineWidth = 2.1 * s;
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    // Nostrils / chomp mouth on front of snout
    const tipY = facingDown ? headY + headH - 4.0 * s : headY + 4.0 * s;
    if (facingDown && state === 'chomp') {
      roundedRectPath(ctx, -7.2 * s, tipY - 3.4 * s, 14.4 * s, 6.2 * s, 2.8 * s);
      ctx.fillStyle = color.chomp700;
      ctx.fill();
      ctx.fillStyle = color.white;
      ctx.beginPath();
      ctx.arc(-3.4 * s, tipY - 2.8 * s, 1.8 * s, 0, Math.PI);
      ctx.arc(3.4 * s, tipY - 2.8 * s, 1.8 * s, 0, Math.PI);
      ctx.fill();
    } else {
      ctx.fillStyle = color.canopy900;
      ctx.beginPath();
      ctx.arc(-3.4 * s, tipY, 1.5 * s, 0, Math.PI * 2);
      ctx.arc(3.4 * s, tipY, 1.5 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();

  // Separate alert `!` badge cleanly in top-right tile corner
  if (state === 'alert') {
    drawAlertBadge(ctx, cx + 15.5 * s, cy - 16.0 * s, tile);
  }
}

/**
 * Draws Dot (Raptor) centered on `(cx, cy)` (BG §8.3).
 * Elongated predatory `raptor-500` silhouette scaled to hold the tile: flat brow,
 * extended toothed snout, swept `amber-400` dorsal stripes, serrated tail,
 * muscular hind legs with signature sickle claw, clawed forelimb, and corner `!`
 * alert badge separated cleanly from the head.
 */
export function drawRaptor(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  tile: number,
  options: DinoDrawOptions,
): void {
  const s = tile / board.artBase;
  const {
    facing,
    state = 'patrol',
    squash = 0,
    idleTimeMs,
    reducedMotion = false,
    ghost = false,
    walkFrame = 0,
    hollowOutline = false,
  } = options;

  const breathScale =
    !reducedMotion && idleTimeMs !== undefined && !hollowOutline
      ? 1 + Math.sin((idleTimeMs / 2100) * Math.PI * 2) * 0.02
      : 1;
  const squashY = 1 - Math.max(0, Math.min(1, squash)) * 0.07;
  const squashX = 1 + Math.max(0, Math.min(1, squash)) * 0.06;
  const isPounce = state === 'pounce' || state === 'chomp';
  const isAlert = state === 'alert';

  ctx.save();

  if (hollowOutline) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, 15.5 * s, 12.5 * s, 0, 0, Math.PI * 2);
    applyStickerStroke(ctx, tile, true, color.raptor500, 1.0);
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Hard sticker shadow on ground (wider to match chunkier raptor silhouette)
  ctx.beginPath();
  ctx.ellipse(cx, cy + 16.0 * s, 16.5 * s, 5.2 * s, 0, 0, Math.PI * 2);
  ctx.fillStyle = stickerShadowColor();
  ctx.fill();

  const pounceLift = isPounce ? -3.2 * s : 0;
  ctx.translate(cx, cy + pounceLift);
  ctx.scale(breathScale * squashX, breathScale * squashY);

  const flipX = facing === 'L' ? -1 : 1;
  const scurry = state === 'patrol' ? (walkFrame === 0 ? 2.0 * s : -2.0 * s) : 0;
  const vt = facing === 'U' ? -1.8 * s : facing === 'D' ? 1.8 * s : 0;

  // --- Predatory raptor body (mirrored horizontally for L vs R; subtle tilt for U/D) ---
  ctx.save();
  ctx.scale(flipX, 1);

  // Far hind leg (tucked behind torso for stride depth)
  ctx.beginPath();
  ctx.moveTo(-4.0 * s, 5.5 * s);
  ctx.lineTo(-7.2 * s - scurry * 0.8, 10.5 * s);
  ctx.lineTo(-4.5 * s - scurry, 14.8 * s);
  ctx.lineTo(-1.0 * s - scurry, 14.8 * s);
  ctx.lineTo(-3.2 * s - scurry * 0.8, 10.4 * s);
  ctx.lineTo(0.2 * s, 6.2 * s);
  ctx.closePath();
  ctx.fillStyle = color.canopy700;
  ctx.fill();
  applyStickerStroke(ctx, tile, ghost, color.canopy900, 0.9);
  ctx.stroke();

  // Continuous raptor silhouette: serrated tail -> back -> S-neck -> flat brow -> long snout -> lower jaw -> lean chest
  const traceRaptorBody = () => {
    ctx.beginPath();
    // Pointed rigid balance tail tip
    ctx.moveTo(-22.2 * s, -5.8 * s);
    // Upper tail edge with two crisp reptilian dorsal notches
    ctx.lineTo(-15.2 * s, -3.6 * s);
    ctx.lineTo(-13.8 * s, -6.2 * s);
    ctx.lineTo(-11.2 * s, -2.9 * s);
    ctx.lineTo(-9.6 * s, -5.4 * s);
    ctx.lineTo(-6.8 * s, -2.2 * s);
    // Lean arched predatory back into S-curved neck
    ctx.quadraticCurveTo(-1.5 * s, -3.4 * s + vt * 0.25, 2.8 * s, -2.8 * s + vt * 0.3);
    ctx.quadraticCurveTo(4.6 * s, -8.5 * s + vt * 0.4, 2.2 * s, -13.6 * s + vt * 0.5);
    // Flat, sharp predatory brow ridge (no detached floating crest)
    ctx.lineTo(10.6 * s, -14.2 * s + vt * 0.5);
    // Elongated, narrow squared-off raptor snout
    ctx.quadraticCurveTo(15.2 * s, -12.6 * s + vt * 0.55, 21.0 * s, -10.8 * s + vt * 0.6);
    ctx.quadraticCurveTo(22.2 * s, -9.1 * s + vt * 0.6, 20.7 * s, -7.4 * s + vt * 0.6);
    // Jaw notch (distinct slightly-parted predatory snarl; wider open bite when pouncing)
    if (isPounce) {
      ctx.lineTo(11.6 * s, -6.5 * s + vt * 0.55);
      ctx.lineTo(18.6 * s, -2.0 * s + vt * 0.6);
      ctx.quadraticCurveTo(17.8 * s, -0.4 * s + vt * 0.6, 15.8 * s, -0.7 * s + vt * 0.6);
      ctx.lineTo(9.4 * s, -2.3 * s + vt * 0.5);
    } else {
      ctx.lineTo(12.2 * s, -6.4 * s + vt * 0.55);
      ctx.lineTo(19.0 * s, -4.1 * s + vt * 0.6);
      ctx.quadraticCurveTo(18.2 * s, -2.4 * s + vt * 0.6, 15.8 * s, -2.6 * s + vt * 0.6);
      ctx.lineTo(9.6 * s, -3.2 * s + vt * 0.5);
    }
    // Lean throat, forward chest, and tapered underside back to tail tip
    ctx.quadraticCurveTo(7.4 * s, -0.2 * s + vt * 0.4, 7.6 * s, 4.2 * s + vt * 0.3);
    ctx.quadraticCurveTo(5.2 * s, 9.4 * s + vt * 0.2, -2.5 * s, 9.2 * s + vt * 0.2);
    ctx.quadraticCurveTo(-11.5 * s, 7.6 * s, -22.2 * s, -5.8 * s);
    ctx.closePath();
  };

  // Fill main body
  traceRaptorBody();
  ctx.fillStyle = color.raptor500;
  ctx.fill();

  // Clipped interior markings: sleek ventral strip, amber raptor tiger-stripes, snout highlight
  ctx.save();
  traceRaptorBody();
  ctx.clip();

  // Sleek narrow ventral cream strip (reptilian underbelly, not a plump bird chest)
  ctx.beginPath();
  ctx.moveTo(9.0 * s, -3.0 * s + vt * 0.4);
  ctx.quadraticCurveTo(6.2 * s, 6.2 * s + vt * 0.25, -4.5 * s, 8.2 * s + vt * 0.2);
  ctx.lineTo(10.0 * s, 11.0 * s);
  ctx.lineTo(12.0 * s, -2.0 * s);
  ctx.closePath();
  ctx.fillStyle = color.sand50;
  ctx.fill();

  // Swept amber-400 dorsal tiger stripes (head nape, back, tail base)
  ctx.fillStyle = color.amber400;
  // Nape stripe behind brow
  ctx.beginPath();
  ctx.moveTo(1.8 * s, -14.5 * s + vt * 0.5);
  ctx.lineTo(6.6 * s, -14.5 * s + vt * 0.5);
  ctx.lineTo(4.0 * s, -9.2 * s + vt * 0.45);
  ctx.lineTo(1.2 * s, -10.8 * s + vt * 0.45);
  ctx.closePath();
  ctx.fill();

  // Back stripes
  for (const bx of [-2.2, -7.0, -12.0]) {
    ctx.beginPath();
    ctx.moveTo(bx * s, -6.5 * s);
    ctx.lineTo((bx + 2.8) * s, -6.5 * s);
    ctx.lineTo((bx + 0.8) * s, 1.8 * s);
    ctx.lineTo((bx - 1.4) * s, 1.2 * s);
    ctx.closePath();
    ctx.fill();
  }

  // Top-left 25% Sticker Park highlight along snout bridge
  ctx.beginPath();
  ctx.ellipse(13.0 * s, -12.0 * s + vt * 0.55, 5.2 * s, 1.5 * s, 0.14, 0, Math.PI * 2);
  ctx.fillStyle = stickerHighlightColor();
  ctx.fill();

  ctx.restore();

  // Open mouth dark crimson interior (screams predator, never bird)
  ctx.beginPath();
  ctx.moveTo(20.4 * s, -7.4 * s + vt * 0.6);
  ctx.lineTo(12.0 * s, -6.4 * s + vt * 0.55);
  ctx.lineTo(isPounce ? 18.4 * s : 18.8 * s, (isPounce ? -2.2 : -4.2) * s + vt * 0.6);
  ctx.closePath();
  ctx.fillStyle = color.chomp700;
  ctx.fill();

  // Crisp outer sticker stroke over the entire raptor silhouette
  traceRaptorBody();
  applyStickerStroke(ctx, tile, ghost);
  ctx.stroke();

  // Two crisp tiny white upper teeth drawn inside the parted jaw after the outline so they flash cleanly
  ctx.fillStyle = color.white;
  for (const tx of [15.4, 18.4]) {
    ctx.beginPath();
    ctx.moveTo((tx - 1.0) * s, -6.6 * s + vt * 0.58);
    ctx.lineTo((tx + 1.0) * s, -6.8 * s + vt * 0.58);
    ctx.lineTo(tx * s, (isPounce ? -4.1 : -4.8) * s + vt * 0.58);
    ctx.closePath();
    ctx.fill();
  }

  // Tiny clawed raptor forelimb tucked forward under chest
  ctx.beginPath();
  ctx.moveTo(6.6 * s, 3.2 * s + vt * 0.3);
  ctx.lineTo(11.2 * s, 4.6 * s + vt * 0.3);
  ctx.lineTo(12.6 * s, 7.2 * s + vt * 0.3);
  ctx.moveTo(11.2 * s, 4.6 * s + vt * 0.3);
  ctx.lineTo(9.8 * s, 7.2 * s + vt * 0.3);
  applyStickerStroke(ctx, tile, ghost, color.canopy900, 1.0);
  ctx.stroke();

  // Muscular near hind leg (filled & outlined) + signature raised white sickle claw
  ctx.beginPath();
  ctx.moveTo(-4.8 * s, 2.8 * s);
  ctx.quadraticCurveTo(1.2 * s, 2.4 * s, 1.5 * s, 7.4 * s);
  ctx.lineTo(-1.0 * s + scurry * 0.6, 11.2 * s);
  ctx.lineTo(2.4 * s + scurry, 15.0 * s);
  ctx.lineTo(-1.6 * s + scurry, 15.0 * s);
  ctx.lineTo(-4.2 * s + scurry * 0.6, 11.0 * s);
  ctx.quadraticCurveTo(-6.2 * s, 7.6 * s, -4.8 * s, 2.8 * s);
  ctx.closePath();
  ctx.fillStyle = color.raptor500;
  ctx.fill();
  applyStickerStroke(ctx, tile, ghost, color.canopy900, 0.95);
  ctx.stroke();

  // Signature raised curved sickle claw on the front toe
  ctx.beginPath();
  ctx.moveTo(1.8 * s + scurry, 13.5 * s);
  ctx.quadraticCurveTo(6.0 * s + scurry, 10.6 * s, 6.8 * s + scurry, 14.3 * s);
  ctx.quadraticCurveTo(4.2 * s + scurry, 13.5 * s, 2.2 * s + scurry, 14.9 * s);
  ctx.closePath();
  ctx.fillStyle = color.white;
  ctx.fill();
  applyStickerStroke(ctx, tile, ghost, color.canopy900, 0.55);
  ctx.stroke();

  ctx.restore();

  // Fierce amber reptilian eye + flat angled brow ridge (un-flipped so pupil stays crisp)
  const eyeX = flipX * 9.8 * s;
  const eyeY = -10.5 * s + vt * 0.52;
  ctx.beginPath();
  ctx.arc(eyeX, eyeY, 2.8 * s, 0, Math.PI * 2);
  ctx.fillStyle = color.amber400;
  ctx.fill();
  applyStickerStroke(ctx, tile, ghost, color.canopy900, 0.65);
  ctx.stroke();

  // Sharp predatory pupil looking forward
  ctx.beginPath();
  ctx.ellipse(eyeX + flipX * 0.85 * s, eyeY, 1.15 * s, 1.75 * s, 0, 0, Math.PI * 2);
  ctx.fillStyle = color.canopy900;
  ctx.fill();

  // Flat aggressive brow line over eye
  ctx.beginPath();
  ctx.moveTo(eyeX - flipX * 3.4 * s, eyeY - 2.6 * s);
  ctx.lineTo(eyeX + flipX * 3.0 * s, eyeY - 1.5 * s);
  ctx.strokeStyle = color.canopy900;
  ctx.lineWidth = 2.0 * s;
  ctx.lineCap = 'round';
  ctx.stroke();

  ctx.restore();

  // Separate alert `!` badge cleanly in top-right corner of the tile so the head silhouette stays clean
  if (isAlert) {
    drawAlertBadge(ctx, cx + 15.5 * s, cy - 15.5 * s, tile);
  }
}

// ---------------------------------------------------------------------------
// Badges & Signature Effect Sprites (BG §9.4, §12.3, §16.1)
// ---------------------------------------------------------------------------

/**
 * Draws the geometric bite-mark icon (rounded C with tooth notches) used on
 * top-3 heatmap tiles (BG §10.2 & §16.1).
 */
export function drawBiteMarkIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  strokeColor: string,
): void {
  const r = size * 0.42;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = Math.max(1.5, size * 0.14);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Rounded C arc with bite gap on the right
  ctx.beginPath();
  ctx.arc(0, 0, r, 0.55, Math.PI * 2 - 0.55);
  ctx.stroke();

  // Two tooth notches along inner rim
  ctx.beginPath();
  ctx.moveTo(r * 0.55, -r * 0.42);
  ctx.lineTo(r * 0.18, -r * 0.15);
  ctx.lineTo(r * 0.45, 0);
  ctx.lineTo(r * 0.18, r * 0.15);
  ctx.lineTo(r * 0.55, r * 0.42);
  ctx.stroke();

  ctx.restore();
}

/**
 * Draws a crisp eye icon used on the caught tile highlight (BG §9.4).
 */
export function drawCaughtEyeBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  tile: number,
): void {
  const s = tile / board.artBase;
  const r = 7.5 * s;

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = color.chomp700;
  ctx.fill();
  applyStickerStroke(ctx, tile, false, color.white, 0.75);
  ctx.stroke();

  // Eye almond
  ctx.beginPath();
  ctx.moveTo(cx - 4.6 * s, cy);
  ctx.quadraticCurveTo(cx, cy - 3.6 * s, cx + 4.6 * s, cy);
  ctx.quadraticCurveTo(cx, cy + 3.6 * s, cx - 4.6 * s, cy);
  ctx.closePath();
  ctx.fillStyle = color.white;
  ctx.fill();

  // Pupil
  ctx.beginPath();
  ctx.arc(cx, cy, 1.7 * s, 0, Math.PI * 2);
  ctx.fillStyle = color.canopy900;
  ctx.fill();
  ctx.restore();
}

/**
 * Draws the signature "CHOMP" spiky rounded comic burst (`sand-50` Lilita One
 * text on a `chomp-500` spiky bubble, BG §12.3).
 */
export function drawChompBurst(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  tile: number,
  scale: number,
  alpha: number,
): void {
  if (alpha <= 0 || scale <= 0) {
    return;
  }

  const s = tile / board.artBase;
  const spikes = 10;
  const outerR = 29 * s;
  const innerR = 20 * s;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  const traceBurst = (ox: number, oy: number) => {
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i += 1) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (i * Math.PI) / spikes - Math.PI / 2;
      const px = Math.cos(a) * r + ox;
      const py = Math.sin(a) * r * 0.78 + oy;
      if (i === 0) {
        ctx.moveTo(px, py);
      } else {
        ctx.lineTo(px, py);
      }
    }
    ctx.closePath();
  };

  // Hard sticker shadow
  traceBurst(0, 2.5 * s);
  ctx.fillStyle = stickerShadowColor();
  ctx.fill();

  // Chomp-500 comic burst bubble
  traceBurst(0, 0);
  ctx.fillStyle = color.chomp500;
  ctx.fill();
  applyStickerStroke(ctx, tile, false, color.canopy900, 1.25);
  ctx.stroke();

  // Crisp Lilita One "CHOMP!" text in sand-50
  ctx.fillStyle = color.sand50;
  ctx.font = `400 ${Math.round(14.5 * s)}px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CHOMP!', 0, 0.8 * s);

  ctx.restore();
}

/**
 * Draws the Sticker Park rescue helicopter for the Escaped celebration (BG §12.3).
 */
export function drawHelicopter(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  tile: number,
  progress: number,
  reducedMotion: boolean = false,
): void {
  const s = tile / board.artBase;
  const rotorAngle = reducedMotion ? 0.4 : progress * Math.PI * 16;

  ctx.save();
  ctx.translate(cx, cy);

  // Tail boom
  roundedRectPath(ctx, -26 * s, -4 * s, 18 * s, 6 * s, 3 * s);
  ctx.fillStyle = color.escape500;
  ctx.fill();
  applyStickerStroke(ctx, tile);
  ctx.stroke();

  // Tail fin
  roundedRectPath(ctx, -28 * s, -10 * s, 6 * s, 11 * s, 3 * s);
  ctx.fillStyle = color.escape500;
  ctx.fill();
  applyStickerStroke(ctx, tile);
  ctx.stroke();

  // Skids
  ctx.beginPath();
  ctx.moveTo(-10 * s, 15 * s);
  ctx.lineTo(13 * s, 15 * s);
  ctx.moveTo(-5 * s, 10 * s);
  ctx.lineTo(-5 * s, 15 * s);
  ctx.moveTo(7 * s, 10 * s);
  ctx.lineTo(7 * s, 15 * s);
  applyStickerStroke(ctx, tile, false, color.canopy900, 1.1);
  ctx.stroke();

  // Rounded cabin body (`escape-500`)
  roundedRectPath(ctx, -13 * s, -10 * s, 28 * s, 21 * s, 10 * s);
  ctx.fillStyle = color.escape500;
  ctx.fill();

  // Cabin window (`sand-50`)
  roundedRectPath(ctx, 1 * s, -6.5 * s, 11 * s, 10 * s, 4.5 * s);
  ctx.fillStyle = color.sand50;
  ctx.fill();
  applyStickerStroke(ctx, tile, false, color.canopy900, 0.8);
  ctx.stroke();

  // Top-left 25% white highlight
  ctx.beginPath();
  ctx.ellipse(-4 * s, -6.5 * s, 6 * s, 2.4 * s, -0.2, 0, Math.PI * 2);
  ctx.fillStyle = stickerHighlightColor();
  ctx.fill();

  roundedRectPath(ctx, -13 * s, -10 * s, 28 * s, 21 * s, 10 * s);
  applyStickerStroke(ctx, tile);
  ctx.stroke();

  // Rotor mast + blades
  ctx.beginPath();
  ctx.moveTo(0, -10 * s);
  ctx.lineTo(0, -15 * s);
  applyStickerStroke(ctx, tile);
  ctx.stroke();

  const bladeHalf = (16 + Math.cos(rotorAngle) * 10) * s;
  ctx.beginPath();
  ctx.moveTo(-bladeHalf, -15 * s);
  ctx.lineTo(bladeHalf, -15 * s);
  applyStickerStroke(ctx, tile, false, color.canopy900, 1.35);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, -15 * s, 2.5 * s, 0, Math.PI * 2);
  ctx.fillStyle = color.canopy900;
  ctx.fill();

  ctx.restore();
}

/**
 * Draws a single rounded leaf confetti piece for the Escaped celebration (BG §12.3).
 */
export function drawLeafConfettiPiece(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tile: number,
  angleRad: number,
  fillColor: string,
): void {
  const s = tile / board.artBase;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angleRad);
  ctx.beginPath();
  ctx.ellipse(0, 0, 4.5 * s, 2.4 * s, 0, 0, Math.PI * 2);
  ctx.fillStyle = fillColor;
  ctx.fill();
  applyStickerStroke(ctx, tile, false, color.canopy900, 0.55);
  ctx.stroke();
  ctx.restore();
}
