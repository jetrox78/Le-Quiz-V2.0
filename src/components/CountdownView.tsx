import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { RoomStatePayload } from '../shared/types.ts';
import { isLowPowerDevice } from '../utils/perfMode.ts';
import { soundFx } from '../utils/soundFx.ts';

interface CountdownViewProps {
  room: RoomStatePayload;
}

const STEP_STYLES: Record<
  number,
  {
    colorHex: string;
    textClass: string;
    ringClass: string;
    label: string;
    tiltDeg: number;
  }
> = {
  3: {
    colorHex: '#38BDF8',
    textClass: 'text-sky-400',
    ringClass: 'border-sky-400/50',
    label: 'À vos marques...',
    tiltDeg: -7,
  },
  2: {
    colorHex: '#FBBF24',
    textClass: 'text-amber-400',
    ringClass: 'border-amber-400/55',
    label: 'Prêts...',
    tiltDeg: 6,
  },
  1: {
    colorHex: '#34D399',
    textClass: 'text-emerald-400',
    ringClass: 'border-emerald-400/60',
    label: 'C’est parti !',
    tiltDeg: -4,
  },
};

const DEFAULT_TITLE = 'Le Quiz — Quiz multijoueur en direct';
const RING_RADIUS = 104;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const DIAL_TICKS = Array.from({ length: 36 }, (_, idx) => {
  const angleRad = (idx * 10 * Math.PI) / 180;
  const isMajor = idx % 3 === 0;
  const rOuter = 117;
  const rInner = isMajor ? 110 : 113;
  return {
    idx,
    isMajor,
    x1: 120 + Math.cos(angleRad) * rInner,
    y1: 120 + Math.sin(angleRad) * rInner,
    x2: 120 + Math.cos(angleRad) * rOuter,
    y2: 120 + Math.sin(angleRad) * rOuter,
  };
});

const SPARK_COUNT = 8;

function computeRemainingMs(endsAt: number | null | undefined, clockOffsetMs: number): number {
  if (!endsAt) return 3000;
  return Math.max(0, endsAt - (Date.now() + clockOffsetMs));
}

function stepFromRemainingMs(remainingMs: number): number {
  return Math.max(1, Math.min(3, Math.ceil(remainingMs / 1000)));
}

