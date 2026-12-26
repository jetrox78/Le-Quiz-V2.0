import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  GripVertical,
  History,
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

interface HistoryNotebookFrameProps {
  children: ReactNode;
  className?: string;
  pencilActive?: boolean;
  pencilStep?: number;
  isReveal?: boolean;
}

/**
 * 3D faceted wooden school pencil SVG resting on the right margin of the notebook.
 * Interactive GPU-composited tilt reacts to card moves, drags, and reveal state.
 */
function Pencil3D({
  pencilActive = false,
  pencilStep = 0,
  isReveal = false,
  reducedMotion = false,
}: {
  pencilActive?: boolean;
  pencilStep?: number;
  isReveal?: boolean;
  reducedMotion?: boolean;
}) {
  const [nudgeCount, setNudgeCount] = useState(0);

  const stepOffsetY = (pencilStep % 4) * 10 - 12;
  const targetY = isReveal ? 18 : pencilActive ? -6 : stepOffsetY;
  const targetRotateZ = isReveal ? -11 : pencilActive ? -9 : -5 + ((pencilStep + nudgeCount) % 2 === 0 ? 0 : 1.5);
  const targetRotateY = pencilActive ? 14 : 6;
  const targetScale = pencilActive ? 1.03 : 1;

  return (
    <div
      aria-hidden="true"
      className="history-3d-pencil-wrap pointer-events-auto hidden select-none sm:flex sm:flex-col sm:items-center sm:justify-center"
    >
      <motion.div
        onClick={() => setNudgeCount((c) => c + 1)}
        title="Crayon du cahier"
        initial={false}
        animate={
          reducedMotion
            ? { y: 0, rotate: -5, scale: 1 }
            : {
                y: targetY,
                rotateZ: targetRotateZ,
                rotateY: targetRotateY,
                scale: targetScale,
              }
        }
        whileHover={reducedMotion ? undefined : { rotateZ: -12, y: targetY - 6, scale: 1.04 }}
        whileTap={reducedMotion ? undefined : { scale: 0.97, rotateZ: -3 }}
        transition={{ type: 'spring', stiffness: 260, damping: 22 }}
        className="history-3d-pencil-shadow cursor-pointer will-change-transform"
        style={{ transformStyle: 'preserve-3d' }}
      >
        <svg
          width="52"
          height="290"
          viewBox="0 0 56 320"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="h-[220px] w-[38px] lg:h-[270px] lg:w-[46px]"
        >
          <defs>
            <linearGradient id="pencil-eraser-3d" x1="12" y1="0" x2="44" y2="0" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#F9A8D4" />
              <stop offset="45%" stopColor="#F472B6" />
              <stop offset="100%" stopColor="#BE185D" />
            </linearGradient>
            <linearGradient id="pencil-ferrule-3d" x1="12" y1="0" x2="44" y2="0" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#CBD5E1" />
              <stop offset="28%" stopColor="#F8FAFC" />
              <stop offset="58%" stopColor="#94A3B8" />
              <stop offset="85%" stopColor="#64748B" />
              <stop offset="100%" stopColor="#475569" />
            </linearGradient>
            <linearGradient id="pencil-wood-cone" x1="12" y1="248" x2="44" y2="248" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#F6D5A9" />
              <stop offset="42%" stopColor="#E6B87D" />
              <stop offset="100%" stopColor="#A97442" />
            </linearGradient>
          </defs>

          {/* Top Pink Rubber Eraser (3D cylinder dome) */}
          <path
            d="M15 20C15 11.5 20.8 6 28 6C35.2 6 41 11.5 41 20V35H15V20Z"
            fill="url(#pencil-eraser-3d)"
          />
          <ellipse cx="28" cy="14" rx="9" ry="4" fill="#FBCFE8" opacity="0.45" />

          {/* Metallic Aluminum Ferrule with embossed crimps */}
          <rect x="14.5" y="34" width="27" height="24" rx="1.5" fill="url(#pencil-ferrule-3d)" />
          <rect x="14.5" y="38.5" width="27" height="2" fill="#334155" opacity="0.32" />
          <rect x="14.5" y="44" width="27" height="2" fill="#FFFFFF" opacity="0.42" />
          <rect x="14.5" y="49.5" width="27" height="2" fill="#334155" opacity="0.32" />
          {/* Crimson lacquer collar band */}
          <rect x="14.5" y="56" width="27" height="4" fill="#B91C1C" />

          {/* 3D Hexagonal Barrel — 3 Distinct Lit/Mid/Shaded Facets */}
          {/* Left Sunlit Facet */}
          <polygon points="14.5,60 22.5,60 22.5,248 14.5,248" fill="#FCD34D" />
          {/* Subtle wood bevel highlight */}
          <rect x="16" y="60" width="2" height="188" fill="#FEF3C7" opacity="0.55" />

          {/* Center Main Facet */}
          <polygon points="22.5,60 34.5,60 34.5,248 22.5,248" fill="#F59E0B" />
          {/* Crisp engraved gold-black school pencil stamp along center facet */}
          <text
            x="28.5"
            y="156"
            textAnchor="middle"
            fill="#451A03"
            fontSize="7.5"
            fontWeight="700"
            letterSpacing="1.6"
            transform="rotate(-90 28.5 156)"
            opacity="0.72"
            style={{ fontFamily: 'var(--font-mono)' }}
          >
            HB · N°2 · HISTOIRE
          </text>

          {/* Right Shaded Facet */}
          <polygon points="34.5,60 41.5,60 41.5,248 34.5,248" fill="#B45309" />
          {/* Crisp facet seam hairlines */}
          <line x1="22.5" y1="60" x2="22.5" y2="248" stroke="#92400E" strokeWidth="0.7" opacity="0.55" />
          <line x1="34.5" y1="60" x2="34.5" y2="248" stroke="#78350F" strokeWidth="0.8" opacity="0.6" />

          {/* Sharpened Scalloped Wood Collar */}
          <path
            d="M14.5 248 Q18.5 243 22.5 248 Q28.5 242 34.5 248 Q38 244 41.5 248 L31.6 293 L24.4 293 Z"
            fill="url(#pencil-wood-cone)"
          />
          {/* Subtle cone grain lines */}
          <line x1="22.5" y1="248" x2="26.2" y2="293" stroke="#92400E" strokeWidth="0.6" opacity="0.35" />
          <line x1="34.5" y1="248" x2="29.8" y2="293" stroke="#78350F" strokeWidth="0.7" opacity="0.45" />

          {/* Sharpened Graphite Lead Tip */}
          <polygon points="24.4,293 31.6,293 28,312" fill="#1E293B" />
          <polygon points="25.2,293 27.6,293 28,310" fill="#475569" opacity="0.65" />
        </svg>
      </motion.div>
    </div>
  );
}

