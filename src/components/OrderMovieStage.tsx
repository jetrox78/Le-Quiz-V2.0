import {
  ArrowDown,
  ArrowUp,
  Check,
  Clapperboard,
  Film,
  GripVertical,
  Lock,
  Skull,
  Sparkles,
  Star,
  Ticket,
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

const EASE_CINEMA = [0.22, 1, 0.36, 1] as const;

interface ThemeMeta {
  label: string;
  accentText: string;
  accentBorder: string;
  accentBg: string;
  slotActiveBg: string;
  stripeColor: string;
  buttonHoverBorder: string;
}

const THEME_CONFIG: Record<MovieOrderTheme, ThemeMeta> = {
  horror: {
    label: 'Horreur',
    accentText: 'text-red-400',
    accentBorder: 'border-red-700/65',
    accentBg: 'bg-red-700',
    slotActiveBg: 'bg-red-950/55',
    stripeColor: '#B91C1C',
    buttonHoverBorder: 'hover:border-red-500/45',
  },
  scifi: {
    label: 'Science-Fiction',
    accentText: 'text-sky-300',
    accentBorder: 'border-sky-500/55',
    accentBg: 'bg-sky-500',
    slotActiveBg: 'bg-sky-950/45',
    stripeColor: '#38BDF8',
    buttonHoverBorder: 'hover:border-sky-400/45',
  },
  animation: {
    label: 'Animation',
    accentText: 'text-amber-300',
    accentBorder: 'border-amber-400/60',
    accentBg: 'bg-amber-400',
    slotActiveBg: 'bg-amber-950/40',
    stripeColor: '#FBBF24',
    buttonHoverBorder: 'hover:border-amber-400/50',
  },
  action: {
    label: 'Action',
    accentText: 'text-orange-400',
    accentBorder: 'border-orange-500/55',
    accentBg: 'bg-orange-500',
    slotActiveBg: 'bg-orange-950/45',
    stripeColor: '#F97316',
    buttonHoverBorder: 'hover:border-orange-400/45',
  },
  comedy: {
    label: 'Comédie',
    accentText: 'text-emerald-300',
    accentBorder: 'border-emerald-400/55',
    accentBg: 'bg-emerald-400',
    slotActiveBg: 'bg-emerald-950/40',
    stripeColor: '#34D399',
    buttonHoverBorder: 'hover:border-emerald-400/45',
  },
  classic: {
    label: 'Classique',
    accentText: 'text-amber-300',
    accentBorder: 'border-amber-500/55',
    accentBg: 'bg-amber-500',
    slotActiveBg: 'bg-amber-950/35',
    stripeColor: '#F59E0B',
    buttonHoverBorder: 'hover:border-amber-400/45',
  },
};

function buildExampleSequence(count: number): { compact: string; spaced: string } {
  const sample = count === 5 ? [3, 1, 5, 2, 4] : Array.from({ length: count }, (_, i) => count - i);
  return { compact: sample.join(''), spaced: sample.join(' ') };
}

/** Crisp matte crimson blood-splatter SVG burst for Horror rounds (zero blur/neon). */
function HorrorBloodSplatter({
  variant = 0,
  reducedMotion,
  className = '',
}: {
  variant?: number;
  reducedMotion: boolean;
  className?: string;
}) {
  const paths = [
    'M38 14c4-7 13-9 19-3 4 4 3 10 9 11 7 1 11 9 6 15-4 5-10 3-13 8-3 5 1 12-5 15-6 3-12-3-16-9-4-6-13-4-16-10-4-7 1-14 8-16 5-2 4-7 8-11z',
    'M30 16c5-8 16-7 21 0 3 5 10 2 14 8 5 7 0 16-8 18-6 1-8 9-14 11-7 2-15-4-15-12 0-6-7-7-8-13-1-7 5-10 10-12z',
    'M42 12c6-4 15-2 17 6 2 7 9 6 10 14 1 8-6 14-13 13-6-1-7 7-13 8-8 2-15-5-13-13 1-6-5-10-4-16 2-8 9-9 16-12z',
  ];
  const mainPath = paths[variant % paths.length];

  return (
    <motion.svg
      viewBox="0 0 84 64"
      fill="none"
      aria-hidden="true"
      initial={reducedMotion ? { opacity: 0.85 } : { scale: 0.25, opacity: 0, rotate: -14 }}
      animate={{ scale: 1, opacity: 0.88, rotate: 0 }}
      transition={
        reducedMotion
          ? { duration: 0 }
          : { type: 'spring', stiffness: 420, damping: 18, mass: 0.7 }
      }
      className={`pointer-events-none select-none ${className}`}
    >
      <path d={mainPath} fill="#991B1B" />
      <motion.circle
        cx="16"
        cy="20"
        r="3.2"
        fill="#B91C1C"
        initial={reducedMotion ? undefined : { cx: 36, cy: 26, r: 0 }}
        animate={{ cx: 16, cy: 20, r: 3.2 }}
        transition={{ duration: 0.32, ease: EASE_CINEMA }}
      />
      <motion.circle
        cx="72"
        cy="18"
        r="2.6"
        fill="#DC2626"
        initial={reducedMotion ? undefined : { cx: 48, cy: 28, r: 0 }}
        animate={{ cx: 72, cy: 18, r: 2.6 }}
        transition={{ duration: 0.35, ease: EASE_CINEMA }}
      />
      <motion.circle
        cx="66"
        cy="50"
        r="2.8"
        fill="#991B1B"
        initial={reducedMotion ? undefined : { cx: 48, cy: 36, r: 0 }}
        animate={{ cx: 66, cy: 50, r: 2.8 }}
        transition={{ duration: 0.38, ease: EASE_CINEMA }}
      />
      {/* Gravity drip */}
      <motion.rect
        x="43"
        y="46"
        width="3.2"
        rx="1.6"
        fill="#7F1D1D"
        initial={reducedMotion ? { height: 10 } : { height: 0 }}
        animate={{ height: 13 }}
        transition={{ duration: 0.75, delay: 0.12, ease: 'easeOut' }}
      />
    </motion.svg>
  );
}

/** Playful crisp matte star burst for Animation / Comedy reveals. */
function SparkBurst({
  color,
  reducedMotion,
}: {
  color: string;
  reducedMotion: boolean;
}) {
  if (reducedMotion) return null;
  const pts = [
    { x: -18, y: -14, r: 0.9 },
    { x: 18, y: -16, r: 0.75 },
    { x: -24, y: 8, r: 0.65 },
    { x: 22, y: 12, r: 0.85 },
  ];
  return (
    <span className="pointer-events-none absolute right-14 top-1/2 -translate-y-1/2" aria-hidden="true">
      {pts.map((p, i) => (
        <motion.span
          key={i}
          className="absolute block h-1.5 w-1.5 rotate-45"
          style={{ backgroundColor: color }}
          initial={{ x: 0, y: 0, scale: 0, opacity: 1 }}
          animate={{ x: p.x, y: p.y, scale: [0, p.r * 1.2, 0], opacity: [1, 1, 0] }}
          transition={{ duration: 0.55, delay: i * 0.04, ease: EASE_CINEMA }}
        />
      ))}
    </span>
  );
}

/** Mini 5-star matte rating display for Letterboxd rounds. */
function LetterboxdStars({ value }: { value: number }) {
  const filled = Math.max(0, Math.min(5, Math.round(value)));
  return (
    <span className="inline-flex items-center gap-0.5" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={`h-3 w-3 ${
            n <= filled
              ? 'fill-emerald-400 text-emerald-400'
              : 'fill-white/[0.08] text-white/[0.15]'
          }`}
        />
      ))}
    </span>
  );
}