export function CountdownView({ room }: CountdownViewProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [isMobilePerf] = useState(() => isLowPowerDevice());

  const clockOffsetRef = useRef(room.serverTime - Date.now());
  const lastServerTimeRef = useRef(room.serverTime);
  if (lastServerTimeRef.current !== room.serverTime) {
    lastServerTimeRef.current = room.serverTime;
    clockOffsetRef.current = room.serverTime - Date.now();
  }

  const lastStepPlayedRef = useRef<number | null>(null);
  const ringCircleRef = useRef<SVGCircleElement | null>(null);
  const needleGroupRef = useRef<SVGGElement | null>(null);

  const [currentStep, setCurrentStep] = useState<number>(() =>
    stepFromRemainingMs(computeRemainingMs(room.countdownEndsAt, clockOffsetRef.current)),
  );

  // Native 60/120fps rAF loop: drives the SVG progress ring + orbiting needle head
  // directly on DOM attributes, while React state updates only 3 times (3 -> 2 -> 1).
  useEffect(() => {
    let rafId = 0;

    const tick = () => {
      const remainingMs = computeRemainingMs(room.countdownEndsAt, clockOffsetRef.current);
      const ratio = Math.max(0, Math.min(1, remainingMs / 3000));
      const elapsedDeg = (1 - ratio) * 360;

      if (ringCircleRef.current) {
        ringCircleRef.current.style.strokeDashoffset = String(
          RING_CIRCUMFERENCE * (1 - ratio),
        );
      }
      if (needleGroupRef.current) {
        needleGroupRef.current.setAttribute('transform', `rotate(${elapsedDeg} 120 120)`);
      }

      const nextStep = stepFromRemainingMs(remainingMs);
      setCurrentStep((prev) => (prev === nextStep ? prev : nextStep));

      if (remainingMs > 0) {
        rafId = requestAnimationFrame(tick);
      }
    };

    tick();
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [room.countdownEndsAt]);

  useEffect(() => {
    if (lastStepPlayedRef.current !== currentStep) {
      lastStepPlayedRef.current = currentStep;
      soundFx.playCountdownTick(currentStep);
      document.title = `(${currentStep}) La partie commence ! — Le Quiz`;
      if (
        !prefersReducedMotion &&
        typeof navigator !== 'undefined' &&
        typeof navigator.vibrate === 'function'
      ) {
        try {
          navigator.vibrate(45);
        } catch {
          // ignore vibration permission/browser blocks
        }
      }
    }
  }, [currentStep, prefersReducedMotion]);

  useEffect(() => {
    return () => {
      document.title = DEFAULT_TITLE;
    };
  }, []);

  const style = STEP_STYLES[currentStep] ?? STEP_STYLES[1];
  const initialRemaining = computeRemainingMs(room.countdownEndsAt, clockOffsetRef.current);
  const initialRatio = Math.max(0, Math.min(1, initialRemaining / 3000));
  const initialDashOffset = RING_CIRCUMFERENCE * (1 - initialRatio);
  const initialNeedleDeg = (1 - initialRatio) * 360;

  const connectedCount =
    room.connectedPlayersCount ?? room.players.filter((p) => p.connected).length;
  const isStreamerMode = room.mode === 'streamer';

  // How many gantry lights are illuminated (3 -> 1 light, 2 -> 2 lights, 1 -> 3 lights)
  const litLightsCount = 4 - currentStep;

  const stepSparks = useMemo(() => {
    const count = isMobilePerf ? 6 : SPARK_COUNT;
    const baseOffset = (3 - currentStep) * 22;
    const radiusBase = isMobilePerf ? 96 : 132;
    return Array.from({ length: count }, (_, idx) => {
      const angleDeg = idx * (360 / count) + baseOffset;
      const rad = (angleDeg * Math.PI) / 180;
      const dist = radiusBase + (idx % 2 === 0 ? 18 : 0);
      return {
        idx,
        tx: Math.cos(rad) * dist,
        ty: Math.sin(rad) * dist,
        rot: angleDeg + 45,
        isDiamond: idx % 2 === 0,
      };
    });
  }, [currentStep, isMobilePerf]);

  // Counter-rotating mechanical aperture turns 120deg per second
  const apertureAngle = (3 - currentStep) * 120;

  return (
    <main className="relative z-10 mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-3.5 py-6 text-center sm:px-4 sm:py-10">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        className="flex flex-col items-center"
      >
        <span
          className={`font-mono text-xs font-bold uppercase tracking-[0.24em] ${
            isStreamerMode ? 'text-[#A970FF]' : 'text-slate-400'
          }`}
        >
          {isStreamerMode
            ? `Mode Streamer · #${room.streamerChannel}`
            : 'Lancement de la partie'}
        </span>

        {/* 3-Cell Game-Show Start Signal Gantry */}
        <div
          aria-hidden="true"
          className={`mt-3.5 flex items-center gap-2 rounded-lg border px-3 py-2 shadow-[0_6px_18px_rgba(0,0,0,0.45)] ${
            isStreamerMode
              ? 'border-[#9146FF]/30 bg-[#120E1E]'
              : 'border-white/[0.09] bg-[#0B101B]'
          }`}
        >
          {[1, 2, 3].map((slot) => {
            const isLit = slot <= litLightsCount;
            const slotColor =
              slot === 1 ? '#38BDF8' : slot === 2 ? '#FBBF24' : '#34D399';
            return (
              <motion.span
                key={slot}
                animate={
                  isLit && !prefersReducedMotion
                    ? { scale: [1, 1.24, 1] }
                    : { scale: 1 }
                }
                transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
                style={{
                  backgroundColor: isLit ? slotColor : 'rgba(255,255,255,0.06)',
                  borderColor: isLit ? slotColor : 'rgba(255,255,255,0.12)',
                }}
                className="h-3 w-7 rounded-sm border transition-colors duration-150 sm:h-3.5 sm:w-9"
              />
            );
          })}
        </div>

        {/* Kinetic Studio Broadcast Dial */}
        <div className="relative my-5 flex h-56 w-56 items-center justify-center sm:my-7 sm:h-76 sm:w-76">
          {/* Subtle radial backdrop pulse (no blur filter, pure compositor transform/opacity) */}
          <motion.div
            key={`glow-${currentStep}`}
            initial={{ scale: 0.86, opacity: isStreamerMode ? 0.18 : 0.42 }}
            animate={{ scale: 1.05, opacity: isStreamerMode ? 0.32 : 0.72 }}
            transition={{ duration: 0.42, ease: 'easeOut' }}
            className="pointer-events-none absolute inset-3 rounded-full will-change-transform"
            style={{
              background: `radial-gradient(circle, ${style.colorHex}29 0%, transparent 66%)`,
            }}
          />

          {/* Crisp radial confetti/spark particles on each beat */}
          {!prefersReducedMotion && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex items-center justify-center"
            >
              <AnimatePresence>
                {stepSparks.map((spark) => (
                  <motion.span
                    key={`spark-${currentStep}-${spark.idx}`}
                    initial={{ x: 0, y: 0, scale: 0.4, opacity: 1, rotate: 0 }}
                    animate={{
                      x: spark.tx,
                      y: spark.ty,
                      scale: [0.4, 1.15, 0],
                      opacity: [0, 1, 0],
                      rotate: spark.rot,
                    }}
                    exit={{ opacity: 0 }}
                    transition={{
                      duration: 0.58,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    style={{
                      backgroundColor: spark.isDiamond ? style.colorHex : '#F8FAFC',
                    }}
                    className={`absolute will-change-transform ${
                      spark.isDiamond ? 'h-2.5 w-2.5 rounded-[2px]' : 'h-2 w-2 rounded-full'
                    }`}
                  />
                ))}
              </AnimatePresence>
            </div>
          )}

          {/* Expanding shockwave ring per beat */}
          {!prefersReducedMotion && (
            <AnimatePresence initial={false}>
              <motion.span
                key={`pulse-${currentStep}`}
                initial={{ scale: 0.84, opacity: isStreamerMode ? 0.48 : 0.75 }}
                animate={{ scale: 1.24, opacity: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.68, ease: [0.16, 1, 0.3, 1] }}
                className={`pointer-events-none absolute inset-4 rounded-full border-2 will-change-transform ${style.ringClass}`}
              />
            </AnimatePresence>
          )}

          {/* Counter-rotating segmented inner mechanical ring (snaps 120deg per second) */}
          <motion.svg
            animate={{ rotate: prefersReducedMotion ? 0 : -apertureAngle }}
            transition={{ type: 'spring', stiffness: 210, damping: 20 }}
            viewBox="0 0 240 240"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full will-change-transform"
          >
            <circle
              cx="120"
              cy="120"
              r={82}
              fill="none"
              stroke={style.colorHex}
              strokeOpacity={0.28}
              strokeWidth="2.5"
              strokeDasharray="18 14 4 14"
              strokeLinecap="round"
            />
            <circle
              cx="120"
              cy="120"
              r={72}
              fill="none"
              stroke="rgba(255,255,255,0.08)"
              strokeWidth="1"
              strokeDasharray="3 7"
            />
          </motion.svg>

          {/* Outer SVG Chronometer Ring + 36 Precision Ticks + Orbiting Needle */}
          <svg
            className="absolute inset-0 h-full w-full -rotate-90"
            viewBox="0 0 240 240"
            aria-hidden="true"
          >
            {/* Calibrated outer dial bezel */}
            {DIAL_TICKS.map((t) => (
              <line
                key={t.idx}
                x1={t.x1}
                y1={t.y1}
                x2={t.x2}
                y2={t.y2}
                stroke={t.isMajor ? style.colorHex : 'rgba(255,255,255,0.22)'}
                strokeOpacity={t.isMajor ? 0.55 : 0.35}
                strokeWidth={t.isMajor ? 2 : 1.1}
                strokeLinecap="round"
              />
            ))}

            {/* Matte recessed face + track */}
            <circle
              cx="120"
              cy="120"
              r={RING_RADIUS}
              fill={isStreamerMode ? '#141022' : '#0B101B'}
              stroke={isStreamerMode ? 'rgba(145, 70, 255, 0.22)' : 'rgba(255, 255, 255, 0.08)'}
              strokeWidth="8"
            />

            {/* Animated 60/120fps arc */}
            <circle
              ref={ringCircleRef}
              cx="120"
              cy="120"
              r={RING_RADIUS}
              fill="none"
              stroke={style.colorHex}
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={RING_CIRCUMFERENCE}
              strokeDashoffset={initialDashOffset}
              style={{ transition: 'stroke 220ms ease' }}
            />

            {/* Orbiting indicator glued to the exact tip of the countdown arc */}
            <g ref={needleGroupRef} transform={`rotate(${initialNeedleDeg} 120 120)`}>
              <circle
                cx={120 + RING_RADIUS}
                cy="120"
                r="7.5"
                fill="#090C15"
                stroke={style.colorHex}
                strokeWidth="3"
              />
              <circle cx={120 + RING_RADIUS} cy="120" r="2.6" fill="#FFFFFF" />
            </g>
          </svg>

          {/* Animated Giant Digit with Punchy Elastic Beat */}
          <div className="relative h-32 w-32 overflow-hidden sm:h-40 sm:w-40">
            <AnimatePresence initial={false}>
              <motion.span
                key={currentStep}
                initial={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { scale: 1.55, opacity: 0, y: -16, rotate: style.tiltDeg }
                }
                animate={{
                  scale: 1,
                  opacity: 1,
                  y: 0,
                  rotate: 0,
                }}
                exit={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { scale: 0.62, opacity: 0, y: 18, rotate: -style.tiltDeg }
                }
                transition={{
                  type: 'spring',
                  stiffness: 380,
                  damping: 22,
                  mass: 0.8,
                }}
                className={`absolute inset-0 flex select-none items-center justify-center font-display text-[5.5rem] font-extrabold leading-none tabular-nums will-change-transform sm:text-[8.25rem] ${style.textClass}`}
              >
                {currentStep}
              </motion.span>
            </AnimatePresence>
          </div>
        </div>

        {/* Kinetic Sub-Caption */}
        <div className="relative flex h-9 w-full items-center justify-center sm:h-11">
          <AnimatePresence initial={false}>
            <motion.p
              key={`label-${currentStep}`}
              initial={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, y: 8, scale: 0.94 }
              }
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, y: -8, scale: 0.96 }
              }
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="absolute font-display text-xl font-extrabold tracking-tight text-white will-change-transform sm:text-3xl"
            >
              {style.label}
            </motion.p>
          </AnimatePresence>
        </div>

        {/* Clean Metadata Strip */}
        <p className="mt-2.5 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 font-mono text-xs tabular-nums text-slate-400 sm:mt-3 sm:text-sm">
          <span>
            <strong className="font-bold text-slate-200">{room.totalQuestions}</strong>{' '}
            question{room.totalQuestions > 1 ? 's' : ''}
          </span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>
            <strong className="font-bold text-slate-200">{connectedCount}</strong>{' '}
            {isStreamerMode
              ? `participant${connectedCount > 1 ? 's' : ''} prêt${connectedCount > 1 ? 's' : ''}`
              : `joueur${connectedCount > 1 ? 's' : ''} prêt${connectedCount > 1 ? 's' : ''}`}
          </span>
        </p>
      </motion.div>
    </main>
  );
}

