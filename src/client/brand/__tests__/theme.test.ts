import { afterEach, describe, expect, it, vi } from 'vitest';
import { color, weekdayMoods } from '../../../brand/tokens';
import type { WeekdayIndex } from '../../../shared/types';
import {
  applyDocumentTheme,
  BOARD_GROUND_COLORS,
  DEFAULT_WEEKDAY,
  detectSystemDarkMode,
  normalizeWeekdayIndex,
  resolveFrameTheme,
  subscribeSystemDarkMode,
  type ThemeRootTarget,
} from '../theme';

const ALL_WEEKDAYS: readonly WeekdayIndex[] = [0, 1, 2, 3, 4, 5, 6];

/** Exact WCAG 2.2 relative luminance calculation for #RRGGBB hex colors. */
function relativeLuminance(hex: string): number {
  const normalized = hex.replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) {
    throw new Error(`Expected 6-digit hex color, received "${hex}"`);
  }

  const channels = [0, 2, 4].map((offset) => {
    const srgb = Number.parseInt(normalized.slice(offset, offset + 2), 16) / 255;
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });

  return 0.2126 * channels[0]! + 0.7152 * channels[1]! + 0.0722 * channels[2]!;
}

/** Exact WCAG 2.2 contrast ratio `(L1 + 0.05) / (L2 + 0.05)`. */
function contrastRatio(foregroundHex: string, backgroundHex: string): number {
  const l1 = relativeLuminance(foregroundHex);
  const l2 = relativeLuminance(backgroundHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

describe('client/brand/theme — Weekday Color Moods & Dark-Mode Frame', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('WCAG 2.2 contrast ratios across all 7 weekdays in light and dark mode', () => {
    it('matches BRANDGUIDELINE §5.6 published anchor ratios', () => {
      expect(contrastRatio(color.canopy900, color.sand50)).toBeCloseTo(14.32, 2);
      expect(contrastRatio(color.canopy700, color.sand50)).toBeCloseTo(8.92, 2);
      expect(contrastRatio(color.canopy900, color.escape500)).toBeCloseTo(5.92, 2);
      expect(contrastRatio(color.sand50, color.canopy700)).toBeCloseTo(8.92, 2);
    });

    for (const isSystemDark of [false, true]) {
      const modeLabel = isSystemDark ? 'dark mode' : 'light mode';

      for (const weekday of ALL_WEEKDAYS) {
        const mood = weekdayMoods[weekday];

        it(`${mood.key} (${mood.label}) in ${modeLabel} meets WCAG 2.2 AA text & non-text contrast`, () => {
          const theme = resolveFrameTheme(weekday, isSystemDark);

          // AA normal text (>= 4.5:1)
          expect(contrastRatio(theme.text, theme.bg)).toBeGreaterThanOrEqual(4.5);
          expect(contrastRatio(theme.textMuted, theme.bg)).toBeGreaterThanOrEqual(4.5);
          expect(contrastRatio(theme.text, theme.surface)).toBeGreaterThanOrEqual(4.5);
          expect(contrastRatio(theme.textMuted, theme.surface)).toBeGreaterThanOrEqual(4.5);

          // Primary Escape Orange CTA (canopy-900 on escape-500 >= 4.5:1)
          expect(contrastRatio(color.canopy900, color.escape500)).toBeGreaterThanOrEqual(4.5);

          // Non-text UI contrast: 4 px board frame on outer frame background (>= 3.0:1)
          expect(contrastRatio(theme.boardFrame, theme.bg)).toBeGreaterThanOrEqual(3.0);
        });
      }
    }
  });

  describe('resolveFrameTheme token resolution & tokens.css parity', () => {
    it('resolves Mon–Fri in light mode to light frames with weekday mood tints and full logo', () => {
      const lightDays: readonly WeekdayIndex[] = [0, 1, 2, 3, 4];

      for (const weekday of lightDays) {
        const mood = weekdayMoods[weekday];
        const theme = resolveFrameTheme(weekday, false);

        expect(theme).toEqual({
          weekday,
          weekdayKey: mood.key,
          moodLabel: mood.label,
          isDarkFrame: false,
          isSystemDark: false,
          bg: mood.bg,
          surface: color.white,
          text: color.canopy900,
          textMuted: color.canopy700,
          boardFrame: color.canopy900,
          logoVariant: 'full',
        });
      }
    });

    it('always resolves Sat (5) and Sun (6) as dark frames with reversed logo in light mode', () => {
      const sat = resolveFrameTheme(5, false);
      expect(sat).toEqual({
        weekday: 5,
        weekdayKey: 'sat',
        moodLabel: 'Dusk',
        isDarkFrame: true,
        isSystemDark: false,
        bg: '#2A4A3D',
        surface: color.canopy700,
        text: color.sand50,
        textMuted: color.fern200,
        boardFrame: color.sand300,
        logoVariant: 'reversed',
      });

      const sun = resolveFrameTheme(6, false);
      expect(sun).toEqual({
        weekday: 6,
        weekdayKey: 'sun',
        moodLabel: 'Night watch',
        isDarkFrame: true,
        isSystemDark: false,
        bg: color.canopy900,
        surface: color.canopy700,
        text: color.sand50,
        textMuted: color.fern200,
        boardFrame: color.sand300,
        logoVariant: 'reversed',
      });
    });

    it('always resolves isSystemDark: true to dark frame & reversed logo (matching tokens.css)', () => {
      for (const weekday of ALL_WEEKDAYS) {
        const mood = weekdayMoods[weekday];
        const theme = resolveFrameTheme(weekday, true);
        const expectedBg = weekday === 5 ? mood.bg : color.canopy900;

        expect(theme).toEqual({
          weekday,
          weekdayKey: mood.key,
          moodLabel: mood.label,
          isDarkFrame: true,
          isSystemDark: true,
          bg: expectedBg,
          surface: color.canopy700,
          text: color.sand50,
          textMuted: color.fern200,
          boardFrame: color.sand300,
          logoVariant: 'reversed',
        });
      }
    });

    it('clamps invalid weekday indices safely to Tue (1 / sand-50)', () => {
      for (const invalid of [-1, 7, 99, Number.NaN, 2.5, Number.POSITIVE_INFINITY]) {
        expect(normalizeWeekdayIndex(invalid)).toBe(DEFAULT_WEEKDAY);
        const resolved = resolveFrameTheme(invalid as WeekdayIndex, false);
        expect(resolved.weekday).toBe(1);
        expect(resolved.weekdayKey).toBe('tue');
        expect(resolved.bg).toBe(color.sand50);
        expect(resolved.moodLabel).toBe('Bright day');
      }
    });
  });

  describe('board ground color invariant (BG §5.8, §11.6)', () => {
    it('never alters board ground colors (sand200 / sand300) across any weekday or dark mode', () => {
      const initialSand200 = color.sand200;
      const initialSand300 = color.sand300;

      for (const isSystemDark of [false, true]) {
        for (const weekday of ALL_WEEKDAYS) {
          resolveFrameTheme(weekday, isSystemDark);
          expect(color.sand200).toBe(initialSand200);
          expect(color.sand300).toBe(initialSand300);
          expect(BOARD_GROUND_COLORS.tileA).toBe('#EEDFB8');
          expect(BOARD_GROUND_COLORS.tileB).toBe('#E2CD98');
        }
      }
    });
  });

  describe('applyDocumentTheme DOM synchronization', () => {
    function createStubRoot(hasThemeColorMeta = true) {
      const attrs = new Map<string, string>();
      const styleProps = new Map<string, string>();
      const metaAttrs = new Map<string, string>();

      const meta = {
        setAttribute: (name: string, value: string) => {
          metaAttrs.set(name, value);
        },
      };

      const root: ThemeRootTarget = {
        setAttribute: (name: string, value: string) => {
          attrs.set(name, value);
        },
        style: {
          setProperty: (name: string, value: string) => {
            styleProps.set(name, value);
          },
          removeProperty: (name: string) => {
            const prev = styleProps.get(name) ?? '';
            styleProps.delete(name);
            return prev;
          },
        },
        ownerDocument: {
          querySelector: (selector: string) =>
            hasThemeColorMeta && selector === 'meta[name="theme-color"]' ? meta : null,
        },
      };

      return { root, attrs, styleProps, metaAttrs };
    }

    it('sets data-weekday, data-dark-frame, and updates meta[name="theme-color"]', () => {
      const { root, attrs, styleProps, metaAttrs } = createStubRoot(true);

      const wedLight = resolveFrameTheme(2, false);
      applyDocumentTheme(wedLight, root);
      expect(attrs.get('data-weekday')).toBe('wed');
      expect(attrs.get('data-dark-frame')).toBe('false');
      expect(metaAttrs.get('content')).toBe('#FCEFD9');
      expect(styleProps.has('--dd-bg')).toBe(false);

      const sunLight = resolveFrameTheme(6, false);
      applyDocumentTheme(sunLight, root);
      expect(attrs.get('data-weekday')).toBe('sun');
      expect(attrs.get('data-dark-frame')).toBe('true');
      expect(metaAttrs.get('content')).toBe(color.canopy900);
      expect(styleProps.has('--dd-bg')).toBe(false);
    });

    it('aligns root --dd-bg on Saturday dark mode and clears override when leaving Sat dark', () => {
      const { root, attrs, styleProps, metaAttrs } = createStubRoot(true);

      applyDocumentTheme(resolveFrameTheme(5, true), root);
      expect(attrs.get('data-weekday')).toBe('sat');
      expect(attrs.get('data-dark-frame')).toBe('true');
      expect(styleProps.get('--dd-bg')).toBe('var(--dd-mood-sat)');
      expect(metaAttrs.get('content')).toBe('#2A4A3D');

      applyDocumentTheme(resolveFrameTheme(0, true), root);
      expect(attrs.get('data-weekday')).toBe('mon');
      expect(attrs.get('data-dark-frame')).toBe('true');
      expect(styleProps.has('--dd-bg')).toBe(false);
      expect(metaAttrs.get('content')).toBe(color.canopy900);
    });

    it('handles missing theme-color meta, null root, and SSR safely', () => {
      const { root, attrs } = createStubRoot(false);
      expect(() => applyDocumentTheme(resolveFrameTheme(1, false), root)).not.toThrow();
      expect(attrs.get('data-weekday')).toBe('tue');
      expect(attrs.get('data-dark-frame')).toBe('false');

      expect(() => applyDocumentTheme(resolveFrameTheme(1, false), null)).not.toThrow();
      expect(() => applyDocumentTheme(resolveFrameTheme(1, false))).not.toThrow();
    });
  });

  describe('system dark mode detection & live subscription', () => {
    it('returns false safely when window is unavailable', () => {
      expect(detectSystemDarkMode()).toBe(false);
      const cleanup = subscribeSystemDarkMode(() => {});
      expect(() => cleanup()).not.toThrow();
    });

    it('subscribes and unsubscribes via matchMedia addEventListener', () => {
      const listeners: Array<(event: MediaQueryListEvent) => void> = [];
      const removeEventListener = vi.fn();

      vi.stubGlobal('window', {
        matchMedia: vi.fn(() => ({
          matches: true,
          addEventListener: (_type: string, cb: (event: MediaQueryListEvent) => void) => {
            listeners.push(cb);
          },
          removeEventListener,
        })),
      });

      expect(detectSystemDarkMode()).toBe(true);

      const seen: boolean[] = [];
      const unsubscribe = subscribeSystemDarkMode((dark) => seen.push(dark));
      expect(seen).toEqual([true]);
      expect(listeners).toHaveLength(1);

      listeners[0]?.({ matches: false } as MediaQueryListEvent);
      expect(seen).toEqual([true, false]);

      unsubscribe();
      expect(removeEventListener).toHaveBeenCalledTimes(1);
    });

    it('falls back to legacy addListener / removeListener when addEventListener is absent', () => {
      const listeners: Array<(event: MediaQueryListEvent) => void> = [];
      const removeListener = vi.fn();

      vi.stubGlobal('window', {
        matchMedia: vi.fn(() => ({
          matches: false,
          addListener: (cb: (event: MediaQueryListEvent) => void) => {
            listeners.push(cb);
          },
          removeListener,
        })),
      });

      const seen: boolean[] = [];
      const unsubscribe = subscribeSystemDarkMode((dark) => seen.push(dark));
      expect(seen).toEqual([false]);
      expect(listeners).toHaveLength(1);

      listeners[0]?.({ matches: true } as MediaQueryListEvent);
      expect(seen).toEqual([false, true]);

      unsubscribe();
      expect(removeListener).toHaveBeenCalledTimes(1);
    });
  });
});
