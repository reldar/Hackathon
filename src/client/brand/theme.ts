/**
 * Dino Dash — Weekday Color Moods & Dark-Mode Frame Theme Controller
 * (PRD R19 · BRANDGUIDELINE.md v1.1 §4.3, §5.6, §5.8, §11.6, §20)
 *
 * Shifts only the outer app frame and first-screen background across Mon–Sun
 * and Reddit/OS dark mode while keeping the 8×8 park board daytime (`sand-200`/`sand-300`).
 * Zero hard-coded hex values — all palette values flow from `src/brand/tokens.ts`.
 */

import { useEffect, useMemo, useState } from 'react';
import { color, weekdayMoods, type WeekdayKey } from '../../brand/tokens';
import type { WeekdayIndex } from '../../shared/types';

export type LogoVariant = 'full' | 'reversed';

export interface ResolvedFrameTheme {
  readonly weekday: WeekdayIndex;
  readonly weekdayKey: WeekdayKey;
  readonly moodLabel: string;
  readonly isDarkFrame: boolean;
  readonly isSystemDark: boolean;
  readonly bg: string;
  readonly surface: string;
  readonly text: string;
  readonly textMuted: string;
  readonly boardFrame: string;
  readonly logoVariant: LogoVariant;
}

/** Fallback weekday (`1` = Tue / `sand-50`) used when an out-of-range index is provided. */
export const DEFAULT_WEEKDAY: WeekdayIndex = 1;

/**
 * Invariant 8×8 board ground tokens (BG §5.8, §11.6).
 * The park board never shifts color across weekday moods or dark mode.
 */
export const BOARD_GROUND_COLORS = {
  tileA: color.sand200,
  tileB: color.sand300,
} as const;

const DARK_SCHEME_QUERY = '(prefers-color-scheme: dark)';

/** Clamps/validates any numeric weekday index to `0..6`, defaulting invalid values to Tue (`1`). */
export function normalizeWeekdayIndex(weekday: number): WeekdayIndex {
  if (Number.isInteger(weekday) && weekday >= 0 && weekday <= 6) {
    return weekday as WeekdayIndex;
  }
  return DEFAULT_WEEKDAY;
}

/**
 * Resolves the active outer-frame theme for a weekday (`0 = Mon .. 6 = Sun`) and system dark-mode flag.
 * Stays 100% consistent with `src/brand/tokens.css` lines 124–181:
 * - Light mode: Mon–Fri use their weekday mood tints with light-frame text; Sat (`#2A4A3D`) and
 *   Sun (`canopy-900`) switch to dark-frame tokens and the reversed logo.
 * - System dark mode: Mon–Fri + Sun resolve `bg` to `canopy-900`, while Sat stays `--dd-mood-sat`
 *   (`#2A4A3D`), all using dark-frame text/surface/boardFrame tokens and the reversed logo.
 */
export function resolveFrameTheme(
  weekday: WeekdayIndex,
  isSystemDark: boolean = false,
): ResolvedFrameTheme {
  const safeWeekday = normalizeWeekdayIndex(weekday);
  const mood = weekdayMoods[safeWeekday];
  const isDarkFrame = isSystemDark || mood.isDarkFrame;

  const bg = isSystemDark
    ? mood.isDarkFrame
      ? mood.bg
      : color.canopy900
    : mood.bg;

  return {
    weekday: safeWeekday,
    weekdayKey: mood.key,
    moodLabel: mood.label,
    isDarkFrame,
    isSystemDark,
    bg,
    surface: isDarkFrame ? color.canopy700 : color.white,
    text: isDarkFrame ? color.sand50 : color.canopy900,
    textMuted: isDarkFrame ? color.fern200 : color.canopy700,
    boardFrame: isDarkFrame ? color.sand300 : color.canopy900,
    logoVariant: isDarkFrame ? 'reversed' : 'full',
  };
}

