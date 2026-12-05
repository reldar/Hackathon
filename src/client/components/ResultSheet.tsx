import { useEffect, useRef } from 'react';
import {
  formatPointsEarned,
  formatSafeSoFarHeadline,
  MICROCOPY,
  pickCaughtMessage,
  pickEscapedMessage,
  RESULT_BANNERS,
} from '../../brand/copy';
import { isSafePartialRun } from '../../shared/sim';
import type { LevelDefinition, SimulationResult, UserDailyProgress } from '../../shared/types';
import { RotateCcw } from './Icons';
import { ConfettiOverlay } from './ConfettiOverlay';
import { ShareButton } from './ShareButton';

export interface ResultSheetProps {
  readonly level: LevelDefinition;
  readonly result: SimulationResult;
  /** Server progress after this run; null when offline or practice fell back to local sim. */
  readonly progress: UserDailyProgress | null;
  readonly isPractice: boolean;
  /** 1-based run number on this park (seeds the caught joke). */
  readonly attemptNumber: number;
  readonly canPostComment: boolean;
  readonly onRewind: () => void;
  readonly onSeeHeatmap?: () => void;
  /** Daily escapes only: opens today's best escapes (M5). */
  readonly onSeeLeaderboard?: () => void;
  readonly onToast: (message: string) => void;
  /** "Safe so far" runs: return to planning from where the run stopped (checkpoint). */
  readonly onKeepGoing?: () => void;
}

const SHEET_CSS = `
  /* Filled sticker label: approved pairs (white/chomp-700 7.75:1, white/ranger-500 5.02:1) in light and dark. */
  .dd-banner { align-self: flex-start; margin: 0; padding: 0 var(--dd-space-3); color: var(--dd-white);
    border: var(--dd-stroke) solid var(--dd-outline); border-radius: var(--dd-radius-s); box-shadow: var(--dd-shadow-key);
    font-family: var(--dd-font-display); font-weight: 400;
    font-size: var(--dd-text-display-xl); line-height: var(--dd-lh-display-xl); }
  .dd-banner-caught { background-color: var(--dd-chomp-700); }
  .dd-banner-escaped { background-color: var(--dd-ranger-500); }
  .dd-sheet-headline { margin: 0; font-weight: 800; font-size: var(--dd-text-title); line-height: var(--dd-lh-title); }
  .dd-sheet-joke { margin: 0; color: var(--dd-text-muted); }
  .dd-stats { display: flex; justify-content: space-around; align-items: stretch; margin: 0;
    padding: var(--dd-space-2) 0; border-top: 1px solid var(--dd-divider); border-bottom: 1px solid var(--dd-divider); }
  .dd-stat { flex: 1; display: flex; flex-direction: column; align-items: center; margin: 0; }
  .dd-stat + .dd-stat { border-left: 1px solid var(--dd-divider); }
  .dd-stat dd { margin: 0; font-family: var(--dd-font-display); font-size: var(--dd-text-display-l);
    line-height: var(--dd-lh-display-l); font-variant-numeric: tabular-nums; }
  .dd-stat dt { order: 2; font-size: var(--dd-text-caption); line-height: var(--dd-lh-caption); font-weight: 800;
    color: var(--dd-text-muted); letter-spacing: 0.06em; }
  .dd-chip-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .dd-par-chip { align-self: flex-start; min-height: 28px; padding: 0 var(--dd-space-3);
    border-radius: var(--dd-radius-pill); background-color: var(--dd-amber-400); color: var(--dd-canopy-900);
    border: var(--dd-stroke) solid var(--dd-outline); box-shadow: 0 2px 0 var(--dd-outline);
    font-weight: 800; font-size: var(--dd-text-label); line-height: 24px; }
  .dd-points-chip { align-self: flex-start; min-height: 28px; padding: 0 var(--dd-space-3);
    border-radius: var(--dd-radius-pill); background-color: var(--dd-fern-200); color: var(--dd-canopy-900);
    border: var(--dd-stroke) solid var(--dd-outline); box-shadow: 0 2px 0 var(--dd-outline);
    font-weight: 800; font-size: var(--dd-text-label); line-height: 24px; font-variant-numeric: tabular-nums; }
`;

