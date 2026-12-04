import { describe, expect, it } from 'vitest';
import {
  MAX_VISIBLE_ATTEMPT_SQUARES,
  MULTIPLICATION_SIGN,
  SHARE_SEPARATOR,
  formatShareComment,
  formatShareFromProgress,
  hasShareSpoilers,
} from '../shareFormat';
import type { UserDailyProgress } from '../types';

describe('formatShareComment', () => {
  it('formats standard escape with streak matching BG §15.2 verbatim', () => {
    const out = formatShareComment({
      parkNumber: 14,
      par: 11,
      escaped: true,
      steps: 11,
      catches: 3,
      attemptHistory: ['caught', 'caught', 'caught', 'escaped'],
      streak: 5,
    });

    expect(out).toBe(
      '🦖 Twig & Fang #014 · 11 steps · eaten 3×\n🟥🟥🟥🟩 · par 11 · 🦶 5',
    );
    expect(hasShareSpoilers(out)).toBe(false);
  });

  it('formats zero-catch escape with sunglasses emoji and omits missing streak', () => {
    const out = formatShareComment({
      parkNumber: 14,
      par: 11,
      escaped: true,
      steps: 13,
      catches: 0,
    });

    expect(out).toBe(
      '🦖 Twig & Fang #014 · 13 steps · eaten 0× 😎\n🟩 · par 11',
    );
    expect(hasShareSpoilers(out)).toBe(false);
  });

  it('formats not-yet-escaped runs cleanly without sunglasses', () => {
    const out = formatShareComment({
      parkNumber: 14,
      par: 11,
      escaped: false,
      catches: 7,
    });

    expect(out).toBe(
      '🦖 Twig & Fang #014 · not yet · eaten 7×\n🟥🟥🟥🟥🟥🟥🟥 · par 11',
    );
    expect(hasShareSpoilers(out)).toBe(false);
  });

  it('uses singular "1 step" when steps === 1', () => {
    const out = formatShareComment({
      parkNumber: 1,
      par: 8,
      escaped: true,
      steps: 1,
      catches: 0,
    });

    expect(out).toBe('🦖 Twig & Fang #001 · 1 step · eaten 0× 😎\n🟩 · par 8');
  });

  it('zero-pads park numbers to three digits (#001, #014, #120)', () => {
    const p1 = formatShareComment({
      parkNumber: 1,
      par: 9,
      escaped: true,
      steps: 9,
      catches: 0,
    });
    const p14 = formatShareComment({
      parkNumber: 14,
      par: 11,
      escaped: true,
      steps: 11,
      catches: 1,
    });
    const p120 = formatShareComment({
      parkNumber: 120,
      par: 12,
      escaped: true,
      steps: 12,
      catches: 2,
    });

    expect(p1.split('\n')[0]).toContain('Twig & Fang #001');
    expect(p14.split('\n')[0]).toContain('Twig & Fang #014');
    expect(p120.split('\n')[0]).toContain('Twig & Fang #120');
  });

  it('omits streak segment cleanly when streak is 0, undefined, or null', () => {
    const withZero = formatShareComment({
      parkNumber: 7,
      par: 10,
      escaped: true,
      steps: 10,
      catches: 1,
      streak: 0,
    });
    const withUndefined = formatShareComment({
      parkNumber: 7,
      par: 10,
      escaped: true,
      steps: 10,
      catches: 1,
    });
    const withNull = formatShareComment({
      parkNumber: 7,
      par: 10,
      escaped: true,
      steps: 10,
      catches: 1,
      streak: null,
    });

    const expected = '🦖 Twig & Fang #007 · 10 steps · eaten 1×\n🟥🟩 · par 10';
    expect(withZero).toBe(expected);
    expect(withUndefined).toBe(expected);
    expect(withNull).toBe(expected);
    expect(withZero).not.toContain('🦶');
  });

  it('caps visible attempt squares at 10 and appends +{overflow}', () => {
    expect(MAX_VISIBLE_ATTEMPT_SQUARES).toBe(10);

    const exactTen = formatShareComment({
      parkNumber: 5,
      par: 12,
      escaped: true,
      steps: 12,
      catches: 9,
    });
    expect(exactTen.split('\n')[1]).toBe('🟥🟥🟥🟥🟥🟥🟥🟥🟥🟩 · par 12');

    const thirteenNotEscaped = formatShareComment({
      parkNumber: 5,
      par: 12,
      escaped: false,
      catches: 13,
    });
    expect(thirteenNotEscaped.split('\n')[1]).toBe(
      '🟥🟥🟥🟥🟥🟥🟥🟥🟥🟥+3 · par 12',
    );

    const twelveWithEscape = formatShareComment({
      parkNumber: 5,
      par: 12,
      escaped: true,
      steps: 13,
      catches: 11,
      streak: 2,
    });
    expect(twelveWithEscape.split('\n')[1]).toBe(
      '🟥🟥🟥🟥🟥🟥🟥🟥🟥🟥+2 · par 12 · 🦶 2',
    );
    expect(hasShareSpoilers(twelveWithEscape)).toBe(false);
  });

  it('strictly uses U+00B7 middle dot separator and U+00D7 multiplication sign', () => {
    const out = formatShareComment({
      parkNumber: 14,
      par: 11,
      escaped: true,
      steps: 11,
      catches: 3,
      streak: 5,
    });

    expect(SHARE_SEPARATOR).toBe(' \u00B7 ');
    expect(MULTIPLICATION_SIGN).toBe('\u00D7');

    // Verify middle dot U+00B7 is present and not ASCII dot/pipe/bullet
    const middleDots = [...out].filter((ch) => ch === '\u00B7');
    expect(middleDots).toHaveLength(4);
    expect(out).not.toContain(' • ');
    expect(out).not.toContain(' | ');

    // Verify multiplication sign U+00D7 is used and not ASCII 'x'
    expect(out).toContain('eaten 3\u00D7');
    expect(out).not.toMatch(/eaten \d+x/);
  });

  it('always outputs exactly two lines', () => {
    const out = formatShareComment({
      parkNumber: 2,
      par: 9,
      escaped: true,
      steps: 10,
      catches: 2,
      streak: 3,
    });
    expect(out.split('\n')).toHaveLength(2);
  });
});

