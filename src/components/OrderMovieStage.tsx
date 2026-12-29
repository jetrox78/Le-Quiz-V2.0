import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  GripVertical,
  Star,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import type {
  MovieOrderTheme,
  OrderMusicItem,
  OrderRevealResult,
  RoomPhase,
} from '../shared/types.ts';
import { useProgressiveOrderReveal } from '../utils/useProgressiveOrderReveal.ts';
import { useSmoothSortable } from '../utils/useSmoothSortable.ts';

interface OrderMovieStageProps {
  questionId: string;
  prompt?: string;
  genreLabel?: string;
  orderCriterion?: 'streams' | 'views' | 'year' | 'rating';
  movieTheme?: MovieOrderTheme;
  items: Omit<OrderMusicItem, 'rank' | 'metricValue' | 'metricDisplay'>[];
  phase: RoomPhase;
  hasAnswered: boolean;
  streamerMode?: boolean;
  hideChoiceLive?: boolean;
  revealOrderResults?: OrderRevealResult[];
  mySubmittedOrderIds?: string[];
  onLocalDraftChange?: (questionId: string, orderedIds: string[]) => void;
  onUpdateDraft: (questionId: string, orderedIds: string[]) => void;
  onSubmitOrder: (orderedIds: string[]) => void;
}

const EASE_EDITORIAL = [0.22, 1, 0.36, 1] as const;

interface CinemaPalette {
  label: string;
  accentHex: string;
  accentText: string;
  lineColor: string;
  softWash: string;
  metricText: string;
  activeRowBg: string;
}

const CINEMA_PALETTES: Record<MovieOrderTheme, CinemaPalette> = {
  horror: {
    label: 'Horreur',
    accentHex: '#DC2626',
    accentText: 'text-red-400',
    lineColor: 'bg-red-600/80',
    softWash: 'rgba(127, 29, 29, 0.16)',
    metricText: 'text-red-300',
    activeRowBg: 'bg-red-950/20',
  },
  scifi: {
    label: 'Science-Fiction',
    accentHex: '#7DD3FC',
    accentText: 'text-sky-300',
    lineColor: 'bg-sky-300/75',
    softWash: 'rgba(14, 116, 144, 0.14)',
    metricText: 'text-sky-200',
    activeRowBg: 'bg-sky-950/20',
  },
  animation: {
    label: 'Animation',
    accentHex: '#FCD34D',
    accentText: 'text-amber-300',
    lineColor: 'bg-amber-300/75',
    softWash: 'rgba(180, 83, 9, 0.13)',
    metricText: 'text-amber-200',
    activeRowBg: 'bg-amber-950/15',
  },
  action: {
    label: 'Action',
    accentHex: '#FB923C',
    accentText: 'text-orange-300',
    lineColor: 'bg-orange-400/80',
    softWash: 'rgba(154, 52, 18, 0.14)',
    metricText: 'text-orange-200',
    activeRowBg: 'bg-orange-950/18',
  },
  comedy: {
    label: 'Comédie',
    accentHex: '#6EE7B7',
    accentText: 'text-emerald-300',
    lineColor: 'bg-emerald-300/75',
    softWash: 'rgba(6, 95, 70, 0.13)',
    metricText: 'text-emerald-200',
    activeRowBg: 'bg-emerald-950/15',
  },
  classic: {
    label: 'Classique',
    accentHex: '#E5C687',
    accentText: 'text-[#E5C687]',
    lineColor: 'bg-[#E5C687]/75',
    softWash: 'rgba(161, 128, 70, 0.12)',
    metricText: 'text-[#F0DCAC]',
    activeRowBg: 'bg-white/[0.035]',
  },
};

function buildExampleSequence(count: number): { compact: string; spaced: string } {
  const sample = count === 5 ? [3, 1, 5, 2, 4] : Array.from({ length: count }, (_, i) => count - i);
  return { compact: sample.join(''), spaced: sample.join(' ') };
}