/** Caught / Escaped slide-up result sheet (R13, R14, BG §11.5). The board stays visible above. */
export function ResultSheet({
  level,
  result,
  progress,
  isPractice,
  attemptNumber,
  canPostComment,
  onRewind,
  onSeeHeatmap,
  onSeeLeaderboard,
  onToast,
  onKeepGoing,
}: ResultSheetProps) {
  const primaryRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => primaryRef.current?.focus(), []);

  const last = result.steps[result.steps.length - 1];
  const escaped = result.escaped;
  const caught = result.caught;

  const caughtCopy =
    !escaped && caught
      ? pickCaughtMessage({
          reason: caught.reason,
          step: caught.step,
          dinoKind: caught.dinoKind,
          dinoName: caught.dinoName,
          parkNumber: level.parkNumber,
          attemptNumber,
          triggeredTwig: last?.triggeredTwig ?? false,
          hasBackpack: result.hasBackpack,
          caughtTile: caught.tile,
          helipadTile: level.helipad,
        })
      : null;

  const escapedCopy = escaped
    ? pickEscapedMessage({
        steps: result.stepsUsed,
        par: level.par,
        // Practice progress from the server is the daily one: its catch count isn't this park's.
        ...(!isPractice ? { catchesToday: progress?.catchesCount } : {}),
        isFirstRunToday: attemptNumber === 1,
      })
    : null;

  const rank = !isPractice ? progress?.rank ?? null : null;

  return (
    <div className="dd-scrim">
      <style>{SHEET_CSS}</style>
      {escaped && !isSafePartialRun(result) && <ConfettiOverlay />}
      <section className="dd-sheet" role="dialog" aria-modal="true" data-result-sheet="true" aria-labelledby="dd-result-banner" aria-live="assertive">
        {isSafePartialRun(result) && onKeepGoing ? (
          <>
            <h2 id="dd-result-banner" className="dd-banner dd-banner-escaped">{MICROCOPY.safeSoFarBanner}</h2>
            <p className="dd-sheet-headline">{formatSafeSoFarHeadline(result.stepsUsed)}</p>
            <button ref={primaryRef} type="button" className="dd-btn-secondary dd-btn-block" onClick={onKeepGoing}>
              <span>{MICROCOPY.keepGoingButton}</span>
            </button>
            <button type="button" className="dd-btn-tertiary" onClick={onRewind}>
              {MICROCOPY.rewindButton}
            </button>
          </>
        ) : escaped ? (
          <>
            <h2 id="dd-result-banner" className="dd-banner dd-banner-escaped">{RESULT_BANNERS.escaped}</h2>
            {(result.stepsUsed === level.par ||
              (!isPractice && level.specialEvent === 'sunday_safari') ||
              (!isPractice && progress?.pointsEarned && progress.pointsEarned > 0)) && (
              <div className="dd-chip-row">
                {result.stepsUsed === level.par && <span className="dd-par-chip">{MICROCOPY.parBadge}</span>}
                {!isPractice && level.specialEvent === 'sunday_safari' && (
                  <span className="dd-par-chip">{MICROCOPY.sundaySafariBadge}</span>
                )}
                {!isPractice && progress?.pointsEarned !== undefined && progress.pointsEarned > 0 && (
                  <span className="dd-points-chip">{formatPointsEarned(progress.pointsEarned)}</span>
                )}
              </div>
            )}
            <dl className="dd-stats">
              <div className="dd-stat"><dt>{MICROCOPY.statStepsLabel}</dt><dd>{result.stepsUsed}</dd></div>
              <div className="dd-stat"><dt>{MICROCOPY.statParLabel}</dt><dd>{level.par}</dd></div>
              {rank !== null && <div className="dd-stat"><dt>{MICROCOPY.statRankLabel}</dt><dd>#{rank}</dd></div>}
            </dl>
            <p className="dd-sheet-joke">{escapedCopy?.message}</p>
            {!isPractice && progress && (
              <ShareButton parkNumber={level.parkNumber} canPostComment={canPostComment} onToast={onToast} />
            )}
            <button ref={primaryRef} type="button" className="dd-btn-tertiary" onClick={onRewind}>
              {MICROCOPY.tryForFewerSteps}
            </button>
            {onSeeLeaderboard && (
              <button type="button" className="dd-btn-tertiary" onClick={onSeeLeaderboard}>
                {MICROCOPY.leaderboardTitle} →
              </button>
            )}
          </>
        ) : (
          <>
            <h2 id="dd-result-banner" className="dd-banner dd-banner-caught">{RESULT_BANNERS.caught}</h2>
            <p className="dd-sheet-headline">{caughtCopy?.headline}</p>
            <p className="dd-sheet-joke">{caughtCopy?.joke}</p>
            <button ref={primaryRef} type="button" className="dd-btn-secondary dd-btn-block" onClick={onRewind}>
              <RotateCcw size={20} />
              <span>{MICROCOPY.rewindButton}</span>
            </button>
            {onSeeHeatmap && (
              <button type="button" className="dd-btn-tertiary" onClick={onSeeHeatmap}>
                {MICROCOPY.heatmapLink} →
              </button>
            )}
          </>
        )}
      </section>
    </div>
  );
}
