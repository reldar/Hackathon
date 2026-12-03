import { MICROCOPY } from '../../brand/copy';
import type { Action } from '../../shared/types';
import { Delete, FastForward, Play } from './Icons';
import { ActionGlyph } from './Timeline';

export interface ActionPadProps {
  readonly running: boolean;
  /** True when the action keys can't add (timeline full with nothing selected). */
  readonly keysDisabled: boolean;
  readonly canUndo: boolean;
  readonly canRun: boolean;
  /** Action key currently shaking from an illegal move (120 ms). */
  readonly shakeKey: Action | null;
  readonly fast: boolean;
  readonly onAction: (action: Action) => void;
  readonly onUndo: () => void;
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
  .dd-pad { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: var(--dd-space-2); flex-wrap: nowrap; }
  .dd-keys { display: flex; gap: 6px; flex: 0 0 auto; }
  .dd-key { width: 44px; height: 52px; padding: 0; border-radius: var(--dd-radius-key);
    border: var(--dd-stroke) solid var(--dd-outline); background-color: var(--dd-white); color: var(--dd-canopy-900);
    box-shadow: var(--dd-shadow-key); display: inline-flex; flex-direction: column; align-items: center; justify-content: center;
    cursor: pointer; transition: transform var(--dd-dur-instant) ease-out; font-family: var(--dd-font-ui); }
  .dd-key-labeled { width: 50px; font-size: var(--dd-text-caption); font-weight: 800; line-height: 1; gap: 2px; }
  .dd-key:active:not(:disabled) { transform: translateY(3px); box-shadow: none; }
  .dd-key:disabled, .dd-run:disabled { background-color: var(--dd-sand-300); color: var(--dd-ink-60);
    border-color: var(--dd-ink-12); box-shadow: none; cursor: default; }
  @keyframes dd-key-shake { 0%,100% { transform: translateX(0); } 25% { transform: translateX(-4px); } 75% { transform: translateX(4px); } }
  .dd-key-shake { animation: dd-key-shake 120ms linear; }
  .dd-run { min-height: 52px; min-width: 108px; flex: 1 1 108px; padding: 0 var(--dd-space-3);
    display: inline-flex; align-items: center; justify-content: center; gap: var(--dd-space-2);
    border: var(--dd-stroke) solid var(--dd-outline); border-radius: var(--dd-radius-l);
    background-color: var(--dd-action); color: var(--dd-action-text); box-shadow: var(--dd-shadow-button);
    font-family: var(--dd-font-ui); font-size: var(--dd-text-body); font-weight: 800; cursor: pointer; white-space: nowrap; }
  .dd-run:active:not(:disabled) { transform: translateY(3px); box-shadow: none; background-color: var(--dd-escape-700); color: var(--dd-white); }
  .dd-ff { min-height: 52px; min-width: 108px; flex: 1 1 108px; padding: 0 var(--dd-space-2);
    display: inline-flex; align-items: center; justify-content: center; gap: 6px;
    border: var(--dd-stroke) solid var(--dd-outline); border-radius: var(--dd-radius-l);
    background-color: var(--dd-white); color: var(--dd-canopy-900); box-shadow: var(--dd-shadow-key);
    font-family: var(--dd-font-ui); font-size: var(--dd-text-label); font-weight: 800; cursor: pointer; white-space: nowrap; }
  /* Phones (< 600 px): 6 equal keys across row 1 + full-width orange Run CTA below, locked to the board column. */
  @media (max-width: 599px) {
    .dd-pad { flex-direction: column; align-items: stretch; gap: 6px; }
    .dd-keys { display: grid; grid-template-columns: repeat(6, minmax(44px, 1fr)); gap: 6px; width: 100%; }
    .dd-key, .dd-key-labeled { width: 100%; height: 48px; }
    .dd-run, .dd-ff { width: 100%; min-width: 0; flex: none; min-height: 48px; padding: 0 var(--dd-space-3); }
  }
  @media (max-height: 720px) {
    .dd-key, .dd-key-labeled { height: 44px; }
    .dd-run, .dd-ff { min-height: 44px; }
  }
  @media (prefers-reduced-motion: reduce) { .dd-key, .dd-key-shake { transition: none; animation: none; } }
`;

/** Action pad: ◀ ▲ ▼ ▶ Hide/Wait + always-visible Undo (⌫) + the single orange Run button. */
export function ActionPad({
  running,
  keysDisabled,
  canUndo,
  canRun,
  shakeKey,
  fast,
  onAction,
  onUndo,
  onRun,
  onFastForward,
}: ActionPadProps) {
  return (
    <div className="dd-pad">
      <style>{PAD_CSS}</style>
      <div className="dd-keys" role="group" aria-label="Plan a step">
        {KEYS.map(({ action, label }) => (
          <button
            key={action}
            type="button"
            className={`dd-key${action === 'HIDE' ? ' dd-key-labeled' : ''}${shakeKey === action ? ' dd-key-shake' : ''}`}
            aria-label={label}
            disabled={running || keysDisabled}
            onClick={() => onAction(action)}
          >
            <ActionGlyph action={action} size={action === 'HIDE' ? 19 : 22} />
            {action === 'HIDE' && <span>{MICROCOPY.hideButton}</span>}
          </button>
        ))}
        <button
          type="button"
          className="dd-key dd-key-labeled"
          aria-label="Undo last step"
          title="Undo (Backspace)"
          disabled={running || !canUndo}
          onClick={onUndo}
        >
          <Delete size={19} />
          <span>{MICROCOPY.undoButton}</span>
        </button>
      </div>
      {running ? (
        <button type="button" className="dd-ff" onClick={onFastForward} aria-label={fast ? 'Skip to the end' : 'Fast-forward'}>
          <FastForward size={18} />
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
