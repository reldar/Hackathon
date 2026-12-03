/**
 * Dino Dash — Responsive HiDPI Board Canvas (`src/client/renderer/BoardCanvas.tsx`)
 * (BRANDGUIDELINE.md v1.1 §5.8, §6.1, §9.1, §12.4, §17.1, §18, §20.1–20.2)
 *
 * Renders the 8×8 Sticker Park board using `renderBoard()`, scaled cleanly for
 * HiDPI screens, clamped to 40–64 px tiles via `tileSize()`, waiting for
 * self-hosted brand fonts (`Lilita One` & `Nunito`) before first text draw.
 */

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
} from 'react';
import { waitForBrandFonts } from '../../brand/fonts';
import { board, tileSize } from '../../brand/tokens';
import type { PreviewState, SimulationState } from '../../shared/sim';
import {
  GRID_COLS,
  GRID_ROWS,
  isInBounds,
  type Coord,
  type HeatmapResponse,
  type LevelDefinition,
} from '../../shared/types';
import {
  buildBoardAriaLabel,
  renderBoard,
  type BoardRenderEffects,
  type BoardRenderOptions,
} from './boardRenderer';

export interface BoardCanvasProps {
  readonly level: LevelDefinition;
  readonly state: SimulationState;
  /** Optional non-spoiler ghost preview state at a selected timeline slot (BG §9.5). */
  readonly previewState?: PreviewState | null;
  /** Community heatmap payload; rendered ONLY when `showHeatmap` is true (BG §16.1). */
  readonly heatmap?: HeatmapResponse | null;
  readonly showHeatmap?: boolean;
  /** True while planning (shows fern corner glyphs & next-tile patrol silhouettes). */
  readonly isPlanning?: boolean;
  /** Ranger tile after each planned step; drawn as a numbered trail while planning. */
  readonly planPath?: readonly Coord[] | null;
  /** Zero-based timeline indices to emphasize on the board (used by select-to-delete mode). */
  readonly highlightedPlanSteps?: readonly number[] | null;
  /** Playback & signature animation effects driven by `playbackController.ts` (H6). */
  readonly effects?: BoardRenderEffects;
  /**
   * Optional upper bound on tile size (e.g. `40` on short phones or `36` on 375×667
   * compact screens, BG §11.4). Defaults to `[board.minTile, board.maxTile]` (`40..64` px).
   */
  readonly maxTilePx?: number;
  /** Optional explicit tile size override in CSS px (clamped `40..64` px). */
  readonly tilePx?: number;
  /**
   * Enables subtle idle motion (fern sway, backpack bob, helipad pulse, dino breathing)
   * when `effects.idleTimeMs` is not driven externally and `prefers-reduced-motion` is off.
   * Defaults to `true`.
   */
  readonly animateIdle?: boolean;
  /** Optional tile click handler (adds `cursor: pointer` only when supplied). */
  readonly onTileClick?: (coord: Coord) => void;
  readonly className?: string;
  readonly style?: CSSProperties;
}

function clampTilePx(px: number, maxTilePx?: number): number {
  const upper =
    maxTilePx !== undefined
      ? Math.max(32, Math.min(board.maxTile, Math.floor(maxTilePx)))
      : board.maxTile;
  const lower = Math.min(board.minTile, upper);
  return Math.max(lower, Math.min(upper, Math.floor(px)));
}

function readViewportWidth(): number {
  if (typeof window === 'undefined') {
    return 375;
  }
  return window.innerWidth || 375;
}

