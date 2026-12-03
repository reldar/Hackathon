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

  // Deterministic subtle pebbles and occasional tiny ground tufts (flat, zero outline)
  const hash = (col * 29 + row * 53 + col * row * 7) % 13;
  const s = tile / board.artBase;
  if (hash < 7) {
    ctx.fillStyle = hexToRgba(color.canopy900, 0.08);
    const p1x = x + (10 + ((hash * 7) % 14)) * s;
    const p1y = y + (12 + ((hash * 11) % 22)) * s;
    ctx.beginPath();
    ctx.arc(p1x, p1y, 1.35 * s, 0, Math.PI * 2);
    ctx.fill();

    if (hash % 2 === 0) {
      const p2x = x + (28 + ((hash * 5) % 12)) * s;
      const p2y = y + (26 + ((hash * 9) % 12)) * s;
      ctx.beginPath();
      ctx.arc(p2x, p2y, 1.0 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (hash === 3 || hash === 9) {
    // Ultra-subtle 2-blade sand grass tuft for natural park floor life
    const gx = x + (hash === 3 ? 34 : 13) * s;
    const gy = y + (hash === 3 ? 14 : 36) * s;
    ctx.strokeStyle = hexToRgba(color.canopy900, 0.11);
    ctx.lineWidth = 1.2 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx - 2.2 * s, gy - 3.6 * s);
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx + 2.0 * s, gy - 3.0 * s);
    ctx.stroke();
  }
}

/**
 * 2. Rock tile: sculpted faceted park boulder + snug companion stone, `rock-500`
 * main body, `rock-700` chiseled shade plane, top-left white highlight ridge,
 * subtle stone facet cracks, and a tiny moss crevice accent (BG §9.2, N7).
 */
export function drawRockTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tile: number,
  variant: number = 0,
): void {
  const s = tile / board.artBase;
  const cx = x + tile / 2;
  const cy = y + tile / 2;
  const mirrorX = variant % 2 === 1 ? -1 : 1;

  const traceMainBoulder = (ox: number, oy: number) => {
    ctx.beginPath();
    ctx.moveTo((-14.5 + ox) * s, (-11.5 + oy) * s);
    ctx.lineTo((-5.5 + ox) * s, (-18.2 + oy) * s);
    ctx.quadraticCurveTo((3.5 + ox) * s, (-20.0 + oy) * s, (12.5 + ox) * s, (-14.2 + oy) * s);
    ctx.lineTo((18.5 + ox) * s, (-4.5 + oy) * s);
    ctx.quadraticCurveTo((20.0 + ox) * s, (5.5 + oy) * s, (15.0 + ox) * s, (13.8 + oy) * s);
    ctx.quadraticCurveTo((5.0 + ox) * s, (18.6 + oy) * s, (-11.0 + ox) * s, (16.5 + oy) * s);
    ctx.quadraticCurveTo((-19.8 + ox) * s, (11.5 + oy) * s, (-18.5 + ox) * s, (-2.0 + oy) * s);
    ctx.closePath();
  };

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(mirrorX, 1);

  // Hard unblurred sticker shadow under boulder formation
  traceMainBoulder(0, 2.2);
  ctx.fillStyle = stickerShadowColor();
  ctx.fill();

  // Main faceted boulder body
  traceMainBoulder(0, 0);
  ctx.fillStyle = color.rock500;
  ctx.fill();

  // Clipped internal stone planes, sun ridge, and hairline facet cracks
  ctx.save();
  ctx.clip();

  // Chiseled lower-right rock cliff shadow plane (`rock-700`)
  ctx.beginPath();
  ctx.moveTo(-20 * s, 9.5 * s);
  ctx.lineTo(-4 * s, 5.5 * s);
  ctx.lineTo(5.5 * s, -2.5 * s);
  ctx.lineTo(13.5 * s, -16 * s);
  ctx.lineTo(24 * s, -16 * s);
  ctx.lineTo(24 * s, 24 * s);
  ctx.lineTo(-20 * s, 24 * s);
  ctx.closePath();
  ctx.fillStyle = color.rock700;
  ctx.fill();

  // Crisp top-left sunlit stone facet highlight
  ctx.beginPath();
  ctx.moveTo(-14.5 * s, -9.5 * s);
  ctx.lineTo(-4.5 * s, -15.6 * s);
  ctx.lineTo(6.8 * s, -12.6 * s);
  ctx.lineTo(1.5 * s, -6.5 * s);
  ctx.lineTo(-10.5 * s, -4.5 * s);
  ctx.closePath();
  ctx.fillStyle = stickerHighlightColor();
  ctx.fill();

  // Crisp chiseled stone ridge & minor crack lines
  ctx.strokeStyle = hexToRgba(color.canopy900, 0.34);
  ctx.lineWidth = 1.5 * s;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-11 * s, 4.5 * s);
  ctx.lineTo(-2.5 * s, 1.5 * s);
  ctx.lineTo(5.2 * s, -5.0 * s);
  ctx.moveTo(-2.5 * s, 1.5 * s);
  ctx.lineTo(2.0 * s, 9.0 * s);
  ctx.stroke();

  // Subtle flat moss patch tucked inside the lower shaded boulder seam (no heavy outline so it reads as lichen, not a pebble)
  ctx.beginPath();
  ctx.ellipse(9.2 * s, 14.4 * s, 4.0 * s, 1.9 * s, -0.18, 0, Math.PI * 2);
  ctx.ellipse(12.2 * s, 13.0 * s, 2.3 * s, 1.4 * s, -0.35, 0, Math.PI * 2);
  ctx.fillStyle = color.fern400;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(8.4 * s, 13.8 * s, 1.7 * s, 0.8 * s, -0.18, 0, Math.PI * 2);
  ctx.fillStyle = color.fern200;
  ctx.fill();

  ctx.restore();

  // Outer boulder Sticker Park stroke
  traceMainBoulder(0, 0);
  applyStickerStroke(ctx, tile);
  ctx.stroke();

  // Snug companion pebble stone tucked at lower-left base for natural park silhouette
  ctx.beginPath();
  ctx.moveTo(-18.5 * s, 13.5 * s);
  ctx.quadraticCurveTo(-19.5 * s, 7.2 * s, -12.5 * s, 7.0 * s);
  ctx.quadraticCurveTo(-6.5 * s, 7.2 * s, -6.2 * s, 13.2 * s);
  ctx.quadraticCurveTo(-6.5 * s, 17.6 * s, -12.8 * s, 17.8 * s);
  ctx.quadraticCurveTo(-18.0 * s, 17.6 * s, -18.5 * s, 13.5 * s);
  ctx.closePath();
  ctx.fillStyle = color.rock700;
  ctx.fill();
  // Tiny highlight on companion stone
  ctx.beginPath();
  ctx.ellipse(-13.5 * s, 10.2 * s, 3.0 * s, 1.3 * s, -0.25, 0, Math.PI * 2);
  ctx.fillStyle = stickerHighlightColor();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-18.5 * s, 13.5 * s);
  ctx.quadraticCurveTo(-19.5 * s, 7.2 * s, -12.5 * s, 7.0 * s);
  ctx.quadraticCurveTo(-6.5 * s, 7.2 * s, -6.2 * s, 13.2 * s);
  ctx.quadraticCurveTo(-6.5 * s, 17.6 * s, -12.8 * s, 17.8 * s);
  ctx.quadraticCurveTo(-18.0 * s, 17.6 * s, -18.5 * s, 13.5 * s);
  ctx.closePath();
  applyStickerStroke(ctx, tile, false, color.canopy900, 0.85);
  ctx.stroke();

  ctx.restore();
}

export interface FernTileOptions {
  readonly idleTimeMs?: number;
  readonly reducedMotion?: boolean;
  readonly showPlanningGlyph?: boolean;
}