/**
 * Gridded French school notebook ("cahier à petits carreaux") with left spiral rings
 * and a 3D pencil resting along the right edge.
 */
export function HistoryNotebookFrame({
  children,
  className = '',
  pencilActive = false,
  pencilStep = 0,
  isReveal = false,
}: HistoryNotebookFrameProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());

  return (
    <div className={`history-notebook-cover rounded-2xl p-2 sm:p-3.5 ${className}`}>
      <div className="relative">
        {/* Left Metallic Spiral Rings (Desktop / Tablet) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-4 -left-1 z-20 hidden w-5 flex-col justify-between py-2 sm:flex"
        >
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="relative flex items-center">
              <span className="block h-3 w-3 rounded-full border border-slate-500/70 bg-[#131B29] shadow-[inset_0_1px_2px_rgba(0,0,0,0.85)]" />
              <span className="-ml-3.5 block h-2 w-5 rounded-full border border-slate-300/60 bg-gradient-to-b from-slate-200 via-slate-400 to-slate-700 shadow-[0_2px_3px_rgba(0,0,0,0.6)]" />
            </div>
          ))}
        </div>

        {/* Gridded Cream Notebook Page */}
        <div className="history-notebook-paper rounded-xl pl-10 pr-3.5 py-4 sm:pl-[66px] sm:pr-16 sm:py-5 lg:pr-[76px]">
          {/* Small Binder Margin Holes on Left */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-6 left-2 flex flex-col justify-between py-3 sm:hidden"
          >
            {Array.from({ length: 5 }).map((_, idx) => (
              <span
                key={idx}
                className="block h-2.5 w-2.5 rounded-full border border-slate-400/70 bg-[#1B2537] shadow-[inset_0_1px_2px_rgba(0,0,0,0.65)]"
              />
            ))}
          </div>

          <div className="relative z-10 min-w-0">{children}</div>

          {/* 3D School Pencil resting cleanly in the right margin */}
          <div className="pointer-events-none absolute inset-y-0 right-1.5 z-20 flex items-center justify-center sm:right-2.5 lg:right-3.5">
            <Pencil3D
              pencilActive={pencilActive}
              pencilStep={pencilStep}
              isReveal={isReveal}
              reducedMotion={prefersReducedMotion}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

interface HistoryOrderStageProps {
  questionId: string;
  prompt?: string;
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

export function detectHistoryDirection(prompt?: string): 'asc' | 'desc' {
  const lower = (prompt ?? '').toLowerCase();
  if (
    lower.includes('plus récent au plus ancien') ||
    lower.includes('du + récent') ||
    lower.includes('du plus récent')
  ) {
    return 'desc';
  }
  return 'asc';
}

function buildExampleSequence(count: number): { compact: string; spaced: string } {
  const sample =
    count === 5
      ? [3, 1, 5, 2, 4]
      : count === 4
        ? [3, 1, 4, 2]
        : count === 3
          ? [2, 3, 1]
          : Array.from({ length: count }, (_, i) => count - i);
  return {
    compact: sample.join(''),
    spaced: sample.join(' '),
  };
}

function HistoryOrderRow({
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
      className={`history-ink-card group relative flex items-center justify-between gap-2 rounded-lg px-2.5 py-2.5 select-none sm:gap-3 sm:px-3.5 sm:py-3 ${
        canDrag ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
      } ${hasAnswered ? 'border-[#1D4ED8]/50 bg-[#EFF6FF]/95' : ''}`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
        <div
          {...(canDrag ? handleProps : {})}
          className={`flex shrink-0 items-center gap-1.5 ${
            canDrag
              ? 'min-h-[48px] -my-2.5 -ml-2.5 py-2.5 pl-2.5 pr-2 touch-none select-none cursor-grab active:cursor-grabbing sm:-ml-3 sm:pl-3 sm:pr-2.5'
              : ''
          }`}
        >
          {canDrag && (
            <GripVertical
              aria-hidden="true"
              className={`h-4 w-4 transition-colors ${
                isDragging ? 'text-[#1D4ED8]' : 'text-slate-400 group-hover:text-[#1E3A8A]'
              }`}
            />
          )}
          <span
            className={`font-ink-script flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 text-base font-bold tabular-nums transition-colors ${
              isDragging
                ? 'border-[#1D4ED8] bg-[#DBEAFE] text-[#1E3A8A]'
                : 'border-[#DC2626]/65 bg-[#FFF5F5] text-[#B91C1C]'
            }`}
          >
            #{idx + 1}
          </span>
        </div>

        {streamerMode && fixedNumber !== undefined && (
          <span
            title={`Numéro fixe pour le chat Twitch : ${fixedNumber}`}
            className="flex h-7 min-w-[38px] shrink-0 items-center justify-center rounded-md border border-[#7C3AED]/60 bg-[#F3E8FF] px-1.5 font-mono text-xs font-extrabold tabular-nums text-[#5B21B6]"
          >
            N°{fixedNumber}
          </span>
        )}

        <p className="font-ink min-w-0 flex-1 text-[17px] leading-snug tracking-[0.01em] text-[#14347D] break-words sm:text-[20px]">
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
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#1E3A8A]/25 bg-white text-[#1E3A8A] transition-colors hover:border-[#1D4ED8]/60 hover:bg-[#EFF6FF] active:scale-95 disabled:cursor-not-allowed disabled:opacity-25 cursor-pointer sm:h-8 sm:w-8"
          >
            <ArrowUp className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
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
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#1E3A8A]/25 bg-white text-[#1E3A8A] transition-colors hover:border-[#1D4ED8]/60 hover:bg-[#EFF6FF] active:scale-95 disabled:cursor-not-allowed disabled:opacity-25 cursor-pointer sm:h-8 sm:w-8"
          >
            <ArrowDown className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

export const HistoryOrderStage = memo(function HistoryOrderStage({
  questionId,
  prompt,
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
}: HistoryOrderStageProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [isCoarsePointer] = useState(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches,
  );
  const [orderedIds, setOrderedIds] = useState<string[]>(() => items.map((item) => item.id));
  const [hasInteracted, setHasInteracted] = useState(false);
  const [pencilStep, setPencilStep] = useState(0);
  const draftTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingFlushRef = useRef<{ questionId: string; orderedIds: string[] } | null>(null);

  const direction = useMemo(() => detectHistoryDirection(prompt), [prompt]);

  const itemById = useMemo(
    () => new Map(items.map((item) => [item.id, item])),
    [items],
  );

  // Fixed N°1..N°5 number bound to initial order for Streamer chat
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
    setPencilStep(0);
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
    setPencilStep((s) => s + 1);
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

  const moveItem = (index: number, dir: -1 | 1) => {
    if (!canDrag) return;
    const target = index + dir;
    if (target < 0 || target >= orderedIds.length) return;
    prepareMoveFlip();
    const next = [...orderedIds];
    [next[index], next[target]] = [next[target], next[index]];
    setOrderedIds(next);
    setPencilStep((s) => s + 1);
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

  const topDirectionLabel = direction === 'desc' ? '1. Le plus récent' : '1. Le plus ancien';
  const bottomDirectionLabel =
    direction === 'desc'
      ? `${orderedIds.length}. Le plus ancien`
      : `${orderedIds.length}. Le plus récent`;
  const shortOrderDirectionLabel =
    direction === 'desc' ? 'Du + récent au + ancien' : 'Du + ancien au + récent';

  const topNotebookHeader = (
    <div className="border-b-2 border-[#1E3A8A]/20 pb-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2 text-sm sm:text-base">
          <History className="h-4 w-4 shrink-0 text-[#B91C1C]" aria-hidden="true" />
          <span className="font-ink text-[#475569]">Chapitre :</span>
          <strong className="font-ink-script truncate text-xl font-bold text-[#14347D] sm:text-2xl">
            {genreLabel || 'Chronologie'}
          </strong>
        </div>
        <span className="font-mono text-[11px] font-bold tabular-nums text-[#475569] sm:text-xs">
          2 pts par date bien placée
        </span>
      </div>

      {/* Animated Teacher Ink Underline Stroke */}
      <svg
        viewBox="0 0 320 8"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="mt-1 h-1.5 w-44 max-w-full overflow-visible"
      >
        <motion.path
          d="M2 5 Q 85 1, 170 4.5 T 318 3.5"
          fill="none"
          stroke="#DC2626"
          strokeWidth="2.4"
          strokeLinecap="round"
          initial={prefersReducedMotion ? false : { pathLength: 0, opacity: 0.4 }}
          animate={{ pathLength: 1, opacity: 0.8 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        />
      </svg>
    </div>
  );

  // REVEAL VIEW: Progressive Step-by-Step Teacher Correction inside the Gridded Notebook
  if (phase === 'REVEAL' && revealOrderResults && revealOrderResults.length > 0) {
    const officialById = new Map(revealOrderResults.map((r) => [r.id, r]));
    const totalCount = revealOrderResults.length;
    const stampGood = liveCorrectCount === totalCount;

    return (
      <div className="mt-2.5 space-y-2.5">
        {topNotebookHeader}

        {/* Calm Live Score Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-[#1E3A8A]/20 pb-2">
          {comparedOrder ? (
            <>
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-ink text-base font-bold text-[#14347D] sm:text-lg">
                  {!isComplete
                    ? `Correction · ${revealedCount}/${totalCount}`
                    : stampGood
                      ? `Sans-faute · ${liveCorrectCount}/${totalCount}`
                      : `${liveCorrectCount}/${totalCount} bien replacé${liveCorrectCount > 1 ? 's' : ''}`}
                </span>
                {!isComplete && (
                  <button
                    type="button"
                    onClick={skipReveal}
                    className="font-ink inline-flex min-h-[38px] items-center rounded-md border border-[#1E3A8A]/20 bg-white/75 px-3 py-1.5 text-xs font-semibold text-[#1E3A8A] transition-colors hover:bg-[#EFF6FF] cursor-pointer sm:min-h-0 sm:px-2 sm:py-0.5"
                  >
                    Tout afficher
                  </button>
                )}
              </div>

              <span
                className={`font-ink-script inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-0.5 text-base font-bold tabular-nums transition-colors duration-300 ${
                  isComplete && stampGood
                    ? 'border-[#16A34A]/65 bg-[#DCFCE7]/85 text-[#166534]'
                    : isComplete
                      ? 'border-[#B91C1C]/45 bg-[#FEE2E2]/70 text-[#991B1B]'
                      : 'border-[#1E3A8A]/25 bg-white/80 text-[#14347D]'
                }`}
              >
                +{liveCorrectCount * 2} pts
              </span>
            </>
          ) : (
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              <span className="font-ink text-base text-[#475569] sm:text-lg">
                Copie blanche — aucun classement validé dans le temps imparti.
              </span>
              {!isComplete && (
                <button
                  type="button"
                  onClick={skipReveal}
                  className="font-ink inline-flex min-h-[38px] items-center rounded-md border border-[#1E3A8A]/20 bg-white/75 px-3 py-1.5 text-xs font-semibold text-[#1E3A8A] transition-colors hover:bg-[#EFF6FF] cursor-pointer sm:min-h-0 sm:px-2 sm:py-0.5"
                >
                  Tout afficher
                </button>
              )}
            </div>
          )}
        </div>

        {comparedOrder ? (
          <div className="space-y-1.5">
            {/* Column Headers */}
            <div className="hidden md:grid md:grid-cols-2 md:gap-3">
              <div className="flex items-center justify-between border-b border-[#1E3A8A]/15 px-1 pb-1">
                <span className="font-ink-script text-lg font-bold text-[#14347D]">Ta copie</span>
              </div>
              <div className="flex items-center justify-between border-b border-[#1E3A8A]/15 px-1 pb-1">
                <span className="font-ink-script text-lg font-bold text-[#B91C1C]">
                  Corrigé chronologique
                </span>
                <span className="font-ink text-xs font-bold text-[#475569]">
                  {shortOrderDirectionLabel}
                </span>
              </div>
            </div>
            <div className="flex items-center justify-between border-b border-[#1E3A8A]/15 pb-1 md:hidden">
              <span className="font-ink-script text-base font-bold text-[#14347D]">
                Ta copie & corrigé
              </span>
              <span className="font-ink text-xs font-bold text-[#475569]">
                {shortOrderDirectionLabel}
              </span>
            </div>

            {/* Row-by-Row Calm Paired Reveal */}
            <div className="space-y-2">
              {revealOrderResults.map((officialEntry, idx) => {
                const myId = comparedOrder[idx];
                const myOfficialMeta = officialById.get(myId);
                const myFallbackItem = itemById.get(myId);
                const myTitle = myOfficialMeta?.title ?? myFallbackItem?.title ?? '—';
                const myDateLabel = myOfficialMeta?.metricDisplay || '';

                const isRevealed = idx < revealedCount;
                const isInspecting = idx === activeIndex;
                const isExactMatch = myId === officialEntry.id;

                const officialDateLabel = officialEntry.metricDisplay || '';
                const originalNum = originalNumberById.get(officialEntry.id);

                return (
                  <div
                    key={`pair-${idx}-${officialEntry.id}`}
                    className="grid grid-cols-1 items-stretch gap-1.5 md:grid-cols-2 md:gap-3"
                  >
                    {/* LEFT: Player's Guess for Slot #idx+1 */}
                    <div
                      className={`rounded-lg border px-2.5 py-1.5 transition-[background-color,border-color,opacity] duration-300 ease-out ${
                        isRevealed
                          ? isExactMatch
                            ? 'border-[#16A34A]/55 bg-[#ECFDF5] opacity-100'
                            : 'border-[#DC2626]/45 bg-[#FEF2F2] opacity-100'
                          : isInspecting
                            ? 'border-[#1D4ED8]/55 bg-[#EFF6FF]/90 opacity-100'
                            : 'border-[#1E3A8A]/15 bg-white/70 opacity-55'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span
                            className={`font-ink-script flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-xs font-bold tabular-nums transition-colors duration-300 ${
                              isRevealed
                                ? isExactMatch
                                  ? 'border-[#16A34A] bg-[#DCFCE7] text-[#166534]'
                                  : 'border-[#DC2626] bg-[#FEE2E2] text-[#991B1B]'
                                : isInspecting
                                  ? 'border-[#1D4ED8]/70 bg-[#DBEAFE] text-[#1E3A8A]'
                                  : 'border-[#1E3A8A]/25 bg-white text-[#475569]'
                            }`}
                          >
                            #{idx + 1}
                          </span>
                          {isRevealed && myDateLabel && (
                            <span className="truncate font-mono text-[11px] font-bold tabular-nums text-[#475569]">
                              {myDateLabel}
                            </span>
                          )}
                        </div>

                        {isRevealed &&
                          (isExactMatch ? (
                            <motion.span
                              initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.9 }}
                              animate={{ opacity: 1, scale: 1 }}
                              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                              className="font-ink inline-flex shrink-0 items-center gap-1 text-xs font-bold whitespace-nowrap text-[#15803D]"
                            >
                              <Check className="h-3.5 w-3.5 stroke-[3]" />
                              Juste
                            </motion.span>
                          ) : (
                            <motion.span
                              initial={prefersReducedMotion ? false : { opacity: 0 }}
                              animate={{ opacity: 1 }}
                              transition={{ duration: 0.2 }}
                              className="font-ink inline-flex shrink-0 items-center gap-1 text-xs font-bold whitespace-nowrap text-[#B91C1C]"
                            >
                              <X className="h-3.5 w-3.5 stroke-[2.75]" />
                              Place #{myOfficialMeta?.correctPosition ?? '?'}
                            </motion.span>
                          ))}
                      </div>

                      <div className="relative mt-0.5">
                        <p
                          className={`font-ink text-[14.5px] leading-[1.24] break-words transition-colors duration-300 sm:text-[15.5px] ${
                            isRevealed && !isExactMatch
                              ? 'text-[#7F1D1D]/70'
                              : 'text-[#0F172A]'
                          }`}
                        >
                          {myTitle}
                        </p>

                        {/* Smooth Red Pen Strikethrough */}
                        {isRevealed && !isExactMatch && (
                          <motion.div
                            aria-hidden="true"
                            initial={prefersReducedMotion ? { scaleX: 1 } : { scaleX: 0 }}
                            animate={{ scaleX: 1 }}
                            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                            style={{ transformOrigin: 'left' }}
                            className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2"
                          >
                            <svg
                              viewBox="0 0 200 6"
                              preserveAspectRatio="none"
                              className="h-1.5 w-full overflow-visible"
                            >
                              <path
                                d="M0 3.5 Q 55 1.2, 110 3.8 T 200 2.6"
                                fill="none"
                                stroke="#DC2626"
                                strokeWidth="2.2"
                                strokeLinecap="round"
                              />
                            </svg>
                          </motion.div>
                        )}
                      </div>
                    </div>

                    {/* RIGHT: Official Chronological Answer for Slot #idx+1 */}
                    <div
                      className={
                        isRevealed && !isExactMatch ? 'block' : 'hidden md:block'
                      }
                    >
                      {isRevealed ? (
                        <motion.div
                          initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                          className={`h-full rounded-lg border px-2.5 py-1.5 ${
                            isExactMatch
                              ? 'border-[#16A34A]/55 bg-[#ECFDF5]'
                              : 'border-[#1E3A8A]/25 bg-[#FFFDF7] shadow-[0_1px_4px_rgba(30,58,138,0.06)]'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <div className="flex min-w-0 items-center gap-1.5">
                              {!isExactMatch && (
                                <span className="font-ink text-[11px] font-bold text-[#B91C1C] md:hidden">
                                  Bonne réponse :
                                </span>
                              )}
                              <span
                                className={`font-ink-script flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-xs font-bold tabular-nums ${
                                  isExactMatch
                                    ? 'border-[#16A34A] bg-[#DCFCE7] text-[#166534]'
                                    : 'border-[#1D4ED8]/55 bg-[#EFF6FF] text-[#1E3A8A]'
                                }`}
                              >
                                #{officialEntry.correctPosition}
                              </span>
                              {officialDateLabel && (
                                <span className="rounded border border-[#DC2626]/25 bg-[#FEF2F2] px-1.5 py-0.5 font-mono text-[11px] font-extrabold leading-none tabular-nums text-[#B91C1C]">
                                  {officialDateLabel}
                                </span>
                              )}
                            </div>

                            <div className="flex shrink-0 items-center gap-1">
                              {streamerMode && originalNum && (
                                <span
                                  title={`Numéro fixe du chat Twitch : ${originalNum}`}
                                  className="inline-flex h-4.5 items-center rounded border border-[#7C3AED]/55 bg-[#F3E8FF] px-1 font-mono text-[10px] font-extrabold tabular-nums text-[#5B21B6]"
                                >
                                  N°{originalNum}
                                </span>
                              )}
                              {isExactMatch && (
                                <Check
                                  aria-label="Bien placé"
                                  className="h-3.5 w-3.5 shrink-0 stroke-[3] text-[#15803D]"
                                />
                              )}
                            </div>
                          </div>

                          <p className="font-ink mt-0.5 text-[14.5px] leading-[1.24] text-[#14347D] break-words sm:text-[15.5px]">
                            {officialEntry.title}
                          </p>
                        </motion.div>
                      ) : (
                        <div className="flex h-full min-h-[54px] items-center gap-2 rounded-lg border border-[#1E3A8A]/10 bg-[#FFFDF7]/45 px-2.5 py-1.5 opacity-40">
                          <span className="font-ink-script flex h-5 w-5 items-center justify-center rounded-full border border-[#1E3A8A]/20 text-xs font-bold text-[#64748B]">
                            #{officialEntry.correctPosition}
                          </span>
                          <span className="h-2 w-24 rounded-full bg-[#1E3A8A]/10" />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* Blank copy: calm progressive timeline */
          <div className="space-y-1.5 rounded-xl border border-[#1E3A8A]/20 bg-[#FFFDF7]/90 p-2.5">
            <div className="flex items-center justify-between gap-2 border-b border-[#1E3A8A]/15 pb-1.5">
              <span className="font-ink-script text-lg font-bold text-[#B91C1C]">
                Corrigé chronologique
              </span>
              <span className="font-ink text-xs font-bold text-[#475569]">
                {shortOrderDirectionLabel}
              </span>
            </div>

            <div className="relative space-y-1.5 pl-2.5">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-3 bottom-3 left-[9px] w-[1.5px] bg-[#1E3A8A]/20"
              />
              {revealOrderResults.map((entry, idx) => {
                const isRevealed = idx < revealedCount;
                const originalNum = originalNumberById.get(entry.id);
                const dateLabel = entry.metricDisplay || '';

                if (!isRevealed) {
                  return (
                    <div
                      key={`blank-${entry.id}`}
                      className="flex min-h-[44px] items-center gap-2 rounded-lg border border-[#1E3A8A]/10 bg-white/45 px-2.5 py-1.5 opacity-40"
                    >
                      <span className="font-ink-script flex h-5 w-5 items-center justify-center rounded-full border border-[#1E3A8A]/20 text-xs font-bold text-[#64748B]">
                        #{entry.correctPosition}
                      </span>
                      <span className="h-2 w-28 rounded-full bg-[#1E3A8A]/10" />
                    </div>
                  );
                }

                return (
                  <motion.div
                    key={entry.id}
                    initial={prefersReducedMotion ? false : { opacity: 0, x: 8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                    className="relative rounded-lg border border-[#1E3A8A]/20 bg-white/95 px-2.5 py-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="font-ink-script flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#1D4ED8]/55 bg-[#EFF6FF] text-xs font-bold tabular-nums text-[#1E3A8A]">
                          #{entry.correctPosition}
                        </span>
                        {dateLabel && (
                          <span className="rounded border border-[#DC2626]/30 bg-[#FEF2F2] px-1.5 py-0.5 font-mono text-[11px] font-extrabold leading-none tabular-nums text-[#B91C1C]">
                            {dateLabel}
                          </span>
                        )}
                      </div>
                      {streamerMode && originalNum && (
                        <span className="inline-flex h-4.5 items-center rounded border border-[#7C3AED]/55 bg-[#F3E8FF] px-1 font-mono text-[10px] font-extrabold tabular-nums text-[#5B21B6]">
                          N°{originalNum}
                        </span>
                      )}
                    </div>
                    <p className="font-ink mt-0.5 text-[14.5px] leading-[1.24] text-[#14347D] break-words sm:text-[15.5px]">
                      {entry.title}
                    </p>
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
      {topNotebookHeader}

      {streamerMode && phase === 'QUESTION' && (
        <div className="flex items-start gap-2.5 rounded-xl border border-[#7C3AED]/40 bg-[#F5F3FF] px-3.5 py-2.5 text-xs leading-relaxed text-[#3B0764]">
          <MessageSquare className="mt-0.5 h-4 w-4 shrink-0 text-[#6D28D9]" />
          <p className="font-ink text-sm sm:text-base">
            <strong className="font-bold text-[#4C1D95]">Viewers :</strong> repérez le numéro fixe (
            <span className="font-mono font-bold text-[#5B21B6]">N°1</span> à{' '}
            <span className="font-mono font-bold text-[#5B21B6]">N°{items.length}</span>), puis
            envoyez les {items.length} chiffres dans le chat{' '}
            <strong className="text-[#14347D]">{shortOrderDirectionLabel.toLowerCase()}</strong>{' '}
            (ex : <span className="font-mono font-bold text-[#5B21B6]">{exampleSeq.compact}</span>{' '}
            ou <span className="font-mono font-bold text-[#5B21B6]">{exampleSeq.spaced}</span>).
          </p>
        </div>
      )}

      {/* Top anchor label */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="font-ink inline-flex items-center gap-1.5 font-bold text-[#B91C1C] sm:text-base">
          <ArrowUp className="h-4 w-4" />
          {topDirectionLabel}
        </span>
        <span className="font-ink text-xs text-[#475569] sm:text-sm">
          {isCoarsePointer
            ? 'Glissez la poignée ou utilisez les flèches'
            : 'Glissez les événements ou utilisez les flèches'}
        </span>
      </div>

      {/* Smooth Draggable Handwritten Event Strips */}
      <div className="relative space-y-2">
        {orderedIds.map((id, idx) => {
          const item = itemById.get(id);
          if (!item) return null;
          const fixedNumber = originalNumberById.get(id);

          return (
            <HistoryOrderRow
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

      {/* Bottom anchor & Validate CTA */}
      <div className="flex flex-col gap-3 pt-1.5 sm:flex-row sm:items-center sm:justify-between">
        <span className="font-ink inline-flex items-center gap-1.5 text-sm font-bold text-[#475569] sm:text-base">
          <ArrowDown className="h-4 w-4" />
          {bottomDirectionLabel}
        </span>

        {phase === 'QUESTION' && !hasAnswered ? (
          <motion.button
            type="button"
            whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
            onClick={handleValidate}
            className={`${
              streamerMode
                ? 'launch-btn-twitch'
                : 'border border-[#1E3A8A] bg-[#1D4ED8] text-white shadow-[0_2px_6px_rgba(15,23,42,0.28)] hover:bg-[#1E40AF]'
            } inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-sm font-extrabold transition-colors cursor-pointer sm:w-auto`}
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>Valider mon classement</span>
          </motion.button>
        ) : phase === 'QUESTION' && hasAnswered ? (
          <span className="font-ink inline-flex items-center justify-center gap-2 rounded-lg border-2 border-[#1D4ED8]/50 bg-[#EFF6FF] px-4 py-2 text-base font-bold text-[#1E3A8A]">
            <Lock className="h-3.5 w-3.5 shrink-0" />
            <span>
              {streamerMode
                ? 'Copie rendue · Le chat continue de répondre'
                : 'Copie rendue · En attente des joueurs'}
            </span>
          </span>
        ) : null}
      </div>

      {/* Subtle internal pencil step indicator trigger for parent frame if mounted standalone */}
      <span className="sr-only" data-pencil-step={pencilStep} data-dragging={Boolean(draggingId)} />
    </div>
  );
});
