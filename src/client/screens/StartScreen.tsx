import { formatDailyPlayersLabel, MICROCOPY, TAGLINES, WORDMARK } from '../../brand/copy';
import { DashPrintMark } from '../components/Icons';
import { SplashParkScene } from '../components/SplashParkScene';

export interface StartScreenProps {
  /** Omitted or 0 when the count is unavailable: the line is hidden, never "0 rangers" (N6). */
  readonly playerCount?: number;
  /** Dark frame (Sat/Sun mood or system dark mode) switches to the reversed logo (BG §4.3). */
  readonly darkFrame: boolean;
  /** Optional weekday mood label (e.g. "Morning mist", "Dusk") shown subtly beneath the park scene (BG §11.6). */
  readonly moodLabel?: string;
  readonly onStart: () => void;
  readonly onPractice: () => void;
}

const START_CSS = `
  @keyframes dd-hero-in {
    from {
      opacity: 0;
      transform: translateY(6px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  .dd-start {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-between;
    gap: var(--dd-space-4);
    padding-top: var(--dd-space-2);
    padding-bottom: var(--dd-space-2);
    text-align: center;
  }

  .dd-start-hero {
    flex: 1;
    width: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--dd-space-5);
    padding-bottom: var(--dd-space-3);
    min-height: 0;
    animation: dd-hero-in var(--dd-dur-card) var(--dd-ease-out) both;
  }

  .dd-start-top {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--dd-space-2);
  }

  .dd-lockup {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--dd-space-3);
    margin: 0;
  }

  .dd-splash-figure {
    width: 100%;
    margin: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--dd-space-2);
    min-height: 0;
  }

  .dd-splash {
    display: block;
    width: 100%;
    max-width: 360px;
    max-height: 36dvh;
    height: auto;
    object-fit: contain;
    flex: 0 1 auto;
    min-height: 0;
  }

  .dd-mood-caption {
    margin: 0;
    color: var(--dd-text-muted);
    font-size: var(--dd-text-caption);
    line-height: var(--dd-lh-caption);
    font-weight: 700;
  }

  .dd-start-bottom {
    flex-shrink: 0;
    width: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--dd-space-3);
  }

  .dd-start-secondary {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--dd-space-1);
  }

  @media (max-height: 640px) {
    .dd-start {
      gap: var(--dd-space-3);
      padding-top: var(--dd-space-1);
      padding-bottom: var(--dd-space-1);
    }

    .dd-start-hero {
      gap: var(--dd-space-3);
      padding-bottom: 0;
    }

    .dd-splash {
      max-height: 30dvh;
    }
  }

  @media (min-height: 760px) {
    .dd-start-hero {
      gap: var(--dd-space-6);
      padding-bottom: var(--dd-space-4);
    }

    .dd-start-bottom {
      padding-bottom: var(--dd-space-2);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .dd-start-hero {
      animation: none;
    }
  }
`;

/** First screen (M3/M8 · R10, BG §7.4, §11.3, §11.6): cohesive hero up top, one Start button in the thumb zone. */
export function StartScreen({ playerCount, darkFrame, moodLabel, onStart, onPractice }: StartScreenProps) {
  return (
    <section className="dd-start" aria-labelledby="dd-title">
      <style>{START_CSS}</style>
      <div className="dd-start-hero">
        <div className="dd-start-top">
          <h1 id="dd-title" className="dd-lockup">
            <DashPrintMark size={48} variant={darkFrame ? 'reversed' : 'full'} />
            <span className="dd-wordmark">{WORDMARK}</span>
          </h1>
          <p className="dd-tagline">{TAGLINES.primary}</p>
        </div>
        <figure className="dd-splash-figure">
          <SplashParkScene />
          {moodLabel ? <figcaption className="dd-mood-caption">{moodLabel}</figcaption> : null}
        </figure>
      </div>
      <div className="dd-start-bottom">
        <button type="button" className="dd-btn-primary" onClick={onStart}>
          {MICROCOPY.startButton}
        </button>
        <div className="dd-start-secondary">
          <button type="button" className="dd-btn-tertiary" onClick={onPractice}>
            {MICROCOPY.practiceOlderParks} →
          </button>
          {playerCount !== undefined && playerCount > 0 && (
            <p className="dd-social-proof">{formatDailyPlayersLabel(playerCount)}</p>
          )}
        </div>
      </div>
    </section>
  );
}
