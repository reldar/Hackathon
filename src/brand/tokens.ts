// src/brand/tokens.ts — keep in sync with tokens.css (BRANDGUIDELINE.md v1.1 §5, §9.3, §9.4, §11.6, §12.2, §20.2)

export const color = {
  canopy900: "#10291F",
  canopy700: "#1F4D3A",
  ranger500: "#2E7D57",
  fern400: "#4CAF6A",
  fern200: "#A8DDB0",
  sand50: "#FBF6E9",
  sand200: "#EEDFB8",
  sand300: "#E2CD98",
  escape500: "#FF7A1A",
  escape700: "#B84A00",
  chomp500: "#E5383B",
  chomp700: "#A4161A",
  rex500: "#D9653B",
  raptor500: "#3B7EA1",
  pack500: "#2F80ED",
  rock500: "#7C766B",
  rock700: "#545048",
  twig600: "#8A5A2E",
  amber400: "#F2B134",
  mint500: "#2BB673",
  medalSilver: "#C9C9C9",
  medalBronze: "#D99A5B",
  white: "#FFFFFF",
} as const;

export const heatRamp = ["#FFF1C1", "#FFD27A", "#FF9F4A", "#C62828", "#7A1218"] as const;

export const board = {
  cols: 8,
  rows: 8,
  padding: 12,
  minTile: 40,
  maxTile: 64,
  artBase: 48,
  strokeAtBase: 2, // outline width at 48 px; scale = tile / 48
  ghostAlpha: 0.4,
  coneFillAlpha: 0.22,
  coneOverlapMaxAlpha: 0.35,
} as const;

export const motion = {
  stepMs: 400,
  stepFastMs: 120,
  phases: {
    player: [0, 160],
    twig: [160, 220],
    dinos: [220, 360],
    check: [360, 400],
  },
  shake: { px: 6, cycles: 3, ms: 300 },
} as const;

export const tileSize = (viewportWidth: number): number =>
  Math.max(
    board.minTile,
    Math.min(board.maxTile, Math.floor((viewportWidth - 2 * board.padding) / board.cols)),
  );

export type WeekdayKey = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

export interface WeekdayMood {
  readonly key: WeekdayKey;
  readonly label: string;
  readonly bg: string;
  readonly isDarkFrame: boolean;
}

// 0 = Monday .. 6 = Sunday (§11.6)
export const weekdayMoods: readonly [
  WeekdayMood,
  WeekdayMood,
  WeekdayMood,
  WeekdayMood,
  WeekdayMood,
  WeekdayMood,
  WeekdayMood,
] = [
  { key: "mon", label: "Morning mist", bg: "#EAF4EC", isDarkFrame: false },
  { key: "tue", label: "Bright day", bg: color.sand50, isDarkFrame: false },
  { key: "wed", label: "Warm noon", bg: "#FCEFD9", isDarkFrame: false },
  { key: "thu", label: "Golden hour", bg: "#FBE3C4", isDarkFrame: false },
  { key: "fri", label: "Sunset", bg: "#F9D3B4", isDarkFrame: false },
  { key: "sat", label: "Dusk", bg: "#2A4A3D", isDarkFrame: true },
  { key: "sun", label: "Night watch", bg: color.canopy900, isDarkFrame: true },
] as const;

// Board draw order / z-index (§9.3, 1..10)
export const zOrder = {
  ground: 1,
  tileObjects: 2,
  heatmap: 3,
  visionCones: 4,
  patrolRoutes: 5,
  ghosts: 6,
  dinosaurs: 7,
  player: 8,
  effects: 9,
  uiOverlays: 10,
} as const;

// Vision & patrol pattern specs (§9.4)
export const trexHatch = {
  color: color.chomp500,
  angleDeg: 45,
  spacingPx: 4,
  lineWidthPx: 1.5,
  edgeWidthPx: 2,
  edgeStyle: "solid",
  fillAlpha: 0.22,
  patternAlpha: 0.55,
} as const;

export const raptorDots = {
  color: color.amber400,
  dotSizePx: 3,
  spacingPx: 6,
  edgeWidthPx: 2,
  edgeStyle: "dashed",
  fillAlpha: 0.22,
  patternAlpha: 0.7,
} as const;

export const patrolLine = {
  color: color.canopy900,
  dotSizePx: 2,
  gapPx: 6,
  chevronEveryTiles: 2,
  alpha: 0.35,
} as const;

export const visionPatterns = {
  trexHatch,
  raptorDots,
  patrolLine,
} as const;
