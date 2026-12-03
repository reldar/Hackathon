import { useEffect, useId, useRef } from 'react';
import { color } from '../../brand/tokens';
import {
  drawBackpackTile,
  drawFernTile,
  drawGroundTile,
  drawHelipadTile,
  drawPlayer,
  drawRaptor,
  drawRockTile,
  drawStartTile,
  drawTrex,
  drawTwigTile,
} from '../renderer/sprites';
import { X } from './Icons';

export interface ParkGuideModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
}

type GuideVisualKind =
  | 'rex'
  | 'dot'
  | 'rock'
  | 'fern'
  | 'twig'
  | 'backpack'
  | 'helipad'
  | 'start';

interface GuideEntry {
  readonly title: string;
  readonly detail: string;
  readonly visual: GuideVisualKind;
}

const GUIDE_ENTRIES: readonly GuideEntry[] = [
  {
    title: 'Big Rex',
    detail: 'Patrols a fixed route. His forward vision reaches one tile ahead and spreads across three tiles at the next row. Rocks block his sight.',
    visual: 'rex',
  },
  {
    title: 'Dot',
    detail: 'Patrols a loop and sees every tile immediately around her, including diagonals.',
    visual: 'dot',
  },
  {
    title: 'Rock',
    detail: 'You cannot move through a rock. It also blocks dinosaur line of sight.',
    visual: 'rock',
  },
  {
    title: 'Fern',
    detail: 'Use Hide/Wait while standing on a fern to stay unseen for that step, even inside a vision cone. Hide/Wait on bare ground does not hide you.',
    visual: 'fern',
  },
  {
    title: 'Twig',
    detail: 'Stepping on a twig alerts dinosaurs within two tiles. They turn toward the twig for that step but stay where they are.',
    visual: 'twig',
  },
  {
    title: 'Backpack',
    detail: 'Walk over the backpack to collect it. You need it before you can escape.',
    visual: 'backpack',
  },
  {
    title: 'Helipad',
    detail: 'After collecting the backpack, finish a step on H to escape. You have at most 14 steps.',
    visual: 'helipad',
  },
  {
    title: 'Ranger start',
    detail: 'Your route begins at the ranger. Plan each step before pressing Run.',
    visual: 'start',
  },
] as const;

