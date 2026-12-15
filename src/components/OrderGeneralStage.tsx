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
} from 'lucide-react';
import { motion, Reorder, useReducedMotion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { COUNTRY_BY_CODE, formatPopulationFr } from '../shared/orderCountries.ts';
import type { OrderMusicItem, OrderRevealResult, RoomPhase } from '../shared/types.ts';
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
  return colors.find((c) => c.toLowerCase() !== '#111111' && c.toLowerCase() !== '#000000') ?? '#60A5FA';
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
  const catalogEntry = item.countryCode ? COUNTRY_BY_CODE.get(item.countryCode.toUpperCase()) : undefined;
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
    return 'border-[#F0D68D]/65 bg-gradient-to-b from-[#F2D992] to-[#C1983D] text-[#171208] shadow-[inset_0_1px_0_rgba(255,255,255,0.55)]';
  }
  if (slotIndex === 1) {
    return 'border-slate-200/50 bg-gradient-to-b from-slate-200 to-slate-400 text-slate-950 shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]';
  }
  if (slotIndex === 2) {
    return 'border-[#D99B66]/55 bg-gradient-to-b from-[#DF9F67] to-[#9B6232] text-[#160D06] shadow-[inset_0_1px_0_rgba(255,255,255,0.45)]';
  }
  return 'border-white/15 bg-gradient-to-b from-[#2A3142] to-[#171C27] text-slate-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]';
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

