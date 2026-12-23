import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import type { RoomStatePayload } from '../shared/types.ts';
import { soundFx } from '../utils/soundFx.ts';

interface CountdownViewProps {
  room: RoomStatePayload;
}

type CountdownPhase = 3 | 2 | 1 | 0;

interface PhaseConfig {
  labelTop: string;
  labelBottom: string;
  colorHex: string;
  textClass: string;
  bandBg: string;
  digit: string;
}

const PHASE_CONFIG: Record<CountdownPhase, PhaseConfig> = {
  3: {
    labelTop: 'À vos',
    labelBottom: 'marques',
    colorHex: '#38BDF8',
    textClass: 'text-sky-400',
    bandBg: 'rgba(56, 189, 248, 0.065)',
    digit: '3',
  },
  2: {
    labelTop: 'Mains sur',
    labelBottom: 'le buzzer',
    colorHex: '#FBBF24',
    textClass: 'text-amber-400',
    bandBg: 'rgba(251, 191, 36, 0.075)',
    digit: '2',
  },
  1: {
    labelTop: 'Top',
    labelBottom: 'chrono',
    colorHex: '#34D399',
    textClass: 'text-emerald-400',
    bandBg: 'rgba(52, 211, 153, 0.085)',
    digit: '1',
  },
  0: {
    labelTop: 'C’est',
    labelBottom: 'parti',
    colorHex: '#10B981',
    textClass: 'text-[#090D16]',
    bandBg: '#10B981',
    digit: 'GO',
  },
};

const DEFAULT_TITLE = 'Le Quiz — Quiz multijoueur en direct';
const TOTAL_COUNTDOWN_MS = 3000;
const GO_WINDOW_MS = 260;

function computeRemainingMs(endsAt: number | null | undefined, clockOffsetMs: number): number {
  if (!endsAt) return TOTAL_COUNTDOWN_MS;
  return Math.max(0, endsAt - (Date.now() + clockOffsetMs));
}

function phaseFromRemainingMs(remainingMs: number): CountdownPhase {
  if (remainingMs <= GO_WINDOW_MS) return 0;
  if (remainingMs <= 1000) return 1;
  if (remainingMs <= 2000) return 2;
  return 3;
}

const DIGIT_SIZE_CLASSES =
  'font-display text-[8.25rem] font-extrabold leading-none tracking-[-0.04em] tabular-nums sm:text-[11.25rem]';

const CARD_HEIGHT_CLASSES = 'h-[11.25rem] sm:h-[15rem]';

interface SplitFlapTileProps {
  current: CountdownPhase;
  previous: CountdownPhase;
  reducedMotion: boolean;
}

/**
 * Mechanical split-flap numeral card with authentic hinged 3D fold physics.
 * Static top displays current; static bottom holds previous until the lower flap lands.
 */
