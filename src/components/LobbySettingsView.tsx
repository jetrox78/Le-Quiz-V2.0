import {
  ArrowLeft,
  ArrowRight,
  CheckCheck,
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
  RotateCcw,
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

const CATEGORY_DISPLAY_LABELS: Record<string, string> = {
  [BLINDTEST_V2_CAT]: 'Blindtest V2',
  [HISTORY_ORDER_CATEGORY]: 'Histoire',
  [ORDER_MUSIC_CATEGORY]: 'Musique',
  [ORDER_GENERAL_CATEGORY]: 'Pays & Villes',
  [ORDER_MOVIE_CATEGORY]: 'Films',
  [COUNTRY_SHAPE_CATEGORY]: 'Devine le pays',
  [FOOTBALL_CLUBS_CATEGORY]: 'Qui suis-je ?',
  [FUT_CARD_CATEGORY]: 'Carte FUT',
  'Twitch / Youtube': 'Twitch / YouTube',
};

const CATEGORY_SUBTITLES: Record<string, string> = {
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
  [ORDER_GENERAL_CATEGORY]: 'Pays & villes · Pop. & superficie',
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

function getCategoryDisplayLabel(cat: string): string {
  return CATEGORY_DISPLAY_LABELS[cat] ?? cat;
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
      'Énigmes',
      'Sciences',
      MATH_CATEGORY,
      'Histoire',
      'Géographie',
      'Drapeaux',
    ],
  },
  {
    id: 'cine',
    label: 'Ciné & Séries',
    categories: [
      'Cinéma',
      'Séries',
      MOVIE_FRAMES_CATEGORY,
      SERIES_FRAMES_CATEGORY,
      ORDER_MOVIE_CATEGORY,
    ],
  },
  {
    id: 'music',
    label: '100% Musique',
    categories: ['Musique', 'Blindtest', BLINDTEST_V2_CAT, ORDER_MUSIC_CATEGORY],
  },
  {
    id: 'ranking',
    label: 'Range dans l\'ordre',
    categories: [
      HISTORY_ORDER_CATEGORY,
      ORDER_GENERAL_CATEGORY,
      ORDER_MOVIE_CATEGORY,
      ORDER_MUSIC_CATEGORY,
    ],
  },
];

interface SectionAccent {
  color: string;
  checkBg: string;
  iconBg: string;
  headerBg: string;
  panelBorder: string;
  textClass: string;
  configBtnClass: string;
}

const DEFAULT_SECTION_ACCENT: SectionAccent = {
  color: '#94A3B8',
  checkBg: '#64748B',
  iconBg: 'rgba(148, 163, 184, 0.12)',
  headerBg: 'rgba(148, 163, 184, 0.045)',
  panelBorder: 'rgba(255, 255, 255, 0.08)',
  textClass: 'text-slate-300',
  configBtnClass: 'bg-white/[0.08] text-slate-200 hover:bg-white/[0.14] hover:text-white',
};

