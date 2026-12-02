import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatStepPreviewLabel, MICROCOPY } from '../../brand/copy';
import { motion } from '../../brand/tokens';
import { createInitialState, getPreviewState, getTileAt, isLegalMove, simulateRun, stepCoord } from '../../shared/sim';
import {
  isDirection,
  isInBounds,
  MAX_STEPS,
  type Action,
  type DailyStateResponse,
  type HeatmapResponse,
  type SimulationResult,
  type SubmitRunResponse,
  type UserDailyProgress,
} from '../../shared/types';
import { soundEngine } from '../audio/synth';
import { ActionPad } from '../components/ActionPad';
import { HeatmapLegend } from '../components/HeatmapLegend';
import { BiteMarkIcon } from '../components/Icons';
import { LeaderboardSheet } from '../components/LeaderboardSheet';
import { ResultSheet } from '../components/ResultSheet';
import { Timeline } from '../components/Timeline';
import {
  createPlaybackController,
  createRewindController,
  type PlaybackController,
  type PlaybackFrame,
  type RewindController,
} from '../game/playbackController';
import { BoardCanvas } from '../renderer/BoardCanvas';

export interface PlayScreenProps {
  readonly daily: DailyStateResponse;
  readonly onToast: (message: string) => void;
  /** Server rejected a daily run because UTC midnight passed since the park loaded. */
  readonly onDayChanged?: () => void;
}

type Phase = 'plan' | 'run' | 'result';

const KEY_ACTIONS: Record<string, Action> = {
  ArrowUp: 'U', ArrowDown: 'D', ArrowLeft: 'L', ArrowRight: 'R', h: 'HIDE', H: 'HIDE', ' ': 'HIDE',
};

const PLAY_CSS = `
  .dd-play { display: flex; flex-direction: column; align-items: center; gap: var(--dd-space-2); width: 100%; }
  .dd-play-line { margin: 0; min-height: var(--dd-lh-label); font-size: var(--dd-text-label); line-height: var(--dd-lh-label);
    font-weight: 800; text-align: center; color: var(--dd-text-muted);
    display: flex; align-items: center; justify-content: center; gap: var(--dd-space-2); flex-wrap: wrap; }
  .dd-heat-toggle { display: inline-flex; align-items: center; gap: var(--dd-space-1); }
  .dd-play-controls { width: 100%; display: flex; flex-direction: column; gap: var(--dd-space-2); }
  /* BG §11.4, N1: tighten non-tap gaps on 375×667 so selected-slot / heatmap / practice rows never overflow <= 667 px. */
  @media (max-height: 720px) {
    .dd-play { gap: var(--dd-space-1); }
    .dd-play-line { row-gap: 2px; column-gap: var(--dd-space-2); }
    .dd-play-controls { gap: 6px; }
    .dd-play .dd-timeline { gap: var(--dd-space-1); }
  }
`;

function readReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

