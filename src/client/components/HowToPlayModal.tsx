import { useEffect, useId, useRef, type ComponentType } from 'react';
import { MICROCOPY } from '../../brand/copy';
import {
  ArrowRight,
  BiteMarkIcon,
  HideIcon,
  Play,
  RotateCcw,
  X,
  type ChromeIconProps,
  type CustomIconProps,
} from './Icons';

export interface HowToPlayModalProps {
  /** Controlled open state. Never auto-opens on mount (PRD R10). */
  readonly open: boolean;
  /** Called when the player closes the card via Escape, scrim click, or button. */
  readonly onClose: () => void;
}

interface RuleItem {
  readonly id: string;
  readonly icon: ComponentType<ChromeIconProps> | ComponentType<CustomIconProps>;
  readonly heading: string;
  readonly detail: string;
}

const CORE_RULES: readonly RuleItem[] = [
  {
    id: 'plan',
    icon: ArrowRight,
    heading: '1. Plan your route.',
    detail:
      'Tap arrows for up to 14 steps. In order: start from the ranger, collect the backpack, then reach the H helipad.',
  },
  {
    id: 'cones',
    icon: BiteMarkIcon,
    heading: '2. Read every danger tile.',
    detail:
      'Diagonal lines mean Big Rex sees it. Dots mean Dot sees it. A dark numbered badge means multiple dinosaurs can see that tile.',
  },
  {
    id: 'hide',
    icon: HideIcon,
    heading: '3. Hide/Wait on a fern; watch the twigs.',
    detail:
      'Hide/Wait keeps you in place. On a fern, it hides you from vision for that step; elsewhere, you are still visible. Stepping on a twig alerts nearby dinosaurs and turns them toward it.',
  },
  {
    id: 'run',
    icon: Play,
    heading: '4. Test the full plan.',
    detail:
      'Press Run. Dinosaurs move, then danger is checked after each step. The catch tile is highlighted so you know what to change.',
  },
  {
    id: 'rewind',
    icon: RotateCcw,
    heading: '5. Edit, rewind, run again.',
    detail:
      'Rewind keeps your plan. Use Undo or press Backspace to remove the last step. Tap a timeline step to replace or remove it, or use Select to delete several.',
  },
] as const;

// Mirrors the keydown handler in screens/PlayScreen.tsx; update both together.
const SHORTCUTS: readonly (readonly [keys: readonly string[], action: string])[] = [
  [['←', '↑', '→', '↓'], 'Move (or W A S D)'],
  [['H'], 'Hide/Wait (or Space)'],
  [['Enter'], 'Start / Run'],
  [['Backspace'], 'Undo last step'],
  [['Shift', 'Backspace'], 'Clear plan'],
  [['Shift', '/'], 'Select steps (Enter to pick, Backspace to delete)'],
  [['Esc'], 'Cancel / back'],
];

