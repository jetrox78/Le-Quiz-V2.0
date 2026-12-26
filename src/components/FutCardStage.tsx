import { motion, useReducedMotion } from 'motion/react';
import React, { useCallback, useEffect, useState } from 'react';
import {
  FUT_HINT_PENALTY_PER_REVEAL,
  FUT_MIN_CORRECT_BASE_POINTS,
} from '../shared/types.ts';
import type {
  FutCardClues,
  FutCardReveal,
  FutHintRevealAck,
  FutRevealKey,
} from '../shared/types.ts';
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

const SHIELD_CLIP_PATH =
  'polygon(50% 0%, 89% 5.5%, 97% 13%, 97% 84.5%, 78% 93.5%, 50% 100%, 22% 93.5%, 3% 84.5%, 3% 13%, 11% 5.5%)';

const INNER_CLIP_PATH =
  'polygon(50% 1.2%, 88% 6.4%, 95.5% 13.5%, 95.5% 83.8%, 77% 92.3%, 50% 98.5%, 23% 92.3%, 4.5% 83.8%, 4.5% 13.5%, 12% 6.4%)';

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
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center pb-5">
          <span
            className="font-display text-[56px] font-black leading-none text-[#FFF6D6] sm:text-[64px]"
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
    <div className={`flex items-center justify-center ${sizeClass}`} aria-label="Club masqué">
      <svg viewBox="0 0 36 40" className="h-full w-full" aria-hidden="true">
        <path
          d="M18 2 L32 7 V19 C32 28.5 25.6 34.8 18 38 C10.4 34.8 4 28.5 4 19 V7 Z"
          fill="#3B2809"
          fillOpacity="0.82"
          stroke="#F7E4A6"
          strokeOpacity="0.6"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <text
          x="18"
          y="25.5"
          textAnchor="middle"
          fill="#FFF3C8"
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
  const isRevealed = Boolean(reveal);
  const data = reveal ?? clues;
  const labels = data.isGk ? GK_LABELS : OUTFIELD_LABELS;

  const [avatarFailed, setAvatarFailed] = useState(false);
  const [flagFailed, setFlagFailed] = useState(false);
  const [clubFailed, setClubFailed] = useState(false);

  const [revealedHints, setRevealedHints] = useState<Partial<Record<FutRevealKey, string | number>>>({});
  const [pendingKey, setPendingKey] = useState<FutRevealKey | null>(null);
  const [serverBasePoints, setServerBasePoints] = useState<number>(clues.basePoints);
  const [serverRevealedCount, setServerRevealedCount] = useState<number>(0);

  useEffect(() => {
    setRevealedHints({});
    setPendingKey(null);
    setServerBasePoints(clues.basePoints);
    setServerRevealedCount(0);
  }, [questionId, clues.basePoints]);

  useEffect(() => {
    setAvatarFailed(false);
    setFlagFailed(false);
    setClubFailed(false);
  }, [reveal?.avatarUrl, data.nationFlagUrl, reveal?.clubLogoUrl]);

  const canRevealMore = !isRevealed && !hasAnswered && Boolean(onRevealHint);
  const atFloor = serverBasePoints <= FUT_MIN_CORRECT_BASE_POINTS;
  const penaltyTotal = Math.max(0, clues.basePoints - serverBasePoints);

  const handleTileClick = useCallback(
    async (key: FutRevealKey) => {
      if (!canRevealMore || !onRevealHint) return;
      if (revealedHints[key] !== undefined || pendingKey === key) return;
      setPendingKey(key);
      try {
        const ack = await onRevealHint(questionId, key);
        if (ack.ok && ack.key !== undefined && ack.value !== undefined) {
          setRevealedHints((prev) => ({ ...prev, [ack.key!]: ack.value! }));
          const nextCount = ack.revealedCount ?? serverRevealedCount + 1;
          setServerRevealedCount(nextCount);
          if (typeof ack.remainingBasePoints === 'number') {
            setServerBasePoints(ack.remainingBasePoints);
          } else {
            setServerBasePoints(
              Math.max(
                FUT_MIN_CORRECT_BASE_POINTS,
                clues.basePoints - nextCount * FUT_HINT_PENALTY_PER_REVEAL,
              ),
            );
          }
          soundFx.playOrderStepFocus(Math.min(5, nextCount));
        }
      } finally {
        setPendingKey((cur) => (cur === key ? null : cur));
      }
    },
    [
      canRevealMore,
      clues.basePoints,
      onRevealHint,
      pendingKey,
      questionId,
      revealedHints,
      serverRevealedCount,
    ],
  );

  const cardWidth = compact ? 'w-[228px] sm:w-[244px]' : 'w-[276px] sm:w-[308px]';
  const cardHeight = compact ? 'h-[332px] sm:h-[354px]' : 'h-[398px] sm:h-[436px]';

  const isEliteReveal = isRevealed && reveal && reveal.ovr >= 87;
  const outerGradient = isEliteReveal
    ? 'linear-gradient(155deg, #FFF7D6 0%, #F0D075 22%, #C8922E 52%, #FCE6A0 78%, #8F6314 100%)'
    : 'linear-gradient(155deg, #F8ECC0 0%, #E2C067 24%, #BE8E33 54%, #EFD890 78%, #986D1E 100%)';

  const statusRing =
    isRevealed && typeof isCorrect === 'boolean'
      ? isCorrect
        ? 'drop-shadow-[0_14px_28px_rgba(16,185,129,0.28)]'
        : 'drop-shadow-[0_14px_28px_rgba(0,0,0,0.45)]'
      : 'drop-shadow-[0_16px_32px_rgba(0,0,0,0.5)]';

  const posValue = isRevealed && reveal ? reveal.pos : (revealedHints.pos as string | undefined);
  const leagueValue =
    isRevealed && reveal ? reveal.league : (revealedHints.league as string | undefined);

  const renderStatRow = (idx: number) => {
    const key = STAT_KEYS[idx];
    const label = labels[idx];
    const val = isRevealed && reveal ? reveal.stats[idx] : revealedHints[key];
    const isLoading = pendingKey === key;

    if (val !== undefined) {
      return (
        <motion.div
          key={key}
          initial={prefersReducedMotion || isRevealed ? false : { opacity: 0.4, scale: 0.85 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className={`flex items-center justify-center gap-1.5 leading-tight ${
            compact ? 'h-[22px] text-[13px] sm:text-[14px]' : 'h-[28px] text-[15px] sm:text-[17px]'
          }`}
        >
          <span className="w-7 text-right font-display font-black tabular-nums text-[#1E1304]">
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
          compact ? 'h-[22px]' : 'h-[28px]'
        }`}
      >
        <button
          type="button"
          onClick={() => void handleTileClick(key)}
          disabled={!canRevealMore || isLoading}
          title={
            canRevealMore
              ? `Révéler ${label} (${atFloor ? 'gratuit, plancher atteint' : '-1 pt'})`
              : `${label} masqué`
          }
          aria-label={`Révéler la stat ${label}`}
          className={`group relative flex h-[24px] w-[36px] items-center justify-center rounded-[5px] border border-dashed border-[#4A310A]/55 bg-[#3B2708]/16 font-display text-[12px] font-black text-[#2B1C06] transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E1304] ${
            canRevealMore
              ? 'cursor-pointer hover:border-[#2A1A05] hover:bg-[#3B2708]/28 active:scale-95'
              : 'cursor-default opacity-65'
          } ${isLoading ? 'opacity-50' : ''}`}
        >
          <span className={canRevealMore ? 'group-hover:hidden' : ''}>
            {isLoading ? '…' : '?'}
          </span>
          {canRevealMore && (
            <span className="hidden text-[10px] font-extrabold tracking-tight text-[#231503] group-hover:inline">
              {atFloor ? '0' : '-1'}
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
      className={`flex flex-col items-center ${compact ? 'mt-2' : 'mt-3 sm:mt-4'}`}
      style={{ perspective: '1000px' }}
    >
      {/* Clear live points readout & 1-line guide (QUESTION phase only) */}
      {!isRevealed && (
        <div className="mb-3 flex w-full max-w-[360px] flex-col items-center gap-1 text-center">
          <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5 text-sm">
            <span className="text-slate-400">Gain de base</span>
            <motion.span
              key={serverBasePoints}
              initial={prefersReducedMotion ? false : { scale: 1.18, y: -2 }}
              animate={{ scale: 1, y: 0 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className={`font-display text-base font-black tabular-nums ${
                penaltyTotal > 0 ? 'text-amber-300' : 'text-emerald-300'
              }`}
            >
              {serverBasePoints} pts
            </motion.span>
            {penaltyTotal > 0 && (
              <span className="text-xs font-semibold tabular-nums text-rose-300">
                (-{penaltyTotal} pt{penaltyTotal > 1 ? 's' : ''})
              </span>
            )}
            {clues.maxSpeedBonus > 0 && (
              <>
                <span aria-hidden="true" className="text-slate-600">
                  ·
                </span>
                <span className="text-xs text-slate-400 tabular-nums">
                  +{clues.maxSpeedBonus} rapidité
                </span>
              </>
            )}
          </div>
          <p className="text-[12px] leading-snug text-slate-400">
            {hasAnswered ? (
              'Réponse enregistrée — en attente de la révélation'
            ) : atFloor ? (
              `Plancher atteint (${FUT_MIN_CORRECT_BASE_POINTS} pts min.) : les cases restantes sont gratuites`
            ) : (
              <>
                Clique sur une case{' '}
                <span className="inline-flex h-4 w-4 items-center justify-center rounded-[3px] border border-dashed border-amber-400/55 bg-amber-400/15 font-display text-[10px] font-black text-amber-200">
                  ?
                </span>{' '}
                pour la révéler (<span className="font-semibold text-amber-200">-1 pt</span> · min.{' '}
                {FUT_MIN_CORRECT_BASE_POINTS} pts)
              </>
            )}
          </p>
        </div>
      )}

      <motion.div
        initial={
          prefersReducedMotion
            ? { opacity: 1 }
            : isRevealed
              ? { opacity: 0.7, scale: 0.94, rotateY: -22 }
              : { opacity: 0, scale: 0.95, y: 10 }
        }
        animate={{ opacity: 1, scale: 1, rotateY: 0, y: 0 }}
        transition={{ duration: prefersReducedMotion ? 0 : 0.42, ease: [0.16, 1, 0.3, 1] }}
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

            {/* Diagonal metallic sheen on reveal */}
            {isRevealed && !prefersReducedMotion && (
              <motion.div
                initial={{ x: '-115%', opacity: 0 }}
                animate={{ x: '135%', opacity: [0, 0.55, 0] }}
                transition={{ duration: 0.78, delay: 0.12, ease: 'easeOut' }}
                className="pointer-events-none absolute inset-y-0 w-1/2"
                style={{
                  background:
                    'linear-gradient(105deg, transparent 0%, rgba(255,252,235,0.6) 50%, transparent 100%)',
                }}
              />
            )}

            {/* Card content layout */}
            <div className="relative z-10 flex h-full flex-col px-4 pt-5 pb-6 text-[#271906] sm:px-5 sm:pt-6 sm:pb-7">
              {/* Top hero row: OVR + clickable Position + Silhouette/Portrait */}
              <div
                className={`relative flex ${
                  compact ? 'h-[146px] sm:h-[156px]' : 'h-[170px] sm:h-[188px]'
                } w-full items-stretch`}
              >
                <div className="z-10 flex w-[66px] shrink-0 flex-col items-center pt-1 sm:w-[72px]">
                  <span
                    className={`font-display font-black leading-none tracking-tight tabular-nums ${
                      compact ? 'text-[38px] sm:text-[42px]' : 'text-[44px] sm:text-[50px]'
                    }`}
                  >
                    {data.ovr}
                  </span>

                  {/* Position (clickable mystery tile during QUESTION) */}
                  {posValue !== undefined ? (
                    <motion.span
                      initial={
                        prefersReducedMotion || isRevealed ? false : { opacity: 0.4, scale: 0.85 }
                      }
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                      className={`mt-1.5 font-display font-extrabold tracking-wide text-[#3D2709] ${
                        compact ? 'text-sm sm:text-base' : 'text-base sm:text-lg'
                      }`}
                    >
                      {posValue}
                    </motion.span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleTileClick('pos')}
                      disabled={!canRevealMore || pendingKey === 'pos'}
                      title={
                        canRevealMore
                          ? `Révéler le poste (${atFloor ? 'gratuit' : '-1 pt'})`
                          : 'Poste masqué'
                      }
                      aria-label="Révéler le poste"
                      className={`group mt-1.5 flex h-[26px] w-[48px] items-center justify-center rounded-[5px] border border-dashed border-[#4A310A]/55 bg-[#3B2708]/16 font-display text-[11px] font-black text-[#2B1C06] transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E1304] ${
                        canRevealMore
                          ? 'cursor-pointer hover:border-[#2A1A05] hover:bg-[#3B2708]/28 active:scale-95'
                          : 'cursor-default opacity-65'
                      }`}
                    >
                      <span className={canRevealMore ? 'group-hover:hidden' : ''}>
                        {pendingKey === 'pos' ? '…' : '?'}
                      </span>
                      {canRevealMore && (
                        <span className="hidden text-[10px] font-extrabold tracking-tight text-[#231503] group-hover:inline">
                          {atFloor ? 'Poste' : '-1 pt'}
                        </span>
                      )}
                    </button>
                  )}

                  <span className="mt-2 h-px w-8 bg-[#4A310A]/30" aria-hidden="true" />
                  <span className="mt-1.5 text-[10px] font-bold uppercase tracking-wider text-[#4A310A]/80">
                    {data.isWomen ? 'F' : 'H'}
                  </span>
                </div>

                {/* Portrait or mystery silhouette */}
                <div className="relative flex flex-1 items-end justify-center overflow-hidden">
                  {isRevealed && reveal && !avatarFailed && reveal.avatarUrl ? (
                    <img
                      src={reveal.avatarUrl}
                      alt={reveal.name}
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

                <div className="h-16 w-px bg-[#4A310A]/28 sm:h-[76px]" aria-hidden="true" />

                <div className="space-y-1">
                  {renderStatRow(3)}
                  {renderStatRow(4)}
                  {renderStatRow(5)}
                </div>
              </div>

              {/* Bottom row: Flag (always visible) · Club (hidden until REVEAL) · League (clickable) */}
              <div className="mt-auto flex flex-col items-center gap-1.5 pt-2">
                <div className="flex items-center justify-center gap-4">
                  <div className="flex flex-col items-center">
                    {!flagFailed && data.nationFlagUrl ? (
                      <img
                        src={data.nationFlagUrl}
                        alt={data.nation}
                        title={data.nation}
                        referrerPolicy="no-referrer"
                        onError={() => setFlagFailed(true)}
                        className={`${
                          compact ? 'h-5 w-7' : 'h-[22px] w-8'
                        } rounded-[2px] border border-[#3B2809]/30 object-cover shadow-xs`}
                      />
                    ) : (
                      <span className="text-[11px] font-bold text-[#2D1D07]">{data.nation}</span>
                    )}
                  </div>

                  <span className="h-5 w-px bg-[#4A310A]/25" aria-hidden="true" />

                  {isRevealed && reveal ? (
                    !clubFailed && reveal.clubLogoUrl ? (
                      <img
                        src={reveal.clubLogoUrl}
                        alt={reveal.club}
                        title={reveal.club}
                        referrerPolicy="no-referrer"
                        onError={() => setClubFailed(true)}
                        className={`${
                          compact ? 'h-7 w-7' : 'h-8 w-8'
                        } object-contain drop-shadow-[0_1px_2px_rgba(0,0,0,0.2)]`}
                      />
                    ) : (
                      <span className="max-w-[82px] truncate text-[11px] font-bold text-[#2D1D07]">
                        {reveal.club}
                      </span>
                    )
                  ) : (
                    <MaskedClubShield sizeClass={compact ? 'h-7 w-6' : 'h-8 w-7'} />
                  )}
                </div>

                {/* League (clickable mystery button during QUESTION) */}
                {leagueValue !== undefined ? (
                  <motion.p
                    initial={
                      prefersReducedMotion || isRevealed ? false : { opacity: 0.4, scale: 0.92 }
                    }
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    className={`max-w-[88%] truncate text-center font-bold tracking-wide text-[#332107] ${
                      compact ? 'text-[10px]' : 'text-[11px] sm:text-[12px]'
                    }`}
                    title={leagueValue}
                  >
                    {leagueValue}
                  </motion.p>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleTileClick('league')}
                    disabled={!canRevealMore || pendingKey === 'league'}
                    title={
                      canRevealMore
                        ? `Révéler le championnat (${atFloor ? 'gratuit' : '-1 pt'})`
                        : 'Championnat masqué'
                    }
                    aria-label="Révéler le championnat"
                    className={`group flex h-[24px] items-center justify-center gap-1 rounded-[5px] border border-dashed border-[#4A310A]/55 bg-[#3B2708]/16 px-2.5 text-[10px] font-extrabold tracking-wide text-[#2B1C06] transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E1304] sm:text-[11px] ${
                      canRevealMore
                        ? 'cursor-pointer hover:border-[#2A1A05] hover:bg-[#3B2708]/28 active:scale-95'
                        : 'cursor-default opacity-65'
                    }`}
                  >
                    <span>
                      {pendingKey === 'league'
                        ? '…'
                        : canRevealMore
                          ? `? Championnat${atFloor ? '' : ' (-1)'}`
                          : '? Championnat'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </motion.div>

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
        {isRevealed && reveal && (
          <>
            <span aria-hidden="true" className="text-slate-500">
              ·
            </span>
            <span className="font-semibold text-amber-300">{reveal.club}</span>
          </>
        )}
        {!isRevealed && (
          <>
            <span aria-hidden="true" className="text-slate-500">
              ·
            </span>
            <span className="text-slate-400">
              {data.isWomen ? 'Football féminin' : 'Football masculin'}
            </span>
          </>
        )}
      </div>
    </div>
  );
});
