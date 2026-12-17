import {
  ArrowLeft,
  AudioLines,
  BarChart3,
  Calendar,
  Check,
  Clock,
  Globe2,
  ListOrdered,
  Shuffle,
  TrendingUp,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useState } from 'react';
import {
  BLINDTEST_V2_GENRE_GROUPS,
  BLINDTEST_V2_GENRES,
  getDefaultOrderMusicRoundsForGenre,
} from '../shared/types.ts';
import type { BlindtestV2GenreGroup, OrderMusicCriterion } from '../shared/types.ts';

interface OrderMusicSettingsPanelProps {
  isHost: boolean;
  isStreamerMode: boolean;
  orderMusicActive: boolean;
  selectedGenres: Set<string>;
  orderCriterion: OrderMusicCriterion;
  orderTimeSec: number;
  optimisticRoundCount: number;
  genreCounts?: Record<string, number>;
  onBack: () => void;
  onToggleCategory: () => void;
  onToggleGenre: (genreId: string) => void;
  onToggleGroup: (group: BlindtestV2GenreGroup) => void;
  onFocusGroup: (group: BlindtestV2GenreGroup) => void;
  onActivateAll: () => void;
  onDeactivateAll: () => void;
  onChangeOrderCriterion: (criterion: OrderMusicCriterion) => void;
  onChangeOrderTimeSec: (seconds: number) => void;
}

const GENRE_SPINE_CODES: Record<string, string> = {
  intl_70s: '70s',
  intl_80s: '80s',
  intl_90s: '90s',
  intl_2000s: '00s',
  intl_2010s: '10s',
  intl_classiques: 'CLSC',
  intl_soiree: 'PRTY',
  intl_pop: 'POP',
  intl_rap_us: 'RAP',
  intl_rock: 'RCK',
  intl_rnb: 'RNB',
  intl_electro: 'ELC',
  fr_60s: 'FR60',
  fr_70s: 'FR70',
  fr_80s: 'FR80',
  fr_90s: 'FR90',
  fr_2000s: 'FR00',
  fr_2010s: 'FR10',
  fr_2020s: 'FR20',
  fr_classiques: 'CLFR',
  fr_soiree: 'SOIR',
  fr_variete: 'VAR',
  fr_rap: 'FRAP',
  fr_rap_classiques: 'RP90',
  fr_rnb: 'RNBF',
  fr_pop_rock: 'FRCK',
};

const RACK_BAR_PRESETS: Array<{
  rank: number;
  sortedRatio: number;
  scrambledRatio: number;
  label: string;
}> = [
  { rank: 1, sortedRatio: 1, scrambledRatio: 0.42, label: '#1' },
  { rank: 2, sortedRatio: 0.82, scrambledRatio: 0.78, label: '#2' },
  { rank: 3, sortedRatio: 0.65, scrambledRatio: 0.3, label: '#3' },
  { rank: 4, sortedRatio: 0.48, scrambledRatio: 0.9, label: '#4' },
  { rank: 5, sortedRatio: 0.32, scrambledRatio: 0.56, label: '#5' },
];

const QUICK_ORDER_TIMERS = [15, 20, 30, 45, 60, 90];