/** BG §11.4 fallback 3: clamp tiles to 40 px on short phones (375×667). */
function useShortScreen(): boolean {
  const [short, setShort] = useState(() => typeof window !== 'undefined' && window.innerHeight < 720);
  useEffect(() => {
    const onResize = () => setShort(window.innerHeight < 720);
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return short;
}

/** Plan → preview → run → result → rewind loop (M2 · R10–R12, BG §10.3–10.4, §11.4). */
export function PlayScreen({ daily, onToast, onDayChanged }: PlayScreenProps) {
  const level = daily.level;
  const isPractice = daily.isPractice;
  const initial = useMemo(() => createInitialState(level), [level]);
  const shortScreen = useShortScreen();

  const [plan, setPlan] = useState<Action[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [phase, setPhase] = useState<Phase>('plan');
  const [frame, setFrame] = useState<PlaybackFrame | null>(null);
  const [result, setResult] = useState<SimulationResult | null>(null);
  const [progress, setProgress] = useState<UserDailyProgress | null>(daily.userProgress ?? null);
  const [attempts, setAttempts] = useState(daily.userProgress?.attemptsCount ?? 0);
  const [hintVisible, setHintVisible] = useState(daily.userProgress?.hasPlayedToday !== true);
  const [message, setMessage] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState<Action | null>(null);
  const [fast, setFast] = useState(false);
  const [heatmap, setHeatmap] = useState<HeatmapResponse | null>(null);
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [hasRun, setHasRun] = useState(daily.userProgress?.hasPlayedToday === true);
  const [lbOpen, setLbOpen] = useState(false);
  const [rewindCaughtAt, setRewindCaughtAt] = useState<number | null>(null);
  const controllerRef = useRef<PlaybackController | null>(null);
  const rewindRef = useRef<RewindController | null>(null);
  const frameRef = useRef<PlaybackFrame | null>(null);
  const resultRef = useRef<SimulationResult | null>(null);
  const fastRef = useRef(false);
  const skippingRef = useRef(false);

  frameRef.current = frame;
  resultRef.current = result;

  useEffect(() => () => {
    controllerRef.current?.stop();
    rewindRef.current?.stop();
    soundEngine.stopAll();
  }, []);

  const cancelRewind = useCallback(() => {
    if (rewindRef.current) {
      rewindRef.current.stop();
      rewindRef.current = null;
      setFrame(null);
      setRewindCaughtAt(null);
    }
  }, []);

  const selectSlot = useCallback((index: number | null) => {
    cancelRewind();
    setSelected(index);
  }, [cancelRewind]);

  const previewState = useMemo(
    () => (phase === 'plan' && selected !== null ? getPreviewState(level, plan, selected + 1) : null),
    [phase, selected, level, plan],
  );

  // Where the ranger stands after each planned step. Uses the shared sim, so it matches the real run;
  // player movement never depends on the dinos, so the trail reveals nothing about them.
  const planPath = useMemo(
    () => plan.map((_, i) => getPreviewState(level, plan, i + 1).playerPos),
    [level, plan],
  );

  const addAction = useCallback(
    (action: Action) => {
      if (phase !== 'plan') return;
      cancelRewind();
      soundEngine.unlock();
      setHintVisible(false);
      const index = selected ?? plan.length;
      if (selected === null && plan.length >= MAX_STEPS) {
        soundEngine.playBlocked();
        setMessage(MICROCOPY.timelineFull);
        return;
      }
      const from = getPreviewState(level, plan, index).playerPos;
      if (isDirection(action) && !isLegalMove(level, from, action)) {
        soundEngine.playBlocked();
        setShakeKey(action);
        window.setTimeout(() => setShakeKey(null), 120);
        setMessage(isInBounds(stepCoord(from, action)) ? MICROCOPY.rockBlocked : MICROCOPY.fenceBlocked);
        return;
      }
      soundEngine.playAddStep(index + 1);
      // Hide off a fern is still a legal "stand still" step; just tell the ranger.
      setMessage(action === 'HIDE' && getTileAt(level.grid, from) !== 'fern' ? MICROCOPY.hideOffFernTooltip : null);
      setPlan((p) => (selected === null ? [...p, action] : p.map((a, i) => (i === index ? action : a))));
    },
    [phase, selected, plan, level, cancelRewind],
  );

  const removeStep = useCallback(() => {
    if (phase !== 'plan' || plan.length === 0) return;
    cancelRewind();
    soundEngine.unlock();
    const index = selected ?? plan.length - 1;
    soundEngine.playRemoveStep(index + 1);
    const next = plan.filter((_, i) => i !== index);
    setPlan(next);
    setSelected(selected === null || next.length === 0 ? null : Math.min(selected, next.length - 1));
    setMessage(null);
  }, [phase, plan, selected, cancelRewind]);

  const run = useCallback(() => {
    if (phase !== 'plan') return;
    cancelRewind();
    soundEngine.unlock();
    if (plan.length === 0) {
      soundEngine.playBlocked();
      setMessage(MICROCOPY.emptyPlan);
      return;
    }
    // Animate the shared sim immediately (identical to the server by invariant); the server
    // re-runs the same plan for the record. Its progress feeds the result sheet.
    const local = simulateRun(level, plan);
    const submitted = fetch('/api/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ moves: plan, parkNumber: level.parkNumber, isPractice }),
    })
      .then(async (r): Promise<{ ok: true; data: SubmitRunResponse } | { ok: false; message?: string; code?: string }> => {
        if (r.ok) return { ok: true, data: (await r.json()) as SubmitRunResponse };
        const err = (await r.json().catch(() => null)) as { message?: string; code?: string } | null;
        return { ok: false, ...(err?.message ? { message: err.message } : {}), ...(err?.code ? { code: err.code } : {}) };
      })
      .catch((): { ok: false; message?: string; code?: string } => ({ ok: false }));

    // Apply the server's answer as soon as it arrives, not in onDone: rewinding mid-animation stops
    // the controller, so onDone never fires and a recorded run would leave attempts/heatmap/rank stale.
    const applied = submitted.then((outcome) => {
      if (!outcome.ok && outcome.code === 'DAY_CHANGED') {
        onToast(MICROCOPY.dayChangedToast);
        onDayChanged?.(); // the new park remounts this screen once it loads
        return outcome;
      }
      if (outcome.ok) {
        const next = outcome.data.userProgress;
        // A slower response from an earlier run (rewind + re-run) must not roll progress back.
        setProgress((prev) => (prev && prev.attemptsCount > next.attemptsCount ? prev : next));
      } else if (!isPractice) {
        onToast(outcome.message ?? MICROCOPY.leaderboardOfflineToast);
      }
      setAttempts((n) => n + 1);
      setHasRun(true);
      return outcome;
    });

    setSelected(null);
    setMessage(null);
    setHintVisible(false);
    setShowHeatmap(false);
    setFast(false);
    fastRef.current = false;
    skippingRef.current = false;
    setResult(local);
    setPhase('run');
    soundEngine.playRunStart();
    controllerRef.current = createPlaybackController({
      level,
      initial,
      result: local,
      reducedMotion: readReducedMotion(),
      onFrame: setFrame,
      onStep: (trace) => {
        if (!skippingRef.current) {
          soundEngine.playStepTrace(trace, fastRef.current ? motion.stepFastMs : motion.stepMs);
        }
      },
      onDone: () => {
        skippingRef.current = false;
        soundEngine.playOutcome(local, level.par);
        void applied.then((outcome) => {
          if (!outcome.ok && outcome.code === 'DAY_CHANGED') {
            // Run was not recorded: back to planning (if the new park hasn't replaced this screen yet).
            setFrame(null);
            setResult(null);
            setPhase('plan');
            return;
          }
          if (outcome.ok && (outcome.data.result.escaped !== local.escaped || outcome.data.isPractice !== isPractice)) {
            onToast(MICROCOPY.runMismatchToast);
            setResult(outcome.data.result);
          }
          setPhase('result');
        });
      },
    });
  }, [phase, plan, level, initial, isPractice, onToast, onDayChanged, cancelRewind]);

  const rewind = useCallback(() => {
    controllerRef.current?.stop();
    controllerRef.current = null;
    rewindRef.current?.stop();
    rewindRef.current = null;
    soundEngine.stopAll();
    fastRef.current = false;
    skippingRef.current = false;

    const prevFrame = frameRef.current;
    const prevResult = resultRef.current;
    const fromState =
      prevFrame?.state ??
      (prevResult
        ? {
            step: prevResult.stepsUsed,
            playerPos: prevResult.playerPos,
            playerFacing: prevResult.playerFacing,
            hasBackpack: prevResult.hasBackpack,
            isHidden: false,
            dinos: prevResult.dinos,
          }
        : null);

    const flashCaughtSlot =
      prevResult && !prevResult.escaped && prevResult.caught?.reason !== 'out_of_steps'
        ? prevResult.stepsUsed - 1
        : null;

    setPhase('plan');
    setResult(null);

    const reducedMotion = readReducedMotion();
    if (!fromState || reducedMotion) {
      setFrame(null);
      setRewindCaughtAt(null);
      return;
    }

    setRewindCaughtAt(flashCaughtSlot);
    rewindRef.current = createRewindController({
      initial,
      fromState,
      reducedMotion: false,
      onFrame: setFrame,
      onDone: () => {
        rewindRef.current = null;
        setFrame(null);
        setRewindCaughtAt(null);
      },
    });
  }, [initial]);

  const fastForward = useCallback(() => {
    if (!controllerRef.current) return;
    if (fast) {
      skippingRef.current = true;
      soundEngine.stopAll();
      controllerRef.current.skip();
    } else {
      fastRef.current = true;
      controllerRef.current.setFast(true);
    }
    setFast(true);
  }, [fast]);

  // Fetch fresh counts every time the map is opened (other rangers keep getting eaten).
  const openHeatmap = useCallback(async () => {
    try {
      const r = await fetch('/api/heatmap');
      if (!r.ok) throw new Error('heatmap');
      const data = (await r.json()) as HeatmapResponse;
      // Tab left open past UTC midnight: the server answers for the new park; don't draw it on this board.
      if (data.parkNumber !== level.parkNumber) {
        onToast(MICROCOPY.dayChangedViewToast);
        onDayChanged?.();
        return;
      }
      setHeatmap(data);
      setShowHeatmap(true);
    } catch {
      onToast(MICROCOPY.genericError);
    }
  }, [onToast, onDayChanged, level.parkNumber]);

  const seeHeatmap = useCallback(() => {
    rewind();
    void openHeatmap();
  }, [rewind, openHeatmap]);

  // Desktop keyboard: arrows, H/Space, Enter, Backspace, R, Esc.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || lbOpen) return;
      // Don't plan steps behind an open dialog (How to play). The result sheet is handled below.
      if (phase !== 'result' && document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      const onButton = e.target instanceof HTMLButtonElement;
      if (onButton && (e.key === 'Enter' || e.key === ' ')) return; // let the focused button click
      if (phase === 'result') {
        if (e.key === 'r' || e.key === 'R') rewind();
        return;
      }
      const action = KEY_ACTIONS[e.key];
      if (action) {
        e.preventDefault();
        addAction(action);
      } else if (e.key === 'Enter') {
        run();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        removeStep();
      } else if (e.key === 'Escape') {
        setSelected(null);
      } else if ((e.key === 'r' || e.key === 'R') && phase === 'run') {
        rewind();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, lbOpen, addAction, run, removeStep, rewind]);

  const line =
    phase === 'plan'
      ? message ?? (selected !== null ? formatStepPreviewLabel(selected + 1) : hintVisible ? MICROCOPY.inlineHint : '')
      : '';
  const caughtAt = phase === 'result' && result && !result.escaped && result.caught?.reason !== 'out_of_steps'
    ? result.stepsUsed - 1
    : phase === 'plan'
      ? rewindCaughtAt
      : null;

  return (
    <div className="dd-play">
      <style>{PLAY_CSS}</style>
      {isPractice && <p className="dd-play-line">{MICROCOPY.practiceBanner}</p>}
      <BoardCanvas
        level={level}
        state={frame?.state ?? initial}
        previewState={previewState}
        heatmap={heatmap}
        showHeatmap={showHeatmap && phase === 'plan'}
        isPlanning={phase === 'plan'}
        planPath={phase === 'plan' ? planPath : null}
        {...(frame ? { effects: frame.effects } : {})}
        {...(shortScreen ? { maxTilePx: 40 } : {})}
      />
      <div className="dd-play-line">
        <span aria-live="polite">{line}</span>
        {phase === 'plan' && selected !== null && (
          <button type="button" className="dd-btn-tertiary" onClick={removeStep}>Remove step {selected + 1}</button>
        )}
        {phase === 'plan' && selected === null && !message && showHeatmap && heatmap && (
          <HeatmapLegend totalCatches={heatmap.totalCatches} />
        )}
        {/* BG §16.1 strict rule: unlocked after the first daily run, off until the ranger turns it on. */}
        {phase === 'plan' && selected === null && !message && hasRun && !isPractice && (
          <button
            type="button"
            className="dd-btn-tertiary dd-heat-toggle"
            aria-pressed={showHeatmap}
            onClick={() => (showHeatmap ? setShowHeatmap(false) : void openHeatmap())}
          >
            <BiteMarkIcon size={20} aria-hidden="true" />
            {showHeatmap ? 'Hide map' : 'Eaten here map'}
          </button>
        )}
      </div>
      <div className="dd-play-controls">
        <Timeline
          plan={plan}
          par={level.par}
          selected={phase === 'plan' ? selected : null}
          current={phase === 'run' && frame && frame.step > 0 ? frame.step - 1 : null}
          caughtAt={caughtAt}
          disabled={phase !== 'plan'}
          onSelect={selectSlot}
        />
        <ActionPad
          running={phase === 'run'}
          keysDisabled={phase !== 'plan' || (selected === null && plan.length >= MAX_STEPS)}
          canRun={phase === 'plan' && plan.length > 0}
          shakeKey={shakeKey}
          fast={fast}
          onAction={addAction}
          onRun={run}
          onFastForward={fastForward}
        />
      </div>
      {phase === 'result' && result && (
        <ResultSheet
          level={level}
          result={result}
          progress={progress}
          isPractice={isPractice}
          attemptNumber={attempts}
          canPostComment={daily.canPostComment}
          onRewind={rewind}
          {...(!isPractice ? { onSeeHeatmap: seeHeatmap, onSeeLeaderboard: () => setLbOpen(true) } : {})}
          onToast={onToast}
        />
      )}
      {lbOpen && (
        <LeaderboardSheet
          parkNumber={level.parkNumber}
          onClose={() => setLbOpen(false)}
          onToast={onToast}
          {...(onDayChanged ? { onDayChanged } : {})}
        />
      )}
    </div>
  );
}
