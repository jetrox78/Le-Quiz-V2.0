import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  GripVertical,
  Lock,
  MessageSquare,
  X,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import type { ReactNode } from 'react';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import type { OrderMusicItem, OrderRevealResult, RoomPhase } from '../shared/types.ts';
import { useProgressiveOrderReveal } from '../utils/useProgressiveOrderReveal.ts';
import { useSmoothSortable } from '../utils/useSmoothSortable.ts';

interface MathChalkboardFrameProps {
  children: ReactNode;
  className?: string;
}

/**
 * Classic green school chalkboard with beechwood molding and a chalk ledge.
 */
export function MathChalkboardFrame({
  children,
  className = '',
}: MathChalkboardFrameProps) {
  return (
    <div className={`math-chalkboard-frame rounded-2xl p-2 pb-3 sm:p-3 sm:pb-3.5 ${className}`}>
      <div className="math-chalkboard-surface rounded-xl px-4 py-4 sm:px-7 sm:py-6">
        {children}
      </div>

      {/* Bottom wooden chalk ledge with two chalk sticks & felt eraser */}
      <div
        aria-hidden="true"
        className="pointer-events-none relative mx-auto mt-1.5 flex h-2.5 w-[94%] items-end justify-between px-4"
      >
        <div className="flex items-end gap-2">
          <span className="block h-1.5 w-8 rounded-xs bg-[#F5F7F2] shadow-[0_1px_1px_rgba(0,0,0,0.45)]" />
          <span className="block h-1.5 w-6 rounded-xs bg-[#FDE68A] shadow-[0_1px_1px_rgba(0,0,0,0.45)]" />
        </div>
        <div className="flex items-end">
          <span className="block h-2 w-10 rounded-xs border-t-2 border-[#D4A373] bg-[#2D2A26] shadow-[0_1px_2px_rgba(0,0,0,0.55)]" />
        </div>
      </div>
    </div>
  );
}

