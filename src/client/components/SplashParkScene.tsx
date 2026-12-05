const SPLASH_SCENE_CSS = `
  @keyframes dd-splash-sweat {
    0%, 6% { opacity: 0; transform: translateY(-2px) scale(0.86); }
    18% { opacity: 1; transform: translateY(0px) scale(1); }
    72% { opacity: 1; transform: translateY(11px) scale(0.96); }
    88%, 100% { opacity: 0; transform: translateY(14px) scale(0.88); }
  }
  @keyframes dd-splash-rex-breathe {
    0%, 100% { transform: translateY(0px) rotate(0deg); }
    50% { transform: translateY(-1.5px) rotate(-0.8deg); }
  }
  @keyframes dd-splash-rex-eye {
    0%, 55%, 86%, 100% { transform: translate(0px, 0px); }
    64%, 78% { transform: translate(1.8px, 1.4px); }
  }
  @keyframes dd-splash-ranger-duck {
    0%, 100% { transform: translateY(0px); }
    50% { transform: translateY(1.6px); }
  }
  @keyframes dd-splash-eyes {
    0%, 54%, 84%, 100% { transform: translate(0px, 0px); }
    63%, 75% { transform: translate(3.2px, -1.6px); }
  }
  @keyframes dd-splash-frond-front {
    0%, 100% { transform: rotate(0deg); }
    50% { transform: rotate(1.7deg); }
  }
  @keyframes dd-splash-frond-tall {
    0%, 100% { transform: rotate(0deg); }
    50% { transform: rotate(-2.1deg); }
  }
  @keyframes dd-splash-fern-tuft {
    0%, 100% { transform: rotate(0deg); }
    50% { transform: rotate(2deg); }
  }
  @keyframes dd-splash-fern-left {
    0%, 100% { transform: rotate(0deg); }
    50% { transform: rotate(-1.9deg); }
  }
  @keyframes dd-splash-mist-a {
    0%, 100% { transform: translateX(0px); opacity: 0.34; }
    50% { transform: translateX(9px); opacity: 0.48; }
  }
  @keyframes dd-splash-mist-b {
    0%, 100% { transform: translateX(0px); opacity: 0.28; }
    50% { transform: translateX(-8px); opacity: 0.42; }
  }
  .dd-sp-sweat {
    transform-box: fill-box;
    transform-origin: center top;
    animation: dd-splash-sweat 2.8s var(--dd-ease-out) infinite;
  }
  .dd-sp-rex-head {
    transform-origin: 84px 116px;
    animation: dd-splash-rex-breathe 3.6s cubic-bezier(0.77, 0, 0.175, 1) infinite;
  }
  .dd-sp-rex-pupil {
    animation: dd-splash-rex-eye 5.2s var(--dd-ease-out) infinite;
  }
  .dd-sp-ranger {
    animation: dd-splash-ranger-duck 3.4s cubic-bezier(0.77, 0, 0.175, 1) infinite;
  }
  .dd-sp-pupils {
    animation: dd-splash-eyes 4.8s var(--dd-ease-out) infinite;
  }
  .dd-sp-frond-front {
    transform-origin: 356px 190px;
    animation: dd-splash-frond-front 4.2s cubic-bezier(0.77, 0, 0.175, 1) infinite;
  }
  .dd-sp-frond-tall {
    transform-origin: 358px 190px;
    animation: dd-splash-frond-tall 3.9s cubic-bezier(0.77, 0, 0.175, 1) infinite;
  }
  .dd-sp-fern-top {
    transform-origin: 222px 67px;
    animation: dd-splash-fern-tuft 4.4s cubic-bezier(0.77, 0, 0.175, 1) infinite;
  }
  .dd-sp-fern-mid {
    transform-origin: 186px 119px;
    animation: dd-splash-fern-tuft 4.1s cubic-bezier(0.77, 0, 0.175, 1) infinite reverse;
  }
  .dd-sp-fern-left {
    transform-origin: 18px 189px;
    animation: dd-splash-fern-left 4.0s cubic-bezier(0.77, 0, 0.175, 1) infinite;
  }
  .dd-sp-mist-a {
    animation: dd-splash-mist-a 9.5s cubic-bezier(0.77, 0, 0.175, 1) infinite;
  }
  .dd-sp-mist-b {
    animation: dd-splash-mist-b 11s cubic-bezier(0.77, 0, 0.175, 1) infinite;
  }
  @media (prefers-reduced-motion: reduce) {
    .dd-sp-sweat,
    .dd-sp-rex-head,
    .dd-sp-rex-pupil,
    .dd-sp-ranger,
    .dd-sp-pupils,
    .dd-sp-frond-front,
    .dd-sp-frond-tall,
    .dd-sp-fern-top,
    .dd-sp-fern-mid,
    .dd-sp-fern-left,
    .dd-sp-mist-a,
    .dd-sp-mist-b {
      animation: none;
    }
  }
`;

