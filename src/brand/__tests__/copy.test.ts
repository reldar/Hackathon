import { describe, expect, it } from 'vitest';
import {
  BRAND_NAME,
  buildCaughtHeadline,
  CAUGHT_MESSAGE_MAX_LENGTH,
  CAUGHT_MESSAGES,
  ESCAPED_MESSAGES,
  formatDailyPlayersLabel,
  formatHeatmapTotalLabel,
  formatLeaderboardYou,
  formatParkLabel,
  formatParkParHeader,
  formatParLabel,
  formatPracticeParkLabel,
  formatStepCounter,
  formatStepPreviewLabel,
  formatStepsCount,
  formatStreakLabel,
  MICROCOPY,
  pickCaughtMessage,
  pickEscapedMessage,
  RESULT_BANNERS,
  TAGLINES,
  WORDMARK,
  type CaughtMessageBranch,
} from '../copy';

const EMOJI_REGEX = /\p{Extended_Pictographic}/u;

const BANNED_IP_PATTERNS = [
  /\bjurassic\b/i,
  /\bisla\s+nublar\b/i,
  /\bingen\b/i,
  /\bhammond\b/i,
  /\bblue\b/i,
  /\bclever\s+girl\b/i,
  /\blife\s+finds\s+a\s+way\b/i,
  /\bmust\s+go\s+faster\b/i,
  /\bobjects\s+in\s+mirror\b/i,
  /\bhold\s+onto\b/i,
  /\bwelcome\s+to\b/i,
];

const BANNED_AI_AND_VOICE_PATTERNS = [
  /\bdelve\b/i,
  /\bleverage\b/i,
  /\bseamless\b/i,
  /\bultimate\b/i,
  /\belevate\b/i,
  /\bunleash\b/i,
  /\bexperience\s+the\s+thrill\b/i,
  /\brookie\b/i,
  /\bnot\s+[^,.!?]+,\s+(?:just|but)\s+/i,
  /\u2014/, // em-dash
];

function collectAllCopyStrings(): string[] {
  const strings: string[] = [
    BRAND_NAME,
    WORDMARK,
    ...Object.values(TAGLINES),
    ...Object.values(RESULT_BANNERS),
    ...Object.values(MICROCOPY),
    ...Object.values(CAUGHT_MESSAGES).flat(),
    ESCAPED_MESSAGES.par,
    ESCAPED_MESSAGES.nearPar(12, 11),
    ESCAPED_MESSAGES.scenic,
    ESCAPED_MESSAGES.firstTry,
    ESCAPED_MESSAGES.manyCatches(6),
    formatParkLabel(14),
    formatPracticeParkLabel(3),
    formatParLabel(11),
    formatParkParHeader(14, 11),
    formatStepCounter(9),
    formatStepPreviewLabel(7),
    formatStepsCount(11),
    formatStreakLabel(3),
    formatDailyPlayersLabel(1204),
    formatHeatmapTotalLabel(1204),
    formatLeaderboardYou(11, 42),
    buildCaughtHeadline({ reason: 'cone', step: 7, dinoKind: 'trex', dinoName: 'Big Rex' }),
    buildCaughtHeadline({ reason: 'same_tile', step: 5, dinoKind: 'raptor', dinoName: 'Dot' }),
    buildCaughtHeadline({ reason: 'head_on_swap', step: 6, dinoKind: 'trex', dinoName: 'Big Rex' }),
    buildCaughtHeadline({ reason: 'out_of_steps', step: 14 }),
  ];
  return strings;
}

describe('copy guardrails (BRANDGUIDELINE.md §14, §18, §19)', () => {
  const allCopy = collectAllCopyStrings();

  it('contains zero raw system emojis anywhere in copy.ts', () => {
    for (const line of allCopy) {
      expect(line, `Found raw emoji in: "${line}"`).not.toMatch(EMOJI_REGEX);
    }
  });

  it('contains zero Jurassic Park / film IP words or quotes', () => {
    for (const line of allCopy) {
      for (const pattern of BANNED_IP_PATTERNS) {
        expect(line, `Banned IP match (${pattern}) in: "${line}"`).not.toMatch(pattern);
      }
    }
  });

  it('contains zero AI buzzwords, "not X, just/but Y" contrasts, em-dashes, or "Rookie"', () => {
    for (const line of allCopy) {
      for (const pattern of BANNED_AI_AND_VOICE_PATTERNS) {
        expect(line, `Banned voice/AI pattern (${pattern}) in: "${line}"`).not.toMatch(pattern);
      }
    }
  });

  it('keeps every caught joke line <= 70 characters', () => {
    for (const [branch, lines] of Object.entries(CAUGHT_MESSAGES)) {
      expect(lines.length, `Branch ${branch} must have at least one line`).toBeGreaterThan(0);
      for (const line of lines) {
        expect(
          line.length,
          `Caught line in "${branch}" exceeds ${CAUGHT_MESSAGE_MAX_LENGTH} chars (${line.length}): "${line}"`,
        ).toBeLessThanOrEqual(CAUGHT_MESSAGE_MAX_LENGTH);
      }
    }
  });
});

