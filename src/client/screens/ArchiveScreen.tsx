import { formatParLabel, formatPracticeParkLabel, MICROCOPY } from '../../brand/copy';
import { LEVELS } from '../../shared/levels';
import type { ArchiveParkSummary, LevelDefinition } from '../../shared/types';

export interface ArchiveScreenProps {
  /** From `/api/daily`; when missing (offline) we list every shipped park except today's. */
  readonly archiveParks?: readonly ArchiveParkSummary[];
  readonly todayParkNumber: number;
  readonly onPick: (level: LevelDefinition) => void;
}

const ARCHIVE_CSS = `
  .dd-archive { width: 100%; display: flex; flex-direction: column; gap: var(--dd-space-3); }
  .dd-archive-title { margin: 0; font-family: var(--dd-font-display); font-weight: 400;
    font-size: var(--dd-text-display-m); line-height: var(--dd-lh-display-m); }
  .dd-archive-banner { margin: 0; font-weight: 800; color: var(--dd-text-muted); }
  .dd-archive-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
  .dd-archive-row { width: 100%; min-height: 52px; padding: 0 var(--dd-space-4); display: flex; align-items: center;
    justify-content: space-between; gap: var(--dd-space-2); border: var(--dd-stroke) solid var(--dd-outline);
    border-radius: var(--dd-radius-key); background-color: var(--dd-white); color: var(--dd-canopy-900);
    box-shadow: var(--dd-shadow-key); font-family: var(--dd-font-ui); font-size: var(--dd-text-body); font-weight: 800;
    cursor: pointer; text-align: left; }
  .dd-archive-row:active { transform: translateY(3px); box-shadow: none; }
  .dd-archive-meta { font-size: var(--dd-text-label); color: var(--dd-canopy-700); font-variant-numeric: tabular-nums; }
  @media (prefers-reduced-motion: reduce) { .dd-archive-row:active { transform: none; } }
`;

const DAY_LABEL = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

/**
 * Practice archive (M5 · R24): earlier parks, clearly not counting for today's leaderboard.
 * Parks come from the shared `LEVELS`, so picking one never needs the network.
 */
export function ArchiveScreen({ archiveParks, todayParkNumber, onPick }: ArchiveScreenProps) {
  const rows =
    archiveParks && archiveParks.length > 0
      ? archiveParks
      : LEVELS.filter((l) => l.parkNumber !== todayParkNumber).map((l) => ({
          parkNumber: l.parkNumber,
          dayKey: '',
          weekday: l.weekday,
          par: l.par,
        }));

  return (
    <section className="dd-archive" aria-labelledby="dd-archive-title">
      <style>{ARCHIVE_CSS}</style>
      <h1 id="dd-archive-title" className="dd-archive-title">{MICROCOPY.practiceOlderParks}</h1>
      <p className="dd-archive-banner">{MICROCOPY.practiceBanner}</p>
      <ol className="dd-archive-list">
        {rows.map((park) => {
          const level = LEVELS.find((l) => l.parkNumber === park.parkNumber);
          if (!level) return null;
          return (
            <li key={park.parkNumber}>
              <button type="button" className="dd-archive-row" onClick={() => onPick(level)}>
                <span>{formatPracticeParkLabel(park.parkNumber)}</span>
                <span className="dd-archive-meta">
                  {DAY_LABEL[park.weekday]} · {formatParLabel(park.par)}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