/** Minimal DOM-like target accepted by `applyDocumentTheme` (browser `HTMLElement` or test stub). */
export interface ThemeRootTarget {
  setAttribute(name: string, value: string): void;
  readonly style?: {
    setProperty?(name: string, value: string): void;
    removeProperty?(name: string): string;
  };
  readonly ownerDocument?: {
    querySelector?(selectors: string): { setAttribute(name: string, value: string): void } | null;
  } | null;
}

/**
 * Syncs `data-weekday` and `data-dark-frame` onto `document.documentElement` (or an explicit root)
 * so the full viewport (`html`/`body` outside `.dd-shell`) matches the weekday mood & dark frame,
 * and updates `<meta name="theme-color">` if present for mobile status bar parity.
 */
export function applyDocumentTheme(
  theme: ResolvedFrameTheme,
  root?: HTMLElement | ThemeRootTarget | null,
): void {
  const target: ThemeRootTarget | null =
    root !== undefined
      ? root
      : typeof document !== 'undefined'
        ? document.documentElement
        : null;

  if (!target) {
    return;
  }

  target.setAttribute('data-weekday', theme.weekdayKey);
  target.setAttribute('data-dark-frame', theme.isDarkFrame ? 'true' : 'false');

  // In tokens.css, `@media (prefers-color-scheme: dark) :root` appears after `[data-weekday="sat"]`
  // with equal specificity on `<html>`, while `.dd-shell[data-weekday="sat"]` resolves to `--dd-mood-sat`.
  // Keeping `--dd-bg` aligned on the root prevents an outer-gutter mismatch on dark-mode Saturdays.
  if (target.style) {
    if (theme.isSystemDark && theme.weekdayKey === 'sat') {
      target.style.setProperty?.('--dd-bg', 'var(--dd-mood-sat)');
    } else {
      target.style.removeProperty?.('--dd-bg');
    }
  }

  const doc =
    target.ownerDocument !== undefined
      ? target.ownerDocument
      : typeof document !== 'undefined'
        ? document
        : null;

  const meta = doc?.querySelector?.('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', theme.bg);
  }
}

/** Safely detects whether the host environment prefers dark color scheme. */
export function detectSystemDarkMode(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia(DARK_SCHEME_QUERY)?.matches === true;
}

/**
 * Subscribes to live `prefers-color-scheme: dark` updates with legacy `addListener` fallback.
 * Returns an unsubscribe cleanup function.
 */
export function subscribeSystemDarkMode(onChange: (isDark: boolean) => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => {};
  }

  const mediaQuery = window.matchMedia(DARK_SCHEME_QUERY);
  if (!mediaQuery) {
    return () => {};
  }

  onChange(mediaQuery.matches === true);

  const handleChange = (event: MediaQueryListEvent) => {
    onChange(event.matches === true);
  };

  if (typeof mediaQuery.addEventListener === 'function') {
    mediaQuery.addEventListener('change', handleChange);
    return () => {
      mediaQuery.removeEventListener('change', handleChange);
    };
  }

  // Legacy WebKit / Safari < 14 fallback
  if (typeof mediaQuery.addListener === 'function') {
    mediaQuery.addListener(handleChange);
    return () => {
      mediaQuery.removeListener(handleChange);
    };
  }

  return () => {};
}

/**
 * React hook that tracks OS/Reddit dark mode live, resolves the active weekday frame theme,
 * and syncs `document.documentElement` attributes + `<meta name="theme-color">`.
 */
export function useFrameTheme(weekday: WeekdayIndex): ResolvedFrameTheme {
  const [isSystemDark, setIsSystemDark] = useState<boolean>(detectSystemDarkMode);

  useEffect(() => subscribeSystemDarkMode(setIsSystemDark), []);

  const theme = useMemo(
    () => resolveFrameTheme(weekday, isSystemDark),
    [weekday, isSystemDark],
  );

  useEffect(() => {
    applyDocumentTheme(theme);
  }, [theme]);

  return theme;
}