function SplitFlapTile({ current, previous, reducedMotion }: SplitFlapTileProps) {
  const currCfg = PHASE_CONFIG[current];
  const prevCfg = PHASE_CONFIG[previous];
  const isFlipping = current !== previous && !reducedMotion;

  return (
    <div
      className="relative w-[8.5rem] shrink-0 select-none sm:w-[11.5rem]"
      style={{ perspective: '960px' }}
    >
      {/* Matte housing shadow (pure neutral black, zero neon glow) */}
      <div
        className={`relative w-full ${CARD_HEIGHT_CLASSES} rounded-2xl bg-[#1F1F24] shadow-[0_24px_56px_rgba(0,0,0,0.6),0_2px_6px_rgba(0,0,0,0.45)]`}
      >
        {/* Top static half — shows incoming (current) digit */}
        <div className="absolute inset-x-0 top-0 h-1/2 overflow-hidden rounded-t-2xl border border-b-0 border-white/[0.09] bg-[#24242A]">
          <div
            className={`absolute inset-x-0 top-0 flex ${CARD_HEIGHT_CLASSES} items-center justify-center`}
          >
            <span className={`${DIGIT_SIZE_CLASSES} ${currCfg.textClass}`}>
              {currCfg.digit}
            </span>
          </div>
          {/* Subtle top-half inner vignette along the hinge */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-6 bg-black/20"
          />
        </div>

        {/* Bottom static half — holds outgoing (previous) digit while top flap falls */}
        <div className="absolute inset-x-0 bottom-0 h-1/2 overflow-hidden rounded-b-2xl border border-t-0 border-white/[0.07] bg-[#1C1C21]">
          <div
            className={`absolute inset-x-0 bottom-0 flex ${CARD_HEIGHT_CLASSES} items-center justify-center`}
          >
            <span
              className={`${DIGIT_SIZE_CLASSES} ${
                isFlipping ? prevCfg.textClass : currCfg.textClass
              }`}
            >
              {isFlipping ? prevCfg.digit : currCfg.digit}
            </span>
          </div>
          {/* Subtle bottom-half depth under the hinge */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-6 bg-black/28"
          />
        </div>

        {/* Animated Upper Flap (falls down 0° -> -90° showing outgoing digit) */}
        {isFlipping && (
          <motion.div
            key={`flap-top-${current}-${previous}`}
            initial={{ rotateX: 0 }}
            animate={{ rotateX: -90 }}
            transition={{ duration: 0.17, ease: [0.55, 0.055, 0.675, 0.19] }}
            style={{
              transformOrigin: '50% 100%',
              backfaceVisibility: 'hidden',
            }}
            className="absolute inset-x-0 top-0 z-20 h-1/2 overflow-hidden rounded-t-2xl border border-b-0 border-white/[0.11] bg-[#26262C] will-change-transform"
          >
            <div
              className={`absolute inset-x-0 top-0 flex ${CARD_HEIGHT_CLASSES} items-center justify-center`}
            >
              <span className={`${DIGIT_SIZE_CLASSES} ${prevCfg.textClass}`}>
                {prevCfg.digit}
              </span>
            </div>
            <motion.div
              aria-hidden="true"
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.55 }}
              transition={{ duration: 0.17, ease: 'easeIn' }}
              className="pointer-events-none absolute inset-0 bg-black"
            />
          </motion.div>
        )}

        {/* Animated Lower Flap (swings down 90° -> 0° showing incoming digit) */}
        {isFlipping && (
          <motion.div
            key={`flap-bot-${current}-${previous}`}
            initial={{ rotateX: 90 }}
            animate={{ rotateX: 0 }}
            transition={{
              delay: 0.16,
              duration: 0.28,
              ease: [0.16, 1, 0.3, 1],
            }}
            style={{
              transformOrigin: '50% 0%',
              backfaceVisibility: 'hidden',
            }}
            className="absolute inset-x-0 bottom-0 z-20 h-1/2 overflow-hidden rounded-b-2xl border border-t-0 border-white/[0.08] bg-[#1D1D22] will-change-transform"
          >
            <div
              className={`absolute inset-x-0 bottom-0 flex ${CARD_HEIGHT_CLASSES} items-center justify-center`}
            >
              <span className={`${DIGIT_SIZE_CLASSES} ${currCfg.textClass}`}>
                {currCfg.digit}
              </span>
            </div>
            <motion.div
              aria-hidden="true"
              initial={{ opacity: 0.5 }}
              animate={{ opacity: 0 }}
              transition={{ delay: 0.16, duration: 0.26, ease: 'easeOut' }}
              className="pointer-events-none absolute inset-0 bg-black"
            />
          </motion.div>
        )}

        {/* Mechanical horizontal hinge seam */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-1/2 z-30 h-[3px] -translate-y-1/2 bg-[#111114]"
        />
        {/* Side hinge notches */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -left-[3px] top-1/2 z-30 h-5 w-[6px] -translate-y-1/2 rounded-sm bg-[#111114]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-[3px] top-1/2 z-30 h-5 w-[6px] -translate-y-1/2 rounded-sm bg-[#111114]"
        />
      </div>

      {/* Tactile stacked edge underneath the split-flap board */}
      <div
        aria-hidden="true"
        className="mx-3 h-2 rounded-b-lg border border-t-0 border-white/[0.05] bg-[#17171B]"
      />
    </div>
  );
}

export function CountdownView({ room }: CountdownViewProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());

  const clockOffsetRef = useRef(room.serverTime - Date.now());
  const lastServerTimeRef = useRef(room.serverTime);
  if (lastServerTimeRef.current !== room.serverTime) {
    lastServerTimeRef.current = room.serverTime;
    clockOffsetRef.current = room.serverTime - Date.now();
  }

  const lastTickPlayedRef = useRef<number | null>(null);
  const leftBarRef = useRef<HTMLDivElement | null>(null);
  const rightBarRef = useRef<HTMLDivElement | null>(null);

  const [phaseState, setPhaseState] = useState<{
    curr: CountdownPhase;
    prev: CountdownPhase;
  }>(() => {
    const initial = phaseFromRemainingMs(
      computeRemainingMs(room.countdownEndsAt, clockOffsetRef.current),
    );
    return { curr: initial, prev: initial };
  });

  const step = phaseState.curr;

  // Preload Mixkit countdown SFX buffers as soon as the countdown screen mounts
  useEffect(() => {
    soundFx.preloadCountdownSfx();
  }, []);

  // 60/120fps rAF loop driving only the symmetric pincer progress rails via scaleX
  // while React state updates at most 4 times (3 -> 2 -> 1 -> GO).
  useEffect(() => {
    let rafId = 0;

    const tick = () => {
      const remainingMs = computeRemainingMs(room.countdownEndsAt, clockOffsetRef.current);
      const ratio = Math.max(0, Math.min(1, remainingMs / TOTAL_COUNTDOWN_MS));

      if (leftBarRef.current) {
        leftBarRef.current.style.transform = `scaleX(${ratio})`;
      }
      if (rightBarRef.current) {
        rightBarRef.current.style.transform = `scaleX(${ratio})`;
      }

      const nextStep = phaseFromRemainingMs(remainingMs);
      setPhaseState((prev) =>
        prev.curr === nextStep ? prev : { curr: nextStep, prev: prev.curr },
      );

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
    if (step > 0 && lastTickPlayedRef.current !== step) {
      lastTickPlayedRef.current = step;
      soundFx.playCountdownTick(step);
      document.title = `(${step}) La partie commence ! — Le Quiz`;

      if (
        !prefersReducedMotion &&
        typeof navigator !== 'undefined' &&
        typeof navigator.vibrate === 'function'
      ) {
        try {
          navigator.vibrate(step === 1 ? 55 : 35);
        } catch {
          // ignore vibration permission/browser blocks
        }
      }
    } else if (step === 0) {
      document.title = 'C’est parti ! — Le Quiz';
    }
  }, [step, prefersReducedMotion]);

  useEffect(() => {
    return () => {
      document.title = DEFAULT_TITLE;
    };
  }, []);

  const config = PHASE_CONFIG[step];
  const isStreamerMode = room.mode === 'streamer';
  const accentHex =
    isStreamerMode && step === 0
      ? '#772CE8'
      : isStreamerMode && step === 1
        ? '#A970FF'
        : config.colorHex;
  const connectedCount =
    room.connectedPlayersCount ?? room.players.filter((p) => p.connected).length;

  const initialRatio = Math.max(
    0,
    Math.min(1, computeRemainingMs(room.countdownEndsAt, clockOffsetRef.current) / TOTAL_COUNTDOWN_MS),
  );

  return (
    <main className="relative z-10 flex w-full flex-1 select-none flex-col items-center justify-center overflow-x-clip py-8 sm:py-12">
      {/* Full-width Editorial Broadcast Band (sweeps cleanly across the topographic backdrop) */}
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div
          key={`band-${step}`}
          aria-hidden="true"
          initial={
            prefersReducedMotion
              ? { opacity: 0 }
              : step === 0
                ? { scaleY: 0, opacity: 1 }
                : { x: '-100%', opacity: 0.9 }
          }
          animate={
            step === 0
              ? { scaleY: 1, opacity: 1 }
              : { x: '0%', opacity: 1 }
          }
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0 }}
          transition={
            step === 0
              ? { duration: 0.22, ease: [0.16, 1, 0.3, 1] }
              : { duration: 0.42, ease: [0.16, 1, 0.3, 1] }
          }
          style={{
            backgroundColor:
              step === 0
                ? isStreamerMode
                  ? '#772CE8'
                  : '#10B981'
                : isStreamerMode && step === 1
                  ? 'rgba(169, 112, 255, 0.1)'
                  : config.bandBg,
          }}
          className={`pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 will-change-transform ${
            step === 0
              ? 'h-48 sm:h-60'
              : 'h-64 -skew-y-1 border-y border-white/[0.06] sm:h-80'
          }`}
        />
      </AnimatePresence>

      {/* Quiet Editorial Top Metadata Row (zero pills) */}
      <motion.div
        initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 mb-8 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 px-4 text-xs text-zinc-400 sm:mb-10 sm:text-sm"
      >
        <span className={isStreamerMode ? 'font-semibold text-[#C49BFF]' : 'font-semibold text-zinc-200'}>
          {isStreamerMode ? `Stream · #${room.streamerChannel}` : 'Départ imminent'}
        </span>
        <span aria-hidden="true" className="text-zinc-600">·</span>
        <span className="font-mono tabular-nums">
          <strong className="font-bold text-zinc-100">{room.totalQuestions}</strong>{' '}
          question{room.totalQuestions > 1 ? 's' : ''}
        </span>
        <span aria-hidden="true" className="text-zinc-600">·</span>
        <span className="font-mono tabular-nums">
          <strong className="font-bold text-zinc-100">{connectedCount}</strong>{' '}
          {isStreamerMode
            ? `participant${connectedCount > 1 ? 's' : ''}`
            : `joueur${connectedCount > 1 ? 's' : ''}`}
        </span>
      </motion.div>

      {/* Center Stage: Split-Flap Monument + Asymmetric Editorial Caption OR Full-Bleed GO Slam */}
      <div className="relative z-10 flex w-full max-w-3xl items-center justify-center px-5">
        <AnimatePresence mode="wait" initial={false}>
          {step === 0 ? (
            <motion.div
              key="go-slam"
              initial={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { scale: 0.72, opacity: 0, y: 12 }
              }
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 1.08 }}
              transition={{ type: 'spring', stiffness: 460, damping: 24, mass: 0.7 }}
              className="flex h-[11.75rem] flex-col items-center justify-center text-center sm:h-[15.5rem]"
            >
              <span
                className={`font-display text-[6.5rem] font-extrabold leading-none tracking-[-0.04em] sm:text-[9.5rem] ${
                  isStreamerMode ? 'text-white' : 'text-[#090D16]'
                }`}
              >
                GO !
              </span>
              <span
                className={`mt-1 font-display text-lg font-bold tracking-tight sm:text-2xl ${
                  isStreamerMode ? 'text-[#E9D8FF]' : 'text-[#090D16]/85'
                }`}
              >
                C’est parti !
              </span>
            </motion.div>
          ) : (
            <motion.div
              key="flap-stage"
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 0.88, transition: { duration: 0.14 } }
              }
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col items-center gap-6 sm:flex-row sm:items-center sm:gap-10"
            >
              {/* Split-Flap Mechanical Card */}
              <motion.div
                key={`kick-${step}`}
                animate={
                  prefersReducedMotion
                    ? { y: 0, rotate: 0 }
                    : {
                        y: [0, 5, 0],
                        rotate: [step === 2 ? 1.5 : -1.5, 0],
                      }
                }
                transition={{ type: 'spring', stiffness: 420, damping: 20, mass: 0.65 }}
              >
                <SplitFlapTile
                  current={step}
                  previous={phaseState.prev}
                  reducedMotion={prefersReducedMotion}
                />
              </motion.div>

              {/* Editorial Two-Line Beat Callout */}
              <div className="flex min-w-[11rem] flex-col items-center text-center sm:items-start sm:text-left">
                <div className="flex items-center gap-3 font-mono text-[11px] font-bold tracking-[0.2em] tabular-nums text-zinc-500">
                  {[3, 2, 1].map((n) => {
                    const isCurrent = n === step;
                    const isPassed = n > step;
                    return (
                      <span
                        key={n}
                        style={isCurrent ? { color: accentHex } : undefined}
                        className={`transition-colors duration-200 ${
                          isCurrent
                            ? 'font-extrabold'
                            : isPassed
                              ? 'text-zinc-600 line-through'
                              : 'text-zinc-500'
                        }`}
                      >
                        0{n}
                      </span>
                    );
                  })}
                </div>

                <div className="relative mt-2.5 overflow-hidden sm:mt-3">
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={`callout-${step}`}
                      initial={
                        prefersReducedMotion
                          ? { opacity: 0 }
                          : { y: 24, opacity: 0 }
                      }
                      animate={{ y: 0, opacity: 1 }}
                      exit={
                        prefersReducedMotion
                          ? { opacity: 0 }
                          : { y: -20, opacity: 0 }
                      }
                      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                      className="flex flex-col leading-[0.98]"
                    >
                      <span className="font-display text-3xl font-semibold tracking-tight text-zinc-300 sm:text-5xl">
                        {config.labelTop}
                      </span>
                      <span className="font-display text-4xl font-extrabold tracking-tight text-white sm:text-6xl">
                        {config.labelBottom}
                      </span>
                    </motion.div>
                  </AnimatePresence>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Converging Symmetric Pincer Progress Rail (60/120fps scaleX toward center) */}
      <div
        aria-hidden="true"
        className="relative z-10 mt-10 flex w-full max-w-md items-center gap-0 px-6 sm:mt-14"
      >
        <div className="h-[2px] flex-1 overflow-hidden bg-white/[0.08]">
          <div
            ref={leftBarRef}
            style={{
              transform: `scaleX(${initialRatio})`,
              backgroundColor: accentHex,
            }}
            className="h-full w-full origin-right transition-colors duration-200 will-change-transform"
          />
        </div>
        <span
          style={{
            backgroundColor: accentHex,
          }}
          className="h-1.5 w-1.5 shrink-0 rotate-45 transition-colors duration-200"
        />
        <div className="h-[2px] flex-1 overflow-hidden bg-white/[0.08]">
          <div
            ref={rightBarRef}
            style={{
              transform: `scaleX(${initialRatio})`,
              backgroundColor: accentHex,
            }}
            className="h-full w-full origin-left transition-colors duration-200 will-change-transform"
          />
        </div>
      </div>
    </main>
  );
}
