import { useReducedMotion } from 'motion/react';

interface TalkingHeadAvatarProps {
  seed: string;
  playing: boolean;
  loading?: boolean;
  error?: boolean;
  compact?: boolean;
  streamerMode?: boolean;
  onToggle?: () => void;
}

interface CharacterPalette {
  bgFrom: string;
  bgTo: string;
  shirt: string;
  shirtTrim: string;
  skin: string;
  skinShadow: string;
  hair: string;
  hairStyle: 'wave' | 'bob' | 'curly' | 'crop' | 'bun';
  glasses: boolean;
}

const CHARACTER_PALETTES: CharacterPalette[] = [
  {
    bgFrom: '#1E293B',
    bgTo: '#0F172A',
    shirt: '#F59E0B',
    shirtTrim: '#FDE68A',
    skin: '#F3C6A5',
    skinShadow: '#DCA37E',
    hair: '#1E1B4B',
    hairStyle: 'wave',
    glasses: false,
  },
  {
    bgFrom: '#172554',
    bgTo: '#0B132B',
    shirt: '#38BDF8',
    shirtTrim: '#BAE6FD',
    skin: '#C6865C',
    skinShadow: '#A2653E',
    hair: '#111827',
    hairStyle: 'curly',
    glasses: true,
  },
  {
    bgFrom: '#27203D',
    bgTo: '#130F21',
    shirt: '#FB7185',
    shirtTrim: '#FECDD3',
    skin: '#F7D5BA',
    skinShadow: '#DEB08E',
    hair: '#7C2D12',
    hairStyle: 'bob',
    glasses: false,
  },
  {
    bgFrom: '#162A2C',
    bgTo: '#0C1719',
    shirt: '#34D399',
    shirtTrim: '#A7F3D0',
    skin: '#8D5524',
    skinShadow: '#6D3E17',
    hair: '#0F172A',
    hairStyle: 'crop',
    glasses: true,
  },
  {
    bgFrom: '#262038',
    bgTo: '#12101D',
    shirt: '#A78BFA',
    shirtTrim: '#DDD6FE',
    skin: '#EAC09E',
    skinShadow: '#CE9B75',
    hair: '#3F2E21',
    hairStyle: 'bun',
    glasses: false,
  },
];

