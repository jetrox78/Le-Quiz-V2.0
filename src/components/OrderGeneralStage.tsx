import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Globe2,
  GripVertical,
  Lock,
  Maximize2,
  MessageSquare,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { COUNTRY_BY_CODE, formatPopulationFr } from '../shared/orderCountries.ts';
import type { OrderMusicItem, OrderRevealResult, RoomPhase } from '../shared/types.ts';
import { useProgressiveOrderReveal } from '../utils/useProgressiveOrderReveal.ts';
import { useSmoothSortable } from '../utils/useSmoothSortable.ts';
import { CountryFlag } from './CountryFlag.tsx';

interface OrderGeneralStageProps {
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

const DEFAULT_COLORS = ['#60A5FA', '#F8FAFC', '#38BDF8'];

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '').trim();
  let full = clean;
  if (clean.length === 3) {
    full = clean
      .split('')
      .map((c) => c + c)
      .join('');
  }
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    return `rgba(148, 163, 184, ${alpha})`;
  }
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function getBrightAccentColor(colors: string[]): string {
  for (const hex of colors) {
    const clean = hex.replace('#', '').trim();
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) continue;
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    if (luminance > 0.22 && luminance < 0.94) return hex;
  }
  return (
    colors.find((c) => c.toLowerCase() !== '#111111' && c.toLowerCase() !== '#000000') ??
    '#60A5FA'
  );
}

function buildMultiStopGradient(colors: string[], angle = '90deg'): string {
  const palette = colors.length > 0 ? colors : DEFAULT_COLORS;
  if (palette.length === 1) {
    return `linear-gradient(${angle}, ${palette[0]}, ${palette[0]})`;
  }
  const stops = palette.map((c, idx) => {
    const pct = Math.round((idx / (palette.length - 1)) * 100);
    return `${c} ${pct}%`;
  });
  return `linear-gradient(${angle}, ${stops.join(', ')})`;
}

/**
 * Soft localized top hairline accent that fades smoothly into the neutral card border,
 * preserving each country's flag identity without flooding the card with saturated color.
 */
function buildSoftTopAccent(colors: string[]): string {
  const palette = (colors.length > 0 ? colors : DEFAULT_COLORS).slice(0, 3);
  if (palette.length === 1) {
    return `linear-gradient(90deg, ${hexToRgba(palette[0], 0.72)} 0%, ${hexToRgba(
      palette[0],
      0.22,
    )} 26%, transparent 54%)`;
  }
  if (palette.length === 2) {
    return `linear-gradient(90deg, ${hexToRgba(palette[0], 0.72)} 0%, ${hexToRgba(
      palette[1],
      0.58,
    )} 18%, transparent 48%)`;
  }
  return `linear-gradient(90deg, ${hexToRgba(palette[0], 0.72)} 0%, ${hexToRgba(
    palette[1],
    0.55,
  )} 14%, ${hexToRgba(palette[2], 0.5)} 28%, transparent 52%)`;
}

function resolveCountryVisuals(item: {
  countryCode?: string;
  flagColors?: string[];
  subtitle?: string;
  artist?: string;
}): {
  code?: string;
  colors: string[];
  accentColor: string;
  subtitle: string;
  isCountry: boolean;
} {
  const catalogEntry = item.countryCode
    ? COUNTRY_BY_CODE.get(item.countryCode.toUpperCase())
    : undefined;
  const colors =
    item.flagColors && item.flagColors.length > 0
      ? item.flagColors
      : catalogEntry
        ? [...catalogEntry.flagColors]
        : DEFAULT_COLORS;
  const subtitle = item.subtitle || item.artist || catalogEntry?.region || '';
  return {
    code: item.countryCode || catalogEntry?.code,
    colors,
    accentColor: getBrightAccentColor(colors),
    subtitle,
    isCountry: Boolean(item.countryCode || catalogEntry),
  };
}