function ChartRackVisualizer({
  isActive,
  isStreamerMode,
  orderCriterion,
  selectedCount,
  totalCount,
  prefersReducedMotion,
}: {
  isActive: boolean;
  isStreamerMode: boolean;
  orderCriterion: OrderMusicCriterion;
  selectedCount: number;
  totalCount: number;
  prefersReducedMotion: boolean;
}) {
  const [previewScrambled, setPreviewScrambled] = useState(false);

  const coverageRatio = Math.max(0.2, selectedCount / Math.max(1, totalCount));
  const bars = previewScrambled
    ? [
        RACK_BAR_PRESETS[2],
        RACK_BAR_PRESETS[0],
        RACK_BAR_PRESETS[4],
        RACK_BAR_PRESETS[1],
        RACK_BAR_PRESETS[3],
      ]
    : RACK_BAR_PRESETS;

  return (
    <button
      type="button"
      onClick={() => {
        if (!prefersReducedMotion) {
          setPreviewScrambled((prev) => !prev);
        }
      }}
      title="Cliquer pour prévisualiser l'animation de classement"
      aria-label="Visualiseur de classement musical"
      className="group relative flex h-32 w-40 shrink-0 flex-col justify-between rounded-xl border border-white/10 bg-[#080B13] p-3 text-left transition-colors hover:border-white/20 cursor-pointer sm:h-36 sm:w-44"
    >
      <div className="flex items-center justify-between">
        <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-400">
          {!isActive
            ? 'EN PAUSE'
            : orderCriterion === 'year'
              ? 'CHRONO 5 ANS'
              : orderCriterion === 'streams'
                ? 'TOP 5 VUES'
                : 'TOP 5 MIX'}
        </span>
        <Shuffle
          className={`h-3 w-3 transition-transform duration-200 ${
            previewScrambled ? 'rotate-180' : ''
          } ${
            isActive
              ? isStreamerMode
                ? 'text-[#C49BFF]'
                : 'text-[#F59E0B]'
              : 'text-slate-600'
          }`}
        />
      </div>

      <div className="my-auto space-y-1.5 py-1">
        {bars.map((bar, slotIdx) => {
          const targetScale = isActive
            ? (previewScrambled ? bar.scrambledRatio : bar.sortedRatio) *
              (0.45 + 0.55 * coverageRatio)
            : 0.16;

          const isTopSlot = slotIdx === 0 && !previewScrambled && isActive;

          return (
            <motion.div
              key={bar.rank}
              layout={!prefersReducedMotion}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : {
                      layout: { type: 'spring', stiffness: 360, damping: 28 },
                    }
              }
              className="flex items-center gap-2"
            >
              <span
                className={`w-4 shrink-0 font-mono text-[9px] font-bold tabular-nums ${
                  isTopSlot
                    ? isStreamerMode
                      ? 'text-[#C49BFF]'
                      : 'text-[#F59E0B]'
                    : 'text-slate-500'
                }`}
              >
                {bar.label}
              </span>
              <div className="h-2 flex-1 overflow-hidden rounded-sm bg-white/[0.06]">
                <motion.div
                  initial={false}
                  animate={{ scaleX: targetScale }}
                  transition={
                    prefersReducedMotion
                      ? { duration: 0 }
                      : {
                          type: 'spring',
                          stiffness: 290,
                          damping: 26,
                          delay: slotIdx * 0.03,
                        }
                  }
                  style={{ transformOrigin: 'left' }}
                  className={`h-full w-full rounded-sm transition-colors duration-150 ${
                    !isActive
                      ? 'bg-slate-700'
                      : isTopSlot
                        ? isStreamerMode
                          ? 'bg-[#772CE8]'
                          : 'bg-[#F59E0B]'
                        : isStreamerMode
                          ? 'bg-[#A78BFA]/65'
                          : 'bg-slate-300/75'
                  }`}
                />
              </div>
            </motion.div>
          );
        })}
      </div>

      <div className="flex items-center justify-between font-mono text-[10px] tabular-nums text-slate-500">
        <span>{selectedCount}/{totalCount}</span>
        <span className="text-slate-400 group-hover:text-slate-200 transition-colors">
          {previewScrambled ? 'Trier' : 'Mélanger'}
        </span>
      </div>
    </button>
  );
}