function readReducedMotionPreference(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function BoardCanvas({
  level,
  state,
  previewState = null,
  heatmap = null,
  showHeatmap = false,
  isPlanning = true,
  planPath = null,
  highlightedPlanSteps = null,
  effects,
  maxTilePx,
  tilePx: tilePxOverride,
  animateIdle = true,
  onTileClick,
  className,
  style,
}: BoardCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [viewportWidth, setViewportWidth] = useState<number>(readViewportWidth);
  const [fontsReady, setFontsReady] = useState<boolean>(false);
  const [systemReducedMotion, setSystemReducedMotion] = useState<boolean>(
    readReducedMotionPreference,
  );

  // Track viewport width for responsive `tileSize()` calculation (40–64 px)
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handleResize = () => {
      setViewportWidth(window.innerWidth || 375);
    };
    window.addEventListener('resize', handleResize, { passive: true });
    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  // Track OS/browser `prefers-reduced-motion` changes
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleChange = (event: MediaQueryListEvent) => {
      setSystemReducedMotion(event.matches);
    };
    setSystemReducedMotion(mediaQuery.matches);
    mediaQuery.addEventListener('change', handleChange);
    return () => {
      mediaQuery.removeEventListener('change', handleChange);
    };
  }, []);

  // Wait for self-hosted Lilita One & Nunito fonts before first Canvas text draw (BG §6.1)
  useEffect(() => {
    let active = true;
    waitForBrandFonts().then(() => {
      if (active) {
        setFontsReady(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const resolvedTilePx = useMemo(() => {
    if (tilePxOverride !== undefined) {
      return clampTilePx(tilePxOverride, maxTilePx);
    }
    return clampTilePx(tileSize(viewportWidth), maxTilePx);
  }, [tilePxOverride, viewportWidth, maxTilePx]);

  const boardPx = resolvedTilePx * GRID_COLS;
  const effectiveReducedMotion = Boolean(effects?.reducedMotion ?? systemReducedMotion);
  const isGhostActive = previewState !== null && previewState.step > 0;
  const shouldRunIdleLoop =
    fontsReady &&
    animateIdle &&
    !effectiveReducedMotion &&
    !isGhostActive &&
    effects?.idleTimeMs === undefined;

  // Shared draw routine with crisp HiDPI backing store
  const drawFrame = useMemo(() => {
    return (idleTimeOverride?: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr =
        typeof window !== 'undefined'
          ? Math.max(1, Math.min(window.devicePixelRatio || 1, 3))
          : 1;
      const targetWidth = Math.round(boardPx * dpr);
      const targetHeight = Math.round(boardPx * dpr);

      if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
        canvas.width = targetWidth;
        canvas.height = targetHeight;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const mergedEffects: BoardRenderEffects = {
        ...effects,
        reducedMotion: effectiveReducedMotion,
        idleTimeMs:
          effects?.idleTimeMs !== undefined ? effects.idleTimeMs : idleTimeOverride,
      };

      const renderOptions: BoardRenderOptions = {
        level,
        state,
        tilePx: resolvedTilePx,
        previewState,
        heatmap,
        showHeatmap,
        isPlanning,
        planPath,
        highlightedPlanSteps,
        effects: mergedEffects,
      };

      renderBoard(ctx, renderOptions);
    };
  }, [
    boardPx,
    effects,
    effectiveReducedMotion,
    heatmap,
    isPlanning,
    planPath,
    highlightedPlanSteps,
    level,
    previewState,
    resolvedTilePx,
    showHeatmap,
    state,
  ]);

  // Draw immediately once brand fonts are ready and whenever props change
  useEffect(() => {
    if (!fontsReady) return;
    drawFrame(effectiveReducedMotion ? undefined : 0);
  }, [fontsReady, drawFrame, effectiveReducedMotion]);

  // Optional gentle idle animation loop (ferns sway, backpack bobs, helipad pulses, dinos breathe)
  useEffect(() => {
    if (!shouldRunIdleLoop || typeof window === 'undefined') {
      return undefined;
    }

    let rafId = 0;
    let startMs: number | null = null;
    let lastDrawMs = 0;
    const frameIntervalMs = 33; // ~30 fps for calm, battery-friendly idle motion

    const tick = (now: number) => {
      if (startMs === null) {
        startMs = now;
      }
      if (now - lastDrawMs >= frameIntervalMs) {
        lastDrawMs = now;
        drawFrame(now - startMs);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [shouldRunIdleLoop, drawFrame]);

  const ariaLabel = useMemo(
    () => buildBoardAriaLabel(level, state, previewState, showHeatmap, heatmap, isPlanning ? planPath : null),
    [level, state, previewState, showHeatmap, heatmap, isPlanning, planPath],
  );

  const handleCanvasClick = (event: MouseEvent<HTMLCanvasElement>) => {
    if (!onTileClick || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const col = Math.floor(((event.clientX - rect.left) / rect.width) * GRID_COLS);
    const row = Math.floor(((event.clientY - rect.top) / rect.height) * GRID_ROWS);
    const coord: Coord = { x: col, y: row };
    if (isInBounds(coord)) {
      onTileClick(coord);
    }
  };

  // Frame uses only `--dd-*` design tokens (BG §9.1 & §5.8):
  // 4 px solid border, 12 px radius (`--dd-radius-s`), hard unblurred `--dd-shadow-board`.
  // `aspectRatio: '1 / 1'` + `boxSizing: 'border-box'` guarantees zero clipping on 375 px phones.
  const frameStyle: CSSProperties = {
    boxSizing: 'border-box',
    width: `${boardPx + 8}px`,
    maxWidth: '100%',
    aspectRatio: '1 / 1',
    border: '4px solid var(--dd-board-frame)',
    borderRadius: 'var(--dd-radius-s)',
    boxShadow: 'var(--dd-shadow-board)',
    backgroundColor: 'var(--dd-sand-200)',
    overflow: 'hidden',
    lineHeight: 0,
    flexShrink: 0,
    ...style,
  };

  const canvasStyle: CSSProperties = {
    display: 'block',
    width: '100%',
    height: '100%',
    cursor: onTileClick ? 'pointer' : 'default',
  };

  return (
    <div className={className} style={frameStyle}>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={ariaLabel}
        style={canvasStyle}
        onClick={onTileClick ? handleCanvasClick : undefined}
      />
    </div>
  );
}

export {
  buildBoardAriaLabel,
  renderBoard,
  type BoardRenderEffects,
  type BoardRenderOptions,
};
