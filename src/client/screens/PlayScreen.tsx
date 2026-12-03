import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatClearConfirmMessage, formatDeleteStepsLabel, formatStepPreviewLabel, MICROCOPY } from '../../brand/copy';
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
import { ConfirmDialog } from '../components/ConfirmDialog';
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
  /* BG §11.4, N1: keep >= 6 px tap spacing and zero vertical clip on 375×667 even with heatmap + plan tools open. */
  @media (max-height: 720px) {
    .dd-play { gap: 6px; }
    .dd-play-line { row-gap: 2px; column-gap: var(--dd-space-2); }
    .dd-play-line[data-empty='true'] { display: none; }
    .dd-play-controls { gap: 6px; }
    .dd-play .dd-timeline { gap: var(--dd-space-1); }
  }
`;

function readReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

/** BG §11.4 fallback 3: clamp tiles on short phones so 2×7 timeline + heatmap + full-width Run never clip at 375×667. */
function readBoardMaxTilePx(): number | undefined {
  if (typeof window === 'undefined') return undefined;
  if (window.innerHeight < 700) return 36;
  if (window.innerHeight < 740) return 40;
  return undefined;
}

function useBoardMaxTilePx(): number | undefined {
  const [maxTile, setMaxTile] = useState<number | undefined>(readBoardMaxTilePx);
  useEffect(() => {
    const onResize = () => setMaxTile(readBoardMaxTilePx());
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return maxTile;
}

/** Plan → preview → run → result → rewind loop (M2 · R10–R12, BG §10.3–10.4, §11.4). */
export function PlayScreen({ daily, onToast, onDayChanged }: PlayScreenProps) {
  const level = daily.level;
  const isPractice = daily.isPractice;
  const initial = useMemo(() => createInitialState(level), [level]);
  const boardMaxTilePx = useBoardMaxTilePx();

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
  /** Select mode: steps ticked for deletion (null = off). Arrows and Run pause while it's on. */
  const [picked, setPicked] = useState<ReadonlySet<number> | null>(null);
  /** The "Are you sure?" pop-up for Clear all is open. Arrows, Run and slot taps pause until Yes or Keep. */
  const [confirmingClear, setConfirmingClear] = useState(false);
  /** Checkpoint: the moves of a "Safe so far" run the player chose to keep going from. */
  const [checkpointMoves, setCheckpointMoves] = useState<readonly Action[] | null>(null);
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
    if (picked) {
      if (index === null) return;
      const next = new Set(picked);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      setPicked(next);
      return;
    }
    setSelected(index);
  }, [cancelRewind, picked]);

  // Opens the in-game "Are you sure?" pop-up (not window.confirm: often blocked inside Reddit's iframe).
  const askClearAll = useCallback(() => {
    if (phase !== 'plan' || plan.length === 0) return;
    cancelRewind();
    setSelected(null);
    setPicked(null);
    setMessage(null);
    setConfirmingClear(true);
  }, [phase, plan.length, cancelRewind]);

  const keepPlan = useCallback(() => setConfirmingClear(false), []);

  const clearAll = useCallback(() => {
    if (phase !== 'plan' || plan.length === 0) return;
    cancelRewind();
    soundEngine.unlock();
    soundEngine.playRemoveStep(1);
    setPlan([]);
    setSelected(null);
    setPicked(null);
    setConfirmingClear(false);
    setCheckpointMoves(null);
    setMessage(MICROCOPY.planCleared);
  }, [phase, plan.length, cancelRewind]);

  const startSelecting = useCallback(() => {
    if (phase !== 'plan' || plan.length === 0) return;
    cancelRewind();
    setSelected(null);
    setMessage(null);
    setPicked(new Set());
  }, [phase, plan.length, cancelRewind]);

  const cancelSelecting = useCallback(() => setPicked(null), []);

  const deletePicked = useCallback(() => {
    if (!picked || picked.size === 0) return;
    soundEngine.unlock();
    soundEngine.playRemoveStep(Math.min(...picked) + 1);
    setPlan((p) => p.filter((_, i) => !picked.has(i)));
    setPicked(null);
    setSelected(null);
    setMessage(null);
  }, [picked]);

  const previewState = useMemo(
    () => (phase === 'plan' && selected !== null ? getPreviewState(level, plan, selected + 1) : null),
    [phase, selected, level, plan],
  );

  // The checkpoint holds only while the plan still starts with those exact moves; editing a played
  // step drops it (derived, so there's no stale state to reset).
  const checkpointSteps =
    checkpointMoves !== null &&
    checkpointMoves.length <= plan.length &&
    checkpointMoves.every((a, i) => plan[i] === a)
      ? checkpointMoves.length
      : 0;
  const checkpointState = useMemo(
    () => (checkpointSteps > 0 ? getPreviewState(level, plan, checkpointSteps) : null),
    [checkpointSteps, level, plan],
  );

  // Where the ranger stands after each planned step. Uses the shared sim, so it matches the real run;
  // player movement never depends on the dinos, so the trail reveals nothing about them.
  const planPath = useMemo(
    () => plan.map((_, i) => getPreviewState(level, plan, i + 1).playerPos),
    [level, plan],
  );

  const addAction = useCallback(
    (action: Action) => {
      if (phase !== 'plan' || picked || confirmingClear) return;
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
    [phase, selected, plan, level, cancelRewind, picked, confirmingClear],
  );

  const removeStep = useCallback(() => {
    if (phase !== 'plan' || plan.length === 0 || confirmingClear) return;
    cancelRewind();
    soundEngine.unlock();
    const index = selected ?? plan.length - 1;
    soundEngine.playRemoveStep(index + 1);
    const next = plan.filter((_, i) => i !== index);
    setPlan(next);
    // Clear the selection: if it moved to the neighbouring slot, the next arrow would silently
    // overwrite that step instead of adding a new one.
    setSelected(null);
    setMessage(null);
  }, [phase, plan, selected, cancelRewind, confirmingClear]);

  const run = useCallback(() => {
    if (phase !== 'plan' || picked || confirmingClear) return;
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
      // Checkpoint replay: zip through the steps already played safely, then normal speed.
      fastThroughStep: checkpointSteps,
      onStep: (trace) => {
        if (!skippingRef.current && trace.step > checkpointSteps) {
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
  }, [phase, plan, level, initial, isPractice, onToast, onDayChanged, cancelRewind, picked, confirmingClear, checkpointSteps]);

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
    setCheckpointMoves(null); // Rewind means back to the start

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

  // "Safe so far" → Keep going: back to planning with the board where the run stopped.
  const keepGoing = useCallback(() => {
    controllerRef.current?.stop();
    controllerRef.current = null;
    soundEngine.stopAll();
    setCheckpointMoves(plan.slice());
    setFrame(null);
    setResult(null);
    setSelected(null);
    setRewindCaughtAt(null);
    setMessage(MICROCOPY.checkpointSaved);
    setPhase('plan');
  }, [plan]);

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
        if (picked) deletePicked();
        else removeStep();
      } else if (e.key === 'Escape') {
        if (confirmingClear) keepPlan();
        else if (picked) cancelSelecting();
        else setSelected(null);
      } else if ((e.key === 'r' || e.key === 'R') && phase === 'run') {
        rewind();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, lbOpen, addAction, run, removeStep, rewind, picked, deletePicked, cancelSelecting, confirmingClear, keepPlan]);

  const line =
    phase === 'plan'
      ? picked
        ? MICROCOPY.selectStepsHint
        : message ?? (selected !== null ? formatStepPreviewLabel(selected + 1) : hintVisible ? MICROCOPY.inlineHint : '')
      : '';
  const caughtAt = phase === 'result' && result && !result.escaped && result.caught?.reason !== 'out_of_steps'
    ? result.stepsUsed - 1
    : phase === 'plan'
      ? rewindCaughtAt
      : null;

  const showHeatmapControls = phase === 'plan' && selected === null && !message && hasRun && !isPractice;
  const playLineEmpty = !line && !(phase === 'plan' && selected === null && !message && showHeatmap && heatmap) && !showHeatmapControls;

  return (
    <div className="dd-play">
      <style>{PLAY_CSS}</style>
      {isPractice && <p className="dd-play-line">{MICROCOPY.practiceBanner}</p>}
      <BoardCanvas
        level={level}
        state={frame?.state ?? (phase === 'plan' ? checkpointState : null) ?? initial}
        previewState={previewState}
        heatmap={heatmap}
        showHeatmap={showHeatmap && phase === 'plan'}
        isPlanning={phase === 'plan'}
        planPath={phase === 'plan' ? planPath : null}
        highlightedPlanSteps={
          phase === 'plan' && picked ? Array.from(picked).sort((a, b) => a - b) : null
        }
        {...(frame ? { effects: frame.effects } : {})}
        {...(boardMaxTilePx !== undefined ? { maxTilePx: boardMaxTilePx } : {})}
      />
      <div className="dd-play-line" data-empty={playLineEmpty ? 'true' : 'false'}>
        <span aria-live="polite">{line}</span>
        {phase === 'plan' && selected === null && !message && showHeatmap && heatmap && (
          <HeatmapLegend totalCatches={heatmap.totalCatches} />
        )}
        {/* BG §16.1 strict rule: unlocked after the first daily run, off until the ranger turns it on. */}
        {showHeatmapControls && (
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
          disabled={phase !== 'plan' || confirmingClear}
          onSelect={selectSlot}
          picked={phase === 'plan' ? picked : null}
          playedThrough={phase === 'plan' ? checkpointSteps : 0}
          actions={
            phase !== 'plan' || plan.length === 0 ? null : picked ? (
              <>
                <button type="button" className="dd-btn-tertiary dd-plan-action dd-plan-action-clear" disabled={picked.size === 0} onClick={deletePicked}>
                  {formatDeleteStepsLabel(picked.size)}
                </button>
                <button type="button" className="dd-btn-tertiary dd-plan-action" onClick={cancelSelecting}>
                  {MICROCOPY.cancelButton}
                </button>
              </>
            ) : selected !== null ? (
              <>
                <button type="button" className="dd-btn-tertiary dd-plan-action" onClick={removeStep}>
                  Remove step {selected + 1}
                </button>
                <button type="button" className="dd-btn-tertiary dd-plan-action dd-plan-action-clear" onClick={askClearAll}>
                  {MICROCOPY.clearAllButton}
                </button>
              </>
            ) : (
              <>
                {selected === null && (
                  <button
                    type="button"
                    className="dd-btn-tertiary dd-plan-action dd-plan-action-delete"
                    aria-label="Delete last move"
                    disabled={confirmingClear}
                    onClick={removeStep}
                  >
                    {MICROCOPY.deleteLastMoveButton}
                  </button>
                )}
                <button type="button" className="dd-btn-tertiary dd-plan-action dd-plan-action-select" onClick={startSelecting}>
                  {MICROCOPY.selectStepsButton}
                </button>
                <button type="button" className="dd-btn-tertiary dd-plan-action dd-plan-action-clear" onClick={askClearAll}>
                  {MICROCOPY.clearAllButton}
                </button>
              </>
            )
          }
        />
        <ActionPad
          running={phase === 'run'}
          keysDisabled={phase !== 'plan' || picked !== null || confirmingClear || (selected === null && plan.length >= MAX_STEPS)}
          canUndo={phase === 'plan' && picked === null && !confirmingClear && plan.length > 0}
          canRun={phase === 'plan' && picked === null && !confirmingClear && plan.length > 0}
          shakeKey={shakeKey}
          fast={fast}
          onAction={addAction}
          onUndo={removeStep}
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
          onKeepGoing={keepGoing}
          {...(!isPractice ? { onSeeHeatmap: seeHeatmap, onSeeLeaderboard: () => setLbOpen(true) } : {})}
          onToast={onToast}
        />
      )}
      {confirmingClear && (
        <ConfirmDialog
          title={MICROCOPY.confirmClearTitle}
          message={formatClearConfirmMessage(plan.length)}
          confirmLabel={MICROCOPY.confirmClearButton}
          cancelLabel={MICROCOPY.keepPlanButton}
          onConfirm={clearAll}
          onCancel={keepPlan}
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
