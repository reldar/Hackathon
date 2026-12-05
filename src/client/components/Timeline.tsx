import type { ReactNode } from 'react';
import { formatStepCounter, MICROCOPY } from '../../brand/copy';
import { MAX_STEPS, type Action } from '../../shared/types';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Check, Flag, HideIcon, X } from './Icons';

export interface TimelineProps {
  readonly plan: readonly Action[];
  readonly par: number;
  /** Index of the slot being previewed/edited, or null. */
  readonly selected: number | null;
  /** Index of the step animating during Run, or null. */
  readonly current: number | null;
  /** Index of the step where the ranger was caught, or null. */
  readonly caughtAt: number | null;
  readonly disabled: boolean;
  readonly onSelect: (index: number | null) => void;
  /** Select mode: the slots ticked for deletion (null = select mode off). */
  readonly picked?: ReadonlySet<number> | null;
  /** Buttons shown in the header next to the step counter (Select / Clear all / Delete / Cancel). */
  readonly actions?: ReactNode;
  /** Checkpoint: steps `1..playedThrough` already played safely (shown as done). */
  readonly playedThrough?: number;
}

const ACTION_LABEL: Record<Action, string> = { U: 'up', D: 'down', L: 'left', R: 'right', HIDE: 'hide/wait' };

export function ActionGlyph({ action, size = 24 }: { action: Action; size?: number }) {
  switch (action) {
    case 'U': return <ArrowUp size={size} />;
    case 'D': return <ArrowDown size={size} />;
    case 'L': return <ArrowLeft size={size} />;
    case 'R': return <ArrowRight size={size} />;
    case 'HIDE': return <HideIcon size={size} aria-hidden="true" />;
  }
}

const TIMELINE_CSS = `
  .dd-timeline { width: 100%; display: flex; flex-direction: column; gap: var(--dd-space-2); }
  .dd-timeline-head { display: flex; justify-content: space-between; align-items: center;
    font-weight: 800; font-size: var(--dd-text-label); line-height: var(--dd-lh-label); }
  .dd-timeline-head p { margin: 0; }
  .dd-timeline-tools { display: flex; align-items: center; gap: 6px; }
  .dd-timeline-tools .dd-btn-tertiary { padding: 0 var(--dd-space-1); }
  .dd-timeline-tools .dd-plan-action {
    min-height: var(--dd-tap-min); padding: 0 9px; border: var(--dd-stroke) solid var(--dd-outline);
    border-radius: var(--dd-radius-slot); background-color: var(--dd-white); color: var(--dd-canopy-900);
    box-shadow: 0 2px 0 var(--dd-outline); font-size: var(--dd-text-caption); line-height: var(--dd-lh-caption);
    text-decoration: none; white-space: nowrap;
    transition: transform var(--dd-dur-instant) var(--dd-ease-out),
      box-shadow var(--dd-dur-instant) var(--dd-ease-out),
      background-color var(--dd-dur-instant) ease;
  }
  .dd-timeline-tools .dd-plan-action-clear { color: var(--dd-chomp-700); }
  .dd-timeline-tools .dd-plan-action:active:not(:disabled) { transform: translateY(2px); box-shadow: none; }
  .dd-timeline-tools .dd-plan-action:focus-visible { outline: 3px solid var(--dd-focus); outline-offset: 2px; }
  .dd-timeline-tools .dd-plan-action:disabled { opacity: 0.55; cursor: default; box-shadow: none; }
  .dd-counter { font-variant-numeric: tabular-nums; margin-left: 2px; }
  .dd-slots { list-style: none; margin: 0; padding: 6px 0 0; display: grid; width: 100%;
    grid-template-columns: repeat(7, minmax(44px, 1fr)); column-gap: 6px; row-gap: 12px; }
  .dd-slots li { position: relative; display: flex; }
  .dd-slot { width: 100%; min-width: 44px; height: 44px; padding: 0; border-radius: var(--dd-radius-slot);
    display: inline-flex; align-items: center; justify-content: center; position: relative;
    font-family: var(--dd-font-ui); font-size: var(--dd-text-caption); font-weight: 800;
    background-color: transparent; color: var(--dd-text-muted);
    border: 2px dashed color-mix(in srgb, var(--dd-text) 28%, transparent);
    transition: transform var(--dd-dur-instant) var(--dd-ease-out),
      background-color var(--dd-dur-instant) ease,
      border-color var(--dd-dur-instant) ease; }
  .dd-slot-par { border: 2px dashed var(--dd-amber-400); color: var(--dd-text);
    background-color: color-mix(in srgb, var(--dd-amber-400) 14%, transparent); }
  .dd-slot-filled { background-color: var(--dd-white); color: var(--dd-canopy-900);
    border: 2px solid var(--dd-outline); box-shadow: 0 2px 0 var(--dd-outline); cursor: pointer; }
  .dd-slot-filled:active:not(:disabled) { transform: translateY(2px); box-shadow: none; }
  .dd-slot-selected { border: 3px solid var(--dd-pack-500);
    background-color: color-mix(in srgb, var(--dd-pack-500) 12%, var(--dd-white)); }
  .dd-slot-current { border: 3px solid var(--dd-escape-500); transform: scale(1.08); }
  .dd-slot-caught { background-color: var(--dd-chomp-700); color: var(--dd-white); }
  .dd-slot-caught .dd-slot-x { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; }
  .dd-slot-picked { border: 3px solid var(--dd-chomp-700);
    background-color: color-mix(in srgb, var(--dd-chomp-500) 14%, var(--dd-white)); }
  .dd-slot-tick { position: absolute; top: -5px; left: -5px; width: 18px; height: 18px; border-radius: 9px;
    display: flex; align-items: center; justify-content: center; pointer-events: none;
    background-color: var(--dd-chomp-700); color: var(--dd-white); border: 1.5px solid var(--dd-outline); }
  .dd-slot-played { background-color: var(--dd-fern-200); }
  .dd-slot:disabled { cursor: default; }
  .dd-par-flag { position: absolute; top: -8px; left: 50%; transform: translateX(-50%);
    width: 16px; height: 16px; border-radius: 8px;
    display: flex; align-items: center; justify-content: center; pointer-events: none;
    background-color: var(--dd-amber-400); color: var(--dd-canopy-900); border: 1.5px solid var(--dd-outline); }
  @media (hover: hover) and (pointer: fine) {
    .dd-timeline-tools .dd-plan-action:hover:not(:disabled) {
      transform: translateY(-1px);
      box-shadow: 0 3px 0 var(--dd-outline);
      background-color: var(--dd-sand-50);
      text-decoration: none;
    }
    .dd-slot-filled:hover:not(:disabled) {
      transform: translateY(-1px);
      box-shadow: 0 3px 0 var(--dd-outline);
      background-color: var(--dd-sand-50);
    }
  }
  @media (max-height: 720px) {
    .dd-slots { padding-top: 4px; row-gap: 8px; }
  }
  @media (prefers-reduced-motion: reduce) {
    .dd-slot, .dd-timeline-tools .dd-plan-action { transition: none; }
    .dd-slot-current, .dd-slot-filled:hover, .dd-slot-filled:active,
    .dd-timeline-tools .dd-plan-action:hover, .dd-timeline-tools .dd-plan-action:active { transform: none; }
  }
`;