interface MathOrderStageProps {
  questionId: string;
  genreLabel?: string;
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

function buildExampleSequence(count: number): { compact: string; spaced: string } {
  const sample =
    count === 4
      ? [3, 1, 4, 2]
      : count === 5
        ? [3, 1, 5, 2, 4]
        : Array.from({ length: count }, (_, i) => count - i);
  return {
    compact: sample.join(''),
    spaced: sample.join(' '),
  };
}

function MathOrderRow({
  id,
  idx,
  total,
  item,
  canDrag,
  hasAnswered,
  isDragging,
  streamerMode,
  fixedNumber,
  setItemRef,
  handleProps,
  rowProps,
  onMove,
}: {
  id: string;
  idx: number;
  total: number;
  item: Omit<OrderMusicItem, 'rank' | 'metricValue' | 'metricDisplay'>;
  canDrag: boolean;
  hasAnswered: boolean;
  isDragging: boolean;
  streamerMode: boolean;
  fixedNumber?: number;
  setItemRef: (id: string, el: HTMLElement | null) => void;
  handleProps: Record<string, unknown>;
  rowProps: Record<string, unknown>;
  onMove: (index: number, direction: -1 | 1) => void;
}) {
  return (
    <div
      ref={(el) => setItemRef(id, el)}
      data-dragging={isDragging ? 'true' : undefined}
      {...(canDrag ? rowProps : {})}
      className={`math-chalk-card group relative flex items-center justify-between gap-2.5 rounded-xl px-3 py-3 select-none sm:gap-3 sm:px-4 sm:py-3.5 ${
        canDrag ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
      } ${hasAnswered ? 'border-solid border-[#FEF08A]/55 bg-white/[0.07]' : ''}`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3.5">
        <div
          {...(canDrag ? handleProps : {})}
          className={`flex shrink-0 items-center gap-1.5 ${
            canDrag
              ? 'min-h-[48px] -my-3 -ml-3 py-3 pl-3 pr-2.5 touch-none select-none cursor-grab active:cursor-grabbing sm:pr-3'
              : ''
          }`}
        >
          {canDrag && (
            <GripVertical
              aria-hidden="true"
              className={`h-4 w-4 transition-colors ${
                isDragging ? 'text-[#FEF08A]' : 'text-white/60 group-hover:text-white/90'
              }`}
            />
          )}
          <span
            className={`math-chalk-text flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-base font-bold ${
              isDragging
                ? 'border-[#FEF08A]/80 bg-[#FEF08A]/18 text-[#FEF08A]'
                : 'border-dashed border-white/50 bg-white/[0.06] text-white'
            }`}
          >
            #{idx + 1}
          </span>
        </div>

        {streamerMode && fixedNumber !== undefined && (
          <span
            title={`Numéro fixe pour le chat Twitch : ${fixedNumber}`}
            className="flex h-8 min-w-[40px] shrink-0 items-center justify-center rounded-lg border border-[#C49BFF]/65 bg-[#2E1E54]/75 px-2 font-mono text-xs font-black tabular-nums text-[#EFE7FF]"
          >
            N°{fixedNumber}
          </span>
        )}

        <p className="math-chalk-text truncate text-xl font-bold tracking-wide text-white sm:text-[26px]">
          {item.title}
        </p>
      </div>

      {canDrag && (
        <div className="relative z-10 flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            disabled={idx === 0}
            onClick={(e) => {
              e.stopPropagation();
              onMove(idx, -1);
            }}
            aria-label={`Monter ${item.title}`}
            title="Monter"
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/30 bg-white/[0.07] text-white transition-colors hover:border-white/65 hover:bg-white/[0.16] active:scale-95 disabled:cursor-not-allowed disabled:opacity-25 cursor-pointer sm:h-9 sm:w-9"
          >
            <ArrowUp className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={idx === total - 1}
            onClick={(e) => {
              e.stopPropagation();
              onMove(idx, 1);
            }}
            aria-label={`Descendre ${item.title}`}
            title="Descendre"
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/30 bg-white/[0.07] text-white transition-colors hover:border-white/65 hover:bg-white/[0.16] active:scale-95 disabled:cursor-not-allowed disabled:opacity-25 cursor-pointer sm:h-9 sm:w-9"
          >
            <ArrowDown className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}

export const MathOrderStage = memo(function MathOrderStage({
  questionId,
  genreLabel,
  items,
  phase,
  hasAnswered,
  streamerMode = false,
  revealOrderResults,
  mySubmittedOrderIds,
  onLocalDraftChange,
  onUpdateDraft,
  onSubmitOrder,
}: MathOrderStageProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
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

  // Fixed N°1..N°4 number bound to initial order for Streamer chat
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
    }, 300);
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

  const moveItem = (index: number, direction: -1 | 1) => {
    if (!canDrag) return;
    const target = index + direction;
    if (target < 0 || target >= orderedIds.length) return;
    prepareMoveFlip();
    const next = [...orderedIds];
    [next[index], next[target]] = [next[target], next[index]];
    setOrderedIds(next);
    setHasInteracted(true);
    queueDraftSync(next, true);
  };

  const handleValidate = () => {
    if (!canDrag) return;
    if (draftTimerRef.current) {
      clearTimeout(draftTimerRef.current);
      draftTimerRef.current = null;
    }
    pendingFlushRef.current = null;
    onLocalDraftChange?.(questionId, orderedIds);
    onSubmitOrder(orderedIds);
  };

  const topChalkLine = (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-white/25 pb-2.5">
      <div className="math-chalk-text flex min-w-0 items-center gap-2 text-base sm:text-lg">
        <span className="text-white/75">Chapitre :</span>
        <strong className="truncate font-bold text-white">
          {genreLabel || 'Calcul mental'}
        </strong>
      </div>
      <span className="math-chalk-text text-sm sm:text-base text-white/85">
        2 pts par calcul bien placé
      </span>
    </div>
  );

  // REVEAL VIEW: Progressive Step-by-Step Chalkboard Correction
  if (phase === 'REVEAL' && revealOrderResults && revealOrderResults.length > 0) {
    const officialById = new Map(revealOrderResults.map((r) => [r.id, r]));
    const totalCount = revealOrderResults.length;

    return (
      <div className="mt-3 space-y-3">
        {topChalkLine}

        {/* Calm live score strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-white/25 bg-white/[0.04] px-3.5 py-2">
          {comparedOrder ? (
            <>
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="math-chalk-text text-base font-bold text-white sm:text-lg">
                  {!isComplete
                    ? `Correction · ${revealedCount}/${totalCount}`
                    : liveCorrectCount === totalCount
                      ? `Sans-faute · ${liveCorrectCount}/${totalCount}`
                      : `${liveCorrectCount}/${totalCount} bien placé${liveCorrectCount > 1 ? 's' : ''}`}
                </span>
                {!isComplete && (
                  <button
                    type="button"
                    onClick={skipReveal}
                    className="math-chalk-text inline-flex min-h-[38px] items-center rounded-md border border-dashed border-white/30 bg-white/[0.06] px-3 py-1.5 text-xs font-bold text-white/90 hover:bg-white/[0.14] cursor-pointer sm:min-h-0 sm:px-2 sm:py-0.5"
                  >
                    Tout afficher
                  </button>
                )}
              </div>
              <span
                className={`math-chalk-text text-sm font-bold tabular-nums transition-colors duration-300 sm:text-base ${
                  liveCorrectCount === totalCount
                    ? 'text-[#86EFAC]'
                    : liveCorrectCount > 0
                      ? 'text-[#FEF08A]'
                      : 'text-[#FCA5A5]'
                }`}
              >
                +{liveCorrectCount * 2} pts
              </span>
            </>
          ) : (
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              <span className="math-chalk-text text-base text-white/80">
                Tu n’as pas validé de classement sur cette manche.
              </span>
              {!isComplete && (
                <button
                  type="button"
                  onClick={skipReveal}
                  className="math-chalk-text inline-flex min-h-[38px] items-center rounded-md border border-dashed border-white/30 bg-white/[0.06] px-3 py-1.5 text-xs font-bold text-white/90 hover:bg-white/[0.14] cursor-pointer sm:min-h-0 sm:px-2 sm:py-0.5"
                >
                  Tout afficher
                </button>
              )}
            </div>
          )}
        </div>

        {comparedOrder ? (
          <div className="space-y-2">
            {/* Desktop Column Headers */}
            <div className="hidden md:grid md:grid-cols-2 md:gap-3">
              <div className="math-chalk-text flex items-center justify-between border-b border-dashed border-white/20 px-1 pb-1.5 text-sm sm:text-base">
                <span className="font-bold text-white">Ta réponse</span>
              </div>
              <div className="math-chalk-text flex items-center justify-between border-b border-dashed border-white/20 px-1 pb-1.5 text-sm sm:text-base">
                <span className="font-bold text-[#FEF08A]">Bonne réponse</span>
                <span className="text-xs text-white/75">Du + petit au + grand</span>
              </div>
            </div>

            {/* Paired Rows */}
            <div className="space-y-2">
              {revealOrderResults.map((officialEntry, idx) => {
                const myId = comparedOrder[idx];
                const myOfficial = officialById.get(myId);
                const myFallback = itemById.get(myId);
                const myTitle = myOfficial?.title ?? myFallback?.title ?? '—';
                const myResultText = myOfficial?.metricDisplay || '';

                const isRevealed = idx < revealedCount;
                const isInspecting = idx === activeIndex;
                const isExactMatch = myId === officialEntry.id;

                const officialResultText = officialEntry.metricDisplay || '';
                const originalNum = originalNumberById.get(officialEntry.id);

                return (
                  <div
                    key={`math-pair-${idx}-${officialEntry.id}`}
                    className="grid grid-cols-1 items-stretch gap-1.5 md:grid-cols-2 md:gap-3"
                  >
                    {/* LEFT: Player's calculation */}
                    <div
                      className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 transition-[background-color,border-color,opacity] duration-300 ease-out ${
                        isRevealed
                          ? isExactMatch
                            ? 'border-[#86EFAC]/70 bg-[#86EFAC]/[0.14] opacity-100'
                            : 'border-[#FCA5A5]/55 bg-[#7F1D1D]/25 opacity-100'
                          : isInspecting
                            ? 'border-[#FEF08A]/65 bg-white/[0.09] opacity-100'
                            : 'border-dashed border-white/20 bg-black/15 opacity-55'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`math-chalk-text flex h-7 w-7 shrink-0 items-center justify-center rounded-md border text-sm font-bold transition-colors duration-300 ${
                            isRevealed
                              ? isExactMatch
                                ? 'border-[#86EFAC]/75 bg-[#14532D]/70 text-[#BBF7D0]'
                                : 'border-[#FCA5A5]/65 bg-[#7F1D1D]/50 text-[#FECACA]'
                              : isInspecting
                                ? 'border-[#FEF08A]/70 bg-[#FEF08A]/12 text-[#FEF08A]'
                                : 'border-white/25 bg-white/[0.04] text-white/75'
                          }`}
                        >
                          #{idx + 1}
                        </span>

                        <div className="relative min-w-0">
                          <div
                            className={`math-chalk-text leading-snug break-words text-base font-bold transition-colors duration-300 sm:text-lg ${
                              isRevealed && !isExactMatch ? 'text-white/60' : 'text-white'
                            }`}
                          >
                            <span>{myTitle}</span>
                            {isRevealed && myResultText && (
                              <span className="ml-2 text-sm text-white/75 sm:text-base">
                                ({myResultText.replace(/^=\s*/, '')})
                              </span>
                            )}
                          </div>

                          {isRevealed && !isExactMatch && (
                            <motion.span
                              aria-hidden="true"
                              initial={prefersReducedMotion ? { scaleX: 1 } : { scaleX: 0 }}
                              animate={{ scaleX: 1 }}
                              transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                              style={{ transformOrigin: 'left' }}
                              className="pointer-events-none absolute inset-x-0 top-1/2 h-[2px] -translate-y-1/2 rounded-full bg-[#FCA5A5]"
                            />
                          )}
                        </div>
                      </div>

                      {isRevealed &&
                        (isExactMatch ? (
                          <motion.span
                            initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.9 }}
                            animate={{ opacity: 1, scale: 1 }}
                            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                            className="math-chalk-text inline-flex shrink-0 items-center gap-1 text-xs font-bold text-[#86EFAC] sm:text-sm"
                          >
                            <Check className="h-3.5 w-3.5 stroke-[3]" />
                            Juste
                          </motion.span>
                        ) : (
                          <motion.span
                            initial={prefersReducedMotion ? false : { opacity: 0 }}
                            animate={{ opacity: 1 }}
                            transition={{ duration: 0.2 }}
                            className="math-chalk-text inline-flex shrink-0 items-center gap-1 text-xs font-bold text-[#FCA5A5] sm:text-sm"
                          >
                            <X className="h-3.5 w-3.5 stroke-[2.75]" />
                            Place #{myOfficial?.correctPosition ?? '?'}
                          </motion.span>
                        ))}
                    </div>

                    {/* RIGHT: Official ascending calculation */}
                    <div className={isRevealed && !isExactMatch ? 'block' : 'hidden md:block'}>
                      {isRevealed ? (
                        <motion.div
                          initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                          className={`flex h-full items-center justify-between gap-2 rounded-lg border px-3 py-2 ${
                            isExactMatch
                              ? 'border-[#86EFAC]/70 bg-[#86EFAC]/[0.12]'
                              : 'border-dashed border-[#FEF08A]/50 bg-white/[0.06]'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            {!isExactMatch && (
                              <span className="math-chalk-text text-xs font-bold text-[#FEF08A] md:hidden">
                                →
                              </span>
                            )}
                            <span
                              className={`math-chalk-text flex h-7 w-7 shrink-0 items-center justify-center rounded-md border text-sm font-bold ${
                                isExactMatch
                                  ? 'border-[#86EFAC]/75 bg-[#14532D]/70 text-[#BBF7D0]'
                                  : 'border-dashed border-[#FEF08A]/65 bg-white/[0.06] text-[#FEF08A]'
                              }`}
                            >
                              #{officialEntry.correctPosition}
                            </span>

                            {streamerMode && originalNum && (
                              <span
                                title={`Numéro fixe du chat Twitch : ${originalNum}`}
                                className="flex h-6 shrink-0 items-center justify-center rounded border border-[#C49BFF]/60 bg-[#2E1E54]/70 px-1.5 font-mono text-[11px] font-extrabold tabular-nums text-[#EFE7FF]"
                              >
                                N°{originalNum}
                              </span>
                            )}

                            <span className="math-chalk-text truncate text-base font-bold text-white sm:text-lg">
                              {officialEntry.title}
                            </span>
                          </div>

                          {officialResultText && (
                            <span className="math-chalk-text shrink-0 text-base font-bold text-[#FEF08A] sm:text-lg">
                              {officialResultText}
                            </span>
                          )}
                        </motion.div>
                      ) : (
                        <div className="flex h-full min-h-[46px] items-center gap-2 rounded-lg border border-dashed border-white/12 bg-black/10 px-3 py-2 opacity-35">
                          <span className="math-chalk-text flex h-7 w-7 items-center justify-center rounded-md border border-dashed border-white/25 text-sm font-bold text-white/60">
                            #{officialEntry.correctPosition}
                          </span>
                          <span className="h-2 w-24 rounded-full bg-white/15" />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* Blank copy progressive reveal */
          <div className="space-y-2 rounded-xl border border-dashed border-[#FEF08A]/40 bg-white/[0.04] p-3">
            <div className="math-chalk-text flex items-center justify-between border-b border-dashed border-white/20 pb-2 text-sm sm:text-base">
              <span className="font-bold text-[#FEF08A]">Bonne réponse</span>
              <span className="text-xs text-white/75 sm:text-sm">Du + petit au + grand</span>
            </div>

            <div className="space-y-2">
              {revealOrderResults.map((entry, idx) => {
                const isRevealed = idx < revealedCount;
                const originalNum = originalNumberById.get(entry.id);
                const resultText = entry.metricDisplay || '';

                if (!isRevealed) {
                  return (
                    <div
                      key={`math-blank-${entry.id}`}
                      className="flex min-h-[44px] items-center gap-2.5 rounded-lg border border-dashed border-white/12 bg-black/10 px-3 py-2 opacity-35"
                    >
                      <span className="math-chalk-text flex h-7 w-7 items-center justify-center rounded-md border border-dashed border-white/25 text-sm font-bold text-white/60">
                        #{entry.correctPosition}
                      </span>
                      <span className="h-2 w-28 rounded-full bg-white/15" />
                    </div>
                  );
                }

                return (
                  <motion.div
                    key={entry.id}
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                    className="flex items-center justify-between gap-2 rounded-lg border border-dashed border-white/35 bg-white/[0.05] px-3 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="math-chalk-text flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-dashed border-[#FEF08A]/65 bg-white/[0.06] text-sm font-bold text-[#FEF08A]">
                        #{entry.correctPosition}
                      </span>
                      {streamerMode && originalNum && (
                        <span className="flex h-6 shrink-0 items-center justify-center rounded border border-[#C49BFF]/60 bg-[#2E1E54]/70 px-1.5 font-mono text-[11px] font-extrabold tabular-nums text-[#EFE7FF]">
                          N°{originalNum}
                        </span>
                      )}
                      <span className="math-chalk-text truncate text-base font-bold text-white sm:text-lg">
                        {entry.title}
                      </span>
                    </div>
                    {resultText && (
                      <span className="math-chalk-text shrink-0 text-base font-bold text-[#FEF08A] sm:text-lg">
                        {resultText}
                      </span>
                    )}
                  </motion.div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ACTIVE QUESTION VIEW
  return (
    <div className="mt-4 space-y-3">
      {topChalkLine}

      {streamerMode && phase === 'QUESTION' && (
        <div className="flex items-start gap-2.5 rounded-xl border border-dashed border-[#D8BFFF]/45 bg-[#120E1F]/55 px-3.5 py-2.5 text-xs leading-relaxed text-[#EFE7FF]">
          <MessageSquare className="mt-0.5 h-4 w-4 shrink-0 text-[#D8BFFF]" />
          <p className="math-chalk-text text-sm sm:text-base">
            <strong className="font-bold text-white">Viewers :</strong> repérez le numéro fixe (
            <span className="font-mono font-bold text-[#D8BFFF]">N°1</span> à{' '}
            <span className="font-mono font-bold text-[#D8BFFF]">N°{items.length}</span>), puis
            envoyez les {items.length} chiffres dans le chat{' '}
            <strong className="text-[#FEF08A]">du plus petit (#1) au plus grand</strong> (ex :{' '}
            <span className="font-mono font-bold text-[#D8BFFF]">{exampleSeq.compact}</span> ou{' '}
            <span className="font-mono font-bold text-[#D8BFFF]">{exampleSeq.spaced}</span>).
          </p>
        </div>
      )}

      {/* Top anchor label */}
      <div className="math-chalk-text flex flex-wrap items-center justify-between gap-2 text-sm sm:text-base">
        <span className="inline-flex items-center gap-1.5 font-bold text-[#FEF08A]">
          <ArrowUp className="h-4 w-4" />
          1. Résultat le plus petit
        </span>
        <span className="text-white/80">
          {isCoarsePointer
            ? 'Glissez la poignée ou utilisez les flèches'
            : 'Glissez les calculs ou utilisez les flèches'}
        </span>
      </div>

      {/* Smooth GPU-composited Sortable Calculation Rows */}
      <div className="relative space-y-2.5">
        {orderedIds.map((id, idx) => {
          const item = itemById.get(id);
          if (!item) return null;
          const fixedNumber = originalNumberById.get(id);

          return (
            <MathOrderRow
              key={id}
              id={id}
              idx={idx}
              total={orderedIds.length}
              item={item}
              canDrag={canDrag}
              hasAnswered={hasAnswered}
              isDragging={draggingId === id}
              streamerMode={streamerMode}
              fixedNumber={fixedNumber}
              setItemRef={setItemRef}
              handleProps={getHandleProps(id)}
              rowProps={getRowProps(id)}
              onMove={moveItem}
            />
          );
        })}
      </div>

      {/* Bottom anchor & Chalk Validate CTA */}
      <div className="flex flex-col gap-3 pt-1.5 sm:flex-row sm:items-center sm:justify-between">
        <span className="math-chalk-text inline-flex items-center gap-1.5 text-sm font-bold text-white/85 sm:text-base">
          <ArrowDown className="h-4 w-4" />
          {orderedIds.length}. Résultat le plus grand
        </span>

        {phase === 'QUESTION' && !hasAnswered ? (
          <motion.button
            type="button"
            whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
            onClick={handleValidate}
            className="font-chalk inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-white/75 bg-[#F6F8F3] px-5 py-2.5 text-lg font-bold text-[#12301F] shadow-[0_3px_10px_rgba(0,0,0,0.45)] transition-colors hover:bg-white cursor-pointer sm:w-auto"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>Valider mon classement</span>
          </motion.button>
        ) : phase === 'QUESTION' && hasAnswered ? (
          <span className="math-chalk-text inline-flex items-center justify-center gap-2 rounded-xl border border-dashed border-[#FEF08A]/55 bg-white/[0.06] px-4 py-2 text-base font-bold text-[#FEF08A]">
            <Lock className="h-3.5 w-3.5 shrink-0" />
            <span>
              {streamerMode
                ? 'Classement verrouillé · Le chat continue de répondre'
                : 'Classement verrouillé · En attente des joueurs'}
            </span>
          </span>
        ) : null}
      </div>
    </div>
  );
});