describe('formatShareFromProgress', () => {
  it('formats directly from server-verified UserDailyProgress', () => {
    const progress: UserDailyProgress = {
      hasPlayedToday: true,
      attemptsCount: 4,
      catchesCount: 3,
      escaped: true,
      bestSteps: 11,
      rank: 42,
      streak: 5,
      attemptHistory: ['caught', 'caught', 'caught', 'escaped'],
      catchTiles: [
        { x: 2, y: 3 },
        { x: 4, y: 1 },
      ],
    };

    const out = formatShareFromProgress(14, 11, progress);
    expect(out).toBe(
      '🦖 Twig & Fang #014 · 11 steps · eaten 3×\n🟥🟥🟥🟩 · par 11 · 🦶 5',
    );
    expect(hasShareSpoilers(out)).toBe(false);
  });
});

describe('hasShareSpoilers', () => {
  it('returns false for all valid share card variants', () => {
    const samples = [
      formatShareComment({
        parkNumber: 14,
        par: 11,
        escaped: true,
        steps: 11,
        catches: 3,
        streak: 5,
      }),
      formatShareComment({
        parkNumber: 1,
        par: 8,
        escaped: true,
        steps: 8,
        catches: 0,
      }),
      formatShareComment({
        parkNumber: 99,
        par: 14,
        escaped: false,
        catches: 12,
      }),
    ];

    for (const sample of samples) {
      expect(hasShareSpoilers(sample)).toBe(false);
    }
  });

  it('detects direction arrows, move sequences, coordinates, and route hints', () => {
    expect(hasShareSpoilers('Try ▲▶▼◀ to escape')).toBe(true);
    expect(hasShareSpoilers('Plan: U, R, HIDE, D')).toBe(true);
    expect(hasShareSpoilers('Move sequence: UUDLR')).toBe(true);
    expect(hasShareSpoilers('Use HIDE on the fern')).toBe(true);
    expect(hasShareSpoilers('Caught at (3, 4)')).toBe(true);
    expect(hasShareSpoilers('Danger tile 2,5')).toBe(true);
    expect(hasShareSpoilers('Go to tile B4')).toBe(true);
    expect(hasShareSpoilers('Best route: go right then up')).toBe(true);
  });
});