interface PinnateFrondSpec {
  readonly x0: number;
  readonly y0: number;
  readonly cx: number;
  readonly cy: number;
  readonly x1: number;
  readonly y1: number;
  readonly pairs: number;
  readonly maxLen: number;
  readonly maxWidth: number;
  readonly angleSpreadDeg: number;
}

interface Leaflet {
  readonly key: string;
  readonly d: string;
}

/** Deterministic quadratic-Bezier pinnate fern frond generator (flat Sticker Park style). */
function buildPinnateFrond(spec: PinnateFrondSpec): { spine: string; leaflets: readonly Leaflet[] } {
  const { x0, y0, cx, cy, x1, y1, pairs, maxLen, maxWidth, angleSpreadDeg } = spec;
  const leaflets: Leaflet[] = [];
  const spreadRad = (angleSpreadDeg * Math.PI) / 180;

  for (let i = 0; i < pairs; i += 1) {
    const t = 0.1 + (i / (pairs - 1)) * 0.84;
    const mt = 1 - t;
    const px = mt * mt * x0 + 2 * mt * t * cx + t * t * x1;
    const py = mt * mt * y0 + 2 * mt * t * cy + t * t * y1;
    const tx = 2 * mt * (cx - x0) + 2 * t * (x1 - cx);
    const ty = 2 * mt * (cy - y0) + 2 * t * (y1 - cy);
    const baseAngle = Math.atan2(ty, tx);

    // Taper smoothly toward tip and gently at the stem base
    const env = Math.sin(Math.pow(t, 0.78) * Math.PI * 0.92 + 0.12);
    const len = Math.max(5.5, maxLen * env);
    const w = Math.max(2.1, maxWidth * env);

    for (const side of [-1, 1] as const) {
      const a = baseAngle + side * spreadRad;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const nx = -sa;
      const ny = ca;
      const tipX = px + ca * len;
      const tipY = py + sa * len;
      const midX = px + ca * (len * 0.56);
      const midY = py + sa * (len * 0.56);
      const c1x = midX + nx * w;
      const c1y = midY + ny * w;
      const c2x = midX - nx * w;
      const c2y = midY - ny * w;
      leaflets.push({
        key: `${i}-${side}`,
        d: `M${px.toFixed(1)} ${py.toFixed(1)} Q${c1x.toFixed(1)} ${c1y.toFixed(1)} ${tipX.toFixed(1)} ${tipY.toFixed(1)} Q${c2x.toFixed(1)} ${c2y.toFixed(1)} ${px.toFixed(1)} ${py.toFixed(1)} Z`,
      });
    }
  }

  // Terminal tip leaflet
  const endTx = 2 * (x1 - cx);
  const endTy = 2 * (y1 - cy);
  const endA = Math.atan2(endTy, endTx);
  const tipLen = maxLen * 0.44;
  const tipW = maxWidth * 0.46;
  const tTipX = x1 + Math.cos(endA) * tipLen;
  const tTipY = y1 + Math.sin(endA) * tipLen;
  const tMidX = x1 + Math.cos(endA) * (tipLen * 0.52);
  const tMidY = y1 + Math.sin(endA) * (tipLen * 0.52);
  const tNx = -Math.sin(endA);
  const tNy = Math.cos(endA);
  leaflets.push({
    key: 'tip',
    d: `M${x1.toFixed(1)} ${y1.toFixed(1)} Q${(tMidX + tNx * tipW).toFixed(1)} ${(tMidY + tNy * tipW).toFixed(1)} ${tTipX.toFixed(1)} ${tTipY.toFixed(1)} Q${(tMidX - tNx * tipW).toFixed(1)} ${(tMidY - tNy * tipW).toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)} Z`,
  });

  return {
    spine: `M${x0} ${y0} Q${cx} ${cy} ${x1} ${y1}`,
    leaflets,
  };
}

