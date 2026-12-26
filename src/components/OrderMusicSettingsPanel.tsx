import {
  ArrowLeft,
  AudioLines,
  BarChart3,
  Calendar,
  Check,
  Clock,
  Globe2,
  ListOrdered,
  Search,
  Shuffle,
  TrendingUp,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useMemo, useState } from 'react';
import {
  BLINDTEST_V2_GENRE_GROUPS,
  BLINDTEST_V2_GENRES,
  getDefaultOrderMusicRoundsForGenre,
} from '../shared/types.ts';
import type { BlindtestV2GenreGroup, BlindtestV2GenreMeta, OrderMusicCriterion } from '../shared/types.ts';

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

type GenreKindFilter = 'all' | 'decades' | 'styles' | 'active';

interface GenreSleeveTheme {
  code: string;
  bg: string;
  ring: string;
  label: string;
  ink: string;
  kind: 'decades' | 'styles';
}

/**
 * Curated matte record-sleeve palette inspired by classic vinyl pressings.
 * Desaturated, balanced hues prevent the flat wall-of-yellow effect while
 * keeping strong contrast against the #090C15 canvas.
 */
const GENRE_SLEEVE_THEMES: Record<string, GenreSleeveTheme> = {
  // International — Decades
  intl_70s: { code: '70', bg: '#B86437', ring: '#D98E62', label: '#E7B08A', ink: '#FFF7F0', kind: 'decades' },
  intl_80s: { code: '80', bg: '#A6426A', ring: '#D16C94', label: '#E39EB8', ink: '#FFF5F8', kind: 'decades' },
  intl_90s: { code: '90', bg: '#2A7F73', ring: '#4FB0A2', label: '#8FD4CA', ink: '#F0FDFB', kind: 'decades' },
  intl_2000s: { code: '00', bg: '#37679B', ring: '#6193CA', label: '#9BC0E8', ink: '#F2F7FD', kind: 'decades' },
  intl_2010s: { code: '10', bg: '#6C4F91', ring: '#9779BE', label: '#C2ADE0', ink: '#F8F4FD', kind: 'decades' },
  // International — Styles & Classics
  intl_classiques: { code: '★', bg: '#9F7A2A', ring: '#CDA750', label: '#E8CC84', ink: '#FFFBF0', kind: 'styles' },
  intl_pop: { code: 'POP', bg: '#B55153', ring: '#DA7B7D', label: '#EBB0B1', ink: '#FFF5F5', kind: 'styles' },
  intl_rap_us: { code: 'RAP', bg: '#943B3B', ring: '#C46464', label: '#DF9B9B', ink: '#FFF5F5', kind: 'styles' },
  intl_rock: { code: 'RCK', bg: '#A3482B', ring: '#CF7153', label: '#E6A793', ink: '#FFF6F2', kind: 'styles' },
  intl_rnb: { code: 'R&B', bg: '#7F3B5B', ring: '#B06488', label: '#D49EB7', ink: '#FDF5F9', kind: 'styles' },
  intl_electro: { code: 'ELC', bg: '#27708A', ring: '#4EA0BC', label: '#8FC8DB', ink: '#F0FAFD', kind: 'styles' },

  // Français — Decades
  fr_60s: { code: '60', bg: '#846A4D', ring: '#B09576', label: '#D4C0A8', ink: '#FAF6F0', kind: 'decades' },
  fr_70s: { code: '70', bg: '#B36339', ring: '#D68D65', label: '#E6B293', ink: '#FFF7F2', kind: 'decades' },
  fr_80s: { code: '80', bg: '#9F456D', ring: '#CB7098', label: '#E0A3BE', ink: '#FFF5F9', kind: 'decades' },
  fr_90s: { code: '90', bg: '#2B7A72', ring: '#50A89F', label: '#91CFC8', ink: '#F0FCFB', kind: 'decades' },
  fr_2000s: { code: '00', bg: '#3B6696', ring: '#6490C1', label: '#9CBDE0', ink: '#F2F7FD', kind: 'decades' },
  fr_2010s: { code: '10', bg: '#6D528C', ring: '#967AB8', label: '#C2AEDB', ink: '#F7F4FC', kind: 'decades' },
  fr_2020s: { code: '20', bg: '#4E7D4B', ring: '#78AA74', label: '#A8CEA5', ink: '#F2FAF1', kind: 'decades' },
  // Français — Styles & Classics
  fr_classiques: { code: '★', bg: '#99752B', ring: '#C7A252', label: '#E3C888', ink: '#FFFBF0', kind: 'styles' },
  fr_variete: { code: 'VAR', bg: '#345082', ring: '#5B7BB2', label: '#99B0D9', ink: '#F2F6FC', kind: 'styles' },
  fr_rap: { code: 'RAP', bg: '#913A3A', ring: '#BF6262', label: '#DC9A9A', ink: '#FFF5F5', kind: 'styles' },
  fr_rap_classiques: { code: '90s', bg: '#7A5837', ring: '#A6815E', label: '#CCAFA0', ink: '#FAF6F2', kind: 'styles' },
  fr_rnb: { code: 'R&B', bg: '#7A3A59', ring: '#A86284', label: '#CE9BB4', ink: '#FDF5F9', kind: 'styles' },
  fr_pop_rock: { code: 'PRK', bg: '#9C492F', ring: '#C87257', label: '#E0A694', ink: '#FFF6F3', kind: 'styles' },
};

