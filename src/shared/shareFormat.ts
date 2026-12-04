/**
 * Dino Dash — Spoiler-Free Two-Line Share Formatter (PRD R22, BRANDGUIDELINE §15.2)
 *
 * Pure, zero-DOM TypeScript module shared by `src/client` and `src/server`.
 * Emojis are permitted here because this module formats Reddit share comments exclusively.
 */

import {
  formatParkNumber,
  type AttemptHistoryEntry,
  type UserDailyProgress,
} from './types';

/** Middle dot separator with surrounding spaces (` · `, U+00B7). */
export const SHARE_SEPARATOR = ' \u00B7 ' as const;

/** Multiplication sign (`×`, U+00D7) — never the ASCII letter `x`. */
export const MULTIPLICATION_SIGN = '\u00D7' as const;

/** Maximum number of attempt squares displayed before appending `+{overflow}`. */
export const MAX_VISIBLE_ATTEMPT_SQUARES = 10 as const;

export interface ShareCommentInput {
  readonly parkNumber: number;
  readonly par: number;
  readonly escaped: boolean;
  /** Steps used on the escaped run (required when `escaped === true`). */
  readonly steps?: number | null;
  /** Total catches recorded on this park today. */
  readonly catches: number;
  /**
   * Optional ordered attempt outcomes (`'caught' | 'escaped'`).
   * When omitted or empty, synthesized from `catches` (`🟥`) plus a trailing `🟩` if escaped.
   */
  readonly attemptHistory?: readonly AttemptHistoryEntry[];
  /** Optional streak count in days. Omitted cleanly when `0`, negative, or undefined. */
  readonly streak?: number | null;
}

function normalizeNonNegativeInt(value: number | null | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.trunc(value));
}

function buildAttemptRow(input: ShareCommentInput, catches: number): string {
  let squares: string[];

  if (input.attemptHistory && input.attemptHistory.length > 0) {
    squares = input.attemptHistory.map((entry) =>
      entry === 'escaped' ? '🟩' : '🟥',
    );
  } else {
    squares = Array.from({ length: catches }, () => '🟥');
    if (input.escaped) {
      squares.push('🟩');
    }
  }

  if (squares.length <= MAX_VISIBLE_ATTEMPT_SQUARES) {
    return squares.join('');
  }

  const visible = squares.slice(0, MAX_VISIBLE_ATTEMPT_SQUARES).join('');
  const overflow = squares.length - MAX_VISIBLE_ATTEMPT_SQUARES;
  return `${visible}+${overflow}`;
}

/**
 * Formats a player's run summary into the locked spoiler-free two-line Reddit share card
 * (BRANDGUIDELINE §15.2):
 *
 * ```text
 * 🦖 Twig & Fang #014 · 11 steps · eaten 3×
 * 🟥🟥🟥🟩 · par 11 · 🦶 5
 * ```
 */
export function formatShareComment(input: ShareCommentInput): string {
  const parkId = formatParkNumber(input.parkNumber);
  const par = normalizeNonNegativeInt(input.par);
  const catches = normalizeNonNegativeInt(input.catches);
  const steps = normalizeNonNegativeInt(input.steps);
  const streak = normalizeNonNegativeInt(input.streak);

  const hasValidEscape = input.escaped && steps > 0;
  const resultPart = hasValidEscape
    ? steps === 1
      ? '1 step'
      : `${steps} steps`
    : 'not yet';

  const catchesPart =
    hasValidEscape && catches === 0
      ? `eaten 0${MULTIPLICATION_SIGN} 😎`
      : `eaten ${catches}${MULTIPLICATION_SIGN}`;

  const line1 = [
    `🦖 Twig & Fang #${parkId}`,
    resultPart,
    catchesPart,
  ].join(SHARE_SEPARATOR);

  const attemptRow = buildAttemptRow(input, catches);
  const line2Parts: string[] = [];
  if (attemptRow.length > 0) {
    line2Parts.push(attemptRow);
  }
  line2Parts.push(`par ${par}`);
  if (streak > 0) {
    line2Parts.push(`🦶 ${streak}`);
  }

  const line2 = line2Parts.join(SHARE_SEPARATOR);

  return `${line1}\n${line2}`;
}

/**
 * Convenience wrapper formatting a share comment directly from server-verified `UserDailyProgress`.
 */
export function formatShareFromProgress(
  parkNumber: number,
  par: number,
  progress: UserDailyProgress,
): string {
  return formatShareComment({
    parkNumber,
    par,
    escaped: progress.escaped,
    steps: progress.bestSteps,
    catches: progress.catchesCount,
    attemptHistory: progress.attemptHistory,
    streak: progress.streak,
  });
}

const DIRECTION_ARROW_PATTERN = /[▲▼◀▶↑↓←→⬆⬇⬅➡]/u;
const MOVE_SEQUENCE_PATTERN =
  /\b(?:U|D|L|R|HIDE)(?:\s*[,/\->]\s*|\s+)(?:U|D|L|R|HIDE)\b|\b[UDLR]{3,}\b|\bHIDE\b/;
const COORD_PAIR_PATTERN = /\(\s*\d+\s*,\s*\d+\s*\)|\b[0-7]\s*,\s*[0-7]\b/;
const GRID_LABEL_PATTERN = /\b[A-Ha-h][1-8]\b/;
const ROUTE_SPOILER_PATTERN =
  /\b(?:route|solution|move list|moves:|go up|go down|go left|go right|go north|go south|go east|go west)\b/i;

/**
 * Safety check verifying that a share string does not leak directions/arrows,
 * move sequences, board coordinates, or route descriptions (PRD R22, BG §15.2).
 */
export function hasShareSpoilers(text: string): boolean {
  return (
    DIRECTION_ARROW_PATTERN.test(text) ||
    MOVE_SEQUENCE_PATTERN.test(text) ||
    COORD_PAIR_PATTERN.test(text) ||
    GRID_LABEL_PATTERN.test(text) ||
    ROUTE_SPOILER_PATTERN.test(text)
  );
}