const FRONT_FROND = buildPinnateFrond({
  x0: 360,
  y0: 190,
  cx: 288,
  cy: 169,
  x1: 214,
  y1: 152,
  pairs: 15,
  maxLen: 20,
  maxWidth: 4.8,
  angleSpreadDeg: 64,
});

const TALL_FROND = buildPinnateFrond({
  x0: 364,
  y0: 192,
  cx: 356,
  cy: 134,
  x1: 344,
  y1: 82,
  pairs: 14,
  maxLen: 22.5,
  maxWidth: 4.9,
  angleSpreadDeg: 68,
});

export interface SplashParkSceneProps {
  readonly className?: string;
}

/**
 * Inline animated Sticker Park hero diorama for StartScreen (BG §7.4, §11.3, §11.6).
 * Close-up Morning Mist framing: Big Rex leaning over a rounded boulder on the left,
 * Ranger wearing the blue backpack ducking behind feathery ferns on the right, and
 * the Escape Orange helipad on the upper ridge. Pure GPU CSS transforms/opacity only.
 */
export function SplashParkScene({ className = 'dd-splash' }: SplashParkSceneProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 380 194"
      width={380}
      height={194}
      fill="none"
      aria-hidden="true"
    >
      <style>{SPLASH_SCENE_CSS}</style>
      <defs>
        <clipPath id="dd-sp-frame-clip">
          <rect x="3" y="3" width="374" height="184" rx="16" />
        </clipPath>
        <clipPath id="dd-sp-rex-clip">
          <path d="M22 118 C22 72 34 26 66 15 C84 9 101 16 109 24 C126 24 146 25 162 32 C176 38 182 48 180 60 C178 69 170 72 154 73 L100 73 C93 73 90 77 91 83 C92 88 97 90 107 90 L134 90 C145 90 153 86 158 81 C157 93 145 103 123 105 C110 106 101 105 94 103 C93 108 94 113 96 118 Z" />
        </clipPath>
        <clipPath id="dd-sp-mouth-clip">
          <path d="M97 71 L154 71 C150 85 138 91 108 91 C92 91 88 85 89 79 C90 74 93 71 97 71 Z" />
        </clipPath>
        <clipPath id="dd-sp-rock-clip">
          <path d="M-8 190 L-8 148 C-2 116 24 100 54 100 C78 100 98 112 112 126 C126 123 142 124 155 133 C168 142 172 158 164 174 C159 183 152 188 144 190 Z" />
        </clipPath>
      </defs>

      {/* Hard unblurred Sticker Park offset shadow under frame */}
      <rect x="3" y="7" width="374" height="184" rx="16" fill="var(--dd-canopy-900)" opacity="0.22" />

      <g clipPath="url(#dd-sp-frame-clip)">
        {/* Morning Mist sky */}
        <rect x="3" y="3" width="374" height="184" fill="var(--dd-mood-mon)" />
        <rect x="3" y="3" width="374" height="184" fill="var(--dd-fern-200)" opacity="0.26" />

        {/* Subtle drifting flat mist ribbons */}
        <g className="dd-sp-mist-a">
          <rect x="158" y="20" width="92" height="11" rx="5.5" fill="var(--dd-white)" />
          <rect x="200" y="36" width="54" height="8" rx="4" fill="var(--dd-white)" />
        </g>
        <g className="dd-sp-mist-b">
          <rect x="256" y="16" width="84" height="10" rx="5" fill="var(--dd-white)" />
          <rect x="118" y="42" width="58" height="7.5" rx="3.75" fill="var(--dd-white)" />
        </g>

        <g stroke="var(--dd-canopy-900)" strokeWidth="3.1" strokeLinecap="round" strokeLinejoin="round">
          {/* Upper-right sand hill */}
          <path
            d="M-6 92 C72 68 158 78 232 62 C282 51 334 48 386 60 L386 196 L-6 196 Z"
            fill="var(--dd-sand-300)"
          />

          {/* Top-ridge fern tuft between Big Rex and the Helipad */}
          <g className="dd-sp-fern-top" strokeWidth="2.4">
            <path d="M222 67 C210 56 202 45 198 34 C211 40 218 52 222 67 Z" fill="var(--dd-ranger-500)" />
            <path d="M222 67 C232 54 242 44 252 36 C246 50 236 60 222 67 Z" fill="var(--dd-ranger-500)" />
            <path d="M222 67 C219 52 220 38 225 24 C232 39 231 54 222 67 Z" fill="var(--dd-fern-400)" />
            <path d="M222 67 C209 62 197 62 187 67 C198 73 211 72 222 67 Z" fill="var(--dd-fern-400)" />
            <path d="M222 67 C234 61 247 59 258 63 C247 70 234 71 222 67 Z" fill="var(--dd-fern-400)" />
            <path d="M222 65 L202 38 M222 65 L224 29 M222 65 L247 41" stroke="var(--dd-canopy-700)" strokeWidth="1.5" opacity="0.58" />
          </g>

          {/* Foreground rolling sand slope */}
          <path
            d="M-6 86 C64 78 134 90 202 102 C264 113 324 108 386 104 L386 196 L-6 196 Z"
            fill="var(--dd-sand-200)"
          />

          {/* Mid-valley fern tuft between Big Rex and Ranger */}
          <g className="dd-sp-fern-mid" strokeWidth="2.3">
            <ellipse cx="186" cy="121.5" rx="22" ry="3.2" fill="var(--dd-canopy-900)" opacity="0.14" stroke="none" />
            <path d="M186 119 C176 110 170 100 166 90 C177 96 183 107 186 119 Z" fill="var(--dd-ranger-500)" />
            <path d="M186 119 C195 109 203 100 212 93 C206 105 198 114 186 119 Z" fill="var(--dd-ranger-500)" />
            <path d="M186 119 C185 106 187 95 192 84 C197 96 195 108 186 119 Z" fill="var(--dd-fern-400)" />
            <path d="M186 119 C175 115 165 115 157 119 C166 123 176 123 186 119 Z" fill="var(--dd-fern-400)" />
            <path d="M186 119 C197 114 208 113 218 117 C208 122 196 123 186 119 Z" fill="var(--dd-fern-400)" />
            <path d="M186 117 L170 94 M186 117 L191 89 M186 117 L207 97" stroke="var(--dd-canopy-700)" strokeWidth="1.4" opacity="0.58" />
          </g>

          {/* Rescue Orange Helipad perched on the upper-right hill */}
          <g transform="translate(336 55)">
            <ellipse cx="0" cy="4" rx="33" ry="12.5" fill="var(--dd-canopy-900)" opacity="0.18" stroke="none" />
            <ellipse cx="0" cy="0" rx="33" ry="12.5" fill="var(--dd-escape-500)" strokeWidth="3" />
            <ellipse cx="0" cy="0" rx="25.5" ry="8.4" stroke="var(--dd-white)" strokeWidth="2" strokeDasharray="6 4" fill="none" />
            <path d="M-6.5 -5.4 V5.4 M6.5 -5.4 V5.4 M-6.5 0 H6.5" stroke="var(--dd-canopy-900)" strokeWidth="3.2" />
          </g>

          {/* Big Rex leaning fiercely over the boulder */}
          <g className="dd-sp-rex-head">
            {/* Mouth cavity backdrop (kept strictly inside jaw contour) */}
            <path d="M97 71 L154 71 C150 85 138 91 108 91 C92 91 88 85 89 79 C90 74 93 71 97 71 Z" fill="var(--dd-chomp-700)" stroke="none" />

            {/* Rex head & thick neck */}
            <path
              d="M22 118 C22 72 34 26 66 15 C84 9 101 16 109 24 C126 24 146 25 162 32 C176 38 182 48 180 60 C178 69 170 72 154 73 L100 73 C93 73 90 77 91 83 C92 88 97 90 107 90 L134 90 C145 90 153 86 158 81 C157 93 145 103 123 105 C110 106 101 105 94 103 C93 108 94 113 96 118 Z"
              fill="var(--dd-rex-500)"
              stroke="none"
            />

            {/* Clipped cel-highlights on forehead dome and snout ridge */}
            <g clipPath="url(#dd-sp-rex-clip)" stroke="none">
              <path d="M51 28 C64 19 84 18 99 24" stroke="var(--dd-white)" strokeWidth="5.5" strokeLinecap="round" opacity="0.34" fill="none" />
              <path d="M118 31 C138 31 155 35 166 42" stroke="var(--dd-white)" strokeWidth="4.6" strokeLinecap="round" opacity="0.28" fill="none" />
            </g>

            {/* Teeth clipped inside mouth */}
            <g clipPath="url(#dd-sp-mouth-clip)">
              <polygon points="107,71 112.5,81 118,71" fill="var(--dd-white)" strokeWidth="2.2" />
              <polygon points="124,71 129.5,81 135,71" fill="var(--dd-white)" strokeWidth="2.2" />
              <polygon points="140,71 144.8,79 149.5,71" fill="var(--dd-white)" strokeWidth="2.2" />
              <polygon points="117,91 122,82.5 127,91" fill="var(--dd-white)" strokeWidth="2.2" />
              <polygon points="133,90.5 137.5,83.5 142,90" fill="var(--dd-white)" strokeWidth="2.2" />
            </g>

            {/* Crisp outer outline of Rex head & open mouth */}
            <path
              d="M22 118 C22 72 34 26 66 15 C84 9 101 16 109 24 C126 24 146 25 162 32 C176 38 182 48 180 60 C178 69 170 72 154 73 L100 73 C93 73 90 77 91 83 C92 88 97 90 107 90 L134 90 C145 90 153 86 158 81 C157 93 145 103 123 105 C110 106 101 105 94 103 C93 108 94 113 96 118"
              fill="none"
              strokeWidth="4"
            />
            <path d="M153.5 72.5 C151 77.5 148 82.5 143 86" fill="none" strokeWidth="3.2" />

            {/* Nostril */}
            <ellipse cx="161" cy="45" rx="2.7" ry="1.8" transform="rotate(-14 161 45)" fill="var(--dd-canopy-900)" stroke="none" />

            {/* Big expressive eye & slanted angry brow */}
            <circle cx="92" cy="45" r="12.2" fill="var(--dd-white)" strokeWidth="3.4" />
            <g className="dd-sp-rex-pupil" stroke="none">
              <circle cx="96.6" cy="46.8" r="5.5" fill="var(--dd-canopy-900)" />
              <circle cx="94.6" cy="44.2" r="2" fill="var(--dd-white)" />
            </g>
            <path d="M70 28 L111 38" strokeWidth="5.4" />
          </g>

          {/* Rounded two-humped foreground boulder */}
          <path
            d="M-8 190 L-8 148 C-2 116 24 100 54 100 C78 100 98 112 112 126 C126 123 142 124 155 133 C168 142 172 158 164 174 C159 183 152 188 144 190 Z"
            fill="var(--dd-rock-500)"
            stroke="none"
          />
          <g clipPath="url(#dd-sp-rock-clip)" stroke="none">
            <path d="M-10 162 C36 168 92 174 170 156 L172 194 L-10 194 Z" fill="var(--dd-rock-700)" opacity="0.52" />
            <path d="M22 115 C38 106 60 105 76 113" stroke="var(--dd-white)" strokeWidth="5.5" strokeLinecap="round" opacity="0.22" fill="none" />
            <ellipse cx="131" cy="138" rx="14" ry="4.5" transform="rotate(-10 131 138)" fill="var(--dd-white)" opacity="0.22" />
          </g>
          <path
            d="M-8 148 C-2 116 24 100 54 100 C78 100 98 112 112 126 C126 123 142 124 155 133 C168 142 172 158 164 174 C159 183 152 188 144 190"
            fill="none"
            strokeWidth="4"
          />

          {/* Big Rex iconic two-clawed T-Rex arm draped cleanly from his chest onto the boulder saddle */}
          {/* Grounding contact shadow beneath forearm and claws */}
          <path
            d="M74 108 C86 115 95 125 103 135 C110 140 121 138 125 130 C119 125 110 118 98 111 Z"
            fill="var(--dd-canopy-900)"
            opacity="0.18"
            stroke="none"
          />
          {/* Two curved ivory T-Rex claws gripping the boulder saddle (drawn beneath finger tips for clean cuticle overlap) */}
          <path
            d="M111.5 118.2 C119.5 118.8 125 122.2 126.5 129.2 C121 127.8 115.5 126.5 110 125.5 Z"
            fill="var(--dd-sand-50)"
            strokeWidth="2.9"
          />
          <path
            d="M103.5 126.5 C111 128.2 115.8 132.5 116.2 139.8 C110.2 137.4 104.8 134.8 99.2 132.2 Z"
            fill="var(--dd-sand-50)"
            strokeWidth="2.9"
          />
          {/* Chunky bent T-Rex arm & two-fingered hand emerging seamlessly from Rex's chest */}
          <path
            d="M72 98 L94 106.5 C101.5 110.5 106.8 114.2 112.2 117.6 C116.5 120 116 125.2 111.2 125.6 C109 125.8 107.6 125.4 106.5 125 C110 128.2 109.2 133.4 103.8 133.4 C98.5 133.4 94.2 130 91.2 125.8 C86.5 120.4 84 116.2 80.2 111.2 C76.6 106.4 72.4 102.3 66.6 101.1 Z"
            fill="var(--dd-rex-500)"
            stroke="none"
          />
          {/* Subtle top cel-highlight along upper arm matching forehead/snout sheen */}
          <path
            d="M87 108.5 C95 111.5 102 115.2 108.2 119.2"
            fill="none"
            stroke="var(--dd-white)"
            strokeWidth="2.9"
            strokeLinecap="round"
            opacity="0.26"
          />
          {/* Single continuous outline: chest (94,106.5) -> two-fingered hand -> C1-tangent into boulder crest (66.6,101.1) */}
          <path
            d="M94 106.5 C101.5 110.5 106.8 114.2 112.2 117.6 C116.5 120 116 125.2 111.2 125.6 C109 125.8 107.6 125.4 106.5 125 C110 128.2 109.2 133.4 103.8 133.4 C98.5 133.4 94.2 130 91.2 125.8 C86.5 120.4 84 116.2 80.2 111.2 C76.6 106.4 72.4 102.3 66.6 101.1"
            fill="none"
            strokeWidth="3.8"
          />

          {/* Bottom-left foreground fern cluster */}
          <g className="dd-sp-fern-left" strokeWidth="3">
            <path d="M14 192 C8 166 10 144 16 122 C24 144 24 168 14 192 Z" fill="var(--dd-ranger-500)" />
            <path d="M14 192 C25 168 40 150 62 138 C51 162 36 179 14 192 Z" fill="var(--dd-fern-400)" />
            <path d="M14 192 C32 180 52 174 72 173 C54 187 34 192 14 192 Z" fill="var(--dd-fern-400)" />
            <path d="M14 188 L16 130 M14 188 L56 144 M14 188 L64 177" stroke="var(--dd-canopy-700)" strokeWidth="1.8" opacity="0.62" />
          </g>

          {/* Explorer Ranger wearing the blue backpack and ducking nervously behind the right ferns */}
          <g className="dd-sp-ranger">
            {/* Blue backpack worn on the Ranger's back */}
            <rect x="296" y="116" width="28" height="36" rx="8" fill="var(--dd-pack-500)" strokeWidth="3.4" />
            <rect x="307" y="126" width="10" height="8.5" rx="2.2" fill="var(--dd-amber-400)" strokeWidth="2.4" />

            {/* Ranger shoulders & bandana */}
            <path d="M250 152 C252 133 304 133 306 152 Z" fill="var(--dd-raptor-500)" strokeWidth="3.4" />
            <polygon points="266,136 290,136 278,148" fill="var(--dd-twig-600)" strokeWidth="2.6" />
            <path d="M292 136 L301 148" stroke="var(--dd-pack-500)" strokeWidth="3.8" />

            {/* Expressive chibi head */}
            <circle cx="278" cy="112" r="27" fill="var(--dd-mood-thu)" strokeWidth="3.6" />
            {/* Cheek blushes */}
            <ellipse cx="260" cy="119" rx="5.2" ry="3.2" fill="var(--dd-rex-500)" opacity="0.3" stroke="none" />
            <ellipse cx="293" cy="119" rx="5.2" ry="3.2" fill="var(--dd-rex-500)" opacity="0.3" stroke="none" />

            {/* Big nervous eyes looking left at Big Rex */}
            <circle cx="268" cy="110" r="8.2" fill="var(--dd-white)" strokeWidth="2.8" />
            <circle cx="285" cy="110" r="8.2" fill="var(--dd-white)" strokeWidth="2.8" />
            <g className="dd-sp-pupils" stroke="none">
              <circle cx="265" cy="109.2" r="4.3" fill="var(--dd-canopy-900)" />
              <circle cx="266.6" cy="107.2" r="1.5" fill="var(--dd-white)" />
              <circle cx="282" cy="109.2" r="4.3" fill="var(--dd-canopy-900)" />
              <circle cx="283.6" cy="107.2" r="1.5" fill="var(--dd-white)" />
            </g>

            {/* Worried frown */}
            <path d="M272 125.5 Q277 121.5 282 125.5" fill="none" strokeWidth="2.7" />

            {/* Animated nervous sweat drop rolling down the Ranger's temple */}
            <g className="dd-sp-sweat">
              <path
                d="M254.5 96.5 C254.5 96.5 258.5 101.8 258.5 104.5 C258.5 106.7 256.7 108.5 254.5 108.5 C252.3 108.5 250.5 106.7 250.5 104.5 C250.5 101.8 254.5 96.5 254.5 96.5 Z"
                fill="var(--dd-white)"
                stroke="none"
              />
              <path
                d="M254.5 96.5 C254.5 96.5 258.5 101.8 258.5 104.5 C258.5 106.7 256.7 108.5 254.5 108.5 C252.3 108.5 250.5 106.7 250.5 104.5 C250.5 101.8 254.5 96.5 254.5 96.5 Z"
                fill="var(--dd-pack-500)"
                opacity="0.58"
                stroke="none"
              />
              <path
                d="M254.5 96.5 C254.5 96.5 258.5 101.8 258.5 104.5 C258.5 106.7 256.7 108.5 254.5 108.5 C252.3 108.5 250.5 106.7 250.5 104.5 C250.5 101.8 254.5 96.5 254.5 96.5 Z"
                fill="none"
                stroke="var(--dd-canopy-900)"
                strokeWidth="2.1"
              />
              <ellipse cx="253.3" cy="103.8" rx="1.1" ry="2" transform="rotate(-14 253.3 103.8)" fill="var(--dd-white)" opacity="0.92" stroke="none" />
            </g>

            {/* Explorer pinched fedora hat */}
            <path d="M233 89 C248 80 308 80 325 89 C308 97 248 97 233 89 Z" fill="var(--dd-medal-bronze)" strokeWidth="3.4" />
            <path d="M253 85 L259 60 C261 56 270 60 278 60 C286 60 295 56 297 60 L303 85 Z" fill="var(--dd-twig-600)" strokeWidth="3.4" />
            <path d="M265 62 C270 60 276 61 282 61" stroke="var(--dd-white)" strokeWidth="2.4" opacity="0.28" />
            <path d="M266 64 L265 74 M290 64 L291 74" stroke="var(--dd-canopy-900)" strokeWidth="2.2" opacity="0.45" />
            <path d="M254.5 77.5 L301.5 77.5 L303 85 L253 85 Z" fill="var(--dd-rock-700)" strokeWidth="2.8" />
          </g>

          {/* Rounded emerald bush behind the feathery fronds */}
          <path d="M206 192 C202 156 226 138 264 140 C296 132 336 142 356 170 L356 192 Z" fill="var(--dd-ranger-500)" strokeWidth="3.6" />
          <path d="M214 192 C214 162 238 147 268 150 C296 144 328 154 342 178 L342 192 Z" fill="var(--dd-fern-400)" strokeWidth="3" />

          {/* Ranger's hands gripping the top edge of the bush/ferns */}
          <g className="dd-sp-ranger">
            <ellipse cx="257" cy="143" rx="8.2" ry="6" fill="var(--dd-mood-thu)" strokeWidth="3.2" />
            <ellipse cx="299" cy="143" rx="8.2" ry="6" fill="var(--dd-mood-thu)" strokeWidth="3.2" />
          </g>

          {/* Tall upright feathery pinnate fern frond on the far right */}
          <g className="dd-sp-frond-tall" strokeWidth="2.1">
            {TALL_FROND.leaflets.map((leaf) => (
              <path key={leaf.key} d={leaf.d} fill="var(--dd-fern-400)" />
            ))}
            <path d={TALL_FROND.spine} fill="none" stroke="var(--dd-canopy-900)" strokeWidth="2.5" />
          </g>

          {/* Sweeping foreground feathery pinnate fern frond across the bush */}
          <g className="dd-sp-frond-front" strokeWidth="2.1">
            {FRONT_FROND.leaflets.map((leaf) => (
              <path key={leaf.key} d={leaf.d} fill="var(--dd-fern-400)" />
            ))}
            <path d={FRONT_FROND.spine} fill="none" stroke="var(--dd-canopy-900)" strokeWidth="2.5" />
          </g>
        </g>
      </g>

      {/* Crisp Sticker Park frame border */}
      <rect
        x="3"
        y="3"
        width="374"
        height="184"
        rx="16"
        fill="none"
        stroke="var(--dd-board-frame)"
        strokeWidth="3.2"
      />
    </svg>
  );
}
