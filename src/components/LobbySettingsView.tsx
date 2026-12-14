import {
  ArrowLeft,
  LayoutGrid,
  Minus,
  Play,
  Plus,
  Search,
  ShieldBan,
  SlidersHorizontal,
  X,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useMemo, useState } from 'react';
import {
  ALL_BLINDTEST_V2_GENRE_IDS,
  ALL_CATEGORIES,
  ALL_DIFFICULTIES,
  BLINDTEST_V2_GENRES,
  CATEGORY_EMOJIS,
  isBetaCategory,
  ORDER_GENERAL_CATEGORY,
  ORDER_MUSIC_CATEGORY,
  STREAMER_DISABLED_CATEGORIES,
  THEME_GROUPS,
} from '../shared/types.ts';
import type {
  BlindtestV2AnswerMode,
  BlindtestV2GenreGroup,
  BlindtestV2GuessTarget,
  FreeTextTolerance,
  QuestionDifficulty,
  RoomSettings,
  RoomStatePayload,
  ThemeGroup,
} from '../shared/types.ts';
import { BlindtestV2SettingsPanel } from './BlindtestV2SettingsPanel.tsx';

interface LobbySettingsViewProps {
  room: RoomStatePayload;
  localSettings: RoomSettings;
  isHost: boolean;
  hostNickname: string;
  connectedPlayersCount: number;
  saveStatus: 'idle' | 'saving' | 'saved';
  starting: boolean;
  startError: string | null;
  onBackToSalon: () => void;
  onQueueUpdate: (patch: Partial<RoomSettings>) => void;
  onStartGame: () => void;
}

type SettingsTab = 'categories' | 'rules';

const BLINDTEST_V2_CAT = 'Blindtest V2 (Bêta)';

const TOLERANCE_INFO: Record<
  FreeTextTolerance,
  { label: string; description: string }
> = {
  strict: {
    label: 'Strict',
    description: 'Réponse exacte requise (casse, accents et ponctuation nettoyés).',
  },
  normal: {
    label: 'Normal',
    description: 'Mots collés et fautes de frappe tolérées (nombres exacts).',
  },
  permissive: {
    label: 'Permissif',
    description: 'Un mot important toléré + fautes, avec garde anti-spam (défaut).',
  },
};

const DIFFICULTY_META: Record<
  QuestionDifficulty,
  {
    label: string;
    dotClass: string;
  }
> = {
  facile: {
    label: 'Facile',
    dotClass: 'bg-emerald-400',
  },
  moyen: {
    label: 'Moyen',
    dotClass: 'bg-amber-400',
  },
  difficile: {
    label: 'Difficile',
    dotClass: 'bg-rose-400',
  },
};

interface QuickPreset {
  id: string;
  label: string;
  categories: string[] | 'ALL';
}

const QUICK_PRESETS: QuickPreset[] = [
  { id: 'all', label: 'Tout', categories: 'ALL' },
  {
    id: 'culture',
    label: 'Culture & Savoir',
    categories: [
      'Culture générale',
      'Sciences',
      'Histoire',
      'Géographie',
      'Drapeaux',
      'Animaux',
      'Énigmes',
    ],
  },
  {
    id: 'pop',
    label: 'Pop & Gaming',
    categories: [
      'Cinéma',
      'Séries',
      'Jeux-Vidéos',
      'Musique',
      'Meme',
      'Twitch / Youtube',
      'RAVUS',
    ],
  },
  {
    id: 'music',
    label: '100% Musique',
    categories: ['Musique', 'Blindtest', BLINDTEST_V2_CAT, ORDER_MUSIC_CATEGORY],
  },
];

function CategoryCheck({
  checked,
  isStreamerMode,
  prefersReducedMotion,
}: {
  checked: boolean;
  isStreamerMode: boolean;
  prefersReducedMotion: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full border transition-colors duration-150 ${
        checked
          ? isStreamerMode
            ? 'border-[#9146FF] bg-[#9146FF] text-white'
            : 'border-amber-400 bg-amber-400 text-slate-950'
          : 'border-white/20 bg-transparent text-transparent group-hover:border-white/40'
      }`}
    >
      <svg viewBox="0 0 12 12" className="h-2.5 w-2.5">
        <motion.path
          d="M 2.3 6.2 L 4.8 8.7 L 9.7 3.4"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={false}
          animate={{
            pathLength: checked ? 1 : 0,
            opacity: checked ? 1 : 0,
          }}
          transition={
            prefersReducedMotion
              ? { duration: 0 }
              : { duration: 0.16, ease: [0.16, 1, 0.3, 1] }
          }
        />
      </svg>
    </span>
  );
}

function StepperControl({
  value,
  unit,
  min,
  max,
  step,
  disabled,
  accent = 'amber',
  onChange,
}: {
  value: number;
  unit?: string;
  min: number;
  max: number;
  step: number;
  disabled: boolean;
  accent?: 'amber' | 'purple';
  onChange: (next: number) => void;
}) {
  const plusClass =
    accent === 'purple'
      ? 'bg-[#9146FF] text-white hover:bg-[#772CE8]'
      : 'bg-amber-400 text-slate-950 hover:bg-amber-300';

  return (
    <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
      <button
        type="button"
        disabled={disabled || value <= min}
        onClick={() => onChange(Math.max(min, value - step))}
        aria-label="Diminuer"
        className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/[0.04] text-slate-300 transition-colors hover:border-white/30 hover:text-white disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer sm:h-8 sm:w-8"
      >
        <Minus className="h-3.5 w-3.5" />
      </button>

      <div
        className={`flex items-center overflow-hidden rounded-lg border ${
          accent === 'purple' ? 'border-[#9146FF]/30 bg-[#0F0D18]' : 'border-white/12 bg-[#070A12]'
        }`}
      >
        <span className="min-w-[38px] px-2 py-1.5 text-center font-mono text-sm font-extrabold tabular-nums text-white sm:min-w-[42px] sm:px-2.5">
          {value}
        </span>
        {unit && (
          <span className="border-l border-white/10 bg-white/[0.03] px-1.5 py-1.5 text-xs font-medium text-slate-400 sm:px-2">
            {unit}
          </span>
        )}
      </div>

      <button
        type="button"
        disabled={disabled || value >= max}
        onClick={() => onChange(Math.min(max, value + step))}
        aria-label="Augmenter"
        className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer sm:h-8 sm:w-8 ${plusClass}`}
      >
        <Plus className="h-3.5 w-3.5 stroke-[2.75]" />
      </button>
    </div>
  );
}