/**
 * 3. Fern tile: lush layered tropical hiding bush — deep `ranger-500` back fronds,
 * 5 arched serrated `fern-400` fronds with `fern-200` inner glow and `canopy-700`
 * central midribs, rounded mossy mound base, gentle idle sway, and a crisp
 * miniature leaf-with-stem planning badge (BG §9.2, N7).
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
  const baseY = y + tile * 0.79;
  const { idleTimeMs, reducedMotion = false, showPlanningGlyph = true } = options;

  const swayRad =
    !reducedMotion && idleTimeMs !== undefined
      ? Math.sin((idleTimeMs / 3000) * Math.PI * 2) * ((2 * Math.PI) / 180)
      : 0;

  // Back deeper-green fronds for lush bush fullness
  const backFronds: readonly { angle: number; len: number; rx: number }[] = [
    { angle: -0.86, len: 22 * s, rx: 5.4 * s },
    { angle: -0.27, len: 25.5 * s, rx: 5.8 * s },
    { angle: 0.27, len: 25.5 * s, rx: 5.8 * s },
    { angle: 0.86, len: 22 * s, rx: 5.4 * s },
  ];

  // Foreground bright tropical fern fronds
  const frontFronds: readonly { angle: number; len: number; rx: number }[] = [
    { angle: -1.12, len: 20.5 * s, rx: 5.2 * s },
    { angle: -0.56, len: 24.5 * s, rx: 5.9 * s },
    { angle: 0, len: 27.5 * s, rx: 6.4 * s },
    { angle: 0.56, len: 24.5 * s, rx: 5.9 * s },
    { angle: 1.12, len: 20.5 * s, rx: 5.2 * s },
  ];

  // Sculpted serrated botanical fern frond (subtle leaflet pinnae notches instead of plain almond)
  const drawFrondShape = (len: number, rx: number) => {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-rx * 1.05, -len * 0.24, -rx * 0.78, -len * 0.42);
    ctx.lineTo(-rx * 1.04, -len * 0.48);
    ctx.quadraticCurveTo(-rx * 0.96, -len * 0.68, -rx * 0.62, -len * 0.78);
    ctx.lineTo(-rx * 0.74, -len * 0.82);
    ctx.quadraticCurveTo(-rx * 0.35, -len * 0.94, 0, -len);
    ctx.quadraticCurveTo(rx * 0.35, -len * 0.94, rx * 0.74, -len * 0.82);
    ctx.lineTo(rx * 0.62, -len * 0.78);
    ctx.quadraticCurveTo(rx * 0.96, -len * 0.68, rx * 1.04, -len * 0.48);
    ctx.lineTo(rx * 0.78, -len * 0.42);
    ctx.quadraticCurveTo(rx * 1.05, -len * 0.24, 0, 0);
    ctx.closePath();
  };

  ctx.save();
  ctx.translate(cx, baseY);
  ctx.rotate(swayRad);

  // Hard unblurred ground shadow beneath the full fern clump
  ctx.beginPath();
  ctx.ellipse(0, 2.2 * s, 18.5 * s, 5.4 * s, 0, 0, Math.PI * 2);
  ctx.fillStyle = stickerShadowColor();
  ctx.fill();

  // 1. Deeper canopy back fronds (`ranger-500`) give lush layered bush volume
  for (const frond of backFronds) {
    ctx.save();
    ctx.rotate(frond.angle);
    drawFrondShape(frond.len, frond.rx);
    ctx.fillStyle = color.ranger500;
    ctx.fill();
    applyStickerStroke(ctx, tile, false, color.canopy900, 0.9);
    ctx.stroke();
    ctx.restore();
  }

  // 2. Foreground bright `fern-400` fronds with `fern-200` inner glow and crisp midrib veins
  const drawOrder = [0, 4, 1, 3, 2];
  for (const idx of drawOrder) {
    const frond = frontFronds[idx]!;
    ctx.save();
    ctx.rotate(frond.angle);

    drawFrondShape(frond.len, frond.rx);
    ctx.fillStyle = color.fern400;
    ctx.fill();

    // Inner bright `fern-200` leaf highlight
    ctx.beginPath();
    ctx.moveTo(0, -frond.len * 0.14);
    ctx.quadraticCurveTo(-frond.rx * 0.52, -frond.len * 0.48, 0, -frond.len * 0.84);
    ctx.quadraticCurveTo(frond.rx * 0.52, -frond.len * 0.48, 0, -frond.len * 0.14);
    ctx.closePath();
    ctx.fillStyle = color.fern200;
    ctx.fill();

    // Top-left 25% white specular highlight on left & center fronds
    if (idx <= 2) {
      ctx.beginPath();
      ctx.ellipse(-frond.rx * 0.3, -frond.len * 0.56, frond.rx * 0.22, frond.len * 0.16, -0.15, 0, Math.PI * 2);
      ctx.fillStyle = stickerHighlightColor();
      ctx.fill();
    }

    // Crisp botanical midrib vein (`canopy-700`)
    ctx.beginPath();
    ctx.moveTo(0, -2 * s);
    ctx.lineTo(0, -frond.len * 0.78);
    ctx.strokeStyle = color.canopy700;
    ctx.lineWidth = 1.3 * s;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Sticker Park outer contour
    drawFrondShape(frond.len, frond.rx);
    applyStickerStroke(ctx, tile, false, color.canopy900, 0.95);
    ctx.stroke();

    ctx.restore();
  }

  // Lush rounded mossy bush base anchoring the fronds
  ctx.beginPath();
  ctx.moveTo(-10.5 * s, 2.0 * s);
  ctx.quadraticCurveTo(-9.5 * s, -4.8 * s, -2.5 * s, -4.0 * s);
  ctx.quadraticCurveTo(2.5 * s, -5.8 * s, 10.5 * s, 2.0 * s);
  ctx.closePath();
  ctx.fillStyle = color.ranger500;
  ctx.fill();
  applyStickerStroke(ctx, tile, false, color.canopy900, 0.9);
  ctx.stroke();

  ctx.restore();

  // Crisp miniature leaf-with-stem hiding cue in upper-right while planning (replaces stray floating oval)
  if (showPlanningGlyph) {
    ctx.save();
    const gx = x + tile - 8.6 * s;
    const gy = y + 9.2 * s;
    ctx.translate(gx, gy);
    ctx.rotate(0.45);
    ctx.beginPath();
    ctx.moveTo(0, 4.4 * s);
    ctx.quadraticCurveTo(-3.8 * s, 0.4 * s, 0, -4.4 * s);
    ctx.quadraticCurveTo(3.8 * s, 0.4 * s, 0, 4.4 * s);
    ctx.closePath();
    ctx.fillStyle = color.fern200;
    ctx.fill();
    applyStickerStroke(ctx, tile, false, color.canopy900, 0.65);
    ctx.stroke();
    // Crisp central leaf stem so it reads unmistakably as a leaf, never a "0"
    ctx.beginPath();
    ctx.moveTo(0, 5.4 * s);
    ctx.lineTo(0, -1.8 * s);
    ctx.strokeStyle = color.canopy900;
    ctx.lineWidth = 1.25 * s;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * 4. Twig tile: natural crossed snapped dry park branches (`twig-600`, tapered
 * organic forks, pale `sand-200` snapped-wood tips, bark notches, fallen dry
 * leaf chips) + high-contrast `)))` acoustic sound-wave mark (BG §9.2, N7).
 */
