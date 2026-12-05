import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import {
  formatParkParHeader,
  formatStreakLabel,
  formatTotalPointsLabel,
  formatTutorialParkLabel,
  MICROCOPY,
  WORDMARK,
} from '../brand/copy';
import { LEVELS } from '../shared/levels';
import {
  formatParkNumber,
  type DailyStateResponse,
  type LevelDefinition,
  type UserDailyProgress,
} from '../shared/types';
import { soundEngine } from './audio/synth';
import { useFrameTheme } from './brand/theme';
import { ArrowLeft, BookOpen, FootprintTrailIcon, Info, Volume2, VolumeX } from './components/Icons';
import { Toast } from './components/Toast';
import { StartScreen } from './screens/StartScreen';

const loadPlayScreen = () =>
  import('./screens/PlayScreen').then((m) => ({ default: m.PlayScreen }));
const loadArchiveScreen = () =>
  import('./screens/ArchiveScreen').then((m) => ({ default: m.ArchiveScreen }));
const loadHowToPlayModal = () =>
  import('./components/HowToPlayModal').then((m) => ({ default: m.HowToPlayModal }));
const loadParkGuideModal = () =>
  import('./components/ParkGuideModal').then((m) => ({ default: m.ParkGuideModal }));

const PlayScreen = lazy(loadPlayScreen);
const ArchiveScreen = lazy(loadArchiveScreen);
const HowToPlayModal = lazy(loadHowToPlayModal);
const ParkGuideModal = lazy(loadParkGuideModal);

type Screen = 'start' | 'archive' | 'play';

/** Practice state built from a shared park: no network needed (R24, N6). */
function practiceDaily(base: DailyStateResponse, level: LevelDefinition): DailyStateResponse {
  return {
    ...base,
    level: { ...level, isPractice: true },
    isPractice: true,
    canPostComment: false,
    userProgress: { ...base.userProgress, hasPlayedToday: false, attemptsCount: 0, catchesCount: 0, attemptHistory: [], catchTiles: [] },
  };
}

