import splashUrl from '../../../assets/splash/dd_splash_park.svg';
import { formatDailyPlayersLabel, MICROCOPY, TAGLINES, WORDMARK } from '../../brand/copy';
import { DashPrintMark } from '../components/Icons';

export interface StartScreenProps {
  /** Omitted or 0 when the count is unavailable: the line is hidden, never "0 rangers" (N6). */
  readonly playerCount?: number;
  /** Dark frame (Sat/Sun mood or system dark mode) switches to the reversed logo (BG §4.3). */
  readonly darkFrame: boolean;
  readonly onStart: () => void;
  readonly onPractice: () => void;
}

const START_CSS = `
  .dd-start { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: space-between;
    gap: var(--dd-space-4); text-align: center; }
  .dd-lockup { display: flex; align-items: center; justify-content: center; gap: var(--dd-space-3); margin: 0; }
  .dd-start-top { display: flex; flex-direction: column; align-items: center; gap: var(--dd-space-2); }
  .dd-splash { width: 100%; max-width: 360px; height: auto; flex: 0 1 auto; min-height: 0; }
  .dd-start-bottom { width: 100%; display: flex; flex-direction: column; align-items: center; gap: var(--dd-space-2); }
`;

/** First screen (M3 · R10, BG §7.4, §11.3): logo up top, one Start button in the thumb zone. */
export function StartScreen({ playerCount, darkFrame, onStart, onPractice }: StartScreenProps) {
  return (
    <section className="dd-start" aria-labelledby="dd-title">
      <style>{START_CSS}</style>
      <div className="dd-start-top">
        <h1 id="dd-title" className="dd-lockup">
          <DashPrintMark size={48} variant={darkFrame ? 'reversed' : 'full'} />
          <span className="dd-wordmark">{WORDMARK}</span>
        </h1>
        <p className="dd-tagline">{TAGLINES.primary}</p>
      </div>
      <img className="dd-splash" src={splashUrl} width={320} height={200} alt="" />
      <div className="dd-start-bottom">
        <button type="button" className="dd-btn-primary" onClick={onStart}>
          {MICROCOPY.startButton}
        </button>
        <button type="button" className="dd-btn-tertiary" onClick={onPractice}>
          {MICROCOPY.practiceOlderParks} →
        </button>
        {playerCount !== undefined && playerCount > 0 && (
          <p className="dd-social-proof">{formatDailyPlayersLabel(playerCount)}</p>
        )}
      </div>
    </section>
  );
}
