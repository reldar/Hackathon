import { useEffect, useRef } from 'react';
import { X } from './Icons';

export interface ToastProps {
  /** Message to display, or null when hidden. */
  readonly message: string | null;
  /** Called when the toast auto-dismisses or the user taps the dismiss button. */
  readonly onDismiss: () => void;
  /** Auto-dismiss timeout in ms (default: 4000 per BG §10.5). Set <= 0 to disable auto-dismiss. */
  readonly durationMs?: number;
  /**
   * Bottom offset from viewport edge so the toast never covers the phone action pad (BG §10.5).
   * Accepts a pixel number or CSS length string (default: '180px').
   */
  readonly bottomOffset?: number | string;
}

const DEFAULT_DURATION_MS = 4000;
const DEFAULT_BOTTOM_OFFSET = '180px';

const TOAST_CSS = `
  @keyframes dd-toast-enter {
    from {
      opacity: 0;
      transform: translateY(8px) scale(0.97);
    }
    to {
      opacity: 1;
      transform: translateY(0) scale(1);
    }
  }

  .dd-toast-region {
    position: fixed;
    left: 0;
    right: 0;
    z-index: 900;
    display: flex;
    justify-content: center;
    padding: 0 max(var(--dd-space-3), env(safe-area-inset-right)) 0
      max(var(--dd-space-3), env(safe-area-inset-left));
    pointer-events: none;
  }

  .dd-toast {
    pointer-events: auto;
    width: 100%;
    max-width: 420px;
    min-height: var(--dd-tap-min);
    padding: var(--dd-space-2) var(--dd-space-2) var(--dd-space-2) var(--dd-space-4);
    background-color: var(--dd-canopy-900);
    color: var(--dd-sand-50);
    border: var(--dd-stroke) solid var(--dd-outline);
    border-radius: var(--dd-radius-s);
    box-shadow: var(--dd-shadow-key);
    font-family: var(--dd-font-ui);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--dd-space-2);
    animation: dd-toast-enter var(--dd-dur-quick) var(--dd-ease-out) both;
  }

  .dd-toast-message {
    margin: 0;
    font-size: var(--dd-text-label);
    line-height: var(--dd-lh-label);
    font-weight: 800;
    color: var(--dd-sand-50);
    text-align: left;
  }

  .dd-toast-dismiss {
    min-width: var(--dd-tap-min);
    min-height: var(--dd-tap-min);
    padding: 0;
    border: none;
    border-radius: var(--dd-radius-slot);
    background-color: transparent;
    color: var(--dd-sand-50);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    cursor: pointer;
    transition: transform var(--dd-dur-instant) var(--dd-ease-out),
      background-color var(--dd-dur-instant) ease;
  }

  .dd-toast-dismiss:active {
    transform: scale(0.94);
  }

  .dd-toast-dismiss:focus-visible {
    outline: 3px solid var(--dd-focus);
    outline-offset: 2px;
  }

  @media (hover: hover) and (pointer: fine) {
    .dd-toast-dismiss:hover {
      background-color: color-mix(in srgb, var(--dd-sand-50) 14%, transparent);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .dd-toast {
      animation: none;
    }

    .dd-toast-dismiss {
      transition: none;
    }

    .dd-toast-dismiss:active {
      transform: none;
    }
  }
`;

export function Toast({
  message,
  onDismiss,
  durationMs = DEFAULT_DURATION_MS,
  bottomOffset = DEFAULT_BOTTOM_OFFSET,
}: ToastProps) {
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  const trimmedMessage = message?.trim() ?? '';
  const isVisible = trimmedMessage.length > 0;

  useEffect(() => {
    if (!isVisible || durationMs <= 0) {
      return;
    }

    const timerId = window.setTimeout(() => {
      onDismissRef.current();
    }, durationMs);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [isVisible, trimmedMessage, durationMs]);

  const resolvedOffset =
    typeof bottomOffset === 'number' ? `${bottomOffset}px` : bottomOffset;

  return (
    <>
      <style>{TOAST_CSS}</style>
      <div
        className="dd-toast-region"
        role="status"
        aria-live="polite"
        aria-atomic="true"
        style={{
          bottom: `calc(${resolvedOffset} + env(safe-area-inset-bottom, 0px))`,
        }}
      >
        {isVisible ? (
          <div className="dd-toast">
            <p className="dd-toast-message">{trimmedMessage}</p>
            <button
              type="button"
              className="dd-toast-dismiss"
              aria-label="Dismiss notification"
              onClick={onDismiss}
            >
              <X size={20} strokeWidth={2.5} />
            </button>
          </div>
        ) : null}
      </div>
    </>
  );
}