export function drawTwigTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tile: number,
): void {
  const s = tile / board.artBase;
  const cx = x + tile / 2;
  const cy = y + tile * 0.56;

  ctx.save();
  ctx.translate(cx, cy);

  // Ground shadow under the crossed dry twigs
  ctx.beginPath();
  ctx.ellipse(-1 * s, 10.5 * s, 15.5 * s, 4.4 * s, 0, 0, Math.PI * 2);
  ctx.fillStyle = stickerShadowColor();
  ctx.fill();

  // Single fallen dry autumn leaf tucked cleanly behind the branch fork for forest-floor character
  ctx.save();
  ctx.translate(-11.2 * s, 7.8 * s);
  ctx.rotate(-0.42);
  ctx.beginPath();
  ctx.moveTo(-4.8 * s, 0);
  ctx.quadraticCurveTo(0, -3.4 * s, 4.8 * s, 0);
  ctx.quadraticCurveTo(0, 3.4 * s, -4.8 * s, 0);
  ctx.closePath();
  ctx.fillStyle = color.amber400;
  ctx.fill();
  applyStickerStroke(ctx, tile, false, color.canopy900, 0.65);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-3.0 * s, 0);
  ctx.lineTo(3.2 * s, 0);
  ctx.strokeStyle = hexToRgba(color.canopy900, 0.55);
  ctx.lineWidth = 0.9 * s;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();

  // 1. Back thinner crooked twig sweeping upper-left -> lower-right with small upper offshoot
  const traceBackTwig = () => {
    ctx.beginPath();
    ctx.moveTo(-16.2 * s, -6.5 * s);
    ctx.lineTo(-13.8 * s, -8.8 * s);
    ctx.lineTo(-4.5 * s, -0.8 * s);
    // Tiny broken spur sticking up-left
    ctx.lineTo(-4.0 * s, -6.2 * s);
    ctx.lineTo(-1.6 * s, -5.6 * s);
    ctx.lineTo(-1.8 * s, 1.4 * s);
    ctx.lineTo(13.2 * s, 10.2 * s);
    ctx.lineTo(11.4 * s, 12.8 * s);
    ctx.lineTo(-5.2 * s, 3.6 * s);
    ctx.closePath();
  };
  traceBackTwig();
  ctx.fillStyle = color.twig600;
  ctx.fill();
  applyStickerStroke(ctx, tile, false, color.canopy900, 0.85);
  ctx.stroke();

  // 2. Foreground primary dry snapped branch sweeping lower-left -> upper-right with natural fork
  const traceFrontTwig = () => {
    ctx.beginPath();
    ctx.moveTo(-11.5 * s, 11.4 * s);
    ctx.lineTo(-13.6 * s, 8.2 * s);
    ctx.lineTo(-1.5 * s, 0.2 * s);
    ctx.lineTo(8.5 * s, -11.5 * s);
    ctx.lineTo(11.6 * s, -9.2 * s);
    ctx.lineTo(4.2 * s, -0.5 * s);
    // Natural small woody fork jutting right
    ctx.lineTo(11.8 * s, 1.6 * s);
    ctx.lineTo(11.0 * s, 4.2 * s);
    ctx.lineTo(2.0 * s, 2.2 * s);
    ctx.closePath();
  };
  traceFrontTwig();
  ctx.fillStyle = color.twig600;
  ctx.fill();

  // Top-left highlight + crisp wood-bark grain marks clipped inside the main twig
  ctx.save();
  traceFrontTwig();
  ctx.clip();
  ctx.beginPath();
  ctx.moveTo(-12.5 * s, 9.2 * s);
  ctx.lineTo(9.2 * s, -10.5 * s);
  ctx.strokeStyle = stickerHighlightColor();
  ctx.lineWidth = 1.6 * s;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Subtle dark bark texture ticks
  ctx.strokeStyle = hexToRgba(color.canopy900, 0.45);
  ctx.lineWidth = 1.15 * s;
  ctx.beginPath();
  ctx.moveTo(-6.2 * s, 5.2 * s);
  ctx.lineTo(-3.8 * s, 6.8 * s);
  ctx.moveTo(2.4 * s, -3.6 * s);
  ctx.lineTo(4.8 * s, -2.2 * s);
  ctx.stroke();
  ctx.restore();

  traceFrontTwig();
  applyStickerStroke(ctx, tile, false, color.canopy900, 0.9);
  ctx.stroke();

  // Pale exposed snapped-wood ovals at the broken tips (`sand-200`) — instantly reads as "snappable dry wood"
  for (const tip of [
    { tx: -12.4, ty: 9.8, ang: -0.6 },
    { tx: 10.1, ty: -10.3, ang: 0.7 },
    { tx: 12.2, ty: 11.4, ang: 0.5 },
  ]) {
    ctx.save();
    ctx.translate(tip.tx * s, tip.ty * s);
    ctx.rotate(tip.ang);
    ctx.beginPath();
    ctx.ellipse(0, 0, 1.8 * s, 1.15 * s, 0, 0, Math.PI * 2);
    ctx.fillStyle = color.sand200;
    ctx.fill();
    applyStickerStroke(ctx, tile, false, color.canopy900, 0.55);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();

  // Crisp `)))` acoustic sound-wave arcs in upper-right corner with subtle sand halo for legibility on yellow zones
  const waveX = x + tile * 0.68;
  const waveY = y + tile * 0.27;
  ctx.save();
  ctx.lineCap = 'round';
  const radii = [4.0 * s, 7.6 * s, 11.2 * s];
  for (let i = 0; i < radii.length; i += 1) {
    ctx.beginPath();
    ctx.arc(waveX, waveY, radii[i]!, -0.82, 0.48);
    ctx.strokeStyle = hexToRgba(color.sand50, 0.75);
    ctx.lineWidth = 3.2 * s;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(waveX, waveY, radii[i]!, -0.82, 0.48);
    ctx.strokeStyle = color.canopy900;
    ctx.lineWidth = 1.75 * s;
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

  // Hard unblurred sticker shadow beneath the start medallion
  ctx.beginPath();
  ctx.arc(cx, cy + 2.0 * s, 19.6 * s, 0, Math.PI * 2);
  ctx.fillStyle = stickerShadowColor();
  ctx.fill();

  // Warm sand-50 circular medallion with crisp canopy-900 border
  ctx.beginPath();
  ctx.arc(cx, cy, 19.5 * s, 0, Math.PI * 2);
  ctx.fillStyle = color.sand50;
  ctx.fill();
  applyStickerStroke(ctx, tile, false, color.canopy900, 1.05);
  ctx.stroke();

  // Clean golden amber-400 inner medallion ring (frames the explorer Ranger crisply on any tile)
  ctx.beginPath();
  ctx.arc(cx, cy, 16.8 * s, 0, Math.PI * 2);
  ctx.strokeStyle = color.amber400;
  ctx.lineWidth = 1.6 * s;
  ctx.stroke();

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

  // Left shoulder strap ear
  roundedRectPath(ctx, cx - 15.2 * s, cy - 5 * s, 5 * s, 14 * s, 2.5 * s);
  ctx.fillStyle = color.sand50;
  ctx.fill();
  applyStickerStroke(ctx, tile, false, color.canopy900, 0.85);
  ctx.stroke();

  // Right side pocket with field canteen peeking out (`fern-200` + white cap)
  roundedRectPath(ctx, cx + 10.6 * s, cy - 7.5 * s, 4.8 * s, 7.5 * s, 2 * s);
  ctx.fillStyle = color.fern200;
  ctx.fill();
  applyStickerStroke(ctx, tile, false, color.canopy900, 0.75);
  ctx.stroke();
  roundedRectPath(ctx, cx + 11.4 * s, cy - 9.4 * s, 3.2 * s, 2.4 * s, 1 * s);
  ctx.fillStyle = color.white;
  ctx.fill();
  applyStickerStroke(ctx, tile, false, color.canopy900, 0.65);
  ctx.stroke();

  roundedRectPath(ctx, cx + 10.2 * s, cy - 2 * s, 5.4 * s, 11 * s, 2.5 * s);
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

  // Twin vertical expedition webbing straps leading into the top flap
  ctx.fillStyle = hexToRgba(color.canopy900, 0.22);
  ctx.fillRect(cx - 7.2 * s, cy - 12.5 * s, 2.4 * s, 10.5 * s);
  ctx.fillRect(cx + 4.8 * s, cy - 12.5 * s, 2.4 * s, 10.5 * s);

  // Outline of main body
  roundedRectPath(ctx, cx - 12 * s, cy - 13 * s, 24 * s, 26 * s, 7 * s);
  applyStickerStroke(ctx, tile);
  ctx.stroke();

  // Top flap curve
  ctx.beginPath();
  ctx.moveTo(cx - 11.2 * s, cy - 3.2 * s);
  ctx.quadraticCurveTo(cx, cy + 1.2 * s, cx + 11.2 * s, cy - 3.2 * s);
  applyStickerStroke(ctx, tile, false, color.canopy900, 0.85);
  ctx.stroke();

  // Front expedition pocket + subtle amber zipper pull
  roundedRectPath(ctx, cx - 7.5 * s, cy + 3 * s, 15 * s, 7.6 * s, 3 * s);
  ctx.fillStyle = hexToRgba(color.white, 0.2);
  ctx.fill();
  applyStickerStroke(ctx, tile, false, color.canopy900, 0.75);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx + 4.2 * s, cy + 5.2 * s, 1.2 * s, 0, Math.PI * 2);
  ctx.fillStyle = color.amber400;
  ctx.fill();

  // Center amber buckle
  roundedRectPath(ctx, cx - 3.2 * s, cy - 3.8 * s, 6.4 * s, 5.2 * s, 1.8 * s);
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

  // Four subtle N/S/E/W rescue landing pad corner ticks
  ctx.strokeStyle = hexToRgba(color.canopy900, 0.45);
  ctx.lineWidth = 1.6 * s;
  ctx.lineCap = 'round';
  for (const ang of [0, Math.PI / 2, Math.PI, (Math.PI * 3) / 2]) {
    const r0 = radius - 3.2 * s;
    const r1 = radius - 1.2 * s;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
    ctx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
    ctx.stroke();
  }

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
 * Draws the Ranger's pinched-crown tan/brown explorer field hat standalone
 * (used by `drawPlayer` and the caught flying-hat arc effect in `boardRenderer.ts`).
 */
export function drawRangerHat(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  tile: number,
  facing: Direction,
  options: { readonly angleRad?: number; readonly dashed?: boolean; readonly scale?: number } = {},
): void {
  const { angleRad = 0, dashed = false, scale = 1 } = options;
  const s = (tile / board.artBase) * scale;
  const { dx, dy } = directionVector(facing);
  const brimShiftX = dx * 1.2 * s;
  const brimShiftY = dy * 0.6 * s;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angleRad);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Sculpted wide curved field hat brim (`medalBronze` warm leather tan)
  ctx.beginPath();
  ctx.moveTo(-14.2 * s + brimShiftX, 1.4 * s + brimShiftY);
  ctx.bezierCurveTo(
    -10.2 * s + brimShiftX,
    -1.6 * s + brimShiftY,
    10.2 * s + brimShiftX,
    -1.6 * s + brimShiftY,
    14.2 * s + brimShiftX,
    1.4 * s + brimShiftY,
  );
  ctx.bezierCurveTo(
    10.2 * s + brimShiftX,
    3.8 * s + brimShiftY,
    -10.2 * s + brimShiftX,
    3.8 * s + brimShiftY,
    -14.2 * s + brimShiftX,
    1.4 * s + brimShiftY,
  );
  ctx.closePath();
  ctx.fillStyle = color.medalBronze;
  ctx.fill();
  applyStickerStroke(ctx, tile, dashed, color.canopy900, 0.88);
  ctx.stroke();

  // Signature pinched-crown explorer silhouette (`twig-600` rich saddle brown)
  const traceCrown = () => {
    ctx.beginPath();
    ctx.moveTo(-7.8 * s, 0.2 * s);
    ctx.lineTo(-6.0 * s, -7.8 * s);
    ctx.bezierCurveTo(-4.9 * s, -9.6 * s, -2.2 * s, -8.0 * s, 0, -8.0 * s);
    ctx.bezierCurveTo(2.2 * s, -8.0 * s, 4.9 * s, -9.6 * s, 6.0 * s, -7.8 * s);
    ctx.lineTo(7.8 * s, 0.2 * s);
    ctx.closePath();
  };
  traceCrown();
  ctx.fillStyle = color.twig600;
  ctx.fill();

  // Top-left subtle sunlit highlight clipped inside the crown
  ctx.save();
  traceCrown();
  ctx.clip();
  ctx.beginPath();
  ctx.ellipse(-3.0 * s, -6.0 * s, 3.6 * s, 1.5 * s, -0.25, 0, Math.PI * 2);
  ctx.fillStyle = stickerHighlightColor();
  ctx.fill();
  ctx.restore();

  traceCrown();
  applyStickerStroke(ctx, tile, dashed, color.canopy900, 0.88);
  ctx.stroke();

  // Twin vertical crown pinch creases
  ctx.strokeStyle = hexToRgba(color.canopy900, 0.48);
  ctx.lineWidth = 1.2 * s;
  ctx.beginPath();
  ctx.moveTo(-3.9 * s, -6.3 * s);
  ctx.lineTo(-4.3 * s, -3.4 * s);
  ctx.moveTo(3.9 * s, -6.3 * s);
  ctx.lineTo(4.3 * s, -3.4 * s);
  ctx.stroke();

  // Dark stitched leather hatband hugging the crown base (`rock-700` shaded deeper)
  ctx.beginPath();
  ctx.moveTo(-7.5 * s, -1.9 * s);
  ctx.lineTo(7.5 * s, -1.9 * s);
  ctx.lineTo(7.8 * s, 0.2 * s);
  ctx.lineTo(-7.8 * s, 0.2 * s);
  ctx.closePath();
  ctx.fillStyle = color.rock700;
  ctx.fill();
  ctx.fillStyle = hexToRgba(color.canopy900, 0.35);
  ctx.fill();
  applyStickerStroke(ctx, tile, dashed, color.canopy900, 0.68);
  ctx.stroke();

  ctx.restore();
}

