import { useEffect, useRef } from 'react';
import { MICROCOPY, pickCaughtMessage, pickEscapedMessage, RESULT_BANNERS } from '../../brand/copy';
import type { LevelDefinition, SimulationResult, UserDailyProgress } from '../../shared/types';
import { RotateCcw } from './Icons';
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
  readonly onToast: (message: string) => void;
}

const SHEET_CSS = `
  @keyframes dd-sheet-up { from { transform: translateY(100%); } to { transform: translateY(0); } }
  .dd-scrim {
    position: fixed; inset: 0; z-index: 800;
    background-color: var(--dd-scrim);
    display: flex; align-items: flex-end; justify-content: center;
  }
  .dd-sheet {
    width: 100%; max-width: 480px;
    padding: var(--dd-space-5) var(--dd-space-5) max(var(--dd-space-5), env(safe-area-inset-bottom));
    background-color: var(--dd-surface); color: var(--dd-text);
    border: var(--dd-stroke) solid var(--dd-outline); border-bottom: none;
    border-radius: var(--dd-radius-card) var(--dd-radius-card) 0 0;
    box-shadow: var(--dd-shadow-card);
    display: flex; flex-direction: column; gap: var(--dd-space-3);
    animation: dd-sheet-up var(--dd-dur-card) var(--dd-ease-out);
  }
  /* Filled sticker label: approved pairs (white/chomp-700 7.75:1, white/ranger-500 5.02:1) in light and dark. */
  .dd-banner { align-self: flex-start; margin: 0; padding: 0 var(--dd-space-3); color: var(--dd-white);
    border: var(--dd-stroke) solid var(--dd-outline); border-radius: var(--dd-radius-s); box-shadow: var(--dd-shadow-key);
    font-family: var(--dd-font-display); font-weight: 400;
    font-size: var(--dd-text-display-xl); line-height: var(--dd-lh-display-xl); }
  .dd-banner-caught { background-color: var(--dd-chomp-700); }
  .dd-banner-escaped { background-color: var(--dd-ranger-500); }
  .dd-sheet-headline { margin: 0; font-weight: 800; font-size: var(--dd-text-title); line-height: var(--dd-lh-title); }
  .dd-sheet-joke { margin: 0; color: var(--dd-text-muted); }
  .dd-stats { display: flex; justify-content: space-around; margin: 0; padding: var(--dd-space-2) 0; }
  .dd-stat { display: flex; flex-direction: column; align-items: center; margin: 0; }
  .dd-stat dd { margin: 0; font-family: var(--dd-font-display); font-size: var(--dd-text-display-l);
    line-height: var(--dd-lh-display-l); font-variant-numeric: tabular-nums; }
  .dd-stat dt { order: 2; font-size: var(--dd-text-caption); line-height: var(--dd-lh-caption); font-weight: 800;
    color: var(--dd-text-muted); letter-spacing: 0.06em; }
  .dd-par-chip { align-self: flex-start; min-height: 28px; padding: 0 var(--dd-space-3);
    border-radius: 14px; background-color: var(--dd-amber-400); color: var(--dd-canopy-900);
    border: var(--dd-stroke) solid var(--dd-outline);
    font-weight: 800; font-size: var(--dd-text-label); line-height: 24px; }
  @media (prefers-reduced-motion: reduce) { .dd-sheet { animation: none; } }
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
  onToast,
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
        catchesToday: progress?.catchesCount,
        isFirstRunToday: attemptNumber === 1,
      })
    : null;

  const rank = !isPractice ? progress?.rank ?? null : null;

  return (
    <div className="dd-scrim">
      <style>{SHEET_CSS}</style>
      <section className="dd-sheet" role="dialog" aria-modal="true" aria-labelledby="dd-result-banner" aria-live="assertive">
        {escaped ? (
          <>
            <h2 id="dd-result-banner" className="dd-banner dd-banner-escaped">{RESULT_BANNERS.escaped}</h2>
            {result.stepsUsed === level.par && <span className="dd-par-chip">{MICROCOPY.parBadge}</span>}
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