export function OrderGeneralStage({
  questionId,
  prompt,
  genreLabel,
  items,
  phase,
  hasAnswered,
  streamerMode = false,
  revealOrderResults,
  mySubmittedOrderIds,
  onUpdateDraft,
  onSubmitOrder,
}: OrderGeneralStageProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [orderedIds, setOrderedIds] = useState<string[]>(() => items.map((item) => item.id));
  const [hasInteracted, setHasInteracted] = useState(false);
  const draftTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  useEffect(() => {
    setOrderedIds(items.map((item) => item.id));
    setHasInteracted(false);
    if (draftTimerRef.current) {
      clearTimeout(draftTimerRef.current);
      draftTimerRef.current = null;
    }
  }, [questionId]);

  useEffect(() => {
    return () => {
      if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    };
  }, []);

  const queueDraftSync = (nextIds: string[], immediate = false) => {
    if (draftTimerRef.current) {
      clearTimeout(draftTimerRef.current);
      draftTimerRef.current = null;
    }
    if (immediate) {
      onUpdateDraft(questionId, nextIds);
      return;
    }
    draftTimerRef.current = setTimeout(() => {
      onUpdateDraft(questionId, nextIds);
    }, 650);
  };

  const handleReorder = (nextIds: string[]) => {
    if (phase !== 'QUESTION' || hasAnswered) return;
    setOrderedIds(nextIds);
    const shouldSyncImmediately = !hasInteracted;
    setHasInteracted(true);
    queueDraftSync(nextIds, shouldSyncImmediately);
  };

  const moveItem = (index: number, direction: -1 | 1) => {
    if (phase !== 'QUESTION' || hasAnswered) return;
    const target = index + direction;
    if (target < 0 || target >= orderedIds.length) return;
    const next = [...orderedIds];
    [next[index], next[target]] = [next[target], next[index]];
    setOrderedIds(next);
    setHasInteracted(true);
    queueDraftSync(next, true);
  };

  const handleValidate = () => {
    if (phase !== 'QUESTION' || hasAnswered) return;
    if (draftTimerRef.current) {
      clearTimeout(draftTimerRef.current);
      draftTimerRef.current = null;
    }
    onSubmitOrder(orderedIds);
  };

  const topHeaderBar = (
    <div
      className={`flex flex-wrap items-center justify-between gap-2.5 rounded-xl border px-3.5 py-2 ${
        streamerMode
          ? 'border-[#9146FF]/35 bg-[#151125]'
          : 'border-sky-400/25 bg-[#111827]'
      }`}
    >
      <div className="flex min-w-0 items-center gap-2 text-xs sm:text-sm">
        <Globe2
          className={`h-4 w-4 shrink-0 ${
            streamerMode ? 'text-[#C49BFF]' : 'text-sky-300'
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

      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-slate-300">
        {orderMetricKind === 'area' ? (
          <Maximize2 className="h-3.5 w-3.5 text-sky-300" />
        ) : (
          hasCountryItems && <Users className="h-3.5 w-3.5 text-sky-300" />
        )}
        <span>2 pts par élément bien placé</span>
      </span>
    </div>
  );

  // REVEAL VIEW: Official #1 -> #N Ranking with Flag-Colored Population Bars
  if (phase === 'REVEAL' && revealOrderResults && revealOrderResults.length > 0) {
    const metricValues = revealOrderResults.map((r) => r.metricValue ?? r.rank ?? 0);
    const maxMetric = Math.max(...metricValues, 1);
    const comparedOrder = mySubmittedOrderIds ?? (hasInteracted ? orderedIds : undefined);

    return (
      <div className="mt-5 space-y-3">
        {topHeaderBar}

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-mono font-bold uppercase tracking-wider text-amber-300">
            <Trophy className="h-3.5 w-3.5" />
            Classement officiel {genreLabel ? `· ${genreLabel}` : ''}
          </span>
          <span className="font-mono text-[11px] text-slate-400">
            Du #1 au #{revealOrderResults.length}
          </span>
        </div>

        <div className="space-y-2.5">
          {revealOrderResults.map((entry, idx) => {
            const visuals = resolveCountryVisuals(entry);
            const mySlotIdx = comparedOrder ? comparedOrder.indexOf(entry.id) : -1;
            const isExactMatch = mySlotIdx === idx;
            const rawVal = entry.metricValue ?? entry.rank ?? 0;
            const popRatio =
              rawVal > 0 && maxMetric > 0
                ? Math.max(0.14, Math.min(1, Math.pow(rawVal / maxMetric, 0.45)))
                : Math.max(0.18, 1 - idx * 0.17);
            const formattedValue =
              entry.metricDisplay ||
              (entry.metricValue ? formatPopulationFr(entry.metricValue) : '');
            const originalNum = originalNumberById.get(entry.id);

            return (
              <motion.div
                key={entry.id}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 10, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{
                  duration: 0.28,
                  delay: prefersReducedMotion ? 0 : idx * 0.06,
                  ease: [0.16, 1, 0.3, 1],
                }}
                style={{
                  borderColor: isExactMatch
                    ? 'rgba(52, 211, 153, 0.55)'
                    : hexToRgba(visuals.accentColor, 0.32),
                  backgroundImage: `radial-gradient(circle at 96% 20%, ${hexToRgba(
                    visuals.accentColor,
                    0.16,
                  )} 0%, rgba(12, 16, 27, 0.94) 62%)`,
                }}
                className="relative overflow-hidden rounded-xl border bg-[#0D121E]/95 p-3 sm:p-3.5"
              >
                {/* Crisp country-palette top edge hairline */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-[2px] opacity-85"
                  style={{ background: buildMultiStopGradient(visuals.colors) }}
                />

                <div className="flex flex-wrap items-center justify-between gap-2.5 sm:flex-nowrap">
                  <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3.5">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border font-mono text-xs font-black tabular-nums ${getSlotBadgeClass(
                        idx,
                      )}`}
                    >
                      #{entry.correctPosition}
                    </span>

                    {streamerMode && originalNum && (
                      <span
                        title={`Numéro fixe du chat Twitch : ${originalNum}`}
                        className="flex h-7 shrink-0 items-center justify-center rounded-md border border-[#A970FF]/50 bg-[#9146FF]/20 px-2 font-mono text-xs font-extrabold tabular-nums text-[#E5D4FF]"
                      >
                        N°{originalNum}
                      </span>
                    )}

                    {visuals.isCountry ? (
                      <CountryFlag
                        code={visuals.code}
                        colors={visuals.colors}
                        className="h-7 w-11 sm:h-8 sm:w-12"
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="h-7 w-2 shrink-0 rounded-full"
                        style={{ background: buildMultiStopGradient(visuals.colors, '180deg') }}
                      />
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="truncate text-sm font-extrabold text-white sm:text-[15px]">
                          {entry.title}
                        </p>
                        {formattedValue && (
                          <motion.span
                            initial={prefersReducedMotion ? false : { opacity: 0, x: 6 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{
                              duration: 0.28,
                              delay: prefersReducedMotion ? 0 : 0.14 + idx * 0.06,
                            }}
                            className="shrink-0 font-mono text-xs font-extrabold tabular-nums text-white sm:text-sm"
                          >
                            {formattedValue}
                          </motion.span>
                        )}
                      </div>

                      {visuals.subtitle && (
                        <p className="truncate text-xs text-slate-400">{visuals.subtitle}</p>
                      )}

                      {/* Flag-colored proportional bar */}
                      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-black/55 p-[1px]">
                        <motion.div
                          initial={prefersReducedMotion ? { scaleX: popRatio } : { scaleX: 0 }}
                          animate={{ scaleX: popRatio }}
                          transition={{
                            duration: 0.58,
                            delay: prefersReducedMotion ? 0 : 0.1 + idx * 0.07,
                            ease: [0.16, 1, 0.3, 1],
                          }}
                          style={{
                            transformOrigin: 'left',
                            background: buildMultiStopGradient(visuals.colors),
                          }}
                          className="h-full w-full rounded-full"
                        />
                      </div>
                    </div>
                  </div>

                  {comparedOrder && mySlotIdx >= 0 && (
                    <div className="flex shrink-0 items-center">
                      {isExactMatch ? (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/45 bg-emerald-500/18 px-2.5 py-1 font-mono text-[11px] font-bold text-emerald-300">
                          <Check className="h-3 w-3 stroke-[3]" />
                          Bien placé (+2 pts)
                        </span>
                      ) : (
                        <span className="rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1 font-mono text-[11px] font-semibold tabular-nums text-slate-300">
                          Votre choix : #{mySlotIdx + 1}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    );
  }

  // ACTIVE QUESTION VIEW
  const canDrag = phase === 'QUESTION' && !hasAnswered;

  return (
    <div className="mt-5 space-y-3">
      {topHeaderBar}

      {streamerMode && phase === 'QUESTION' && (
        <div className="flex items-start gap-2.5 rounded-xl border border-[#9146FF]/40 bg-[#17112B]/90 px-3.5 py-2.5 text-xs leading-relaxed text-[#E4DDF5]">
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
            streamerMode ? 'text-[#C49BFF]' : 'text-amber-300'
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
          Glissez les cartes ou utilisez les flèches
        </span>
      </div>

      {/* Draggable Country Cards */}
      <Reorder.Group
        axis="y"
        values={orderedIds}
        onReorder={handleReorder}
        className="space-y-2.5"
      >
        {orderedIds.map((id, idx) => {
          const item = itemById.get(id);
          if (!item) return null;
          const visuals = resolveCountryVisuals(item);
          const fixedNumber = originalNumberById.get(id);

          return (
            <Reorder.Item
              key={id}
              value={id}
              dragListener={canDrag}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 10, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              whileHover={
                canDrag && !prefersReducedMotion
                  ? { y: -1.5 }
                  : undefined
              }
              whileDrag={
                prefersReducedMotion
                  ? undefined
                  : {
                      scale: 1.022,
                      zIndex: 30,
                      boxShadow: `0 22px 42px -12px rgba(0, 0, 0, 0.85), 0 0 22px -4px ${hexToRgba(
                        visuals.accentColor,
                        0.45,
                      )}`,
                    }
              }
              transition={{
                duration: 0.22,
                delay: hasInteracted || prefersReducedMotion ? 0 : idx * 0.04,
                type: 'spring',
                stiffness: 460,
                damping: 32,
              }}
              style={{
                borderColor: streamerMode
                  ? hasAnswered
                    ? 'rgba(145, 70, 255, 0.35)'
                    : hexToRgba(visuals.accentColor, 0.42)
                  : hasAnswered
                    ? 'rgba(214, 190, 134, 0.35)'
                    : hexToRgba(visuals.accentColor, 0.38),
                backgroundImage: `radial-gradient(circle at 88% 50%, ${hexToRgba(
                  visuals.accentColor,
                  0.17,
                )} 0%, ${hexToRgba(visuals.colors[1] ?? visuals.accentColor, 0.05)} 34%, rgba(13, 18, 30, 0.96) 72%)`,
              }}
              className={`group relative flex items-center justify-between gap-2.5 overflow-hidden rounded-xl border px-3 py-3 select-none transition-colors sm:gap-3.5 sm:px-4 ${
                canDrag ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
              }`}
            >
              {/* Top Country Flag Spectrum Ribbon */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px] opacity-90 transition-opacity group-hover:opacity-100"
                style={{ background: buildMultiStopGradient(visuals.colors) }}
              />

              <div className="relative z-10 flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3.5">
                {/* Drag grip + Rank Slot Badge */}
                <div className="flex shrink-0 items-center gap-1.5">
                  {canDrag && (
                    <GripVertical
                      aria-hidden="true"
                      className="h-4 w-4 text-slate-500 transition-colors group-hover:text-slate-200"
                    />
                  )}
                  <motion.span
                    layout
                    transition={{ type: 'spring', stiffness: 500, damping: 34 }}
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border font-mono text-xs font-black tabular-nums ${getSlotBadgeClass(
                      idx,
                    )}`}
                  >
                    #{idx + 1}
                  </motion.span>
                </div>

                {/* Fixed Twitch Viewer Badge (Streamer Mode) */}
                {streamerMode && fixedNumber !== undefined && (
                  <span
                    title={`Numéro fixe pour le chat Twitch : ${fixedNumber}`}
                    className="flex h-9 min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-[#A970FF]/60 bg-[#9146FF]/22 px-2 font-mono text-sm font-black tabular-nums text-[#EFE7FF]"
                  >
                    N°{fixedNumber}
                  </span>
                )}

                {/* Crisp Flag Emblem with Subtle Hover Tilt */}
                {visuals.isCountry ? (
                  <div className="shrink-0 transition-transform duration-200 group-hover:scale-105 group-hover:-rotate-2">
                    <CountryFlag
                      code={visuals.code}
                      colors={visuals.colors}
                      className="h-8 w-12 sm:h-9 sm:w-14"
                    />
                  </div>
                ) : (
                  <span
                    aria-hidden="true"
                    className="h-9 w-2.5 shrink-0 rounded-full shadow-sm"
                    style={{ background: buildMultiStopGradient(visuals.colors, '180deg') }}
                  />
                )}

                {/* Country / Item Name + Region Subtitle */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate font-display text-base font-extrabold tracking-tight text-white sm:text-[17px]">
                      {item.title}
                    </p>
                  </div>
                  <div className="mt-0.5 flex items-center gap-2">
                    {/* Tiny Flag Swatch Dots */}
                    <span className="inline-flex items-center gap-1 shrink-0" aria-hidden="true">
                      {visuals.colors.slice(0, 3).map((hex, cIdx) => (
                        <span
                          key={`${id}-dot-${cIdx}`}
                          className="h-2 w-2 rounded-full border border-white/25"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </span>
                    {visuals.subtitle && (
                      <p className="truncate text-xs font-medium text-slate-300/85">
                        {visuals.subtitle}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Tactile Up / Down Arrows */}
              {canDrag && (
                <div
                  onPointerDown={(e) => e.stopPropagation()}
                  className="relative z-10 flex shrink-0 flex-col gap-1 sm:flex-row"
                >
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={(e) => {
                      e.stopPropagation();
                      moveItem(idx, -1);
                    }}
                    aria-label={`Monter ${item.title}`}
                    title="Monter"
                    className="metallic-steel-btn-secondary flex h-7 w-7 items-center justify-center rounded-lg disabled:cursor-not-allowed disabled:opacity-25 cursor-pointer"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === orderedIds.length - 1}
                    onClick={(e) => {
                      e.stopPropagation();
                      moveItem(idx, 1);
                    }}
                    aria-label={`Descendre ${item.title}`}
                    title="Descendre"
                    className="metallic-steel-btn-secondary flex h-7 w-7 items-center justify-center rounded-lg disabled:cursor-not-allowed disabled:opacity-25 cursor-pointer"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </Reorder.Item>
          );
        })}
      </Reorder.Group>

      {/* Bottom anchor & Validate CTA */}
      <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
        <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase tracking-wider text-slate-400">
          <ArrowDown className="h-3.5 w-3.5" />
          {orderedIds.length}. {hasCountryItems ? 'Le moins peuplé' : 'En bas du classement'}
        </span>

        {phase === 'QUESTION' && !hasAnswered ? (
          <motion.button
            type="button"
            whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
            onClick={handleValidate}
            className={`${
              streamerMode ? 'arcade-btn-twitch' : 'arcade-btn-amber'
            } inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-extrabold cursor-pointer sm:w-auto`}
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>Valider mon classement</span>
          </motion.button>
        ) : phase === 'QUESTION' && hasAnswered ? (
          <span
            className={`inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-bold ${
              streamerMode
                ? 'border-[#9146FF]/35 bg-[#1B1630] text-[#D8C7FF]'
                : 'border-amber-400/35 bg-[#191E2A] text-amber-300'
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
}