function ThemeIcon({ theme, className }: { theme: MovieOrderTheme; className?: string }) {
  switch (theme) {
    case 'horror':
      return <Skull className={className} />;
    case 'scifi':
      return <Sparkles className={className} />;
    case 'animation':
      return <Star className={className} />;
    case 'action':
      return <Clapperboard className={className} />;
    case 'comedy':
      return <Ticket className={className} />;
    default:
      return <Film className={className} />;
  }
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
  const themeMeta = THEME_CONFIG[movieTheme] ?? THEME_CONFIG.classic;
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

  const isRevealPhase = phase === 'REVEAL' && Boolean(revealOrderResults && revealOrderResults.length > 0);
  const revealByPos = useMemo(() => {
    if (!revealOrderResults) return [];
    return [...revealOrderResults].sort((a, b) => a.correctPosition - b.correctPosition);
  }, [revealOrderResults]);

  const directionHint = useMemo(() => {
    const p = (prompt ?? '').toLowerCase();
    if (isRatingMode) return 'Meilleure → moins bonne note Letterboxd';
    if (p.includes('plus récent au plus ancien') || p.includes('plus récente à la plus ancienne')) {
      return 'Plus récent → plus ancien';
    }
    return 'Plus ancien → plus récent';
  }, [isRatingMode, prompt]);

  return (
    <div className="mx-auto mt-3 w-full max-w-[720px]">
      {/* Cinema Filmstrip Header */}
      <div className="relative overflow-hidden rounded-t-xl border border-b-0 border-white/[0.1] bg-[#0C101B] px-3.5 py-2.5">
        {/* Matte sprocket perforations top */}
        <div
          aria-hidden="true"
          className="pointer-events-none flex items-center justify-between gap-2 pb-1.5 opacity-45"
        >
          {Array.from({ length: 14 }).map((_, i) => (
            <span key={i} className="h-1.5 w-3 rounded-[2px] bg-[#05070C] ring-1 ring-white/[0.08]" />
          ))}
        </div>

        {/* Genre blood drip / clapper accent bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 font-display text-xs font-bold tracking-wide uppercase ${themeMeta.accentText}`}>
              <ThemeIcon theme={movieTheme} className="h-3.5 w-3.5 shrink-0" />
              {genreLabel || themeMeta.label}
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span className="font-mono text-[11px] text-slate-400">
              {directionHint}
            </span>
          </div>

          {isRevealPhase && !isComplete && (
            <button
              type="button"
              onClick={skipReveal}
              className="rounded-lg border border-white/[0.12] bg-[#141A2A] px-2 py-0.5 font-mono text-[11px] text-slate-300 transition-colors hover:border-white/25 hover:text-white"
            >
              Tout révéler
            </button>
          )}
          {isRevealPhase && isComplete && typeof comparedOrder !== 'undefined' && (
            <span className="font-mono text-xs font-semibold text-white tabular-nums">
              {liveCorrectCount} / {revealByPos.length} bien placé{liveCorrectCount > 1 ? 's' : ''}
            </span>
          )}
        </div>

        {/* Horror header blood splash on reveal */}
        {isHorror && isRevealPhase && (
          <HorrorBloodSplatter
            variant={1}
            reducedMotion={prefersReducedMotion}
            className="absolute -right-2 -top-1 h-14 w-20 opacity-75"
          />
        )}

        {/* Action subtle clapperboard stripe strip */}
        {isAction && (
          <div
            aria-hidden="true"
            className="pointer-events-none mt-2 flex h-1 overflow-hidden rounded-sm opacity-65"
          >
            {Array.from({ length: 18 }).map((_, i) => (
              <span
                key={i}
                className="flex-1"
                style={{
                  backgroundColor: i % 2 === 0 ? themeMeta.stripeColor : '#090C15',
                  transform: 'skewX(-28deg)',
                }}
              />
            ))}
          </div>
        )}
      </div>

      {/* Main Cinema Ticket List Container */}
      <div className="relative space-y-2 rounded-b-xl border border-white/[0.1] bg-[#090C15] p-3 shadow-[0_12px_30px_rgba(0,0,0,0.45)] sm:p-3.5">
        {isRevealPhase ? (
          /* ===================== REVEAL MODE WITH GENRE FX ===================== */
          <div className="space-y-2">
            {revealByPos.map((entry, idx) => {
              const isRevealed = idx < revealedCount;
              const isActive = idx === activeIndex && !isComplete;
              const userIdAtPos = comparedOrder ? comparedOrder[idx] : undefined;
              const isCorrectSlot = userIdAtPos ? userIdAtPos === entry.id : null;
              const origNum = originalNumberById.get(entry.id) ?? idx + 1;

              return (
                <div
                  key={entry.id}
                  className="relative overflow-hidden rounded-lg border border-white/[0.08] bg-[#0E1320]"
                >
                  {/* Ticket stub notches */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 -left-1.5 z-10 h-3 w-3 -translate-y-1/2 rounded-full bg-[#090C15]"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 -right-1.5 z-10 h-3 w-3 -translate-y-1/2 rounded-full bg-[#090C15]"
                  />

                  <AnimatePresence mode="wait" initial={false}>
                    {!isRevealed ? (
                      <motion.div
                        key="hidden-slot"
                        initial={{ opacity: 0.6 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.14 }}
                        className="flex min-h-[58px] items-center justify-between gap-3 px-4 py-2.5"
                      >
                        <div className="flex items-center gap-3">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-white/[0.1] bg-[#090C15] font-mono text-xs font-bold text-slate-500 tabular-nums">
                            {idx + 1}
                          </span>
                          <span className="font-mono text-xs text-slate-500">
                            {isActive ? 'Révélation…' : 'En attente'}
                          </span>
                        </div>
                        <Lock className="h-3.5 w-3.5 text-slate-600" />
                      </motion.div>
                    ) : (
                      <motion.div
                        key="revealed-slot"
                        initial={
                          prefersReducedMotion
                            ? { opacity: 1 }
                            : isHorror
                              ? { x: -6, opacity: 0, scale: 1.03 }
                              : isScifi
                                ? { clipPath: 'inset(0 100% 0 0)', opacity: 1 }
                                : isAnimation || isComedy
                                  ? { scale: 0.9, rotate: isComedy ? -2 : 0, opacity: 0 }
                                  : isAction
                                    ? { scale: 1.06, x: 18, opacity: 0 }
                                    : { clipPath: 'inset(0 50% 0 50%)', opacity: 0.4 }
                        }
                        animate={
                          prefersReducedMotion
                            ? { opacity: 1 }
                            : isHorror
                              ? { x: [0, -3, 3, -1.5, 0], opacity: 1, scale: 1 }
                              : {
                                  clipPath: 'inset(0 0% 0 0%)',
                                  scale: 1,
                                  rotate: 0,
                                  x: 0,
                                  opacity: 1,
                                }
                        }
                        transition={
                          prefersReducedMotion
                            ? { duration: 0 }
                            : isAnimation || isComedy
                              ? { type: 'spring', stiffness: 420, damping: 20 }
                              : { duration: isClassic ? 0.42 : 0.34, ease: EASE_CINEMA }
                        }
                        className={`relative flex min-h-[58px] items-center justify-between gap-3 px-4 py-2.5 ${
                          isCorrectSlot === true
                            ? 'bg-emerald-950/28'
                            : isCorrectSlot === false
                              ? isHorror
                                ? 'bg-red-950/38'
                                : 'bg-rose-950/25'
                              : ''
                        }`}
                      >
                        {/* Sci-Fi horizontal scanline sweep */}
                        {isScifi && !prefersReducedMotion && (
                          <motion.span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-x-0 h-[1.5px] bg-sky-400"
                            initial={{ top: '0%', opacity: 1 }}
                            animate={{ top: '100%', opacity: [1, 0.8, 0] }}
                            transition={{ duration: 0.45, ease: EASE_CINEMA }}
                          />
                        )}

                        {/* Classic velvet gold hairline wipe */}
                        {isClassic && !prefersReducedMotion && (
                          <motion.span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] origin-center bg-amber-500/70"
                            initial={{ scaleX: 0 }}
                            animate={{ scaleX: 1 }}
                            transition={{ duration: 0.48, ease: EASE_CINEMA }}
                          />
                        )}

                        {/* Horror blood splatter burst on reveal */}
                        {isHorror && (
                          <HorrorBloodSplatter
                            variant={idx}
                            reducedMotion={prefersReducedMotion}
                            className="absolute right-20 top-1/2 h-14 w-20 -translate-y-1/2 opacity-65"
                          />
                        )}

                        {/* Animation / Comedy spark burst */}
                        {(isAnimation || isComedy) && isCorrectSlot !== false && (
                          <SparkBurst
                            color={themeMeta.stripeColor}
                            reducedMotion={prefersReducedMotion}
                          />
                        )}

                        <div className="relative z-10 flex min-w-0 items-center gap-3">
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border font-mono text-xs font-bold tabular-nums ${
                              isCorrectSlot === true
                                ? 'border-emerald-500/60 bg-emerald-600 text-white'
                                : isCorrectSlot === false
                                  ? 'border-red-600/60 bg-red-700 text-white'
                                  : `${themeMeta.accentBorder} ${themeMeta.slotActiveBg} text-white`
                            }`}
                          >
                            {idx + 1}
                          </span>

                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="truncate font-display text-sm font-bold text-white sm:text-[15px]">
                                {entry.title}
                              </p>
                              {streamerMode && (
                                <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                                  #{origNum}
                                </span>
                              )}
                            </div>
                            <p className="truncate text-xs text-slate-400">{entry.artist}</p>
                          </div>
                        </div>

                        <div className="relative z-10 flex shrink-0 items-center gap-2.5">
                          <div className="text-right">
                            {isRatingMode && typeof entry.metricValue === 'number' && (
                              <LetterboxdStars value={entry.metricValue} />
                            )}
                            <p
                              className={`font-mono text-sm font-bold tabular-nums ${
                                isRatingMode ? 'text-emerald-300' : themeMeta.accentText
                              }`}
                            >
                              {entry.metricDisplay || entry.metricValue}
                            </p>
                          </div>

                          {isCorrectSlot !== null && (
                            <span
                              className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${
                                isCorrectSlot
                                  ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                                  : 'border-red-500/50 bg-red-500/15 text-red-300'
                              }`}
                            >
                              {isCorrectSlot ? (
                                <Check className="h-3.5 w-3.5" />
                              ) : (
                                <X className="h-3.5 w-3.5" />
                              )}
                            </span>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        ) : (
          /* ===================== QUESTION MODE: CINEMA TICKET SORTABLE ===================== */
          <div className="space-y-2">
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
                  className={`group/ticket relative flex min-h-[58px] items-center justify-between gap-2.5 overflow-hidden rounded-lg border px-3 py-2 transition-[border-color,background-color] duration-150 select-none ${
                    isDragging
                      ? `${themeMeta.accentBorder} bg-[#151C2D] shadow-[0_12px_28px_rgba(0,0,0,0.6)] z-20`
                      : `border-white/[0.1] bg-[#0F1422] ${canDrag ? `${themeMeta.buttonHoverBorder} hover:bg-[#141B2D]` : 'opacity-80'}`
                  }`}
                >
                  {/* Ticket stub semicircle notches */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 -left-1.5 h-3 w-3 -translate-y-1/2 rounded-full bg-[#090C15]"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 -right-1.5 h-3 w-3 -translate-y-1/2 rounded-full bg-[#090C15]"
                  />

                  {/* Subtle colored ticket edge */}
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-y-2 left-0 w-[2.5px] rounded-r-sm ${themeMeta.accentBg} opacity-65`}
                  />

                  <div className="flex min-w-0 flex-1 items-center gap-2.5 pl-1">
                    {canDrag && (
                      <span
                        {...handleProps}
                        className="flex h-8 w-6 shrink-0 cursor-grab items-center justify-center rounded text-slate-500 transition-colors hover:text-slate-200 active:cursor-grabbing"
                        aria-label={`Déplacer ${item.title}`}
                      >
                        <GripVertical className="h-4 w-4" />
                      </span>
                    )}

                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border font-mono text-xs font-bold tabular-nums ${themeMeta.accentBorder} ${themeMeta.slotActiveBg} text-white`}
                    >
                      {streamerMode ? origNum : idx + 1}
                    </span>

                    <div className="min-w-0 flex-1">
                      <p className="truncate font-display text-sm font-bold text-white sm:text-[15px]">
                        {item.title}
                      </p>
                      <p className="truncate text-xs text-slate-400">{item.artist}</p>
                    </div>
                  </div>

                  {canDrag && (
                    <div className="flex shrink-0 items-center gap-1 pr-0.5">
                      <button
                        type="button"
                        onClick={() => moveByOffset(idx, -1)}
                        disabled={idx === 0}
                        aria-label={`Monter ${item.title}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-[#0B0F1A] text-slate-300 transition-colors hover:border-white/25 hover:bg-[#182034] hover:text-white active:scale-95 disabled:cursor-not-allowed disabled:opacity-25"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveByOffset(idx, 1)}
                        disabled={idx === orderedIds.length - 1}
                        aria-label={`Descendre ${item.title}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-[#0B0F1A] text-slate-300 transition-colors hover:border-white/25 hover:bg-[#182034] hover:text-white active:scale-95 disabled:cursor-not-allowed disabled:opacity-25"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Footer Action Bar */}
        {phase === 'QUESTION' && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 border-t border-white/[0.08] pt-3">
            <p className="text-xs text-slate-400">
              {streamerMode ? (
                <>
                  Chat : tapez les numéros dans l’ordre (ex :{' '}
                  <span className="font-mono text-slate-200 tabular-nums">{exampleSeq.compact}</span>{' '}
                  ou{' '}
                  <span className="font-mono text-slate-200 tabular-nums">{exampleSeq.spaced}</span>)
                </>
              ) : isCoarsePointer ? (
                'Utilisez les flèches ou glissez les tickets pour classer les films.'
              ) : (
                'Glissez les tickets ou utilisez les flèches pour classer les 5 films.'
              )}
            </p>

            {hasAnswered ? (
              <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-emerald-300">
                <Check className="h-3.5 w-3.5" />
                Classement validé
              </span>
            ) : (
              <motion.button
                type="button"
                whileHover={prefersReducedMotion ? undefined : { y: -1 }}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
                onClick={handleConfirm}
                className={`${
                  streamerMode ? 'launch-btn-twitch' : 'launch-btn-amber'
                } inline-flex min-h-[42px] items-center gap-2 rounded-lg px-4 text-sm font-semibold whitespace-nowrap`}
              >
                <Ticket className="h-4 w-4 shrink-0" />
                Valider l’ordre
              </motion.button>
            )}
          </div>
        )}
      </div>
    </div>
  );
});