const SECTION_ACCENTS: Record<string, SectionAccent> = {
  'Culture & Savoir': {
    color: '#7C93F0',
    checkBg: '#6178DA',
    iconBg: 'rgba(124, 147, 240, 0.14)',
    headerBg: 'rgba(124, 147, 240, 0.06)',
    panelBorder: 'rgba(124, 147, 240, 0.18)',
    textClass: 'text-[#AEBDF7]',
    configBtnClass: 'bg-[#7C93F0]/15 text-[#C7D2FB] hover:bg-[#7C93F0]/25 hover:text-white',
  },
  'Géographie & Monde': {
    color: '#46B6C9',
    checkBg: '#3298AA',
    iconBg: 'rgba(70, 182, 201, 0.14)',
    headerBg: 'rgba(70, 182, 201, 0.055)',
    panelBorder: 'rgba(70, 182, 201, 0.18)',
    textClass: 'text-[#8CD6E3]',
    configBtnClass: 'bg-[#46B6C9]/15 text-[#B4E5EE] hover:bg-[#46B6C9]/25 hover:text-white',
  },
  'Cinéma & Séries': {
    color: '#DF7487',
    checkBg: '#C45B6E',
    iconBg: 'rgba(223, 116, 135, 0.14)',
    headerBg: 'rgba(223, 116, 135, 0.06)',
    panelBorder: 'rgba(223, 116, 135, 0.18)',
    textClass: 'text-[#EFA9B6]',
    configBtnClass: 'bg-[#DF7487]/15 text-[#F6CBD3] hover:bg-[#DF7487]/25 hover:text-white',
  },
  Musique: {
    color: '#A580E6',
    checkBg: '#8B65CE',
    iconBg: 'rgba(165, 128, 230, 0.15)',
    headerBg: 'rgba(165, 128, 230, 0.065)',
    panelBorder: 'rgba(165, 128, 230, 0.2)',
    textClass: 'text-[#CDB6F4]',
    configBtnClass: 'bg-[#A580E6]/18 text-[#DDD0F8] hover:bg-[#A580E6]/28 hover:text-white',
  },
  "Range dans l'ordre": {
    color: '#DFA946',
    checkBg: '#C89232',
    iconBg: 'rgba(223, 169, 70, 0.14)',
    headerBg: 'rgba(223, 169, 70, 0.06)',
    panelBorder: 'rgba(223, 169, 70, 0.2)',
    textClass: 'text-[#ECCB87]',
    configBtnClass: 'bg-[#DFA946]/18 text-[#F2DCAB] hover:bg-[#DFA946]/28 hover:text-white',
  },
  'Sport & Football': {
    color: '#46B787',
    checkBg: '#329A6E',
    iconBg: 'rgba(70, 183, 135, 0.14)',
    headerBg: 'rgba(70, 183, 135, 0.055)',
    panelBorder: 'rgba(70, 183, 135, 0.18)',
    textClass: 'text-[#8CDAB8]',
    configBtnClass: 'bg-[#46B787]/15 text-[#B4E8D2] hover:bg-[#46B787]/25 hover:text-white',
  },
  'Web & Gaming': {
    color: '#62A3E3',
    checkBg: '#4A8AC9',
    iconBg: 'rgba(98, 163, 227, 0.14)',
    headerBg: 'rgba(98, 163, 227, 0.06)',
    panelBorder: 'rgba(98, 163, 227, 0.18)',
    textClass: 'text-[#A2CAF2]',
    configBtnClass: 'bg-[#62A3E3]/15 text-[#C6DDF7] hover:bg-[#62A3E3]/25 hover:text-white',
  },
  'Nature & Cuisine': {
    color: '#DC8D59',
    checkBg: '#C27441',
    iconBg: 'rgba(220, 141, 89, 0.14)',
    headerBg: 'rgba(220, 141, 89, 0.06)',
    panelBorder: 'rgba(220, 141, 89, 0.18)',
    textClass: 'text-[#EEB996]',
    configBtnClass: 'bg-[#DC8D59]/15 text-[#F4D1BA] hover:bg-[#DC8D59]/25 hover:text-white',
  },
};

function getSectionAccent(groupId: string): SectionAccent {
  return SECTION_ACCENTS[groupId] ?? DEFAULT_SECTION_ACCENT;
}

const SHORT_MODE_HINTS: Record<string, string> = {
  [MAP_COUNTRY_CATEGORY]: 'Carte',
  [MAP_FRANCE_CATEGORY]: 'Carte',
  [COUNTRY_SHAPE_CATEGORY]: 'Silhouette',
  [GUESS_LANGUAGE_CATEGORY]: 'Audio',
  [MOVIE_FRAMES_CATEGORY]: '5 images',
  [SERIES_FRAMES_CATEGORY]: '5 images',
  Blindtest: 'Audio',
  [HISTORY_ORDER_CATEGORY]: 'Frise',
  [ORDER_GENERAL_CATEGORY]: 'Pop./km²',
  [ORDER_MOVIE_CATEGORY]: 'Letterboxd',
  [FOOTBALL_CLUBS_CATEGORY]: 'Clubs',
  [FUT_CARD_CATEGORY]: 'FC 27',
  [GUESS_SCORE_CATEGORY]: 'Score',
};