const DEFAULT_SLEEVE_THEME: GenreSleeveTheme = {
  code: 'MIX',
  bg: '#4B5563',
  ring: '#6B7280',
  label: '#9CA3AF',
  ink: '#F8FAFC',
  kind: 'styles',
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

const CRITERION_OPTIONS: Array<{
  id: OrderMusicCriterion;
  label: string;
  hint: string;
  icon: typeof AudioLines;
}> = [
  { id: 'mixed', label: 'Mix', hint: 'Alterne vues YouTube et années de sortie', icon: AudioLines },
  { id: 'streams', label: 'Vues YT', hint: 'De la plus vue à la moins vue sur YouTube', icon: TrendingUp },
  { id: 'year', label: 'Année', hint: 'De la chanson la plus ancienne à la plus récente', icon: Calendar },
];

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

  const coverageRatio = Math.max(0.22, selectedCount / Math.max(1, totalCount));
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
      className="group relative flex h-32 w-40 shrink-0 cursor-pointer flex-col justify-between rounded-xl border border-white/[0.08] bg-[#080B13] p-3 text-left transition-colors hover:border-white/20 sm:h-36 sm:w-44"
    >
      <div className="flex items-center justify-between">
        <span className="font-mono text-[10px] font-semibold tracking-wider text-slate-400">
          {!isActive
            ? 'En pause'
            : orderCriterion === 'year'
              ? 'Chrono 5 ans'
              : orderCriterion === 'streams'
                ? 'Top 5 vues'
                : 'Top 5 mix'}
        </span>
        <Shuffle
          className={`h-3 w-3 transition-transform duration-200 ${
            previewScrambled ? 'rotate-180' : ''
          } ${
            isActive
              ? isStreamerMode
                ? 'text-[#B794F6]'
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
                  : { layout: { type: 'spring', stiffness: 380, damping: 30 } }
              }
              className="flex items-center gap-2"
            >
              <span
                className={`w-4 shrink-0 font-mono text-[9px] font-bold tabular-nums ${
                  isTopSlot
                    ? isStreamerMode
                      ? 'text-[#C4B5FD]'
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
                          stiffness: 300,
                          damping: 26,
                          delay: slotIdx * 0.025,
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
                          ? 'bg-[#A78BFA]/60'
                          : 'bg-slate-300/70'
                  }`}
                />
              </div>
            </motion.div>
          );
        })}
      </div>

      <div className="flex items-center justify-between font-mono text-[10px] tabular-nums text-slate-500">
        <span>
          {selectedCount}/{totalCount}
        </span>
        <span className="text-slate-400 transition-colors group-hover:text-slate-200">
          {previewScrambled ? 'Trier' : 'Mélanger'}
        </span>
      </div>
    </button>
  );
}

function GenreSleeveCard({
  genre,
  active,
  roundCount,
  isHost,
  prefersReducedMotion,
  onToggle,
}: {
  genre: BlindtestV2GenreMeta;
  active: boolean;
  roundCount: number;
  isHost: boolean;
  prefersReducedMotion: boolean;
  onToggle: (genreId: string) => void;
}) {
  const theme = GENRE_SLEEVE_THEMES[genre.id] ?? DEFAULT_SLEEVE_THEME;

  return (
    <motion.button
      layout={!prefersReducedMotion}
      initial={prefersReducedMotion ? false : { opacity: 0, y: 8, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      type="button"
      disabled={!isHost}
      onClick={() => onToggle(genre.id)}
      aria-pressed={active}
      className={`group relative flex min-h-[70px] items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition-[transform,background-color,border-color,opacity] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 ${
        active
          ? 'border-white/[0.14] bg-[#111624] hover:border-white/[0.26] hover:bg-[#151C2D]'
          : 'border-white/[0.06] bg-[#0A0D16]/90 opacity-70 hover:border-white/[0.15] hover:bg-[#0E1320] hover:opacity-100'
      } ${isHost ? 'cursor-pointer hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.99]' : 'cursor-default'}`}
    >
      {/* Left: Miniature Vinyl Sleeve with Peeking Spinning Record */}
      <div className="relative h-11 w-[58px] shrink-0 select-none" aria-hidden="true">
        {/* Peeking vinyl disc */}
        <span
          className={`absolute left-[2px] top-[3px] flex h-[38px] w-[38px] items-center justify-center rounded-full border border-white/10 bg-[#0D0F14] shadow-[0_2px_6px_rgba(0,0,0,0.55)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            active
              ? 'translate-x-[15px] rotate-[14deg] group-hover:translate-x-[20px] group-hover:rotate-[155deg]'
              : 'translate-x-[2px] rotate-0 group-hover:translate-x-[11px] group-hover:rotate-[55deg]'
          }`}
        >
          {/* Subtle concentric vinyl groove rings */}
          <span className="flex h-[28px] w-[28px] items-center justify-center rounded-full border border-white/[0.07]">
            <span
              className="flex h-[14px] w-[14px] items-center justify-center rounded-full border border-black/30"
              style={{ backgroundColor: active ? theme.label : '#374151' }}
            >
              <span className="h-[3.5px] w-[3.5px] rounded-full bg-[#090C15]" />
            </span>
          </span>
        </span>

        {/* Front matte album sleeve */}
        <span
          className={`relative z-10 flex h-11 w-11 flex-col items-center justify-center overflow-hidden rounded-lg border shadow-[2px_0_8px_rgba(0,0,0,0.45)] transition-[filter,transform,border-color] duration-200 ${
            active
              ? 'border-white/20 grayscale-0'
              : 'border-white/10 grayscale-[82%] group-hover:grayscale-[35%]'
          }`}
          style={{ backgroundColor: theme.bg }}
        >
          {/* Fine archival paper frame rule inside sleeve */}
          <span
            className="pointer-events-none absolute inset-[3px] rounded-[5px] border"
            style={{ borderColor: active ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.1)' }}
          />
          <span
            className={`relative z-10 font-display font-extrabold leading-none tracking-tight ${
              theme.code.length <= 2 ? 'text-[17px]' : 'text-[11px] tracking-[0.06em]'
            }`}
            style={{ color: theme.ink }}
          >
            {theme.code}
          </span>
        </span>
      </div>

      {/* Center: Uncut Genre Name & Clean Description */}
      <div className="min-w-0 flex-1">
        <p
          className={`truncate font-display text-[13.5px] font-bold leading-snug transition-colors sm:text-sm ${
            active ? 'text-white' : 'text-slate-300 group-hover:text-slate-100'
          }`}
        >
          {genre.label}
        </p>
        <p className="mt-0.5 truncate text-[11px] leading-snug text-slate-400">
          {genre.description}
        </p>
      </div>

      {/* Right: Dedicated Unclipped Round Count + Genre-Tinted Tactile Toggle */}
      <div className="flex shrink-0 items-center gap-2.5 pl-1">
        <div className="flex flex-col items-end leading-none">
          <span
            className={`font-mono text-xs font-bold tabular-nums transition-colors ${
              active ? 'text-slate-200' : 'text-slate-500 group-hover:text-slate-400'
            }`}
          >
            {roundCount}
          </span>
          <span className="mt-0.5 text-[9.5px] font-medium text-slate-500">
            manches
          </span>
        </div>

        <span
          aria-hidden="true"
          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-[transform,background-color,border-color] duration-150 ${
            active
              ? 'scale-100 border-transparent text-[#090D16]'
              : 'scale-90 border-white/15 bg-black/35 text-transparent group-hover:border-white/30'
          }`}
          style={active ? { backgroundColor: theme.label } : undefined}
        >
          <Check className="h-3.5 w-3.5 stroke-[2.75]" />
        </span>
      </div>
    </motion.button>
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
  const [kindFilter, setKindFilter] = useState<GenreKindFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const isReady = orderMusicActive && selectedGenres.size > 0;
  const activeAccentText = isStreamerMode ? 'text-[#C4B5FD]' : 'text-[#F59E0B]';
  const activeRailBg = isStreamerMode ? 'bg-[#772CE8]' : 'bg-[#F59E0B]';
  const activeRailText = isStreamerMode ? 'text-white' : 'text-[#090D16]';

  const normalizedSearch = searchQuery
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

  const filterCounts = useMemo(() => {
    let decades = 0;
    let styles = 0;
    let active = 0;
    for (const g of BLINDTEST_V2_GENRES) {
      const kind = (GENRE_SLEEVE_THEMES[g.id] ?? DEFAULT_SLEEVE_THEME).kind;
      if (kind === 'decades') decades++;
      else styles++;
      if (selectedGenres.has(g.id)) active++;
    }
    return { all: BLINDTEST_V2_GENRES.length, decades, styles, active };
  }, [selectedGenres]);

  const currentCriterionMeta =
    CRITERION_OPTIONS.find((c) => c.id === orderCriterion) ?? CRITERION_OPTIONS[0];

  const visibleGroups = useMemo(() => {
    return BLINDTEST_V2_GENRE_GROUPS.map((group) => {
      const genres = group.genres.filter((genre) => {
        const theme = GENRE_SLEEVE_THEMES[genre.id] ?? DEFAULT_SLEEVE_THEME;
        if (kindFilter === 'decades' && theme.kind !== 'decades') return false;
        if (kindFilter === 'styles' && theme.kind !== 'styles') return false;
        if (kindFilter === 'active' && !selectedGenres.has(genre.id)) return false;
        if (normalizedSearch) {
          const hay = `${genre.label} ${genre.description} ${group.label}`
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase();
          if (!hay.includes(normalizedSearch)) return false;
        }
        return true;
      });
      return { group, genres };
    }).filter((entry) => entry.genres.length > 0);
  }, [kindFilter, normalizedSearch, selectedGenres]);

  const hasActiveFilters = kindFilter !== 'all' || normalizedSearch.length > 0;

  return (
    <motion.div
      key="order-music-studio"
      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: 18 }}
      animate={{ opacity: 1, x: 0 }}
      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: 16 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-6"
    >
      {/* Top Action Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <motion.button
          type="button"
          whileHover={!prefersReducedMotion ? { x: -2 } : undefined}
          whileTap={!prefersReducedMotion ? { scale: 0.97 } : undefined}
          onClick={onBack}
          className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-lg border border-white/12 bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-slate-200 transition-colors hover:border-white/28 hover:text-white whitespace-nowrap shrink-0 sm:min-h-[38px]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Retour aux catégories</span>
        </motion.button>

        <motion.button
          type="button"
          role="switch"
          aria-checked={orderMusicActive}
          disabled={!isHost}
          whileTap={isHost && !prefersReducedMotion ? { scale: 0.97 } : undefined}
          onClick={onToggleCategory}
          className={`inline-flex min-h-[42px] items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap shrink-0 sm:min-h-[38px] ${
            orderMusicActive
              ? isStreamerMode
                ? 'border-[#A78BFA]/45 bg-[#772CE8]/18 text-white'
                : 'border-white/20 bg-white/[0.08] text-white'
              : 'border-white/10 bg-white/[0.03] text-slate-400'
          } ${isHost ? 'cursor-pointer hover:border-white/30' : 'cursor-default opacity-75'}`}
        >
          <BarChart3
            className={`h-4 w-4 ${orderMusicActive ? activeAccentText : 'text-slate-500'}`}
          />
          <span>
            {orderMusicActive
              ? "Range dans l'ordre Musique activé"
              : "Range dans l'ordre Musique coupé"}
          </span>
        </motion.button>
      </div>

      {/* Hero Studio Console: Interactive Visualizer + Fluid Sliding Controls */}
      <div className="flex flex-col gap-5 rounded-2xl border border-white/[0.08] bg-[#0D111C] p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 flex-1 flex-col gap-4 sm:flex-row sm:items-center">
          <ChartRackVisualizer
            isActive={isReady}
            isStreamerMode={isStreamerMode}
            orderCriterion={orderCriterion}
            selectedCount={selectedGenres.size}
            totalCount={BLINDTEST_V2_GENRES.length}
            prefersReducedMotion={prefersReducedMotion}
          />

          <div className="min-w-0 flex-1 space-y-2">
            <p className="font-mono text-[11px] font-medium text-slate-400">
              {currentCriterionMeta.label} · {orderTimeSec}s par manche
            </p>
            <h2 className="font-display text-xl font-extrabold tracking-tight text-white [text-wrap:balance] sm:text-2xl">
              Range dans l’ordre · Musique
            </h2>
            <p className="max-w-lg text-xs leading-relaxed text-slate-400 sm:text-[13px]">
              Composez votre bac de vinyles en activant les décennies et styles à classer par popularité ou chronologie.
            </p>
            <div className="pt-0.5 font-mono text-xs tabular-nums text-slate-300">
              <strong className={activeAccentText}>{selectedGenres.size}</strong>
              <span className="text-slate-500">/{BLINDTEST_V2_GENRES.length} styles</span>
              <span aria-hidden="true" className="mx-2 text-slate-700">·</span>
              <strong className="text-white">{optimisticRoundCount}</strong>
              <span className="text-slate-500"> manches disponibles</span>
            </div>
          </div>
        </div>

        {/* Hardware-Style Sliding Segmented Controls */}
        <div className="flex shrink-0 flex-col gap-3.5 sm:flex-row lg:w-[320px] lg:flex-col">
          {/* Criterion */}
          <div className="flex-1 space-y-1.5">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                <ListOrdered className={`h-3.5 w-3.5 ${activeAccentText}`} />
                Critère de tri
              </span>
              <span className="truncate text-[11px] text-slate-500">
                {orderCriterion === 'mixed'
                  ? 'Alternance'
                  : orderCriterion === 'streams'
                    ? 'Popularité'
                    : 'Chronologie'}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1 rounded-lg border border-white/[0.08] bg-[#080B13] p-1">
              {CRITERION_OPTIONS.map((opt) => {
                const active = orderCriterion === opt.id;
                const Icon = opt.icon;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={!isHost}
                    onClick={() => onChangeOrderCriterion(opt.id)}
                    className={`relative flex min-h-[34px] items-center justify-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-bold transition-colors whitespace-nowrap ${
                      active ? activeRailText : 'text-slate-400 hover:text-slate-100'
                    } ${isHost ? 'cursor-pointer' : 'cursor-default opacity-65'}`}
                  >
                    {active && (
                      <motion.span
                        layoutId="order-criterion-pill"
                        transition={
                          prefersReducedMotion
                            ? { duration: 0 }
                            : { type: 'spring', stiffness: 460, damping: 34 }
                        }
                        className={`absolute inset-0 rounded-md ${activeRailBg}`}
                      />
                    )}
                    <Icon className="relative z-10 h-3 w-3 shrink-0" />
                    <span className="relative z-10">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Timer */}
          <div className="flex-1 space-y-1.5">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                <Clock className={`h-3.5 w-3.5 ${activeAccentText}`} />
                Chrono rangement
              </span>
              <span className={`font-mono text-xs font-bold tabular-nums ${activeAccentText}`}>
                {orderTimeSec}s
              </span>
            </div>

            <div className="grid grid-cols-6 gap-1 rounded-lg border border-white/[0.08] bg-[#080B13] p-1">
              {QUICK_ORDER_TIMERS.map((sec) => {
                const active = orderTimeSec === sec;
                return (
                  <button
                    key={sec}
                    type="button"
                    disabled={!isHost}
                    onClick={() => onChangeOrderTimeSec(sec)}
                    className={`relative flex min-h-[32px] items-center justify-center rounded-md px-1 font-mono text-[11px] font-bold tabular-nums transition-colors ${
                      active ? activeRailText : 'text-slate-400 hover:text-slate-100'
                    } ${isHost ? 'cursor-pointer' : 'cursor-default opacity-65'}`}
                  >
                    {active && (
                      <motion.span
                        layoutId="order-timer-pill"
                        transition={
                          prefersReducedMotion
                            ? { duration: 0 }
                            : { type: 'spring', stiffness: 460, damping: 34 }
                        }
                        className={`absolute inset-0 rounded-md ${activeRailBg}`}
                      />
                    )}
                    <span className="relative z-10">{sec}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Crate Toolbar: Filter Tabs + Search + Bulk Actions */}
      <div className="space-y-4 border-t border-white/[0.08] pt-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-display text-base font-bold text-white sm:text-lg">
              Bac de styles musicaux
            </h3>
            {selectedGenres.size === 0 ? (
              <p className="mt-0.5 text-xs font-medium text-[#F59E0B]">
                Sélectionnez au moins un style pour lancer des classements musicaux.
              </p>
            ) : (
              <p className="mt-0.5 text-xs text-slate-400">
                Cliquez sur une pochette pour l’ajouter ou la retirer de la partie.
              </p>
            )}
          </div>

          {isHost && (
            <div className="flex w-full items-center gap-2 sm:w-auto">
              <button
                type="button"
                onClick={onActivateAll}
                className={`${
                  isStreamerMode ? 'launch-btn-twitch' : 'launch-btn-amber'
                } inline-flex min-h-[40px] flex-1 cursor-pointer items-center justify-center rounded-lg px-4 py-2 text-xs font-bold whitespace-nowrap sm:min-h-[36px] sm:flex-initial`}
              >
                Tout sélectionner
              </button>
              <button
                type="button"
                onClick={onDeactivateAll}
                className="inline-flex min-h-[40px] flex-1 cursor-pointer items-center justify-center rounded-lg border border-white/12 bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-slate-200 transition-colors hover:border-white/25 hover:bg-white/[0.08] active:translate-y-px whitespace-nowrap sm:min-h-[36px] sm:flex-initial"
              >
                Tout retirer
              </button>
            </div>
          )}
        </div>

        {/* Segmented Filter Tabs + Quick Search */}
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-white/[0.08] bg-[#080B13] p-1">
            {(
              [
                { id: 'all', label: 'Tout', count: filterCounts.all },
                { id: 'decades', label: 'Décennies', count: filterCounts.decades },
                { id: 'styles', label: 'Styles', count: filterCounts.styles },
                { id: 'active', label: 'Actifs', count: filterCounts.active },
              ] as Array<{ id: GenreKindFilter; label: string; count: number }>
            ).map((tab) => {
              const active = kindFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setKindFilter(tab.id)}
                  className={`relative inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                    active ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="order-crate-filter-pill"
                      transition={
                        prefersReducedMotion
                          ? { duration: 0 }
                          : { type: 'spring', stiffness: 460, damping: 34 }
                      }
                      className="absolute inset-0 rounded-md border border-white/[0.12] bg-[#161C2C]"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                  <span
                    className={`relative z-10 font-mono text-[10.5px] tabular-nums ${
                      active ? activeAccentText : 'text-slate-500'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filtrer un style..."
              aria-label="Filtrer les styles musicaux"
              className="min-h-[42px] w-full rounded-lg border border-white/[0.1] bg-[#080B13] pl-8.5 pr-10 text-base text-white placeholder:text-slate-500 transition-colors focus:border-white/30 focus:outline-none sm:min-h-[38px] sm:pr-8 sm:text-xs"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Effacer le filtre"
                className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-slate-400 hover:bg-white/10 hover:text-white sm:right-2 sm:h-6 sm:w-6"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Record Crates: International & Français */}
      {visibleGroups.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-white/[0.08] bg-[#0B0F1A] px-6 py-10 text-center">
          <p className="text-sm font-semibold text-slate-200">
            Aucun style ne correspond à votre filtre.
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setKindFilter('all');
                setSearchQuery('');
              }}
              className="mt-3 inline-flex min-h-[36px] cursor-pointer items-center rounded-lg border border-white/15 bg-white/[0.05] px-3.5 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:border-white/30 hover:text-white"
            >
              Réinitialiser les filtres
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-7">
          {visibleGroups.map(({ group, genres }, groupIdx) => {
            const groupIds = group.genres.map((g) => g.id);
            const activeInGroup = groupIds.filter((id) => selectedGenres.has(id)).length;
            const allInGroup = activeInGroup === groupIds.length;
            const isExclusive = allInGroup && selectedGenres.size === groupIds.length;
            const groupRoundCount = group.genres.reduce(
              (sum, g) => sum + (genreCounts?.[g.id] ?? getDefaultOrderMusicRoundsForGenre(g.id)),
              0,
            );

            return (
              <motion.section
                key={group.id}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.24,
                  delay: prefersReducedMotion ? 0 : groupIdx * 0.05,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className="space-y-3.5"
              >
                {/* Clean Editorial Crate Header */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-white/[0.07] pb-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.1] bg-[#121725] text-slate-300"
                      aria-hidden="true"
                    >
                      {group.id === 'international' ? (
                        <Globe2 className="h-4 w-4" />
                      ) : (
                        <span className="font-mono text-[11px] font-bold">FR</span>
                      )}
                    </span>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-2">
                        <h4 className="font-display text-sm font-bold text-white sm:text-base">
                          {group.label}
                        </h4>
                        <span className="font-mono text-[11px] tabular-nums text-slate-400">
                          {activeInGroup}/{group.genres.length} actifs
                          <span aria-hidden="true" className="mx-1.5 text-slate-600">·</span>
                          {groupRoundCount} manches
                        </span>
                      </div>
                      <p className="truncate text-[11.5px] text-slate-500">{group.description}</p>
                    </div>
                  </div>

                  {isHost && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isExclusive}
                        onClick={() => onFocusGroup(group)}
                        className={`min-h-[36px] rounded-lg border px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap sm:min-h-[30px] sm:px-2.5 ${
                          isExclusive
                            ? 'cursor-default border-white/20 bg-white/[0.08] text-white'
                            : 'cursor-pointer border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white active:translate-y-px'
                        }`}
                      >
                        {isExclusive ? 'Solo actif' : 'Solo'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleGroup(group)}
                        className="min-h-[36px] cursor-pointer rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1 text-xs font-semibold text-slate-300 transition-colors hover:border-white/25 hover:text-white active:translate-y-px whitespace-nowrap sm:min-h-[30px] sm:px-2.5"
                      >
                        {allInGroup ? 'Tout retirer' : 'Tout cocher'}
                      </button>
                    </div>
                  )}
                </div>

                {/* Sleeve Grid */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  <AnimatePresence mode="popLayout" initial={false}>
                    {genres.map((genre) => (
                      <GenreSleeveCard
                        key={genre.id}
                        genre={genre}
                        active={selectedGenres.has(genre.id)}
                        roundCount={
                          genreCounts?.[genre.id] ?? getDefaultOrderMusicRoundsForGenre(genre.id)
                        }
                        isHost={isHost}
                        prefersReducedMotion={prefersReducedMotion}
                        onToggle={onToggleGenre}
                      />
                    ))}
                  </AnimatePresence>
                </div>
              </motion.section>
            );
          })}
        </div>
      )}
    </motion.div>
  );
}
