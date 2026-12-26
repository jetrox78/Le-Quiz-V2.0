import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from 'motion/react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FUT_CLUB_PENALTY,
  FUT_HINT_PENALTY_PER_REVEAL,
  FUT_MIN_CORRECT_BASE_POINTS,
} from '../shared/types.ts';
import type {
  FutCardClues,
  FutCardReveal,
  FutHintRevealAck,
  FutRevealKey,
} from '../shared/types.ts';
import { isLowPowerDevice } from '../utils/perfMode.ts';
import { soundFx } from '../utils/soundFx.ts';

interface FutCardStageProps {
  questionId: string;
  clues: FutCardClues;
  reveal?: FutCardReveal;
  compact?: boolean;
  isCorrect?: boolean;
  hasAnswered?: boolean;
  onRevealHint?: (questionId: string, key: FutRevealKey) => Promise<FutHintRevealAck>;
}

interface FloatingDelta {
  id: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  label: string;
  isFree: boolean;
  cost: number;
}

const SPARK_OFFSETS = [
  { x: -18, y: -16, rot: -35 },
  { x: 18, y: -14, rot: 35 },
  { x: -16, y: 14, rot: 45 },
  { x: 16, y: 16, rot: -45 },
];

const OUTFIELD_LABELS: [string, string, string, string, string, string] = [
  'VIT',
  'TIR',
  'PAS',
  'DRI',
  'DEF',
  'PHY',
];

const GK_LABELS: [string, string, string, string, string, string] = [
  'PLO',
  'MAI',
  'JEU',
  'REF',
  'VIT',
  'POS',
];

const STAT_KEYS: FutRevealKey[] = ['s0', 's1', 's2', 's3', 's4', 's5'];

// Fuller lower bevel so both League (above Flag/Club) and Flag · Club sit comfortably inside.
const SHIELD_CLIP_PATH =
  'polygon(50% 0%, 89% 5%, 97.5% 12%, 97.5% 85.5%, 79% 94.5%, 50% 100%, 21% 94.5%, 2.5% 85.5%, 2.5% 12%, 11% 5%)';

const INNER_CLIP_PATH =
  'polygon(50% 1.1%, 88% 5.9%, 96% 12.6%, 96% 84.8%, 78.2% 93.4%, 50% 98.7%, 21.8% 93.4%, 4% 84.8%, 4% 12.6%, 12% 5.9%)';

function PlayerSilhouette({ showQuestionMark }: { showQuestionMark: boolean }) {
  return (
    <div className="relative flex h-full w-full items-end justify-center overflow-hidden">
      <svg viewBox="0 0 180 185" className="h-[92%] w-[92%] select-none" aria-hidden="true">
        <defs>
          <linearGradient id="fut-sil-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3B2809" stopOpacity="0.88" />
            <stop offset="100%" stopColor="#1D1304" stopOpacity="0.96" />
          </linearGradient>
        </defs>
        <circle cx="90" cy="54" r="31" fill="url(#fut-sil-grad)" />
        <path
          d="M28 185 C30 132, 52 100, 90 100 C128 100, 150 132, 152 185 Z"
          fill="url(#fut-sil-grad)"
        />
        <path
          d="M68 104 L90 124 L112 104"
          fill="none"
          stroke="#E7C86E"
          strokeOpacity="0.32"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      </svg>
      {showQuestionMark && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center pb-4">
          <span
            className="font-display text-[52px] font-black leading-none text-[#FFF6D6] sm:text-[60px]"
            style={{ textShadow: '0 2px 10px rgba(0,0,0,0.45)' }}
          >
            ?
          </span>
        </div>
      )}
    </div>
  );
}

function MaskedClubShield({ sizeClass }: { sizeClass: string }) {
  return (
    <div className={`flex items-center justify-center ${sizeClass}`} aria-hidden="true">
      <svg viewBox="0 0 36 40" className="h-full w-full">
        <path
          d="M18 2 L32 7 V19 C32 28.5 25.6 34.8 18 38 C10.4 34.8 4 28.5 4 19 V7 Z"
          fill="#3B2809"
          fillOpacity="0.22"
          stroke="#4A310A"
          strokeOpacity="0.65"
          strokeWidth="2"
          strokeDasharray="3.2 2.2"
          strokeLinejoin="round"
        />
        <text
          x="18"
          y="25.5"
          textAnchor="middle"
          fill="#2B1C06"
          fontSize="16"
          fontWeight="800"
          fontFamily="ui-sans-serif, system-ui, sans-serif"
        >
          ?
        </text>
      </svg>
    </div>
  );
}