/** Minimalist ink-like crimson droplets used tastefully on Horror reveals. */
function MinimalHorrorInk({
  seed,
  reducedMotion,
}: {
  seed: number;
  reducedMotion: boolean;
}) {
  const spots = [
    { cx: 14, cy: 18, r: 9 },
    { cx: 30, cy: 12, r: 4 },
    { cx: 24, cy: 29, r: 3.5 },
    { cx: 42, cy: 23, r: 2.2 },
  ];
  const offset = (seed % 3) * 4;

  return (
    <motion.svg
      viewBox="0 0 60 40"
      fill="none"
      aria-hidden="true"
      initial={reducedMotion ? { opacity: 0.45 } : { opacity: 0, scale: 0.4 }}
      animate={{ opacity: 0.45, scale: 1 }}
      transition={
        reducedMotion
          ? { duration: 0 }
          : { duration: 0.32, ease: EASE_EDITORIAL }
      }
      className="pointer-events-none absolute right-2 top-1/2 h-11 w-16 -translate-y-1/2 select-none"
    >
      {spots.map((s, i) => (
        <circle
          key={i}
          cx={s.cx + offset * (i === 0 ? 0.5 : -0.4)}
          cy={s.cy}
          r={s.r}
          fill="#991B1B"
        />
      ))}
      <motion.rect
        x={12 + offset * 0.5}
        y="22"
        width="2.4"
        rx="1.2"
        fill="#7F1D1D"
        initial={reducedMotion ? { height: 11 } : { height: 0 }}
        animate={{ height: 13 }}
        transition={{ duration: 0.7, delay: 0.1, ease: 'easeOut' }}
      />
    </motion.svg>
  );
}

/** Quiet 5-star Letterboxd rating row. */
function RatingDots({ value }: { value: number }) {
  const filled = Math.max(0, Math.min(5, Math.round(value)));
  return (
    <span className="inline-flex items-center gap-0.5" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={`h-2.5 w-2.5 ${
            n <= filled
              ? 'fill-emerald-400/90 text-emerald-400/90'
              : 'fill-white/[0.08] text-white/[0.14]'
          }`}
        />
      ))}
    </span>
  );
}