describe('locked header & microcopy formatting (BG §1.2, §3.2, §14.6, §16.2)', () => {
  it('matches locked brand strings and microcopy', () => {
    expect(TAGLINES.primary).toBe("Plan it. Run it. Don't get eaten.");
    expect(MICROCOPY.startButton).toBe('Start');
    expect(MICROCOPY.inlineHint).toBe('Plan: backpack first, H last, in 14 steps or fewer.');
    expect(MICROCOPY.runButton).toBe('Run');
    expect(MICROCOPY.rewindButton).toBe('Rewind');
    expect(MICROCOPY.leaderboardEmpty).toBe(
      'No escapes yet today. The dinosaurs are undefeated. For now.',
    );
    expect(MICROCOPY.leaderboardOfflineToast).toBe(
      'The leaderboard is napping. Your run still counts.',
    );
  });

  it('zero-pads park numbers to 3 digits', () => {
    expect(formatParkLabel(1)).toBe('Park #001');
    expect(formatParkLabel(14)).toBe('Park #014');
    expect(formatPracticeParkLabel(3)).toBe('Park #003 · Practice');
    expect(formatParkParHeader(14, 11)).toBe('Park #014 · Par 11');
  });

  it('formats counters, streaks, and community labels cleanly', () => {
    expect(formatStepCounter(9)).toBe('9/14');
    expect(formatStepPreviewLabel(7)).toBe('Step 7 of 14');
    expect(formatStreakLabel(3)).toBe('3-day streak');
    expect(formatDailyPlayersLabel(1)).toBe('1 ranger played today');
    expect(formatDailyPlayersLabel(1204)).toBe('1,204 rangers played today');
    expect(formatHeatmapTotalLabel(1)).toBe('1 ranger eaten today');
    expect(formatHeatmapTotalLabel(42)).toBe('42 rangers eaten today');
    expect(formatLeaderboardYou(11, 42)).toBe('You · 11 steps · #42');
  });
});

describe('buildCaughtHeadline (R13)', () => {
  it('names Big Rex and exact step for cone and collisions', () => {
    expect(
      buildCaughtHeadline({ reason: 'cone', step: 7, dinoKind: 'trex', dinoName: 'Big Rex' }),
    ).toBe('Big Rex spotted you on step 7.');
    expect(
      buildCaughtHeadline({ reason: 'same_tile', step: 4, dinoKind: 'trex', dinoName: 'Big Rex' }),
    ).toBe('You ran into Big Rex on step 4.');
    expect(
      buildCaughtHeadline({
        reason: 'head_on_swap',
        step: 6,
        dinoKind: 'trex',
        dinoName: 'Big Rex',
      }),
    ).toBe('You ran head-on into Big Rex on step 6.');
  });

  it('names Dot and exact step for raptor catches and falls back from dinoKind', () => {
    expect(
      buildCaughtHeadline({ reason: 'cone', step: 3, dinoKind: 'raptor' }),
    ).toBe('Dot spotted you on step 3.');
    expect(
      buildCaughtHeadline({ reason: 'same_tile', step: 5, dinoKind: 'raptor', dinoName: 'Dot' }),
    ).toBe('You ran into Dot on step 5.');
  });

  it('builds out-of-steps headline cleanly without a dinosaur name', () => {
    expect(buildCaughtHeadline({ reason: 'out_of_steps', step: 14 })).toBe(
      'Out of steps on step 14.',
    );
  });
});