/** 14-slot plan timeline (R11, BG §10.4): locked 2×7 grid aligned to the board column. */
export function Timeline({ plan, par, selected, current, caughtAt, disabled, onSelect, picked = null, actions, playedThrough = 0 }: TimelineProps) {
  return (
    <section className="dd-timeline" aria-label={MICROCOPY.planLabel}>
      <style>{TIMELINE_CSS}</style>
      <div className="dd-timeline-head">
        <p>{MICROCOPY.planLabel}</p>
        <div className="dd-timeline-tools">
          {actions}
          <p className="dd-counter" aria-label={`${plan.length} of ${MAX_STEPS} steps planned`}>
            {formatStepCounter(plan.length)}
          </p>
        </div>
      </div>
      <ol className="dd-slots">
        {Array.from({ length: MAX_STEPS }, (_, i) => {
          const action = plan[i];
          const isPar = i + 1 === par;
          const cls = [
            'dd-slot',
            isPar ? 'dd-slot-par' : '',
            action ? 'dd-slot-filled' : '',
            selected === i ? 'dd-slot-selected' : '',
            current === i ? 'dd-slot-current' : '',
            caughtAt === i ? 'dd-slot-caught' : '',
            picked?.has(i) ? 'dd-slot-picked' : '',
            action && i < playedThrough ? 'dd-slot-played' : '',
          ].join(' ');
          const isPressed = picked ? picked.has(i) : selected === i;
          const stateLabel =
            (picked ? (picked.has(i) ? ', marked to delete' : '') : selected === i ? ', previewing' : '') +
            (action && i < playedThrough ? ', played' : '');
          return (
            <li key={i}>
              <button
                type="button"
                data-slot-index={i}
                className={cls}
                disabled={!action || disabled}
                aria-pressed={isPressed}
                aria-label={action ? `Step ${i + 1}: ${ACTION_LABEL[action]}${stateLabel}` : `Step ${i + 1}: empty`}
                onClick={() => onSelect(picked ? i : selected === i ? null : i)}
              >
                {action ? <ActionGlyph action={action} /> : i + 1}
                {caughtAt === i && <span className="dd-slot-x"><X size={28} /></span>}
                {picked?.has(i) && <span className="dd-slot-tick"><Check size={12} aria-hidden="true" /></span>}
              </button>
              {isPar && (
                <span className="dd-par-flag" title={`Par ${par}`}><Flag size={10} aria-label={`Par ${par}`} /></span>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
