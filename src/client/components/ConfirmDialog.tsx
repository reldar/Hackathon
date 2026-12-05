import { useEffect, useId, useRef } from 'react';

export interface ConfirmDialogProps {
  readonly title: string;
  readonly message: string;
  readonly confirmLabel: string;
  readonly cancelLabel: string;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

const CONFIRM_CSS = `
  @keyframes dd-confirm-in { from { opacity: 0; transform: scale(0.96); } to { opacity: 1; transform: scale(1); } }
  .dd-confirm-scrim { position: fixed; inset: 0; z-index: 1000; display: flex; align-items: center; justify-content: center;
    padding: var(--dd-space-4); background-color: var(--dd-scrim); }
  .dd-confirm-card { width: 100%; max-width: 320px; padding: var(--dd-space-5); display: flex; flex-direction: column;
    gap: var(--dd-space-3); background-color: var(--dd-surface); color: var(--dd-text);
    border: var(--dd-stroke) solid var(--dd-outline); border-radius: var(--dd-radius-card); box-shadow: var(--dd-shadow-card);
    font-family: var(--dd-font-ui); animation: dd-confirm-in var(--dd-dur-card) var(--dd-ease-out) both; }
  .dd-confirm-title { margin: 0; font-size: var(--dd-text-title); line-height: var(--dd-lh-title); font-weight: 800; }
  .dd-confirm-message { margin: 0; color: var(--dd-text-muted); }
  .dd-confirm-actions { display: flex; gap: var(--dd-space-2); justify-content: flex-end; margin-top: var(--dd-space-2); }
  .dd-confirm-actions button { min-height: 48px; min-width: 0; flex: 1; }
  .dd-confirm-danger { border: var(--dd-stroke) solid var(--dd-outline); border-radius: var(--dd-radius-key);
    background-color: var(--dd-chomp-700); color: var(--dd-white); box-shadow: var(--dd-lip-light), var(--dd-shadow-key);
    font-family: var(--dd-font-ui); font-size: var(--dd-text-label); font-weight: 800; cursor: pointer;
    transition: transform var(--dd-dur-instant) var(--dd-ease-out),
      box-shadow var(--dd-dur-instant) var(--dd-ease-out),
      background-color var(--dd-dur-instant) ease; }
  .dd-confirm-danger:active { transform: translateY(3px); box-shadow: none; }
  .dd-confirm-card button:focus-visible { outline: 3px solid var(--dd-focus); outline-offset: 2px; }
  @media (hover: hover) and (pointer: fine) {
    .dd-confirm-danger:hover {
      transform: translateY(-1px);
      box-shadow: var(--dd-lip-light), var(--dd-shadow-key-hover);
      background-color: var(--dd-chomp-500);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .dd-confirm-card { animation: none; }
    .dd-confirm-danger { transition: none; }
    .dd-confirm-danger:hover, .dd-confirm-danger:active { transform: none; }
  }
`;

/**
 * Small in-game "Are you sure?" pop-up. Built in, not `window.confirm`: native dialogs are often blocked
 * inside Reddit's sandboxed iframe and silently answer "no". Focus starts on the safe (cancel) button;
 * Esc or a tap outside cancels; Tab stays inside the card; focus returns to the trigger on close.
 */
export function ConfirmDialog({ title, message, confirmLabel, cancelLabel, onConfirm, onCancel }: ConfirmDialogProps) {
  const titleId = useId();
  const messageId = useId();
  const cancelRef = useRef<HTMLButtonElement | null>(null);
  const confirmRef = useRef<HTMLButtonElement | null>(null);
  const onCancelRef = useRef(onCancel);
  onCancelRef.current = onCancel;

  useEffect(() => {
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancelRef.current();
      } else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        cancelRef.current?.focus();
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        confirmRef.current?.focus();
      } else if (
        e.key === 'Tab' ||
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown' ||
        e.key === 'w' ||
        e.key === 'W' ||
        e.key === 's' ||
        e.key === 'S'
      ) {
        e.preventDefault();
        (document.activeElement === cancelRef.current ? confirmRef.current : cancelRef.current)?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      if (trigger?.isConnected) trigger.focus();
    };
  }, []);

  return (
    <div className="dd-confirm-scrim" onClick={(e) => { if (e.target === e.currentTarget) onCancel(); }}>
      <style>{CONFIRM_CSS}</style>
      <div className="dd-confirm-card" role="alertdialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={messageId}>
        <h2 id={titleId} className="dd-confirm-title">{title}</h2>
        <p id={messageId} className="dd-confirm-message">{message}</p>
        <div className="dd-confirm-actions">
          <button ref={cancelRef} type="button" className="dd-btn-secondary" onClick={onCancel}>{cancelLabel}</button>
          <button ref={confirmRef} type="button" className="dd-confirm-danger" onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}
