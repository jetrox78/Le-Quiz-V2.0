import { motion } from 'motion/react';
import { tierFor } from '../humographTheme.ts';

interface MoodFaceProps {
  score: number;
  size?: number;
  showSparkles?: boolean;
  className?: string;
}

/**
 * Playful, original expressive mood face that continuously morphs
 * its eyes, eyebrows, smile curve, and blush based on a 0–10 score.
 */
export function MoodFace({
  score,
  size = 84,
  showSparkles = true,
  className = '',
}: MoodFaceProps) {
  const clamped = Math.max(0, Math.min(10, score));
  const t = clamped / 10; // 0.0 -> 1.0
  const tier = tierFor(clamped);

  // Mouth curve: deeply downturned at 0, neutral line at 5, joyful wide smile at 10
  const mouthY = 63 - t * 3;
  const mouthControlY = 47 + t * 34; // 47 (sad arch) -> 64 (flat) -> 81 (big smile)
  const mouthLeftX = 34 - Math.abs(t - 0.5) * 4;
  const mouthRightX = 66 + Math.abs(t - 0.5) * 4;
  const mouthPath = `M ${mouthLeftX.toFixed(1)} ${mouthY.toFixed(1)} Q 50 ${mouthControlY.toFixed(1)} ${mouthRightX.toFixed(1)} ${mouthY.toFixed(1)}`;

  // Eyebrow angle & elevation: worried/furrowed at low score, relaxed/lifted at high score
  const browOuterY = 32 - t * 3;
  const browInnerY = 36 - t * 8; // low score = angled down inward or sad tilt

  // Eye shape: happy squinting arcs at >= 9.0, calm circles otherwise
  const isEcstatic = clamped >= 9.0;
  const isSad = clamped <= 2.5;
  const eyeScaleY = isSad ? 0.78 : 1;

  // Subtle head tilt for playfulness
  const tiltDeg = (t - 0.5) * 8;

  return (
    <motion.div
      animate={{ rotate: tiltDeg, scale: clamped >= 9.5 ? 1.05 : 1 }}
      transition={{ type: 'spring', stiffness: 320, damping: 22 }}
      className={`inline-flex items-center justify-center select-none ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 100 100" width={size} height={size} className="overflow-visible">
        {/* Outer soft ring */}
        <motion.circle
          cx="50"
          cy="50"
          r="44"
          fill={tier.softBg}
          stroke={tier.color}
          strokeWidth="2.5"
          animate={{ stroke: tier.color, fill: tier.softBg }}
          transition={{ duration: 0.22 }}
        />

        {/* Subtle cheek warmth for happy scores */}
        <motion.circle
          cx="26"
          cy="57"
          r="6.5"
          fill={tier.color}
          animate={{ opacity: t > 0.6 ? (t - 0.6) * 0.55 : 0 }}
          transition={{ duration: 0.2 }}
        />
        <motion.circle
          cx="74"
          cy="57"
          r="6.5"
          fill={tier.color}
          animate={{ opacity: t > 0.6 ? (t - 0.6) * 0.55 : 0 }}
          transition={{ duration: 0.2 }}
        />

        {/* Eyebrows */}
        <motion.path
          d={`M 26 ${browOuterY.toFixed(1)} Q 33 ${(browOuterY - 2).toFixed(1)} 40 ${browInnerY.toFixed(1)}`}
          fill="none"
          stroke={tier.color}
          strokeWidth="2.8"
          strokeLinecap="round"
          animate={{
            d: `M 26 ${browOuterY.toFixed(1)} Q 33 ${(browOuterY - 2).toFixed(1)} 40 ${browInnerY.toFixed(1)}`,
            stroke: tier.color,
            opacity: isEcstatic ? 0.45 : 0.85,
          }}
          transition={{ type: 'spring', stiffness: 300, damping: 26 }}
        />
        <motion.path
          d={`M 74 ${browOuterY.toFixed(1)} Q 67 ${(browOuterY - 2).toFixed(1)} 60 ${browInnerY.toFixed(1)}`}
          fill="none"
          stroke={tier.color}
          strokeWidth="2.8"
          strokeLinecap="round"
          animate={{
            d: `M 74 ${browOuterY.toFixed(1)} Q 67 ${(browOuterY - 2).toFixed(1)} 60 ${browInnerY.toFixed(1)}`,
            stroke: tier.color,
            opacity: isEcstatic ? 0.45 : 0.85,
          }}
          transition={{ type: 'spring', stiffness: 300, damping: 26 }}
        />

        {/* Eyes */}
        {isEcstatic ? (
          <>
            <motion.path
              d="M 29 46 Q 35 38 41 46"
              fill="none"
              stroke={tier.color}
              strokeWidth="3.4"
              strokeLinecap="round"
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.18 }}
            />
            <motion.path
              d="M 59 46 Q 65 38 71 46"
              fill="none"
              stroke={tier.color}
              strokeWidth="3.4"
              strokeLinecap="round"
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.18 }}
            />
          </>
        ) : (
          <>
            <motion.ellipse
              cx="35"
              cy="45"
              rx="4.2"
              ry={4.6 * eyeScaleY}
              fill={tier.color}
              animate={{ ry: 4.6 * eyeScaleY, fill: tier.color }}
              transition={{ type: 'spring', stiffness: 320, damping: 24 }}
            />
            <motion.ellipse
              cx="65"
              cy="45"
              rx="4.2"
              ry={4.6 * eyeScaleY}
              fill={tier.color}
              animate={{ ry: 4.6 * eyeScaleY, fill: tier.color }}
              transition={{ type: 'spring', stiffness: 320, damping: 24 }}
            />
            {/* Tiny glint inside eyes */}
            <circle cx="33.5" cy="43.5" r="1.2" fill="#0B0E14" opacity="0.55" />
            <circle cx="63.5" cy="43.5" r="1.2" fill="#0B0E14" opacity="0.55" />
          </>
        )}

        {/* Tiny tear drop on very tough days (<= 1.5) */}
        <motion.path
          d="M 70 51 Q 73 56 70 58 Q 67 56 70 51 Z"
          fill="#38BDF8"
          animate={{
            opacity: clamped <= 1.5 ? 0.85 : 0,
            y: clamped <= 1.5 ? [0, 3, 0] : 0,
          }}
          transition={{ duration: 1.8, repeat: clamped <= 1.5 ? Infinity : 0, ease: 'easeInOut' }}
        />

        {/* Expressive Mouth */}
        <motion.path
          d={mouthPath}
          fill="none"
          stroke={tier.color}
          strokeWidth="3.6"
          strokeLinecap="round"
          animate={{ d: mouthPath, stroke: tier.color }}
          transition={{ type: 'spring', stiffness: 300, damping: 24 }}
        />

        {/* Subtle sparkle stars on perfect days (9.5+) */}
        {showSparkles && clamped >= 9.5 && (
          <>
            <motion.path
              d="M 86 18 L 88 23 L 93 25 L 88 27 L 86 32 L 84 27 L 79 25 L 84 23 Z"
              fill="#38BDF8"
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: [0.85, 1.12, 0.85], opacity: 1 }}
              transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
            />
            <motion.path
              d="M 14 14 L 15.5 17.5 L 19 19 L 15.5 20.5 L 14 24 L 12.5 20.5 L 9 19 L 12.5 17.5 Z"
              fill="#F59E0B"
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: [0.8, 1.15, 0.8], opacity: 0.9 }}
              transition={{ duration: 1.9, repeat: Infinity, ease: 'easeInOut', delay: 0.3 }}
            />
          </>
        )}
      </svg>
    </motion.div>
  );
}