const GUIDE_CSS = `
  @keyframes dd-guide-in {
    from { opacity: 0; transform: translateY(8px) scale(0.97); }
    to { opacity: 1; transform: translateY(0) scale(1); }
  }
  .dd-guide-scrim {
    position: fixed; inset: 0; z-index: 1001; display: flex; align-items: center; justify-content: center;
    padding: max(var(--dd-space-3), env(safe-area-inset-top)) max(var(--dd-space-3), env(safe-area-inset-right))
      max(var(--dd-space-3), env(safe-area-inset-bottom)) max(var(--dd-space-3), env(safe-area-inset-left));
    background: var(--dd-scrim);
  }
  .dd-guide-card {
    width: 100%; max-width: 520px; max-height: calc(100dvh - 2 * var(--dd-space-3)); overflow-y: auto;
    padding: var(--dd-space-4) var(--dd-space-5); background: var(--dd-surface); color: var(--dd-text);
    border: var(--dd-stroke) solid var(--dd-outline); border-radius: var(--dd-radius-card);
    box-shadow: var(--dd-shadow-card); font-family: var(--dd-font-ui);
    animation: dd-guide-in var(--dd-dur-card) var(--dd-ease-out) both;
  }
  .dd-guide-head { display: flex; align-items: center; justify-content: space-between; gap: var(--dd-space-2); margin-bottom: var(--dd-space-1); }
  .dd-guide-title { margin: 0; font-family: var(--dd-font-display); font-size: var(--dd-text-display-m);
    line-height: var(--dd-lh-display-m); font-weight: 400; color: var(--dd-text); }
  .dd-guide-title:focus { outline: none; }
  .dd-guide-intro { margin: 0 0 var(--dd-space-3); color: var(--dd-text-muted); font-size: var(--dd-text-label); font-weight: 600; }
  .dd-guide-close {
    width: var(--dd-tap-min); height: var(--dd-tap-min); flex: 0 0 auto; display: inline-flex; align-items: center;
    justify-content: center; border: 0; border-radius: var(--dd-radius-s); background: transparent;
    color: var(--dd-text); cursor: pointer;
    transition: transform var(--dd-dur-instant) var(--dd-ease-out), background-color var(--dd-dur-instant) ease;
  }
  .dd-guide-close:active { transform: scale(0.95); }
  .dd-guide-close:focus-visible, .dd-guide-done:focus-visible { outline: 3px solid var(--dd-focus); outline-offset: 2px; }
  .dd-guide-list { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 216px), 1fr));
    gap: 10px; margin: 0; padding: 0; list-style: none; }
  /* Theme-aware flat entries (no nested black-bordered cards, full contrast in light & dark frames). */
  .dd-guide-entry { min-height: 82px; display: flex; align-items: center; gap: 10px; padding: 10px;
    border: 1.5px solid var(--dd-divider); border-radius: var(--dd-radius-s);
    background: color-mix(in srgb, var(--dd-text) 5%, transparent); }
  .dd-guide-visual { width: 52px; height: 52px; flex: 0 0 52px; overflow: hidden;
    border: 2px solid var(--dd-outline); border-radius: var(--dd-radius-slot); background: var(--dd-sand-200); }
  .dd-guide-visual canvas { display: block; width: 100%; height: 100%; }
  .dd-guide-copy { min-width: 0; }
  .dd-guide-copy h3 { margin: 0 0 2px; color: var(--dd-text); font-size: var(--dd-text-label); line-height: var(--dd-lh-label); font-weight: 800; }
  .dd-guide-copy p { margin: 0; color: var(--dd-text-muted); font-size: var(--dd-text-caption); line-height: 1.4; font-weight: 600; }
  .dd-guide-done { width: 100%; min-height: 48px; margin-top: var(--dd-space-4); border: var(--dd-stroke) solid var(--dd-outline);
    border-radius: var(--dd-radius-key); background: var(--dd-ranger-500); color: var(--dd-white);
    box-shadow: var(--dd-lip-light), var(--dd-shadow-key);
    font: 800 var(--dd-text-body)/var(--dd-lh-body) var(--dd-font-ui); cursor: pointer;
    transition: transform var(--dd-dur-instant) var(--dd-ease-out),
      box-shadow var(--dd-dur-instant) var(--dd-ease-out),
      background-color var(--dd-dur-instant) ease; }
  .dd-guide-done:active { transform: translateY(3px); box-shadow: none; }
  @media (hover: hover) and (pointer: fine) {
    .dd-guide-close:hover { background: color-mix(in srgb, var(--dd-text) 10%, transparent); }
    .dd-guide-done:hover {
      transform: translateY(-1px);
      box-shadow: var(--dd-lip-light), var(--dd-shadow-key-hover);
      background: color-mix(in srgb, var(--dd-fern-400) 20%, var(--dd-ranger-500));
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .dd-guide-card { animation: none; }
    .dd-guide-close, .dd-guide-done { transition: none; }
    .dd-guide-done:hover, .dd-guide-done:active, .dd-guide-close:active { transform: none; }
  }
`;

