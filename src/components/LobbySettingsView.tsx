import { ArrowLeft, ArrowUpDown, ChevronDown, ChevronsUpDown, Disc3, Film, Globe2, ListOrdered, Minus, Play, Plus, ShieldBan, Zap } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useState } from 'react';
import {
  ALL_BLINDTEST_V2_GENRE_IDS,
  ALL_CATEGORIES,
  ALL_DIFFICULTIES,
  BLINDTEST_V2_GENRE_GROUPS,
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
    pointsLabel: string;
    activeCard: string;
    badge: string;
    dot: string;
  }
> = {
  facile: {
    label: 'Facile',
    pointsLabel: '7 pts de base',
    activeCard: 'border-emerald-400/45 bg-emerald-500/12',
    badge: 'border-emerald-400/35 bg-emerald-500/20 text-emerald-300',
    dot: 'bg-emerald-400',
  },
  moyen: {
    label: 'Moyen',
    pointsLabel: '8 pts de base',
    activeCard: 'border-amber-400/45 bg-amber-400/12',
    badge: 'border-amber-400/35 bg-amber-400/20 text-amber-300',
    dot: 'bg-amber-400',
  },
  difficile: {
    label: 'Difficile',
    pointsLabel: '10 pts de base',
    activeCard: 'border-rose-400/45 bg-rose-500/12',
    badge: 'border-rose-400/35 bg-rose-500/20 text-rose-300',
    dot: 'bg-rose-400',
  },
};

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
  accent?: 'amber' | 'sky' | 'purple';
  onChange: (next: number) => void;
}) {
  const plusClass =
    accent === 'purple'
      ? 'bg-[#9146FF] text-white hover:bg-[#772CE8]'
      : accent === 'sky'
        ? 'bg-sky-400 text-slate-950 hover:bg-sky-300'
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
      } ${disabled ? 'cursor-default opacity-75' : 'cursor-pointer'}`}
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

const BLINDTEST_CODE_TAGS: Record<string, string> = {
  intl_70s: '70s',
  intl_80s: '80s',
  intl_90s: '90s',
  intl_2000s: '00s',
  intl_2010s: '10s',
  intl_pop: 'POP',
  intl_rap_us: 'RAP',
  intl_rock: 'ROCK',
  intl_electro: 'EDM',
  fr_70s: '70FR',
  fr_80s: '80FR',
  fr_90s: '90FR',
  fr_2000s: '00FR',
  fr_2010s: '10FR',
  fr_variete: 'VAR',
  fr_rap: 'RAP',
  fr_pop_rock: 'P&R',
  screen_cinema: 'CINÉ',
  screen_anime: 'ANIM',
  screen_games: 'JEU',
};

function MetallicSwitch({
  checked,
  disabled,
  streamerMode,
  onToggle,
}: {
  checked: boolean;
  disabled: boolean;
  streamerMode: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={onToggle}
      className={`metallic-groove relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
        disabled ? 'cursor-default opacity-75' : 'cursor-pointer'
      }`}
    >
      <span
        aria-hidden="true"
        className={`absolute left-1.5 h-1.5 w-1.5 rounded-full transition-all duration-200 ${
          checked
            ? streamerMode
              ? 'bg-[#B492FF] shadow-[0_0_6px_rgba(180,146,255,0.75)]'
              : 'bg-[#E6C56F] shadow-[0_0_6px_rgba(230,197,111,0.7)]'
            : 'bg-slate-700'
        }`}
      />
      <motion.span
        aria-hidden="true"
        animate={{ x: checked ? 22 : 3 }}
        transition={{ type: 'spring', stiffness: 520, damping: 32 }}
        className={`inline-block h-4.5 w-4.5 rounded-full border shadow-md ${
          checked
            ? streamerMode
              ? 'border-[#D8C7FF]/55 bg-gradient-to-b from-[#B99EFF] to-[#7F57D6]'
              : 'border-[#F8E7B4]/60 bg-gradient-to-b from-[#F0D68D] to-[#C09840]'
            : 'border-white/20 bg-gradient-to-b from-slate-500 to-slate-700'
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
  const selectedSet = new Set(localSettings.selectedCategories);
  const selectedDiffs = new Set<QuestionDifficulty>(
    localSettings.selectedDifficulties ?? ALL_DIFFICULTIES,
  );
  const selectedGenres = new Set<string>(
    localSettings.blindtestV2Genres ?? ALL_BLINDTEST_V2_GENRE_IDS,
  );
  const prefersReducedMotion = Boolean(useReducedMotion());
  const btAnswerMode: BlindtestV2AnswerMode = localSettings.blindtestV2AnswerMode ?? 'mixed';
  const btGuessTarget: BlindtestV2GuessTarget = localSettings.blindtestV2GuessTarget ?? 'mixed';
  const [expandedBtGroups, setExpandedBtGroups] = useState<
    Record<BlindtestV2GenreGroup['id'], boolean>
  >({
    international: true,
    francais: true,
    ecrans: true,
  });

  const categoryCounts = room.categoryCounts ?? {};
  const knownCatSet = new Set(ALL_CATEGORIES);
  const extraCustomCats = Object.keys(categoryCounts).filter((c) => !knownCatSet.has(c));

  const leftGroups: ThemeGroup[] = THEME_GROUPS.filter((g) =>
    ['Culture', 'Divertissement', 'Sport'].includes(g.id),
  );
  const rightGroups: ThemeGroup[] = [
    ...THEME_GROUPS.filter((g) => ['Thématiques', 'Internet', 'Autres'].includes(g.id)),
    ...(extraCustomCats.length > 0
      ? [{ id: 'Importées', label: 'Importées', categories: extraCustomCats }]
      : []),
  ];

  const isCatDisabledInMode = (cat: string) =>
    isStreamerMode && STREAMER_DISABLED_CATEGORIES.has(cat);

  const allGroups = [...leftGroups, ...rightGroups];
  const totalKnownCategories = allGroups.reduce(
    (acc, g) => acc + g.categories.filter((c) => !isCatDisabledInMode(c)).length,
    0,
  );

  const serverCats = [...(room.settings?.selectedCategories ?? [])].sort().join('|');
  const localCats = [...localSettings.selectedCategories].sort().join('|');
  const serverGenres = [...(room.settings?.blindtestV2Genres ?? ALL_BLINDTEST_V2_GENRE_IDS)].sort().join('|');
  const localGenres = [...selectedGenres].sort().join('|');
  const filtersMatchServer = serverCats === localCats && serverGenres === localGenres;

  const optimisticBlindtestCount = room.blindtestV2GenreCounts
    ? Array.from(selectedGenres).reduce(
        (sum, id) => sum + (room.blindtestV2GenreCounts?.[id] ?? 0),
        0,
      )
    : (categoryCounts['Blindtest V2 (Bêta)'] ?? 0);

  const getCategoryDisplayCount = (cat: string): number => {
    if (cat === 'Blindtest V2 (Bêta)' && room.blindtestV2GenreCounts && !room.useCustomBankOnly) {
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

  const liveAvailableCount = filtersMatchServer && diffCounts
    ? selectedDiffCountFromServer
    : selectedDiffs.size === 0
      ? 0
      : totalServerCatCount > 0 && selectedDiffs.size < ALL_DIFFICULTIES.length
        ? Math.round((rawCategorySum * selectedDiffCountFromServer) / totalServerCatCount)
        : rawCategorySum;
  const loadedQuestionCount = Math.min(localSettings.questionCount, liveAvailableCount);
  const ravusEnabled = Boolean(localSettings.ravusMode);
  const ravusTotalCount = room.ravusQuestionsCount ?? 0;
  const blindtestV2Active = selectedSet.has('Blindtest V2 (Bêta)');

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
    const anySelected = groupIds.some((id) => selectedGenres.has(id));
    const next = new Set(selectedGenres);
    for (const id of groupIds) {
      if (anySelected) next.delete(id);
      else next.add(id);
    }
    onQueueUpdate({
      blindtestV2Genres: ALL_BLINDTEST_V2_GENRE_IDS.filter((id) => next.has(id)),
    });
  };

  const focusBlindtestGroup = (group: BlindtestV2GenreGroup) => {
    if (!isHost) return;
    const groupIds = group.genres.map((g) => g.id);
    onQueueUpdate({ blindtestV2Genres: groupIds });
    setExpandedBtGroups({
      international: group.id === 'international',
      francais: group.id === 'francais',
      ecrans: group.id === 'ecrans',
    });
  };

  const toggleExpandedBtGroup = (groupId: BlindtestV2GenreGroup['id']) => {
    setExpandedBtGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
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

  const activateAllCategories = () => {
    if (!isHost) return;
    const combined = Array.from(
      new Set([...ALL_CATEGORIES, ...Object.keys(categoryCounts)]),
    ).filter((c) => !isCatDisabledInMode(c));
    onQueueUpdate({ selectedCategories: combined });
  };

  const deactivateAllCategories = () => {
    if (!isHost) return;
    onQueueUpdate({ selectedCategories: [] });
  };

  const renderThemeBlock = (group: ThemeGroup) => {
    const eligibleCategories = group.categories.filter((c) => !isCatDisabledInMode(c));
    const selectedInGroup = eligibleCategories.filter((c) => selectedSet.has(c)).length;
    const allInGroup =
      eligibleCategories.length > 0 && selectedInGroup === eligibleCategories.length;

    return (
      <div key={group.id} className="space-y-2.5">
        <div className="flex items-center gap-3">
          <span className="font-display text-xs font-bold uppercase tracking-[0.14em] text-slate-400">
            {group.label}
          </span>
          <div className="h-px flex-1 bg-white/10" />
          <button
            type="button"
            disabled={!isHost}
            onClick={() => toggleThemeGroup(group.categories)}
            title={isHost ? 'Tout cocher ou décocher ce thème' : undefined}
            className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums transition-colors ${
              allInGroup
                ? isStreamerMode
                  ? 'border-[#9146FF]/45 bg-[#9146FF]/15 text-[#C4B5FD]'
                  : 'border-amber-400/35 bg-amber-400/12 text-amber-300'
                : 'border-white/15 bg-white/[0.04] text-slate-400'
            } ${
              isHost
                ? isStreamerMode
                  ? 'cursor-pointer hover:border-[#9146FF]/75'
                  : 'cursor-pointer hover:border-amber-400/65'
                : 'cursor-default'
            }`}
          >
            {selectedInGroup}/{eligibleCategories.length}
          </button>
        </div>

        <div className="space-y-2">
          {group.categories.map((cat) => {
            const isDisabledForMode = isCatDisabledInMode(cat);
            const enabled = !isDisabledForMode && selectedSet.has(cat);
            const count = getCategoryDisplayCount(cat);
            const emoji = CATEGORY_EMOJIS[cat] ?? '✨';
            const isBeta = isBetaCategory(cat);
            const isBlindtestV2 = cat === 'Blindtest V2 (Bêta)';
            const isOrderMusic = cat === ORDER_MUSIC_CATEGORY;
            const isOrderGeneral = cat === ORDER_GENERAL_CATEGORY;
            const displayLabel = isBlindtestV2
              ? 'Blindtest V2'
              : isOrderMusic
                ? "Range dans l'ordre (Musique)"
                : cat;

            return (
              <div
                key={cat}
                onClick={() => isHost && !isDisabledForMode && toggleCategory(cat)}
                title={
                  isDisabledForMode
                    ? 'Non disponible en mode Streamer pour le moment'
                    : undefined
                }
                className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition-all ${
                  isDisabledForMode
                    ? 'border-white/8 bg-[#0C0A14]/70 opacity-45 cursor-not-allowed'
                    : enabled
                      ? isStreamerMode
                        ? 'border-[#9146FF]/45 bg-[#1B1630]'
                        : isBlindtestV2 || isOrderMusic
                          ? 'border-[#D6BE86]/40 bg-[#1B202D]'
                          : isOrderGeneral
                            ? 'border-sky-400/40 bg-sky-500/[0.08]'
                            : 'border-amber-400/35 bg-amber-400/[0.06]'
                      : isStreamerMode
                        ? 'border-[#9146FF]/15 bg-[#0F0D18] opacity-55'
                        : 'border-white/10 bg-[#080B14]/70 opacity-60'
                } ${
                  isHost && !isDisabledForMode
                    ? isStreamerMode
                      ? 'cursor-pointer hover:border-white/25'
                      : isBlindtestV2 || isOrderMusic
                        ? 'cursor-pointer hover:border-[#E6CE93]/65'
                        : isOrderGeneral
                          ? 'cursor-pointer hover:border-sky-400/65'
                          : 'cursor-pointer hover:border-amber-400/60'
                    : !isDisabledForMode
                      ? 'cursor-default'
                      : ''
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border text-base transition-colors ${
                      enabled
                        ? isStreamerMode
                          ? 'border-white/10 bg-[#26262C]'
                          : isBlindtestV2 || isOrderMusic
                            ? 'border-[#D6BE86]/35 bg-[#262D3E] text-[#EAD08C]'
                            : isOrderGeneral
                              ? 'border-sky-400/35 bg-sky-400/15 text-sky-300'
                              : 'border-amber-400/20 bg-amber-400/12'
                        : 'border-white/10 bg-white/[0.04] text-slate-400'
                    }`}
                    aria-hidden="true"
                  >
                    {isBlindtestV2 ? (
                      <Disc3 className="h-4.5 w-4.5" />
                    ) : isOrderMusic ? (
                      <ListOrdered className="h-4.5 w-4.5" />
                    ) : isOrderGeneral ? (
                      <ArrowUpDown className="h-4.5 w-4.5" />
                    ) : (
                      emoji
                    )}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-sm font-bold leading-tight text-white">
                        {displayLabel}
                      </p>
                      {isBeta && (
                        <span className="shrink-0 rounded-md border border-slate-300/25 bg-white/[0.07] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-200">
                          Bêta
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs leading-tight tabular-nums text-slate-400">
                      {isDisabledForMode ? (
                        <span className="text-slate-500">
                          Indisponible en mode Streamer · bientôt
                        </span>
                      ) : isBlindtestV2 ? (
                        <>
                          {count} titre{count > 1 ? 's' : ''}
                          <span aria-hidden="true" className="mx-1 text-slate-600">·</span>
                          <span className="text-[#E6CA82]">
                            {selectedGenres.size}/{BLINDTEST_V2_GENRES.length} sous-cat.
                          </span>
                        </>
                      ) : isOrderMusic ? (
                        <>
                          {count} manche{count > 1 ? 's' : ''}
                          <span aria-hidden="true" className="mx-1 text-slate-600">·</span>
                          <span className="text-[#E6CA82]">60s · cat. aléatoires</span>
                        </>
                      ) : isOrderGeneral ? (
                        <>
                          {count} question{count > 1 ? 's' : ''}
                          <span aria-hidden="true" className="mx-1 text-slate-600">·</span>
                          <span className="text-sky-300">60s · classement</span>
                        </>
                      ) : (
                        <>
                          {count} question{count > 1 ? 's' : ''}
                        </>
                      )}
                    </p>
                  </div>
                </div>

                <div
                  onClick={(e) => e.stopPropagation()}
                  className="flex shrink-0 items-center gap-2"
                >
                  <ToggleSwitch
                    checked={enabled}
                    disabled={!isHost || isDisabledForMode}
                    accent={isStreamerMode ? 'purple' : 'amber'}
                    onToggle={() => toggleCategory(cat)}
                  />
                </div>
              </div>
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
      className="mx-auto w-full min-w-0 max-w-4xl space-y-4 sm:space-y-5"
    >
      {/* Top Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackToSalon}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-200 hover:border-white/30 hover:text-white transition-colors cursor-pointer sm:h-10 sm:w-10"
            aria-label="Retour au salon"
            title="Retour au salon"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-lg font-extrabold tracking-tight text-white sm:text-2xl">
                {isStreamerMode
                  ? 'Réglages Studio Streamer'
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
            <p className="truncate text-xs text-slate-400">
              {isHost
                ? saveStatus === 'saving'
                  ? 'Enregistrement...'
                  : saveStatus === 'saved'
                    ? 'Enregistré automatiquement'
                    : 'Sauvegarde automatique'
                : `Configuré par ${hostNickname}`}
              <span aria-hidden="true" className="mx-1.5 text-slate-600 sm:mx-2">·</span>
              <span className={`tabular-nums ${isStreamerMode ? 'text-[#A970FF]' : 'text-sky-400'}`}>
                {connectedPlayersCount} {isStreamerMode ? 'participant' : 'joueur'}
                {connectedPlayersCount > 1 ? 's' : ''}
              </span>
            </p>
          </div>
        </div>

        {isHost && (
          <button
            type="button"
            disabled={starting || loadedQuestionCount === 0}
            onClick={onStartGame}
            className={`${
              isStreamerMode ? 'arcade-btn-twitch' : 'arcade-btn-amber'
            } inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer sm:w-auto sm:py-2`}
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            <span>Lancer ({loadedQuestionCount})</span>
          </button>
        )}
      </div>

      {/* SECTION 1: Clean List Settings Card */}
      <section className={`${isStreamerMode ? 'streamer-surface' : 'arcade-surface'} rounded-2xl p-3 sm:p-5`}>
        <div
          className={`divide-y rounded-xl border ${
            isStreamerMode
              ? 'divide-[#9146FF]/15 border-[#9146FF]/26 bg-[#0F0D18]'
              : 'divide-white/[0.07] border-white/[0.08] bg-[#080B14]/55'
          }`}
        >
          {/* Nombre de questions */}
          <div className="flex items-center justify-between gap-2.5 px-3 py-3 sm:px-4">
            <p className="min-w-0 flex-1 text-sm font-bold text-white">Nombre de questions</p>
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
          <div className="flex items-center justify-between gap-2.5 px-3 py-3 sm:px-4">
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
          <div className="flex flex-col gap-2.5 px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-4">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-white">Temps question audio / vidéo</p>
              <p className="text-xs text-slate-400">
                Temps pour regarder ou écouter
              </p>
            </div>
            <div className="self-end sm:self-auto">
              <StepperControl
                value={localSettings.mediaTimeSec}
                unit="sec"
                min={5}
                max={120}
                step={5}
                accent={isStreamerMode ? 'purple' : 'sky'}
                disabled={!isHost}
                onChange={(v) => onQueueUpdate({ mediaTimeSec: v })}
              />
            </div>
          </div>

          {/* Option vitesse */}
          <div className="flex items-center justify-between gap-3 px-3.5 py-3 sm:px-4">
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
          <div className="flex flex-col gap-2.5 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-4">
            <div>
              <p className="text-sm font-bold text-white">Passage à la question suivante</p>
              <p className="text-xs text-slate-400">
                Auto : 5 sec après la révélation
              </p>
            </div>
            <div
              className={`grid w-full grid-cols-2 gap-1 rounded-xl border p-1 sm:w-auto sm:min-w-[220px] ${
                isStreamerMode ? 'border-[#9146FF]/25 bg-[#171326]' : 'border-white/10 bg-[#070A12]'
              }`}
            >
              <button
                type="button"
                disabled={!isHost}
                onClick={() => onQueueUpdate({ advanceMode: 'auto' })}
                className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-bold transition-colors sm:min-h-0 ${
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
                className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-bold transition-colors sm:min-h-0 ${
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
            <div className="flex items-center justify-between gap-3 px-3.5 py-3 sm:px-4">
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
          <div className="flex flex-col gap-2.5 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-4">
            <div>
              <p className="text-sm font-bold text-white">Correction des réponses libres</p>
              <p className="text-xs text-slate-400">
                {TOLERANCE_INFO[localSettings.freeTextTolerance].description}
              </p>
            </div>
            <div
              className={`grid w-full grid-cols-3 gap-1 rounded-xl border p-1 sm:w-auto sm:min-w-[260px] ${
                isStreamerMode ? 'border-[#9146FF]/25 bg-[#171326]' : 'border-white/10 bg-[#070A12]'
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
                    className={`min-h-[38px] rounded-lg px-2.5 py-1.5 text-xs font-bold transition-colors sm:min-h-0 ${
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
      </section>

      {/* SECTION 2: Question Difficulty Filter */}
      <section className={`${isStreamerMode ? 'streamer-surface' : 'arcade-surface'} rounded-2xl p-3.5 sm:p-5`}>
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-base font-bold text-white">Difficulté des questions</h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Filtre les questions selon leur niveau · rapporte plus de points en difficile
            </p>
          </div>
          <span className="font-mono text-xs font-semibold tabular-nums text-slate-300">
            {selectedDiffs.size}/{ALL_DIFFICULTIES.length} active{selectedDiffs.size > 1 ? 's' : ''}
          </span>
        </div>

        <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-3 sm:gap-3">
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
                className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-left transition-all ${
                  active
                    ? meta.activeCard
                    : 'border-white/10 bg-[#080B14]/70 opacity-60'
                } ${isHost ? 'cursor-pointer hover:opacity-100' : 'cursor-default'}`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${meta.dot}`} aria-hidden="true" />
                    <span className="font-display text-sm font-bold text-white">{meta.label}</span>
                  </div>
                  <p className="mt-1 text-xs tabular-nums text-slate-300">
                    {count} q. · <span className="text-slate-400">{meta.pointsLabel}</span>
                  </p>
                </div>

                <span
                  className={`shrink-0 rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider ${
                    active ? meta.badge : 'border-white/10 bg-white/[0.04] text-slate-400'
                  }`}
                >
                  {active ? 'Actif' : 'Off'}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* SECTION 3: Compact 2-Column Categories Card */}
      <section className={`${isStreamerMode ? 'streamer-surface' : 'arcade-surface'} rounded-2xl p-3.5 sm:p-5`}>
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-base font-bold text-white">Catégories</h2>
            <p className="mt-0.5 text-xs text-slate-300 tabular-nums">
              <strong className="text-white">{selectedSet.size}</strong>/{totalKnownCategories} sélectionnées
              <span aria-hidden="true" className="mx-1.5 text-slate-600">·</span>
              {liveAvailableCount} q. dispo
              <span aria-hidden="true" className="mx-1.5 text-slate-600">·</span>
              <strong className={isStreamerMode ? 'text-[#A970FF]' : 'text-amber-400'}>
                {loadedQuestionCount}
              </strong>{' '}
              chargée(s)
            </p>
          </div>

          {isHost && (
            <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
              <button
                type="button"
                onClick={activateAllCategories}
                className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                  isStreamerMode
                    ? 'bg-[#9146FF] text-white hover:bg-[#772CE8]'
                    : 'bg-sky-400 text-slate-950 hover:bg-sky-300'
                }`}
              >
                Tout activer
              </button>
              <button
                type="button"
                onClick={deactivateAllCategories}
                className="min-h-[38px] rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:bg-white/10 cursor-pointer"
              >
                Tout désactiver
              </button>
            </div>
          )}
        </div>

        {/* Balanced 2-Column Theme Stacks */}
        <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2 md:gap-6">
          <div className="min-w-0 space-y-5 sm:space-y-6">{leftGroups.map(renderThemeBlock)}</div>
          <div className="min-w-0 space-y-5 sm:space-y-6">{rightGroups.map(renderThemeBlock)}</div>
        </div>

        {/* Blindtest V2 (Bêta) Brushed Metallic Studio Rack */}
        <AnimatePresence initial={false}>
          {blindtestV2Active && !room.useCustomBankOnly && (() => {
            const anyDeckExpanded = Object.values(expandedBtGroups).some(Boolean);
            const activeRatio = Math.max(
              0,
              Math.min(1, selectedGenres.size / Math.max(1, BLINDTEST_V2_GENRES.length)),
            );

            return (
              <motion.div
                key="blindtest-v2-genres-panel"
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                className={`mt-6 overflow-hidden rounded-2xl p-4 sm:p-5 ${
                  isStreamerMode ? 'metallic-rack-chassis-streamer' : 'metallic-rack-chassis'
                }`}
              >
                {/* Rack Header */}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    <motion.div
                      animate={
                        prefersReducedMotion
                          ? undefined
                          : { rotate: selectedGenres.size * 18 }
                      }
                      transition={{ type: 'spring', stiffness: 240, damping: 20 }}
                      className="metallic-monogram flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#E6C97D]"
                    >
                      <Disc3 className="h-5 w-5" />
                    </motion.div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-sm font-bold tracking-tight text-white sm:text-base">
                          Blindtest V2 · Console musicale
                        </h3>
                        <span className="rounded border border-slate-300/25 bg-white/[0.07] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-200">
                          Bêta
                        </span>
                        <span className="font-mono text-xs font-semibold tabular-nums text-slate-300">
                          {selectedGenres.size}/{BLINDTEST_V2_GENRES.length}
                          <span aria-hidden="true" className="mx-1.5 text-slate-600">·</span>
                          <span className={isStreamerMode ? 'text-[#C4B5FD]' : 'text-[#EAD08C]'}>
                            {optimisticBlindtestCount} titres
                          </span>
                        </span>
                      </div>

                      <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
                        Activez un univers complet ou composez vos décennies et styles — tirage aléatoire dans le Top Deezer.
                      </p>

                      {/* Smooth hardware arming bar */}
                      <div className="metallic-groove mt-2.5 h-1.5 w-full overflow-hidden rounded-full">
                        <motion.div
                          initial={false}
                          animate={{ scaleX: activeRatio }}
                          transition={{ type: 'spring', stiffness: 320, damping: 32 }}
                          style={{ transformOrigin: 'left' }}
                          className={`h-full w-full rounded-full ${
                            isStreamerMode
                              ? 'bg-gradient-to-r from-[#7F57D6] via-[#A988FF] to-[#D4C4FF]'
                              : 'bg-gradient-to-r from-[#A58032] via-[#D8B45E] to-[#F0D791]'
                          }`}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedBtGroups({
                          international: !anyDeckExpanded,
                          francais: !anyDeckExpanded,
                          ecrans: !anyDeckExpanded,
                        })
                      }
                      title={anyDeckExpanded ? 'Tout replier' : 'Tout déplier'}
                      className="metallic-steel-btn-secondary inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer"
                    >
                      <ChevronsUpDown className="h-3.5 w-3.5 text-slate-300" />
                      <span>{anyDeckExpanded ? 'Replier' : 'Déplier'}</span>
                    </button>

                    {isHost && (
                      <>
                        <motion.button
                          type="button"
                          whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                          onClick={activateAllBlindtestGenres}
                          className={`min-h-[34px] rounded-lg px-3 py-1.5 text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                            isStreamerMode
                              ? 'metallic-steel-btn-primary-streamer'
                              : 'metallic-steel-btn-primary'
                          }`}
                        >
                          Tout activer
                        </motion.button>
                        <motion.button
                          type="button"
                          whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                          onClick={deactivateAllBlindtestGenres}
                          className="metallic-steel-btn-secondary min-h-[34px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer"
                        >
                          Tout couper
                        </motion.button>
                      </>
                    )}
                  </div>
                </div>

                {selectedGenres.size === 0 && (
                  <div className="mt-3 rounded-xl border border-[#D4AA53]/40 bg-[#251E10]/70 px-3.5 py-2 text-xs font-medium text-[#F0D791]">
                    Sélectionnez au moins un style musical pour inclure Blindtest V2 dans la partie.
                  </div>
                )}

                {/* Modular Brushed-Steel Universe Decks */}
                <div className="mt-4 space-y-3">
                  {BLINDTEST_V2_GENRE_GROUPS.map((btGroup) => {
                    const groupIds = btGroup.genres.map((g) => g.id);
                    const activeInGroup = groupIds.filter((id) => selectedGenres.has(id)).length;
                    const anyActiveInGroup = activeInGroup > 0;
                    const isExclusive =
                      activeInGroup === groupIds.length && selectedGenres.size === groupIds.length;
                    const groupTrackCount = btGroup.genres.reduce(
                      (sum, g) => sum + (room.blindtestV2GenreCounts?.[g.id] ?? 50),
                      0,
                    );
                    const isExpanded = expandedBtGroups[btGroup.id];
                    const groupRatio = activeInGroup / Math.max(1, btGroup.genres.length);

                    return (
                      <div
                        key={btGroup.id}
                        className="metallic-rack-module overflow-hidden rounded-xl transition-colors"
                      >
                        {/* Deck Header */}
                        <div
                          onClick={() => toggleExpandedBtGroup(btGroup.id)}
                          role="button"
                          tabIndex={0}
                          aria-expanded={isExpanded}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              toggleExpandedBtGroup(btGroup.id);
                            }
                          }}
                          className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-3 cursor-pointer select-none transition-colors hover:bg-white/[0.025] sm:px-4"
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-3">
                            <span
                              className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                                anyActiveInGroup
                                  ? isStreamerMode
                                    ? 'border-[#B492FF]/40 bg-[#241E38] text-[#D8C7FF]'
                                    : 'border-[#D6BE86]/38 bg-[#222836] text-[#EAD08C]'
                                  : 'border-white/10 bg-[#0B0E16] text-slate-500'
                              }`}
                              aria-hidden="true"
                            >
                              {btGroup.id === 'international' ? (
                                <Globe2 className="h-4.5 w-4.5" />
                              ) : btGroup.id === 'francais' ? (
                                <span className="font-mono text-xs font-extrabold tracking-wider">
                                  FR
                                </span>
                              ) : (
                                <Film className="h-4.5 w-4.5" />
                              )}
                            </span>

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                <span
                                  aria-hidden="true"
                                  className={`h-1.5 w-1.5 rounded-full transition-all ${
                                    anyActiveInGroup
                                      ? isStreamerMode
                                        ? 'bg-[#B492FF] shadow-[0_0_6px_rgba(180,146,255,0.85)]'
                                        : 'bg-[#E6C56F] shadow-[0_0_6px_rgba(230,197,111,0.75)]'
                                      : 'bg-slate-600'
                                  }`}
                                />
                                <h4 className="flex items-center gap-2 font-display text-sm font-bold text-white sm:text-base">
                                  <span>{btGroup.label}</span>
                                  {btGroup.id === 'francais' && (
                                    <svg
                                      viewBox="0 0 24 16"
                                      aria-label="Drapeau français"
                                      role="img"
                                      className="h-3.5 w-5 shrink-0 rounded-[3px] ring-1 ring-white/25 shadow-sm"
                                    >
                                      <rect x="0" y="0" width="8" height="16" fill="#1D54B5" />
                                      <rect x="8" y="0" width="8" height="16" fill="#F1F5F9" />
                                      <rect x="16" y="0" width="8" height="16" fill="#D9383A" />
                                      <rect
                                        x="0"
                                        y="0"
                                        width="24"
                                        height="16"
                                        fill="url(#fr-flag-sheen)"
                                      />
                                      <defs>
                                        <linearGradient id="fr-flag-sheen" x1="0%" y1="0%" x2="100%" y2="100%">
                                          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.18" />
                                          <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0" />
                                          <stop offset="100%" stopColor="#000000" stopOpacity="0.22" />
                                        </linearGradient>
                                      </defs>
                                    </svg>
                                  )}
                                </h4>
                                <span className="font-mono text-xs font-semibold tabular-nums text-slate-300">
                                  {activeInGroup}/{btGroup.genres.length}
                                </span>
                                <span aria-hidden="true" className="text-slate-600">·</span>
                                <span className="text-xs tabular-nums text-slate-400">
                                  {groupTrackCount} titres
                                </span>
                              </div>
                              <div className="mt-1 flex items-center gap-2.5">
                                <p className="truncate text-xs text-slate-400">
                                  {btGroup.description}
                                </p>
                                <div className="hidden h-1 w-16 shrink-0 overflow-hidden rounded-full bg-black/50 sm:block">
                                  <motion.div
                                    initial={false}
                                    animate={{ scaleX: groupRatio }}
                                    transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                                    style={{ transformOrigin: 'left' }}
                                    className={`h-full w-full ${
                                      isStreamerMode ? 'bg-[#A988FF]' : 'bg-[#D8B45E]'
                                    }`}
                                  />
                                </div>
                              </div>
                            </div>
                          </div>

                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="flex shrink-0 items-center gap-2 sm:gap-2.5"
                          >
                            {isHost && (
                              <motion.button
                                type="button"
                                whileTap={prefersReducedMotion ? undefined : { scale: 0.95 }}
                                onClick={() => focusBlindtestGroup(btGroup)}
                                disabled={isExclusive}
                                title={`Jouer uniquement avec ${btGroup.label}`}
                                className={`min-h-[30px] rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-all whitespace-nowrap shrink-0 ${
                                  isExclusive
                                    ? isStreamerMode
                                      ? 'border border-[#B492FF]/45 bg-[#2A2242] text-[#D8C7FF] cursor-default'
                                      : 'border border-[#D6BE86]/45 bg-[#272216] text-[#EAD08C] cursor-default'
                                    : 'metallic-steel-btn-secondary cursor-pointer'
                                }`}
                              >
                                {isExclusive ? 'Exclusif' : 'Uniquement'}
                              </motion.button>
                            )}

                            <MetallicSwitch
                              checked={anyActiveInGroup}
                              disabled={!isHost}
                              streamerMode={isStreamerMode}
                              onToggle={() => toggleBlindtestGroup(btGroup)}
                            />

                            <button
                              type="button"
                              onClick={() => toggleExpandedBtGroup(btGroup.id)}
                              aria-label={isExpanded ? `Replier ${btGroup.label}` : `Déplier ${btGroup.label}`}
                              className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25 hover:text-white transition-colors cursor-pointer"
                            >
                              <motion.span
                                animate={{ rotate: isExpanded ? 180 : 0 }}
                                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                                className="flex items-center justify-center"
                              >
                                <ChevronDown className="h-4 w-4" />
                              </motion.span>
                            </button>
                          </div>
                        </div>

                        {/* Animated Channel Pads Grid */}
                        <AnimatePresence initial={false}>
                          {isExpanded && (
                            <motion.div
                              key={`bt-group-${btGroup.id}`}
                              initial={
                                prefersReducedMotion
                                  ? { opacity: 0 }
                                  : { height: 0, opacity: 0 }
                              }
                              animate={
                                prefersReducedMotion
                                  ? { opacity: 1 }
                                  : { height: 'auto', opacity: 1 }
                              }
                              exit={
                                prefersReducedMotion
                                  ? { opacity: 0 }
                                  : { height: 0, opacity: 0 }
                              }
                              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                              className="overflow-hidden border-t border-white/[0.07] bg-[#090C13]/75"
                            >
                              <div className="grid grid-cols-1 gap-2 p-3 sm:grid-cols-2 sm:p-3.5 lg:grid-cols-3">
                                {btGroup.genres.map((genre, idx) => {
                                  const active = selectedGenres.has(genre.id);
                                  const genreCount = room.blindtestV2GenreCounts?.[genre.id] ?? 50;
                                  const codeTag = BLINDTEST_CODE_TAGS[genre.id] ?? 'MIX';

                                  return (
                                    <motion.button
                                      key={genre.id}
                                      type="button"
                                      disabled={!isHost}
                                      onClick={() => toggleBlindtestGenre(genre.id)}
                                      aria-pressed={active}
                                      initial={
                                        prefersReducedMotion
                                          ? false
                                          : { opacity: 0, y: 6 }
                                      }
                                      animate={{ opacity: 1, y: 0 }}
                                      transition={{
                                        duration: 0.18,
                                        delay: prefersReducedMotion ? 0 : Math.min(idx * 0.02, 0.14),
                                        ease: [0.22, 1, 0.36, 1],
                                      }}
                                      whileTap={
                                        isHost && !prefersReducedMotion
                                          ? { scale: 0.975 }
                                          : undefined
                                      }
                                      className={`group relative flex min-h-[52px] items-center justify-between gap-2.5 overflow-hidden rounded-xl px-3 py-2 text-left transition-all ${
                                        active
                                          ? isStreamerMode
                                            ? 'metallic-pad-active-streamer'
                                            : 'metallic-pad-active'
                                          : 'metallic-pad-idle opacity-70 hover:opacity-100'
                                      } ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
                                    >
                                      {/* Diagonal metallic sheen sweep when pad turns on */}
                                      <AnimatePresence>
                                        {active && !prefersReducedMotion && (
                                          <motion.span
                                            key={`sheen-${genre.id}`}
                                            aria-hidden="true"
                                            initial={{ x: '-140%', opacity: 0 }}
                                            animate={{ x: '260%', opacity: [0, 0.28, 0] }}
                                            exit={{ opacity: 0 }}
                                            transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                                            className="pointer-events-none absolute inset-y-0 left-0 w-10 -skew-x-12 bg-gradient-to-r from-transparent via-white/30 to-transparent"
                                          />
                                        )}
                                      </AnimatePresence>

                                      <div className="flex min-w-0 items-center gap-2.5">
                                        <span
                                          className={`flex h-8 min-w-[40px] shrink-0 items-center justify-center rounded-lg border px-1.5 font-mono text-[11px] font-extrabold tracking-wider transition-colors ${
                                            active
                                              ? isStreamerMode
                                                ? 'border-[#B492FF]/40 bg-[#1B152D] text-[#D8C7FF]'
                                                : 'border-[#D6BE86]/35 bg-[#111622] text-[#EAD08C]'
                                              : 'border-white/10 bg-black/45 text-slate-500'
                                          }`}
                                        >
                                          {codeTag}
                                        </span>

                                        <div className="min-w-0">
                                          <p
                                            className={`truncate text-xs font-bold sm:text-[13px] ${
                                              active ? 'text-white' : 'text-slate-300'
                                            }`}
                                          >
                                            {genre.label}
                                          </p>
                                          <p className="truncate text-[11px] tabular-nums text-slate-400">
                                            {genre.description} · {genreCount} titres
                                          </p>
                                        </div>
                                      </div>

                                      {/* Hardware LED socket indicator */}
                                      <span
                                        aria-hidden="true"
                                        className="flex h-6 w-3.5 shrink-0 items-center justify-center rounded-full border border-white/10 bg-black/55"
                                      >
                                        <span
                                          className={`h-3 w-1.5 rounded-full transition-all duration-200 ${
                                            active
                                              ? isStreamerMode
                                                ? 'bg-[#C4A8FF] shadow-[0_0_7px_rgba(180,146,255,0.9)]'
                                                : 'bg-[#ECCB76] shadow-[0_0_7px_rgba(236,203,118,0.85)]'
                                              : 'bg-slate-700/70'
                                          }`}
                                        />
                                      </span>
                                    </motion.button>
                                  );
                                })}
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    );
                  })}
                </div>

                {/* Sliding Hardware Selectors: Format & Guess Target */}
                <div className="mt-4 grid grid-cols-1 gap-3 border-t border-white/[0.08] pt-3.5 md:grid-cols-2">
                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-semibold text-slate-300">
                      Format des questions
                    </span>
                    <div className="metallic-groove grid grid-cols-3 gap-1 rounded-xl p-1">
                      {(
                        [
                          { id: 'mixed', label: 'Mix' },
                          { id: 'qcm', label: 'QCM' },
                          { id: 'free', label: 'Libre' },
                        ] as Array<{ id: BlindtestV2AnswerMode; label: string }>
                      ).map((opt) => {
                        const active = btAnswerMode === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={!isHost}
                            onClick={() => onQueueUpdate({ blindtestV2AnswerMode: opt.id })}
                            className={`relative min-h-[34px] rounded-lg px-2 py-1 text-xs font-bold transition-colors whitespace-nowrap ${
                              active
                                ? isStreamerMode
                                  ? 'text-white'
                                  : 'text-[#151109]'
                                : 'text-slate-300 hover:text-white'
                            } ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
                          >
                            {active && (
                              <motion.span
                                layoutId="bt-format-pill"
                                transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                                className={`absolute inset-0 rounded-lg ${
                                  isStreamerMode
                                    ? 'metallic-steel-btn-primary-streamer'
                                    : 'metallic-steel-btn-primary'
                                }`}
                              />
                            )}
                            <span className="relative z-10">{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-semibold text-slate-300">
                      Élément à deviner
                    </span>
                    <div className="metallic-groove grid grid-cols-3 gap-1 rounded-xl p-1">
                      {(
                        [
                          { id: 'mixed', label: 'Mix' },
                          { id: 'title', label: 'Titre' },
                          { id: 'artist', label: 'Artiste' },
                        ] as Array<{ id: BlindtestV2GuessTarget; label: string }>
                      ).map((opt) => {
                        const active = btGuessTarget === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={!isHost}
                            onClick={() => onQueueUpdate({ blindtestV2GuessTarget: opt.id })}
                            className={`relative min-h-[34px] rounded-lg px-2 py-1 text-xs font-bold transition-colors whitespace-nowrap ${
                              active
                                ? isStreamerMode
                                  ? 'text-white'
                                  : 'text-[#151109]'
                                : 'text-slate-300 hover:text-white'
                            } ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
                          >
                            {active && (
                              <motion.span
                                layoutId="bt-target-pill"
                                transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                                className={`absolute inset-0 rounded-lg ${
                                  isStreamerMode
                                    ? 'metallic-steel-btn-primary-streamer'
                                    : 'metallic-steel-btn-primary'
                                }`}
                              />
                            )}
                            <span className="relative z-10">{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </motion.div>
            );
          })()}
        </AnimatePresence>
      </section>

      {/* SECTION 4: Mode Ravus (just below Categories, in both Normal and Streamer modes) */}
      <section
        className={`${
          isStreamerMode ? 'streamer-surface' : 'arcade-surface'
        } relative overflow-hidden rounded-2xl p-3.5 transition-colors duration-200 sm:p-5 ${
          ravusEnabled
            ? isStreamerMode
              ? '!border-[#9146FF]/65 bg-[#1B1530]'
              : '!border-amber-400/55 bg-amber-500/[0.06]'
            : ''
        }`}
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3.5">
            <motion.div
              animate={{
                rotate: ravusEnabled ? [0, -10, 8, 0] : 0,
                scale: ravusEnabled ? [1, 1.12, 1] : 1,
              }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className={`mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors ${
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
                <ShieldBan className="h-5 w-5" />
              ) : (
                <Zap className="h-5 w-5" />
              )}
            </motion.div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <h2 className="font-display text-base font-bold text-white">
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
              </div>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-300">
                Exclut toutes les questions marquées Mode Ravus du tirage de la partie.
              </p>
              <p className="mt-1 font-mono text-[11px] tabular-nums text-slate-400">
                {ravusTotalCount} question{ravusTotalCount > 1 ? 's' : ''} en Mode Ravus
                <span aria-hidden="true" className="mx-1.5 text-slate-600">·</span>
                {ravusEnabled ? 'Exclues actuellement' : 'Incluses actuellement'}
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

      {/* SECTION 5: Launch Footer */}
      <section className={`${isStreamerMode ? 'streamer-surface' : 'arcade-surface'} rounded-2xl p-3.5 sm:p-5`}>
        {startError && (
          <div className="mb-4 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
            {startError}
          </div>
        )}

        <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-4">
          <button
            type="button"
            onClick={onBackToSalon}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-bold text-slate-200 hover:bg-white/10 transition-colors cursor-pointer sm:w-auto"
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
              } inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-extrabold disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer sm:w-auto`}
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
      </section>
    </motion.div>
  );
}
