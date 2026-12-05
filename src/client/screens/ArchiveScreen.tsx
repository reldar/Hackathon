import {
  formatParLabel,
  formatTutorialParkLabel,
  MICROCOPY,
} from '../../brand/copy';
import { LEVELS as TUTORIAL_PARKS } from '../../shared/levels';
import type { ArchiveParkSummary, LevelDefinition } from '../../shared/types';
import { ArrowRight } from '../components/Icons';

export interface ArchiveScreenProps {
  /** Retained for backwards compatibility; daily-bank mode shows only the 7 tutorial parks. */
  readonly archiveParks?: readonly ArchiveParkSummary[];
  readonly todayParkNumber: number;
  /** Opens a local offline tutorial park (the 7 hand-made progressive parks). */
  readonly onPick: (level: LevelDefinition) => void;
}

const ARCHIVE_CSS = `
  .dd-archive { width: 100%; display: flex; flex-direction: column; gap: var(--dd-space-3); }
  .dd-archive-head { display: flex; flex-direction: column; gap: var(--dd-space-1); }
  .dd-archive-title { margin: 0; font-family: var(--dd-font-display); font-weight: 400;
    font-size: var(--dd-text-display-m); line-height: var(--dd-lh-display-m); }
  .dd-archive-banner { margin: 0; font-size: var(--dd-text-label); font-weight: 700; color: var(--dd-text-muted); }
  .dd-archive-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
  .dd-archive-row { width: 100%; min-height: 54px; padding: 0 var(--dd-space-4); display: flex; align-items: center;
    justify-content: space-between; gap: var(--dd-space-2); border: var(--dd-stroke) solid var(--dd-outline);
    border-radius: var(--dd-radius-key); background-color: var(--dd-white); color: var(--dd-canopy-900);
    box-shadow: var(--dd-shadow-key); font-family: var(--dd-font-ui); font-size: var(--dd-text-body); font-weight: 800;
    cursor: pointer; text-align: left;
    transition: transform var(--dd-dur-instant) var(--dd-ease-out),
      box-shadow var(--dd-dur-instant) var(--dd-ease-out),
      background-color var(--dd-dur-instant) ease; }
  .dd-archive-row:active { transform: translateY(3px); box-shadow: none; }
  .dd-archive-left { display: inline-flex; align-items: center; gap: 10px; min-width: 0; }
  .dd-archive-swatch { width: 14px; height: 14px; border-radius: 50%; flex-shrink: 0;
    border: 1.5px solid var(--dd-outline); }
  .dd-archive-right { display: inline-flex; align-items: center; gap: 8px; flex-shrink: 0; }
  .dd-archive-meta { font-size: var(--dd-text-label); color: var(--dd-canopy-700); font-variant-numeric: tabular-nums; }
  .dd-archive-arrow { color: var(--dd-canopy-700); transition: transform var(--dd-dur-instant) var(--dd-ease-out); }
  @media (hover: hover) and (pointer: fine) {
    .dd-archive-row:hover {
      transform: translateY(-1px);
      box-shadow: var(--dd-shadow-key-hover);
      background-color: var(--dd-sand-50);
    }
    .dd-archive-row:hover .dd-archive-arrow {
      transform: translateX(2px);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .dd-archive-row, .dd-archive-arrow { transition: none; }
    .dd-archive-row:hover, .dd-archive-row:active, .dd-archive-row:hover .dd-archive-arrow { transform: none; }
  }
`;

const DAY_KEY = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
const TUTORIAL_TIER = ['Easy', 'Easy', 'Medium', 'Medium', 'Medium', 'Hard', 'Hard'] as const;

/**
 * Tutorial & offline practice hub:
 * Lists ONLY the 7 hand-made progressive tutorial parks (never previous daily parks).
 */
export function ArchiveScreen({ onPick }: ArchiveScreenProps) {
  return (
    <section className="dd-archive" aria-labelledby="dd-archive-title">
      <style>{ARCHIVE_CSS}</style>
      <div className="dd-archive-head">
        <h1 id="dd-archive-title" className="dd-archive-title">{MICROCOPY.tutorialSectionTitle}</h1>
        <p className="dd-archive-banner">{MICROCOPY.tutorialSectionHint}</p>
      </div>
      <ol className="dd-archive-list">
        {TUTORIAL_PARKS.map((level, idx) => {
          const moodKey = DAY_KEY[level.weekday] ?? 'tue';
          const tierLabel = TUTORIAL_TIER[idx] ?? 'Medium';
          return (
            <li key={`tutorial-${level.parkNumber}`}>
              <button
                type="button"
                className="dd-archive-row"
                onClick={() => onPick(level)}
              >
                <span className="dd-archive-left">
                  <span
                    className="dd-archive-swatch"
                    style={{ backgroundColor: `var(--dd-mood-${moodKey})` }}
                    aria-hidden="true"
                  />
                  <span>{formatTutorialParkLabel(idx + 1)}</span>
                </span>
                <span className="dd-archive-right">
                  <span className="dd-archive-meta">
                    {tierLabel} · {formatParLabel(level.par)}
                  </span>
                  <ArrowRight size={18} className="dd-archive-arrow" aria-hidden="true" />
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