function drawGuideSprite(
  ctx: CanvasRenderingContext2D,
  kind: GuideVisualKind,
  elapsedMs: number,
  animate: boolean,
): void {
  const tile = 64;
  drawGroundTile(ctx, 0, 0, tile, 0, 0);

  switch (kind) {
    case 'rex':
      drawTrex(ctx, tile / 2, tile / 2, tile, { facing: 'R', state: 'patrol', reducedMotion: true });
      break;
    case 'dot':
      drawRaptor(ctx, tile / 2, tile / 2, tile, { facing: 'R', state: 'patrol', reducedMotion: true });
      break;
    case 'rock':
      drawRockTile(ctx, 0, 0, tile);
      break;
    case 'fern':
      drawFernTile(ctx, 0, 0, tile, {
        idleTimeMs: animate ? elapsedMs : undefined,
        reducedMotion: !animate,
        showPlanningGlyph: false,
      });
      break;
    case 'twig': {
      drawTwigTile(ctx, 0, 0, tile);
      if (animate) {
        const progress = (elapsedMs % 1400) / 1400;
        ctx.save();
        ctx.globalAlpha = 1 - progress;
        ctx.strokeStyle = color.amber400;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(tile * 0.46, tile * 0.56, 8 + progress * 24, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      break;
    }
    case 'backpack':
      drawBackpackTile(ctx, 0, 0, tile, { reducedMotion: true });
      break;
    case 'helipad':
      drawHelipadTile(ctx, 0, 0, tile, { reducedMotion: true });
      break;
    case 'start':
      drawStartTile(ctx, 0, 0, tile);
      drawPlayer(ctx, tile / 2, tile / 2, tile, { facing: 'D', state: 'idle', reducedMotion: true });
      break;
  }
}

function GuideVisual({ kind }: { readonly kind: GuideVisualKind }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return undefined;

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
    const animate = !reducedMotion && (kind === 'fern' || kind === 'twig');
    let startTime: number | null = null;
    let frameId = 0;
    let lastFrameTime = 0;

    const draw = (timeMs: number) => {
      if (startTime === null) startTime = timeMs;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      drawGuideSprite(ctx, kind, timeMs - startTime, animate);
    };

    draw(0);
    if (!animate) return undefined;

    const tick = (timeMs: number) => {
      if (timeMs - lastFrameTime >= 33) {
        lastFrameTime = timeMs;
        draw(timeMs);
      }
      frameId = window.requestAnimationFrame(tick);
    };
    frameId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frameId);
  }, [kind]);

  return (
    <span className="dd-guide-visual" aria-hidden="true">
      <canvas ref={canvasRef} width={64} height={64} data-guide-visual={kind} />
    </span>
  );
}

export function ParkGuideModal({ open, onClose }: ParkGuideModalProps) {
  const titleId = useId();
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const doneRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    titleRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
      } else if (event.key === 'Tab') {
        const first = closeRef.current;
        const last = doneRef.current;
        if (!first || !last) return;
        if (event.shiftKey && (document.activeElement === first || document.activeElement === titleRef.current)) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      const trigger = previousFocusRef.current;
      previousFocusRef.current = null;
      if (trigger?.isConnected) trigger.focus();
    };
  }, [open]);

  if (!open) return null;

  return (
    <>
      <style>{GUIDE_CSS}</style>
      <div className="dd-guide-scrim" onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}>
        <section className="dd-guide-card" role="dialog" aria-modal="true" aria-labelledby={titleId}>
          <header className="dd-guide-head">
            <h2 id={titleId} ref={titleRef} tabIndex={-1} className="dd-guide-title">Park guide</h2>
            <button ref={closeRef} type="button" className="dd-guide-close" aria-label="Close park guide" onClick={onClose}>
              <X size={24} strokeWidth={2.5} />
            </button>
          </header>
          <p className="dd-guide-intro">What each park feature does. The fern sways and the twig rings pulse to show their effects.</p>
          <ul className="dd-guide-list">
            {GUIDE_ENTRIES.map((entry) => (
              <li key={entry.title} className="dd-guide-entry">
                <GuideVisual kind={entry.visual} />
                <div className="dd-guide-copy">
                  <h3>{entry.title}</h3>
                  <p>{entry.detail}</p>
                </div>
              </li>
            ))}
          </ul>
          <button ref={doneRef} type="button" className="dd-guide-done" onClick={onClose}>Got it</button>
        </section>
      </div>
    </>
  );
}