export const OrderMovieStage = memo(function OrderMovieStage({
  questionId,
  prompt,
  genreLabel,
  orderCriterion = 'year',
  movieTheme = 'classic',
  items,
  phase,
  hasAnswered,
  streamerMode = false,
  revealOrderResults,
  mySubmittedOrderIds,
  onLocalDraftChange,
  onUpdateDraft,
  onSubmitOrder,
}: OrderMovieStageProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const palette = CINEMA_PALETTES[movieTheme] ?? CINEMA_PALETTES.classic;
  const isHorror = movieTheme === 'horror';
  const isScifi = movieTheme === 'scifi';
  const isAction = movieTheme === 'action';
  const isAnimation = movieTheme === 'animation';
  const isComedy = movieTheme === 'comedy';
  const isClassic = movieTheme === 'classic';
  const isRatingMode = orderCriterion === 'rating';

  const [isCoarsePointer] = useState(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches,
  );
  const [orderedIds, setOrderedIds] = useState<string[]>(() => items.map((item) => item.id));
  const [hasInteracted, setHasInteracted] = useState(false);
  const draftTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingFlushRef = useRef<{ questionId: string; orderedIds: string[] } | null>(null);

  const itemById = useMemo(
    () => new Map(items.map((item) => [item.id, item])),
    [items],
  );

  const originalNumberById = useMemo(() => {
    const map = new Map<string, number>();
    items.forEach((item, idx) => map.set(item.id, idx + 1));
    return map;
  }, [items]);

  const exampleSeq = useMemo(() => buildExampleSequence(items.length), [items.length]);

  const comparedOrder = useMemo(() => {
    if (!revealOrderResults || revealOrderResults.length === 0) return undefined;
    if (mySubmittedOrderIds && mySubmittedOrderIds.length === revealOrderResults.length) {
      return mySubmittedOrderIds;
    }
    return hasInteracted ? orderedIds : undefined;
  }, [revealOrderResults, mySubmittedOrderIds, hasInteracted, orderedIds]);

  const { revealedCount, activeIndex, liveCorrectCount, isComplete, skipReveal } =
    useProgressiveOrderReveal({
      enabled: phase === 'REVEAL' && Boolean(revealOrderResults && revealOrderResults.length > 0),
      questionId,
      revealOrderResults,
      comparedOrder,
      prefersReducedMotion,
    });

  useEffect(() => {
    setOrderedIds(items.map((item) => item.id));
    setHasInteracted(false);
    pendingFlushRef.current = null;
    if (draftTimerRef.current) {
      clearTimeout(draftTimerRef.current);
      draftTimerRef.current = null;
    }
  }, [questionId]);

  useEffect(() => {
    return () => {
      if (draftTimerRef.current) {
        clearTimeout(draftTimerRef.current);
        draftTimerRef.current = null;
      }
      if (pendingFlushRef.current) {
        const pending = pendingFlushRef.current;
        pendingFlushRef.current = null;
        onUpdateDraft(pending.questionId, pending.orderedIds);
      }
    };
  }, [onUpdateDraft]);

  const queueDraftSync = (nextIds: string[], immediate = false) => {
    onLocalDraftChange?.(questionId, nextIds);
    if (draftTimerRef.current) {
      clearTimeout(draftTimerRef.current);
      draftTimerRef.current = null;
    }
    if (immediate) {
      pendingFlushRef.current = null;
      onUpdateDraft(questionId, nextIds);
      return;
    }
    pendingFlushRef.current = { questionId, orderedIds: nextIds };
    draftTimerRef.current = setTimeout(() => {
      pendingFlushRef.current = null;
      onUpdateDraft(questionId, nextIds);
    }, 350);
  };

  const handleReorder = (nextIds: string[]) => {
    if (phase !== 'QUESTION' || hasAnswered) return;
    setOrderedIds(nextIds);
    const shouldSyncImmediately = !hasInteracted;
    setHasInteracted(true);
    queueDraftSync(nextIds, shouldSyncImmediately);
  };

  const canDrag = phase === 'QUESTION' && !hasAnswered;

  const { draggingId, setItemRef, getHandleProps, getRowProps, prepareMoveFlip } =
    useSmoothSortable({
      ids: orderedIds,
      disabled: !canDrag,
      resetKey: questionId,
      reducedMotion: prefersReducedMotion,
      onReorder: handleReorder,
    });

  const moveByOffset = (index: number, delta: number) => {
    if (!canDrag) return;
    const target = index + delta;
    if (target < 0 || target >= orderedIds.length) return;
    prepareMoveFlip();
    const copy = [...orderedIds];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    handleReorder(copy);
  };

  const handleConfirm = () => {
    if (!canDrag) return;
    queueDraftSync(orderedIds, true);
    onSubmitOrder(orderedIds);
  };

  const isRevealPhase =
    phase === 'REVEAL' && Boolean(revealOrderResults && revealOrderResults.length > 0);

  const revealByPos = useMemo(() => {
    if (!revealOrderResults) return [];
    return [...revealOrderResults].sort((a, b) => a.correctPosition - b.correctPosition);
  }, [revealOrderResults]);

  const revealById = useMemo(() => {
    const map = new Map<string, OrderRevealResult>();
    for (const entry of revealByPos) {
      map.set(entry.id, entry);
    }
    return map;
  }, [revealByPos]);

  const userIndexById = useMemo(() => {
    const map = new Map<string, number>();
    if (!comparedOrder) return map;
    comparedOrder.forEach((id, idx) => map.set(id, idx));
    return map;
  }, [comparedOrder]);

  const metricBounds = useMemo(() => {
    const vals = revealByPos
      .map((r) => (typeof r.metricValue === 'number' ? r.metricValue : Number.NaN))
      .filter((v) => Number.isFinite(v));
    if (vals.length === 0) return { min: 0, max: 1 };
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    return { min, max: max === min ? min + 1 : max };
  }, [revealByPos]);

  const getMetricRatio = (entry: OrderRevealResult): number => {
    if (typeof entry.metricValue !== 'number' || !Number.isFinite(entry.metricValue)) {
      return 0.5;
    }
    if (isRatingMode) {
      return Math.max(0.1, Math.min(1, entry.metricValue / 5));
    }
    const span = metricBounds.max - metricBounds.min;
    return Math.max(0.12, Math.min(1, 0.12 + ((entry.metricValue - metricBounds.min) / span) * 0.88));
  };

  const directionHint = useMemo(() => {
    const p = (prompt ?? '').toLowerCase();
    if (isRatingMode) return 'De la meilleure à la moins bonne note';
    if (p.includes('plus récent au plus ancien') || p.includes('plus récente à la plus ancienne')) {
      return 'Du plus récent au plus ancien';
    }
    return 'Du plus ancien au plus récent';
  }, [isRatingMode, prompt]);

  const hasComparison =
    isRevealPhase && Boolean(comparedOrder && comparedOrder.length === revealByPos.length);

  const revealInitial = () => {
    if (prefersReducedMotion) return { opacity: 1 };
    if (isHorror) return { opacity: 0, x: -6 };
    if (isScifi) return { opacity: 0, x: 10 };
    if (isAction) return { opacity: 0, x: 18 };
    if (isAnimation || isComedy) return { opacity: 0, y: 10, scale: 0.98 };
    return { opacity: 0, clipPath: 'inset(0 18% 0 18%)' };
  };

  const revealAnimate = isHorror
    ? { opacity: 1, x: [0, -2.5, 2, 0] }
    : { opacity: 1, x: 0, y: 0, scale: 1, clipPath: 'inset(0 0% 0 0%)' };

  return (
    <div
      className={`relative mx-auto mt-4 w-full ${
        hasComparison ? 'max-w-[900px]' : 'max-w-[700px]'
      }`}
    >
      {/* Whisper-quiet ambient genre wash behind the editorial list */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-x-6 -inset-y-4 rounded-3xl opacity-75"
        style={{
          background: `radial-gradient(60% 55% at 50% 0%, ${palette.softWash} 0%, transparent 72%)`,
        }}
      />

      <div className="relative">
        {/* ==================== MINIMALIST EDITORIAL HEADER ==================== */}
        <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3">
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <span
              className={`font-display text-xs font-bold tracking-[0.14em] uppercase ${palette.accentText}`}
            >
              {genreLabel || palette.label}
            </span>
            <span aria-hidden="true" className="text-white/20">·</span>
            <span className="text-xs text-slate-400">
              {directionHint}
            </span>
          </div>

          <div className="flex items-center gap-3">
            {isRevealPhase && !isComplete && (
              <button
                type="button"
                onClick={skipReveal}
                className="text-xs font-medium text-slate-400 transition-colors hover:text-white cursor-pointer whitespace-nowrap"
              >
                Tout révéler
              </button>
            )}
            {isRevealPhase && isComplete && hasComparison && (
              <span
                className={`font-mono text-xs font-semibold tabular-nums ${
                  liveCorrectCount === revealByPos.length
                    ? 'text-emerald-300'
                    : liveCorrectCount === 0
                      ? 'text-red-300'
                      : 'text-white'
                }`}
              >
                {liveCorrectCount} / {revealByPos.length}
              </span>
            )}
          </div>
        </div>

        {/* Single thin sweeping curtain rule */}
        <div className="relative h-px w-full bg-white/[0.12]">
          <motion.span
            aria-hidden="true"
            initial={prefersReducedMotion ? { scaleX: 1 } : { scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 0.55, ease: EASE_EDITORIAL }}
            className={`block h-full w-full ${
              isClassic ? 'origin-center' : 'origin-left'
            } ${palette.lineColor}`}
          />
        </div>

        {/* ==================== BODY ==================== */}
        {isRevealPhase ? (
          hasComparison ? (
            /* ===== SIDE-BY-SIDE EDITORIAL COMPARISON (TA RÉPONSE vs BONNE RÉPONSE) ===== */
            <div className="mt-4">
              {/* Desktop Column Headings */}
              <div className="hidden grid-cols-2 gap-10 pb-2 text-[11px] font-medium tracking-wide text-slate-500 uppercase md:grid">
                <span>Ta réponse</span>
                <span className={palette.accentText}>Bonne réponse</span>
              </div>

              <div className="divide-y divide-white/[0.08] border-t border-white/[0.08]">
                {revealByPos.map((correctEntry, idx) => {
                  const isRevealed = idx < revealedCount;
                  const isActive = idx === activeIndex && !isComplete;
                  const userIdAtPos = comparedOrder?.[idx];
                  const userItem = userIdAtPos ? itemById.get(userIdAtPos) : undefined;
                  const userFilmReveal = userIdAtPos ? revealById.get(userIdAtPos) : undefined;
                  const isMatch = userIdAtPos === correctEntry.id;
                  const actualRankOfUserPick = userFilmReveal?.correctPosition;
                  const userPlacedCorrectAt = userIndexById.get(correctEntry.id);
                  const origNum = originalNumberById.get(correctEntry.id) ?? idx + 1;
                  const metricRatio = getMetricRatio(correctEntry);

                  return (
                    <div
                      key={correctEntry.id}
                      className="grid grid-cols-1 md:grid-cols-2 md:gap-10"
                    >
                      {/* LEFT: TA RÉPONSE (desktop) */}
                      <div className="relative hidden items-center justify-between gap-3 py-3.5 md:flex">
                        {isHorror && isRevealed && !isMatch && (
                          <MinimalHorrorInk seed={idx} reducedMotion={prefersReducedMotion} />
                        )}

                        <div className="relative z-10 flex min-w-0 items-baseline gap-4">
                          <span
                            className={`w-5 shrink-0 text-right font-mono text-sm tabular-nums ${
                              !isRevealed
                                ? 'text-slate-600'
                                : isMatch
                                  ? 'font-semibold text-emerald-400'
                                  : 'text-red-400'
                            }`}
                          >
                            {idx + 1}
                          </span>
                          <div className="min-w-0">
                            <p
                              className={`truncate font-display text-[15px] font-semibold ${
                                !isRevealed
                                  ? 'text-slate-400'
                                  : isMatch
                                    ? 'text-white'
                                    : 'text-slate-300 line-through decoration-red-500/50'
                              }`}
                            >
                              {userItem?.title ?? userFilmReveal?.title ?? '—'}
                            </p>
                            {isRevealed ? (
                              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                                {userFilmReveal && (
                                  <span className="font-mono tabular-nums text-slate-400">
                                    {userFilmReveal.metricDisplay || userFilmReveal.metricValue}
                                  </span>
                                )}
                                {!isMatch && typeof actualRankOfUserPick === 'number' && (
                                  <span className="inline-flex items-center gap-1 font-mono text-red-400/90 tabular-nums">
                                    <ArrowRight className="h-3 w-3 shrink-0" />
                                    {actualRankOfUserPick}e
                                  </span>
                                )}
                              </p>
                            ) : (
                              <p className="mt-0.5 truncate text-xs text-slate-600">
                                {userItem?.artist ?? ''}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="relative z-10 shrink-0">
                          {isRevealed && (
                            isMatch ? (
                              <Check className="h-4 w-4 text-emerald-400" />
                            ) : (
                              <X className="h-4 w-4 text-red-400/90" />
                            )
                          )}
                        </div>
                      </div>

                      {/* RIGHT: BONNE RÉPONSE (and full compact comparison on mobile) */}
                      <div className="relative py-3.5">
                        <AnimatePresence mode="wait" initial={false}>
                          {!isRevealed ? (
                            <motion.div
                              key="locked"
                              initial={{ opacity: 0.5 }}
                              exit={{ opacity: 0 }}
                              transition={{ duration: 0.14 }}
                              className="flex min-h-[42px] items-baseline gap-4"
                            >
                              <span className="w-5 shrink-0 text-right font-mono text-sm text-slate-600 tabular-nums">
                                {idx + 1}
                              </span>
                              <div className="min-w-0">
                                <span className="text-sm text-slate-600">
                                  {isActive ? 'Révélation…' : '—'}
                                </span>
                                {userItem && (
                                  <p className="mt-0.5 truncate text-xs text-slate-500 md:hidden">
                                    Ta réponse : {userItem.title}
                                  </p>
                                )}
                              </div>
                            </motion.div>
                          ) : (
                            <motion.div
                              key="revealed"
                              initial={revealInitial()}
                              animate={revealAnimate}
                              transition={
                                prefersReducedMotion
                                  ? { duration: 0 }
                                  : isAnimation || isComedy
                                    ? { type: 'spring', stiffness: 360, damping: 24 }
                                    : { duration: isClassic ? 0.44 : 0.34, ease: EASE_EDITORIAL }
                              }
                              className="relative"
                            >
                              {/* Sci-Fi whisper-thin horizontal scan line */}
                              {isScifi && !prefersReducedMotion && (
                                <motion.span
                                  aria-hidden="true"
                                  className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-sky-300"
                                  initial={{ scaleX: 0, opacity: 1 }}
                                  animate={{ scaleX: 1, opacity: [1, 0.5, 0] }}
                                  transition={{ duration: 0.55, ease: EASE_EDITORIAL }}
                                  style={{ transformOrigin: 'left' }}
                                />
                              )}

                              <div className="flex items-baseline justify-between gap-3">
                                <div className="flex min-w-0 items-baseline gap-4">
                                  <span
                                    className={`w-5 shrink-0 text-right font-display text-lg font-semibold tabular-nums leading-none ${
                                      isMatch ? 'text-emerald-400' : palette.accentText
                                    }`}
                                  >
                                    {idx + 1}
                                  </span>

                                  <div className="min-w-0">
                                    <div className="flex items-baseline gap-2">
                                      <p className="truncate font-display text-[15px] font-semibold text-white sm:text-base">
                                        {correctEntry.title}
                                      </p>
                                      {streamerMode && (
                                        <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                                          #{origNum}
                                        </span>
                                      )}
                                    </div>
                                    <p className="mt-0.5 truncate text-xs text-slate-400">
                                      {correctEntry.artist}
                                      {!isMatch && typeof userPlacedCorrectAt === 'number' && (
                                        <span className="ml-2 font-mono text-[11px] text-slate-500 tabular-nums">
                                          (toi : {userPlacedCorrectAt + 1}e)
                                        </span>
                                      )}
                                    </p>
                                  </div>
                                </div>

                                <div className="shrink-0 text-right">
                                  <p
                                    className={`font-mono text-sm font-semibold tabular-nums ${
                                      isRatingMode ? 'text-emerald-300' : palette.metricText
                                    }`}
                                  >
                                    {correctEntry.metricDisplay || correctEntry.metricValue}
                                  </p>
                                  {isRatingMode && typeof correctEntry.metricValue === 'number' && (
                                    <div className="mt-0.5 flex justify-end">
                                      <RatingDots value={correctEntry.metricValue} />
                                    </div>
                                  )}
                                </div>
                              </div>

                              {/* Hairline metric scale bar flush on the bottom */}
                              <div className="mt-2 h-[2px] w-full overflow-hidden rounded-full bg-white/[0.06]">
                                <motion.div
                                  className={`h-full origin-left ${
                                    isMatch ? 'bg-emerald-400/80' : palette.lineColor
                                  }`}
                                  initial={
                                    prefersReducedMotion
                                      ? { scaleX: metricRatio }
                                      : { scaleX: 0 }
                                  }
                                  animate={{ scaleX: metricRatio }}
                                  transition={{ duration: 0.5, delay: 0.08, ease: EASE_EDITORIAL }}
                                />
                              </div>

                              {/* Mobile-only inline comparison */}
                              {userItem && !isMatch && (
                                <p className="mt-1.5 flex items-center gap-1.5 text-xs text-red-400/90 md:hidden">
                                  <X className="h-3 w-3 shrink-0" />
                                  <span className="truncate">Ta réponse : {userItem.title}</span>
                                </p>
                              )}
                              {isMatch && (
                                <p className="mt-1.5 flex items-center gap-1.5 text-xs text-emerald-400 md:hidden">
                                  <Check className="h-3 w-3 shrink-0" />
                                  <span>Bien placé</span>
                                </p>
                              )}
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            /* ===== SINGLE-COLUMN OFFICIAL REVEAL (NO USER SUBMISSION) ===== */
            <div className="divide-y divide-white/[0.08]">
              {revealByPos.map((entry, idx) => {
                const isRevealed = idx < revealedCount;
                const isActive = idx === activeIndex && !isComplete;
                const origNum = originalNumberById.get(entry.id) ?? idx + 1;
                const metricRatio = getMetricRatio(entry);

                return (
                  <div key={entry.id} className="relative py-4">
                    <AnimatePresence mode="wait" initial={false}>
                      {!isRevealed ? (
                        <motion.div
                          key="locked"
                          initial={{ opacity: 0.5 }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.14 }}
                          className="flex min-h-[42px] items-baseline gap-5"
                        >
                          <span className="w-6 shrink-0 text-right font-mono text-sm text-slate-600 tabular-nums">
                            {idx + 1}
                          </span>
                          <span className="text-sm text-slate-600">
                            {isActive ? 'Révélation…' : '—'}
                          </span>
                        </motion.div>
                      ) : (
                        <motion.div
                          key="revealed"
                          initial={revealInitial()}
                          animate={revealAnimate}
                          transition={
                            prefersReducedMotion
                              ? { duration: 0 }
                              : isAnimation || isComedy
                                ? { type: 'spring', stiffness: 360, damping: 24 }
                                : { duration: 0.38, ease: EASE_EDITORIAL }
                          }
                          className="relative"
                        >
                          {isHorror && (
                            <MinimalHorrorInk seed={idx} reducedMotion={prefersReducedMotion} />
                          )}
                          <div className="relative z-10 flex items-baseline justify-between gap-4">
                            <div className="flex min-w-0 items-baseline gap-5">
                              <span
                                className={`w-6 shrink-0 text-right font-display text-xl font-semibold tabular-nums leading-none ${palette.accentText}`}
                              >
                                {idx + 1}
                              </span>
                              <div className="min-w-0">
                                <div className="flex items-baseline gap-2">
                                  <p className="truncate font-display text-base font-semibold text-white sm:text-lg">
                                    {entry.title}
                                  </p>
                                  {streamerMode && (
                                    <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                                      #{origNum}
                                    </span>
                                  )}
                                </div>
                                <p className="mt-0.5 truncate text-xs text-slate-400">
                                  {entry.artist}
                                </p>
                              </div>
                            </div>
                            <div className="shrink-0 text-right">
                              <p
                                className={`font-mono text-sm font-semibold tabular-nums ${
                                  isRatingMode ? 'text-emerald-300' : palette.metricText
                                }`}
                              >
                                {entry.metricDisplay || entry.metricValue}
                              </p>
                              {isRatingMode && typeof entry.metricValue === 'number' && (
                                <div className="mt-0.5 flex justify-end">
                                  <RatingDots value={entry.metricValue} />
                                </div>
                              )}
                            </div>
                          </div>
                          <div className="relative z-10 mt-2.5 h-[2px] w-full overflow-hidden rounded-full bg-white/[0.06]">
                            <motion.div
                              className={`h-full origin-left ${palette.lineColor}`}
                              initial={
                                prefersReducedMotion
                                  ? { scaleX: metricRatio }
                                  : { scaleX: 0 }
                              }
                              animate={{ scaleX: metricRatio }}
                              transition={{ duration: 0.48, delay: 0.08, ease: EASE_EDITORIAL }}
                            />
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          )
        ) : (
          /* ==================== QUESTION MODE: CLEAN EDITORIAL FILM LIST ==================== */
          <div className="divide-y divide-white/[0.08]">
            {orderedIds.map((id, idx) => {
              const item = itemById.get(id);
              if (!item) return null;
              const isDragging = draggingId === id;
              const origNum = originalNumberById.get(id) ?? idx + 1;
              const rowProps = getRowProps(id);
              const handleProps = getHandleProps(id);

              return (
                <div
                  key={id}
                  ref={(el) => setItemRef(id, el)}
                  {...rowProps}
                  className={`group relative flex min-h-[64px] items-center justify-between gap-4 px-2 py-3 transition-colors duration-150 select-none sm:px-3 ${
                    isDragging
                      ? `z-20 rounded-xl ${palette.activeRowBg} bg-[#1E2028] shadow-[0_14px_32px_rgba(0,0,0,0.55)]`
                      : canDrag
                        ? 'hover:bg-white/[0.03]'
                        : 'opacity-75'
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-4">
                    {canDrag && (
                      <span
                        {...handleProps}
                        className="flex h-8 w-5 shrink-0 cursor-grab items-center justify-center text-slate-600 transition-colors group-hover:text-slate-300 active:cursor-grabbing"
                        aria-label={`Déplacer ${item.title}`}
                      >
                        <GripVertical className="h-4 w-4" />
                      </span>
                    )}

                    {/* Clean bare editorial numeral — zero box */}
                    <span
                      className={`w-7 shrink-0 text-center font-display text-2xl font-semibold leading-none tabular-nums transition-colors duration-150 ${
                        isDragging ? 'text-white' : palette.accentText
                      }`}
                    >
                      {streamerMode ? origNum : idx + 1}
                    </span>

                    {/* Title + Director with generous breathing room */}
                    <div className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                      <p className="truncate font-display text-base font-semibold tracking-tight text-white sm:text-lg">
                        {item.title}
                      </p>
                      <p className="truncate text-xs text-slate-400 sm:shrink-0 sm:text-right">
                        {item.artist}
                      </p>
                    </div>
                  </div>

                  {canDrag && (
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveByOffset(idx, -1)}
                        disabled={idx === 0}
                        aria-label={`Monter ${item.title}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/[0.08] hover:text-white active:scale-95 disabled:cursor-not-allowed disabled:opacity-20 cursor-pointer"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveByOffset(idx, 1)}
                        disabled={idx === orderedIds.length - 1}
                        aria-label={`Descendre ${item.title}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/[0.08] hover:text-white active:scale-95 disabled:cursor-not-allowed disabled:opacity-20 cursor-pointer"
                      >
                        <ArrowDown className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* ==================== MINIMALIST FOOTER ==================== */}
        {phase === 'QUESTION' && (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.1] pt-4">
            <p className="text-xs text-slate-400">
              {streamerMode ? (
                <>
                  Chat : tapez l’ordre (ex :{' '}
                  <span className="font-mono text-slate-200 tabular-nums">
                    {exampleSeq.compact}
                  </span>{' '}
                  ou{' '}
                  <span className="font-mono text-slate-200 tabular-nums">
                    {exampleSeq.spaced}
                  </span>
                  )
                </>
              ) : isCoarsePointer ? (
                'Flèches ou glisser-déposer pour classer.'
              ) : (
                'Glissez les titres ou utilisez les flèches pour classer.'
              )}
            </p>

            {hasAnswered ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300">
                <Check className="h-3.5 w-3.5" />
                Classement validé
              </span>
            ) : (
              <button
                type="button"
                onClick={handleConfirm}
                className={`${
                  streamerMode ? 'launch-btn-twitch' : 'launch-btn-amber'
                } inline-flex min-h-[40px] items-center gap-2 rounded-lg px-5 text-sm font-semibold whitespace-nowrap cursor-pointer active:translate-y-px`}
              >
                Valider l’ordre
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
});
