import { AnimatePresence, motion } from 'motion/react';

export interface BackdropFlash {
  type: 'correct' | 'wrong';
  key: string;
}

interface TierSpec {
  rx: number;
  ry: number;
  opacity: number;
  width: number;
  accent?: boolean;
}

const STAGE_CX = 720;
const STAGE_CY = 545;

// Seven spacious amphitheater curves framed calmly around content (balanced presence, zero clutter)
const AMPHITHEATER_TIERS: TierSpec[] = [
  { rx: 380, ry: 240, opacity: 0.13, width: 1.2, accent: true },
  { rx: 505, ry: 318, opacity: 0.08, width: 1 },
  { rx: 635, ry: 400, opacity: 0.14, width: 1.25, accent: true },
  { rx: 770, ry: 485, opacity: 0.075, width: 1 },
  { rx: 910, ry: 573, opacity: 0.085, width: 1.05 },
  { rx: 1055, ry: 665, opacity: 0.068, width: 1 },
  { rx: 1205, ry: 759, opacity: 0.055, width: 1 },
];

// Subtle matte velvet / paper grain encoded as static SVG data URI (zero runtime JS loop)
const VELVET_GRAIN_DATA_URI =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180' viewBox='0 0 180 180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='180' height='180' filter='url(%23n)' opacity='1'/%3E%3C/svg%3E\")";

export function ArcadeBackdrop({
  flash,
  streamerMode = false,
}: {
  flash?: BackdropFlash | null;
  streamerMode?: boolean;
}) {
  const tierStroke = streamerMode ? '#D8CCFF' : '#CBD5E1';
  const accentStroke = streamerMode ? '#A970FF' : '#DFC180';
  const bandColor = streamerMode ? '#C4B5FD' : '#DFC180';
  const waveColor = flash?.type === 'wrong' ? '#FB7185' : '#34D399';

  return (
    <div
      className={`pointer-events-none fixed inset-0 z-0 overflow-hidden transition-colors duration-300 ${
        streamerMode ? 'bg-[#0C0916]' : 'bg-[#0A0D16]'
      }`}
      aria-hidden="true"
    >
      {/* Restrained warm zenithal spotlight + soft perimeter vignette */}
      <div
        className="absolute inset-0 transition-opacity duration-500"
        style={{
          background: streamerMode
            ? 'radial-gradient(ellipse 84% 52% at 50% -6%, rgba(145, 70, 255, 0.115) 0%, rgba(119, 44, 232, 0.03) 48%, transparent 74%), radial-gradient(ellipse 104% 94% at 50% 56%, transparent 40%, rgba(4, 3, 10, 0.58) 100%)'
            : 'radial-gradient(ellipse 82% 50% at 50% -6%, rgba(223, 193, 128, 0.095) 0%, rgba(214, 180, 108, 0.025) 48%, transparent 74%), radial-gradient(ellipse 104% 94% at 50% 56%, transparent 40%, rgba(4, 6, 12, 0.60) 100%)',
        }}
      />

      {/* Calm TV Studio amphitheater curves (no crossing aisles, gentle outer presence) */}
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <defs>
          {/* Dimmed softly behind center text, nicely visible on outer curves */}
          <radialGradient id="studio-balanced-fade" cx="50%" cy="60%" r="72%">
            <stop offset="0%" stopColor="white" stopOpacity="0.28" />
            <stop offset="44%" stopColor="white" stopOpacity="0.72" />
            <stop offset="76%" stopColor="white" stopOpacity="0.96" />
            <stop offset="100%" stopColor="white" stopOpacity="0.46" />
          </radialGradient>
          <mask id="studio-balanced-mask">
            <rect width="1440" height="900" fill="url(#studio-balanced-fade)" />
          </mask>
        </defs>

        <g mask="url(#studio-balanced-mask)">
          {/* Two whisper-subtle terraced tonal bands for sculptural depth */}
          <ellipse
            cx={STAGE_CX}
            cy={STAGE_CY}
            rx={570}
            ry={359}
            fill="none"
            stroke={bandColor}
            strokeWidth="126"
            strokeOpacity="0.015"
          />
          <ellipse
            cx={STAGE_CX}
            cy={STAGE_CY}
            rx={982}
            ry={619}
            fill="none"
            stroke={tierStroke}
            strokeWidth="140"
            strokeOpacity="0.014"
          />

          {/* Clean concentric seating tier curves */}
          {AMPHITHEATER_TIERS.map((tier, idx) => (
            <ellipse
              key={idx}
              cx={STAGE_CX}
              cy={STAGE_CY}
              rx={tier.rx}
              ry={tier.ry}
              stroke={tier.accent ? accentStroke : tierStroke}
              strokeWidth={tier.width}
              strokeOpacity={tier.opacity}
            />
          ))}

          {/* Quiet, slow ambient wave breathing gently outward along the curves */}
          {AMPHITHEATER_TIERS.map((tier, idx) => (
            <ellipse
              key={`ambient-${idx}`}
              cx={STAGE_CX}
              cy={STAGE_CY}
              rx={tier.rx}
              ry={tier.ry}
              stroke={accentStroke}
              strokeWidth={tier.accent ? 1.8 : 1.4}
              strokeOpacity={Math.max(0.11, 0.19 - idx * 0.011)}
              className="lequiz-studio-wave"
              style={{ animationDelay: `${(idx * 0.34).toFixed(2)}s` }}
            />
          ))}
        </g>
      </svg>

      {/* Matte velvet / fine paper grain to keep the canvas warm and tactile */}
      <div
        className="absolute inset-0 opacity-[0.03]"
        style={{
          backgroundImage: VELVET_GRAIN_DATA_URI,
          backgroundRepeat: 'repeat',
          backgroundSize: '180px 180px',
        }}
      />

      {/* Interactive Studio Wave travelling outward on correct / wrong answers */}
      <AnimatePresence>
        {flash && (
          <motion.div
            key={flash.key}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="absolute inset-0"
          >
            {/* Subtle stadium light wash */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={
                flash.type === 'correct'
                  ? { opacity: [0, 0.85, 0.45, 0] }
                  : { opacity: [0, 0.82, 0.25, 0.62, 0] }
              }
              transition={{
                duration: flash.type === 'correct' ? 1.05 : 0.9,
                ease: 'easeOut',
              }}
              className="absolute inset-0"
              style={{
                background:
                  flash.type === 'correct'
                    ? 'radial-gradient(ellipse 86% 66% at 50% 56%, rgba(16, 185, 129, 0.20) 0%, rgba(16, 185, 129, 0.06) 54%, transparent 86%)'
                    : 'radial-gradient(ellipse 86% 66% at 50% 56%, rgba(244, 63, 94, 0.22) 0%, rgba(225, 29, 72, 0.07) 54%, transparent 86%)',
              }}
            />

            {/* Smooth cascading ripple along the 7 amphitheater curves */}
            <svg
              className="absolute inset-0 h-full w-full"
              viewBox="0 0 1440 900"
              preserveAspectRatio="xMidYMid slice"
              fill="none"
            >
              {AMPHITHEATER_TIERS.map((tier, idx) => (
                <motion.ellipse
                  key={idx}
                  cx={STAGE_CX}
                  cy={STAGE_CY}
                  rx={tier.rx}
                  ry={tier.ry}
                  stroke={waveColor}
                  strokeWidth={tier.accent ? 2.2 : 1.7}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: [0, Math.max(0.28, 0.68 - idx * 0.055), 0] }}
                  transition={{
                    duration: 0.65,
                    delay: idx * 0.075,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                />
              ))}
            </svg>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