const MODAL_CSS = `
  .dd-htp-keys-title {
    margin: 0;
    font-size: var(--dd-text-label);
    font-weight: 800;
    color: var(--dd-text);
  }

  .dd-htp-keys {
    margin: 0;
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 6px var(--dd-space-3);
    align-items: center;
    font-size: var(--dd-text-label);
    font-weight: 600;
    color: var(--dd-text-muted);
  }

  .dd-htp-keys dt {
    display: flex;
    gap: 4px;
  }

  .dd-htp-keys dd {
    margin: 0;
  }

  .dd-htp-keys kbd {
    min-width: 24px;
    padding: 1px 6px;
    font-family: var(--dd-font-ui);
    font-weight: 800;
    text-align: center;
    color: var(--dd-text);
    background-color: color-mix(in srgb, var(--dd-text) 7%, transparent);
    border: 1px solid color-mix(in srgb, var(--dd-text) 20%, transparent);
    border-radius: var(--dd-radius-slot);
  }

  @keyframes dd-htp-fade-in {
    from {
      opacity: 0;
      transform: translateY(8px) scale(0.97);
    }
    to {
      opacity: 1;
      transform: translateY(0) scale(1);
    }
  }

  .dd-htp-scrim {
    position: fixed;
    inset: 0;
    z-index: 1000;
    display: flex;
    align-items: center;
    justify-content: center;
    padding:
      max(var(--dd-space-4), env(safe-area-inset-top))
      max(var(--dd-space-4), env(safe-area-inset-right))
      max(var(--dd-space-4), env(safe-area-inset-bottom))
      max(var(--dd-space-4), env(safe-area-inset-left));
    background-color: var(--dd-scrim);
    overflow-y: auto;
  }

  .dd-htp-card {
    width: 100%;
    max-width: 400px;
    max-height: calc(100dvh - 2 * var(--dd-space-4));
    overflow-y: auto;
    margin: auto;
    padding: var(--dd-space-4) var(--dd-space-5);
    background-color: var(--dd-surface);
    color: var(--dd-text);
    border: var(--dd-stroke) solid var(--dd-outline);
    border-radius: var(--dd-radius-card);
    box-shadow: var(--dd-shadow-card);
    font-family: var(--dd-font-ui);
    display: flex;
    flex-direction: column;
    gap: var(--dd-space-3);
    animation: dd-htp-fade-in var(--dd-dur-card) var(--dd-ease-out) both;
  }

  .dd-htp-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--dd-space-2);
  }

  .dd-htp-title {
    margin: 0;
    font-family: var(--dd-font-display);
    font-size: var(--dd-text-display-m);
    line-height: var(--dd-lh-display-m);
    font-weight: 400;
    color: var(--dd-text);
  }

  .dd-htp-title:focus {
    outline: none;
  }

  .dd-htp-title:focus-visible {
    outline: 3px solid var(--dd-focus);
    outline-offset: 2px;
    border-radius: var(--dd-radius-slot);
  }

  .dd-htp-close {
    min-width: var(--dd-tap-min);
    min-height: var(--dd-tap-min);
    padding: 0;
    border: none;
    border-radius: var(--dd-radius-s);
    background-color: transparent;
    color: var(--dd-text);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    cursor: pointer;
    transition: transform var(--dd-dur-instant) var(--dd-ease-out),
      background-color var(--dd-dur-instant) ease;
  }

  .dd-htp-close:active {
    transform: scale(0.95);
  }

  .dd-htp-close:focus-visible {
    outline: 3px solid var(--dd-focus);
    outline-offset: 2px;
  }

  .dd-htp-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .dd-htp-item {
    display: flex;
    align-items: flex-start;
    gap: var(--dd-space-3);
    text-align: left;
  }

  .dd-htp-icon {
    width: 34px;
    height: 34px;
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--dd-text);
    background-color: color-mix(in srgb, var(--dd-text) 7%, transparent);
    border-radius: var(--dd-radius-slot);
    margin-top: 1px;
  }

  .dd-htp-copy {
    margin: 0;
    font-size: var(--dd-text-label);
    line-height: 1.45;
    font-weight: 600;
    color: var(--dd-text-muted);
  }

  .dd-htp-copy-lead {
    font-weight: 800;
    color: var(--dd-text);
  }

  .dd-htp-done {
    min-height: 48px;
    width: 100%;
    padding: 0 var(--dd-space-5);
    border: var(--dd-stroke) solid var(--dd-outline);
    border-radius: var(--dd-radius-key);
    background-color: var(--dd-ranger-500);
    color: var(--dd-white);
    box-shadow: var(--dd-lip-light), var(--dd-shadow-key);
    font-family: var(--dd-font-ui);
    font-size: var(--dd-text-body);
    line-height: var(--dd-lh-body);
    font-weight: 800;
    cursor: pointer;
    transition: transform var(--dd-dur-instant) var(--dd-ease-out),
      box-shadow var(--dd-dur-instant) var(--dd-ease-out),
      background-color var(--dd-dur-instant) ease;
  }

  .dd-htp-done:active {
    transform: translateY(3px);
    box-shadow: none;
  }

  .dd-htp-done:focus-visible {
    outline: 3px solid var(--dd-focus);
    outline-offset: 2px;
  }

  @media (hover: hover) and (pointer: fine) {
    .dd-htp-close:hover {
      background-color: color-mix(in srgb, var(--dd-text) 10%, transparent);
    }

    .dd-htp-done:hover {
      transform: translateY(-1px);
      box-shadow: var(--dd-lip-light), var(--dd-shadow-key-hover);
      background-color: color-mix(in srgb, var(--dd-fern-400) 20%, var(--dd-ranger-500));
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .dd-htp-card {
      animation: none;
    }

    .dd-htp-done,
    .dd-htp-close {
      transition: none;
    }

    .dd-htp-done:hover,
    .dd-htp-done:active,
    .dd-htp-close:active {
      transform: none;
    }
  }
`;

export function HowToPlayModal({ open, onClose }: HowToPlayModalProps) {
  const titleId = useId();
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const doneButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);

  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) {
      return;
    }

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    titleRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }

      if (event.key === 'Tab') {
        const focusable = [
          closeButtonRef.current,
          doneButtonRef.current,
        ].filter((el): el is HTMLButtonElement => el !== null);

        if (focusable.length === 0) {
          return;
        }

        const first = focusable[0]!;
        const last = focusable[focusable.length - 1]!;
        const active = document.activeElement;

        if (event.shiftKey) {
          if (active === first || active === titleRef.current) {
            event.preventDefault();
            last.focus();
          }
        } else if (active === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      const trigger = previousFocusRef.current;
      previousFocusRef.current = null;
      if (trigger && trigger.isConnected) {
        trigger.focus();
      }
    };
  }, [open]);

  if (!open) {
    return null;
  }

  return (
    <>
      <style>{MODAL_CSS}</style>
      <div
        className="dd-htp-scrim"
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            onClose();
          }
        }}
      >
        <div
          className="dd-htp-card"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
        >
          <div className="dd-htp-header">
            <h2
              id={titleId}
              ref={titleRef}
              tabIndex={-1}
              className="dd-htp-title"
            >
              {MICROCOPY.howToPlayButton}
            </h2>
            <button
              ref={closeButtonRef}
              type="button"
              className="dd-htp-close"
              aria-label="Close how to play"
              onClick={onClose}
            >
              <X size={24} strokeWidth={2.5} />
            </button>
          </div>

          <ul className="dd-htp-list">
            {CORE_RULES.map((rule) => {
              const Icon = rule.icon;
              return (
                <li key={rule.id} className="dd-htp-item">
                  <span className="dd-htp-icon" aria-hidden="true">
                    <Icon size={20} strokeWidth={2.5} />
                  </span>
                  <p className="dd-htp-copy">
                    <span className="dd-htp-copy-lead">{rule.heading}</span>{' '}
                    {rule.detail}
                  </p>
                </li>
              );
            })}
          </ul>

          <h3 className="dd-htp-keys-title">Keyboard shortcuts</h3>
          <dl className="dd-htp-keys">
            {SHORTCUTS.map(([keys, action]) => (
              <div key={action} style={{ display: 'contents' }}>
                <dt>{keys.map((k) => <kbd key={k}>{k}</kbd>)}</dt>
                <dd>{action}</dd>
              </div>
            ))}
          </dl>

          <button
            ref={doneButtonRef}
            type="button"
            className="dd-htp-done"
            onClick={onClose}
          >
            Got it
          </button>
        </div>
      </div>
    </>
  );
}
