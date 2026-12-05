import { useEffect, useRef } from 'react';
import { color } from '../../brand/tokens';
import { drawLeafConfettiPiece, type ConfettiShape } from '../renderer/sprites';

interface LiveConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  dragX: number;
  dragY: number;
  terminalVy: number;
  angle: number;
  spin: number;
  tilt: number;
  tiltSpeed: number;
  wobblePhase: number;
  wobbleFreq: number;
  wobbleAmp: number;
  delay: number;
  age: number;
  life: number;
  scale: number;
  shape: ConfettiShape;
  color: string;
  backColor: string;
}

const PAPER_PALETTE: ReadonlyArray<readonly [string, string]> = [
  [color.escape500, color.amber400],
  [color.amber400, color.sand50],
  [color.pack500, color.raptor500],
  [color.mint500, color.fern200],
  [color.fern400, color.ranger500],
  [color.white, color.sand200],
];

const PAPER_SHAPES: readonly ConfettiShape[] = [
  'rect',
  'rect',
  'rect',
  'square',
  'rect',
  'ribbon',
  'circle',
  'rect',
  'square',
  'ribbon',
];

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function makeSeededRand(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

export function spawnRealConfetti(width: number, height: number): LiveConfettiPiece[] {
  const rand = makeSeededRand(20260417 ^ (width * 31) ^ (height * 17));
  const pieces: LiveConfettiPiece[] = [];
  const scaleFactor = Math.max(0.9, Math.min(1.25, width / 400));

  const pushPiece = (opts: {
    x: number;
    y: number;
    vx: number;
    vy: number;
    delay: number;
    life: number;
    index: number;
  }) => {
    const [front, back] = PAPER_PALETTE[opts.index % PAPER_PALETTE.length]!;
    const shape = PAPER_SHAPES[opts.index % PAPER_SHAPES.length]!;
    pieces.push({
      x: opts.x,
      y: opts.y,
      vx: opts.vx,
      vy: opts.vy,
      dragX: 1.45 + rand() * 0.95,
      dragY: 2.15 + rand() * 1.1,
      terminalVy: 68 + rand() * 56, // gentle buoyant paper fall speed (px/s)
      angle: rand() * Math.PI * 2,
      spin: (rand() - 0.5) * 7.5,
      tilt: rand() * Math.PI * 2,
      tiltSpeed: (rand() < 0.5 ? -1 : 1) * (5.5 + rand() * 7.5),
      wobblePhase: rand() * Math.PI * 2,
      wobbleFreq: 3.6 + rand() * 3.8,
      wobbleAmp: 28 + rand() * 48, // sideways leaf-flutter amplitude (px/s)
      delay: opts.delay,
      age: 0,
      life: opts.life,
      scale: (0.9 + rand() * 0.58) * scaleFactor,
      shape,
      color: front,
      backColor: back,
    });
  };

  // Twin side party cannons angled up & inward so both streams crisscross above the sheet
  const cannonCount = 36;
  const cannonY = height * 0.64;
  const horizReach = Math.max(420, Math.min(920, width * 1.45));
  const vertLaunch = Math.max(580, Math.min(1080, height * 1.38));

  for (let i = 0; i < cannonCount; i += 1) {
    // Left cannon (-68 deg .. -26 deg -> arcs up and across center)
    const leftAngle = (-68 + rand() * 42) * (Math.PI / 180);
    const leftPower = 0.52 + rand() * 0.66;
    pushPiece({
      x: -4 + rand() * 18,
      y: cannonY + (rand() - 0.5) * 32,
      vx: Math.cos(leftAngle) * horizReach * leftPower,
      vy: Math.sin(leftAngle) * vertLaunch * leftPower,
      delay: rand() * 0.08,
      life: 2.6 + rand() * 1.0,
      index: i,
    });

    // Right cannon (-154 deg .. -112 deg -> arcs up and across center)
    const rightAngle = (-154 + rand() * 42) * (Math.PI / 180);
    const rightPower = 0.52 + rand() * 0.66;
    pushPiece({
      x: width + 4 - rand() * 18,
      y: cannonY + (rand() - 0.5) * 32,
      vx: Math.cos(rightAngle) * horizReach * rightPower,
      vy: Math.sin(rightAngle) * vertLaunch * rightPower,
      delay: rand() * 0.08,
      life: 2.6 + rand() * 1.0,
      index: i + cannonCount,
    });
  }

  // Soft overhead celebratory shower filling the entire sky immediately
  for (let i = 0; i < 32; i += 1) {
    pushPiece({
      x: width * (0.05 + rand() * 0.9),
      y: -12 - rand() * 36,
      vx: (rand() - 0.5) * 80,
      vy: 65 + rand() * 95,
      delay: 0.04 + rand() * 0.45,
      life: 2.6 + rand() * 0.95,
      index: i + cannonCount * 2,
    });
  }

  return pieces;
}

const OVERLAY_CSS = `
  .dd-confetti-overlay {
    position: fixed;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
    z-index: 820;
  }
`;

/**
 * Full-viewport real-life paper confetti shower rendered above the Escaped ResultSheet.
 * Automatically stops its rAF loop once all pieces finish, and renders nothing under reduced motion.
 */
export function ConfettiOverlay() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const reduced = prefersReducedMotion();

  useEffect(() => {
    if (reduced) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let width = window.innerWidth || 390;
    let height = window.innerHeight || 844;

    const resize = () => {
      width = window.innerWidth || 390;
      height = window.innerHeight || 844;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    };
    resize();
    window.addEventListener('resize', resize);

    const pieces = spawnRealConfetti(width, height);
    let rafId = 0;
    let lastTs: number | null = null;
    let elapsed = 0;

    const frame = (ts: number) => {
      const dt = lastTs === null ? 1 / 60 : Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
      lastTs = ts;
      elapsed += dt;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      let alive = 0;
      for (const p of pieces) {
        if (elapsed < p.delay) {
          alive += 1;
          continue;
        }
        p.age += dt;
        if (p.age >= p.life || p.y > height + 40) continue;
        alive += 1;

        // Exact air-drag velocity decay toward low buoyant paper terminal speed
        p.vx *= Math.exp(-p.dragX * dt);
        p.vy = p.terminalVy + (p.vy - p.terminalVy) * Math.exp(-p.dragY * dt);

        // Coupled horizontal flutter & 3D paper flip
        p.wobblePhase += p.wobbleFreq * dt;
        const flutterRamp = Math.min(1, p.age / 0.35);
        const swayVx = Math.sin(p.wobblePhase) * p.wobbleAmp * flutterRamp;
        p.x += (p.vx + swayVx) * dt;
        p.y += p.vy * dt;
        p.tilt += p.tiltSpeed * dt;
        p.angle += p.spin * Math.exp(-p.dragX * p.age * 0.45) * dt;

        const visualAngle = p.angle + Math.cos(p.wobblePhase) * 0.42 * flutterRamp;
        const fadeWindow = 0.72;
        const remain = p.life - p.age;
        const alpha = remain < fadeWindow ? Math.max(0, remain / fadeWindow) : 1;

        drawLeafConfettiPiece(ctx, p.x, p.y, 48, visualAngle, p.color, {
          shape: p.shape,
          tilt: p.tilt,
          backColor: p.backColor,
          scale: p.scale,
          alpha,
        });
      }

      if (alive > 0) {
        rafId = requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [reduced]);

  if (reduced) return null;

  return (
    <>
      <style>{OVERLAY_CSS}</style>
      <canvas ref={canvasRef} className="dd-confetti-overlay" aria-hidden="true" data-confetti-overlay="true" />
    </>
  );
}
