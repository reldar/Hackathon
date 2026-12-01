import { useEffect, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { weekdayMoods } from '../brand/tokens';
import {
  formatParkNumber,
  MAX_STEPS,
  type DailyStateResponse,
} from '../shared/types';

const SHELL_CSS = `
  *, *::before, *::after {
    box-sizing: border-box;
  }

  html, body, #root {
    margin: 0;
    padding: 0;
    min-height: 100dvh;
    background-color: var(--dd-bg);
    color: var(--dd-text);
    font-family: var(--dd-font-ui);
    font-size: var(--dd-text-body);
    line-height: var(--dd-lh-body);
    font-weight: 600;
    -webkit-font-smoothing: antialiased;
  }

  .dd-shell {
    min-height: 100dvh;
    width: 100%;
    max-width: 480px;
    margin: 0 auto;
    padding:
      max(var(--dd-space-3), env(safe-area-inset-top))
      max(var(--dd-space-3), env(safe-area-inset-right))
      max(var(--dd-space-4), env(safe-area-inset-bottom))
      max(var(--dd-space-3), env(safe-area-inset-left));
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: var(--dd-space-4);
    background-color: var(--dd-bg);
    color: var(--dd-text);
  }

  @media (min-width: 600px) {
    .dd-shell {
      padding: var(--dd-space-6);
    }
  }

  .dd-header {
    min-height: var(--dd-tap-min);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--dd-space-2);
  }

  .dd-park-number {
    font-family: var(--dd-font-display);
    font-size: var(--dd-text-display-m);
    line-height: var(--dd-lh-display-m);
    font-weight: 400;
    font-variant-numeric: tabular-nums;
    margin: 0;
  }

  .dd-icon-btn {
    min-width: var(--dd-tap-min);
    min-height: var(--dd-tap-min);
    padding: var(--dd-space-2);
    border: var(--dd-stroke) solid var(--dd-outline);
    border-radius: var(--dd-radius-s);
    background-color: var(--dd-surface);
    color: var(--dd-text);
    box-shadow: var(--dd-shadow-key);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: transform var(--dd-dur-instant) ease-out;
  }

  .dd-icon-btn:active {
    transform: translateY(3px);
    box-shadow: none;
  }

  .dd-hero {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: var(--dd-space-3);
  }

  .dd-wordmark {
    margin: 0;
    font-family: var(--dd-font-display);
    font-size: var(--dd-text-display-l);
    line-height: var(--dd-lh-display-l);
    font-weight: 400;
    letter-spacing: 0.02em;
  }

  .dd-tagline {
    margin: 0;
    max-width: 34ch;
    color: var(--dd-text-muted);
    font-size: var(--dd-text-body);
    line-height: var(--dd-lh-body);
  }

  .dd-stage-preview {
    width: 100%;
    max-width: 344px;
    aspect-ratio: 1 / 1;
    border: 4px solid var(--dd-board-frame);
    border-radius: var(--dd-radius-s);
    background-color: var(--dd-sand-200);
    box-shadow: var(--dd-shadow-board);
    color: var(--dd-canopy-900);
    padding: var(--dd-space-4);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--dd-space-2);
  }

  .dd-stage-label {
    margin: 0;
    font-family: var(--dd-font-display);
    font-size: var(--dd-text-display-m);
    line-height: var(--dd-lh-display-m);
    font-variant-numeric: tabular-nums;
  }

  .dd-stage-hint {
    margin: 0;
    max-width: 28ch;
    font-size: var(--dd-text-label);
    line-height: var(--dd-lh-label);
    font-weight: 800;
    text-align: center;
  }

  .dd-actions {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--dd-space-3);
  }

  .dd-btn-primary {
    min-height: 56px;
    min-width: 200px;
    width: 100%;
    max-width: 280px;
    padding: 0 var(--dd-space-6);
    border: var(--dd-stroke) solid var(--dd-outline);
    border-radius: var(--dd-radius-l);
    background-color: var(--dd-action);
    color: var(--dd-action-text);
    box-shadow: var(--dd-shadow-button);
    font-family: var(--dd-font-ui);
    font-size: var(--dd-text-body);
    line-height: var(--dd-lh-body);
    font-weight: 800;
    cursor: pointer;
    transition: transform var(--dd-dur-instant) ease-out;
  }

  .dd-btn-primary:active {
    transform: translateY(3px);
    box-shadow: none;
    background-color: var(--dd-escape-700);
    color: var(--dd-white);
  }

  .dd-btn-secondary {
    min-height: 48px;
    min-width: 120px;
    padding: 0 var(--dd-space-5);
    border: var(--dd-stroke) solid var(--dd-outline);
    border-radius: var(--dd-radius-key);
    background-color: var(--dd-ranger-500);
    color: var(--dd-white);
    box-shadow: var(--dd-shadow-key);
    font-family: var(--dd-font-ui);
    font-size: var(--dd-text-label);
    line-height: var(--dd-lh-label);
    font-weight: 800;
    cursor: pointer;
    transition: transform var(--dd-dur-instant) ease-out;
  }

  .dd-btn-secondary:active {
    transform: translateY(3px);
    box-shadow: none;
  }

  .dd-social-proof {
    margin: 0;
    color: var(--dd-text-muted);
    font-size: var(--dd-text-caption);
    line-height: var(--dd-lh-caption);
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }

  button:focus-visible,
  a:focus-visible {
    outline: 3px solid var(--dd-focus);
    outline-offset: 2px;
  }

  @media (prefers-reduced-motion: reduce) {
    .dd-icon-btn,
    .dd-btn-primary,
    .dd-btn-secondary {
      transition: none;
    }

    .dd-icon-btn:active,
    .dd-btn-primary:active,
    .dd-btn-secondary:active {
      transform: none;
    }
  }
`;

export function App() {
  const [dailyState, setDailyState] = useState<DailyStateResponse | null>(null);
  const [started, setStarted] = useState(false);
  const [muted, setMuted] = useState(true);

  useEffect(() => {
    let active = true;

    fetch('/api/daily')
      .then(async (response) => {
        if (!response.ok) return null;
        return (await response.json()) as DailyStateResponse;
      })
      .then((data) => {
        if (active && data?.level) {
          setDailyState(data);
        }
      })
      .catch(() => {
        // Silent fallback on first screen per BRANDGUIDELINE §11.3 / PRD N6.
      });

    return () => {
      active = false;
    };
  }, []);

  const parkNumber = dailyState?.level.parkNumber ?? 1;
  const par = dailyState?.level.par ?? 8;
  const weekdayIndex = dailyState?.level.weekday ?? 0;
  const weekdayKey = weekdayMoods[weekdayIndex]?.key ?? 'tue';
  const playerCount = dailyState?.dailyPlayerCount ?? 0;

  return (
    <>
      <style>{SHELL_CSS}</style>
      <main className="dd-shell" data-weekday={weekdayKey}>
        <header className="dd-header">
          <p className="dd-park-number">
            Park #{formatParkNumber(parkNumber)}
            {started ? ` · Par ${par}` : ''}
          </p>
          <button
            type="button"
            className="dd-icon-btn"
            aria-label={muted ? 'Unmute sound' : 'Mute sound'}
            aria-pressed={!muted}
            onClick={() => setMuted((prev) => !prev)}
          >
            {muted ? (
              <VolumeX size={22} strokeWidth={2.5} aria-hidden="true" />
            ) : (
              <Volume2 size={22} strokeWidth={2.5} aria-hidden="true" />
            )}
          </button>
        </header>

        <section className="dd-hero" aria-labelledby="dd-title">
          {!started && (
            <>
              <h1 id="dd-title" className="dd-wordmark">
                DINO DASH
              </h1>
              <p className="dd-tagline">Plan it. Run it. Don't get eaten.</p>
            </>
          )}

          <div
            className="dd-stage-preview"
            role="img"
            aria-label={`Park ${parkNumber}. 8 by 8 stealth grid. Par ${par} steps, up to ${MAX_STEPS} steps per plan.`}
          >
            <p className="dd-stage-label">
              {started ? `0 / ${MAX_STEPS} steps` : `Par ${par}`}
            </p>
            <p className="dd-stage-hint">
              {started
                ? 'Grab the backpack, reach the H. Tap arrows to plan.'
                : 'Collect your backpack and reach the helipad in 14 steps.'}
            </p>
          </div>
        </section>

        <footer className="dd-actions">
          {!started ? (
            <button
              type="button"
              className="dd-btn-primary"
              onClick={() => setStarted(true)}
            >
              Start
            </button>
          ) : (
            <button
              type="button"
              className="dd-btn-secondary"
              onClick={() => setStarted(false)}
            >
              Back to start
            </button>
          )}

          {!started && playerCount > 0 && (
            <p className="dd-social-proof">
              {playerCount.toLocaleString()} rangers played today
            </p>
          )}
        </footer>
      </main>
    </>
  );
}