describe('pickCaughtMessage (deterministic & all §14.4 branches)', () => {
  it('is strictly deterministic for the same parkNumber and attemptNumber', () => {
    const params = {
      reason: 'cone' as const,
      step: 7,
      parkNumber: 14,
      attemptNumber: 2,
      dinoKind: 'trex' as const,
      dinoName: 'Big Rex' as const,
    };

    const first = pickCaughtMessage(params);
    const second = pickCaughtMessage(params);
    const third = pickCaughtMessage(params);

    expect(first).toEqual(second);
    expect(second).toEqual(third);
  });

  it('cycles through all lines in a branch across consecutive attempts without back-to-back repeats', () => {
    const seen = new Set<string>();
    let prev = '';
    for (let attempt = 1; attempt <= CAUGHT_MESSAGES.trex_cone.length; attempt++) {
      const res = pickCaughtMessage({
        reason: 'cone',
        step: 4,
        parkNumber: 14,
        attemptNumber: attempt,
        dinoKind: 'trex',
        dinoName: 'Big Rex',
      });
      expect(res.joke).not.toBe(prev);
      prev = res.joke;
      seen.add(res.joke);
    }
    expect(seen.size).toBe(CAUGHT_MESSAGES.trex_cone.length);
  });

  it('routes every §14.4 branch accurately', () => {
    const cases: Array<{
      expectedBranch: CaughtMessageBranch;
      params: Parameters<typeof pickCaughtMessage>[0];
    }> = [
      {
        expectedBranch: 'trex_cone',
        params: {
          reason: 'cone',
          step: 6,
          parkNumber: 14,
          attemptNumber: 1,
          dinoKind: 'trex',
          dinoName: 'Big Rex',
        },
      },
      {
        expectedBranch: 'trex_collision',
        params: {
          reason: 'same_tile',
          step: 6,
          parkNumber: 14,
          attemptNumber: 1,
          dinoKind: 'trex',
          dinoName: 'Big Rex',
        },
      },
      {
        expectedBranch: 'trex_collision',
        params: {
          reason: 'head_on_swap',
          step: 6,
          parkNumber: 14,
          attemptNumber: 2,
          dinoKind: 'trex',
          dinoName: 'Big Rex',
        },
      },
      {
        expectedBranch: 'raptor_cone',
        params: {
          reason: 'cone',
          step: 5,
          parkNumber: 14,
          attemptNumber: 1,
          dinoKind: 'raptor',
          dinoName: 'Dot',
        },
      },
      {
        expectedBranch: 'raptor_collision',
        params: {
          reason: 'same_tile',
          step: 5,
          parkNumber: 14,
          attemptNumber: 1,
          dinoKind: 'raptor',
          dinoName: 'Dot',
        },
      },
      {
        expectedBranch: 'raptor_collision',
        params: {
          reason: 'head_on_swap',
          step: 5,
          parkNumber: 14,
          attemptNumber: 2,
          dinoKind: 'raptor',
          dinoName: 'Dot',
        },
      },
      {
        expectedBranch: 'twig',
        params: {
          reason: 'cone',
          step: 4,
          parkNumber: 14,
          attemptNumber: 1,
          dinoKind: 'trex',
          dinoName: 'Big Rex',
          triggeredTwig: true,
        },
      },
      {
        expectedBranch: 'out_of_steps',
        params: {
          reason: 'out_of_steps',
          step: 14,
          parkNumber: 14,
          attemptNumber: 1,
        },
      },
      {
        expectedBranch: 'near_miss',
        params: {
          reason: 'cone',
          step: 13,
          parkNumber: 14,
          attemptNumber: 1,
          dinoKind: 'trex',
          dinoName: 'Big Rex',
        },
      },
      {
        expectedBranch: 'near_miss',
        params: {
          reason: 'cone',
          step: 8,
          parkNumber: 14,
          attemptNumber: 2,
          dinoKind: 'raptor',
          dinoName: 'Dot',
          hasBackpack: true,
          caughtTile: { x: 6, y: 7 },
          helipadTile: { x: 7, y: 7 },
        },
      },
    ];

    for (const testCase of cases) {
      const result = pickCaughtMessage(testCase.params);
      expect(result.branch).toBe(testCase.expectedBranch);
      expect(CAUGHT_MESSAGES[testCase.expectedBranch]).toContain(result.joke);
      expect(result.headline.length).toBeGreaterThan(0);
    }
  });

  it('does not trigger near_miss when 1 tile from helipad without the backpack', () => {
    const result = pickCaughtMessage({
      reason: 'cone',
      step: 8,
      parkNumber: 14,
      attemptNumber: 1,
      dinoKind: 'trex',
      dinoName: 'Big Rex',
      hasBackpack: false,
      caughtTile: { x: 6, y: 7 },
      helipadTile: { x: 7, y: 7 },
    });
    expect(result.branch).toBe('trex_cone');
  });
});

describe('pickEscapedMessage (all §14.5 branches)', () => {
  it('picks par message when steps === par', () => {
    expect(pickEscapedMessage({ steps: 11, par: 11 })).toEqual({
      branch: 'par',
      message: "Escaped at par. The dinosaurs didn't even look up.",
    });
  });

  it('picks near_par message when steps is par + 1 or par + 2', () => {
    expect(pickEscapedMessage({ steps: 12, par: 11 })).toEqual({
      branch: 'near_par',
      message: 'Out in 12. Par is 11, think you can shave a step?',
    });
    expect(pickEscapedMessage({ steps: 13, par: 11 })).toEqual({
      branch: 'near_par',
      message: 'Out in 13. Par is 11, think you can shave a step?',
    });
  });

  it('picks scenic message when steps is par + 3 or more', () => {
    expect(pickEscapedMessage({ steps: 14, par: 11 })).toEqual({
      branch: 'scenic',
      message: 'You made it! The scenic route, but you made it.',
    });
  });

  it('picks first_try message on first run of the day', () => {
    expect(
      pickEscapedMessage({ steps: 12, par: 11, catchesToday: 0, isFirstRunToday: true }),
    ).toEqual({
      branch: 'first_try',
      message: 'First try. The park staff are worried about you.',
    });
  });

  it('picks many_catches message after 5 or more catches today', () => {
    expect(pickEscapedMessage({ steps: 11, par: 11, catchesToday: 5 })).toEqual({
      branch: 'many_catches',
      message: 'Escaped after 5 snack breaks. Persistence wins.',
    });
    expect(pickEscapedMessage({ steps: 13, par: 11, catchesToday: 8 })).toEqual({
      branch: 'many_catches',
      message: 'Escaped after 8 snack breaks. Persistence wins.',
    });
  });
});