/**
 * Draws the full-body chibi explorer Ranger centered on `(cx, cy)` (BG §8.1).
 * Big expressive chibi head under the pinched-crown tan/brown field hat,
 * compact chambray blue shirt (`raptor-500`) with knotted rust-red bandana
 * (`rex-500`), gold-buckled belt, swinging sleeves & hands, cream-khaki field
 * trousers (`sand-50`), and chunky leather hiking boots (`twig-600`).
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
      ? Math.sin((idleTimeMs / 1800) * Math.PI * 2) * 0.9 * s
      : 0;
  const totalLift = (reducedMotion ? 0 : hopPx * s) + idleBob;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Helper: warm skin-toned face & hands strictly from brand palette (`sand-200` + warm peach wash)
  const fillWarmSkin = () => {
    ctx.fillStyle = color.sand200;
    ctx.fill();
    ctx.fillStyle = hexToRgba(color.rex500, 0.16);
    ctx.fill();
  };

  // Ground drop shadow (hard unblurred, shrinks subtly while hopping)
  const shadowScale = Math.max(0.7, 1 - totalLift / (18 * s));
  ctx.beginPath();
  ctx.ellipse(
    cx,
    cy + 19.0 * s,
    11.0 * s * shadowScale,
    3.6 * s * shadowScale,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fillStyle = stickerShadowColor();
  ctx.fill();

  const bodyY = cy - totalLift;

  if (state === 'hidden') {
    // Cute crouching chibi hiding low in a fern: warm face + peeking eyes + tiny hands + field hat
    const squatY = bodyY + 5.0 * s;

    ctx.beginPath();
    ctx.ellipse(cx, squatY + 1.6 * s, 8.2 * s, 7.2 * s, 0, 0, Math.PI * 2);
    fillWarmSkin();
    applyStickerStroke(ctx, tile, ghost, color.canopy900, 0.9);
    ctx.stroke();

    // Crisp dot eyes peeking directly below the front hat brim
    const eyeShiftX = dx * 1.6 * s;
    const eyeY = squatY + 2.4 * s;
    for (const ex of [-2.9 * s, 2.9 * s]) {
      ctx.beginPath();
      ctx.arc(cx + ex + eyeShiftX, eyeY, 1.8 * s, 0, Math.PI * 2);
      ctx.fillStyle = color.canopy900;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx + ex + eyeShiftX - 0.55 * s, eyeY - 0.55 * s, 0.65 * s, 0, Math.PI * 2);
      ctx.fillStyle = color.white;
      ctx.fill();
    }

    // Two tiny chibi hands gripping the front of the bush
    for (const hx of [-6.8 * s, 6.8 * s]) {
      ctx.beginPath();
      ctx.ellipse(cx + hx, squatY + 7.2 * s, 2.5 * s, 2.0 * s, 0, 0, Math.PI * 2);
      fillWarmSkin();
      applyStickerStroke(ctx, tile, ghost, color.canopy900, 0.72);
      ctx.stroke();
    }

    drawRangerHat(ctx, cx, squatY - 4.4 * s, tile, facing, { dashed: ghost, scale: 0.96 });

    // Drawn closed-eye SVG-style badge at top-right of tile (BG §8.1, N7)
    if (!ghost) {
      drawClosedEyeBadge(ctx, cx + 14.5 * s, cy - 14.5 * s, tile);
    }

    ctx.restore();
    return;
  }

  // Optional blue expedition backpack peeking behind the chibi torso when carrying
  if (carrying) {
    const packOffsetX = facing === 'R' ? -7.2 * s : facing === 'L' ? 7.2 * s : 0;
    const packOffsetY = facing === 'U' ? 5.6 * s : 4.2 * s;
    const packW = facing === 'U' ? 12.6 * s : 11.4 * s;
    roundedRectPath(
      ctx,
      cx + packOffsetX - packW / 2,
      bodyY + packOffsetY - 5.2 * s,
      packW,
      11.6 * s,
      3.8 * s,
    );
    ctx.fillStyle = color.pack500;
    ctx.fill();
    applyStickerStroke(ctx, tile, ghost, color.canopy900, 0.85);
    ctx.stroke();

    if (facing === 'U') {
      // Gold clasp visible on back of backpack when facing up
      roundedRectPath(ctx, cx - 2.2 * s, bodyY + packOffsetY - 0.6 * s, 4.4 * s, 3.2 * s, 1.0 * s);
      ctx.fillStyle = color.amber400;
      ctx.fill();
      applyStickerStroke(ctx, tile, ghost, color.canopy900, 0.65);
      ctx.stroke();
    }
  }

  const walkSwing = state === 'walk' ? (walkFrame === 0 ? 1 : -1) : 0;
  const leftStepY = walkSwing * 1.4 * s;
  const rightStepY = -walkSwing * 1.4 * s;

  // 1. Sturdy chibi legs: cream-khaki safari trousers (`sand-50`) + chunky brown hiking boots (`twig-600`)
  const drawChibiLeg = (side: -1 | 1, stepY: number) => {
    const lx = cx + side * 3.5 * s;
    const hipY = bodyY + 10.0 * s;
    const ankleY = bodyY + 14.6 * s + stepY * 0.6;
    const footY = bodyY + 16.6 * s + stepY * 0.7;

    // Khaki trouser leg
    roundedRectPath(ctx, lx - 2.6 * s, hipY, 5.2 * s, ankleY - hipY + 1.8 * s, 2.0 * s);
    ctx.fillStyle = color.sand50;
    ctx.fill();
    applyStickerStroke(ctx, tile, ghost, color.canopy900, 0.85);
    ctx.stroke();

    // Chunky explorer hiking boot (`twig-600`) with toe direction hint
    const toeShift = dx * 0.8 * s + side * 0.5 * s;
    roundedRectPath(ctx, lx - 3.0 * s + toeShift, footY - 2.2 * s, 6.2 * s, 4.4 * s, 2.1 * s);
    ctx.fillStyle = color.twig600;
    ctx.fill();
    applyStickerStroke(ctx, tile, ghost, color.canopy900, 0.88);
    ctx.stroke();

    // Subtle boot highlight
    ctx.beginPath();
    ctx.ellipse(lx - 0.6 * s + toeShift, footY - 0.8 * s, 1.5 * s, 0.65 * s, -0.15, 0, Math.PI * 2);
    ctx.fillStyle = stickerHighlightColor();
    ctx.fill();
  };

  drawChibiLeg(-1, leftStepY);
  drawChibiLeg(1, rightStepY);

  // 2. Chibi arms (`raptor-500` chambray sleeves + warm chibi mitten hands)
  const drawChibiArm = (side: -1 | 1) => {
    const isWavingRight = state === 'escaped' && side === 1;
    const isShocked = state === 'caught';
    const shoulderX = cx + side * 6.4 * s;
    const shoulderY = bodyY + 3.2 * s;

    let handX = cx + side * 9.8 * s;
    let handY = bodyY + 8.6 * s + (side === -1 ? -walkSwing : walkSwing) * 1.4 * s;
    if (isWavingRight) {
      handX = cx + 12.6 * s;
      handY = bodyY - 2.8 * s;
    } else if (isShocked) {
      handX = cx + side * 12.2 * s;
      handY = bodyY - 1.2 * s;
    }

    // Sleeve stroke (dark outline + chambray fill)
    ctx.beginPath();
    ctx.moveTo(shoulderX, shoulderY);
    ctx.quadraticCurveTo(
      (shoulderX + handX) * 0.5 + side * 1.2 * s,
      (shoulderY + handY) * 0.5,
      handX,
      handY,
    );
    ctx.strokeStyle = color.canopy900;
    ctx.lineWidth = 5.4 * s;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(shoulderX, shoulderY);
    ctx.quadraticCurveTo(
      (shoulderX + handX) * 0.5 + side * 1.2 * s,
      (shoulderY + handY) * 0.5,
      handX,
      handY,
    );
    ctx.strokeStyle = color.raptor500;
    ctx.lineWidth = 2.8 * s;
    ctx.stroke();

    // Little warm chibi hand
    ctx.beginPath();
    ctx.arc(handX, handY, 2.2 * s, 0, Math.PI * 2);
    fillWarmSkin();
    applyStickerStroke(ctx, tile, ghost, color.canopy900, 0.72);
    ctx.stroke();
  };

  drawChibiArm(-1);
  drawChibiArm(1);

  // 3. Compact chibi torso: chambray blue field shirt (`raptor-500`) + leather belt & gold buckle
  const traceTorso = () => {
    ctx.beginPath();
    ctx.moveTo(cx - 6.6 * s, bodyY + 1.4 * s);
    ctx.lineTo(cx + 6.6 * s, bodyY + 1.4 * s);
    ctx.quadraticCurveTo(cx + 7.8 * s, bodyY + 6.4 * s, cx + 6.8 * s, bodyY + 10.8 * s);
    ctx.lineTo(cx - 6.8 * s, bodyY + 10.8 * s);
    ctx.quadraticCurveTo(cx - 7.8 * s, bodyY + 6.4 * s, cx - 6.6 * s, bodyY + 1.4 * s);
    ctx.closePath();
  };
  traceTorso();
  ctx.fillStyle = color.raptor500;
  ctx.fill();

  // Clipped shirt details: subtle left highlight, belt + buckle, and optional backpack strap
  ctx.save();
  traceTorso();
  ctx.clip();

  ctx.beginPath();
  ctx.ellipse(cx - 3.6 * s, bodyY + 4.8 * s, 2.4 * s, 3.2 * s, -0.15, 0, Math.PI * 2);
  ctx.fillStyle = stickerHighlightColor();
  ctx.fill();

  // Dark leather explorer belt across the waist
  ctx.fillStyle = color.rock700;
  ctx.fillRect(cx - 8.5 * s, bodyY + 8.4 * s, 17.0 * s, 2.6 * s);
  ctx.strokeStyle = color.canopy900;
  ctx.lineWidth = 1.1 * s;
  ctx.beginPath();
  ctx.moveTo(cx - 8.5 * s, bodyY + 8.4 * s);
  ctx.lineTo(cx + 8.5 * s, bodyY + 8.4 * s);
  ctx.stroke();

  // Diagonal blue backpack strap across chest when carrying
  if (carrying && facing !== 'U') {
    ctx.beginPath();
    ctx.moveTo(cx - 5.2 * s, bodyY + 1.6 * s);
    ctx.lineTo(cx + 5.2 * s, bodyY + 9.2 * s);
    ctx.strokeStyle = color.pack500;
    ctx.lineWidth = 2.4 * s;
    ctx.stroke();
  }

  ctx.restore();

  traceTorso();
  applyStickerStroke(ctx, tile, ghost, color.canopy900, 0.9);
  ctx.stroke();

  // Gleaming `amber-400` belt buckle centered at waist
  if (facing !== 'U') {
    roundedRectPath(ctx, cx - 2.0 * s, bodyY + 8.2 * s, 4.0 * s, 2.9 * s, 0.8 * s);
    ctx.fillStyle = color.amber400;
    ctx.fill();
    applyStickerStroke(ctx, tile, ghost, color.canopy900, 0.6);
    ctx.stroke();
  }

  // 4. Tied rust-red explorer bandana (`rex-500` triangle + `escape-700` knot) right under chin
  if (facing !== 'U') {
    ctx.beginPath();
    ctx.moveTo(cx - 4.4 * s, bodyY + 1.4 * s);
    ctx.lineTo(cx + 4.4 * s, bodyY + 1.4 * s);
    ctx.lineTo(cx, bodyY + 6.8 * s);
    ctx.closePath();
    ctx.fillStyle = color.rex500;
    ctx.fill();
    applyStickerStroke(ctx, tile, ghost, color.canopy900, 0.75);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, bodyY + 2.4 * s, 1.4 * s, 0, Math.PI * 2);
    ctx.fillStyle = color.escape700;
    ctx.fill();
    applyStickerStroke(ctx, tile, ghost, color.canopy900, 0.6);
    ctx.stroke();
  }

  // 5. Big adorable chibi head (slight soft-cheek oval) + tiny side ears
  const headY = bodyY - 5.2 * s;

  // Tiny chibi ears peeking cleanly at sides of head
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(cx + side * 8.0 * s, headY + 0.6 * s, 2.0 * s, 0, Math.PI * 2);
    fillWarmSkin();
    applyStickerStroke(ctx, tile, ghost, color.canopy900, 0.72);
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.ellipse(cx, headY, 8.2 * s, 7.2 * s, 0, 0, Math.PI * 2);
  fillWarmSkin();

  // When facing up, show warm brown hair back-of-head fill
  if (facing === 'U' && state !== 'escaped' && state !== 'caught') {
    ctx.fillStyle = color.twig600;
    ctx.fill();
  }
  applyStickerStroke(ctx, tile, ghost, color.canopy900, 0.92);
  ctx.stroke();

  // 6. Chibi facial expression (eyes + glossy catchlights + rosy cheeks + friendly smile)
  const eyeShiftX = dx * 1.4 * s;
  const eyeY = headY + 0.4 * s + (dy > 0 ? 0.5 * s : 0);

  if (state === 'caught') {
    // Caught `× ×` eyes + surprised O mouth
    ctx.strokeStyle = color.canopy900;
    ctx.lineWidth = 1.65 * s;
    for (const ex of [-2.9 * s, 2.9 * s]) {
      const x0 = cx + ex;
      ctx.beginPath();
      ctx.moveTo(x0 - 1.5 * s, eyeY - 1.5 * s);
      ctx.lineTo(x0 + 1.5 * s, eyeY + 1.5 * s);
      ctx.moveTo(x0 + 1.5 * s, eyeY - 1.5 * s);
      ctx.lineTo(x0 - 1.5 * s, eyeY + 1.5 * s);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(cx, eyeY + 3.2 * s, 1.5 * s, 0, Math.PI * 2);
    ctx.fillStyle = color.canopy900;
    ctx.fill();
  } else if (facing !== 'U' || state === 'escaped') {
    // Soft rosy chibi cheeks
    ctx.fillStyle = hexToRgba(color.rex500, 0.28);
    for (const chx of [-4.6 * s, 4.6 * s]) {
      ctx.beginPath();
      ctx.ellipse(cx + chx + eyeShiftX * 0.45, eyeY + 1.9 * s, 1.5 * s, 1.0 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Big glossy chibi eyes with crisp white catchlight dots
    for (const ex of [-3.0 * s, 3.0 * s]) {
      ctx.beginPath();
      ctx.arc(cx + ex + eyeShiftX, eyeY, 1.85 * s, 0, Math.PI * 2);
      ctx.fillStyle = color.canopy900;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(cx + ex + eyeShiftX - 0.55 * s, eyeY - 0.6 * s, 0.65 * s, 0, Math.PI * 2);
      ctx.fillStyle = color.white;
      ctx.fill();
    }

    // Cute curved chibi smile
    ctx.beginPath();
    ctx.moveTo(cx - 1.7 * s + eyeShiftX * 0.65, eyeY + 2.3 * s);
    ctx.quadraticCurveTo(
      cx + eyeShiftX * 0.65,
      eyeY + (state === 'escaped' ? 4.2 : 3.6) * s,
      cx + 1.7 * s + eyeShiftX * 0.65,
      eyeY + 2.3 * s,
    );
    ctx.strokeStyle = color.canopy900;
    ctx.lineWidth = 1.4 * s;
    ctx.stroke();
  }

  // 7. Pinched-crown explorer field hat perched cleanly above the chibi eyes
  if (state !== 'caught') {
    drawRangerHat(ctx, cx, headY - 6.2 * s, tile, facing, { dashed: ghost, scale: 0.96 });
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
 * Refined continuous `rex-500` theropod silhouette: raised muscular neck, boxy
 * open-jaw snout with clipped fangs, clipped `escape-700` dorsal triangles,
 * ribbed `sand-50` belly, bent two-clawed tiny arm, and powerful dual hind legs
 * with outlined ivory toe claws.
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
  const squashY = 1 - Math.max(0, Math.min(1, squash)) * 0.1;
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

  // Ground sticker shadow anchored cleanly beneath both stomping feet
  ctx.beginPath();
  ctx.ellipse(cx - 1.0 * s, cy + 19.0 * s, 16.5 * s, 3.0 * s, 0, 0, Math.PI * 2);
  ctx.fillStyle = stickerShadowColor();
  ctx.fill();

  ctx.translate(cx, cy);
  ctx.scale(breathScale * squashX, breathScale * squashY);

  const isHorizontal = facing === 'L' || facing === 'R';
  const flipX = facing === 'L' ? -1 : 1;
  const stride = state === 'patrol' ? (walkFrame === 0 ? 2.6 : -2.6) : 0;

  if (isHorizontal) {
    // Map refined 128×128 artboard coordinates cleanly onto centered 48×48 tile space
    const k = 0.365 * s;
    const tx = (u: number) => (u - 64) * k;
    const ty = (v: number) => (v - 66) * k;
    const isChomp = state === 'chomp';
    const isAlert = state === 'alert';
    const jawDrop = isChomp ? 7.5 : 0;

    // Unified continuous T-Rex silhouette: sweeping tail -> back -> arched neck -> boxy snout -> jaw -> chest
    const traceBodySilhouette = () => {
      ctx.beginPath();
      ctx.moveTo(tx(7), ty(69));
      ctx.quadraticCurveTo(tx(24), ty(70), tx(39), ty(60));
      ctx.bezierCurveTo(tx(46), ty(54), tx(55), ty(50), tx(63), ty(47));
      ctx.bezierCurveTo(tx(66), ty(40), tx(67), ty(31), tx(69), ty(21));
      ctx.bezierCurveTo(tx(71), ty(13), tx(78), ty(10), tx(88), ty(10));
      ctx.lineTo(tx(110), ty(11));
      ctx.bezierCurveTo(tx(118), ty(12), tx(121), ty(17), tx(120), ty(28));
      ctx.lineTo(tx(84), ty(33));
      ctx.lineTo(tx(113), ty(40.5 + jawDrop));
      ctx.bezierCurveTo(
        tx(111),
        ty(47 + jawDrop * 0.8),
        tx(104),
        ty(50 + jawDrop * 0.55),
        tx(94),
        ty(49 + jawDrop * 0.35),
      );
      ctx.lineTo(tx(82), ty(49));
      ctx.bezierCurveTo(tx(77), ty(53), tx(76), ty(57), tx(79), ty(62));
      ctx.bezierCurveTo(tx(85), ty(71), tx(81), ty(85), tx(63), ty(91));
      ctx.bezierCurveTo(tx(39), ty(97), tx(19), ty(86), tx(7), ty(69));
      ctx.closePath();
    };

    ctx.save();
    ctx.scale(flipX, 1);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 1. Back hind leg (`escape-700` shaded terracotta) stepped cleanly behind foreground thigh (no muddled tangent)
    const bs = -stride;
    ctx.beginPath();
    ctx.moveTo(tx(36), ty(81));
    ctx.lineTo(tx(38 + bs * 0.5), ty(94));
    ctx.lineTo(tx(32 + bs), ty(104));
    ctx.lineTo(tx(34 + bs), ty(113));
    ctx.lineTo(tx(47 + bs), ty(113));
    ctx.bezierCurveTo(tx(49 + bs), ty(109.5), tx(46 + bs), ty(107.5), tx(41 + bs), ty(107));
    ctx.lineTo(tx(40 + bs * 0.7), ty(100));
    ctx.lineTo(tx(45 + bs * 0.3), ty(88));
    ctx.closePath();
    ctx.fillStyle = color.escape700;
    ctx.fill();
    applyStickerStroke(ctx, tile, ghost, color.canopy900, 0.92);
    ctx.stroke();

    // 2. Deep dark maroon mouth cavity seated strictly inside the jaw span (zero overhang)
    ctx.beginPath();
    ctx.moveTo(tx(83), ty(32.5));
    ctx.lineTo(tx(118.2), ty(28.0));
    ctx.lineTo(tx(112.5), ty(41.2 + jawDrop));
    ctx.lineTo(tx(83), ty(40.5 + jawDrop * 0.5));
    ctx.closePath();
    ctx.fillStyle = color.chomp700;
    ctx.fill();
    ctx.fillStyle = hexToRgba(color.canopy900, 0.5);
    ctx.fill();

    // 3. Main unified T-Rex body & head fill
    traceBodySilhouette();
    ctx.fillStyle = color.rex500;
    ctx.fill();

    // 4. Clipped interior details: 3 crisp dorsal tiger-stripes, snout highlight, and ribbed `sand-50` belly
    ctx.save();
    traceBodySilhouette();
    ctx.clip();

    // Three clean `escape-700` dorsal triangles clipped strictly inside the back outline
    ctx.fillStyle = color.escape700;
    const stripes: readonly [readonly [number, number], readonly [number, number], readonly [number, number]][] = [
      [[17, 67], [24, 80], [29, 64]],
      [[33, 60], [40, 74], [45, 53]],
      [[48, 50], [55, 63], [60, 45]],
    ];
    for (const [p1, p2, p3] of stripes) {
      ctx.beginPath();
      ctx.moveTo(tx(p1[0]), ty(p1[1]));
      ctx.lineTo(tx(p2[0]), ty(p2[1]));
      ctx.lineTo(tx(p3[0]), ty(p3[1]));
      ctx.closePath();
      ctx.fill();
    }

    // Crisp top-left snout & crown highlight (`rgba(255,255,255,0.25)`)
    ctx.beginPath();
    ctx.moveTo(tx(73), ty(16));
    ctx.quadraticCurveTo(tx(91), ty(11.5), tx(114), ty(14));
    ctx.lineTo(tx(113), ty(19));
    ctx.quadraticCurveTo(tx(91), ty(17), tx(74), ty(21));
    ctx.closePath();
    ctx.fillStyle = stickerHighlightColor();
    ctx.fill();

    // Warm cream `sand-50` belly patch hugging the chest curve
    ctx.beginPath();
    ctx.moveTo(tx(83), ty(49));
    ctx.bezierCurveTo(tx(77), ty(53), tx(76), ty(58), tx(79), ty(63));
    ctx.bezierCurveTo(tx(86), ty(72), tx(82), ty(85), tx(65), ty(91));
    ctx.bezierCurveTo(tx(62), ty(80), tx(64), ty(69), tx(70), ty(58));
    ctx.bezierCurveTo(tx(73), ty(53), tx(77), ty(50), tx(83), ty(49));
    ctx.closePath();
    ctx.fillStyle = color.sand50;
    ctx.fill();

    // Two clean `sand-300` belly scute ribs tucked neatly below the arm (zero arm collision)
    ctx.strokeStyle = color.sand300;
    ctx.lineWidth = 2.4 * k;
    ctx.beginPath();
    ctx.moveTo(tx(68), ty(79.5));
    ctx.lineTo(tx(80), ty(79.5));
    ctx.moveTo(tx(67), ty(85.5));
    ctx.lineTo(tx(76), ty(85.5));
    ctx.stroke();

    ctx.restore();

    // 5. Crisp unified Sticker Park outer silhouette stroke
    traceBodySilhouette();
    applyStickerStroke(ctx, tile, ghost, color.canopy900, 1.0);
    ctx.stroke();

    // 5b. Crisp white fangs clipped strictly inside the open mouth pocket (never eaten by jaw stroke)
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(tx(84.5), ty(33.2));
    ctx.lineTo(tx(118.4), ty(28.5));
    ctx.lineTo(tx(112.4), ty(40.6 + jawDrop));
    ctx.lineTo(tx(84.5), ty(39.4 + jawDrop * 0.5));
    ctx.closePath();
    ctx.clip();

    // Upper row: 3 sharp white fangs
    const upperTeeth = [
      [88.5, 32.8, 92.0, 39.2, 95.6, 31.8],
      [97.8, 31.5, 101.3, 38.2, 104.8, 30.5],
      [107.0, 30.2, 110.5, 36.8, 114.0, 29.2],
    ] as const;
    ctx.fillStyle = color.white;
    for (const [x1, y1, x2, y2, x3, y3] of upperTeeth) {
      ctx.beginPath();
      ctx.moveTo(tx(x1), ty(y1));
      ctx.lineTo(tx(x2), ty(y2 + jawDrop * 0.15));
      ctx.lineTo(tx(x3), ty(y3));
      ctx.closePath();
      ctx.fill();
    }

    // Lower row: 2 crisp upward teeth nesting cleanly between upper fangs
    const lowerTeeth = [
      [94.2, 40.2 + jawDrop, 97.2, 35.4 + jawDrop * 0.72, 100.2, 40.9 + jawDrop],
      [103.6, 41.3 + jawDrop, 106.5, 36.6 + jawDrop * 0.72, 109.4, 41.9 + jawDrop],
    ] as const;
    for (const [x1, y1, x2, y2, x3, y3] of lowerTeeth) {
      ctx.beginPath();
      ctx.moveTo(tx(x1), ty(y1));
      ctx.lineTo(tx(x2), ty(y2));
      ctx.lineTo(tx(x3), ty(y3));
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Crisp outer mouth closing seam on the far right inside jaw tips
    ctx.beginPath();
    ctx.moveTo(tx(118.2), ty(28.4));
    ctx.lineTo(tx(112.6), ty(40.6 + jawDrop));
    ctx.strokeStyle = color.canopy900;
    ctx.lineWidth = 2.6 * k;
    ctx.stroke();

    // Small nostril dot near front snout tip
    ctx.beginPath();
    ctx.arc(tx(111.5), ty(18.5), 2.3 * k, 0, Math.PI * 2);
    ctx.fillStyle = color.canopy900;
    ctx.fill();

    // 6. Bent tiny T-Rex arm with crisp outlined two-finger ivory claws
    ctx.beginPath();
    ctx.moveTo(tx(72.5), ty(64.5));
    ctx.lineTo(tx(71.5), ty(72.0));
    ctx.lineTo(tx(82.0), ty(72.0));
    ctx.strokeStyle = color.canopy900;
    ctx.lineWidth = 7.6 * k;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(tx(72.5), ty(64.5));
    ctx.lineTo(tx(71.5), ty(72.0));
    ctx.lineTo(tx(82.0), ty(72.0));
    ctx.strokeStyle = color.escape500;
    ctx.lineWidth = 3.4 * k;
    ctx.stroke();

    // Outlined white two-finger arm claws (legible on light sand and dark themes)
    for (const [cx1, cy1, cx2, cy2] of [
      [82.5, 70.8, 88.2, 68.4],
      [82.5, 73.2, 88.2, 75.6],
    ] as const) {
      ctx.beginPath();
      ctx.moveTo(tx(cx1), ty(cy1));
      ctx.lineTo(tx(cx2), ty(cy2));
      ctx.strokeStyle = color.canopy900;
      ctx.lineWidth = 4.6 * k;
      ctx.stroke();
      ctx.strokeStyle = color.sand50;
      ctx.lineWidth = 2.1 * k;
      ctx.stroke();
    }

    // 7. Muscular foreground hind leg (`rex-500`) with curved thigh & outlined ivory toe claws
    const fs = stride;
    ctx.beginPath();
    ctx.moveTo(tx(47), ty(69));
    ctx.bezierCurveTo(tx(60), ty(68), tx(65), ty(78), tx(60), ty(89));
    ctx.lineTo(tx(51 + fs * 0.5), ty(97));
    ctx.lineTo(tx(54 + fs), ty(109));
    ctx.lineTo(tx(67 + fs), ty(109.5));
    ctx.bezierCurveTo(tx(70 + fs), ty(112.5), tx(68 + fs), ty(116), tx(62 + fs), ty(116));
    ctx.lineTo(tx(46 + fs), ty(116));
    ctx.bezierCurveTo(tx(42 + fs), ty(116), tx(41 + fs), ty(111), tx(44 + fs), ty(105));
    ctx.lineTo(tx(43 + fs * 0.5), ty(96));
    ctx.bezierCurveTo(tx(46 + fs * 0.2), ty(89), tx(45), ty(81), tx(43), ty(74));
    ctx.fillStyle = color.rex500;
    ctx.fill();
    applyStickerStroke(ctx, tile, ghost, color.canopy900, 1.0);
    ctx.stroke();

    // Outlined ivory toe claws on foreground foot (crisp contrast against sand floor)
    for (const [fx1, fy1, fx2, fy2] of [
      [67.5 + fs, 110.2, 73.8 + fs, 112.2],
      [65.8 + fs, 113.8, 71.5 + fs, 116.0],
    ] as const) {
      ctx.beginPath();
      ctx.moveTo(tx(fx1), ty(fy1));
      ctx.lineTo(tx(fx2), ty(fy2));
      ctx.strokeStyle = color.canopy900;
      ctx.lineWidth = 5.0 * k;
      ctx.stroke();
      ctx.strokeStyle = color.sand50;
      ctx.lineWidth = 2.3 * k;
      ctx.stroke();
    }

    ctx.restore();

    // 8. Upright fierce eye & heavy angled brow (drawn in un-flipped coordinates so never upside down)
    const eyeX = flipX * tx(80.5);
    const eyeY = ty(22.2);
    ctx.beginPath();
    ctx.arc(eyeX, eyeY, 7.2 * k, 0, Math.PI * 2);
    ctx.fillStyle = color.white;
    ctx.fill();
    ctx.strokeStyle = color.canopy900;
    ctx.lineWidth = 3.0 * k;
    ctx.stroke();

    // Forward-locked dark pupil + crisp white catchlight glint
    ctx.beginPath();
    ctx.arc(eyeX + flipX * 2.5 * k, eyeY + 0.2 * k, 3.4 * k, 0, Math.PI * 2);
    ctx.fillStyle = color.canopy900;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(eyeX + flipX * 1.4 * k, eyeY - 1.3 * k, 1.15 * k, 0, Math.PI * 2);
    ctx.fillStyle = color.white;
    ctx.fill();

    // Heavy expressive brow ridge seated cleanly across the upper eye contour
    const browDrop = isChomp ? 4.4 : isAlert ? 1.4 : 3.4;
    ctx.beginPath();
    ctx.moveTo(eyeX - flipX * 8.4 * k, eyeY - (6.4 - browDrop * 0.12) * k);
    ctx.lineTo(eyeX + flipX * 9.0 * k, eyeY - (6.4 - browDrop) * k);
    ctx.strokeStyle = color.canopy900;
    ctx.lineWidth = 4.8 * k;
    ctx.lineCap = 'round';
    ctx.stroke();
  } else {
    // --- Vertical 3/4 view (U / D) — unified boxy snout, dorsal stripes, sharp fangs & brows ---
    const facingDown = facing === 'D';
    const snoutDir = facingDown ? 1 : -1;

    // Sweeping tapering tail protruding opposite snout with dorsal stripe
    ctx.beginPath();
    ctx.moveTo(-5.0 * s, -snoutDir * 8.5 * s);
    ctx.quadraticCurveTo(0, -snoutDir * 23.0 * s, 5.0 * s, -snoutDir * 8.5 * s);
    ctx.closePath();
    ctx.fillStyle = color.rex500;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = color.escape700;
    ctx.fillRect(-5.0 * s, -snoutDir * 16.5 * s, 10.0 * s, snoutDir * 3.2 * s);
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(-5.0 * s, -snoutDir * 8.5 * s);
    ctx.quadraticCurveTo(0, -snoutDir * 23.0 * s, 5.0 * s, -snoutDir * 8.5 * s);
    ctx.closePath();
    applyStickerStroke(ctx, tile, ghost);
    ctx.stroke();

    // Heavy body with sand-50 belly (facing down) or dorsal stripe (facing up)
    ctx.beginPath();
    ctx.ellipse(0, -snoutDir * 1 * s, 15.6 * s, 13.6 * s, 0, 0, Math.PI * 2);
    ctx.fillStyle = color.rex500;
    ctx.fill();

    ctx.save();
    ctx.clip();
    if (facingDown) {
      ctx.beginPath();
      ctx.ellipse(0, 7.2 * s, 8.0 * s, 6.2 * s, 0, 0, Math.PI * 2);
      ctx.fillStyle = color.sand50;
      ctx.fill();
    } else {
      ctx.fillStyle = color.escape700;
      ctx.fillRect(-9.5 * s, -2.0 * s, 19.0 * s, 3.0 * s);
      ctx.fillRect(-7.5 * s, 3.8 * s, 15.0 * s, 2.8 * s);
    }
    ctx.restore();

    ctx.beginPath();
    ctx.ellipse(0, -snoutDir * 1 * s, 15.6 * s, 13.6 * s, 0, 0, Math.PI * 2);
    applyStickerStroke(ctx, tile, ghost);
    ctx.stroke();

    // Iconic tiny side arms matching the side-profile stroke weight
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 12.2 * s, snoutDir * 1.4 * s);
      ctx.lineTo(side * 17.0 * s, snoutDir * 4.4 * s);
      ctx.strokeStyle = color.canopy900;
      ctx.lineWidth = 4.2 * s;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(side * 12.2 * s, snoutDir * 1.4 * s);
      ctx.lineTo(side * 17.0 * s, snoutDir * 4.4 * s);
      ctx.strokeStyle = color.escape500;
      ctx.lineWidth = 1.8 * s;
      ctx.stroke();
    }

    // Boxier theropod head/snout protruding toward facing direction
    const headY = facingDown ? -3.8 * s : -13.2 * s;
    const headH = state === 'chomp' ? 19.6 * s : 17.2 * s;
    roundedRectPath(ctx, -12.6 * s, headY, 25.2 * s, headH, 6.2 * s);
    ctx.fillStyle = color.rex500;
    ctx.fill();

    // Top-left 25% white highlight
    ctx.beginPath();
    ctx.ellipse(-4.2 * s, headY + 4.8 * s, 6.2 * s, 2.5 * s, -0.2, 0, Math.PI * 2);
    ctx.fillStyle = stickerHighlightColor();
    ctx.fill();

    roundedRectPath(ctx, -12.6 * s, headY, 25.2 * s, headH, 6.2 * s);
    applyStickerStroke(ctx, tile, ghost);
    ctx.stroke();

    // Bold upright eyes + fierce angled brows
    const eyeY = facingDown ? headY + 6.0 * s : headY + 10.6 * s;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(side * 5.8 * s, eyeY, 3.3 * s, 0, Math.PI * 2);
      ctx.fillStyle = color.white;
      ctx.fill();
      applyStickerStroke(ctx, tile, ghost, color.canopy900, 0.75);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(side * 5.8 * s, eyeY + snoutDir * 0.9 * s, 1.75 * s, 0, Math.PI * 2);
      ctx.fillStyle = color.canopy900;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(side * 5.3 * s, eyeY + snoutDir * 0.3 * s - 0.5 * s, 0.6 * s, 0, Math.PI * 2);
      ctx.fillStyle = color.white;
      ctx.fill();

      // Fierce brow angled inward
      ctx.beginPath();
      ctx.moveTo(side * 9.6 * s, eyeY - 3.6 * s);
      ctx.lineTo(side * 2.0 * s, eyeY - 1.8 * s);
      ctx.strokeStyle = color.canopy900;
      ctx.lineWidth = 2.3 * s;
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    // Nostrils + visible white fangs on front snout when facing down
    const tipY = facingDown ? headY + headH - 4.0 * s : headY + 4.0 * s;
    if (facingDown) {
      // Snout nostrils
      ctx.fillStyle = color.canopy900;
      ctx.beginPath();
      ctx.arc(-3.6 * s, tipY - 2.6 * s, 1.3 * s, 0, Math.PI * 2);
      ctx.arc(3.6 * s, tipY - 2.6 * s, 1.3 * s, 0, Math.PI * 2);
      ctx.fill();

      // Dark maroon mouth band + white triangular fangs
      const mouthH = state === 'chomp' ? 5.8 * s : 3.4 * s;
      roundedRectPath(ctx, -7.2 * s, tipY - 0.6 * s, 14.4 * s, mouthH, 1.8 * s);
      ctx.fillStyle = color.chomp700;
      ctx.fill();
      ctx.fillStyle = hexToRgba(color.canopy900, 0.45);
      ctx.fill();
      ctx.fillStyle = color.white;
      for (const fx of [-4.6, 1.2]) {
        ctx.beginPath();
        ctx.moveTo(fx * s, tipY - 0.4 * s);
        ctx.lineTo((fx + 1.7) * s, tipY + mouthH * 0.8);
        ctx.lineTo((fx + 3.4) * s, tipY - 0.4 * s);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      ctx.fillStyle = color.canopy900;
      ctx.beginPath();
      ctx.arc(-3.4 * s, tipY, 1.4 * s, 0, Math.PI * 2);
      ctx.arc(3.4 * s, tipY, 1.4 * s, 0, Math.PI * 2);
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

  // Sharp nostril dot near the elongated snout tip
  ctx.beginPath();
  ctx.arc(18.5 * s, -10.0 * s + vt * 0.58, 1.15 * s, 0, Math.PI * 2);
  ctx.fillStyle = color.canopy900;
  ctx.fill();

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

  // Sharp predatory pupil looking forward + tiny glint
  ctx.beginPath();
  ctx.ellipse(eyeX + flipX * 0.85 * s, eyeY, 1.15 * s, 1.75 * s, 0, 0, Math.PI * 2);
  ctx.fillStyle = color.canopy900;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(eyeX + flipX * 0.35 * s, eyeY - 0.7 * s, 0.6 * s, 0, Math.PI * 2);
  ctx.fillStyle = color.white;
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
