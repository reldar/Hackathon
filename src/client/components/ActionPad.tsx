import { MICROCOPY } from '../../brand/copy';
import type { Action } from '../../shared/types';
import { FastForward, Play } from './Icons';
import { ActionGlyph } from './Timeline';

export interface ActionPadProps {
  readonly running: boolean;
  /** True when the action keys can't add (timeline full with nothing selected). */
  readonly keysDisabled: boolean;
  readonly canRun: boolean;
  /** Action key currently shaking from an illegal move (120 ms). */
  readonly shakeKey: Action | null;
  readonly fast: boolean;
  readonly onAction: (action: Action) => void;
  readonly onRun: () => void;
  readonly onFastForward: () => void;
}

const KEYS: readonly { action: Action; label: string }[] = [
  { action: 'L', label: 'Plan step left' },
  { action: 'U', label: 'Plan step up' },
  { action: 'D', label: 'Plan step down' },
  { action: 'R', label: 'Plan step right' },
  { action: 'HIDE', label: 'Plan hide/wait' },
];

const PAD_CSS = `
  .dd-pad { display: flex; align-items: center; justify-content: center; gap: var(--dd-space-2); flex-wrap: wrap; }
  .dd-keys { display: flex; gap: 6px; }
  .dd-key { width: 52px; height: 52px; padding: 0; border-radius: var(--dd-radius-key);
    border: var(--dd-stroke) solid var(--dd-outline); background-color: var(--dd-white); color: var(--dd-canopy-900);
    box-shadow: var(--dd-shadow-key); display: inline-flex; flex-direction: column; align-items: center; justify-content: center;
    cursor: pointer; transition: transform var(--dd-dur-instant) ease-out; font-family: var(--dd-font-ui); }
  .dd-key-hide { width: 64px; font-size: var(--dd-text-caption); font-weight: 800; line-height: 1; gap: 2px; }
  .dd-key:active:not(:disabled) { transform: translateY(3px); box-shadow: none; }
  .dd-key:disabled, .dd-run:disabled { background-color: var(--dd-sand-300); color: var(--dd-ink-60);
    border-color: var(--dd-ink-12); box-shadow: none; cursor: default; }
  @keyframes dd-key-shake { 0%,100% { transform: translateX(0); } 25% { transform: translateX(-4px); } 75% { transform: translateX(4px); } }
  .dd-key-shake { animation: dd-key-shake 120ms linear; }
  .dd-run { min-height: 56px; min-width: 120px; flex: 1 1 120px; max-width: 200px; padding: 0 var(--dd-space-4);
    display: inline-flex; align-items: center; justify-content: center; gap: var(--dd-space-2);
    border: var(--dd-stroke) solid var(--dd-outline); border-radius: var(--dd-radius-l);
    background-color: var(--dd-action); color: var(--dd-action-text); box-shadow: var(--dd-shadow-button);
    font-family: var(--dd-font-ui); font-size: var(--dd-text-body); font-weight: 800; cursor: pointer; }
  .dd-run:active:not(:disabled) { transform: translateY(3px); box-shadow: none; background-color: var(--dd-escape-700); color: var(--dd-white); }
  .dd-ff { min-height: 56px; min-width: 120px; flex: 1 1 120px; max-width: 200px; padding: 0 var(--dd-space-4);
    display: inline-flex; align-items: center; justify-content: center; gap: var(--dd-space-2);
    border: var(--dd-stroke) solid var(--dd-outline); border-radius: var(--dd-radius-l);
    background-color: var(--dd-white); color: var(--dd-canopy-900); box-shadow: var(--dd-shadow-key);
    font-family: var(--dd-font-ui); font-size: var(--dd-text-body); font-weight: 800; cursor: pointer; }
  /* 375 px budget: 4×44 + 54 + gaps + Run fits 351 px in one row (BG §11.4 fallback 2). */
  @media (max-width: 599px) {
    .dd-pad { flex-wrap: nowrap; }
    .dd-key { width: 44px; }
    .dd-key-hide { width: 60px; font-size: 10px; }
    .dd-run, .dd-ff { min-width: 0; flex: 1 1 auto; padding: 0 var(--dd-space-2); }
  }
  @media (prefers-reduced-motion: reduce) { .dd-key, .dd-key-shake { transition: none; animation: none; } }
`;

/** One-row action pad (BG §11.4 fallback 2): ◀ ▲ ▼ ▶ Hide/Wait + the single orange Run button. */
export function ActionPad({ running, keysDisabled, canRun, shakeKey, fast, onAction, onRun, onFastForward }: ActionPadProps) {
  return (
    <div className="dd-pad">
      <style>{PAD_CSS}</style>
      <div className="dd-keys" role="group" aria-label="Plan a step">
        {KEYS.map(({ action, label }) => (
          <button
            key={action}
            type="button"
            className={`dd-key${action === 'HIDE' ? ' dd-key-hide' : ''}${shakeKey === action ? ' dd-key-shake' : ''}`}
            aria-label={label}
            disabled={running || keysDisabled}
            onClick={() => onAction(action)}
          >
            <ActionGlyph action={action} size={action === 'HIDE' ? 20 : 24} />
            {action === 'HIDE' && <span>{MICROCOPY.hideButton}</span>}
          </button>
        ))}
      </div>
      {running ? (
        <button type="button" className="dd-ff" onClick={onFastForward} aria-label={fast ? 'Skip to the end' : 'Fast-forward'}>
          <FastForward size={20} />
          <span>{fast ? 'Jump to end' : 'Faster'}</span>
        </button>
      ) : (
        <button type="button" className="dd-run" disabled={!canRun} onClick={onRun}>
          <Play size={20} />
          <span>{MICROCOPY.runButton}</span>
        </button>
      )}
    </div>
  );
}