/** Offline fallback (N6): play the first shipped park locally if `/api/daily` is unreachable. */
const OFFLINE_DAILY: DailyStateResponse = {
  dayKey: '',
  level: LEVELS[0]!,
  isPractice: true,
  username: null,
  canPostComment: false,
  userProgress: {
    hasPlayedToday: false,
    attemptsCount: 0,
    catchesCount: 0,
    escaped: false,
    bestSteps: null,
    rank: null,
    streak: 0,
    attemptHistory: [],
    catchTiles: [],
  },
};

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
    scrollbar-color: var(--dd-text-muted) transparent;
    scrollbar-width: thin;
  }

  ::selection {
    background-color: var(--dd-amber-400);
    color: var(--dd-canopy-900);
  }

  button {
    -webkit-tap-highlight-color: transparent;
    touch-action: manipulation;
    user-select: none;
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
    .dd-shell[data-mode='play'] {
      padding: var(--dd-space-4) var(--dd-space-6);
    }
  }

  .dd-header {
    min-height: var(--dd-tap-min);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
  }

  .dd-park-number {
    font-family: var(--dd-font-display);
    font-size: clamp(18px, 4.6vw, 22px);
    line-height: 1.15;
    letter-spacing: 0.01em;
    font-weight: 400;
    font-variant-numeric: tabular-nums;
    margin: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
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
    transition: transform var(--dd-dur-instant) var(--dd-ease-out),
      box-shadow var(--dd-dur-instant) var(--dd-ease-out),
      background-color var(--dd-dur-instant) ease;
  }

  .dd-icon-btn:active {
    transform: translateY(3px);
    box-shadow: none;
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
    box-shadow: var(--dd-lip-light), var(--dd-shadow-button);
    font-family: var(--dd-font-ui);
    font-size: var(--dd-text-body);
    line-height: var(--dd-lh-body);
    font-weight: 800;
    letter-spacing: 0.01em;
    cursor: pointer;
    transition: transform var(--dd-dur-instant) var(--dd-ease-out),
      box-shadow var(--dd-dur-instant) var(--dd-ease-out),
      background-color var(--dd-dur-instant) ease;
  }

  .dd-btn-primary:active {
    transform: translateY(4px);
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
    box-shadow: var(--dd-lip-light), var(--dd-shadow-key);
    font-family: var(--dd-font-ui);
    font-size: var(--dd-text-label);
    line-height: var(--dd-lh-label);
    font-weight: 800;
    cursor: pointer;
    transition: transform var(--dd-dur-instant) var(--dd-ease-out),
      box-shadow var(--dd-dur-instant) var(--dd-ease-out),
      background-color var(--dd-dur-instant) ease;
  }

  .dd-btn-secondary:active:not(:disabled) {
    transform: translateY(3px);
    box-shadow: none;
  }

  .dd-btn-secondary:disabled {
    background-color: var(--dd-sand-300);
    color: var(--dd-ink-60);
    border-color: var(--dd-ink-12);
    box-shadow: none;
    cursor: default;
  }

  .dd-btn-block {
    width: 100%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--dd-space-2);
  }

  .dd-btn-tertiary {
    min-height: var(--dd-tap-min);
    padding: 0 var(--dd-space-2);
    border: none;
    border-radius: var(--dd-radius-slot);
    background: none;
    color: var(--dd-text-muted);
    font-family: var(--dd-font-ui);
    font-weight: 800;
    font-size: var(--dd-text-label);
    cursor: pointer;
    text-decoration: none;
    text-underline-offset: 3px;
    text-decoration-thickness: 2px;
    transition: transform var(--dd-dur-instant) var(--dd-ease-out),
      color var(--dd-dur-instant) ease;
  }

  .dd-btn-tertiary:active:not(:disabled) {
    transform: scale(0.97);
  }

  .dd-header-left {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }

  .dd-streak {
    min-height: 28px;
    padding: 0 8px;
    border-radius: var(--dd-radius-pill);
    border: var(--dd-stroke) solid var(--dd-outline);
    background-color: var(--dd-amber-400);
    color: var(--dd-canopy-900);
    box-shadow: 0 2px 0 var(--dd-outline);
    display: inline-flex;
    align-items: center;
    gap: var(--dd-space-1);
    font-size: var(--dd-text-caption);
    font-weight: 800;
    white-space: nowrap;
    flex-shrink: 0;
  }

  /* Shared slide-up sheet (result card, leaderboard): BG §10.5, §11.5 */
  @keyframes dd-sheet-up { from { transform: translateY(100%); } to { transform: translateY(0); } }

  .dd-scrim {
    position: fixed;
    inset: 0;
    z-index: 800;
    background-color: var(--dd-scrim);
    display: flex;
    align-items: flex-end;
    justify-content: center;
  }

  .dd-sheet {
    width: 100%;
    max-width: 480px;
    max-height: 90dvh;
    overflow-y: auto;
    padding: var(--dd-space-5) var(--dd-space-5) max(var(--dd-space-5), env(safe-area-inset-bottom));
    background-color: var(--dd-surface);
    color: var(--dd-text);
    border: var(--dd-stroke) solid var(--dd-outline);
    border-bottom: none;
    border-radius: var(--dd-radius-card) var(--dd-radius-card) 0 0;
    box-shadow: var(--dd-shadow-card);
    display: flex;
    flex-direction: column;
    gap: var(--dd-space-3);
    animation: dd-sheet-up var(--dd-dur-card) var(--dd-ease-drawer);
  }

  .dd-header-tools {
    display: flex;
    gap: 6px;
    flex-shrink: 0;
  }

  .dd-shell[data-mode='play'] {
    justify-content: flex-start;
    gap: var(--dd-space-2);
  }

  /* BG §11.4, N1: tighten outer play frame on short phones (375×667) while keeping safe edges & >= 44 px tap targets. */
  @media (max-height: 720px) {
    .dd-shell[data-mode='play'] {
      padding-top: max(4px, env(safe-area-inset-top));
      padding-bottom: max(4px, env(safe-area-inset-bottom));
      gap: var(--dd-space-1);
    }
  }

  .dd-social-proof {
    margin: 0;
    color: var(--dd-text-muted);
    font-size: var(--dd-text-caption);
    line-height: var(--dd-lh-caption);
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }

  .dd-play-loading {
    flex: 1;
    margin: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    text-align: center;
    color: var(--dd-text-muted);
    font-size: var(--dd-text-body);
    font-weight: 800;
  }

  button:focus-visible,
  a:focus-visible {
    outline: 3px solid var(--dd-focus);
    outline-offset: 2px;
  }

  /* Pointer-gated hover feedback (never triggers sticky hover on touch screens) */
  @media (hover: hover) and (pointer: fine) {
    .dd-icon-btn:hover {
      transform: translateY(-1px);
      box-shadow: var(--dd-shadow-key-hover);
      background-color: color-mix(in srgb, var(--dd-amber-400) 14%, var(--dd-surface));
    }

    .dd-btn-primary:hover {
      transform: translateY(-1px);
      box-shadow: var(--dd-lip-light), var(--dd-shadow-button-hover);
      background-color: color-mix(in srgb, var(--dd-amber-400) 18%, var(--dd-action));
    }

    .dd-btn-secondary:hover:not(:disabled) {
      transform: translateY(-1px);
      box-shadow: var(--dd-lip-light), var(--dd-shadow-key-hover);
      background-color: color-mix(in srgb, var(--dd-fern-400) 20%, var(--dd-ranger-500));
    }

    .dd-btn-tertiary:hover:not(:disabled) {
      color: var(--dd-text);
      text-decoration: underline;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .dd-sheet {
      animation: none;
    }

    .dd-icon-btn,
    .dd-btn-primary,
    .dd-btn-secondary,
    .dd-btn-tertiary {
      transition: none;
    }

    .dd-icon-btn:hover,
    .dd-btn-primary:hover,
    .dd-btn-secondary:hover,
    .dd-icon-btn:active,
    .dd-btn-primary:active,
    .dd-btn-secondary:active,
    .dd-btn-tertiary:active {
      transform: none;
    }
  }
`;

export function App() {
  const [dailyState, setDailyState] = useState<DailyStateResponse | null>(null);
  const [dailyReady, setDailyReady] = useState(false);
  const [screen, setScreen] = useState<Screen>('start');
  const [practice, setPractice] = useState<{ readonly daily: DailyStateResponse; readonly isTutorial: boolean } | null>(null);
  const [muted, setMuted] = useState<boolean>(() => soundEngine.isMuted());
  const [infoOpen, setInfoOpen] = useState(false);
  const [parkGuideOpen, setParkGuideOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const dismissToast = useCallback(() => setToast(null), []);

  /** Resolves false if `/api/daily` could not be loaded (callers decide whether to say so). */
  const loadDaily = useCallback((isActive: () => boolean = () => true): Promise<boolean> => {
    return fetch('/api/daily')
      .then(async (response) => {
        if (!response.ok) return null;
        return (await response.json()) as DailyStateResponse;
      })
      .then((data) => {
        if (!data?.level) return false;
        if (isActive()) setDailyState(data);
        return true;
      })
      .catch(() => false) // silent on first screen per BRANDGUIDELINE §11.3 / PRD N6
      .finally(() => {
        if (isActive()) setDailyReady(true);
      });
  }, []);

  const handleDailyProgressChange = useCallback((parkNumber: number, next: UserDailyProgress) => {
    setDailyState((prev) => {
      if (!prev || prev.level.parkNumber !== parkNumber) return prev;
      if (prev.userProgress.attemptsCount > next.attemptsCount) return prev;
      return { ...prev, userProgress: next };
    });
  }, []);

  // After a DAY_CHANGED, a failed reload would otherwise leave the player on the old park,
  // getting the "new park" toast on every run with no hint what to do.
  const reloadAfterDayChange = useCallback(() => {
    void loadDaily().then((ok) => {
      if (!ok) setToast(MICROCOPY.dayChangedReloadToast);
    });
  }, [loadDaily]);

  useEffect(() => {
    let active = true;
    void loadDaily(() => active);
    return () => {
      active = false;
    };
  }, [loadDaily]);

  const daily = dailyState ?? OFFLINE_DAILY;
  const playing = practice?.daily ?? daily;
  const playingIsTutorial = practice?.isTutorial ?? (dailyState === null && !practice);
  const activeWeekday = screen === 'play' ? playing.level.weekday : daily.level.weekday;
  const frameTheme = useFrameTheme(activeWeekday);
  const streak = dailyState?.userProgress.streak ?? 0;
  const totalPoints = dailyState?.userProgress.totalPoints ?? 0;
  const waitingForDaily = screen === 'play' && !practice && !dailyReady;
  // Practice is announced by the banner under the header, keeping this to one line at 375 px.
  const headerLabel = waitingForDaily
    ? WORDMARK
    : screen === 'play'
      ? playingIsTutorial
        ? `${formatTutorialParkLabel(playing.level.parkNumber)} · Par ${playing.level.par}`
        : formatParkParHeader(playing.level.parkNumber, playing.level.par)
      : dailyState
        ? `Park #${formatParkNumber(dailyState.level.parkNumber)}`
        : WORDMARK;

  const toggleSound = () => {
    const nextMuted = soundEngine.toggleMute();
    if (!nextMuted) {
      soundEngine.unlock();
    }
    setMuted(nextMuted);
  };

  const goBack = useCallback(() => {
    soundEngine.stopAll();
    if (screen === 'play' && practice) {
      setScreen('archive');
    } else {
      setScreen('start');
    }
    setPractice(null);
  }, [screen, practice]);

  useEffect(() => {
    if (screen !== 'archive' || infoOpen || parkGuideOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"], [role="alertdialog"][aria-modal="true"]')) {
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        goBack();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, infoOpen, parkGuideOpen, goBack]);

  // Mouse clicks must not leave focus on a button, or Enter re-clicks it instead of Run/Start.
  // Tab-focused buttons still take Enter, so keyboard-only players keep working.
  // shortcut: Firefox skips :active styling on mouse-pressed buttons; switch to a blur-on-click approach if that matters.
  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      if (e.target instanceof Element && e.target.closest('button')) e.preventDefault();
    };
    document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, []);

  return (
    <>
      <style>{SHELL_CSS}</style>
      <main
        className="dd-shell"
        data-weekday={frameTheme.weekdayKey}
        data-dark-frame={frameTheme.isDarkFrame ? 'true' : 'false'}
        data-mode={screen === 'start' ? 'start' : 'play'}
        onPointerDown={screen === 'start' ? () => { void loadPlayScreen(); } : undefined}
        onKeyDown={screen === 'start' ? () => { void loadPlayScreen(); } : undefined}
      >
        <header className="dd-header">
          <div className="dd-header-left">
            {screen !== 'start' && (
              <button type="button" className="dd-icon-btn" aria-label="Back" onClick={goBack}>
                <ArrowLeft size={22} />
              </button>
            )}
            <p className="dd-park-number">{headerLabel}</p>
            {screen === 'start' && streak > 0 && (
              <span className="dd-streak">
                <FootprintTrailIcon size={16} aria-hidden="true" />
                {formatStreakLabel(streak)}
              </span>
            )}
            {screen === 'start' && totalPoints > 0 && (
              <span className="dd-streak">{formatTotalPointsLabel(totalPoints)}</span>
            )}
          </div>
          <div className="dd-header-tools">
            <button
              type="button"
              className="dd-icon-btn"
              aria-label={MICROCOPY.howToPlayButton}
              onClick={() => {
                setParkGuideOpen(false);
                setInfoOpen(true);
              }}
            >
              <Info size={22} />
            </button>
            <button
              type="button"
              className="dd-icon-btn"
              aria-label="Park guide"
              onClick={() => {
                setInfoOpen(false);
                setParkGuideOpen(true);
              }}
            >
              <BookOpen size={22} />
            </button>
            <button
              type="button"
              className="dd-icon-btn"
              aria-label={muted ? 'Unmute sound' : 'Mute sound'}
              aria-pressed={!muted}
              onClick={toggleSound}
            >
              {muted ? <VolumeX size={22} /> : <Volume2 size={22} />}
            </button>
          </div>
        </header>

        {screen === 'start' && (
          <StartScreen
            {...(dailyState?.dailyPlayerCount !== undefined ? { playerCount: dailyState.dailyPlayerCount } : {})}
            darkFrame={frameTheme.isDarkFrame}
            moodLabel={frameTheme.moodLabel}
            {...(daily.level.specialEvent ? { specialEvent: daily.level.specialEvent } : {})}
            modalOpen={infoOpen || parkGuideOpen}
            onStart={() => {
              soundEngine.unlock();
              if (!dailyState && dailyReady) {
                // Retry once if the initial /api/daily fetch missed a serverless cold start.
                setDailyReady(false);
                void loadDaily();
              }
              setScreen('play');
            }}
            onPractice={() => {
              soundEngine.unlock();
              setScreen('archive');
            }}
          />
        )}
        <Suspense fallback={null}>
          {screen === 'archive' && (
            <ArchiveScreen
              todayParkNumber={daily.level.parkNumber}
              onPick={(level) => {
                soundEngine.unlock();
                setPractice({ daily: practiceDaily(daily, level), isTutorial: true });
                setScreen('play');
              }}
            />
          )}
          {screen === 'play' &&
            (waitingForDaily ? (
              <p className="dd-play-loading" role="status" aria-live="polite">
                Opening today&apos;s park...
              </p>
            ) : (
              <PlayScreen
                key={`${playing.level.parkNumber}-${playing.isPractice}-${playingIsTutorial}`}
                daily={playing}
                isTutorial={playingIsTutorial}
                onToast={setToast}
                onDayChanged={reloadAfterDayChange}
                onBack={goBack}
                modalOpen={infoOpen || parkGuideOpen}
                {...(!playing.isPractice
                  ? {
                    onProgressChange: (next: UserDailyProgress) =>
                      handleDailyProgressChange(playing.level.parkNumber, next),
                  }
                  : {})}
              />
            ))}
        </Suspense>
      </main>
      {infoOpen && (
        <Suspense fallback={null}>
          <HowToPlayModal open={infoOpen} onClose={() => setInfoOpen(false)} />
        </Suspense>
      )}
      {parkGuideOpen && (
        <Suspense fallback={null}>
          <ParkGuideModal open={parkGuideOpen} onClose={() => setParkGuideOpen(false)} />
        </Suspense>
      )}
      <Toast message={toast} onDismiss={dismissToast} />
    </>
  );
}
