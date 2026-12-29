import {
  ArrowLeft,
  Clock,
  EyeOff,
  Film,
  Gauge,
  Hash,
  LayoutGrid,
  ListOrdered,
  Minus,
  Play,
  Plus,
  Search,
  ShieldBan,
  SkipForward,
  SlidersHorizontal,
  SpellCheck,
  X,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ALL_BLINDTEST_V2_GENRE_IDS,
  ALL_CATEGORIES,
  ALL_DIFFICULTIES,
  BLINDTEST_V2_GENRES,
  COUNTRY_SHAPE_CATEGORY,
  FOOTBALL_CLUBS_CATEGORY,
  FUT_CARD_CATEGORY,
  GUESS_LANGUAGE_CATEGORY,
  GUESS_SCORE_CATEGORY,
  MAP_COUNTRY_CATEGORY,
  MAP_FRANCE_CATEGORY,
  MATH_CATEGORY,
  MOVIE_FRAMES_CATEGORY,
  ORDER_MOVIE_CATEGORY,
  SERIES_FRAMES_CATEGORY,
  HISTORY_ORDER_CATEGORY,
  isBetaCategory,
  isNewCategory,
  NEW_CATEGORIES,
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
import { OrderMusicSettingsPanel } from './OrderMusicSettingsPanel.tsx';
import { CategoryIllustration } from './CategoryIllustration.tsx';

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
  onQueueUpdate: (
    patchOrUpdater:
      | Partial<RoomSettings>
      | ((prev: RoomSettings) => Partial<RoomSettings>),
  ) => void;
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

const NEW_CATEGORY_STAGGER_INDEX = new Map<string, number>(
  Array.from(NEW_CATEGORIES).map((cat, idx) => [cat, idx]),
);

function NewSparkleIcon({ className = 'h-2.5 w-2.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" className={className} aria-hidden="true">
      <path d="M8 0.8L9.85 6.15L15.2 8L9.85 9.85L8 15.2L6.15 9.85L0.8 8L6.15 6.15L8 0.8Z" />
    </svg>
  );
}

const QUICK_PRESETS: QuickPreset[] = [
  { id: 'all', label: 'Tout', categories: 'ALL' },
  {
    id: 'new',
    label: 'Nouveautés',
    categories: Array.from(NEW_CATEGORIES),
  },
  {
    id: 'culture',
    label: 'Culture & Savoir',
    categories: [
      'Culture générale',
      'Sciences',
      'Histoire',
      HISTORY_ORDER_CATEGORY,
      'Géographie',
      'Mathématiques',
      'Drapeaux',
      GUESS_LANGUAGE_CATEGORY,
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
}: {
  checked: boolean;
  isStreamerMode: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-[transform,background-color,border-color] duration-150 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
        checked
          ? isStreamerMode
            ? 'scale-100 border-[#9146FF] bg-[#9146FF] text-white'
            : 'scale-100 border-amber-400 bg-amber-400 text-slate-950'
          : 'scale-90 border-white/15 bg-[#070A12] text-transparent group-hover:border-white/35'
      }`}
    >
      <svg
        viewBox="0 0 12 12"
        className={`h-3 w-3 transition-[transform,opacity] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          checked ? 'scale-100 opacity-100' : 'scale-50 opacity-0'
        }`}
      >
        <path
          d="M 2.3 6.2 L 4.8 8.7 L 9.7 3.4"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

function OdometerNumber({
  value,
  prefersReducedMotion,
  className = '',
}: {
  value: number;
  prefersReducedMotion: boolean;
  className?: string;
}) {
  const prevRef = useRef(value);
  const direction = value >= prevRef.current ? 1 : -1;

  useEffect(() => {
    prevRef.current = value;
  }, [value]);

  if (prefersReducedMotion) {
    return <span className={className}>{value}</span>;
  }

  return (
    <span className={`relative inline-flex items-center justify-center overflow-hidden ${className}`}>
      <AnimatePresence mode="popLayout" initial={false} custom={direction}>
        <motion.span
          key={value}
          custom={direction}
          initial={{ y: direction > 0 ? 12 : -12, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: direction > 0 ? -12 : 12, opacity: 0 }}
          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          className="inline-block tabular-nums"
        >
          {value}
        </motion.span>
      </AnimatePresence>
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
  prefersReducedMotion = false,
  onChange,
}: {
  value: number;
  unit?: string;
  min: number;
  max: number;
  step: number;
  disabled: boolean;
  accent?: 'amber' | 'purple';
  prefersReducedMotion?: boolean;
  onChange: (next: number) => void;
}) {
  const plusClass =
    accent === 'purple'
      ? 'bg-[#9146FF] text-white hover:bg-[#772CE8]'
      : 'bg-amber-400 text-slate-950 hover:bg-amber-300';

  return (
    <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
      <motion.button
        type="button"
        disabled={disabled || value <= min}
        whileTap={
          !disabled && value > min && !prefersReducedMotion ? { scale: 0.9 } : undefined
        }
        onClick={() => onChange(Math.max(min, value - step))}
        aria-label="Diminuer"
        className="flex h-11 w-11 items-center justify-center rounded-lg border border-white/15 bg-white/[0.04] text-slate-300 transition-colors hover:border-white/30 hover:text-white disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer sm:h-8 sm:w-8"
      >
        <Minus className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
      </motion.button>

      <div
        className={`flex items-center overflow-hidden rounded-lg border ${
          accent === 'purple' ? 'border-[#9146FF]/30 bg-[#0F0D18]' : 'border-white/12 bg-[#070A12]'
        }`}
      >
        <OdometerNumber
          value={value}
          prefersReducedMotion={prefersReducedMotion}
          className="min-w-[42px] px-2.5 py-2 text-center font-mono text-sm font-extrabold tabular-nums text-white sm:py-1.5"
        />
        {unit && (
          <span className="border-l border-white/10 bg-white/[0.03] px-2 py-2 text-xs font-medium text-slate-400 sm:py-1.5">
            {unit}
          </span>
        )}
      </div>

      <motion.button
        type="button"
        disabled={disabled || value >= max}
        whileTap={
          !disabled && value < max && !prefersReducedMotion ? { scale: 0.9 } : undefined
        }
        onClick={() => onChange(Math.min(max, value + step))}
        aria-label="Augmenter"
        className={`flex h-11 w-11 items-center justify-center rounded-lg transition-colors disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer sm:h-8 sm:w-8 ${plusClass}`}
      >
        <Plus className="h-4 w-4 stroke-[2.75] sm:h-3.5 sm:w-3.5" />
      </motion.button>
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
      className={`relative inline-flex shrink-0 items-center rounded-full transition-colors duration-150 active:scale-95 before:absolute before:-inset-2.5 before:content-[''] sm:before:inset-0 ${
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
        className={`inline-block rounded-full shadow-sm transition-transform duration-150 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
          accent === 'purple' && checked ? 'bg-white' : 'bg-slate-950'
        } ${
          compact
            ? `h-3.5 w-3.5 ${checked ? 'translate-x-4.5' : 'translate-x-1'}`
            : `h-4 w-4 ${checked ? 'translate-x-6' : 'translate-x-1'}`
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
  const [tabDirection, setTabDirection] = useState<1 | -1>(1);
  const [editingBlindtestV2, setEditingBlindtestV2] = useState(false);
  const [editingOrderMusic, setEditingOrderMusic] = useState(false);
  const [categorySearch, setCategorySearch] = useState('');
  const [onlyActiveFilter, setOnlyActiveFilter] = useState(false);
  const hasSwitchedTabRef = useRef(false);

  const switchTab = (next: SettingsTab) => {
    if (next === activeTab) {
      if (next === 'categories') {
        setEditingBlindtestV2(false);
        setEditingOrderMusic(false);
      }
      return;
    }
    hasSwitchedTabRef.current = true;
    setTabDirection(next === 'rules' ? 1 : -1);
    setActiveTab(next);
    if (next === 'rules') {
      setEditingBlindtestV2(false);
      setEditingOrderMusic(false);
    }
  };

  const selectedSet = new Set(localSettings.selectedCategories);
  const selectedDiffs = new Set<QuestionDifficulty>(
    localSettings.selectedDifficulties ?? ALL_DIFFICULTIES,
  );
  const selectedGenres = new Set<string>(
    localSettings.blindtestV2Genres ?? ALL_BLINDTEST_V2_GENRE_IDS,
  );
  const selectedOrderGenres = new Set<string>(
    localSettings.orderMusicGenres ?? ALL_BLINDTEST_V2_GENRE_IDS,
  );
  const btAnswerMode: BlindtestV2AnswerMode = localSettings.blindtestV2AnswerMode ?? 'mixed';
  const btGuessTarget: BlindtestV2GuessTarget = localSettings.blindtestV2GuessTarget ?? 'artist';

  const categoryCounts = room.categoryCounts ?? {};
  const knownCatSet = new Set(ALL_CATEGORIES);
  const extraCustomCats = useMemo(
    () => Object.keys(categoryCounts).filter((c) => !knownCatSet.has(c)),
    [categoryCounts],
  );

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
  const serverOrderGenres = [...(room.settings?.orderMusicGenres ?? ALL_BLINDTEST_V2_GENRE_IDS)]
    .sort()
    .join('|');
  const localOrderGenres = [...selectedOrderGenres].sort().join('|');
  const filtersMatchServer =
    serverCats === localCats &&
    serverGenres === localGenres &&
    serverOrderGenres === localOrderGenres;

  const optimisticBlindtestCount = room.blindtestV2GenreCounts
    ? Array.from(selectedGenres).reduce(
        (sum, id) => sum + (room.blindtestV2GenreCounts?.[id] ?? 0),
        0,
      )
    : (categoryCounts[BLINDTEST_V2_CAT] ?? 0);

  const optimisticOrderMusicCount = room.orderMusicGenreCounts
    ? Array.from(selectedOrderGenres).reduce(
        (sum, id) => sum + (room.orderMusicGenreCounts?.[id] ?? 0),
        0,
      )
    : (categoryCounts[ORDER_MUSIC_CATEGORY] ?? 0);

  const getCategoryDisplayCount = (cat: string): number => {
    if (cat === BLINDTEST_V2_CAT && room.blindtestV2GenreCounts && !room.useCustomBankOnly) {
      return optimisticBlindtestCount;
    }
    if (cat === ORDER_MUSIC_CATEGORY && room.orderMusicGenreCounts && !room.useCustomBankOnly) {
      return optimisticOrderMusicCount;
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
  const orderMusicActive = selectedSet.has(ORDER_MUSIC_CATEGORY);

  const toggleDifficulty = (diff: QuestionDifficulty) => {
    if (!isHost) return;
    onQueueUpdate((prev) => {
      const next = new Set<QuestionDifficulty>(prev.selectedDifficulties ?? ALL_DIFFICULTIES);
      if (next.has(diff)) next.delete(diff);
      else next.add(diff);
      return {
        selectedDifficulties: ALL_DIFFICULTIES.filter((d) => next.has(d)),
      };
    });
  };

  const toggleCategory = (category: string) => {
    if (!isHost || isCatDisabledInMode(category)) return;
    onQueueUpdate((prev) => {
      const next = new Set(prev.selectedCategories);
      if (next.has(category)) next.delete(category);
      else next.add(category);
      return { selectedCategories: Array.from(next) };
    });
  };

  const toggleBlindtestGenre = (genreId: string) => {
    if (!isHost) return;
    onQueueUpdate((prev) => {
      const next = new Set(prev.blindtestV2Genres ?? ALL_BLINDTEST_V2_GENRE_IDS);
      if (next.has(genreId)) next.delete(genreId);
      else next.add(genreId);
      return {
        blindtestV2Genres: ALL_BLINDTEST_V2_GENRE_IDS.filter((id) => next.has(id)),
      };
    });
  };

  const toggleBlindtestGroup = (group: BlindtestV2GenreGroup) => {
    if (!isHost) return;
    const groupIds = group.genres.map((g) => g.id);
    onQueueUpdate((prev) => {
      const next = new Set(prev.blindtestV2Genres ?? ALL_BLINDTEST_V2_GENRE_IDS);
      const allSelected = groupIds.every((id) => next.has(id));
      for (const id of groupIds) {
        if (allSelected) next.delete(id);
        else next.add(id);
      }
      return {
        blindtestV2Genres: ALL_BLINDTEST_V2_GENRE_IDS.filter((id) => next.has(id)),
      };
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

  const toggleOrderMusicGenre = (genreId: string) => {
    if (!isHost) return;
    onQueueUpdate((prev) => {
      const next = new Set(prev.orderMusicGenres ?? ALL_BLINDTEST_V2_GENRE_IDS);
      if (next.has(genreId)) next.delete(genreId);
      else next.add(genreId);
      return {
        orderMusicGenres: ALL_BLINDTEST_V2_GENRE_IDS.filter((id) => next.has(id)),
      };
    });
  };

  const toggleOrderMusicGroup = (group: BlindtestV2GenreGroup) => {
    if (!isHost) return;
    const groupIds = group.genres.map((g) => g.id);
    onQueueUpdate((prev) => {
      const next = new Set(prev.orderMusicGenres ?? ALL_BLINDTEST_V2_GENRE_IDS);
      const allSelected = groupIds.every((id) => next.has(id));
      for (const id of groupIds) {
        if (allSelected) next.delete(id);
        else next.add(id);
      }
      return {
        orderMusicGenres: ALL_BLINDTEST_V2_GENRE_IDS.filter((id) => next.has(id)),
      };
    });
  };

  const focusOrderMusicGroup = (group: BlindtestV2GenreGroup) => {
    if (!isHost) return;
    onQueueUpdate({ orderMusicGenres: group.genres.map((g) => g.id) });
  };

  const activateAllOrderMusicGenres = () => {
    if (!isHost) return;
    onQueueUpdate({ orderMusicGenres: [...ALL_BLINDTEST_V2_GENRE_IDS] });
  };

  const deactivateAllOrderMusicGenres = () => {
    if (!isHost) return;
    onQueueUpdate({ orderMusicGenres: [] });
  };

  const toggleThemeGroup = (categories: string[]) => {
    if (!isHost) return;
    const eligible = categories.filter((c) => !isCatDisabledInMode(c));
    if (eligible.length === 0) return;
    onQueueUpdate((prev) => {
      const next = new Set(prev.selectedCategories);
      const allSelected = eligible.every((c) => next.has(c));
      for (const c of eligible) {
        if (allSelected) next.delete(c);
        else next.add(c);
      }
      return { selectedCategories: Array.from(next) };
    });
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

  // Balanced 3-column thematic structure (clear, scannable, logical groupings)
  const balancedColumns = useMemo(() => {
    const col1Ids = ['Culture & Sciences', 'Géographie & Langues'];
    const col2Ids = ['Cinéma & Séries', 'Musique'];
    const col3Ids = [
      'Sport & Foot',
      'Jeux & Pop Culture',
      'Découverte',
      ...(extraCustomCats.length > 0 ? ['Importées'] : []),
    ];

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

  const renderThemeSection = (
    group: ThemeGroup & { visibleCategories: string[] },
  ) => {
    const eligible = group.categories.filter((c) => !isCatDisabledInMode(c));
    const selectedInGroup = eligible.filter((c) => selectedSet.has(c)).length;
    const allInGroup = eligible.length > 0 && selectedInGroup === eligible.length;
    const isSoloGroup = allInGroup && selectedSet.size === eligible.length;

    const groupRatio = eligible.length > 0 ? selectedInGroup / eligible.length : 0;

    return (
      <div key={group.id} className="space-y-2.5">
        {/* Clean Editorial Theme Header + GPU Live Group Progress Hairline */}
        <div className="relative border-b border-white/[0.08] pb-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-baseline gap-2 min-w-0">
              <h2 className="truncate font-display text-sm font-bold tracking-tight text-white">
                {group.label}
              </h2>
              <span
                className={`font-mono text-[11px] font-semibold tabular-nums transition-colors duration-150 ${
                  allInGroup
                    ? isStreamerMode
                      ? 'text-[#C49BFF]'
                      : 'text-amber-300'
                    : 'text-slate-500'
                }`}
              >
                {selectedInGroup}
                <span className="opacity-65">/{eligible.length}</span>
              </span>
            </div>

            {isHost && eligible.length > 0 && (
              <div className="flex items-center gap-1.5 shrink-0 sm:gap-2.5">
                <button
                  type="button"
                  disabled={isSoloGroup}
                  onClick={() => focusThemeGroup(group.categories)}
                  title={`Jouer uniquement ${group.label}`}
                  className={`inline-flex min-h-[36px] items-center px-1.5 -my-1.5 text-[11px] font-medium transition-colors duration-150 whitespace-nowrap active:scale-95 sm:min-h-0 sm:px-0 sm:my-0 ${
                    isSoloGroup
                      ? isStreamerMode
                        ? 'text-[#C49BFF] cursor-default'
                        : 'text-amber-300 cursor-default'
                      : 'text-slate-500 hover:text-slate-200 cursor-pointer'
                  }`}
                >
                  {isSoloGroup ? 'Solo actif' : 'Uniquement'}
                </button>
                <span aria-hidden="true" className="text-white/15">·</span>
                <button
                  type="button"
                  onClick={() => toggleThemeGroup(group.categories)}
                  className={`inline-flex min-h-[36px] items-center px-1.5 -my-1.5 text-[11px] font-semibold transition-colors duration-150 whitespace-nowrap cursor-pointer active:scale-95 sm:min-h-0 sm:px-0 sm:my-0 ${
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

          <span
            aria-hidden="true"
            style={{ transform: `scaleX(${groupRatio})` }}
            className={`pointer-events-none absolute -bottom-px left-0 h-[2px] w-full origin-left transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
              isStreamerMode ? 'bg-[#9146FF]/85' : 'bg-amber-400/85'
            }`}
          />
        </div>

        {/* Pure GPU-Composited Studio Switch-Plates */}
        <div className="space-y-1.5">
          {group.visibleCategories.map((cat) => {
            const isDisabledForMode = isCatDisabledInMode(cat);
            const enabled = !isDisabledForMode && selectedSet.has(cat);
            const count = getCategoryDisplayCount(cat);
            const isBlindtestV2 = cat === BLINDTEST_V2_CAT;
            const isOrderMusic = cat === ORDER_MUSIC_CATEGORY;
            const hasConfigButton = (isBlindtestV2 || isOrderMusic) && !room.useCustomBankOnly;
            const isBeta = isBetaCategory(cat);
            const isNew = isNewCategory(cat);
            const newStaggerIdx = NEW_CATEGORY_STAGGER_INDEX.get(cat) ?? 0;

            const displayLabel = isBlindtestV2
              ? 'Blindtest V2'
              : isOrderMusic
                ? "Range dans l'ordre"
                : cat === ORDER_GENERAL_CATEGORY
                  ? "Range dans l'ordre"
                  : cat === ORDER_MOVIE_CATEGORY
                    ? "Range dans l'ordre"
                    : cat === COUNTRY_SHAPE_CATEGORY
                      ? 'Devine le pays'
                      : cat === FUT_CARD_CATEGORY
                        ? 'Carte FUT'
                        : cat;

            const staticSubtitles: Record<string, string> = {
              'Culture générale': 'Classique · Tous thèmes',
              Sciences: 'Physique, bio & espace',
              Histoire: 'Dates, empires & figures',
              [HISTORY_ORDER_CATEGORY]: '5 événements · Frise chrono',
              [MATH_CATEGORY]: 'Calcul mental · Rapide',
              Géographie: 'Capitales & reliefs',
              [MAP_COUNTRY_CATEGORY]: 'Carte interactive · Monde',
              [MAP_FRANCE_CATEGORY]: 'Carte interactive · France',
              [COUNTRY_SHAPE_CATEGORY]: 'Silhouette · Pays du monde',
              Drapeaux: 'Pays & emblèmes',
              [GUESS_LANGUAGE_CATEGORY]: 'Extrait audio · Langues',
              [ORDER_GENERAL_CATEGORY]: '5 pays · Population & superficie',
              Cinéma: 'QCM & libre · Films cultes',
              [MOVIE_FRAMES_CATEGORY]: '5 images · Points dégressifs',
              [ORDER_MOVIE_CATEGORY]: '5 films · Année & Letterboxd',
              Séries: 'QCM & libre · Séries TV',
              [SERIES_FRAMES_CATEGORY]: '5 images · Progressive',
              Musique: 'QCM & libre · Culture son',
              Blindtest: 'Audio · Extraits classiques',
              Sport: 'JO, F1, tennis & records',
              Football: 'Clubs, joueurs & palmarès',
              [FOOTBALL_CLUBS_CATEGORY]: 'Parcours de clubs · Foot',
              [FUT_CARD_CATEGORY]: 'Indices progressifs · FC 27',
              [GUESS_SCORE_CATEGORY]: 'Score exact · Matchs cultes',
              'Jeux-Vidéos': 'Console, rétro & esport',
              RAVUS: 'Spécial communauté',
              Meme: 'Culture web & références',
              'Twitch / Youtube': 'Créateurs, live & web',
              Énigmes: 'Logique & casse-têtes',
              Cuisine: 'Plats, origines & saveurs',
              Animaux: 'Faune & records nature',
            };

            const subtitleLabel = isDisabledForMode
              ? 'Mode Normal uniquement'
              : isBlindtestV2
                ? `${selectedGenres.size}/${BLINDTEST_V2_GENRES.length} genres · ${btAnswerLabel}/${btTargetLabel}${isBeta ? ' · Bêta' : ''}`
                : isOrderMusic
                  ? `${selectedOrderGenres.size}/${BLINDTEST_V2_GENRES.length} genres · Musique${isBeta ? ' · Bêta' : ''}`
                  : staticSubtitles[cat] ?? null;

            return (
              <div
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
                className={`group relative flex min-h-[46px] items-center justify-between gap-2 overflow-hidden rounded-xl border px-2.5 ${
                  hasConfigButton ? 'py-2' : 'py-1.5'
                } transition-[transform,background-color,border-color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                  isDisabledForMode
                    ? 'border-white/[0.04] bg-[#080B13]/40 opacity-40 cursor-not-allowed'
                    : enabled
                      ? isStreamerMode
                        ? isNew
                          ? 'border-emerald-400/30 bg-[#19132B] hover:border-emerald-400/55 hover:bg-[#1E1734]'
                          : 'border-[#9146FF]/35 bg-[#19132B] hover:border-[#9146FF]/60 hover:bg-[#1E1734]'
                        : isNew
                          ? 'border-emerald-400/25 bg-[#121827] hover:border-emerald-400/50 hover:bg-[#151D2F]'
                          : 'border-white/[0.11] bg-[#121827] hover:border-amber-400/35 hover:bg-[#151D2F]'
                      : isNew
                        ? 'border-emerald-400/18 bg-[#080B13]/75 hover:border-emerald-400/40 hover:bg-[#0D121E]'
                        : 'border-white/[0.05] bg-[#080B13]/65 hover:border-white/15 hover:bg-[#0D121E]'
                } ${isHost && !isDisabledForMode ? 'cursor-pointer hover:translate-x-0.5 active:scale-[0.985]' : ''}`}
              >
                {/* Inner vertical activation accent bar */}
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-y-2 left-0 w-[2.5px] origin-center rounded-r-full transition-[transform,opacity] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                    enabled ? 'scale-y-100 opacity-100' : 'scale-y-0 opacity-0'
                  } ${isStreamerMode ? 'bg-[#9146FF]' : 'bg-amber-400'}`}
                />

                {/* Lightweight CSS-only diagonal activation sheen */}
                {enabled && (
                  <span
                    aria-hidden="true"
                    className="lequiz-cat-sheen pointer-events-none absolute inset-y-0 left-0 w-14 bg-white"
                  />
                )}

                {/* Periodic staggered foil shimmer on highlighted new categories */}
                {isNew && !isDisabledForMode && !prefersReducedMotion && (
                  <span
                    aria-hidden="true"
                    style={{ animationDelay: `${newStaggerIdx * 0.45}s` }}
                    className="lequiz-new-cat-sweep pointer-events-none absolute inset-y-0 left-0 w-12 bg-emerald-300 opacity-0"
                  />
                )}

                {hasConfigButton ? (
                  <div className="relative z-10 flex min-w-0 flex-1 items-center gap-2.5">
                    {/* Recessed Illustration Socket */}
                    <span
                      aria-hidden="true"
                      className={`relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border transition-[transform,opacity,filter,background-color,border-color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-105 group-hover:-rotate-3 ${
                        enabled
                          ? isStreamerMode
                            ? 'lequiz-emoji-pop border-[#9146FF]/40 bg-[#1B1331]'
                            : 'lequiz-emoji-pop border-amber-400/30 bg-[#171B2A]'
                          : isNew
                            ? 'border-emerald-400/20 bg-[#070A11] opacity-75 grayscale-[20%] group-hover:opacity-100 group-hover:grayscale-0'
                            : 'border-white/[0.06] bg-[#070A11] opacity-50 grayscale-[55%] group-hover:opacity-90 group-hover:grayscale-0'
                      }`}
                    >
                      <CategoryIllustration category={cat} className="h-6 w-6" />
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-0.5 pt-[1px]">
                          <span
                            title={displayLabel}
                            className={`text-[13px] leading-tight transition-colors duration-150 ${
                              enabled
                                ? 'font-semibold text-white'
                                : isNew
                                  ? 'font-semibold text-slate-200 group-hover:text-white'
                                  : 'font-medium text-slate-400 group-hover:text-slate-200'
                            }`}
                          >
                            {displayLabel}
                          </span>
                          {isNew && (
                            <span
                              className={`inline-flex shrink-0 items-center gap-1 rounded-[5px] border px-1.5 py-[1px] font-mono text-[8.5px] font-extrabold uppercase tracking-[0.04em] transition-colors duration-150 ${
                                isDisabledForMode
                                  ? 'border-white/10 bg-white/[0.03] text-slate-500'
                                  : enabled
                                    ? 'border-emerald-400/45 bg-emerald-400/15 text-emerald-300'
                                    : 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300/90 group-hover:border-emerald-400/50 group-hover:text-emerald-200'
                              }`}
                            >
                              <NewSparkleIcon
                                className={`h-2 w-2 shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:rotate-90 group-hover:scale-125 ${
                                  !isDisabledForMode && !prefersReducedMotion
                                    ? 'lequiz-new-star-twinkle'
                                    : ''
                                }`}
                              />
                              <span>Nouveau</span>
                            </span>
                          )}
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <span
                            className={`min-w-[2.4ch] text-right font-mono text-[11px] tabular-nums transition-colors duration-150 ${
                              enabled ? 'text-slate-300' : 'text-slate-600 group-hover:text-slate-400'
                            }`}
                          >
                            {count}
                          </span>
                          <CategoryCheck checked={enabled} isStreamerMode={isStreamerMode} />
                        </div>
                      </div>

                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        {subtitleLabel ? (
                          <p
                            title={subtitleLabel}
                            className="min-w-0 truncate font-mono text-[10px] tabular-nums text-slate-400"
                          >
                            {subtitleLabel}
                          </p>
                        ) : (
                          <span />
                        )}

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (isBlindtestV2) {
                              setEditingOrderMusic(false);
                              setEditingBlindtestV2(true);
                            } else {
                              setEditingBlindtestV2(false);
                              setEditingOrderMusic(true);
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.stopPropagation();
                            }
                          }}
                          className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer active:scale-95 sm:h-6 sm:text-[10.5px] ${
                            isStreamerMode
                              ? 'border-[#9146FF]/40 bg-[#9146FF]/15 text-[#DDD6FE] hover:bg-[#9146FF]/28'
                              : 'border-white/15 bg-white/[0.06] text-slate-100 hover:border-amber-400/50 hover:text-white'
                          }`}
                        >
                          <SlidersHorizontal className="h-3 w-3 shrink-0" />
                          <span>Régler</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="relative z-10 flex min-w-0 flex-1 items-center gap-2.5">
                      {/* Recessed Illustration Socket */}
                      <span
                        aria-hidden="true"
                        className={`relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border transition-[transform,opacity,filter,background-color,border-color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-105 group-hover:-rotate-3 ${
                          enabled
                            ? isStreamerMode
                              ? 'lequiz-emoji-pop border-[#9146FF]/40 bg-[#1B1331]'
                              : 'lequiz-emoji-pop border-amber-400/30 bg-[#171B2A]'
                            : isNew
                              ? 'border-emerald-400/20 bg-[#070A11] opacity-75 grayscale-[20%] group-hover:opacity-100 group-hover:grayscale-0'
                              : 'border-white/[0.06] bg-[#070A11] opacity-50 grayscale-[55%] group-hover:opacity-90 group-hover:grayscale-0'
                        }`}
                      >
                        <CategoryIllustration
                          category={cat}
                          className={cat === 'RAVUS' || cat === 'Meme' ? 'h-full w-full' : 'h-6 w-6'}
                        />
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
                          <span
                            title={cat}
                            className={`truncate text-[13px] leading-tight transition-colors duration-150 ${
                              enabled
                                ? 'font-semibold text-white'
                                : isNew
                                  ? 'font-semibold text-slate-200 group-hover:text-white'
                                  : 'font-medium text-slate-400 group-hover:text-slate-200'
                            }`}
                          >
                            {displayLabel}
                          </span>
                          {isNew && (
                            <span
                              className={`inline-flex shrink-0 items-center gap-1 rounded-[5px] border px-1.5 py-[1px] font-mono text-[8.5px] font-extrabold uppercase tracking-[0.04em] transition-colors duration-150 ${
                                isDisabledForMode
                                  ? 'border-white/10 bg-white/[0.03] text-slate-500'
                                  : enabled
                                    ? 'border-emerald-400/45 bg-emerald-400/15 text-emerald-300'
                                    : 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300/90 group-hover:border-emerald-400/50 group-hover:text-emerald-200'
                              }`}
                            >
                              <NewSparkleIcon
                                className={`h-2 w-2 shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:rotate-90 group-hover:scale-125 ${
                                  !isDisabledForMode && !prefersReducedMotion
                                    ? 'lequiz-new-star-twinkle'
                                    : ''
                                }`}
                              />
                              <span>Nouveau</span>
                            </span>
                          )}
                          {isBeta && !subtitleLabel && (
                            <span className="shrink-0 font-mono text-[10px] text-slate-500">
                              Bêta
                            </span>
                          )}
                        </div>
                        {subtitleLabel && (
                          <p
                            title={subtitleLabel}
                            className="mt-0.5 truncate font-mono text-[10px] tabular-nums text-slate-400"
                          >
                            {subtitleLabel}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="relative z-10 flex shrink-0 items-center gap-2">
                      <span
                        className={`min-w-[2.4ch] text-right font-mono text-[11px] tabular-nums transition-colors duration-150 ${
                          enabled ? 'text-slate-300' : 'text-slate-600 group-hover:text-slate-400'
                        }`}
                      >
                        {count}
                      </span>

                      <CategoryCheck
                        checked={enabled}
                        isStreamerMode={isStreamerMode}
                      />
                    </div>
                  </>
                )}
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
      initial={prefersReducedMotion ? false : { opacity: 0.75, x: 10 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.12, ease: [0.16, 1, 0.3, 1] }}
      className="mx-auto w-full min-w-0 max-w-6xl space-y-4"
    >
      {/* Top Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <motion.button
            type="button"
            whileHover={!prefersReducedMotion ? { x: -2 } : undefined}
            whileTap={!prefersReducedMotion ? { scale: 0.94 } : undefined}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            onClick={onBackToSalon}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-200 hover:border-white/30 hover:text-white transition-colors cursor-pointer"
            aria-label="Retour au salon"
            title="Retour au salon"
          >
            <ArrowLeft className="h-4 w-4" />
          </motion.button>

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
            <motion.button
              type="button"
              whileTap={!prefersReducedMotion ? { scale: 0.97 } : undefined}
              onClick={() => switchTab('categories')}
              className={`relative z-10 inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-bold transition-colors whitespace-nowrap min-w-0 cursor-pointer sm:min-h-[38px] sm:px-3.5 sm:text-xs ${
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
                      : { type: 'spring', stiffness: 480, damping: 34 }
                  }
                  className={`absolute inset-0 -z-10 rounded-lg ${
                    isStreamerMode ? 'bg-[#9146FF]' : 'bg-amber-400'
                  }`}
                />
              )}
              <LayoutGrid className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Catégories ({selectedSet.size}/{totalKnownCategories})</span>
            </motion.button>
            <motion.button
              type="button"
              whileTap={!prefersReducedMotion ? { scale: 0.97 } : undefined}
              onClick={() => switchTab('rules')}
              className={`relative z-10 inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-bold transition-colors whitespace-nowrap min-w-0 cursor-pointer sm:min-h-[38px] sm:px-3.5 sm:text-xs ${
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
                      : { type: 'spring', stiffness: 480, damping: 34 }
                  }
                  className={`absolute inset-0 -z-10 rounded-lg ${
                    isStreamerMode ? 'bg-[#9146FF]' : 'bg-amber-400'
                  }`}
                />
              )}
              <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
              <span className="sm:hidden">Paramètres</span>
              <span className="hidden sm:inline">Paramètres de la partie</span>
            </motion.button>
          </div>

          {isHost && (
            <motion.button
              type="button"
              disabled={starting || loadedQuestionCount === 0}
              whileHover={
                !starting && loadedQuestionCount > 0 && !prefersReducedMotion
                  ? { y: -1 }
                  : undefined
              }
              whileTap={
                !starting && loadedQuestionCount > 0 && !prefersReducedMotion
                  ? { scale: 0.97 }
                  : undefined
              }
              onClick={onStartGame}
              className={`${
                isStreamerMode
                  ? 'launch-btn-twitch focus-visible:outline-[#C49BFF]'
                  : 'launch-btn-amber focus-visible:outline-amber-300'
              } group inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-bold tracking-tight focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer sm:w-auto`}
            >
              <Play className="h-3.5 w-3.5 shrink-0 fill-current transition-transform duration-150 group-hover:translate-x-0.5" />
              <span>{starting ? 'Lancement...' : 'Lancer'}</span>
              {!starting && (
                <>
                  <span
                    aria-hidden="true"
                    className={`h-3.5 w-px ${
                      isStreamerMode ? 'bg-white/25' : 'bg-slate-950/20'
                    }`}
                  />
                  <span className="font-mono text-[11px] font-extrabold tabular-nums">
                    {loadedQuestionCount}
                  </span>
                </>
              )}
            </motion.button>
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
        } overflow-hidden rounded-2xl p-4 sm:p-6`}
      >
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
            ) : editingOrderMusic ? (
              <OrderMusicSettingsPanel
                isHost={isHost}
                isStreamerMode={isStreamerMode}
                orderMusicActive={orderMusicActive}
                selectedGenres={selectedOrderGenres}
                orderCriterion={localSettings.orderMusicCriterion ?? 'mixed'}
                orderTimeSec={localSettings.orderTimeSec ?? 30}
                optimisticRoundCount={optimisticOrderMusicCount}
                genreCounts={room.orderMusicGenreCounts}
                onBack={() => setEditingOrderMusic(false)}
                onToggleCategory={() => toggleCategory(ORDER_MUSIC_CATEGORY)}
                onToggleGenre={toggleOrderMusicGenre}
                onToggleGroup={toggleOrderMusicGroup}
                onFocusGroup={focusOrderMusicGroup}
                onActivateAll={activateAllOrderMusicGenres}
                onDeactivateAll={deactivateAllOrderMusicGenres}
                onChangeOrderCriterion={(criterion) => onQueueUpdate({ orderMusicCriterion: criterion })}
                onChangeOrderTimeSec={(sec) => onQueueUpdate({ orderTimeSec: sec })}
              />
            ) : (
              <motion.div
                key="categories-panoramic"
                initial={
                  hasSwitchedTabRef.current && !prefersReducedMotion
                    ? { opacity: 0.7, x: tabDirection < 0 ? -10 : 10 }
                    : false
                }
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.12, ease: [0.16, 1, 0.3, 1] }}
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
                        const isNewPreset = preset.id === 'new';
                        return (
                          <span key={preset.id} className="contents">
                            <motion.button
                              type="button"
                              disabled={!isHost}
                              whileTap={isHost && !prefersReducedMotion ? { scale: 0.95 } : undefined}
                              onClick={() => applyPreset(preset)}
                              className={`group relative inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 sm:h-8 sm:min-h-0 ${
                                isActive
                                  ? isStreamerMode
                                    ? 'text-white'
                                    : 'text-slate-950'
                                  : isNewPreset
                                    ? 'border border-emerald-400/30 bg-emerald-400/10 text-emerald-300 hover:border-emerald-400/55 hover:text-emerald-200'
                                    : 'border border-white/[0.08] bg-white/[0.025] text-slate-300 hover:border-white/20 hover:text-white'
                              } ${isHost ? 'cursor-pointer' : 'cursor-default opacity-70'}`}
                            >
                              {isActive && (
                                <motion.span
                                  layoutId="quick-preset-bg"
                                  transition={
                                    prefersReducedMotion
                                      ? { duration: 0 }
                                      : { type: 'spring', stiffness: 460, damping: 32 }
                                  }
                                  className={`absolute inset-0 rounded-lg ${
                                    isStreamerMode ? 'bg-[#9146FF]' : 'bg-amber-400'
                                  }`}
                                />
                              )}
                              {isNewPreset && (
                                <NewSparkleIcon
                                  className={`relative z-10 h-2.5 w-2.5 shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:rotate-90 group-hover:scale-110 ${
                                    isActive
                                      ? isStreamerMode
                                        ? 'text-white'
                                        : 'text-slate-950'
                                      : 'text-emerald-300'
                                  }`}
                                />
                              )}
                              <span className="relative z-10">{preset.label}</span>
                            </motion.button>

                            {preset.id === 'all' && isHost && (
                              <motion.button
                                type="button"
                                disabled={selectedSet.size === 0}
                                whileTap={
                                  selectedSet.size > 0 && !prefersReducedMotion
                                    ? { scale: 0.95 }
                                    : undefined
                                }
                                onClick={deactivateAllCategories}
                                title="Désélectionner toutes les catégories"
                                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 sm:h-8 sm:min-h-0 ${
                                  selectedSet.size > 0
                                    ? 'border-rose-400/35 bg-rose-500/12 text-rose-200 hover:border-rose-400/60 hover:bg-rose-500/20 hover:text-white cursor-pointer'
                                    : 'border-white/[0.06] bg-white/[0.02] text-slate-600 opacity-50 cursor-not-allowed'
                                }`}
                              >
                                <X className="h-3.5 w-3.5 shrink-0" />
                                <span>Tout décocher</span>
                              </motion.button>
                            )}
                          </span>
                        );
                      })}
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
                          <motion.button
                            key={diff}
                            type="button"
                            disabled={!isHost}
                            whileTap={isHost && !prefersReducedMotion ? { scale: 0.95 } : undefined}
                            onClick={() => toggleDifficulty(diff)}
                            aria-pressed={active}
                            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 sm:h-8 sm:min-h-0 ${
                              active
                                ? 'border-white/25 bg-white/[0.08] text-white'
                                : 'border-white/[0.07] bg-transparent text-slate-500 hover:border-white/15 hover:text-slate-300'
                            } ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
                          >
                            <motion.span
                              initial={false}
                              animate={{
                                scale: active ? 1.15 : 0.75,
                                opacity: active ? 1 : 0.3,
                              }}
                              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                              className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`}
                            />
                            <span>{meta.label}</span>
                            <span className="font-mono text-[11px] tabular-nums opacity-65">
                              {count}
                            </span>
                          </motion.button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Second Control Row: Search + "Actives uniquement" + Slim Readiness Bar */}
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-wrap items-center gap-2 flex-1">
                      <div className="relative min-w-[160px] flex-1 sm:max-w-xs">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={categorySearch}
                          onChange={(e) => setCategorySearch(e.target.value)}
                          placeholder="Filtrer par nom..."
                          aria-label="Rechercher une catégorie"
                          className={`h-10 w-full rounded-lg border pl-8 pr-9 text-base text-white placeholder:text-slate-500 transition-colors focus:outline-none sm:h-9 sm:pr-8 sm:text-xs ${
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
                            className="absolute right-0.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:text-white cursor-pointer sm:right-1 sm:h-8 sm:w-8"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      <motion.button
                        type="button"
                        whileTap={!prefersReducedMotion ? { scale: 0.96 } : undefined}
                        onClick={() => setOnlyActiveFilter((prev) => !prev)}
                        aria-pressed={onlyActiveFilter}
                        className={`min-h-[40px] rounded-lg border px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer sm:h-9 sm:min-h-0 ${
                          onlyActiveFilter
                            ? isStreamerMode
                              ? 'border-[#9146FF]/50 bg-[#9146FF]/15 text-[#DDD6FE]'
                              : 'border-amber-400/45 bg-amber-400/10 text-amber-200'
                            : 'border-white/10 bg-transparent text-slate-400 hover:border-white/20 hover:text-slate-200'
                        }`}
                      >
                        Actives uniquement ({selectedSet.size})
                      </motion.button>
                    </div>

                    {/* Slim Live Readiness Meter + Direct Shortcut to Game Parameters */}
                    <div className="flex flex-wrap items-center justify-between gap-3 shrink-0 sm:justify-start">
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

                      <motion.button
                        type="button"
                        whileHover={!prefersReducedMotion ? { y: -1 } : undefined}
                        whileTap={!prefersReducedMotion ? { scale: 0.96 } : undefined}
                        onClick={() => switchTab('rules')}
                        className={`group inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer sm:h-8 sm:min-h-0 ${
                          isStreamerMode
                            ? 'border-[#9146FF]/35 bg-[#9146FF]/10 text-[#DDD6FE] hover:bg-[#9146FF]/22'
                            : 'border-white/12 bg-white/[0.04] text-slate-200 hover:border-amber-400/50 hover:text-white'
                        }`}
                      >
                        <SlidersHorizontal className="h-3 w-3 shrink-0 transition-transform duration-150 group-hover:rotate-12" />
                        <span>Chrono & questions · {localSettings.timePerQuestion}s</span>
                      </motion.button>
                    </div>
                  </div>
                </div>

                {/* Panoramic 3-Column Separated Theme Board (All 21 Categories at a Glance!) */}
                {balancedColumns.length === 0 ? (
                  <motion.div
                    initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                    className="py-10 text-center"
                  >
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
                  </motion.div>
                ) : (
                  <div
                    className={`grid grid-cols-1 gap-x-5 gap-y-6 xl:gap-x-8 ${
                      balancedColumns.length === 1
                        ? 'max-w-md'
                        : balancedColumns.length === 2
                          ? 'md:grid-cols-2'
                          : 'md:grid-cols-2 lg:grid-cols-3'
                    }`}
                  >
                    {balancedColumns.map((colGroups, colIdx) => (
                      <div key={colIdx} className="min-w-0 space-y-6">
                        {colGroups.map((group) => renderThemeSection(group))}
                      </div>
                    ))}
                  </div>
                )}
              </motion.div>
            )
          ) : (
            <motion.div
              key="rules-tab"
              initial={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, x: tabDirection > 0 ? 12 : -12 }
              }
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            >
              <div
                className={`divide-y rounded-xl border ${
                  isStreamerMode
                    ? 'divide-[#9146FF]/15 border-[#9146FF]/24 bg-[#0F0D18]'
                    : 'divide-white/[0.07] border-white/[0.08] bg-[#080B14]/55'
                }`}
              >
                {/* Nombre de questions */}
                <div className="flex flex-col gap-2.5 px-3.5 py-3.5 transition-colors hover:bg-white/[0.015] sm:flex-row sm:items-center sm:justify-between sm:px-5">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span
                      className={`hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg border sm:flex ${
                        isStreamerMode
                          ? 'border-[#9146FF]/25 bg-[#9146FF]/10 text-[#C49BFF]'
                          : 'border-white/10 bg-white/[0.04] text-amber-300'
                      }`}
                    >
                      <Hash className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-white">Nombre de questions</p>
                      <div className="mt-0.5 flex items-center gap-2.5">
                        <p className="text-xs tabular-nums text-slate-400">
                          {liveAvailableCount} disponibles avec les filtres actuels
                        </p>
                        <div className="hidden h-1 w-16 overflow-hidden rounded-full bg-white/[0.07] md:block">
                          <div
                            style={{ transform: `scaleX(${Math.min(1, localSettings.questionCount / 100)})` }}
                            className={`h-full w-full origin-left rounded-full transition-transform duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                              isStreamerMode ? 'bg-[#9146FF]' : 'bg-amber-400'
                            }`}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="self-end sm:self-auto">
                    <StepperControl
                      value={localSettings.questionCount}
                      min={1}
                      max={100}
                      step={1}
                      accent={isStreamerMode ? 'purple' : 'amber'}
                      prefersReducedMotion={prefersReducedMotion}
                      disabled={!isHost}
                      onChange={(v) => onQueueUpdate({ questionCount: v })}
                    />
                  </div>
                </div>

                {/* Temps par question */}
                <div className="flex flex-col gap-2.5 px-3.5 py-3.5 transition-colors hover:bg-white/[0.015] sm:flex-row sm:items-center sm:justify-between sm:px-5">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span
                      className={`hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg border sm:flex ${
                        isStreamerMode
                          ? 'border-[#9146FF]/25 bg-[#9146FF]/10 text-[#C49BFF]'
                          : 'border-white/10 bg-white/[0.04] text-amber-300'
                      }`}
                    >
                      <Clock className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-white">Temps par question</p>
                      <div className="mt-0.5 hidden h-1 w-24 overflow-hidden rounded-full bg-white/[0.07] sm:block">
                        <div
                          style={{ transform: `scaleX(${Math.min(1, localSettings.timePerQuestion / 120)})` }}
                          className={`h-full w-full origin-left rounded-full transition-transform duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                            isStreamerMode ? 'bg-[#9146FF]' : 'bg-amber-400'
                          }`}
                        />
                      </div>
                    </div>
                  </div>
                  <div className="self-end sm:self-auto">
                    <StepperControl
                      value={localSettings.timePerQuestion}
                      unit="sec"
                      min={5}
                      max={120}
                      step={5}
                      accent={isStreamerMode ? 'purple' : 'amber'}
                      prefersReducedMotion={prefersReducedMotion}
                      disabled={!isHost}
                      onChange={(v) => onQueueUpdate({ timePerQuestion: v })}
                    />
                  </div>
                </div>

                {/* Temps question audio / vidéo */}
                <div className="flex flex-col gap-2.5 px-3.5 py-3.5 transition-colors hover:bg-white/[0.015] sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-5">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span
                      className={`hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg border sm:flex ${
                        isStreamerMode
                          ? 'border-[#9146FF]/25 bg-[#9146FF]/10 text-[#C49BFF]'
                          : 'border-white/10 bg-white/[0.04] text-amber-300'
                      }`}
                    >
                      <Film className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-white">Temps question audio / vidéo</p>
                      <div className="mt-0.5 flex items-center gap-2.5">
                        <p className="text-xs text-slate-400">Temps pour regarder ou écouter</p>
                        <div className="hidden h-1 w-16 overflow-hidden rounded-full bg-white/[0.07] md:block">
                          <div
                            style={{ transform: `scaleX(${Math.min(1, localSettings.mediaTimeSec / 120)})` }}
                            className={`h-full w-full origin-left rounded-full transition-transform duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                              isStreamerMode ? 'bg-[#9146FF]' : 'bg-amber-400'
                            }`}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="self-end sm:self-auto">
                    <StepperControl
                      value={localSettings.mediaTimeSec}
                      unit="sec"
                      min={5}
                      max={120}
                      step={5}
                      accent={isStreamerMode ? 'purple' : 'amber'}
                      prefersReducedMotion={prefersReducedMotion}
                      disabled={!isHost}
                      onChange={(v) => onQueueUpdate({ mediaTimeSec: v })}
                    />
                  </div>
                </div>

                {/* Temps question « Range dans l'ordre » */}
                <div className="flex flex-col gap-2.5 px-3.5 py-3.5 transition-colors hover:bg-white/[0.015] sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-5">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span
                      className={`hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg border sm:flex ${
                        isStreamerMode
                          ? 'border-[#9146FF]/25 bg-[#9146FF]/10 text-[#C49BFF]'
                          : 'border-white/10 bg-white/[0.04] text-amber-300'
                      }`}
                    >
                      <ListOrdered className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-white">Temps « Range dans l’ordre »</p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <p className="text-xs text-slate-400">
                          Temps dédié aux classements (Musique, Maths, Range dans l’ordre)
                        </p>
                        <div className="hidden h-1 w-16 overflow-hidden rounded-full bg-white/[0.07] md:block">
                          <div
                            style={{
                              transform: `scaleX(${Math.min(1, (localSettings.orderTimeSec ?? 30) / 180)})`,
                            }}
                            className={`h-full w-full origin-left rounded-full transition-transform duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                              isStreamerMode ? 'bg-[#9146FF]' : 'bg-amber-400'
                            }`}
                          />
                        </div>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {[15, 20, 30, 45, 60, 90, 120].map((presetSec) => {
                          const active = (localSettings.orderTimeSec ?? 30) === presetSec;
                          return (
                            <button
                              key={presetSec}
                              type="button"
                              disabled={!isHost}
                              onClick={() => onQueueUpdate({ orderTimeSec: presetSec })}
                              className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-45 ${
                                active
                                  ? isStreamerMode
                                    ? 'border-[#9146FF]/60 bg-[#9146FF]/20 text-[#DDD6FE]'
                                    : 'border-amber-400/55 bg-amber-400/15 text-amber-200'
                                  : 'border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25 hover:text-white'
                              }`}
                            >
                              {presetSec}s
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                  <div className="self-end sm:self-auto">
                    <StepperControl
                      value={localSettings.orderTimeSec ?? 30}
                      unit="sec"
                      min={10}
                      max={180}
                      step={5}
                      accent={isStreamerMode ? 'purple' : 'amber'}
                      prefersReducedMotion={prefersReducedMotion}
                      disabled={!isHost}
                      onChange={(v) => onQueueUpdate({ orderTimeSec: v })}
                    />
                  </div>
                </div>

                {/* Option vitesse */}
                <div className="flex items-center justify-between gap-3 px-3.5 py-3.5 transition-colors hover:bg-white/[0.015] sm:px-5">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span
                      className={`hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-[transform,colors] duration-150 sm:flex ${
                        localSettings.speedBonus
                          ? isStreamerMode
                            ? 'scale-100 border-[#9146FF]/40 bg-[#9146FF]/15 text-[#C49BFF]'
                            : 'scale-100 border-amber-400/35 bg-amber-400/12 text-amber-300'
                          : 'scale-95 border-white/10 bg-white/[0.03] text-slate-500'
                      }`}
                    >
                      <Gauge className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-white">Option vitesse</p>
                      <p className="text-xs text-slate-400">
                        7 à 10 pts selon la difficulté + jusqu’à +3 pts de rapidité (et bonus de série)
                      </p>
                    </div>
                  </div>
                  <ToggleSwitch
                    checked={localSettings.speedBonus}
                    disabled={!isHost}
                    accent={isStreamerMode ? 'purple' : 'amber'}
                    onToggle={() => onQueueUpdate({ speedBonus: !localSettings.speedBonus })}
                  />
                </div>

                {/* Passage à la question suivante */}
                <div className="flex flex-col gap-2.5 px-3.5 py-3.5 transition-colors hover:bg-white/[0.015] sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-5">
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={`hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg border sm:flex ${
                        isStreamerMode
                          ? 'border-[#9146FF]/25 bg-[#9146FF]/10 text-[#C49BFF]'
                          : 'border-white/10 bg-white/[0.04] text-amber-300'
                      }`}
                    >
                      <SkipForward className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-sm font-bold text-white">Passage à la question suivante</p>
                      <p className="text-xs text-slate-400">
                        {localSettings.advanceMode === 'auto'
                          ? 'Auto : 5 sec après la révélation'
                          : 'Manuel : l’hôte passe à la suivante quand il veut'}
                      </p>
                    </div>
                  </div>
                  <div
                    className={`relative grid w-full grid-cols-2 gap-1 rounded-xl border p-1 sm:w-auto sm:min-w-[220px] ${
                      isStreamerMode
                        ? 'border-[#9146FF]/25 bg-[#171326]'
                        : 'border-white/10 bg-[#070A12]'
                    }`}
                  >
                    {(
                      [
                        { id: 'auto', label: 'Automatique' },
                        { id: 'manual', label: 'Manuel' },
                      ] as const
                    ).map((opt) => {
                      const active = localSettings.advanceMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={!isHost}
                          onClick={() => onQueueUpdate({ advanceMode: opt.id })}
                          className={`relative z-10 min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap active:scale-95 sm:min-h-0 ${
                            active
                              ? isStreamerMode
                                ? 'text-white'
                                : 'text-slate-950'
                              : 'text-slate-300 hover:text-white'
                          } ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
                        >
                          {active && (
                            <motion.span
                              layoutId="rules-advance-bg"
                              transition={
                                prefersReducedMotion
                                  ? { duration: 0 }
                                  : { type: 'spring', stiffness: 480, damping: 34 }
                              }
                              className={`absolute inset-0 -z-10 rounded-lg ${
                                isStreamerMode ? 'bg-[#9146FF]' : 'bg-amber-400'
                              }`}
                            />
                          )}
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Option streamer : masquer choix */}
                {isStreamerMode && (
                  <div className="flex items-center justify-between gap-3 px-3.5 py-3.5 transition-colors hover:bg-white/[0.015] sm:px-5">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <span className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#9146FF]/25 bg-[#9146FF]/10 text-[#C49BFF] sm:flex">
                        <EyeOff className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold text-[#EFEFF1]">
                          Masquer mon choix pendant le chrono
                        </p>
                        <p className="text-xs text-[#ADADB8]">
                          Empêche le chat de voir votre réponse à l’écran avant la révélation
                        </p>
                      </div>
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
                <div className="flex flex-col gap-2.5 px-3.5 py-3.5 transition-colors hover:bg-white/[0.015] sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-5">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span
                      className={`hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg border sm:flex ${
                        isStreamerMode
                          ? 'border-[#9146FF]/25 bg-[#9146FF]/10 text-[#C49BFF]'
                          : 'border-white/10 bg-white/[0.04] text-amber-300'
                      }`}
                    >
                      <SpellCheck className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-white">Correction des réponses libres</p>
                      <p className="text-xs text-slate-400">
                        {TOLERANCE_INFO[localSettings.freeTextTolerance].description}
                      </p>
                    </div>
                  </div>
                  <div
                    className={`relative grid w-full grid-cols-3 gap-1 rounded-xl border p-1 sm:w-auto sm:min-w-[260px] ${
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
                          className={`relative z-10 min-h-[38px] rounded-lg px-2.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap active:scale-95 sm:min-h-0 ${
                            active
                              ? isStreamerMode
                                ? 'text-white'
                                : 'text-slate-950'
                              : 'text-slate-300 hover:text-white'
                          } ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
                        >
                          {active && (
                            <motion.span
                              layoutId="rules-tolerance-bg"
                              transition={
                                prefersReducedMotion
                                  ? { duration: 0 }
                                  : { type: 'spring', stiffness: 480, damping: 34 }
                              }
                              className={`absolute inset-0 -z-10 rounded-lg ${
                                isStreamerMode ? 'bg-[#9146FF]' : 'bg-amber-400'
                              }`}
                            />
                          )}
                          {TOLERANCE_INFO[mode].label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </motion.div>
          )}
      </section>

      {/* Mode Ravus (Kinetic Animated Switch) */}
      {!editingBlindtestV2 && !editingOrderMusic && (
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
                className={`relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border transition-colors ${
                  ravusEnabled
                    ? isStreamerMode
                      ? 'border-[#9146FF]/60 bg-[#9146FF]/20'
                      : 'border-amber-400/50 bg-amber-400/15'
                    : isStreamerMode
                      ? 'border-[#9146FF]/25 bg-[#0F0D18]'
                      : 'border-white/12 bg-[#080B14]/80'
                }`}
              >
                <img
                  src="/assets/aistudio/ravus_bw_compact.webp"
                  alt=""
                  referrerPolicy="no-referrer"
                  aria-hidden="true"
                  className={`h-full w-full object-cover object-top grayscale contrast-125 select-none transition-opacity duration-200 ${
                    ravusEnabled ? 'opacity-65' : 'opacity-100'
                  }`}
                />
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
                  Enlève les questions déjà vues en live par Ravus.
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
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2 text-xs font-bold text-slate-200 hover:bg-white/10 transition-colors whitespace-nowrap cursor-pointer sm:min-h-[40px] sm:w-auto"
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
              isStreamerMode
                ? 'launch-btn-twitch focus-visible:outline-[#C49BFF]'
                : 'launch-btn-amber focus-visible:outline-amber-300'
            } inline-flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-lg px-5 py-2.5 text-sm font-bold tracking-tight focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer sm:w-auto`}
          >
            <Play className="h-4 w-4 shrink-0 fill-current" />
            <span>{starting ? 'Lancement...' : 'Lancer la partie'}</span>
            {!starting && (
              <>
                <span
                  aria-hidden="true"
                  className={`h-4 w-px ${
                    isStreamerMode ? 'bg-white/25' : 'bg-slate-950/20'
                  }`}
                />
                <span className="font-mono text-xs font-extrabold tabular-nums">
                  {loadedQuestionCount} {loadedQuestionCount > 1 ? 'questions' : 'question'}
                </span>
              </>
            )}
          </button>
        )}
      </div>
    </motion.div>
  );
}
