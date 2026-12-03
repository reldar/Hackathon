const SPLASH_SCENE_CSS = `
  @keyframes dd-splash-sweat {
    0%, 6% { opacity: 0; transform: translateY(-2px) scale(0.88); }
    18% { opacity: 1; transform: translateY(0px) scale(1); }
    70% { opacity: 1; transform: translateY(8.5px) scale(0.97); }
    86%, 100% { opacity: 0; transform: translateY(11px) scale(0.9); }
  }
  @keyframes dd-splash-rex-breathe {
    0%, 100% { transform: translateY(0px) rotate(0deg); }
    50% { transform: translateY(-1.8px) rotate(-0.9deg); }
  }
  @keyframes dd-splash-ranger-duck {
    0%, 100% { transform: translateY(0px); }
    50% { transform: translateY(1.4px); }
  }
  @keyframes dd-splash-eyes {
    0%, 58%, 84%, 100% { transform: translateX(0px); }
    66%, 76% { transform: translateX(2.8px); }
  }
  @keyframes dd-splash-bush-sway {
    0%, 100% { transform: rotate(0deg); }
    50% { transform: rotate(1.6deg); }
  }
  @keyframes dd-splash-fern-sway {
    0%, 100% { transform: rotate(0deg); }
    50% { transform: rotate(-1.8deg); }
  }
  .dd-sp-sweat {
    transform-box: fill-box;
    transform-origin: center top;
    animation: dd-splash-sweat 2.8s var(--dd-ease-out) infinite;
  }
  .dd-sp-rex-head {
    transform-origin: 116px 124px;
    animation: dd-splash-rex-breathe 3.6s cubic-bezier(0.77, 0, 0.175, 1) infinite;
  }
  .dd-sp-ranger {
    animation: dd-splash-ranger-duck 3.4s cubic-bezier(0.77, 0, 0.175, 1) infinite;
  }
  .dd-sp-pupils {
    animation: dd-splash-eyes 4.8s var(--dd-ease-out) infinite;
  }
  .dd-sp-bush {
    transform-origin: 218px 186px;
    animation: dd-splash-bush-sway 4.2s cubic-bezier(0.77, 0, 0.175, 1) infinite;
  }
  .dd-sp-fern {
    transform-origin: 48px 186px;
    animation: dd-splash-fern-sway 4.0s cubic-bezier(0.77, 0, 0.175, 1) infinite;
  }
  @media (prefers-reduced-motion: reduce) {
    .dd-sp-sweat, .dd-sp-rex-head, .dd-sp-ranger, .dd-sp-pupils, .dd-sp-bush, .dd-sp-fern {
      animation: none;
    }
  }
`;

export interface SplashParkSceneProps {
  readonly className?: string;
}

/**
 * Inline animated Sticker Park hero diorama for StartScreen (BG §7.4, §11.3, §11.6).
 * Kept in sync with `assets/splash/dd_splash_park.svg`; uses pure GPU-composited
 * CSS `transform`/`opacity` loops with full `prefers-reduced-motion` fallback.
 */