export const FutCardStage = React.memo(function FutCardStage({
  questionId,
  clues,
  reveal,
  compact = false,
  isCorrect,
  hasAnswered = false,
  onRevealHint,
}: FutCardStageProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const isLowPower = useMemo(() => isLowPowerDevice(), []);
  const cardControls = useAnimationControls();
  const isRevealed = Boolean(reveal);
  const data = reveal ?? clues;
  const labels = data.isGk ? GK_LABELS : OUTFIELD_LABELS;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const scoreRef = useRef<HTMLSpanElement | null>(null);
  const deltaIdRef = useRef(0);
  const cleanupTimersRef = useRef<number[]>([]);
  const basePointsRef = useRef<number>(clues.basePoints);

  const [avatarFailed, setAvatarFailed] = useState(false);
  const [flagFailed, setFlagFailed] = useState(false);
  const [clubFailed, setClubFailed] = useState(false);

  const [revealedHints, setRevealedHints] = useState<Partial<Record<FutRevealKey, string | number>>>({});
  const [revealedClubLogoUrl, setRevealedClubLogoUrl] = useState<string | null>(null);
  const [pendingKey, setPendingKey] = useState<FutRevealKey | null>(null);
  const [serverBasePoints, setServerBasePoints] = useState<number>(clues.basePoints);
  const [serverRevealedCount, setServerRevealedCount] = useState<number>(0);
  const [floatingDeltas, setFloatingDeltas] = useState<FloatingDelta[]>([]);
  const [scoreHitKey, setScoreHitKey] = useState(0);

  useEffect(() => {
    setRevealedHints({});
    setRevealedClubLogoUrl(null);
    setPendingKey(null);
    setServerBasePoints(clues.basePoints);
    basePointsRef.current = clues.basePoints;
    setServerRevealedCount(0);
    setFloatingDeltas([]);
    setScoreHitKey(0);
  }, [questionId, clues.basePoints]);

  useEffect(() => {
    if (prefersReducedMotion) {
      cardControls.set({ opacity: 1, scale: 1, rotateX: 0, rotateY: 0, y: 0 });
      return;
    }
    cardControls.set(
      isRevealed
        ? { opacity: 0.72, scale: 0.94, rotateX: 0, rotateY: -20, y: 0 }
        : { opacity: 0, scale: 0.95, rotateX: 0, rotateY: 0, y: 10 },
    );
    void cardControls.start({
      opacity: 1,
      scale: 1,
      rotateX: 0,
      rotateY: 0,
      y: 0,
      transition: { duration: 0.42, ease: [0.16, 1, 0.3, 1] },
    });
  }, [cardControls, isRevealed, prefersReducedMotion, questionId]);

  useEffect(() => {
    return () => {
      for (const timer of cleanupTimersRef.current) {
        window.clearTimeout(timer);
      }
      cleanupTimersRef.current = [];
    };
  }, []);

  useEffect(() => {
    setAvatarFailed(false);
    setFlagFailed(false);
    setClubFailed(false);
  }, [reveal?.avatarUrl, data.nationFlagUrl, reveal?.clubLogoUrl, revealedClubLogoUrl]);

  const canRevealMore = !isRevealed && !hasAnswered && Boolean(onRevealHint);
  const atFloor = serverBasePoints <= FUT_MIN_CORRECT_BASE_POINTS;
  const penaltyTotal = Math.max(0, clues.basePoints - serverBasePoints);
  const remainingMargin = Math.max(0, serverBasePoints - FUT_MIN_CORRECT_BASE_POINTS);

  const getEffectiveCost = useCallback(
    (rawCost: number) => Math.min(rawCost, remainingMargin),
    [remainingMargin],
  );

  const spawnFloatingDelta = useCallback(
    (sourceEl: HTMLElement | null, actualCost: number) => {
      if (prefersReducedMotion || !containerRef.current) return;
      const containerRect = containerRef.current.getBoundingClientRect();
      const sourceRect = sourceEl?.getBoundingClientRect();
      const rawStartX = sourceRect
        ? sourceRect.left - containerRect.left + sourceRect.width / 2
        : containerRect.width / 2;
      const clampedStartX = Math.max(46, Math.min(Math.max(46, containerRect.width - 46), rawStartX));
      const startX = containerRect.width > 96 ? clampedStartX : rawStartX;
      const startY = sourceRect
        ? sourceRect.top - containerRect.top + sourceRect.height / 2
        : containerRect.height / 2;

      const scoreRect = scoreRef.current?.getBoundingClientRect();
      const targetX = scoreRect
        ? scoreRect.left - containerRect.left + scoreRect.width / 2
        : containerRect.width / 2;
      const targetY = scoreRect
        ? scoreRect.top - containerRect.top + scoreRect.height / 2
        : 16;

      // Tactile card tilt toward the clicked tile without remounting DOM or images
      const relX = (startX / Math.max(1, containerRect.width) - 0.5) * 2;
      const relY = (startY / Math.max(1, containerRect.height) - 0.5) * 2;
      if (isLowPower) {
        void cardControls.start({
          scale: [0.98, 1],
          transition: { duration: 0.24, ease: [0.16, 1, 0.3, 1] },
        });
      } else {
        const rx = Math.max(-5, Math.min(5, -relY * 5));
        const ry = Math.max(-6, Math.min(6, relX * 6));
        void cardControls.start({
          scale: [0.978, 1],
          rotateX: [rx, 0],
          rotateY: [ry, 0],
          transition: { duration: 0.34, ease: [0.16, 1, 0.3, 1] },
        });
      }

      const id = ++deltaIdRef.current;
      const isFree = actualCost <= 0;
      const label = isFree ? 'GRATUIT' : `−${actualCost} pt${actualCost > 1 ? 's' : ''}`;

      setFloatingDeltas((prev) => [
        ...prev.slice(-5),
        { id, startX, startY, targetX, targetY, label, isFree, cost: actualCost },
      ]);

      // Punch the score counter right as the flying label lands (after readable pop + hold + glide)
      if (!isFree) {
        const hitDelay = isLowPower ? 780 : 1000;
        const hitTimer = window.setTimeout(() => {
          setScoreHitKey((k) => k + 1);
        }, hitDelay);
        cleanupTimersRef.current.push(hitTimer);
      }

      const timer = window.setTimeout(() => {
        setFloatingDeltas((prev) => prev.filter((item) => item.id !== id));
      }, 1500);
      cleanupTimersRef.current.push(timer);
    },
    [cardControls, isLowPower, prefersReducedMotion],
  );

  const handleTileClick = useCallback(
    async (key: FutRevealKey, event?: React.MouseEvent<HTMLButtonElement>) => {
      if (!canRevealMore || !onRevealHint) return;
      if (revealedHints[key] !== undefined || pendingKey === key) return;
      const sourceEl = event?.currentTarget ?? null;
      setPendingKey(key);
      try {
        const ack = await onRevealHint(questionId, key);
        if (ack.ok && ack.key !== undefined && ack.value !== undefined) {
          const prevBasePoints = basePointsRef.current;
          setRevealedHints((prev) => {
            const next: Partial<Record<FutRevealKey, string | number>> = {
              ...prev,
              [ack.key!]: ack.value!,
            };
            if (ack.key === 'club' && ack.leagueValue !== undefined) {
              next.league = ack.leagueValue;
            }
            return next;
          });
          if (ack.key === 'club' && ack.clubLogoUrl) {
            setRevealedClubLogoUrl(ack.clubLogoUrl);
          }
          const nextCount = ack.revealedCount ?? serverRevealedCount + 1;
          setServerRevealedCount(nextCount);
          const rawCost =
            ack.key === 'club'
              ? revealedHints.league !== undefined
                ? FUT_CLUB_PENALTY
                : FUT_CLUB_PENALTY + FUT_HINT_PENALTY_PER_REVEAL
              : FUT_HINT_PENALTY_PER_REVEAL;
          const nextBasePoints =
            typeof ack.remainingBasePoints === 'number'
              ? ack.remainingBasePoints
              : Math.max(FUT_MIN_CORRECT_BASE_POINTS, prevBasePoints - rawCost);
          basePointsRef.current = nextBasePoints;
          setServerBasePoints(nextBasePoints);
          const actualCost = Math.max(0, prevBasePoints - nextBasePoints);
          spawnFloatingDelta(sourceEl, actualCost);
          soundFx.playOrderStepFocus(Math.min(5, nextCount));
        }
      } finally {
        setPendingKey((cur) => (cur === key ? null : cur));
      }
    },
    [
      canRevealMore,
      onRevealHint,
      pendingKey,
      questionId,
      revealedHints,
      serverRevealedCount,
      spawnFloatingDelta,
    ],
  );

  const cardWidth = compact ? 'w-[228px] sm:w-[254px]' : 'w-[266px] sm:w-[318px]';
  const cardHeight = compact ? 'h-[342px] sm:h-[378px]' : 'h-[396px] sm:h-[464px]';

  const isEliteReveal = isRevealed && reveal && reveal.ovr >= 87;
  const outerGradient = isEliteReveal
    ? 'linear-gradient(155deg, #FFF7D6 0%, #F0D075 22%, #C8922E 52%, #FCE6A0 78%, #8F6314 100%)'
    : 'linear-gradient(155deg, #F8ECC0 0%, #E2C067 24%, #BE8E33 54%, #EFD890 78%, #986D1E 100%)';

  const statusRing =
    isRevealed && typeof isCorrect === 'boolean'
      ? isCorrect
        ? 'drop-shadow-[0_14px_26px_rgba(0,0,0,0.52)]'
        : 'drop-shadow-[0_14px_26px_rgba(0,0,0,0.48)]'
      : 'drop-shadow-[0_16px_30px_rgba(0,0,0,0.52)]';

  const posValue = isRevealed && reveal ? reveal.pos : (revealedHints.pos as string | undefined);
  const leagueValue =
    isRevealed && reveal ? reveal.league : (revealedHints.league as string | undefined);
  const clubNameValue =
    isRevealed && reveal ? reveal.club : (revealedHints.club as string | undefined);
  const clubLogoValue =
    isRevealed && reveal ? reveal.clubLogoUrl : revealedClubLogoUrl ?? undefined;
  const isClubRevealed = clubNameValue !== undefined;

  const statCost = getEffectiveCost(FUT_HINT_PENALTY_PER_REVEAL);
  const clubRawCost =
    leagueValue !== undefined
      ? FUT_CLUB_PENALTY
      : FUT_CLUB_PENALTY + FUT_HINT_PENALTY_PER_REVEAL;
  const clubCost = getEffectiveCost(clubRawCost);

  const renderStatRow = (idx: number) => {
    const key = STAT_KEYS[idx];
    const label = labels[idx];
    const val = isRevealed && reveal ? reveal.stats[idx] : revealedHints[key];
    const isLoading = pendingKey === key;

    if (val !== undefined) {
      return (
        <motion.div
          key={key}
          initial={
            prefersReducedMotion || isRevealed
              ? false
              : { opacity: 0, rotateX: -75, scale: 0.82 }
          }
          animate={{ opacity: 1, rotateX: 0, scale: 1 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className={`relative flex items-center justify-center gap-1.5 leading-tight ${
            compact ? 'h-[22px] text-[13px] sm:text-[14px]' : 'h-[27px] text-[15px] sm:text-[17px]'
          }`}
        >
          {!prefersReducedMotion && !isRevealed && (
            <motion.span
              aria-hidden="true"
              initial={{ opacity: 0.75, scale: 0.9 }}
              animate={{ opacity: 0, scale: 1.45 }}
              transition={{ duration: 0.42, ease: 'easeOut' }}
              className="pointer-events-none absolute inset-x-1 inset-y-0 rounded-[4px] border border-[#FFF4C4]"
            />
          )}
          <span className="w-7 text-right font-mono font-extrabold tabular-nums text-[#1E1304]">
            {val}
          </span>
          <span className="w-7 text-left text-[10px] font-bold tracking-wider text-[#432C0B] sm:text-[11px]">
            {label}
          </span>
        </motion.div>
      );
    }

    return (
      <div
        key={key}
        className={`flex items-center justify-center gap-1.5 ${
          compact ? 'h-[22px]' : 'h-[27px]'
        }`}
      >
        <button
          type="button"
          onClick={(e) => void handleTileClick(key, e)}
          disabled={!canRevealMore || isLoading}
          title={
            canRevealMore
              ? `Révéler ${label} (${statCost === 0 ? 'gratuit, plancher atteint' : `−${statCost} pt`})`
              : `${label} masqué`
          }
          aria-label={`Révéler la stat ${label} (${statCost === 0 ? 'gratuit' : `-${statCost} pt`})`}
          className={`group relative flex h-[24px] w-[38px] items-center justify-center rounded-[5px] border border-dashed border-[#4A310A]/60 bg-[#3B2708]/16 font-mono text-[12px] font-extrabold tabular-nums text-[#2B1C06] transition duration-150 after:absolute after:-inset-x-2 after:-inset-y-1.5 after:content-[''] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#1E1304] ${
            canRevealMore
              ? 'cursor-pointer hover:-translate-y-px hover:border-[#2A1A05] hover:bg-[#3B2708]/30 active:translate-y-px active:scale-95'
              : 'cursor-default opacity-65'
          } ${isLoading ? 'opacity-50' : ''}`}
        >
          <span className={canRevealMore ? 'group-hover:hidden' : ''}>
            {isLoading ? '…' : '?'}
          </span>
          {canRevealMore && (
            <span className="hidden text-[10px] font-extrabold tracking-tight text-[#231503] group-hover:inline">
              {statCost === 0 ? '0' : `−${statCost}`}
            </span>
          )}
        </button>
        <span className="w-7 text-left text-[10px] font-bold tracking-wider text-[#432C0B] sm:text-[11px]">
          {label}
        </span>
      </div>
    );
  };

  return (
    <div
      ref={containerRef}
      className={`relative flex flex-col items-center ${compact ? 'mt-2' : 'mt-3 sm:mt-4'}`}
      style={{ perspective: '1000px' }}
    >
      {/* Ultra-compact 2-line points & rules header (QUESTION phase only) */}
      {!isRevealed && (
        <div className="mb-2.5 flex w-full max-w-[390px] flex-col items-center gap-0.5 text-center">
          <div className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 text-xs sm:text-sm">
            <span className="text-slate-300">À gagner :</span>
            <motion.span
              ref={scoreRef}
              key={`score-${serverBasePoints}-${scoreHitKey}`}
              initial={
                prefersReducedMotion || scoreHitKey === 0
                  ? false
                  : { scale: 1.32, y: -3, color: '#FCA5A5' }
              }
              animate={{
                scale: 1,
                y: 0,
                color: atFloor ? '#FCD34D' : penaltyTotal > 0 ? '#FBBF24' : '#6EE7B7',
              }}
              transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
              className="inline-block font-mono text-base font-extrabold tabular-nums sm:text-[18px]"
            >
              {serverBasePoints} pts
            </motion.span>
            {penaltyTotal > 0 && (
              <span className="font-mono text-[11px] font-bold tabular-nums text-rose-300 sm:text-xs">
                (−{penaltyTotal})
              </span>
            )}
            {clues.maxSpeedBonus > 0 && (
              <>
                <span aria-hidden="true" className="text-white/20">
                  ·
                </span>
                <span className="font-mono text-[11px] text-slate-400 tabular-nums sm:text-xs">
                  +{clues.maxSpeedBonus} rapidité
                </span>
              </>
            )}
          </div>

          <p className="max-w-[390px] text-[11.5px] leading-tight text-slate-300 sm:text-xs">
            {hasAnswered ? (
              'Réponse envoyée — joueur révélé juste après.'
            ) : atFloor ? (
              <>
                Plancher atteint :{' '}
                <span className="font-semibold text-amber-300">
                  tous les ? restants sont gratuits !
                </span>
              </>
            ) : isClubRevealed ? (
              <>
                Clique les <span className="font-mono font-bold text-amber-300">?</span> pour
                t’aider{' '}
                <span className="text-slate-400">
                  (<span className="font-mono tabular-nums text-slate-200">−{FUT_HINT_PENALTY_PER_REVEAL} pt</span>{' '}
                  par indice · min.{' '}
                  <span className="font-mono tabular-nums text-slate-200">
                    {FUT_MIN_CORRECT_BASE_POINTS} pts
                  </span>
                  )
                </span>
              </>
            ) : leagueValue !== undefined ? (
              <>
                <span className="font-mono font-semibold tabular-nums text-slate-200">
                  −{FUT_HINT_PENALTY_PER_REVEAL} pt
                </span>{' '}
                par indice{' '}
                <span className="text-slate-400">
                  (club{' '}
                  <span className="font-mono tabular-nums text-slate-200">
                    −{FUT_CLUB_PENALTY} pts
                  </span>{' '}
                  · min.{' '}
                  <span className="font-mono tabular-nums text-slate-200">
                    {FUT_MIN_CORRECT_BASE_POINTS} pts
                  </span>
                  )
                </span>
              </>
            ) : (
              <>
                <span className="font-mono font-semibold tabular-nums text-slate-200">
                  −{FUT_HINT_PENALTY_PER_REVEAL} pt
                </span>{' '}
                par indice{' '}
                <span className="text-slate-400">
                  (club + ligue{' '}
                  <span className="font-mono tabular-nums text-slate-200">
                    −{FUT_CLUB_PENALTY + FUT_HINT_PENALTY_PER_REVEAL} pts
                  </span>{' '}
                  · min.{' '}
                  <span className="font-mono tabular-nums text-slate-200">
                    {FUT_MIN_CORRECT_BASE_POINTS} pts
                  </span>
                  )
                </span>
              </>
            )}
          </p>
        </div>
      )}

      <motion.div
        key={isRevealed ? `reveal-${questionId}` : `clue-${questionId}`}
        initial={false}
        animate={cardControls}
        className={`relative ${cardWidth} ${cardHeight} ${statusRing}`}
      >
        {/* Outer bevelled metallic gold shield */}
        <div
          className="relative h-full w-full"
          style={{
            clipPath: SHIELD_CLIP_PATH,
            background: outerGradient,
          }}
        >
          {/* Inner brushed satin plate */}
          <div
            className="absolute inset-0 overflow-hidden"
            style={{
              clipPath: INNER_CLIP_PATH,
              backgroundImage: `
                repeating-linear-gradient(
                  125deg,
                  rgba(255, 250, 224, 0.08) 0px,
                  rgba(255, 250, 224, 0.08) 2px,
                  rgba(74, 49, 10, 0.04) 2px,
                  rgba(74, 49, 10, 0.04) 5px
                ),
                radial-gradient(ellipse at 72% 24%, rgba(255, 249, 218, 0.58) 0%, rgba(255, 244, 198, 0) 58%),
                linear-gradient(170deg, #F6E4A8 0%, #E0BE64 38%, #C4963D 72%, #A67923 100%)
              `,
            }}
          >
            {/* Subtle top crown arc */}
            <svg
              viewBox="0 0 260 40"
              className="pointer-events-none absolute top-0 left-0 right-0 w-full opacity-35"
              aria-hidden="true"
            >
              <path d="M16 32 Q130 2 244 32" fill="none" stroke="#5A3D0B" strokeWidth="1.2" />
              <path d="M32 36 Q130 10 228 36" fill="none" stroke="#FFF7D4" strokeWidth="1" />
            </svg>

            {/* One-shot diagonal metallic sheen on entrance and reveal (no perpetual loop) */}
            {!prefersReducedMotion && !isLowPower && (
              <motion.div
                key={isRevealed ? `sheen-rev-${questionId}` : `sheen-in-${questionId}`}
                initial={{ x: '-115%', opacity: 0 }}
                animate={{ x: '145%', opacity: [0, isRevealed ? 0.55 : 0.32, 0] }}
                transition={{ duration: isRevealed ? 0.78 : 0.92, delay: 0.14, ease: 'easeOut' }}
                className="pointer-events-none absolute inset-y-0 w-1/2"
                style={{
                  background:
                    'linear-gradient(105deg, transparent 0%, rgba(255,252,235,0.6) 50%, transparent 100%)',
                }}
              />
            )}

            {/* Card content layout */}
            <div
              className={`relative z-10 flex h-full flex-col text-[#271906] ${
                compact
                  ? 'px-3.5 pt-3.5 pb-5 sm:px-4 sm:pt-5 sm:pb-7'
                  : 'px-3.5 pt-4 pb-6 sm:px-5 sm:pt-6 sm:pb-8'
              }`}
            >
              {/* Top hero row: OVR + clickable Position + Silhouette/Portrait */}
              <div
                className={`relative flex w-full items-stretch ${
                  compact ? 'h-[118px] sm:h-[136px]' : 'h-[138px] sm:h-[172px]'
                }`}
              >
                <div className="z-10 flex w-[60px] shrink-0 flex-col items-center pt-1 sm:w-[74px]">
                  <span
                    className={`font-display font-black leading-none tracking-tight tabular-nums ${
                      compact ? 'text-[34px] sm:text-[40px]' : 'text-[38px] sm:text-[50px]'
                    }`}
                  >
                    {data.ovr}
                  </span>

                  {/* Position (clickable mystery tile during QUESTION) */}
                  {posValue !== undefined ? (
                    <motion.span
                      initial={
                        prefersReducedMotion || isRevealed
                          ? false
                          : { opacity: 0, rotateX: -75, scale: 0.8 }
                      }
                      animate={{ opacity: 1, rotateX: 0, scale: 1 }}
                      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                      className={`mt-1.5 font-display font-extrabold tracking-wide text-[#3D2709] ${
                        compact ? 'text-sm sm:text-base' : 'text-base sm:text-lg'
                      }`}
                    >
                      {posValue}
                    </motion.span>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => void handleTileClick('pos', e)}
                      disabled={!canRevealMore || pendingKey === 'pos'}
                      title={
                        canRevealMore
                          ? `Révéler le poste (${statCost === 0 ? 'gratuit' : `−${statCost} pt`})`
                          : 'Poste masqué'
                      }
                      aria-label={`Révéler le poste (${statCost === 0 ? 'gratuit' : `-${statCost} pt`})`}
                      className={`group relative mt-1.5 flex h-[28px] w-[50px] items-center justify-center rounded-[5px] border border-dashed border-[#4A310A]/60 bg-[#3B2708]/16 font-display text-[11px] font-black text-[#2B1C06] transition duration-150 after:absolute after:-inset-x-2 after:-inset-y-2 after:content-[''] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#1E1304] ${
                        canRevealMore
                          ? 'cursor-pointer hover:-translate-y-px hover:border-[#2A1A05] hover:bg-[#3B2708]/30 active:translate-y-px active:scale-95'
                          : 'cursor-default opacity-65'
                      }`}
                    >
                      <span className={canRevealMore ? 'group-hover:hidden' : ''}>
                        {pendingKey === 'pos' ? '…' : '?'}
                      </span>
                      {canRevealMore && (
                        <span className="hidden font-mono text-[10px] font-extrabold tabular-nums tracking-tight text-[#231503] group-hover:inline">
                          {statCost === 0 ? 'Poste' : `−${statCost}`}
                        </span>
                      )}
                    </button>
                  )}

                  <span className="mt-2 h-px w-8 bg-[#4A310A]/28" aria-hidden="true" />
                  <span className="mt-1 text-[9px] font-bold uppercase tracking-wider text-[#4A310A]/75">
                    {posValue !== undefined ? 'POSTE' : 'NOTE'}
                  </span>
                </div>

                {/* Portrait or mystery silhouette */}
                <div className="relative flex flex-1 items-end justify-center overflow-hidden">
                  {isRevealed && reveal && !avatarFailed && reveal.avatarUrl ? (
                    <img
                      src={reveal.avatarUrl}
                      alt={reveal.name}
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarFailed(true)}
                      className="h-[104%] w-auto max-w-full object-contain object-bottom drop-shadow-[0_4px_10px_rgba(32,20,4,0.3)]"
                    />
                  ) : (
                    <PlayerSilhouette showQuestionMark={!isRevealed} />
                  )}
                </div>
              </div>

              <div className="my-1.5 h-px w-full bg-[#4A310A]/28" aria-hidden="true" />

              {/* Name bar */}
              <div className="flex items-center justify-center py-0.5">
                <p
                  className={`max-w-full truncate text-center font-display font-black uppercase text-[#221504] ${
                    compact ? 'text-[15px] sm:text-base' : 'text-[17px] sm:text-[19px]'
                  } ${!isRevealed ? 'tracking-[0.25em] text-[#3B2609]/65' : 'tracking-[0.04em]'}`}
                  title={isRevealed && reveal ? reveal.name : 'Joueur mystère'}
                >
                  {isRevealed && reveal ? reveal.name : '• • •'}
                </p>
              </div>

              <div className="my-1.5 h-px w-full bg-[#4A310A]/28" aria-hidden="true" />

              {/* 6 Stats Grid (individually clickable during QUESTION) */}
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-x-2.5 px-1 py-1 sm:gap-x-3.5 sm:px-1.5">
                <div className="space-y-1">
                  {renderStatRow(0)}
                  {renderStatRow(1)}
                  {renderStatRow(2)}
                </div>

                <div className="h-16 w-px bg-[#4A310A]/28 sm:h-[74px]" aria-hidden="true" />

                <div className="space-y-1">
                  {renderStatRow(3)}
                  {renderStatRow(4)}
                  {renderStatRow(5)}
                </div>
              </div>

              <div className="my-1.5 h-px w-full bg-[#4A310A]/22" aria-hidden="true" />

              {/* League bar placed in the wide section BEFORE the lower shield bevel */}
              <div className="flex items-center justify-center px-1.5">
                {leagueValue !== undefined ? (
                  <motion.p
                    initial={
                      prefersReducedMotion || isRevealed
                        ? false
                        : { opacity: 0, rotateX: -75, scale: 0.9 }
                    }
                    animate={{ opacity: 1, rotateX: 0, scale: 1 }}
                    transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                    className={`max-w-[92%] text-center font-bold leading-[1.15] tracking-wide text-[#2D1C06] ${
                      compact ? 'text-[10px] sm:text-[11px]' : 'text-[10.5px] sm:text-[12.5px]'
                    }`}
                    title={leagueValue}
                  >
                    {leagueValue}
                  </motion.p>
                ) : (
                  <button
                    type="button"
                    onClick={(e) => void handleTileClick('league', e)}
                    disabled={!canRevealMore || pendingKey === 'league'}
                    title={
                      canRevealMore
                        ? `Révéler le championnat (${statCost === 0 ? 'gratuit' : `−${statCost} pt`})`
                        : 'Championnat masqué'
                    }
                    aria-label={`Révéler le championnat (${statCost === 0 ? 'gratuit' : `-${statCost} pt`})`}
                    className={`group relative flex h-[28px] items-center justify-center gap-1.5 rounded-[5px] border border-dashed border-[#4A310A]/60 bg-[#3B2708]/16 px-2.5 text-[10.5px] font-extrabold tracking-wide text-[#2B1C06] transition duration-150 after:absolute after:-inset-x-2 after:-inset-y-1.5 after:content-[''] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#1E1304] sm:text-[11.5px] ${
                      canRevealMore
                        ? 'cursor-pointer hover:-translate-y-px hover:border-[#2A1A05] hover:bg-[#3B2708]/30 active:translate-y-px active:scale-95'
                        : 'cursor-default opacity-65'
                    }`}
                  >
                    <span>
                      {pendingKey === 'league'
                        ? '…'
                        : '? Championnat'}
                    </span>
                    {canRevealMore && (
                      <span className="font-mono text-[10px] font-extrabold tabular-nums text-[#3D2709]/85">
                        {statCost === 0 ? '0' : `−${statCost}`}
                      </span>
                    )}
                  </button>
                )}
              </div>

              {/* Bottom icons row: Nation Flag (always visible) | Club (clickable -2 pts!) */}
              <div className="mt-auto flex items-center justify-center gap-4 pt-2 sm:gap-5">
                <div className="flex flex-col items-center gap-0.5">
                  {!flagFailed && data.nationFlagUrl ? (
                    <img
                      src={data.nationFlagUrl}
                      alt={data.nation}
                      title={data.nation}
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={() => setFlagFailed(true)}
                      className={`${
                        compact ? 'h-5 w-7' : 'h-[24px] w-[34px]'
                      } rounded-[2px] border border-[#3B2809]/35 object-cover shadow-xs`}
                    />
                  ) : (
                    <span className="max-w-[72px] truncate text-[10px] font-bold text-[#2D1D07]">
                      {data.nation}
                    </span>
                  )}
                  <span className="text-[9px] font-bold uppercase tracking-wider text-[#4A310A]/75">
                    Pays
                  </span>
                </div>

                <span className="h-7 w-px bg-[#4A310A]/28" aria-hidden="true" />

                <div className="flex flex-col items-center gap-0.5">
                  {isClubRevealed ? (
                    <motion.div
                      initial={
                        prefersReducedMotion || isRevealed
                          ? false
                          : { opacity: 0, rotateY: -90, scale: 0.78 }
                      }
                      animate={{ opacity: 1, rotateY: 0, scale: 1 }}
                      transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
                      className="flex flex-col items-center gap-0.5"
                    >
                      {!clubFailed && clubLogoValue ? (
                        <img
                          src={clubLogoValue}
                          alt={clubNameValue}
                          title={clubNameValue}
                          decoding="async"
                          referrerPolicy="no-referrer"
                          onError={() => setClubFailed(true)}
                          className={`${
                            compact ? 'h-7 w-7' : 'h-8 w-8'
                          } object-contain drop-shadow-[0_1px_2px_rgba(0,0,0,0.22)]`}
                        />
                      ) : (
                        <span className="max-w-[78px] truncate text-[10.5px] font-extrabold text-[#2D1D07]">
                          {clubNameValue}
                        </span>
                      )}
                      <span className="text-[9px] font-bold uppercase tracking-wider text-[#4A310A]/75">
                        Club
                      </span>
                    </motion.div>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => void handleTileClick('club', e)}
                      disabled={!canRevealMore || pendingKey === 'club'}
                      title={
                        canRevealMore
                          ? `Révéler le club (${clubCost === 0 ? 'gratuit, plancher atteint' : `−${clubCost} pts`})`
                          : 'Club masqué'
                      }
                      aria-label={`Révéler le club (${clubCost === 0 ? 'gratuit' : `-${clubCost} pts`})`}
                      className={`group flex min-w-[54px] flex-col items-center gap-0.5 rounded-[6px] px-2 py-1 transition duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#1E1304] ${
                        canRevealMore
                          ? 'cursor-pointer hover:-translate-y-px hover:bg-[#3B2708]/16 active:translate-y-px active:scale-95'
                          : 'cursor-default opacity-65'
                      }`}
                    >
                      <MaskedClubShield sizeClass={compact ? 'h-6 w-5' : 'h-7 w-6'} />
                      <span className="font-mono text-[9.5px] font-extrabold tabular-nums tracking-tight text-[#2B1C06]">
                        {pendingKey === 'club'
                          ? '…'
                          : canRevealMore
                            ? `Club ${clubCost === 0 ? '0' : `−${clubCost}`}`
                            : 'Club'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </motion.div>

      {/* GPU-only flying -X pt / GRATUIT chips + lightweight spark burst rendered outside clip-path */}
      {!prefersReducedMotion && (
        <div className="pointer-events-none absolute inset-0 z-30 overflow-visible" aria-hidden="true">
          <AnimatePresence>
            {floatingDeltas.map((item) => {
              const holdY = item.startY - 26;
              const endX = item.isFree ? item.startX : item.targetX;
              const endY = item.isFree ? item.startY - 72 : item.targetY;
              return (
                <React.Fragment key={item.id}>
                  {/* 4 ultra-light geometric ticks bursting from the revealed tile (desktop only) */}
                  {!isLowPower &&
                    SPARK_OFFSETS.map((spark, idx) => (
                      <motion.span
                        key={`${item.id}-s-${idx}`}
                        initial={{
                          x: item.startX,
                          y: item.startY,
                          opacity: 0.9,
                          scale: 0.7,
                          rotate: spark.rot,
                        }}
                        animate={{
                          x: item.startX + spark.x,
                          y: item.startY + spark.y,
                          opacity: 0,
                          scale: 0.15,
                        }}
                        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                        className="absolute top-0 left-0 h-[2px] w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-[1px] bg-[#FCE6A0]"
                      />
                    ))}

                  {/* 3-beat readable chip: pop up -> brief hold -> glide cleanly to score counter */}
                  <motion.div
                    initial={{
                      x: item.startX,
                      y: item.startY,
                      opacity: 0,
                      scale: 0.68,
                      rotate: -5,
                    }}
                    animate={{
                      x: [item.startX, item.startX, item.startX, endX],
                      y: [item.startY, holdY, holdY - 6, endY],
                      opacity: [0, 1, 1, 0],
                      scale: [0.68, 1.22, 1.08, 0.85],
                      rotate: [-5, 2, 0, 0],
                    }}
                    exit={{ opacity: 0 }}
                    transition={{
                      duration: isLowPower ? 1.1 : 1.32,
                      times: [0, 0.14, 0.44, 1],
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    className="absolute top-0 left-0 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap"
                  >
                    <span
                      className={`inline-block rounded-lg border px-2.5 py-1 font-mono text-[13px] font-extrabold tabular-nums tracking-tight shadow-[0_8px_18px_rgba(0,0,0,0.5)] ${
                        item.isFree
                          ? 'border-amber-300/60 bg-[#1B1508] text-amber-300'
                          : 'border-rose-400/65 bg-[#230F14] text-rose-100'
                      }`}
                    >
                      {item.label}
                    </span>
                  </motion.div>
                </React.Fragment>
              );
            })}
          </AnimatePresence>
        </div>
      )}

      {/* Clean unboxed metadata strip below card */}
      <div className="mt-2.5 flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-center text-xs text-slate-300">
        <span>{data.nation}</span>
        {leagueValue && (
          <>
            <span aria-hidden="true" className="text-slate-500">
              ·
            </span>
            <span>{leagueValue}</span>
          </>
        )}
        {clubNameValue && (
          <>
            <span aria-hidden="true" className="text-slate-500">
              ·
            </span>
            <span className="font-semibold text-amber-300">{clubNameValue}</span>
          </>
        )}
      </div>
    </div>
  );
});