function getSlotBadgeClass(slotIndex: number): string {
  if (slotIndex === 0) {
    return 'border-amber-400/35 bg-amber-400/12 text-amber-300';
  }
  if (slotIndex === 1) {
    return 'border-slate-300/25 bg-slate-300/10 text-slate-200';
  }
  if (slotIndex === 2) {
    return 'border-orange-400/25 bg-orange-400/10 text-orange-300';
  }
  return 'border-white/[0.08] bg-white/[0.04] text-slate-400';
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

function OrderGeneralRow({
  id,
  idx,
  total,
  item,
  visuals,
  fixedNumber,
  canDrag,
  hasAnswered,
  isDragging,
  streamerMode,
  setItemRef,
  handleProps,
  rowProps,
  onMove,
}: {
  id: string;
  idx: number;
  total: number;
  item: Omit<OrderMusicItem, 'rank' | 'metricValue' | 'metricDisplay'>;
  visuals: ReturnType<typeof resolveCountryVisuals>;
  fixedNumber?: number;
  canDrag: boolean;
  hasAnswered: boolean;
  isDragging: boolean;
  streamerMode: boolean;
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
      style={{
        backgroundImage: `radial-gradient(ellipse 130px 76px at 88px 50%, ${hexToRgba(
          visuals.accentColor,
          isDragging ? 0.11 : 0.075,
        )} 0%, transparent 100%)`,
      }}
      className={`group relative flex items-center justify-between gap-2 overflow-hidden rounded-xl border px-2.5 py-2.5 select-none sm:gap-3.5 sm:px-4 sm:py-3 ${
        isDragging
          ? streamerMode
            ? 'border-[#A970FF]/65 bg-[#1B1530] shadow-[0_14px_28px_rgba(0,0,0,0.55)] transition-none'
            : 'border-white/25 bg-[#161F35] shadow-[0_14px_28px_rgba(0,0,0,0.55)] transition-none'
          : streamerMode
            ? hasAnswered
              ? 'border-[#9146FF]/35 bg-[#141022] transition-colors duration-150'
              : 'border-white/[0.08] bg-[#120E1E] hover:border-white/[0.16] hover:bg-[#171227] transition-colors duration-150'
            : hasAnswered
              ? 'border-amber-400/35 bg-[#111726] transition-colors duration-150'
              : 'border-white/[0.08] bg-[#0F1422] hover:border-white/[0.16] hover:bg-[#131A2C] transition-colors duration-150'
      } ${canDrag ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'}`}
    >
      {/* Delicate soft flag-color top hairline fading smoothly into the matte border */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 top-0 h-[1.5px] transition-opacity duration-150 ${
          isDragging ? 'opacity-100' : 'opacity-75 group-hover:opacity-100'
        }`}
        style={{ background: buildSoftTopAccent(visuals.colors) }}
      />

      <div className="relative z-10 flex min-w-0 flex-1 items-center gap-2 sm:gap-3.5">
        {/* Expanded Drag Grip + Calm Matte Rank Slot */}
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
                isDragging ? 'text-white' : 'text-slate-500 group-hover:text-slate-300'
              }`}
            />
          )}
          <span
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border font-mono text-xs font-extrabold tabular-nums transition-colors duration-150 ${getSlotBadgeClass(
              idx,
            )}`}
          >
            #{idx + 1}
          </span>
        </div>

        {/* Fixed Twitch Viewer Badge (Streamer Mode) */}
        {streamerMode && fixedNumber !== undefined && (
          <span
            title={`Numéro fixe pour le chat Twitch : ${fixedNumber}`}
            className="flex h-8 min-w-[40px] shrink-0 items-center justify-center rounded-lg border border-[#A970FF]/50 bg-[#9146FF]/18 px-1.5 font-mono text-xs font-black tabular-nums text-[#EFE7FF] sm:min-w-[44px] sm:px-2 sm:text-sm"
          >
            N°{fixedNumber}
          </span>
        )}

        {/* Crisp Flag Emblem */}
        {visuals.isCountry ? (
          <div className="shrink-0 transition-transform duration-150 group-hover:scale-[1.03]">
            <CountryFlag
              code={visuals.code}
              colors={visuals.colors}
              className="h-8 w-12 sm:h-9 sm:w-[54px]"
            />
          </div>
        ) : (
          <span
            aria-hidden="true"
            className="h-8 w-2 shrink-0 rounded-full opacity-85"
            style={{ background: buildMultiStopGradient(visuals.colors, '180deg') }}
          />
        )}

        {/* Country / Item Name + Quiet Region Subtitle */}
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-[15px] font-bold tracking-tight text-white sm:text-[17px]">
            {item.title}
          </p>
          {visuals.subtitle && (
            <p className="mt-0.5 truncate text-xs font-medium text-slate-400">
              {visuals.subtitle}
            </p>
          )}
        </div>
      </div>

      {/* Clean Tactile Up / Down Arrows */}
      {canDrag && (
        <div className="relative z-10 flex shrink-0 flex-row items-center gap-1.5">
          <button
            type="button"
            disabled={idx === 0}
            onClick={(e) => {
              e.stopPropagation();
              onMove(idx, -1);
            }}
            aria-label={`Monter ${item.title}`}
            title="Monter"
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/[0.09] bg-white/[0.04] text-slate-300 transition-colors hover:border-white/20 hover:bg-white/[0.1] hover:text-white active:scale-95 disabled:cursor-not-allowed disabled:opacity-25 cursor-pointer sm:h-8 sm:w-8"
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
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/[0.09] bg-white/[0.04] text-slate-300 transition-colors hover:border-white/20 hover:bg-white/[0.1] hover:text-white active:scale-95 disabled:cursor-not-allowed disabled:opacity-25 cursor-pointer sm:h-8 sm:w-8"
          >
            <ArrowDown className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

export const OrderGeneralStage = memo(function OrderGeneralStage({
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
}: OrderGeneralStageProps) {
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

  // Fixed N°1..N°5 number bound to initial order for Streamer chat
  const originalNumberById = useMemo(() => {
    const map = new Map<string, number>();
    items.forEach((item, idx) => map.set(item.id, idx + 1));
    return map;
  }, [items]);

  const exampleSeq = useMemo(() => buildExampleSequence(items.length), [items.length]);

  const hasCountryItems = useMemo(
    () => items.some((i) => i.itemKind === 'country' || Boolean(i.countryCode)),
    [items],
  );

  const orderMetricKind = useMemo<'area' | 'city_pop' | 'country_pop' | 'generic'>(() => {
    const combined = `${prompt ?? ''} ${genreLabel ?? ''}`.toLowerCase();
    if (combined.includes('superficie') || combined.includes('plus grand au plus petit')) {
      return 'area';
    }
    if (combined.includes('ville') || combined.includes('plus peuplée')) {
      return 'city_pop';
    }
    if (combined.includes('peuplé') || combined.includes('habitants') || hasCountryItems) {
      return 'country_pop';
    }
    return 'generic';
  }, [prompt, genreLabel, hasCountryItems]);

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

  const topHeaderBar = (
    <div
      className={`flex flex-wrap items-center justify-between gap-2.5 rounded-xl border px-3.5 py-2 ${
        streamerMode
          ? 'border-[#9146FF]/30 bg-[#141022]'
          : 'border-white/[0.08] bg-[#0F1422]'
      }`}
    >
      <div className="flex min-w-0 items-center gap-2 text-xs sm:text-sm">
        <Globe2
          className={`h-4 w-4 shrink-0 ${
            streamerMode ? 'text-[#C49BFF]' : 'text-slate-400'
          }`}
        />
        {genreLabel ? (
          <>
            <span className="text-slate-400">Thème :</span>
            <strong className="truncate font-display font-bold text-white">
              {genreLabel}
            </strong>
          </>
        ) : (
          <span className="font-mono text-xs font-semibold text-slate-300">
            {orderMetricKind === 'area'
              ? 'Classement par superficie'
              : hasCountryItems
                ? 'Classement démographique'
                : 'Classement'}
          </span>
        )}
      </div>

      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold tabular-nums text-slate-400">
        {orderMetricKind === 'area' ? (
          <Maximize2 className="h-3.5 w-3.5 text-slate-400" />
        ) : (
          hasCountryItems && <Users className="h-3.5 w-3.5 text-slate-400" />
        )}
        <span>2 pts par élément bien placé</span>
      </span>
    </div>
  );

  // REVEAL VIEW: Progressive Step-by-Step "Ta réponse" vs "Classement officiel" with Clean Flag-Colored Data Bars
  if (phase === 'REVEAL' && revealOrderResults && revealOrderResults.length > 0) {
    const metricValues = revealOrderResults.map((r) => r.metricValue ?? r.rank ?? 0);
    const maxMetric = Math.max(...metricValues, 1);
    const officialById = new Map(revealOrderResults.map((r) => [r.id, r]));
    const totalCount = revealOrderResults.length;
    const allGood = liveCorrectCount === totalCount;

    return (
      <div className="mt-1 space-y-3">
        {topHeaderBar}

        {/* Calm Live Score Strip */}
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2 ${
            streamerMode
              ? 'border-[#9146FF]/30 bg-[#141022]'
              : 'border-white/[0.08] bg-[#0D121D]'
          }`}
        >
          {comparedOrder ? (
            <>
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-display text-sm font-bold text-white sm:text-base">
                  {!isComplete
                    ? `Correction · ${revealedCount}/${totalCount}`
                    : allGood
                      ? `Sans-faute · ${liveCorrectCount}/${totalCount}`
                      : `${liveCorrectCount}/${totalCount} bien placé${liveCorrectCount > 1 ? 's' : ''}`}
                </span>
                {!isComplete && (
                  <button
                    type="button"
                    onClick={skipReveal}
                    className="inline-flex min-h-[38px] items-center rounded-md border border-white/15 bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:bg-white/[0.12] cursor-pointer sm:min-h-0 sm:px-2.5 sm:py-0.5"
                  >
                    Tout afficher
                  </button>
                )}
              </div>
              <span
                className={`font-mono text-xs font-extrabold tabular-nums transition-colors duration-300 sm:text-sm ${
                  !isComplete
                    ? 'text-slate-200'
                    : allGood
                      ? 'text-emerald-300'
                      : liveCorrectCount > 0
                        ? 'text-amber-300'
                        : 'text-rose-300'
                }`}
              >
                +{liveCorrectCount * 2} pts
              </span>
            </>
          ) : (
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-400 sm:text-sm">
                Tu n’as pas validé de classement sur cette manche.
              </span>
              {!isComplete && (
                <button
                  type="button"
                  onClick={skipReveal}
                  className="inline-flex min-h-[38px] items-center rounded-md border border-white/15 bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:bg-white/[0.12] cursor-pointer sm:min-h-0 sm:px-2.5 sm:py-0.5"
                >
                  Tout afficher
                </button>
              )}
            </div>
          )}
        </div>

        {comparedOrder ? (
          <div className="space-y-2">
            {/* Column Headers (Desktop 2-col, Compact Mobile Strip) */}
            <div className="hidden md:grid md:grid-cols-2 md:gap-3.5">
              <div className="flex items-center justify-between rounded-t-xl border border-b-0 border-white/[0.08] bg-[#0A0E18]/85 px-3 py-2 text-xs">
                <span className="font-display text-sm font-bold text-white">Ta réponse</span>
              </div>
              <div
                className={`flex items-center justify-between rounded-t-xl border border-b-0 px-3 py-2 text-xs ${
                  streamerMode
                    ? 'border-[#9146FF]/35 bg-[#110D1D]/90'
                    : 'border-amber-400/20 bg-[#0F1422]/90'
                }`}
              >
                <span
                  className={`inline-flex items-center gap-1.5 font-display text-sm font-bold ${
                    streamerMode ? 'text-[#D8BFFF]' : 'text-amber-300/95'
                  }`}
                >
                  <Trophy className="h-3.5 w-3.5 shrink-0" />
                  Classement officiel
                </span>
                <span className="font-mono text-[11px] tabular-nums text-slate-400">
                  Du #1 au #{totalCount}
                </span>
              </div>
            </div>
            <div className="flex items-center justify-between border-b border-white/10 pb-1.5 text-xs md:hidden">
              <span className="font-display text-sm font-bold text-white">
                Ta réponse & classement
              </span>
              <span className="font-mono text-[11px] tabular-nums text-slate-400">
                Du #1 au #{totalCount}
              </span>
            </div>

            {/* Row-by-Row Calm Paired Reveal */}
            <div className="space-y-2">
              {revealOrderResults.map((officialEntry, idx) => {
                const myId = comparedOrder[idx];
                const myOfficialMeta = officialById.get(myId);
                const myFallbackItem = itemById.get(myId);
                const myTitle = myOfficialMeta?.title ?? myFallbackItem?.title ?? '—';
                const myVisuals = resolveCountryVisuals(myOfficialMeta ?? myFallbackItem ?? {});
                const myFormattedValue =
                  myOfficialMeta?.metricDisplay ||
                  (myOfficialMeta?.metricValue ? formatPopulationFr(myOfficialMeta.metricValue) : '');

                const isRevealed = idx < revealedCount;
                const isInspecting = idx === activeIndex;
                const isExactMatch = myId === officialEntry.id;

                const officialVisuals = resolveCountryVisuals(officialEntry);
                const rawVal = officialEntry.metricValue ?? officialEntry.rank ?? 0;
                const popRatio =
                  rawVal > 0 && maxMetric > 0
                    ? Math.max(0.14, Math.min(1, Math.pow(rawVal / maxMetric, 0.45)))
                    : Math.max(0.18, 1 - idx * 0.17);
                const officialFormattedValue =
                  officialEntry.metricDisplay ||
                  (officialEntry.metricValue ? formatPopulationFr(officialEntry.metricValue) : '');
                const originalNum = originalNumberById.get(officialEntry.id);

                return (
                  <div
                    key={`general-pair-${idx}-${officialEntry.id}`}
                    className="grid grid-cols-1 items-stretch gap-2 md:grid-cols-2 md:gap-3.5"
                  >
                    {/* LEFT: Player's Guess for Slot #idx+1 */}
                    <div
                      className={`flex flex-col justify-center rounded-xl border px-2.5 py-2 transition-[background-color,border-color,opacity] duration-300 ease-out ${
                        isRevealed
                          ? isExactMatch
                            ? 'border-emerald-400/50 bg-emerald-500/[0.11] opacity-100'
                            : 'border-rose-400/40 bg-rose-500/[0.08] opacity-100'
                          : isInspecting
                            ? streamerMode
                              ? 'border-[#A970FF]/60 bg-[#1A1330] opacity-100'
                              : 'border-amber-400/50 bg-[#151B2B] opacity-100'
                            : 'border-white/[0.08] bg-[#0A0E18]/80 opacity-55'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 flex-1 items-center gap-2">
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border font-mono text-xs font-extrabold tabular-nums transition-colors duration-300 ${
                              isRevealed
                                ? isExactMatch
                                  ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                                  : 'border-rose-400/45 bg-rose-500/15 text-rose-200'
                                : isInspecting
                                  ? 'border-amber-400/55 bg-amber-400/15 text-amber-200'
                                  : 'border-white/15 bg-white/[0.05] text-slate-300'
                            }`}
                          >
                            #{idx + 1}
                          </span>

                          {myVisuals.isCountry ? (
                            <CountryFlag
                              code={myVisuals.code}
                              colors={myVisuals.colors}
                              className={`h-6 w-9 shrink-0 transition-opacity duration-300 ${
                                isRevealed && !isExactMatch ? 'opacity-65' : ''
                              }`}
                            />
                          ) : (
                            <span
                              aria-hidden="true"
                              className="h-6 w-1.5 shrink-0 rounded-full opacity-85"
                              style={{
                                background: buildMultiStopGradient(myVisuals.colors, '180deg'),
                              }}
                            />
                          )}

                          <div className="min-w-0 flex-1">
                            <div className="relative inline-block max-w-full">
                              <p
                                className={`truncate font-display text-xs font-bold transition-colors duration-300 sm:text-[13.5px] ${
                                  isRevealed && !isExactMatch ? 'text-rose-100/70' : 'text-white'
                                }`}
                              >
                                {myTitle}
                              </p>
                              {isRevealed && !isExactMatch && (
                                <motion.div
                                  aria-hidden="true"
                                  initial={prefersReducedMotion ? { scaleX: 1 } : { scaleX: 0 }}
                                  animate={{ scaleX: 1 }}
                                  transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                                  style={{ transformOrigin: 'left' }}
                                  className="pointer-events-none absolute inset-x-0 top-1/2 h-[2px] -translate-y-1/2 rounded-full bg-rose-400"
                                />
                              )}
                            </div>
                            {isRevealed && myFormattedValue && (
                              <p className="truncate font-mono text-[11px] font-semibold tabular-nums text-slate-300">
                                {myFormattedValue}
                              </p>
                            )}
                          </div>
                        </div>

                        {isRevealed &&
                          (isExactMatch ? (
                            <motion.span
                              initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.9 }}
                              animate={{ opacity: 1, scale: 1 }}
                              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-300"
                            >
                              <Check className="h-3 w-3 stroke-[3]" />
                              Juste
                            </motion.span>
                          ) : (
                            <motion.span
                              initial={prefersReducedMotion ? false : { opacity: 0 }}
                              animate={{ opacity: 1 }}
                              transition={{ duration: 0.2 }}
                              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-rose-400/40 bg-rose-500/15 px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums text-rose-200"
                            >
                              <X className="h-3 w-3 stroke-[2.75]" />
                              Place #{myOfficialMeta?.correctPosition ?? '?'}
                            </motion.span>
                          ))}
                      </div>

                      {/* Mobile-only compact proportional bar when exact match collapses the right card */}
                      {isRevealed && isExactMatch && (
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06] md:hidden">
                          <motion.div
                            initial={prefersReducedMotion ? { scaleX: popRatio } : { scaleX: 0 }}
                            animate={{ scaleX: popRatio }}
                            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                            style={{
                              transformOrigin: 'left',
                              background: buildMultiStopGradient(officialVisuals.colors),
                            }}
                            className="h-full w-full rounded-full opacity-85"
                          />
                        </div>
                      )}
                    </div>

                    {/* RIGHT: Official Ranking for Slot #idx+1 */}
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
                          className={`relative h-full overflow-hidden rounded-xl border px-2.5 py-2 will-change-transform ${
                            isExactMatch
                              ? 'border-emerald-400/45 bg-emerald-500/[0.08]'
                              : 'border-amber-400/20 bg-[#0B101C]'
                          }`}
                        >
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] opacity-75"
                            style={{ background: buildSoftTopAccent(officialVisuals.colors) }}
                          />

                          {!isExactMatch && (
                            <p className="mb-1 font-mono text-[10px] font-bold uppercase tracking-wider text-amber-300 md:hidden">
                              Bonne réponse :
                            </p>
                          )}

                          <div className="flex items-center gap-2">
                            <span
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border font-mono text-xs font-extrabold tabular-nums ${getSlotBadgeClass(
                                idx,
                              )}`}
                            >
                              #{officialEntry.correctPosition}
                            </span>

                            {streamerMode && originalNum && (
                              <span
                                title={`Numéro fixe du chat Twitch : ${originalNum}`}
                                className="flex h-6 shrink-0 items-center justify-center rounded-md border border-[#A970FF]/50 bg-[#9146FF]/18 px-1.5 font-mono text-[10px] font-extrabold tabular-nums text-[#E5D4FF]"
                              >
                                N°{originalNum}
                              </span>
                            )}

                            {officialVisuals.isCountry ? (
                              <CountryFlag
                                code={officialVisuals.code}
                                colors={officialVisuals.colors}
                                className="h-6 w-9 shrink-0"
                              />
                            ) : (
                              <span
                                aria-hidden="true"
                                className="h-6 w-1.5 shrink-0 rounded-full opacity-85"
                                style={{
                                  background: buildMultiStopGradient(
                                    officialVisuals.colors,
                                    '180deg',
                                  ),
                                }}
                              />
                            )}

                            <div className="min-w-0 flex-1">
                              <div className="flex items-baseline justify-between gap-2">
                                <div className="flex min-w-0 items-center gap-1.5">
                                  <p className="truncate font-display text-xs font-bold text-white sm:text-[13.5px]">
                                    {officialEntry.title}
                                  </p>
                                  {isExactMatch && (
                                    <Check
                                      aria-label="Bien placé"
                                      className="h-3.5 w-3.5 shrink-0 stroke-[3] text-emerald-400"
                                    />
                                  )}
                                </div>
                                {officialFormattedValue && (
                                  <span className="shrink-0 font-mono text-[11px] font-bold tabular-nums text-slate-200 sm:text-xs">
                                    {officialFormattedValue}
                                  </span>
                                )}
                              </div>

                              {officialVisuals.subtitle && (
                                <p className="truncate text-[11px] text-slate-400">
                                  {officialVisuals.subtitle}
                                </p>
                              )}

                              {/* Flag-colored proportional bar */}
                              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                                <motion.div
                                  initial={
                                    prefersReducedMotion ? { scaleX: popRatio } : { scaleX: 0 }
                                  }
                                  animate={{ scaleX: popRatio }}
                                  transition={{
                                    duration: 0.42,
                                    ease: [0.22, 1, 0.36, 1],
                                  }}
                                  style={{
                                    transformOrigin: 'left',
                                    background: buildMultiStopGradient(officialVisuals.colors),
                                  }}
                                  className="h-full w-full rounded-full opacity-85"
                                />
                              </div>
                            </div>
                          </div>
                        </motion.div>
                      ) : (
                        <div className="flex h-full min-h-[60px] items-center gap-2.5 rounded-xl border border-white/[0.06] bg-[#0A0E18]/45 px-2.5 py-2 opacity-35">
                          <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 font-mono text-xs font-bold text-slate-500">
                            #{officialEntry.correctPosition}
                          </span>
                          <span className="h-2.5 w-28 rounded-full bg-white/10" />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* Blank-copy fallback: calm progressive reveal */
          <div
            className={`space-y-2 rounded-xl border p-3 ${
              streamerMode
                ? 'border-[#9146FF]/35 bg-[#110D1D]/90'
                : 'border-amber-400/20 bg-[#0F1422]/90'
            }`}
          >
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2 text-xs">
              <span
                className={`inline-flex items-center gap-1.5 font-display text-sm font-bold ${
                  streamerMode ? 'text-[#D8BFFF]' : 'text-amber-300/95'
                }`}
              >
                <Trophy className="h-3.5 w-3.5 shrink-0" />
                Classement officiel
              </span>
              <span className="font-mono text-[11px] tabular-nums text-slate-400">
                Du #1 au #{totalCount}
              </span>
            </div>

            <div className="space-y-1.5">
              {revealOrderResults.map((entry, idx) => {
                const isRevealed = idx < revealedCount;
                const visuals = resolveCountryVisuals(entry);
                const rawVal = entry.metricValue ?? entry.rank ?? 0;
                const popRatio =
                  rawVal > 0 && maxMetric > 0
                    ? Math.max(0.14, Math.min(1, Math.pow(rawVal / maxMetric, 0.45)))
                    : Math.max(0.18, 1 - idx * 0.17);
                const formattedValue =
                  entry.metricDisplay ||
                  (entry.metricValue ? formatPopulationFr(entry.metricValue) : '');
                const originalNum = originalNumberById.get(entry.id);

                if (!isRevealed) {
                  return (
                    <div
                      key={entry.id}
                      className="flex min-h-[54px] items-center gap-2.5 rounded-xl border border-white/[0.06] bg-[#0A0E18]/45 px-2.5 py-2 opacity-35"
                    >
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 font-mono text-xs font-bold text-slate-500">
                        #{entry.correctPosition}
                      </span>
                      <span className="h-2.5 w-28 rounded-full bg-white/10" />
                    </div>
                  );
                }

                return (
                  <motion.div
                    key={entry.id}
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                    className="relative overflow-hidden rounded-xl border border-white/[0.08] bg-[#0B101C] px-2.5 py-2 will-change-transform"
                  >
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] opacity-75"
                      style={{ background: buildSoftTopAccent(visuals.colors) }}
                    />

                    <div className="flex items-center gap-2">
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border font-mono text-xs font-extrabold tabular-nums ${getSlotBadgeClass(
                          idx,
                        )}`}
                      >
                        #{entry.correctPosition}
                      </span>

                      {streamerMode && originalNum && (
                        <span
                          title={`Numéro fixe du chat Twitch : ${originalNum}`}
                          className="flex h-6 shrink-0 items-center justify-center rounded-md border border-[#A970FF]/50 bg-[#9146FF]/18 px-1.5 font-mono text-[10px] font-extrabold tabular-nums text-[#E5D4FF]"
                        >
                          N°{originalNum}
                        </span>
                      )}

                      {visuals.isCountry ? (
                        <CountryFlag
                          code={visuals.code}
                          colors={visuals.colors}
                          className="h-6 w-9 shrink-0"
                        />
                      ) : (
                        <span
                          aria-hidden="true"
                          className="h-6 w-1.5 shrink-0 rounded-full opacity-85"
                          style={{ background: buildMultiStopGradient(visuals.colors, '180deg') }}
                        />
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <p className="truncate font-display text-xs font-bold text-white sm:text-[13.5px]">
                            {entry.title}
                          </p>
                          {formattedValue && (
                            <span className="shrink-0 font-mono text-[11px] font-bold tabular-nums text-slate-200 sm:text-xs">
                              {formattedValue}
                            </span>
                          )}
                        </div>

                        {visuals.subtitle && (
                          <p className="truncate text-[11px] text-slate-400">{visuals.subtitle}</p>
                        )}

                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                          <motion.div
                            initial={prefersReducedMotion ? { scaleX: popRatio } : { scaleX: 0 }}
                            animate={{ scaleX: popRatio }}
                            transition={{ duration: 0.48, ease: [0.16, 1, 0.3, 1] }}
                            style={{
                              transformOrigin: 'left',
                              background: buildMultiStopGradient(visuals.colors),
                            }}
                            className="h-full w-full rounded-full opacity-85"
                          />
                        </div>
                      </div>
                    </div>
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
    <div className="mt-5 space-y-3">
      {topHeaderBar}

      {streamerMode && phase === 'QUESTION' && (
        <div className="flex items-start gap-2.5 rounded-xl border border-[#9146FF]/35 bg-[#17112B] px-3.5 py-2.5 text-xs leading-relaxed text-[#E4DDF5]">
          <MessageSquare className="mt-0.5 h-4 w-4 shrink-0 text-[#C49BFF]" />
          <p>
            <strong className="font-bold text-white">Viewers, comment jouer :</strong>{' '}
            repérez le numéro violet fixe (
            <span className="font-mono font-bold text-[#D8BFFF]">N°1</span> à{' '}
            <span className="font-mono font-bold text-[#D8BFFF]">N°{items.length}</span>) de
            chaque proposition, puis envoyez les {items.length} chiffres dans le chat{' '}
            <strong className="text-white">du #1 (le plus élevé) au #{items.length}</strong> (ex :{' '}
            <span className="font-mono font-bold text-[#D8BFFF]">{exampleSeq.compact}</span> ou{' '}
            <span className="font-mono font-bold text-[#D8BFFF]">{exampleSeq.spaced}</span>).{' '}
            <span className="text-[#B8AFCF]">
              Les numéros violets ne bougent pas même si vous déplacez les cartes.
            </span>
          </p>
        </div>
      )}

      {/* Top anchor label */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span
          className={`inline-flex items-center gap-1.5 font-mono font-bold uppercase tracking-wider ${
            streamerMode ? 'text-[#C49BFF]' : 'text-amber-300/90'
          }`}
        >
          <ArrowUp className="h-3.5 w-3.5" />
          {orderMetricKind === 'area'
            ? '1. Le plus grand (superficie)'
            : orderMetricKind === 'city_pop'
              ? '1. La plus peuplée'
              : orderMetricKind === 'country_pop'
                ? '1. Le plus peuplé'
                : '1. En tête du classement'}
        </span>
        <span className="text-slate-400">
          {isCoarsePointer
            ? 'Glissez la poignée ou utilisez les flèches'
            : 'Glissez les cartes ou utilisez les flèches'}
        </span>
      </div>

      {/* Smooth Draggable Country Cards */}
      <div className="relative space-y-2">
        {orderedIds.map((id, idx) => {
          const item = itemById.get(id);
          if (!item) return null;
          const visuals = resolveCountryVisuals(item);
          const fixedNumber = originalNumberById.get(id);

          return (
            <OrderGeneralRow
              key={id}
              id={id}
              idx={idx}
              total={orderedIds.length}
              item={item}
              visuals={visuals}
              fixedNumber={fixedNumber}
              canDrag={canDrag}
              hasAnswered={hasAnswered}
              isDragging={draggingId === id}
              streamerMode={streamerMode}
              setItemRef={setItemRef}
              handleProps={getHandleProps(id)}
              rowProps={getRowProps(id)}
              onMove={moveItem}
            />
          );
        })}
      </div>

      {/* Bottom anchor & Validate CTA */}
      <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
        <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase tracking-wider text-slate-400">
          <ArrowDown className="h-3.5 w-3.5" />
          {orderedIds.length}. {hasCountryItems ? 'Le moins peuplé' : 'En bas du classement'}
        </span>

        {phase === 'QUESTION' && !hasAnswered ? (
          <motion.button
            type="button"
            whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
            onClick={handleValidate}
            className={`${
              streamerMode ? 'launch-btn-twitch' : 'launch-btn-amber'
            } inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-sm font-extrabold cursor-pointer sm:w-auto`}
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>Valider mon classement</span>
          </motion.button>
        ) : phase === 'QUESTION' && hasAnswered ? (
          <span
            className={`inline-flex items-center justify-center gap-2 rounded-lg border px-4 py-2.5 text-xs font-bold ${
              streamerMode
                ? 'border-[#9146FF]/35 bg-[#141022] text-[#D8C7FF]'
                : 'border-amber-400/35 bg-[#111726] text-amber-300'
            }`}
          >
            <Lock className="h-3.5 w-3.5" />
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