function ToggleSwitch({
  checked,
  disabled,
  onToggle,
  compact = false,
  accent = 'amber',
}: {
  checked: boolean;
  disabled: boolean;
  onToggle: () => void;
  compact?: boolean;
  accent?: 'amber' | 'purple';
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={onToggle}
      className={`relative inline-flex shrink-0 items-center rounded-full transition-colors ${
        compact ? 'h-5 w-9' : 'h-6 w-11'
      } ${
        checked
          ? accent === 'purple'
            ? 'bg-[#9146FF]'
            : 'bg-amber-400'
          : accent === 'purple'
            ? 'bg-white/15'
            : 'bg-slate-700/80'
      } ${disabled ? 'cursor-default opacity-70' : 'cursor-pointer'}`}
    >
      <span
        className={`inline-block rounded-full shadow-sm transition-transform ${
          accent === 'purple' && checked ? 'bg-white' : 'bg-slate-950'
        } ${
          compact
            ? `h-3.5 w-3.5 ${checked ? 'translate-x-4.5' : 'translate-x-1'}`
            : `h-4.5 w-4.5 ${checked ? 'translate-x-5.5' : 'translate-x-1'}`
        }`}
      />
    </button>
  );
}

export function LobbySettingsView({
  room,
  localSettings,
  isHost,
  hostNickname,
  connectedPlayersCount,
  saveStatus,
  starting,
  startError,
  onBackToSalon,
  onQueueUpdate,
  onStartGame,
}: LobbySettingsViewProps) {
  const isStreamerMode = room.mode === 'streamer';
  const prefersReducedMotion = Boolean(useReducedMotion());

  const [activeTab, setActiveTab] = useState<SettingsTab>('categories');
  const [editingBlindtestV2, setEditingBlindtestV2] = useState(false);
  const [categorySearch, setCategorySearch] = useState('');
  const [onlyActiveFilter, setOnlyActiveFilter] = useState(false);

  const selectedSet = new Set(localSettings.selectedCategories);
  const selectedDiffs = new Set<QuestionDifficulty>(
    localSettings.selectedDifficulties ?? ALL_DIFFICULTIES,
  );
  const selectedGenres = new Set<string>(
    localSettings.blindtestV2Genres ?? ALL_BLINDTEST_V2_GENRE_IDS,
  );
  const btAnswerMode: BlindtestV2AnswerMode = localSettings.blindtestV2AnswerMode ?? 'mixed';
  const btGuessTarget: BlindtestV2GuessTarget = localSettings.blindtestV2GuessTarget ?? 'mixed';

  const categoryCounts = room.categoryCounts ?? {};
  const knownCatSet = new Set(ALL_CATEGORIES);
  const extraCustomCats = Object.keys(categoryCounts).filter((c) => !knownCatSet.has(c));

  const allGroups: ThemeGroup[] = useMemo(
    () => [
      ...THEME_GROUPS,
      ...(extraCustomCats.length > 0
        ? [{ id: 'Importées', label: 'Importées', categories: extraCustomCats }]
        : []),
    ],
    [extraCustomCats],
  );

  const isCatDisabledInMode = (cat: string) =>
    isStreamerMode && STREAMER_DISABLED_CATEGORIES.has(cat);

  const allEligibleCategories = useMemo(
    () =>
      Array.from(new Set([...ALL_CATEGORIES, ...Object.keys(categoryCounts)])).filter(
        (c) => !isCatDisabledInMode(c),
      ),
    [categoryCounts, isStreamerMode],
  );

  const totalKnownCategories = allGroups.reduce(
    (acc, g) => acc + g.categories.filter((c) => !isCatDisabledInMode(c)).length,
    0,
  );

  const serverCats = [...(room.settings?.selectedCategories ?? [])].sort().join('|');
  const localCats = [...localSettings.selectedCategories].sort().join('|');
  const serverGenres = [...(room.settings?.blindtestV2Genres ?? ALL_BLINDTEST_V2_GENRE_IDS)]
    .sort()
    .join('|');
  const localGenres = [...selectedGenres].sort().join('|');
  const filtersMatchServer = serverCats === localCats && serverGenres === localGenres;

  const optimisticBlindtestCount = room.blindtestV2GenreCounts
    ? Array.from(selectedGenres).reduce(
        (sum, id) => sum + (room.blindtestV2GenreCounts?.[id] ?? 0),
        0,
      )
    : (categoryCounts[BLINDTEST_V2_CAT] ?? 0);

  const getCategoryDisplayCount = (cat: string): number => {
    if (cat === BLINDTEST_V2_CAT && room.blindtestV2GenreCounts && !room.useCustomBankOnly) {
      return optimisticBlindtestCount;
    }
    return categoryCounts[cat] ?? 0;
  };

  const diffCounts = room.difficultyCounts;
  const totalServerCatCount = diffCounts
    ? ALL_DIFFICULTIES.reduce((sum, d) => sum + (diffCounts[d] ?? 0), 0)
    : 0;
  const selectedDiffCountFromServer = diffCounts
    ? ALL_DIFFICULTIES.reduce(
        (sum, d) => sum + (selectedDiffs.has(d) ? (diffCounts[d] ?? 0) : 0),
        0,
      )
    : 0;

  const rawCategorySum = Array.from(selectedSet).reduce(
    (sum, cat) => sum + getCategoryDisplayCount(cat),
    0,
  );

  const liveAvailableCount =
    filtersMatchServer && diffCounts
      ? selectedDiffCountFromServer
      : selectedDiffs.size === 0
        ? 0
        : totalServerCatCount > 0 && selectedDiffs.size < ALL_DIFFICULTIES.length
          ? Math.round((rawCategorySum * selectedDiffCountFromServer) / totalServerCatCount)
          : rawCategorySum;

  const loadedQuestionCount = Math.min(localSettings.questionCount, liveAvailableCount);
  const deckRatio =
    localSettings.questionCount > 0
      ? Math.min(1, loadedQuestionCount / localSettings.questionCount)
      : 0;
  const ravusEnabled = Boolean(localSettings.ravusMode);
  const ravusTotalCount = room.ravusQuestionsCount ?? 0;
  const blindtestV2Active = selectedSet.has(BLINDTEST_V2_CAT);

  const toggleDifficulty = (diff: QuestionDifficulty) => {
    if (!isHost) return;
    const next = new Set(selectedDiffs);
    if (next.has(diff)) next.delete(diff);
    else next.add(diff);
    onQueueUpdate({
      selectedDifficulties: ALL_DIFFICULTIES.filter((d) => next.has(d)),
    });
  };

  const toggleCategory = (category: string) => {
    if (!isHost || isCatDisabledInMode(category)) return;
    const next = new Set(selectedSet);
    if (next.has(category)) next.delete(category);
    else next.add(category);
    onQueueUpdate({ selectedCategories: Array.from(next) });
  };

  const toggleBlindtestGenre = (genreId: string) => {
    if (!isHost) return;
    const next = new Set(selectedGenres);
    if (next.has(genreId)) next.delete(genreId);
    else next.add(genreId);
    onQueueUpdate({
      blindtestV2Genres: ALL_BLINDTEST_V2_GENRE_IDS.filter((id) => next.has(id)),
    });
  };

  const toggleBlindtestGroup = (group: BlindtestV2GenreGroup) => {
    if (!isHost) return;
    const groupIds = group.genres.map((g) => g.id);
    const allSelected = groupIds.every((id) => selectedGenres.has(id));
    const next = new Set(selectedGenres);
    for (const id of groupIds) {
      if (allSelected) next.delete(id);
      else next.add(id);
    }
    onQueueUpdate({
      blindtestV2Genres: ALL_BLINDTEST_V2_GENRE_IDS.filter((id) => next.has(id)),
    });
  };

  const focusBlindtestGroup = (group: BlindtestV2GenreGroup) => {
    if (!isHost) return;
    onQueueUpdate({ blindtestV2Genres: group.genres.map((g) => g.id) });
  };

  const activateAllBlindtestGenres = () => {
    if (!isHost) return;
    onQueueUpdate({ blindtestV2Genres: [...ALL_BLINDTEST_V2_GENRE_IDS] });
  };

  const deactivateAllBlindtestGenres = () => {
    if (!isHost) return;
    onQueueUpdate({ blindtestV2Genres: [] });
  };

  const toggleThemeGroup = (categories: string[]) => {
    if (!isHost) return;
    const eligible = categories.filter((c) => !isCatDisabledInMode(c));
    if (eligible.length === 0) return;
    const allSelected = eligible.every((c) => selectedSet.has(c));
    const next = new Set(selectedSet);
    for (const c of eligible) {
      if (allSelected) next.delete(c);
      else next.add(c);
    }
    onQueueUpdate({ selectedCategories: Array.from(next) });
  };

  const focusThemeGroup = (categories: string[]) => {
    if (!isHost) return;
    const eligible = categories.filter((c) => !isCatDisabledInMode(c));
    onQueueUpdate({ selectedCategories: eligible });
  };

  const applyPreset = (preset: QuickPreset) => {
    if (!isHost) return;
    if (preset.categories === 'ALL') {
      onQueueUpdate({ selectedCategories: allEligibleCategories });
      return;
    }
    const eligible = preset.categories.filter((c) => !isCatDisabledInMode(c));
    onQueueUpdate({ selectedCategories: eligible });
  };

  const activePresetId = useMemo(() => {
    const selectedSorted = [...selectedSet].sort().join('|');
    for (const preset of QUICK_PRESETS) {
      const target =
        preset.categories === 'ALL'
          ? allEligibleCategories
          : preset.categories.filter((c) => !isCatDisabledInMode(c));
      if ([...target].sort().join('|') === selectedSorted) {
        return preset.id;
      }
    }
    return null;
  }, [selectedSet, allEligibleCategories, isStreamerMode]);

  const deactivateAllCategories = () => {
    if (!isHost) return;
    onQueueUpdate({ selectedCategories: [] });
  };

  const normalizedSearch = categorySearch.trim().toLowerCase();

  // Filter categories within each theme while preserving balanced 3-column distribution
  const groupsById = useMemo(() => {
    const map = new Map<string, ThemeGroup & { visibleCategories: string[] }>();
    for (const g of allGroups) {
      const visibleCategories = g.categories.filter((cat) => {
        if (onlyActiveFilter && !selectedSet.has(cat)) return false;
        if (!normalizedSearch) return true;
        const displayLabel =
          cat === BLINDTEST_V2_CAT
            ? 'Blindtest V2'
            : cat === ORDER_MUSIC_CATEGORY
              ? "Range dans l'ordre (Musique)"
              : cat;
        return (
          cat.toLowerCase().includes(normalizedSearch) ||
          displayLabel.toLowerCase().includes(normalizedSearch) ||
          g.label.toLowerCase().includes(normalizedSearch)
        );
      });
      if (visibleCategories.length > 0) {
        map.set(g.id, { ...g, visibleCategories });
      }
    }
    return map;
  }, [allGroups, onlyActiveFilter, normalizedSearch, selectedSet]);

  // Balanced 3-column panoramic structure (7 + 7 + 7 items -> everything fits at a glance!)
  const balancedColumns = useMemo(() => {
    const col1Ids = ['Culture', 'Sport', 'Autres'];
    const col2Ids = ['Divertissement'];
    const col3Ids = ['Thématiques', 'Internet', ...(extraCustomCats.length > 0 ? ['Importées'] : [])];

    const resolveCol = (ids: string[]) =>
      ids
        .map((id) => groupsById.get(id))
        .filter((g): g is ThemeGroup & { visibleCategories: string[] } => Boolean(g));

    return [resolveCol(col1Ids), resolveCol(col2Ids), resolveCol(col3Ids)].filter(
      (col) => col.length > 0,
    );
  }, [groupsById, extraCustomCats.length]);

  const btAnswerLabel =
    btAnswerMode === 'qcm' ? 'QCM' : btAnswerMode === 'free' ? 'Libre' : 'Mix';
  const btTargetLabel =
    btGuessTarget === 'title' ? 'Titre' : btGuessTarget === 'artist' ? 'Artiste' : 'Mix';

  const renderThemeSection = (group: ThemeGroup & { visibleCategories: string[] }) => {
    const eligible = group.categories.filter((c) => !isCatDisabledInMode(c));
    const selectedInGroup = eligible.filter((c) => selectedSet.has(c)).length;
    const allInGroup = eligible.length > 0 && selectedInGroup === eligible.length;
    const isSoloGroup = allInGroup && selectedSet.size === eligible.length;

    return (
      <div key={group.id} className="space-y-2">
        {/* Clean Editorial Theme Header */}
        <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] pb-2">
          <div className="flex items-baseline gap-2 min-w-0">
            <h2 className="truncate font-display text-sm font-bold tracking-tight text-white">
              {group.label}
            </h2>
            <span className="font-mono text-[11px] tabular-nums text-slate-500">
              {selectedInGroup}/{eligible.length}
            </span>
          </div>

          {isHost && eligible.length > 0 && (
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                disabled={isSoloGroup}
                onClick={() => focusThemeGroup(group.categories)}
                title={`Jouer uniquement ${group.label}`}
                className={`text-[11px] font-medium transition-colors whitespace-nowrap ${
                  isSoloGroup
                    ? isStreamerMode
                      ? 'text-[#C49BFF] cursor-default'
                      : 'text-amber-300 cursor-default'
                    : 'text-slate-500 hover:text-slate-200 cursor-pointer'
                }`}
              >
                {isSoloGroup ? 'Solo' : 'Uniquement'}
              </button>
              <span aria-hidden="true" className="text-white/15">·</span>
              <button
                type="button"
                onClick={() => toggleThemeGroup(group.categories)}
                className={`text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  allInGroup
                    ? 'text-slate-400 hover:text-white'
                    : isStreamerMode
                      ? 'text-[#C49BFF] hover:text-white'
                      : 'text-amber-300 hover:text-amber-200'
                }`}
              >
                {allInGroup ? 'Rien' : 'Tout'}
              </button>
            </div>
          )}
        </div>

        {/* Breathable Unboxed Category Rows */}
        <div className="space-y-1">
          {group.visibleCategories.map((cat) => {
            const isDisabledForMode = isCatDisabledInMode(cat);
            const enabled = !isDisabledForMode && selectedSet.has(cat);
            const count = getCategoryDisplayCount(cat);
            const emoji = CATEGORY_EMOJIS[cat] ?? '✨';
            const isBlindtestV2 = cat === BLINDTEST_V2_CAT;
            const isOrderMusic = cat === ORDER_MUSIC_CATEGORY;
            const isBeta = isBetaCategory(cat);

            const displayLabel = isBlindtestV2
              ? 'Blindtest V2'
              : isOrderMusic
                ? "Range dans l'ordre (Musique)"
                : cat;

            return (
              <motion.div
                key={cat}
                role="button"
                tabIndex={isHost && !isDisabledForMode ? 0 : -1}
                aria-pressed={enabled}
                onClick={() => isHost && !isDisabledForMode && toggleCategory(cat)}
                onKeyDown={(e) => {
                  if (
                    isHost &&
                    !isDisabledForMode &&
                    (e.key === 'Enter' || e.key === ' ')
                  ) {
                    e.preventDefault();
                    toggleCategory(cat);
                  }
                }}
                whileTap={
                  isHost && !isDisabledForMode && !prefersReducedMotion
                    ? { scale: 0.985 }
                    : undefined
                }
                className={`group flex min-h-[42px] items-center justify-between gap-2.5 rounded-lg px-2.5 py-1.5 transition-colors ${
                  isDisabledForMode
                    ? 'opacity-40 cursor-not-allowed'
                    : enabled
                      ? isStreamerMode
                        ? 'bg-[#9146FF]/[0.12] hover:bg-[#9146FF]/[0.18]'
                        : 'bg-white/[0.065] hover:bg-white/[0.095]'
                      : 'hover:bg-white/[0.035]'
                } ${isHost && !isDisabledForMode ? 'cursor-pointer' : ''}`}
              >
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <motion.span
                    aria-hidden="true"
                    initial={false}
                    animate={
                      prefersReducedMotion
                        ? undefined
                        : enabled
                          ? { scale: 1.08 }
                          : { scale: 1 }
                    }
                    transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                    className={`shrink-0 text-base leading-none transition-opacity ${
                      enabled
                        ? 'opacity-100'
                        : 'opacity-50 grayscale-[35%] group-hover:opacity-85'
                    }`}
                  >
                    {emoji}
                  </motion.span>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`truncate text-[13px] font-medium leading-tight ${
                          enabled ? 'text-white font-semibold' : 'text-slate-400 group-hover:text-slate-200'
                        }`}
                      >
                        {displayLabel}
                      </span>
                      {isBeta && (
                        <span className="shrink-0 font-mono text-[10px] text-slate-500">
                          Bêta
                        </span>
                      )}
                    </div>
                    {isBlindtestV2 && !isDisabledForMode && (
                      <p className="mt-0.5 truncate font-mono text-[10px] tabular-nums text-slate-400">
                        {selectedGenres.size}/{BLINDTEST_V2_GENRES.length} styles · {btAnswerLabel}/{btTargetLabel}
                      </p>
                    )}
                  </div>
                </div>

                <div
                  className="flex shrink-0 items-center gap-2.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  {isBlindtestV2 && !room.useCustomBankOnly && (
                    <button
                      type="button"
                      onClick={() => setEditingBlindtestV2(true)}
                      className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isStreamerMode
                          ? 'border-[#9146FF]/40 bg-[#9146FF]/15 text-[#DDD6FE] hover:bg-[#9146FF]/28'
                          : 'border-white/15 bg-white/[0.06] text-slate-100 hover:border-amber-400/50 hover:text-white'
                      }`}
                    >
                      <SlidersHorizontal className="h-3 w-3 shrink-0" />
                      <span>Paramètres</span>
                    </button>
                  )}

                  <span className="font-mono text-[11px] tabular-nums text-slate-500">
                    {count}
                  </span>

                  <button
                    type="button"
                    disabled={!isHost || isDisabledForMode}
                    onClick={() => toggleCategory(cat)}
                    aria-label={`${enabled ? 'Désactiver' : 'Activer'} ${displayLabel}`}
                    className="flex h-5 w-5 items-center justify-center cursor-pointer disabled:cursor-default"
                  >
                    <CategoryCheck
                      checked={enabled}
                      isStreamerMode={isStreamerMode}
                      prefersReducedMotion={prefersReducedMotion}
                    />
                  </button>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <motion.div
      key="lobby-settings"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className="mx-auto w-full min-w-0 max-w-6xl space-y-4"
    >
      {/* Top Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackToSalon}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-200 hover:border-white/30 hover:text-white transition-colors cursor-pointer"
            aria-label="Retour au salon"
            title="Retour au salon"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-lg font-extrabold tracking-tight text-white sm:text-2xl">
                {isStreamerMode
                  ? 'Catégories & réglages'
                  : isHost
                    ? 'Réglages de la partie'
                    : 'Réglages en direct'}
              </h1>
              {isStreamerMode && (
                <span className="font-mono text-xs font-bold text-[#A970FF]">
                  #{room.streamerChannel}
                </span>
              )}
            </div>
            <p className="truncate text-xs tabular-nums text-slate-400">
              <span>{liveAvailableCount} questions disponibles</span>
              <span aria-hidden="true" className="mx-1.5 text-slate-600">·</span>
              <span className={isStreamerMode ? 'text-[#C49BFF]' : 'text-amber-300'}>
                {loadedQuestionCount} prêtes
              </span>
              <span aria-hidden="true" className="mx-1.5 text-slate-600">·</span>
              <span>
                {isHost
                  ? saveStatus === 'saving'
                    ? 'Enregistrement...'
                    : saveStatus === 'saved'
                      ? 'Enregistré'
                      : 'Sauvegarde auto'
                  : `Hôte : ${hostNickname}`}
              </span>
              <span aria-hidden="true" className="mx-1.5 text-slate-600">·</span>
              <span>
                {connectedPlayersCount} {isStreamerMode ? 'participant' : 'joueur'}
                {connectedPlayersCount > 1 ? 's' : ''}
              </span>
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          {/* Primary Workspace Tabs */}
          <div
            className={`relative grid grid-cols-2 gap-1 rounded-xl border p-1 ${
              isStreamerMode ? 'border-[#9146FF]/30 bg-[#131020]' : 'border-white/12 bg-[#0B0F1A]'
            }`}
          >
            <button
              type="button"
              onClick={() => setActiveTab('categories')}
              className={`relative z-10 inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'categories'
                  ? isStreamerMode
                    ? 'text-white'
                    : 'text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {activeTab === 'categories' && (
                <motion.span
                  layoutId="lobby-primary-tab"
                  transition={
                    prefersReducedMotion
                      ? { duration: 0 }
                      : { type: 'spring', stiffness: 450, damping: 32 }
                  }
                  className={`absolute inset-0 -z-10 rounded-lg ${
                    isStreamerMode ? 'bg-[#9146FF]' : 'bg-amber-400'
                  }`}
                />
              )}
              <LayoutGrid className="h-3.5 w-3.5 shrink-0" />
              <span>Catégories ({selectedSet.size}/{totalKnownCategories})</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('rules');
                setEditingBlindtestV2(false);
              }}
              className={`relative z-10 inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'rules'
                  ? isStreamerMode
                    ? 'text-white'
                    : 'text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {activeTab === 'rules' && (
                <motion.span
                  layoutId="lobby-primary-tab"
                  transition={
                    prefersReducedMotion
                      ? { duration: 0 }
                      : { type: 'spring', stiffness: 450, damping: 32 }
                  }
                  className={`absolute inset-0 -z-10 rounded-lg ${
                    isStreamerMode ? 'bg-[#9146FF]' : 'bg-amber-400'
                  }`}
                />
              )}
              <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
              <span>Paramètres de la partie</span>
            </button>
          </div>

          {isHost && (
            <button
              type="button"
              disabled={starting || loadedQuestionCount === 0}
              onClick={onStartGame}
              className={`${
                isStreamerMode ? 'arcade-btn-twitch' : 'arcade-btn-amber'
              } inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl px-5 py-2 text-xs font-extrabold disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer sm:w-auto`}
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>Lancer ({loadedQuestionCount})</span>
            </button>
          )}
        </div>
      </div>

      {startError && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {startError}
        </div>
      )}

      {/* Main Panoramic Surface */}
      <section
        className={`${
          isStreamerMode ? 'streamer-surface' : 'arcade-surface'
        } rounded-2xl p-4 sm:p-6`}
      >
        <AnimatePresence mode="wait">
          {activeTab === 'categories' ? (
            editingBlindtestV2 ? (
              <BlindtestV2SettingsPanel
                isHost={isHost}
                isStreamerMode={isStreamerMode}
                blindtestV2Active={blindtestV2Active}
                selectedGenres={selectedGenres}
                btAnswerMode={btAnswerMode}
                btGuessTarget={btGuessTarget}
                optimisticBlindtestCount={optimisticBlindtestCount}
                genreCounts={room.blindtestV2GenreCounts}
                onBack={() => setEditingBlindtestV2(false)}
                onToggleCategory={() => toggleCategory(BLINDTEST_V2_CAT)}
                onToggleGenre={toggleBlindtestGenre}
                onToggleGroup={toggleBlindtestGroup}
                onFocusGroup={focusBlindtestGroup}
                onActivateAll={activateAllBlindtestGenres}
                onDeactivateAll={deactivateAllBlindtestGenres}
                onChangeAnswerMode={(mode) => onQueueUpdate({ blindtestV2AnswerMode: mode })}
                onChangeGuessTarget={(target) => onQueueUpdate({ blindtestV2GuessTarget: target })}
              />
            ) : (
              <motion.div
                key="categories-panoramic"
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                className="space-y-5"
              >
                {/* Ergonomic Bar 1: Quick Presets + Deck Meter + Difficulties */}
                <div className="space-y-3 border-b border-white/[0.08] pb-4">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    {/* Quick Presets (1-click party themes) */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="mr-1 text-xs font-medium text-slate-400 whitespace-nowrap">
                        En un clic :
                      </span>
                      {QUICK_PRESETS.map((preset) => {
                        const isActive = activePresetId === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            disabled={!isHost}
                            onClick={() => applyPreset(preset)}
                            className={`relative h-8 rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                              isActive
                                ? isStreamerMode
                                  ? 'text-white'
                                  : 'text-slate-950'
                                : 'border border-white/[0.08] bg-white/[0.025] text-slate-300 hover:border-white/20 hover:text-white'
                            } ${isHost ? 'cursor-pointer' : 'cursor-default opacity-70'}`}
                          >
                            {isActive && (
                              <motion.span
                                layoutId="quick-preset-bg"
                                transition={
                                  prefersReducedMotion
                                    ? { duration: 0 }
                                    : { type: 'spring', stiffness: 450, damping: 32 }
                                }
                                className={`absolute inset-0 rounded-lg ${
                                  isStreamerMode ? 'bg-[#9146FF]' : 'bg-amber-400'
                                }`}
                              />
                            )}
                            <span className="relative z-10">{preset.label}</span>
                          </button>
                        );
                      })}

                      {isHost && selectedSet.size > 0 && (
                        <button
                          type="button"
                          onClick={deactivateAllCategories}
                          className="h-8 rounded-lg px-2.5 text-xs font-medium text-slate-400 transition-colors hover:bg-white/[0.04] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Vider
                        </button>
                      )}
                    </div>

                    {/* Difficulty Toggles */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="mr-1 text-xs font-medium text-slate-400 whitespace-nowrap">
                        Niveaux :
                      </span>
                      {ALL_DIFFICULTIES.map((diff) => {
                        const meta = DIFFICULTY_META[diff];
                        const active = selectedDiffs.has(diff);
                        const count = room.difficultyCounts?.[diff] ?? 0;

                        return (
                          <button
                            key={diff}
                            type="button"
                            disabled={!isHost}
                            onClick={() => toggleDifficulty(diff)}
                            aria-pressed={active}
                            className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                              active
                                ? 'border-white/25 bg-white/[0.08] text-white'
                                : 'border-white/[0.07] bg-transparent text-slate-500 hover:border-white/15 hover:text-slate-300'
                            } ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full transition-opacity ${
                                meta.dotClass
                              } ${active ? 'opacity-100' : 'opacity-25'}`}
                            />
                            <span>{meta.label}</span>
                            <span className="font-mono text-[11px] tabular-nums opacity-65">
                              {count}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Second Control Row: Search + "Actives uniquement" + Slim Readiness Bar */}
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-wrap items-center gap-2 flex-1">
                      <div className="relative min-w-0 flex-1 sm:max-w-xs">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={categorySearch}
                          onChange={(e) => setCategorySearch(e.target.value)}
                          placeholder="Filtrer par nom..."
                          aria-label="Rechercher une catégorie"
                          className={`h-9 w-full rounded-lg border pl-8 pr-8 text-xs text-white placeholder:text-slate-500 transition-colors focus:outline-none ${
                            isStreamerMode
                              ? 'border-white/10 bg-[#0F0C1A] focus:border-[#9146FF]'
                              : 'border-white/10 bg-[#080C15] focus:border-white/30'
                          }`}
                        />
                        {categorySearch && (
                          <button
                            type="button"
                            onClick={() => setCategorySearch('')}
                            aria-label="Effacer la recherche"
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setOnlyActiveFilter((prev) => !prev)}
                        aria-pressed={onlyActiveFilter}
                        className={`h-9 rounded-lg border px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          onlyActiveFilter
                            ? isStreamerMode
                              ? 'border-[#9146FF]/50 bg-[#9146FF]/15 text-[#DDD6FE]'
                              : 'border-amber-400/45 bg-amber-400/10 text-amber-200'
                            : 'border-white/10 bg-transparent text-slate-400 hover:border-white/20 hover:text-slate-200'
                        }`}
                      >
                        Actives uniquement ({selectedSet.size})
                      </button>
                    </div>

                    {/* Slim Live Readiness Meter + Direct Shortcut to Game Parameters */}
                    <div className="flex flex-wrap items-center gap-3 shrink-0">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-20 overflow-hidden rounded-full bg-white/[0.08]">
                          <motion.div
                            initial={false}
                            animate={{ scaleX: deckRatio }}
                            transition={
                              prefersReducedMotion
                                ? { duration: 0 }
                                : { type: 'spring', stiffness: 260, damping: 28 }
                            }
                            style={{ originX: 0 }}
                            className={`h-full w-full rounded-full ${
                              loadedQuestionCount === 0
                                ? 'bg-rose-400'
                                : isStreamerMode
                                  ? 'bg-[#9146FF]'
                                  : 'bg-amber-400'
                            }`}
                          />
                        </div>
                        <span className="font-mono text-xs tabular-nums text-slate-300 whitespace-nowrap">
                          {loadedQuestionCount}/{localSettings.questionCount} prêtes
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab('rules');
                          setEditingBlindtestV2(false);
                        }}
                        className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          isStreamerMode
                            ? 'border-[#9146FF]/35 bg-[#9146FF]/10 text-[#DDD6FE] hover:bg-[#9146FF]/22'
                            : 'border-white/12 bg-white/[0.04] text-slate-200 hover:border-amber-400/50 hover:text-white'
                        }`}
                      >
                        <SlidersHorizontal className="h-3 w-3 shrink-0" />
                        <span>Chrono & questions · {localSettings.timePerQuestion}s</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Panoramic 3-Column Separated Theme Board (All 21 Categories at a Glance!) */}
                {balancedColumns.length === 0 ? (
                  <div className="py-10 text-center">
                    <p className="text-sm font-semibold text-white">
                      {onlyActiveFilter && selectedSet.size === 0
                        ? 'Aucune catégorie active pour le moment'
                        : `Aucune catégorie trouvée pour « ${categorySearch} »`}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setCategorySearch('');
                        setOnlyActiveFilter(false);
                      }}
                      className={`mt-2 text-xs font-semibold cursor-pointer ${
                        isStreamerMode
                          ? 'text-[#C49BFF] hover:text-white'
                          : 'text-amber-300 hover:text-amber-200'
                      }`}
                    >
                      Afficher toutes les catégories
                    </button>
                  </div>
                ) : (
                  <div
                    className={`grid grid-cols-1 gap-x-8 gap-y-6 ${
                      balancedColumns.length === 1
                        ? 'max-w-md'
                        : balancedColumns.length === 2
                          ? 'md:grid-cols-2'
                          : 'md:grid-cols-2 lg:grid-cols-3'
                    }`}
                  >
                    {balancedColumns.map((colGroups, colIdx) => (
                      <div key={colIdx} className="min-w-0 space-y-6">
                        {colGroups.map(renderThemeSection)}
                      </div>
                    ))}
                  </div>
                )}
              </motion.div>
            )
          ) : (
            <motion.div
              key="rules-tab"
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            >
              <div
                className={`divide-y rounded-xl border ${
                  isStreamerMode
                    ? 'divide-[#9146FF]/15 border-[#9146FF]/24 bg-[#0F0D18]'
                    : 'divide-white/[0.07] border-white/[0.08] bg-[#080B14]/55'
                }`}
              >
                {/* Nombre de questions */}
                <div className="flex items-center justify-between gap-2.5 px-3.5 py-3.5 sm:px-5">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-white">Nombre de questions</p>
                    <p className="text-xs tabular-nums text-slate-400">
                      {liveAvailableCount} disponibles avec les filtres actuels
                    </p>
                  </div>
                  <StepperControl
                    value={localSettings.questionCount}
                    min={1}
                    max={100}
                    step={1}
                    accent={isStreamerMode ? 'purple' : 'amber'}
                    disabled={!isHost}
                    onChange={(v) => onQueueUpdate({ questionCount: v })}
                  />
                </div>

                {/* Temps par question */}
                <div className="flex items-center justify-between gap-2.5 px-3.5 py-3.5 sm:px-5">
                  <p className="min-w-0 flex-1 text-sm font-bold text-white">Temps par question</p>
                  <StepperControl
                    value={localSettings.timePerQuestion}
                    unit="sec"
                    min={5}
                    max={120}
                    step={5}
                    accent={isStreamerMode ? 'purple' : 'amber'}
                    disabled={!isHost}
                    onChange={(v) => onQueueUpdate({ timePerQuestion: v })}
                  />
                </div>

                {/* Temps question audio / vidéo */}
                <div className="flex flex-col gap-2.5 px-3.5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-5">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-white">Temps question audio / vidéo</p>
                    <p className="text-xs text-slate-400">Temps pour regarder ou écouter</p>
                  </div>
                  <div className="self-end sm:self-auto">
                    <StepperControl
                      value={localSettings.mediaTimeSec}
                      unit="sec"
                      min={5}
                      max={120}
                      step={5}
                      accent={isStreamerMode ? 'purple' : 'amber'}
                      disabled={!isHost}
                      onChange={(v) => onQueueUpdate({ mediaTimeSec: v })}
                    />
                  </div>
                </div>

                {/* Option vitesse */}
                <div className="flex items-center justify-between gap-3 px-3.5 py-3.5 sm:px-5">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-white">Option vitesse</p>
                    <p className="text-xs text-slate-400">
                      7 à 10 pts selon la difficulté + jusqu’à +3 pts de rapidité (et bonus de série)
                    </p>
                  </div>
                  <ToggleSwitch
                    checked={localSettings.speedBonus}
                    disabled={!isHost}
                    accent={isStreamerMode ? 'purple' : 'amber'}
                    onToggle={() => onQueueUpdate({ speedBonus: !localSettings.speedBonus })}
                  />
                </div>

                {/* Passage à la question suivante */}
                <div className="flex flex-col gap-2.5 px-3.5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-5">
                  <div>
                    <p className="text-sm font-bold text-white">Passage à la question suivante</p>
                    <p className="text-xs text-slate-400">Auto : 5 sec après la révélation</p>
                  </div>
                  <div
                    className={`grid w-full grid-cols-2 gap-1 rounded-xl border p-1 sm:w-auto sm:min-w-[220px] ${
                      isStreamerMode
                        ? 'border-[#9146FF]/25 bg-[#171326]'
                        : 'border-white/10 bg-[#070A12]'
                    }`}
                  >
                    <button
                      type="button"
                      disabled={!isHost}
                      onClick={() => onQueueUpdate({ advanceMode: 'auto' })}
                      className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap sm:min-h-0 ${
                        localSettings.advanceMode === 'auto'
                          ? isStreamerMode
                            ? 'bg-[#9146FF] text-white'
                            : 'bg-amber-400 text-slate-950'
                          : 'text-slate-300'
                      } ${isHost ? 'cursor-pointer hover:text-white' : 'cursor-default'}`}
                    >
                      Automatique
                    </button>
                    <button
                      type="button"
                      disabled={!isHost}
                      onClick={() => onQueueUpdate({ advanceMode: 'manual' })}
                      className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap sm:min-h-0 ${
                        localSettings.advanceMode === 'manual'
                          ? isStreamerMode
                            ? 'bg-[#9146FF] text-white'
                            : 'bg-amber-400 text-slate-950'
                          : 'text-slate-300'
                      } ${isHost ? 'cursor-pointer hover:text-white' : 'cursor-default'}`}
                    >
                      Manuel
                    </button>
                  </div>
                </div>

                {/* Option streamer : masquer choix */}
                {isStreamerMode && (
                  <div className="flex items-center justify-between gap-3 px-3.5 py-3.5 sm:px-5">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-[#EFEFF1]">
                        Masquer mon choix pendant le chrono
                      </p>
                      <p className="text-xs text-[#ADADB8]">
                        Empêche le chat de voir votre réponse à l’écran avant la révélation
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={localSettings.hideStreamerChoice !== false}
                      disabled={!isHost}
                      accent="purple"
                      onToggle={() =>
                        onQueueUpdate({
                          hideStreamerChoice: !(localSettings.hideStreamerChoice !== false),
                        })
                      }
                    />
                  </div>
                )}

                {/* Sévérité de correction */}
                <div className="flex flex-col gap-2.5 px-3.5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-5">
                  <div>
                    <p className="text-sm font-bold text-white">Correction des réponses libres</p>
                    <p className="text-xs text-slate-400">
                      {TOLERANCE_INFO[localSettings.freeTextTolerance].description}
                    </p>
                  </div>
                  <div
                    className={`grid w-full grid-cols-3 gap-1 rounded-xl border p-1 sm:w-auto sm:min-w-[260px] ${
                      isStreamerMode
                        ? 'border-[#9146FF]/25 bg-[#171326]'
                        : 'border-white/10 bg-[#070A12]'
                    }`}
                  >
                    {(['strict', 'normal', 'permissive'] as FreeTextTolerance[]).map((mode) => {
                      const active = localSettings.freeTextTolerance === mode;
                      return (
                        <button
                          key={mode}
                          type="button"
                          disabled={!isHost}
                          onClick={() => onQueueUpdate({ freeTextTolerance: mode })}
                          className={`min-h-[38px] rounded-lg px-2.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap sm:min-h-0 ${
                            active
                              ? isStreamerMode
                                ? 'bg-[#9146FF] text-white'
                                : 'bg-amber-400 text-slate-950'
                              : 'text-slate-300'
                          } ${isHost ? 'cursor-pointer hover:text-white' : 'cursor-default'}`}
                        >
                          {TOLERANCE_INFO[mode].label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* Mode Ravus (Kinetic Animated Switch) */}
      {!editingBlindtestV2 && (
        <section
          className={`${
            isStreamerMode ? 'streamer-surface' : 'arcade-surface'
          } relative overflow-hidden rounded-2xl p-3.5 transition-colors duration-200 sm:p-4 ${
            ravusEnabled
              ? isStreamerMode
                ? '!border-[#9146FF]/65 bg-[#1B1530]'
                : '!border-amber-400/55 bg-amber-500/[0.06]'
              : ''
          }`}
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3.5">
              <motion.div
                animate={{
                  rotate: ravusEnabled ? [0, -10, 8, 0] : 0,
                  scale: ravusEnabled ? [1, 1.12, 1] : 1,
                }}
                transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                  ravusEnabled
                    ? isStreamerMode
                      ? 'border-[#9146FF]/60 bg-[#9146FF]/20 text-[#C49BFF]'
                      : 'border-amber-400/50 bg-amber-400/15 text-amber-300'
                    : isStreamerMode
                      ? 'border-[#9146FF]/25 bg-[#0F0D18] text-[#ADADB8]'
                      : 'border-white/12 bg-[#080B14]/80 text-slate-400'
                }`}
              >
                {ravusEnabled ? (
                  <ShieldBan className="h-4.5 w-4.5" />
                ) : (
                  <Zap className="h-4.5 w-4.5" />
                )}
              </motion.div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                  <h2 className="font-display text-sm font-bold text-white sm:text-base">
                    Mode Ravus
                  </h2>
                  <span
                    className={`font-mono text-xs font-semibold tabular-nums ${
                      ravusEnabled
                        ? isStreamerMode
                          ? 'text-[#C49BFF]'
                          : 'text-amber-300'
                        : 'text-slate-400'
                    }`}
                  >
                    {ravusEnabled ? 'Activé' : 'Désactivé'}
                  </span>
                  <span aria-hidden="true" className="hidden text-slate-600 sm:inline">·</span>
                  <span className="hidden font-mono text-[11px] tabular-nums text-slate-400 sm:inline">
                    {ravusTotalCount} question{ravusTotalCount > 1 ? 's' : ''} ({ravusEnabled ? 'exclues' : 'incluses'})
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-300">
                  Exclut toutes les questions marquées Mode Ravus du tirage de la partie.
                </p>
              </div>
            </div>

            {/* Animated kinetic toggle button */}
            <div className="flex shrink-0 items-center justify-end">
              <motion.button
                type="button"
                role="switch"
                aria-checked={ravusEnabled}
                aria-label="Activer ou désactiver le Mode Ravus"
                disabled={!isHost}
                whileTap={isHost ? { scale: 0.95 } : undefined}
                onClick={() => onQueueUpdate({ ravusMode: !ravusEnabled })}
                className={`group relative inline-flex h-12 w-36 shrink-0 items-center overflow-hidden rounded-xl border p-1.5 transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 ${
                  ravusEnabled
                    ? isStreamerMode
                      ? 'border-[#9146FF] bg-[#24193E] focus-visible:outline-[#9146FF]'
                      : 'border-amber-400 bg-amber-500/20 focus-visible:outline-amber-400'
                    : isStreamerMode
                      ? 'border-[#9146FF]/30 bg-[#0F0D18] hover:border-[#9146FF]/60 focus-visible:outline-[#9146FF]'
                      : 'border-white/15 bg-[#080B14]/90 hover:border-white/30 focus-visible:outline-amber-400'
                } ${isHost ? 'cursor-pointer' : 'cursor-default opacity-70'}`}
              >
                {/* Kinetic diagonal sheen sweep on activation */}
                <AnimatePresence>
                  {ravusEnabled && (
                    <motion.span
                      key="ravus-sheen"
                      aria-hidden="true"
                      initial={{ x: '-140%', opacity: 0 }}
                      animate={{ x: '260%', opacity: [0, 0.45, 0] }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                      className="pointer-events-none absolute inset-y-0 left-0 w-12 skew-x-[-20deg] bg-white/35"
                    />
                  )}
                </AnimatePresence>

                {/* Track text labels */}
                <span
                  className={`pointer-events-none absolute left-3.5 font-mono text-[11px] font-extrabold uppercase tracking-wider transition-all duration-200 ${
                    ravusEnabled
                      ? isStreamerMode
                        ? 'translate-x-0 text-[#EFEFF1] opacity-100'
                        : 'translate-x-0 text-amber-300 opacity-100'
                      : '-translate-x-2 opacity-0'
                  }`}
                >
                  Actif
                </span>
                <span
                  className={`pointer-events-none absolute right-3.5 font-mono text-[11px] font-bold uppercase tracking-wider transition-all duration-200 ${
                    ravusEnabled
                      ? 'translate-x-2 opacity-0'
                      : 'translate-x-0 text-slate-400 opacity-100'
                  }`}
                >
                  Off
                </span>

                {/* Expanding pulse ring when activated */}
                <AnimatePresence>
                  {ravusEnabled && (
                    <motion.span
                      key="ravus-ring"
                      aria-hidden="true"
                      initial={{ scale: 0.5, opacity: 0.75 }}
                      animate={{ scale: 2.3, opacity: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.5, ease: 'easeOut' }}
                      className={`pointer-events-none absolute right-2 h-8 w-8 rounded-lg border-2 ${
                        isStreamerMode ? 'border-[#C49BFF]' : 'border-amber-300'
                      }`}
                    />
                  )}
                </AnimatePresence>

                {/* Spring-driven sliding shuttle */}
                <motion.span
                  aria-hidden="true"
                  animate={{
                    x: ravusEnabled ? 88 : 0,
                    rotate: ravusEnabled ? 360 : 0,
                  }}
                  transition={{
                    x: { type: 'spring', stiffness: 480, damping: 28, mass: 0.85 },
                    rotate: { duration: 0.45, ease: [0.16, 1, 0.3, 1] },
                  }}
                  className={`relative z-10 flex h-8 w-10 items-center justify-center rounded-lg shadow-sm transition-colors duration-200 ${
                    ravusEnabled
                      ? isStreamerMode
                        ? 'bg-[#9146FF] text-white'
                        : 'bg-amber-400 text-slate-950'
                      : 'bg-white/12 text-slate-300 group-hover:bg-white/18 group-hover:text-white'
                  }`}
                >
                  {ravusEnabled ? (
                    <ShieldBan className="h-4 w-4" />
                  ) : (
                    <Zap className="h-4 w-4" />
                  )}
                </motion.span>
              </motion.button>
            </div>
          </div>
        </section>
      )}

      {/* Lightweight Bottom Action Row */}
      <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          onClick={onBackToSalon}
          className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2 text-xs font-bold text-slate-200 hover:bg-white/10 transition-colors whitespace-nowrap cursor-pointer sm:w-auto"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Retour au salon</span>
        </button>

        {isHost && (
          <button
            type="button"
            disabled={starting || loadedQuestionCount === 0}
            onClick={onStartGame}
            className={`${
              isStreamerMode ? 'arcade-btn-twitch' : 'arcade-btn-amber'
            } inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl px-6 py-2 text-sm font-extrabold disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap cursor-pointer sm:w-auto`}
          >
            <Play className="h-4 w-4 fill-current" />
            <span>
              {starting
                ? 'Lancement...'
                : `Lancer la partie (${loadedQuestionCount} questions)`}
            </span>
          </button>
        )}
      </div>
    </motion.div>
  );
}