function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function TalkingHeadAvatar({
  seed,
  playing,
  loading = false,
  error = false,
  compact = false,
  streamerMode = false,
  onToggle,
}: TalkingHeadAvatarProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const palette = CHARACTER_PALETTES[hashSeed(seed) % CHARACTER_PALETTES.length];
  const accentStroke = error
    ? '#F43F5E'
    : streamerMode
      ? '#A970FF'
      : '#FBBF24';

  const isTalking = playing && !prefersReducedMotion;
  const gradId = `speaker-bg-${hashSeed(seed)}`;

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={playing ? 'Mettre la voix en pause' : 'Écouter la voix du personnage'}
      title={playing ? 'Mettre en pause' : 'Lire l’extrait vocal'}
      className={`group relative shrink-0 rounded-full transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 cursor-pointer ${
        compact ? 'h-16 w-16' : 'h-24 w-24 sm:h-28 sm:w-28'
      } ${
        streamerMode ? 'focus-visible:outline-[#A970FF]' : 'focus-visible:outline-amber-400'
      } hover:scale-[1.03] active:scale-[0.97]`}
    >
      <svg
        viewBox="0 0 120 120"
        className="h-full w-full overflow-visible drop-shadow-[0_6px_14px_rgba(0,0,0,0.48)]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={palette.bgFrom} />
            <stop offset="100%" stopColor={palette.bgTo} />
          </linearGradient>
          <clipPath id={`${gradId}-clip`}>
            <circle cx="60" cy="60" r="54" />
          </clipPath>
        </defs>

        {/* Outer comic medallion ring */}
        <circle
          cx="60"
          cy="60"
          r="56"
          fill="#090D16"
          stroke={accentStroke}
          strokeWidth={playing ? '3.5' : '2.5'}
        />

        {/* Comic halftone dots background inside portrait */}
        <g clipPath={`url(#${gradId}-clip)`}>
          <circle cx="60" cy="60" r="54" fill={`url(#${gradId})`} />
          <g fill="#FFFFFF" fillOpacity="0.06">
            <circle cx="24" cy="24" r="2" />
            <circle cx="36" cy="24" r="2" />
            <circle cx="24" cy="36" r="2" />
            <circle cx="36" cy="36" r="1.5" />
            <circle cx="84" cy="22" r="2" />
            <circle cx="96" cy="22" r="1.5" />
            <circle cx="92" cy="34" r="2" />
          </g>

          {/* Shoulders / Collar facing right */}
          <path
            d="M16 122 C20 94, 38 86, 58 86 C78 86, 94 95, 102 122 Z"
            fill={palette.shirt}
            stroke="#0F172A"
            strokeWidth="3"
          />
          <path
            d="M46 86 Q58 96 72 87"
            fill="none"
            stroke={palette.shirtTrim}
            strokeWidth="3"
            strokeLinecap="round"
          />

          {/* Head group (subtly nods/animates while speaking) */}
          <g className={isTalking ? 'lequiz-head-talk' : ''}>
            {/* Neck */}
            <rect
              x="47"
              y="72"
              width="20"
              height="18"
              rx="8"
              fill={palette.skinShadow}
              stroke="#0F172A"
              strokeWidth="2.5"
            />

            {/* Back hair layer for long/bob/bun styles */}
            {palette.hairStyle === 'bob' && (
              <path
                d="M27 52 C24 72, 28 84, 36 86 L46 72 Z"
                fill={palette.hair}
                stroke="#0F172A"
                strokeWidth="2.5"
              />
            )}
            {palette.hairStyle === 'bun' && (
              <circle
                cx="26"
                cy="34"
                r="11"
                fill={palette.hair}
                stroke="#0F172A"
                strokeWidth="2.5"
              />
            )}

            {/* Face / Head (slightly 3/4 profile facing right toward the bubble) */}
            <path
              d="M34 45 C34 27, 48 21, 64 22 C80 23, 87 35, 86 52 C85 69, 76 79, 59 79 C43 79, 34 66, 34 45 Z"
              fill={palette.skin}
              stroke="#0F172A"
              strokeWidth="3"
            />

            {/* Left Ear */}
            <circle
              cx="35"
              cy="54"
              r="6.5"
              fill={palette.skin}
              stroke="#0F172A"
              strokeWidth="2.5"
            />
            <path
              d="M33.5 52.5 Q36 54 33.5 56"
              fill="none"
              stroke={palette.skinShadow}
              strokeWidth="1.6"
              strokeLinecap="round"
            />

            {/* Hair styles */}
            {palette.hairStyle === 'wave' && (
              <path
                d="M30 49 C28 28, 43 16, 65 17 C79 18, 88 26, 86 35 C78 30, 68 30, 56 32 C45 34, 40 42, 36 51 Z"
                fill={palette.hair}
                stroke="#0F172A"
                strokeWidth="2.8"
                strokeLinejoin="round"
              />
            )}
            {palette.hairStyle === 'curly' && (
              <path
                d="M29 48 C25 36, 32 25, 42 22 C49 14, 64 14, 72 20 C82 20, 88 28, 86 36 C77 32, 65 30, 52 32 C42 34, 37 42, 35 50 Z"
                fill={palette.hair}
                stroke="#0F172A"
                strokeWidth="2.8"
                strokeLinejoin="round"
              />
            )}
            {palette.hairStyle === 'bob' && (
              <path
                d="M30 48 C30 26, 46 17, 65 18 C79 19, 87 27, 85 35 C76 30, 63 31, 51 35 C42 38, 38 44, 36 52 Z"
                fill={palette.hair}
                stroke="#0F172A"
                strokeWidth="2.8"
              />
            )}
            {palette.hairStyle === 'crop' && (
              <path
                d="M32 45 C31 27, 45 18, 64 19 C78 20, 86 27, 85 34 C76 28, 60 27, 47 32 C40 35, 37 40, 35 47 Z"
                fill={palette.hair}
                stroke="#0F172A"
                strokeWidth="2.8"
              />
            )}
            {palette.hairStyle === 'bun' && (
              <path
                d="M31 47 C30 27, 45 18, 64 19 C78 20, 86 27, 85 34 C74 30, 57 30, 45 36 C39 39, 36 44, 35 50 Z"
                fill={palette.hair}
                stroke="#0F172A"
                strokeWidth="2.8"
              />
            )}

            {/* Eyebrows */}
            <path
              d="M52 40 Q58 37.5 63 39.5"
              fill="none"
              stroke="#0F172A"
              strokeWidth="2.3"
              strokeLinecap="round"
            />
            <path
              d="M72 39.5 Q77 37.5 81 39.5"
              fill="none"
              stroke="#0F172A"
              strokeWidth="2.3"
              strokeLinecap="round"
            />

            {/* Eyes (looking slightly right toward bubble) */}
            <circle cx="58.5" cy="47.5" r="3" fill="#0F172A" />
            <circle cx="59.5" cy="46.4" r="1" fill="#FFFFFF" />
            <circle cx="76.5" cy="47.5" r="2.8" fill="#0F172A" />
            <circle cx="77.4" cy="46.4" r="0.95" fill="#FFFFFF" />

            {/* Optional Stylish Glasses */}
            {palette.glasses && (
              <g fill="none" stroke="#0F172A" strokeWidth="2.1">
                <rect x="51" y="42" width="14" height="11" rx="3.5" />
                <rect x="69.5" y="42" width="13.5" height="11" rx="3.5" />
                <line x1="65" y1="47" x2="69.5" y2="47" />
                <line x1="36" y1="47" x2="51" y2="47" />
              </g>
            )}

            {/* Nose */}
            <path
              d="M68 49 Q73 54 68 57.5"
              fill="none"
              stroke="#0F172A"
              strokeWidth="2.2"
              strokeLinecap="round"
            />

            {/* Cheek highlight */}
            <ellipse cx="52" cy="59" rx="4" ry="2.2" fill="#F43F5E" fillOpacity="0.22" />

            {/* Animated Mouth */}
            {playing ? (
              <g className={isTalking ? 'lequiz-mouth-talk' : ''}>
                <ellipse
                  cx="66.5"
                  cy="66.5"
                  rx="7.5"
                  ry="5.2"
                  fill="#7F1D1D"
                  stroke="#0F172A"
                  strokeWidth="2.2"
                />
                <path
                  d="M62 69 Q66.5 67 71 69"
                  fill="none"
                  stroke="#FB7185"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </g>
            ) : loading ? (
              <ellipse
                cx="66.5"
                cy="66.5"
                rx="4.2"
                ry="3.2"
                fill="#7F1D1D"
                stroke="#0F172A"
                strokeWidth="2.1"
              />
            ) : (
              <path
                d="M59.5 65.5 Q66.5 70.5 73 65"
                fill="none"
                stroke="#0F172A"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
            )}
          </g>
        </g>

        {/* Radiating Comic Voice Arcs on right rim when speaking */}
        {playing && (
          <g fill="none" stroke={accentStroke} strokeLinecap="round" strokeWidth="3">
            <path
              d="M107 52 Q114 60 107 68"
              className={isTalking ? 'lequiz-voice-arc-1' : ''}
            />
            <path
              d="M113 45 Q123 60 113 75"
              strokeOpacity="0.72"
              className={isTalking ? 'lequiz-voice-arc-2' : ''}
            />
          </g>
        )}
      </svg>
    </button>
  );
}