export function OrderMusicSettingsPanel({
  isHost,
  isStreamerMode,
  orderMusicActive,
  selectedGenres,
  orderCriterion,
  orderTimeSec,
  optimisticRoundCount,
  genreCounts,
  onBack,
  onToggleCategory,
  onToggleGenre,
  onToggleGroup,
  onFocusGroup,
  onActivateAll,
  onDeactivateAll,
  onChangeOrderCriterion,
  onChangeOrderTimeSec,
}: OrderMusicSettingsPanelProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const isReady = orderMusicActive && selectedGenres.size > 0;

  return (
    <motion.div
      key="order-music-studio"
      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: 18 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-6"
    >
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <motion.button
          type="button"
          whileHover={!prefersReducedMotion ? { x: -2 } : undefined}
          whileTap={!prefersReducedMotion ? { scale: 0.96 } : undefined}
          onClick={onBack}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:border-white/30 hover:text-white whitespace-nowrap shrink-0 cursor-pointer sm:min-h-[38px]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Retour aux catégories</span>
        </motion.button>

        <motion.button
          type="button"
          role="switch"
          aria-checked={orderMusicActive}
          disabled={!isHost}
          whileTap={isHost && !prefersReducedMotion ? { scale: 0.96 } : undefined}
          onClick={onToggleCategory}
          className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg border px-3.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 sm:min-h-[38px] ${
            orderMusicActive
              ? isStreamerMode
                ? 'border-[#A78BFA]/50 bg-[#772CE8]/20 text-white'
                : 'border-[#F59E0B]/50 bg-[#F59E0B]/12 text-[#FCD34D]'
              : 'border-white/12 bg-white/[0.03] text-slate-400'
          } ${isHost ? 'cursor-pointer hover:border-white/30' : 'cursor-default opacity-75'}`}
        >
          <motion.span
            animate={
              prefersReducedMotion
                ? undefined
                : orderMusicActive
                  ? { scaleY: [0.85, 1.15, 1] }
                  : { scaleY: 1 }
            }
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="inline-flex"
          >
            <BarChart3 className="h-4 w-4" />
          </motion.span>
          <span>
            {orderMusicActive
              ? "Range dans l'ordre Musique activé"
              : "Range dans l'ordre Musique coupé"}
          </span>
        </motion.button>
      </div>

      {/* Hero Console: Interactive 5-Slot Chart Rack + Inline Timer Selector */}
      <div className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-[#0C0F18] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center min-w-0 flex-1">
          <ChartRackVisualizer
            isActive={isReady}
            isStreamerMode={isStreamerMode}
            orderCriterion={orderCriterion}
            selectedCount={selectedGenres.size}
            totalCount={BLINDTEST_V2_GENRES.length}
            prefersReducedMotion={prefersReducedMotion}
          />

          <div className="min-w-0 flex-1 space-y-2">
            <p className="font-mono text-xs font-medium text-slate-400">
              {orderCriterion === 'year'
                ? 'Chronologie · Années de sortie'
                : orderCriterion === 'streams'
                  ? 'Popularité · Vues YouTube'
                  : 'Mix · Vues YouTube & Années'}
            </p>
            <h2 className="font-display text-xl font-extrabold tracking-tight text-white sm:text-2xl">
              Range dans l’ordre · Musique
            </h2>
            <p className="max-w-lg text-xs leading-relaxed text-slate-300 sm:text-sm">
              Triez les styles musicaux et choisissez le critère de classement pour vos manches à 5 morceaux.
            </p>
            <div className="pt-0.5 font-mono text-xs tabular-nums text-slate-300">
              <strong className={isStreamerMode ? 'text-[#C4B5FD]' : 'text-[#F59E0B]'}>
                {selectedGenres.size}
              </strong>
              /{BLINDTEST_V2_GENRES.length} catégories actives
              <span aria-hidden="true" className="mx-2 text-slate-600">·</span>
              <strong className="text-white">{optimisticRoundCount}</strong> manches disponibles
            </div>
          </div>
        </div>

        {/* Inline Controls: Criterion + Timer */}
        <div className="flex shrink-0 flex-col gap-3 sm:min-w-[260px]">
          <div className="rounded-xl border border-white/[0.08] bg-[#080B13] p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
                <ListOrdered
                  className={`h-3.5 w-3.5 ${
                    isStreamerMode ? 'text-[#C4B5FD]' : 'text-[#F59E0B]'
                  }`}
                />
                Critère de tri
              </span>
              <span className="font-mono text-[11px] font-semibold text-slate-400">
                {orderCriterion === 'mixed'
                  ? 'Alternance'
                  : orderCriterion === 'streams'
                    ? 'Popularité'
                    : 'Chronologie'}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-400">
              {orderCriterion === 'mixed'
                ? 'Alterne entre vues YouTube et années de sortie'
                : orderCriterion === 'streams'
                  ? 'De la plus vue à la moins vue sur YouTube'
                  : 'De la chanson la plus ancienne à la plus récente'}
            </p>
            <div className="mt-2.5 grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'mixed', label: 'Mix', icon: AudioLines },
                  { id: 'streams', label: 'Vues YT', icon: TrendingUp },
                  { id: 'year', label: 'Année', icon: Calendar },
                ] as Array<{ id: OrderMusicCriterion; label: string; icon: typeof AudioLines }>
              ).map((opt) => {
                const active = orderCriterion === opt.id;
                const Icon = opt.icon;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={!isHost}
                    onClick={() => onChangeOrderCriterion(opt.id)}
                    className={`inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-bold transition-colors whitespace-nowrap ${
                      active
                        ? isStreamerMode
                          ? 'border-[#772CE8] bg-[#772CE8] text-white'
                          : 'border-[#F59E0B] bg-[#F59E0B] text-[#090D16]'
                        : 'border-white/10 bg-[#0F1422] text-slate-300 hover:border-white/25 hover:text-white'
                    } ${isHost ? 'cursor-pointer active:translate-y-px' : 'cursor-default opacity-65'}`}
                  >
                    <Icon className="h-3 w-3 shrink-0" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#080B13] p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
                <Clock
                  className={`h-3.5 w-3.5 ${
                    isStreamerMode ? 'text-[#C4B5FD]' : 'text-[#F59E0B]'
                  }`}
                />
                Chrono rangement
              </span>
              <span
                className={`font-mono text-xs font-extrabold tabular-nums ${
                  isStreamerMode ? 'text-[#C4B5FD]' : 'text-[#F59E0B]'
                }`}
              >
                {orderTimeSec}s
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Appliqué à toutes les questions de classement
            </p>
            <div className="mt-2.5 grid grid-cols-3 gap-1.5">
              {QUICK_ORDER_TIMERS.map((sec) => {
                const active = orderTimeSec === sec;
                return (
                  <button
                    key={sec}
                    type="button"
                    disabled={!isHost}
                    onClick={() => onChangeOrderTimeSec(sec)}
                    className={`relative min-h-[32px] rounded-lg border px-2 py-1 font-mono text-[11px] font-bold tabular-nums transition-colors ${
                      active
                        ? isStreamerMode
                          ? 'border-[#772CE8] bg-[#772CE8] text-white'
                          : 'border-[#F59E0B] bg-[#F59E0B] text-[#090D16]'
                        : 'border-white/10 bg-[#0F1422] text-slate-300 hover:border-white/25 hover:text-white'
                    } ${isHost ? 'cursor-pointer active:translate-y-px' : 'cursor-default opacity-65'}`}
                  >
                    {sec}s
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Shelf Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-5">
        <div>
          <h3 className="flex items-center gap-2 font-display text-base font-bold text-white">
            <ListOrdered
              className={`h-4 w-4 ${
                isStreamerMode ? 'text-[#C4B5FD]' : 'text-[#F59E0B]'
              }`}
            />
            <span>Catégories musicales à trier</span>
          </h3>
          {selectedGenres.size === 0 ? (
            <p className="mt-0.5 text-xs font-medium text-[#F59E0B]">
              Sélectionnez au moins un style pour générer des classements musicaux.
            </p>
          ) : (
            <p className="mt-0.5 text-xs text-slate-400">
              Activez ou retirez les styles qui composeront vos manches musicales.
            </p>
          )}
        </div>

        {isHost && (
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <motion.button
              type="button"
              whileTap={!prefersReducedMotion ? { scale: 0.96 } : undefined}
              onClick={onActivateAll}
              className={`min-h-[42px] flex-1 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer sm:min-h-[36px] sm:flex-initial ${
                isStreamerMode
                  ? 'bg-[#772CE8] text-white hover:bg-[#8945F0]'
                  : 'bg-[#F59E0B] text-[#090D16] hover:bg-[#FBBF24]'
              }`}
            >
              Tout sélectionner
            </motion.button>
            <motion.button
              type="button"
              whileTap={!prefersReducedMotion ? { scale: 0.96 } : undefined}
              onClick={onDeactivateAll}
              className="min-h-[42px] flex-1 rounded-lg border border-white/15 bg-white/[0.04] px-3.5 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:bg-white/10 whitespace-nowrap cursor-pointer sm:min-h-[36px] sm:flex-initial"
            >
              Tout retirer
            </motion.button>
          </div>
        )}
      </div>

      {/* Genre Groups: International & Français */}
      <div className="space-y-6">
        {BLINDTEST_V2_GENRE_GROUPS.map((group, groupIdx) => {
          const groupIds = group.genres.map((g) => g.id);
          const activeInGroup = groupIds.filter((id) => selectedGenres.has(id)).length;
          const allInGroup = activeInGroup === groupIds.length;
          const isExclusive = allInGroup && selectedGenres.size === groupIds.length;
          const groupRoundCount = group.genres.reduce(
            (sum, g) => sum + (genreCounts?.[g.id] ?? getDefaultOrderMusicRoundsForGenre(g.id)),
            0,
          );

          return (
            <motion.div
              key={group.id}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.22,
                delay: prefersReducedMotion ? 0 : groupIdx * 0.06,
                ease: [0.16, 1, 0.3, 1],
              }}
              className="space-y-3"
            >
              {/* Group Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#121622] text-slate-300"
                    aria-hidden="true"
                  >
                    {group.id === 'international' ? (
                      <Globe2 className="h-4 w-4" />
                    ) : (
                      <span className="font-mono text-xs font-bold">FR</span>
                    )}
                  </span>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <h4 className="font-display text-sm font-bold text-white sm:text-base">
                        {group.label}
                      </h4>
                      <span className="font-mono text-xs tabular-nums text-slate-400">
                        {activeInGroup}/{group.genres.length} · {groupRoundCount} manches
                      </span>
                    </div>
                    <p className="truncate text-xs text-slate-400">{group.description}</p>
                  </div>
                </div>

                {isHost && (
                  <div className="flex items-center gap-2">
                    <motion.button
                      type="button"
                      disabled={isExclusive}
                      whileTap={!isExclusive && !prefersReducedMotion ? { scale: 0.95 } : undefined}
                      onClick={() => onFocusGroup(group)}
                      className={`min-h-[38px] rounded-lg border px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap sm:min-h-[32px] sm:px-2.5 ${
                        isExclusive
                          ? isStreamerMode
                            ? 'border-[#A78BFA]/45 bg-[#772CE8]/20 text-[#DDD6FE] cursor-default'
                            : 'border-[#F59E0B]/45 bg-[#F59E0B]/15 text-[#FCD34D] cursor-default'
                          : 'border-white/12 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white cursor-pointer'
                      }`}
                    >
                      {isExclusive ? 'Solo actif' : 'Solo'}
                    </motion.button>
                    <motion.button
                      type="button"
                      whileTap={!prefersReducedMotion ? { scale: 0.95 } : undefined}
                      onClick={() => onToggleGroup(group)}
                      className="min-h-[38px] rounded-lg border border-white/12 bg-white/[0.03] px-3 py-1 text-xs font-semibold text-slate-300 transition-colors hover:border-white/25 hover:text-white whitespace-nowrap cursor-pointer sm:min-h-[32px] sm:px-2.5"
                    >
                      {allInGroup ? 'Tout retirer' : 'Tout cocher'}
                    </motion.button>
                  </div>
                )}
              </div>

              {/* Chart Cards Grid with Original Animated 3-Step Ranking Bars */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {group.genres.map((genre, idx) => {
                  const active = selectedGenres.has(genre.id);
                  const roundCount =
                    genreCounts?.[genre.id] ?? getDefaultOrderMusicRoundsForGenre(genre.id);
                  const code = GENRE_SPINE_CODES[genre.id] ?? 'MIX';

                  return (
                    <motion.button
                      key={genre.id}
                      type="button"
                      disabled={!isHost}
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.18,
                        delay: prefersReducedMotion ? 0 : Math.min(idx, 8) * 0.02,
                        ease: [0.16, 1, 0.3, 1],
                      }}
                      whileTap={isHost && !prefersReducedMotion ? { scale: 0.98 } : undefined}
                      onClick={() => onToggleGenre(genre.id)}
                      aria-pressed={active}
                      className={`group relative flex min-h-[62px] items-center justify-between gap-3 overflow-hidden rounded-xl border px-3.5 py-2.5 text-left transition-[transform,background-color,border-color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                        active
                          ? isStreamerMode
                            ? 'border-[#A78BFA]/45 bg-[#171326] hover:border-[#C4B5FD]/65'
                            : 'border-[#F59E0B]/45 bg-[#131826] hover:border-[#FBBF24]/65'
                          : 'border-white/[0.08] bg-[#090C15] hover:border-white/20 hover:bg-[#0E1320]'
                      } ${isHost ? 'cursor-pointer hover:-translate-y-0.5' : 'cursor-default'}`}
                    >
                      {/* Active left rail accent */}
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none absolute inset-y-2.5 left-0 w-[2.5px] origin-center rounded-r-sm transition-[transform,opacity] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                          active ? 'scale-y-100 opacity-100' : 'scale-y-0 opacity-0'
                        } ${isStreamerMode ? 'bg-[#772CE8]' : 'bg-[#F59E0B]'}`}
                      />

                      {/* Left Catalog Code + Label */}
                      <div className="relative z-10 flex min-w-0 flex-1 items-center gap-3">
                        <span
                          className={`flex h-9 w-11 shrink-0 items-center justify-center rounded-lg border font-mono text-[10px] font-bold tracking-wider transition-colors ${
                            active
                              ? isStreamerMode
                                ? 'border-[#A78BFA]/35 bg-[#231B3B] text-[#DDD6FE]'
                                : 'border-[#F59E0B]/35 bg-[#1D212D] text-[#F59E0B]'
                              : 'border-white/10 bg-[#0D1018] text-slate-400'
                          }`}
                        >
                          {code}
                        </span>

                        <div className="min-w-0 flex-1">
                          <p
                            className={`truncate text-xs font-bold leading-tight sm:text-sm ${
                              active ? 'text-white' : 'text-slate-300'
                            }`}
                          >
                            {genre.label}
                          </p>
                          <p className="mt-0.5 truncate text-[11px] tabular-nums text-slate-400">
                            {genre.description} · {roundCount} manches
                          </p>
                        </div>
                      </div>

                      {/* Right: Animated 3-Step Ranking Bars + Check */}
                      <div className="relative z-10 flex shrink-0 items-center gap-2.5">
                        <div
                          aria-hidden="true"
                          className="flex h-6 items-end gap-[3px] px-1"
                        >
                          <span
                            className={`w-[3.5px] origin-bottom rounded-t-sm transition-transform duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
                              active
                                ? isStreamerMode
                                  ? 'h-5 scale-y-100 bg-[#A78BFA] group-hover:scale-y-70'
                                  : 'h-5 scale-y-100 bg-[#F59E0B] group-hover:scale-y-70'
                                : 'h-5 scale-y-30 bg-slate-700'
                            }`}
                          />
                          <span
                            style={{ transitionDelay: active ? '40ms' : '0ms' }}
                            className={`w-[3.5px] origin-bottom rounded-t-sm transition-transform duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
                              active
                                ? isStreamerMode
                                  ? 'h-3.5 scale-y-100 bg-[#C4B5FD]/80 group-hover:scale-y-135'
                                  : 'h-3.5 scale-y-100 bg-slate-200/85 group-hover:scale-y-135'
                                : 'h-3.5 scale-y-40 bg-slate-700'
                            }`}
                          />
                          <span
                            style={{ transitionDelay: active ? '80ms' : '0ms' }}
                            className={`w-[3.5px] origin-bottom rounded-t-sm transition-transform duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
                              active
                                ? 'h-2 scale-y-100 bg-slate-400/80 group-hover:scale-y-125'
                                : 'h-2 scale-y-50 bg-slate-700'
                            }`}
                          />
                        </div>

                        <span
                          aria-hidden="true"
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-[transform,background-color,border-color] duration-150 ${
                            active
                              ? isStreamerMode
                                ? 'scale-100 border-[#772CE8] bg-[#772CE8] text-white'
                                : 'scale-100 border-[#F59E0B] bg-[#F59E0B] text-[#090D16]'
                              : 'scale-90 border-white/15 bg-black/30 text-transparent'
                          }`}
                        >
                          <Check className="h-3.5 w-3.5 stroke-[2.75]" />
                        </span>
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            </motion.div>
          );
        })}
      </div>
    </motion.div>
  );
}