function CategoryCheckbox({
  checked,
  colorHex,
}: {
  checked: boolean;
  colorHex: string;
}) {
  return (
    <span
      aria-hidden="true"
      style={
        checked
          ? { backgroundColor: colorHex, borderColor: colorHex }
          : undefined
      }
      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border transition-[background-color,border-color,transform] duration-150 ${
        checked
          ? 'scale-100 text-[#0B0E16]'
          : 'scale-95 border-white/[0.16] bg-white/[0.02] text-transparent group-hover/row:border-white/35'
      }`}
    >
      <svg
        viewBox="0 0 12 12"
        className={`h-3 w-3 transition-opacity duration-150 ${
          checked ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <path
          d="M 2.3 6.2 L 4.8 8.7 L 9.7 3.4"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.35"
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

  // Filter categories cleanly across the balanced theme sections
  const visibleGroups = useMemo(() => {
    const result: Array<ThemeGroup & { visibleCategories: string[] }> = [];
    for (const g of allGroups) {
      const visibleCategories = g.categories.filter((cat) => {
        if (onlyActiveFilter && !selectedSet.has(cat)) return false;
        if (!normalizedSearch) return true;
        const displayLabel = getCategoryDisplayLabel(cat);
        const subtitle = CATEGORY_SUBTITLES[cat] ?? '';
        return (
          cat.toLowerCase().includes(normalizedSearch) ||
          displayLabel.toLowerCase().includes(normalizedSearch) ||
          subtitle.toLowerCase().includes(normalizedSearch) ||
          g.label.toLowerCase().includes(normalizedSearch)
        );
      });
      if (visibleCategories.length > 0) {
        result.push({ ...g, visibleCategories });
      }
    }
    return result;
  }, [allGroups, onlyActiveFilter, normalizedSearch, selectedSet]);

  const btAnswerLabel =
    btAnswerMode === 'qcm' ? 'QCM' : btAnswerMode === 'free' ? 'Libre' : 'Mix';
  const btTargetLabel =
    btGuessTarget === 'title' ? 'Titre' : btGuessTarget === 'artist' ? 'Artiste' : 'Mix';

  const renderCategoryRow = (cat: string, accent: SectionAccent) => {
    const isDisabledForMode = isCatDisabledInMode(cat);
    const enabled = !isDisabledForMode && selectedSet.has(cat);
    const count = getCategoryDisplayCount(cat);
    const isBlindtestV2 = cat === BLINDTEST_V2_CAT;
    const isOrderMusic = cat === ORDER_MUSIC_CATEGORY;
    const hasConfigButton = (isBlindtestV2 || isOrderMusic) && !room.useCustomBankOnly;
    const isBeta = isBetaCategory(cat);
    const displayLabel = getCategoryDisplayLabel(cat);

    const inlineHint = isDisabledForMode
      ? 'Normal'
      : isBlindtestV2
        ? `${selectedGenres.size}/${BLINDTEST_V2_GENRES.length}`
        : isOrderMusic
          ? `${selectedOrderGenres.size}/${BLINDTEST_V2_GENRES.length}`
          : (SHORT_MODE_HINTS[cat] ?? null);

    const fullSubtitle = isDisabledForMode
      ? 'Mode Normal uniquement'
      : isBlindtestV2
        ? `${selectedGenres.size}/${BLINDTEST_V2_GENRES.length} genres · ${btAnswerLabel}/${btTargetLabel}`
        : isOrderMusic
          ? `${selectedOrderGenres.size}/${BLINDTEST_V2_GENRES.length} genres · Musique`
          : (CATEGORY_SUBTITLES[cat] ?? 'Questions variées');

    const tooltip = isDisabledForMode
      ? 'Mode Normal uniquement'
      : `${fullSubtitle}${isBeta ? ' · Bêta' : ''} · ${count} question${count > 1 ? 's' : ''}`;

    const isAvatarIcon = cat === 'RAVUS' || cat === 'Meme';

    return (
      <div
        key={cat}
        role="switch"
        tabIndex={isHost && !isDisabledForMode ? 0 : -1}
        aria-checked={enabled}
        aria-disabled={!isHost || isDisabledForMode}
        title={tooltip}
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
        className={`group/row flex min-h-[48px] items-center gap-3 px-3.5 py-2 text-left transition-[background-color,transform] duration-150 focus-visible:bg-white/[0.06] focus-visible:outline-none ${
          isDisabledForMode
            ? 'opacity-35 cursor-not-allowed'
            : enabled
              ? 'hover:bg-white/[0.04]'
              : 'hover:bg-white/[0.028]'
        } ${isHost && !isDisabledForMode ? 'cursor-pointer active:scale-[0.992]' : ''}`}
      >
        <span
          aria-hidden="true"
          style={enabled ? { backgroundColor: accent.iconBg } : undefined}
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-[background-color,opacity,filter,transform] duration-150 ${
            isAvatarIcon ? 'overflow-hidden' : ''
          } ${
            enabled
              ? 'opacity-100 group-hover/row:scale-[1.04]'
              : 'bg-white/[0.03] opacity-30 grayscale group-hover/row:opacity-70 group-hover/row:grayscale-0'
          }`}
        >
          <CategoryIllustration
            category={cat}
            className={isAvatarIcon ? 'h-full w-full' : 'h-[21px] w-[21px]'}
          />
        </span>

        <div className="flex min-w-0 flex-1 items-baseline gap-1.5">
          <span
            className={`truncate font-display text-[13.5px] font-semibold leading-snug tracking-tight transition-colors duration-150 ${
              enabled
                ? 'text-slate-50 group-hover/row:text-white'
                : 'text-slate-500 group-hover/row:text-slate-200'
            }`}
          >
            {displayLabel}
          </span>
          {inlineHint && (
            <span
              className={`shrink-0 text-[10.5px] font-medium leading-none transition-colors duration-150 ${
                enabled ? 'text-slate-400/75' : 'text-slate-600'
              }`}
            >
              {inlineHint}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          {hasConfigButton && (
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
              aria-label={`Régler ${displayLabel}`}
              title={`Configurer les genres de ${displayLabel}`}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                enabled
                  ? accent.configBtnClass
                  : 'bg-white/[0.04] text-slate-500 hover:bg-white/[0.1] hover:text-slate-200'
              }`}
            >
              <SlidersHorizontal className="h-3 w-3 shrink-0" />
              <span>Régler</span>
            </button>
          )}

          <span
            className={`min-w-[26px] text-right font-mono text-[11px] font-medium tabular-nums transition-colors duration-150 ${
              enabled
                ? 'text-slate-400/90 group-hover/row:text-slate-200'
                : 'text-slate-700 group-hover/row:text-slate-500'
            }`}
          >
            {count}
          </span>

          <CategoryCheckbox checked={enabled} colorHex={accent.checkBg} />
        </div>
      </div>
    );
  };

  const renderThemeSection = (
    group: ThemeGroup & { visibleCategories: string[] },
  ) => {
    const accent = getSectionAccent(group.id);
    const eligible = group.categories.filter((c) => !isCatDisabledInMode(c));
    const selectedInGroup = eligible.filter((c) => selectedSet.has(c)).length;
    const allInGroup = eligible.length > 0 && selectedInGroup === eligible.length;
    const noneInGroup = selectedInGroup === 0;
    const isSoloGroup = allInGroup && selectedSet.size === eligible.length;
    const fillRatio =
      eligible.length > 0 ? Math.round((selectedInGroup / eligible.length) * 100) : 0;

    return (
      <section
        key={group.id}
        style={{
          borderColor: noneInGroup ? 'rgba(255, 255, 255, 0.06)' : accent.panelBorder,
        }}
        className="group/sec overflow-hidden rounded-2xl border bg-[#10141F]/90 transition-colors duration-200"
      >
        {/* Integrated Theme Header */}
        <div
          style={{
            backgroundColor: noneInGroup ? 'rgba(255, 255, 255, 0.015)' : accent.headerBg,
          }}
          className="relative flex items-center justify-between gap-2 border-b border-white/[0.05] px-3.5 py-2.5 transition-colors duration-200"
        >
          <div className="flex min-w-0 items-center gap-2">
            <span
              aria-hidden="true"
              style={{ backgroundColor: noneInGroup ? '#334155' : accent.color }}
              className="h-3.5 w-1 shrink-0 rounded-full transition-colors duration-200"
            />
            <h2 className="truncate font-display text-[13.5px] font-bold tracking-tight text-white">
              {group.label}
            </h2>
            <span
              className={`shrink-0 font-mono text-[10.5px] font-semibold tabular-nums transition-colors duration-150 ${
                noneInGroup
                  ? 'text-slate-600'
                  : allInGroup
                    ? accent.textClass
                    : 'text-slate-400'
              }`}
            >
              {selectedInGroup}/{eligible.length}
            </span>
          </div>

          {isHost && eligible.length > 0 && (
            <div className="flex shrink-0 items-center gap-2 text-[11px] opacity-65 transition-opacity duration-150 group-hover/sec:opacity-100">
              <button
                type="button"
                disabled={isSoloGroup}
                onClick={() => focusThemeGroup(group.categories)}
                title={`Jouer uniquement ${group.label}`}
                className={`font-medium transition-colors whitespace-nowrap ${
                  isSoloGroup
                    ? `${accent.textClass} cursor-default`
                    : 'text-slate-400 hover:text-white cursor-pointer'
                }`}
              >
                Uniquement
              </button>
              <span aria-hidden="true" className="text-white/15">·</span>
              <button
                type="button"
                onClick={() => toggleThemeGroup(group.categories)}
                className={`font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  allInGroup
                    ? 'text-slate-400 hover:text-rose-200'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {allInGroup ? 'Rien' : 'Tout'}
              </button>
            </div>
          )}

          {/* Razor-thin live completion fill along the header base */}
          <span
            aria-hidden="true"
            style={{
              width: `${fillRatio}%`,
              backgroundColor: accent.color,
            }}
            className="pointer-events-none absolute bottom-0 left-0 h-[1.5px] opacity-70 transition-[width] duration-200 ease-out"
          />
        </div>

        <div className="divide-y divide-white/[0.045]">
          {group.visibleCategories.map((cat) => renderCategoryRow(cat, accent))}
        </div>
      </section>
    );
  };

  const useBalancedColumns = !normalizedSearch && !onlyActiveFilter;
  const visibleGroupById = useMemo(
    () => new Map(visibleGroups.map((g) => [g.id, g])),
    [visibleGroups],
  );
  const balancedColumnIds: string[][] = [
    ['Culture & Savoir', 'Musique', 'Nature & Cuisine'],
    ['Géographie & Monde', 'Sport & Football'],
    ['Cinéma & Séries', "Range dans l'ordre", 'Web & Gaming'],
  ];
  const assignedColumnIds = new Set(balancedColumnIds.flat());
  const extraVisibleGroups = visibleGroups.filter((g) => !assignedColumnIds.has(g.id));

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
                transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                className="space-y-6"
              >
                {/* Clean Control Bar */}
                <div className="space-y-3">
                  <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex flex-1 flex-wrap items-center gap-2">
                      <div className="relative min-w-[190px] flex-1 sm:max-w-[250px]">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={categorySearch}
                          onChange={(e) => setCategorySearch(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Escape' && categorySearch) {
                              e.stopPropagation();
                              setCategorySearch('');
                            }
                          }}
                          placeholder="Rechercher une catégorie..."
                          aria-label="Rechercher une catégorie"
                          className="h-9 w-full rounded-lg border border-white/[0.1] bg-[#0D1017] pl-9 pr-8 text-xs text-white placeholder:text-slate-500 transition-colors focus:border-white/30 focus:outline-none"
                        />
                        {categorySearch && (
                          <button
                            type="button"
                            onClick={() => setCategorySearch('')}
                            aria-label="Effacer la recherche"
                            className="absolute right-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:bg-white/[0.06] hover:text-white cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      {/* Segmented Difficulty */}
                      <div
                        role="group"
                        aria-label="Difficulté"
                        className="inline-flex h-9 items-center gap-0.5 rounded-lg border border-white/[0.09] bg-[#0D1017] p-0.5"
                      >
                        {ALL_DIFFICULTIES.map((diff) => {
                          const meta = DIFFICULTY_META[diff];
                          const active = selectedDiffs.has(diff);
                          return (
                            <button
                              key={diff}
                              type="button"
                              disabled={!isHost}
                              onClick={() => toggleDifficulty(diff)}
                              aria-pressed={active}
                              title={`${room.difficultyCounts?.[diff] ?? 0} questions ${meta.label.toLowerCase()}s`}
                              className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                                active
                                  ? 'bg-white/[0.11] text-white'
                                  : 'text-slate-500 hover:bg-white/[0.04] hover:text-slate-300'
                              } ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
                            >
                              <span
                                aria-hidden="true"
                                className={`h-1.5 w-1.5 rounded-full ${meta.dotClass} ${
                                  active ? 'opacity-90' : 'opacity-20'
                                }`}
                              />
                              <span>{meta.label}</span>
                            </button>
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        onClick={() => setOnlyActiveFilter((prev) => !prev)}
                        aria-pressed={onlyActiveFilter}
                        className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          onlyActiveFilter
                            ? 'border-white/25 bg-white/[0.12] text-white'
                            : 'border-white/[0.09] bg-[#0D1017] text-slate-400 hover:border-white/20 hover:text-white'
                        }`}
                      >
                        <span>Actives</span>
                        <span className="font-mono text-[11px] tabular-nums opacity-75">
                          {selectedSet.size}
                        </span>
                      </button>
                    </div>

                    {/* Right Bulk Actions */}
                    {isHost && (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            onQueueUpdate({ selectedCategories: allEligibleCategories })
                          }
                          disabled={selectedSet.size === allEligibleCategories.length}
                          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.14] bg-white/[0.06] px-3 text-xs font-semibold text-slate-100 transition-colors hover:border-white/28 hover:bg-white/[0.12] disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer whitespace-nowrap"
                        >
                          <CheckCheck className="h-3.5 w-3.5 shrink-0" />
                          <span>Tout cocher</span>
                        </button>
                        <button
                          type="button"
                          disabled={selectedSet.size === 0}
                          onClick={deactivateAllCategories}
                          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-rose-400/50 bg-rose-500/18 px-3.5 text-xs font-semibold text-rose-100 transition-colors hover:border-rose-300/75 hover:bg-rose-500/30 hover:text-white disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer whitespace-nowrap"
                        >
                          <X className="h-3.5 w-3.5 shrink-0" />
                          <span>Tout décocher</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Quick Presets Line */}
                  {isHost && (
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 text-xs">
                      <span className="shrink-0 pr-1 text-[11.5px] font-medium text-slate-500">
                        Sélections :
                      </span>
                      {QUICK_PRESETS.filter((p) => p.id !== 'all').map((preset) => {
                        const isActive = activePresetId === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              applyPreset(preset);
                              setOnlyActiveFilter(false);
                            }}
                            className={`shrink-0 rounded-lg border px-2.5 py-1 text-[11.5px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                              isActive
                                ? 'border-white/25 bg-white/[0.11] text-white'
                                : 'border-transparent bg-white/[0.03] text-slate-400 hover:bg-white/[0.07] hover:text-slate-100'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Balanced 3-Column Grouped Theme Lists */}
                {visibleGroups.length === 0 ? (
                  <div className="rounded-xl border border-white/[0.07] bg-[#10131A] py-14 px-4 text-center">
                    <p className="font-display text-base font-bold text-white">
                      {onlyActiveFilter && selectedSet.size === 0
                        ? 'Aucune catégorie active'
                        : `Aucune catégorie trouvée pour « ${categorySearch} »`}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {onlyActiveFilter && selectedSet.size === 0
                        ? 'Choisissez des thèmes ci-dessous ou réactivez toutes les catégories.'
                        : 'Essayez un autre mot-clé ou affichez toutes les catégories.'}
                    </p>
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setCategorySearch('');
                          setOnlyActiveFilter(false);
                        }}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.06] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-white/[0.12] cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Tout afficher</span>
                      </button>
                      {isHost && onlyActiveFilter && selectedSet.size === 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            onQueueUpdate({ selectedCategories: allEligibleCategories });
                            setOnlyActiveFilter(false);
                          }}
                          className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold text-slate-950 transition-colors cursor-pointer ${
                            isStreamerMode
                              ? 'bg-[#9146FF] text-white hover:bg-[#8238F2]'
                              : 'bg-amber-400 hover:bg-amber-300'
                          }`}
                        >
                          <CheckCheck className="h-3.5 w-3.5" />
                          <span>Tout activer</span>
                        </button>
                      )}
                    </div>
                  </div>
                ) : useBalancedColumns ? (
                  <div className="space-y-6">
                    <div className="grid grid-cols-1 gap-x-6 gap-y-6 md:grid-cols-2 lg:grid-cols-3">
                      {balancedColumnIds.map((colIds, colIndex) => (
                        <div key={`col-${colIndex}`} className="space-y-6">
                          {colIds.map((id) => {
                            const group = visibleGroupById.get(id);
                            return group ? renderThemeSection(group) : null;
                          })}
                        </div>
                      ))}
                    </div>

                    {extraVisibleGroups.length > 0 && (
                      <div className="grid grid-cols-1 gap-x-6 gap-y-6 md:grid-cols-2 lg:grid-cols-3">
                        {extraVisibleGroups.map((group) => renderThemeSection(group))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-x-6 gap-y-6 md:grid-cols-2 lg:grid-cols-3">
                    {visibleGroups.map((group) => renderThemeSection(group))}
                  </div>
                )}

                {/* Quiet Footer Summary */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-4 text-xs text-slate-400">
                  <p className="tabular-nums">
                    <span className="font-semibold text-white">{selectedSet.size}</span>
                    /{totalKnownCategories} catégories actives
                    <span aria-hidden="true" className="mx-1.5 text-slate-600">·</span>
                    <span
                      className={`font-semibold ${
                        liveAvailableCount === 0
                          ? 'text-rose-300'
                          : 'text-slate-200'
                      }`}
                    >
                      {liveAvailableCount} questions
                    </span>{' '}
                    dans le tirage
                  </p>

                  <button
                    type="button"
                    onClick={() => switchTab('rules')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-white/25 hover:bg-white/[0.08] hover:text-white cursor-pointer whitespace-nowrap"
                  >
                    <span>Paramètres de la partie</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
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