export function SplashParkScene({ className = 'dd-splash' }: SplashParkSceneProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 320 200"
      width={320}
      height={200}
      fill="none"
      aria-hidden="true"
    >
      <style>{SPLASH_SCENE_CSS}</style>
      <defs>
        <clipPath id="dd-sp-rex-clip">
          <path d="M84 136 C84 104 90 72 103 59 C112 50 124 47 136 47 L166 49 C177 50 182 57 180 71 L136 77 L173 86 C171 95 162 99 149 98 L135 98 C131 103 130 110 133 118 L134 136 Z" />
        </clipPath>
        <clipPath id="dd-sp-mouth-clip">
          <polygon points="136,76.5 179.2,70.5 172.5,86.5 136,84.5" />
        </clipPath>
        <clipPath id="dd-sp-rock-clip">
          <path d="M68 156 C65 134 78 116 102 114 C118 112 132 118 142 122 C158 122 174 132 174 149 C174 161 164 167 150 167 L84 167 C73 167 69 162 68 156 Z" />
        </clipPath>
      </defs>

      <ellipse cx="160" cy="189" rx="146" ry="5.5" fill="var(--dd-canopy-900)" opacity="0.14" />

      <g stroke="var(--dd-canopy-900)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        {/* Ground: tapered Sticker Park sand hills without cut-off vertical box walls */}
        <path d="M18 184 C20 156 44 134 94 128 C144 122 184 134 224 124 C264 114 298 134 302 184 Z" fill="var(--dd-sand-300)" />
        <path d="M12 186 C16 164 46 150 112 152 C176 154 226 146 276 154 C296 158 306 168 308 186 Z" fill="var(--dd-sand-200)" />
        <g stroke="none" fill="var(--dd-canopy-900)" opacity="0.1">
          <circle cx="152" cy="176" r="1.7" />
          <circle cx="160" cy="179" r="1.2" />
          <circle cx="282" cy="174" r="1.6" />
        </g>
        <path d="M186 175 L183.5 170 M186 175 L188.5 170.5" stroke="var(--dd-canopy-900)" strokeWidth="1.4" opacity="0.18" />

        {/* Distant Helipad */}
        <g transform="translate(260 114)">
          <ellipse cx="0" cy="3.6" rx="28" ry="10.2" fill="var(--dd-canopy-900)" opacity="0.18" stroke="none" />
          <ellipse cx="0" cy="0" rx="28" ry="10.2" fill="var(--dd-escape-500)" />
          <ellipse cx="0" cy="0" rx="21.5" ry="6.8" stroke="var(--dd-white)" strokeWidth="1.6" strokeDasharray="4.5 3.2" fill="none" />
          <path d="M-5.2 -4.2 V4.2 M5.2 -4.2 V4.2 M-5.2 0 H5.2" stroke="var(--dd-canopy-900)" strokeWidth="2.6" />
        </g>

        {/* Big Rex peeking fiercely over the boulder */}
        <g className="dd-sp-rex-head">
          <polygon points="135,76 179,70 172.5,87 135,85" fill="var(--dd-chomp-700)" stroke="none" />
          <polygon points="135,76 179,70 172.5,87 135,85" fill="var(--dd-canopy-900)" opacity="0.46" stroke="none" />

          <path d="M84 136 C84 104 90 72 103 59 C112 50 124 47 136 47 L166 49 C177 50 182 57 180 71 L136 77 L173 86 C171 95 162 99 149 98 L135 98 C131 103 130 110 133 118 L134 136 Z" fill="var(--dd-rex-500)" stroke="none" />

          <g clipPath="url(#dd-sp-rex-clip)" stroke="none">
            <polygon points="82,92 100,98 86,110" fill="var(--dd-escape-700)" />
            <polygon points="87,68 106,76 92,86" fill="var(--dd-escape-700)" />
            <path d="M114 55 Q138 49 170 53 L169 59 Q138 56 115 62 Z" fill="var(--dd-white)" opacity="0.26" />
            <path d="M135 98 C129 103 128 112 132 136 L119 136 C117 115 120 103 128 98 Z" fill="var(--dd-sand-50)" />
          </g>

          <path d="M84 136 C84 104 90 72 103 59 C112 50 124 47 136 47 L166 49 C177 50 182 57 180 71 L136 77 L173 86 C171 95 162 99 149 98 L135 98 C131 103 130 110 133 118 L134 136 Z" fill="none" />

          <g clipPath="url(#dd-sp-mouth-clip)" stroke="none" fill="var(--dd-white)">
            <polygon points="141,76 145,83.5 149,75" />
            <polygon points="152,74.4 156,82 160,73.3" />
            <polygon points="163,72.8 167,80.2 171,71.7" />
            <polygon points="147.5,85.2 151,79.6 154.5,85.8" />
            <polygon points="158.8,86.4 162.3,80.8 165.8,87" />
          </g>
          <line x1="179.4" y1="71" x2="172.8" y2="86" strokeWidth="2" />

          <ellipse cx="169" cy="59.2" rx="2.1" ry="1.5" transform="rotate(-14 169 59.2)" fill="var(--dd-canopy-900)" stroke="none" />

          <circle cx="129.5" cy="64" r="7.4" fill="var(--dd-white)" strokeWidth="2.2" />
          <circle cx="132.8" cy="65.8" r="3.4" fill="var(--dd-canopy-900)" stroke="none" />
          <circle cx="131.5" cy="64.2" r="1.15" fill="var(--dd-white)" stroke="none" />
          <path d="M119.5 56.5 L140.5 61.2" strokeWidth="3.8" />
        </g>

        {/* Sculpted faceted boulder in front of Big Rex */}
        <ellipse cx="120" cy="167.5" rx="54" ry="5.5" fill="var(--dd-canopy-900)" opacity="0.16" stroke="none" />
        <path d="M68 156 C65 134 78 116 102 114 C118 112 132 118 142 122 C158 122 174 132 174 149 C174 161 164 167 150 167 L84 167 C73 167 69 162 68 156 Z" fill="var(--dd-rock-500)" stroke="none" />
        <g clipPath="url(#dd-sp-rock-clip)" stroke="none">
          <path d="M64 152 L106 146 L134 132 L146 118 L180 120 L180 174 L64 174 Z" fill="var(--dd-rock-700)" />
          <path d="M78 131 L98 119 L124 122 L114 133 L86 138 Z" fill="var(--dd-white)" opacity="0.24" />
          <path d="M84 148 L108 141 L126 128 M108 141 L118 156" fill="none" stroke="var(--dd-canopy-900)" strokeWidth="2" opacity="0.34" />
          <ellipse cx="151" cy="161" rx="8" ry="3.8" transform="rotate(-10 151 161)" fill="var(--dd-fern-400)" />
          <ellipse cx="157" cy="158.5" rx="4.5" ry="2.6" transform="rotate(-18 157 158.5)" fill="var(--dd-fern-400)" />
          <ellipse cx="149.5" cy="160" rx="3.4" ry="1.5" transform="rotate(-10 149.5 160)" fill="var(--dd-fern-200)" />
        </g>
        <path d="M68 156 C65 134 78 116 102 114 C118 112 132 118 142 122 C158 122 174 132 174 149 C174 161 164 167 150 167 L84 167 C73 167 69 162 68 156 Z" fill="none" />

        {/* Companion pebble at lower-left boulder base */}
        <path d="M62 162 C61 153 69 149 77 150 C85 151 89 156 88 163 C87 167 80 168 73 168 C66 168 62.5 166 62 162 Z" fill="var(--dd-rock-700)" />
        <ellipse cx="72" cy="155" rx="4.2" ry="1.7" transform="rotate(-14 72 155)" fill="var(--dd-white)" opacity="0.24" stroke="none" />

        {/* Tiny T-Rex arm emerging seamlessly from torso and resting flush on boulder ridge (no stump, no gap) */}
        <ellipse cx="131" cy="128.5" rx="13.5" ry="3.2" transform="rotate(14 131 128.5)" fill="var(--dd-canopy-900)" opacity="0.22" stroke="none" />
        <path d="M107 109 C117 110 128 116 137 123 C140.5 124.5 141 128.5 137.5 130.5 C134.5 131.8 131.5 130.5 129 129 C121 124.5 113 121 105 118 Z" fill="var(--dd-rex-500)" stroke="none" />
        <path d="M111 110 C120 112 129 117 137 123 C140.5 124.5 141 128.5 137.5 130.5 C134.5 131.8 131.5 130.5 129 129 C122 125 115 121.8 109 119.5" fill="none" stroke="var(--dd-canopy-900)" strokeWidth="2.3" />
        <path d="M137.5 124.2 L144 123.5 M136 128.2 L142 130" stroke="var(--dd-canopy-900)" strokeWidth="4.2" />
        <path d="M137.5 124.2 L144 123.5 M136 128.2 L142 130" stroke="var(--dd-sand-50)" strokeWidth="1.9" />

        {/* Explorer Ranger hiding behind the right bush with animated nervous sweat drop */}
        <g className="dd-sp-ranger">
          <g transform="translate(218 132) scale(1.12)">
            <rect x="8.5" y="14" width="13.5" height="17" rx="4.5" fill="var(--dd-pack-500)" />
            <rect x="13.5" y="19" width="5" height="4" rx="1.2" fill="var(--dd-amber-400)" strokeWidth="1.6" />

            <path d="M-16 33 C-16 19 16 19 16 33 Z" fill="var(--dd-raptor-500)" />
            <polygon points="-7.5,21.5 7.5,21.5 0,31" fill="var(--dd-rex-500)" strokeWidth="1.8" />
            <circle cx="0" cy="23.2" r="2.2" fill="var(--dd-escape-700)" strokeWidth="1.5" />
            <path d="M6.5 21 L13 31" stroke="var(--dd-pack-500)" strokeWidth="2.6" />

            <circle cx="0" cy="12" r="13.5" fill="var(--dd-mood-thu)" />
            <ellipse cx="-8.5" cy="16.2" rx="2.3" ry="1.5" fill="var(--dd-rex-500)" opacity="0.3" stroke="none" />
            <ellipse cx="6.2" cy="16.2" rx="2.3" ry="1.5" fill="var(--dd-rex-500)" opacity="0.3" stroke="none" />

            <ellipse cx="-5.8" cy="12.2" rx="3.4" ry="3.7" fill="var(--dd-white)" strokeWidth="1.7" />
            <ellipse cx="2.8" cy="12.2" rx="3.4" ry="3.7" fill="var(--dd-white)" strokeWidth="1.7" />
            <g className="dd-sp-pupils" stroke="none">
              <circle cx="-7.1" cy="12.0" r="1.75" fill="var(--dd-canopy-900)" />
              <circle cx="-6.3" cy="10.9" r="0.65" fill="var(--dd-white)" />
              <circle cx="1.5" cy="12.0" r="1.75" fill="var(--dd-canopy-900)" />
              <circle cx="2.3" cy="10.9" r="0.65" fill="var(--dd-white)" />
            </g>

            <path d="M-3.5 18.8 Q-1.5 17.5 0.5 18.8" strokeWidth="1.6" />

            <g className="dd-sp-sweat">
              <path
                d="M-11.8 4.4 C-11.8 4.4 -8.8 8.4 -8.8 10.4 C-8.8 12.1 -10.1 13.4 -11.8 13.4 C-13.5 13.4 -14.8 12.1 -14.8 10.4 C-14.8 8.4 -11.8 4.4 -11.8 4.4 Z"
                fill="var(--dd-white)"
                stroke="none"
              />
              <path
                d="M-11.8 4.4 C-11.8 4.4 -8.8 8.4 -8.8 10.4 C-8.8 12.1 -10.1 13.4 -11.8 13.4 C-13.5 13.4 -14.8 12.1 -14.8 10.4 C-14.8 8.4 -11.8 4.4 -11.8 4.4 Z"
                fill="var(--dd-pack-500)"
                opacity="0.58"
                stroke="none"
              />
              <path
                d="M-11.8 4.4 C-11.8 4.4 -8.8 8.4 -8.8 10.4 C-8.8 12.1 -10.1 13.4 -11.8 13.4 C-13.5 13.4 -14.8 12.1 -14.8 10.4 C-14.8 8.4 -11.8 4.4 -11.8 4.4 Z"
                fill="none"
                stroke="var(--dd-canopy-900)"
                strokeWidth="1.5"
              />
              <ellipse cx="-12.7" cy="9.8" rx="0.85" ry="1.55" transform="rotate(-14 -12.7 9.8)" fill="var(--dd-white)" opacity="0.92" stroke="none" />
            </g>

            <path d="M-23.5 1.8 C-17 -3 17 -3 23.5 1.8 C17 5.4 -17 5.4 -23.5 1.8 Z" fill="var(--dd-medal-bronze)" />
            <path d="M-13.2 -0.2 L-10.2 -13.2 C-8.4 -16.4 -4 -13.6 0 -13.6 C4 -13.6 8.4 -16.4 10.2 -13.2 L13.2 -0.2 Z" fill="var(--dd-twig-600)" />
            <path d="M-7.2 -11.4 C-4.8 -13.4 -1.2 -12.6 2 -12.2" stroke="var(--dd-white)" strokeWidth="1.9" opacity="0.28" />
            <path d="M-6.4 -10.8 L-7.0 -5.6 M6.4 -10.8 L7.0 -5.6" stroke="var(--dd-canopy-900)" strokeWidth="1.6" opacity="0.48" />
            <path d="M-12.5 -3.8 L12.5 -3.8 L13.2 -0.2 L-13.2 -0.2 Z" fill="var(--dd-rock-700)" strokeWidth="1.8" />
          </g>
        </g>

        {/* Lush layered foreground fern-bush */}
        <g className="dd-sp-bush">
          <g transform="translate(218 162)">
            <path d="M-40 24 C-42 6 -28 -5 -12 4 L-12 24 Z" fill="var(--dd-ranger-500)" />
            <path d="M40 24 C42 7 28 -4 12 5 L12 24 Z" fill="var(--dd-ranger-500)" />
            <path d="M-16 24 C-32 16 -44 6 -50 -8 C-35 -2 -24 10 -16 24 Z" fill="var(--dd-fern-400)" />
            <path d="M18 24 C32 14 44 6 54 -4 C46 10 34 18 18 24 Z" fill="var(--dd-fern-400)" />
            <path d="M-35 24 C-35 4 -14 -3 0 2 C14 -3 35 4 35 24 Z" fill="var(--dd-fern-400)" />
            <path d="M-19 12 C-13 8 -7 9 -5 14" stroke="var(--dd-fern-200)" strokeWidth="2.4" />
            <path d="M8 13 C14 9 20 10 23 15" stroke="var(--dd-fern-200)" strokeWidth="2.4" />
            <path d="M-40 0 L-22 18 M44 8 L24 19" stroke="var(--dd-canopy-700)" strokeWidth="1.5" opacity="0.55" />
            <ellipse cx="-12.5" cy="1.2" rx="4.4" ry="3.3" fill="var(--dd-mood-thu)" strokeWidth="2" />
            <ellipse cx="11.5" cy="1.4" rx="4.4" ry="3.3" fill="var(--dd-mood-thu)" strokeWidth="2" />
          </g>
        </g>

        {/* Left foreground tropical fern fan */}
        <g className="dd-sp-fern">
          <g fill="var(--dd-ranger-500)">
            <path d="M48 186 C36 174 28 162 28 146 C42 154 48 168 48 186 Z" />
            <path d="M48 186 C56 170 66 158 80 150 C74 166 64 178 48 186 Z" />
          </g>
          <g fill="var(--dd-fern-400)">
            <path d="M48 186 C34 174 24 160 20 142 C36 150 44 166 48 186 Z" />
            <path d="M48 186 C46 168 48 150 56 134 C62 152 58 170 48 186 Z" />
            <path d="M48 186 C58 170 70 158 88 152 C80 168 66 180 48 186 Z" />
            <path d="M48 186 C62 180 78 178 94 182 C80 188 64 189 48 186 Z" />
            <path d="M48 186 C34 182 18 180 4 182 C16 188 32 189 48 186 Z" />
          </g>
          <g stroke="var(--dd-canopy-700)" strokeWidth="1.5" opacity="0.6">
            <path d="M48 184 L24 146 M48 184 L55 140 M48 184 L84 156" />
          </g>
        </g>
      </g>
    </svg>
  );
}
