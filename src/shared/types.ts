export type AnswerMode = 'qcm' | 'free' | 'order' | 'map';
export type MediaType = 'none' | 'image' | 'audio' | 'video';
export type AdvanceMode = 'auto' | 'manual';
export type FreeTextTolerance = 'strict' | 'normal' | 'permissive';
export type QuestionDifficulty = 'facile' | 'moyen' | 'difficile';
export type RoomPhase = 'LOBBY' | 'COUNTDOWN' | 'QUESTION' | 'REVEAL' | 'FINISHED';
export type RoomMode = 'normal' | 'streamer';

export const ALL_DIFFICULTIES: QuestionDifficulty[] = ['facile', 'moyen', 'difficile'];

export interface TwitchUser {
  id: string;
  login: string;
  displayName: string;
  profileImageUrl: string;
}

export interface TwitchAuthStatus {
  configured: boolean;
  connected: boolean;
  user: TwitchUser | null;
}

export interface ThemeGroup {
  id: string;
  label: string;
  categories: string[];
}

export const ORDER_MUSIC_CATEGORY = "Range dans l'ordre (Musique) (Bêta)";
export const ORDER_GENERAL_CATEGORY = "Range dans l'ordre";
export const HISTORY_ORDER_CATEGORY = "Replace l'Histoire";
export const GUESS_LANGUAGE_CATEGORY = 'Devine la langue';
export const MATH_CATEGORY = 'Mathématiques';
export const MAP_COUNTRY_CATEGORY = 'Carte du monde';
export const MAP_FRANCE_CATEGORY = 'Villes de France';
export const COUNTRY_SHAPE_CATEGORY = 'Devine le pays (forme)';
export const FOOTBALL_CLUBS_CATEGORY = 'Qui suis-je ? (Foot)';
export const FUT_CARD_CATEGORY = 'Carte FUT (FC 27)';
export const GUESS_SCORE_CATEGORY = 'Devine le score';
export const MOVIE_FRAMES_CATEGORY = 'Devine le film';
export const SERIES_FRAMES_CATEGORY = 'Devine la série';
export const ORDER_MOVIE_CATEGORY = "Range dans l'ordre (Film)";

export type MovieOrderTheme = 'horror' | 'scifi' | 'animation' | 'action' | 'comedy' | 'classic';

export function isMovieFramesQuestion(
  q:
    | { category?: string; movieFrameId?: string; movieFrameClues?: MovieFrameClues }
    | null
    | undefined,
): boolean {
  if (!q) return false;
  if (q.category === MOVIE_FRAMES_CATEGORY || q.category === SERIES_FRAMES_CATEGORY) return true;
  if (typeof q.movieFrameId === 'string' && q.movieFrameId.length > 0) return true;
  return Boolean(q.movieFrameClues);
}

export function isSeriesFramesQuestion(
  q:
    | {
        category?: string;
        movieFrameId?: string;
        movieFrameClues?: MovieFrameClues;
        movieFrameReveal?: MovieFrameReveal;
      }
    | null
    | undefined,
): boolean {
  if (!q) return false;
  if (q.category === SERIES_FRAMES_CATEGORY) return true;
  if (typeof q.movieFrameId === 'string' && q.movieFrameId.startsWith('sf-')) return true;
  if (q.movieFrameClues?.mediaKind === 'series') return true;
  if (q.movieFrameReveal?.mediaKind === 'series') return true;
  return false;
}

export function isFutCardQuestion(
  q:
    | { category?: string; futPlayerId?: number; futCardClues?: FutCardClues }
    | null
    | undefined,
): boolean {
  if (!q) return false;
  if (q.category === FUT_CARD_CATEGORY) return true;
  if (typeof q.futPlayerId === 'number' && q.futPlayerId > 0) return true;
  return Boolean(q.futCardClues);
}

export function isGuessScoreQuestion(
  q:
    | { category?: string; guessScoreId?: string; guessScoreMatch?: GuessScoreMatch }
    | null
    | undefined,
): boolean {
  if (!q) return false;
  if (q.category === GUESS_SCORE_CATEGORY) return true;
  if (typeof q.guessScoreId === 'string' && q.guessScoreId.length > 0) return true;
  return Boolean(q.guessScoreMatch);
}

export function isFootballClubsQuestion(prompt: string): boolean {
  const normalized = prompt
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

  if (!normalized) return false;

  if (
    /\bclubs?\s+(dans\s+lesquels?|ou)\s+(j'ai|il\s+a|elle\s+a|on\s+a)\s+(joue|evolue|ete|passe)\b/.test(
      normalized,
    )
  ) {
    return true;
  }

  if (
    /\bvoici\s+(les\s+|mes\s+|ses\s+)?(anciens\s+)?(clubs?|equipes?|maillots?)\b/.test(normalized) &&
    /\b(qui\s+suis[-\s]?je|qui\s+est[-\s]?ce|quel\s+joueur|joue|evolue|carriere|parcours)\b/.test(
      normalized,
    )
  ) {
    return true;
  }

  if (
    /\b(parcours|carriere)\s+(en\s+)?clubs?\b/.test(normalized) &&
    /\b(qui\s+suis[-\s]?je|qui\s+est[-\s]?ce|quel\s+joueur)\b/.test(normalized)
  ) {
    return true;
  }

  if (
    /\bj'ai\s+(joue|evolue|porte\s+les?\s+maillots?)\b/.test(normalized) &&
    /\bclubs?\b/.test(normalized) &&
    /\bqui\s+suis[-\s]?je\b/.test(normalized)
  ) {
    return true;
  }

  return false;
}

export function isGeographyCountryShapeQuestion(
  prompt: string,
  hasMedia: boolean,
): boolean {
  const normalized = prompt
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

  if (!normalized) return false;

  // Never catch flags, capitals, monuments, food, or other non-shape geography questions
  if (
    /\b(drapeau|embleme|armoirie|capitale|monument|fleuve|riviere|montagne|volcan|lac|ocean|mer|desert|plat|specialite|hymne|monnaie|devise|langue|population|habitant|president|roi|ville|pont|tour|palais|temple|statue|cuisine|equipe|maillot)\b/.test(
      normalized,
    )
  ) {
    return false;
  }

  const mentionsCountry = /\b(pays|etat|territoire)\b/.test(normalized);
  if (!mentionsCountry) return false;

  // Explicit shape / silhouette / outline cues
  if (/\b(silhouette|contour|contours|decoupe)\b/.test(normalized)) {
    return true;
  }

  if (
    /\b(cette|sa|la|par sa|a sa|d'apres (sa|la|cette)|a partir de (sa|la|cette)|grace a (sa|la|cette))\s+forme\b/.test(
      normalized,
    )
  ) {
    return true;
  }

  // Image-only "Quel est ce pays ?" / "À quel pays correspond cette carte/image ?"
  if (
    hasMedia &&
    (/\b(quel est ce pays|de quel pays s'agit|a quel pays correspond|reconnaiss?e?z? ce pays|devin(e|ez) (ce|le) pays|nommez? ce pays|trouvez? ce pays|identifiez? ce pays)\b/.test(
      normalized,
    ) &&
      !/\b(photo|paysage|lieu|endroit|rue|plage|ile|vue)\b/.test(normalized))
  ) {
    return true;
  }

  return false;
}

export const STREAMER_DISABLED_CATEGORIES = new Set<string>([
  MAP_COUNTRY_CATEGORY,
  MAP_FRANCE_CATEGORY,
]);

export const THEME_GROUPS: ThemeGroup[] = [
  {
    id: 'Culture & Savoir',
    label: 'Culture & Savoir',
    categories: [
      'Culture générale',
      'Énigmes',
      'Sciences',
      MATH_CATEGORY,
      'Histoire',
    ],
  },
  {
    id: 'Géographie & Monde',
    label: 'Géographie & Monde',
    categories: [
      'Géographie',
      'Drapeaux',
      MAP_COUNTRY_CATEGORY,
      MAP_FRANCE_CATEGORY,
      COUNTRY_SHAPE_CATEGORY,
      GUESS_LANGUAGE_CATEGORY,
    ],
  },
  {
    id: 'Cinéma & Séries',
    label: 'Cinéma & Séries',
    categories: [
      'Cinéma',
      'Séries',
      MOVIE_FRAMES_CATEGORY,
      SERIES_FRAMES_CATEGORY,
    ],
  },
  {
    id: 'Musique',
    label: 'Musique',
    categories: [
      'Musique',
      'Blindtest',
      'Blindtest V2 (Bêta)',
    ],
  },
  {
    id: 'Range dans l\'ordre',
    label: 'Range dans l\'ordre',
    categories: [
      HISTORY_ORDER_CATEGORY,
      ORDER_GENERAL_CATEGORY,
      ORDER_MOVIE_CATEGORY,
      ORDER_MUSIC_CATEGORY,
    ],
  },
  {
    id: 'Sport & Football',
    label: 'Sport & Football',
    categories: [
      'Sport',
      'Football',
      FOOTBALL_CLUBS_CATEGORY,
      FUT_CARD_CATEGORY,
      GUESS_SCORE_CATEGORY,
    ],
  },
  {
    id: 'Web & Gaming',
    label: 'Web & Gaming',
    categories: ['Jeux-Vidéos', 'Twitch / Youtube', 'Meme', 'RAVUS'],
  },
  {
    id: 'Nature & Cuisine',
    label: 'Nature & Cuisine',
    categories: ['Animaux', 'Cuisine'],
  },
];

export const CATEGORY_EMOJIS: Record<string, string> = {
  'Culture générale': '🧠',
  Sciences: '🔬',
  Histoire: '📜',
  [HISTORY_ORDER_CATEGORY]: '🖋️',
  Géographie: '🌍',
  [MAP_COUNTRY_CATEGORY]: '🗺️',
  [MAP_FRANCE_CATEGORY]: '📍',
  [COUNTRY_SHAPE_CATEGORY]: '🗾',
  [MATH_CATEGORY]: '📐',
  Cinéma: '🎬',
  [MOVIE_FRAMES_CATEGORY]: '🎞️',
  [ORDER_MOVIE_CATEGORY]: '🎟️',
  Séries: '📺',
  [SERIES_FRAMES_CATEGORY]: '📼',
  'Jeux-Vidéos': '🎮',
  Musique: '🎵',
  Blindtest: '🎧',
  'Blindtest V2 (Bêta)': '💿',
  [ORDER_MUSIC_CATEGORY]: '🎚️',
  Sport: '🏅',
  Football: '⚽',
  [FOOTBALL_CLUBS_CATEGORY]: '👕',
  [FUT_CARD_CATEGORY]: '🟨',
  [GUESS_SCORE_CATEGORY]: '🎯',
  Cuisine: '🍽️',
  Animaux: '🐾',
  Drapeaux: '🚩',
  [GUESS_LANGUAGE_CATEGORY]: '🗣️',
  [ORDER_GENERAL_CATEGORY]: '📊',
  RAVUS: '⚡',
  Meme: '😂',
  'Twitch / Youtube': '📲',
  Énigmes: '🧩',
};

export const BETA_CATEGORIES = new Set<string>([
  'Blindtest V2 (Bêta)',
  ORDER_MUSIC_CATEGORY,
]);

export function isBetaCategory(category: string): boolean {
  return BETA_CATEGORIES.has(category);
}

export const NEW_CATEGORIES = new Set<string>([
  MOVIE_FRAMES_CATEGORY,
  SERIES_FRAMES_CATEGORY,
  ORDER_MOVIE_CATEGORY,
  HISTORY_ORDER_CATEGORY,
  MAP_COUNTRY_CATEGORY,
  MAP_FRANCE_CATEGORY,
  COUNTRY_SHAPE_CATEGORY,
  FUT_CARD_CATEGORY,
  GUESS_SCORE_CATEGORY,
  MATH_CATEGORY,
  'Blindtest V2 (Bêta)',
  ORDER_GENERAL_CATEGORY,
  ORDER_MUSIC_CATEGORY,
  GUESS_LANGUAGE_CATEGORY,
]);

export function isNewCategory(category: string): boolean {
  return NEW_CATEGORIES.has(category);
}

export const ALL_CATEGORIES: string[] = THEME_GROUPS.flatMap((g) => g.categories);

export interface DeezerTrackDto {
  id: number;
  title: string;
  titleShort: string;
  artist: string;
  album: string;
  coverSmall: string;
  coverMedium: string;
  coverBig: string;
  durationSec: number;
  previewUrl: string;
  deezerLink: string;
}

export type BlindtestV2AnswerMode = 'mixed' | 'qcm' | 'free';
export type BlindtestV2GuessTarget = 'mixed' | 'title' | 'artist';
export type OrderMusicCriterion = 'mixed' | 'streams' | 'year';

export interface BlindtestV2GenreMeta {
  id: string;
  groupId: 'international' | 'francais';
  label: string;
  emoji: string;
  description: string;
}

export interface BlindtestV2GenreGroup {
  id: 'international' | 'francais';
  label: string;
  emoji: string;
  description: string;
  genres: BlindtestV2GenreMeta[];
}

export const BLINDTEST_V2_GENRE_GROUPS: BlindtestV2GenreGroup[] = [
  {
    id: 'international',
    label: 'International',
    emoji: '🌍',
    description: 'Hits mondiaux par décennie et par style',
    genres: [
      {
        id: 'intl_70s',
        groupId: 'international',
        label: 'Années 70',
        emoji: '🕺',
        description: 'Disco, funk & légendes',
      },
      {
        id: 'intl_80s',
        groupId: 'international',
        label: 'Années 80',
        emoji: '📼',
        description: 'Synth-pop, rock & hits 80s',
      },
      {
        id: 'intl_90s',
        groupId: 'international',
        label: 'Années 90',
        emoji: '📻',
        description: 'Pop, dance & rock 90s',
      },
      {
        id: 'intl_2000s',
        groupId: 'international',
        label: 'Années 2000',
        emoji: '💿',
        description: 'Tubes mondiaux 2000s',
      },
      {
        id: 'intl_2010s',
        groupId: 'international',
        label: 'Années 2010',
        emoji: '🎧',
        description: 'Hits internationaux 2010s',
      },
      {
        id: 'intl_classiques',
        groupId: 'international',
        label: 'Grands classiques',
        emoji: '🏆',
        description: 'Hits mondiaux cultes',
      },
      {
        id: 'intl_pop',
        groupId: 'international',
        label: 'Pop / Hits',
        emoji: '🌟',
        description: 'Incontournables pop',
      },
      {
        id: 'intl_rap_us',
        groupId: 'international',
        label: 'Rap US',
        emoji: '🔥',
        description: 'Classiques & bangers US',
      },
      {
        id: 'intl_rock',
        groupId: 'international',
        label: 'Rock',
        emoji: '🎸',
        description: 'Grands classiques rock',
      },
      {
        id: 'intl_rnb',
        groupId: 'international',
        label: 'R&B / Soul',
        emoji: '✨',
        description: 'Classiques R&B 90s & 2000s',
      },
      {
        id: 'intl_electro',
        groupId: 'international',
        label: 'Électro / Dance',
        emoji: '🎛️',
        description: 'Hits club & DJ cultes',
      },
    ],
  },
  {
    id: 'francais',
    label: 'Français',
    emoji: '🇫🇷',
    description: '100% titres francophones par décennie et par style',
    genres: [
      {
        id: 'fr_60s',
        groupId: 'francais',
        label: 'Années 60 FR',
        emoji: '🎼',
        description: 'Légendes de la chanson 60s',
      },
      {
        id: 'fr_70s',
        groupId: 'francais',
        label: 'Années 70 FR',
        emoji: '🎙️',
        description: 'Chanson & disco français',
      },
      {
        id: 'fr_80s',
        groupId: 'francais',
        label: 'Années 80 FR',
        emoji: '📼',
        description: 'Tubes français des années 80',
      },
      {
        id: 'fr_90s',
        groupId: 'francais',
        label: 'Années 90 FR',
        emoji: '📻',
        description: 'Hits français des années 90',
      },
      {
        id: 'fr_2000s',
        groupId: 'francais',
        label: 'Années 2000 FR',
        emoji: '💿',
        description: 'Classiques FR 2000s',
      },
      {
        id: 'fr_2010s',
        groupId: 'francais',
        label: 'Années 2010 FR',
        emoji: '🎧',
        description: 'Grands succès FR 2010s',
      },
      {
        id: 'fr_2020s',
        groupId: 'francais',
        label: 'Années 2020 FR',
        emoji: '💥',
        description: 'Gros tubes FR récents',
      },
      {
        id: 'fr_classiques',
        groupId: 'francais',
        label: 'Grands classiques FR',
        emoji: '🏆',
        description: 'Immenses tubes cultes FR',
      },
      {
        id: 'fr_variete',
        groupId: 'francais',
        label: 'Variété Française',
        emoji: '🥐',
        description: 'Monuments de la chanson FR',
      },
      {
        id: 'fr_rap',
        groupId: 'francais',
        label: 'Rap Français',
        emoji: '🎤',
        description: 'Classiques & hits rap FR',
      },
      {
        id: 'fr_rap_classiques',
        groupId: 'francais',
        label: 'Rap FR 90–2000',
        emoji: '👑',
        description: 'Classiques old school rap FR',
      },
      {
        id: 'fr_rnb',
        groupId: 'francais',
        label: 'R&B Français',
        emoji: '💎',
        description: 'Classiques R&B & urbain FR',
      },
      {
        id: 'fr_pop_rock',
        groupId: 'francais',
        label: 'Pop & Rock FR',
        emoji: '⚡',
        description: 'Scène pop-rock française',
      },
    ],
  },
];

export const BLINDTEST_V2_GENRES: BlindtestV2GenreMeta[] = BLINDTEST_V2_GENRE_GROUPS.flatMap(
  (g) => g.genres,
);

export const ALL_BLINDTEST_V2_GENRE_IDS: string[] = BLINDTEST_V2_GENRES.map((g) => g.id);

export const ORDER_MUSIC_DEFAULT_ROUNDS_BY_GENRE: Record<string, number> = {
  intl_70s: 9,
  intl_80s: 12,
  intl_90s: 12,
  intl_2000s: 12,
  intl_2010s: 12,
  intl_classiques: 15,
  intl_pop: 12,
  intl_rap_us: 12,
  intl_rock: 12,
  intl_rnb: 9,
  intl_electro: 9,
  fr_60s: 12,
  fr_70s: 12,
  fr_80s: 15,
  fr_90s: 15,
  fr_2000s: 15,
  fr_2010s: 15,
  fr_2020s: 12,
  fr_classiques: 18,
  fr_variete: 15,
  fr_rap: 15,
  fr_rap_classiques: 12,
  fr_rnb: 12,
  fr_pop_rock: 12,
};

export function getDefaultOrderMusicRoundsForGenre(genreId: string): number {
  return ORDER_MUSIC_DEFAULT_ROUNDS_BY_GENRE[genreId] ?? 9;
}

export type OrderItemKind = 'music' | 'country' | 'generic' | 'math' | 'history' | 'movie';

export interface OrderMusicItem {
  id: string;
  title: string;
  artist: string;
  subtitle?: string;
  coverUrl?: string;
  previewUrl?: string;
  genreLabel?: string;
  rank?: number;
  itemKind?: OrderItemKind;
  countryCode?: string;
  flagColors?: string[];
  metricValue?: number;
  metricDisplay?: string;
}

export interface OrderRevealResult {
  id: string;
  title: string;
  artist: string;
  subtitle?: string;
  coverUrl?: string;
  previewUrl?: string;
  genreLabel?: string;
  rank: number;
  correctPosition: number;
  itemKind?: OrderItemKind;
  countryCode?: string;
  flagColors?: string[];
  metricValue?: number;
  metricDisplay?: string;
}

export interface MapPinCoords {
  lat: number;
  lng: number;
}

export interface QuizQuestion {
  id: string;
  shortId?: string;
  theme: string;
  category: string;
  difficulty?: QuestionDifficulty;
  prompt: string;
  answerMode: AnswerMode;
  mediaType?: MediaType;
  mediaUrl?: string;
  options?: string[];
  correctIndex?: number;
  acceptedAnswers?: string[];
  correctAnswerDisplay?: string;
  orderItems?: OrderMusicItem[];
  correctOrderIds?: string[];
  orderGenreLabel?: string;
  orderCriterion?: 'streams' | 'views' | 'year' | 'rating';
  orderMovieTheme?: MovieOrderTheme;
  mapKind?: 'world' | 'france';
  mapTargetCountryId?: string;
  mapTargetCountryName?: string;
  mapTargetCityId?: string;
  mapTargetCityName?: string;
  mapTargetDeptCode?: string;
  mapTargetLat?: number;
  mapTargetLng?: number;
  mapToleranceKm?: number;
  shapeCountryId?: string;
  futPlayerId?: number;
  guessScoreId?: string;
  movieFrameId?: string;
  disableTypoTolerance?: boolean;
  explanation?: string;
  explanationMediaType?: MediaType;
  explanationMediaUrl?: string;
  author?: string;
  isRavus?: boolean;
}

export const MOVIE_FRAME_COUNT = 5;
export const MOVIE_FRAME_PENALTIES: readonly number[] = [0, 1, 2, 3, 5];
export const MOVIE_FRAME_MIN_BASE_POINTS = 2;

export function getMovieFrameCumulativePenalty(revealedCount: number): number {
  const clamped = Math.max(1, Math.min(MOVIE_FRAME_COUNT, Math.floor(revealedCount)));
  return MOVIE_FRAME_PENALTIES[clamped - 1] ?? 0;
}

export function computeMovieFrameBasePoints(basePoints: number, revealedCount: number): number {
  const penalty = getMovieFrameCumulativePenalty(revealedCount);
  return Math.max(MOVIE_FRAME_MIN_BASE_POINTS, basePoints - penalty);
}

export interface MovieFrameClues {
  frameCount: number;
  basePoints: number;
  maxSpeedBonus: number;
  framePenalties: number[];
  revealedCount?: number;
  mediaKind?: 'movie' | 'series';
}

export interface MovieFrameReveal {
  title: string;
  year: number;
  director: string;
  frameCount: number;
  framesUsed?: number;
  mediaKind?: 'movie' | 'series';
}

export interface MovieFrameRevealAck {
  ok: boolean;
  revealedCount?: number;
  penalty?: number;
  remainingBasePoints?: number;
}

export type FutRevealKey = 'pos' | 'league' | 'club' | 's0' | 's1' | 's2' | 's3' | 's4' | 's5';

export const FUT_REVEAL_KEYS: readonly FutRevealKey[] = [
  'pos',
  'league',
  'club',
  's0',
  's1',
  's2',
  's3',
  's4',
  's5',
];

export const FUT_HINT_PENALTY_PER_REVEAL = 1;
export const FUT_CLUB_PENALTY = 2;
export const FUT_MIN_CORRECT_BASE_POINTS = 2;

export interface FutCardClues {
  ovr: number;
  isGk: boolean;
  isWomen: boolean;
  nation: string;
  nationFlagUrl: string;
  basePoints: number;
  maxSpeedBonus: number;
}

export interface FutCardReveal {
  ovr: number;
  pos: string;
  isGk: boolean;
  isWomen: boolean;
  stats: [number, number, number, number, number, number];
  nation: string;
  nationFlagUrl: string;
  league: string;
  name: string;
  club: string;
  clubLogoUrl: string;
  avatarUrl: string;
}

export interface FutHintRevealAck {
  ok: boolean;
  key?: FutRevealKey;
  value?: string | number;
  clubLogoUrl?: string;
  leagueValue?: string;
  revealedCount?: number;
  penalty?: number;
  remainingBasePoints?: number;
}

export interface GuessScoreMatch {
  id: string;
  homeName: string;
  homeCode: string;
  homeKind: 'club' | 'nation';
  homeLogoUrl?: string;
  homeColor: string;
  awayName: string;
  awayCode: string;
  awayKind: 'club' | 'nation';
  awayLogoUrl?: string;
  awayColor: string;
  competition: string;
  stage: string;
  dateLabel: string;
  venue: string;
  /** Subtle neutral note clarifying extra time / penalties without spoiling the score */
  scoreRuleNote?: string;
  /** Public tagline / context (e.g. "La Remontada", "Finale de la Coupe du Monde") */
  contextLabel?: string;
}

export interface GuessScoreReveal extends GuessScoreMatch {
  homeScore: number;
  awayScore: number;
  homeScorers?: string[];
  awayScorers?: string[];
  penaltiesNote?: string;
  matchFact?: string;
}

export interface RoomSettings {
  questionCount: number;
  timePerQuestion: number;
  mediaTimeSec: number;
  orderTimeSec?: number;
  speedBonus: boolean;
  advanceMode: AdvanceMode;
  freeTextTolerance: FreeTextTolerance;
  selectedCategories: string[];
  selectedDifficulties?: QuestionDifficulty[];
  blindtestV2Genres?: string[];
  blindtestV2AnswerMode?: BlindtestV2AnswerMode;
  blindtestV2GuessTarget?: BlindtestV2GuessTarget;
  orderMusicGenres?: string[];
  orderMusicCriterion?: OrderMusicCriterion;
  hideStreamerChoice?: boolean;
  ravusMode?: boolean;
}

export interface PlayerInfo {
  id: string;
  nickname: string;
  twitchLogin?: string;
  avatarUrl?: string;
  isHost: boolean;
  isBot?: boolean;
  isTwitchViewer?: boolean;
  connected: boolean;
  score: number;
  streak: number;
  lastDelta: number;
  hasAnsweredCurrent: boolean;
  lastAnswerCorrect: boolean | null;
  rank?: number;
}

export interface ChatMessage {
  id: string;
  playerId: string;
  nickname: string;
  isHost: boolean;
  isAdmin?: boolean;
  text: string;
  timestamp: number;
  system?: boolean;
  fromTwitch?: boolean;
}

export interface AdminAnnouncementPayload {
  id: string;
  text: string;
  timestamp: number;
  global?: boolean;
}

export interface IpBanRecord {
  id: string;
  ip: string;
  nickname?: string;
  reason?: string;
  roomCode?: string;
  createdAt: number;
  expiresAt?: number | null;
}

export interface KickedPlayerRecord {
  id: string;
  nickname: string;
  ip?: string;
  reason?: string;
  kickedAt: number;
}

export interface SanitizedQuestion {
  id: string;
  shortId?: string;
  theme: string;
  category: string;
  difficulty?: QuestionDifficulty;
  prompt: string;
  answerMode: AnswerMode;
  mediaType: MediaType;
  mediaUrl?: string;
  options?: string[];
  orderItems?: Omit<OrderMusicItem, 'rank' | 'metricValue' | 'metricDisplay'>[];
  orderGenreLabel?: string;
  orderCriterion?: 'streams' | 'views' | 'year' | 'rating';
  orderMovieTheme?: MovieOrderTheme;
  mapKind?: 'world' | 'france';
  mapToleranceKm?: number;
  shapeCountryId?: string;
  futCardClues?: FutCardClues;
  guessScoreMatch?: GuessScoreMatch;
  movieFrameClues?: MovieFrameClues;
  author?: string;
}

export interface PlayerRoundResult {
  playerId: string;
  nickname: string;
  twitchLogin?: string;
  avatarUrl?: string;
  isTwitchViewer?: boolean;
  answerText: string;
  isCorrect: boolean;
  pointsEarned: number;
  totalScore: number;
  streak: number;
  responseTimeMs?: number;
  orderCorrectCount?: number;
  orderTotalCount?: number;
  submittedOrderIds?: string[];
  mapPin?: MapPinCoords;
  mapDistanceKm?: number;
  mapInRadius?: boolean;
  mapDeptMatched?: boolean;
  movieFramesUsed?: number;
}

export interface FastestResponderInfo {
  playerId: string;
  nickname: string;
  twitchLogin?: string;
  avatarUrl?: string;
  isTwitchViewer?: boolean;
  responseTimeMs: number;
  pointsEarned: number;
  answerText: string;
  streak: number;
}

export interface RevealPayload {
  questionId: string;
  correctIndex?: number;
  correctAnswerDisplay: string;
  acceptedAnswers?: string[];
  explanation?: string;
  explanationMediaType?: MediaType;
  explanationMediaUrl?: string;
  optionCounts?: number[];
  orderResults?: OrderRevealResult[];
  mapKind?: 'world' | 'france';
  mapTargetCountryId?: string;
  mapTargetCityName?: string;
  mapTargetDeptCode?: string;
  mapTargetLat?: number;
  mapTargetLng?: number;
  mapToleranceKm?: number;
  shapeCountryId?: string;
  futCardReveal?: FutCardReveal;
  guessScoreReveal?: GuessScoreReveal;
  movieFrameReveal?: MovieFrameReveal;
  playerResults: PlayerRoundResult[];
  totalResultsCount?: number;
  correctResultsCount?: number;
  answeredChronosCount?: number;
  fastestResponder?: FastestResponderInfo | null;
  autoAdvanceAt?: number | null;
}

export interface PlayerDeltaPatch {
  id: string;
  nickname?: string;
  twitchLogin?: string;
  avatarUrl?: string;
  isHost?: boolean;
  isBot?: boolean;
  isTwitchViewer?: boolean;
  connected?: boolean;
  score?: number;
  streak?: number;
  lastDelta?: number;
  hasAnsweredCurrent?: boolean;
  lastAnswerCorrect?: boolean | null;
  rank?: number;
}

export interface PlayersDeltaPayload {
  prevPlayersRev: number;
  playersRev: number;
  order: string[];
  upserts?: PlayerDeltaPatch[];
}

export interface RevealDeltaPatch {
  questionId: string;
  playerResults?: PlayerRoundResult[];
  fastestResponder?: FastestResponderInfo | null;
  totalResultsCount?: number;
  correctResultsCount?: number;
  answeredChronosCount?: number;
  autoAdvanceAt?: number | null;
}

export interface RoomDeltaPayload {
  rev: number;
  prevRev: number;
  serverTime: number;
  phase?: RoomPhase;
  totalPlayersCount?: number;
  connectedPlayersCount?: number;
  answeredPlayersCount?: number;
  currentQuestionIndex?: number;
  totalQuestions?: number;
  countdownEndsAt?: number | null;
  questionStartedAt?: number | null;
  questionEndsAt?: number | null;
  paused?: boolean;
  pausedRemainingMs?: number | null;
  locked?: boolean;
  chatLocked?: boolean;
  currentQuestion?: SanitizedQuestion | null;
  canSkipQuestion?: boolean;
  reveal?: RevealPayload | null;
  revealPatch?: RevealDeltaPatch;
  playersDelta?: PlayersDeltaPayload;
  playersReset?: boolean;
  resetRoundFlags?: boolean;
  hostPlayerId?: string;
  hostNickname?: string;
  winnerHistory?: StreamerWinnerEntry[];
  isTwitchTestSim?: boolean;
  isNormalTestBots?: boolean;
  twitchConnected?: boolean;
  twitchStatusText?: string;
  twitchViewerCount?: number;
  twitchStreamLive?: boolean;
}

export interface RoomStatePayload {
  rev?: number;
  playersRev?: number;
  code: string;
  mode: RoomMode;
  streamerChannel?: string;
  streamerAvatarUrl?: string;
  twitchConnected?: boolean;
  twitchStatusText?: string;
  twitchViewerCount?: number;
  twitchStreamLive?: boolean;
  isTwitchTestSim?: boolean;
  canTestBots?: boolean;
  isNormalTestBots?: boolean;
  phase: RoomPhase;
  settings?: RoomSettings;
  lastAckSettingsSeq?: number;
  players: PlayerInfo[];
  hostPlayerId?: string;
  hostNickname?: string;
  myPlayer?: PlayerInfo;
  myRevealResult?: PlayerRoundResult | null;
  totalPlayersCount: number;
  connectedPlayersCount: number;
  answeredPlayersCount: number;
  chat?: ChatMessage[];
  customBankCount?: number;
  useCustomBankOnly?: boolean;
  availableQuestionsCount?: number;
  ravusQuestionsCount?: number;
  categoryCounts?: Record<string, number>;
  blindtestV2GenreCounts?: Record<string, number>;
  orderMusicGenreCounts?: Record<string, number>;
  difficultyCounts?: Record<QuestionDifficulty, number>;
  currentQuestionIndex: number;
  totalQuestions: number;
  countdownEndsAt: number | null;
  questionStartedAt: number | null;
  questionEndsAt: number | null;
  paused?: boolean;
  pausedRemainingMs?: number | null;
  locked?: boolean;
  chatLocked?: boolean;
  currentQuestion?: SanitizedQuestion | null;
  canSkipQuestion?: boolean;
  reveal: RevealPayload | null;
  winnerHistory?: StreamerWinnerEntry[];
  serverTime: number;
}

export interface LobbyPresencePayload {
  totalPlayersCount?: number;
  connectedPlayersCount?: number;
  players?: PlayerInfo[];
  playersDelta?: PlayersDeltaPayload;
  hostPlayerId?: string;
  hostNickname?: string;
  serverTime: number;
}

export interface RoundProgressPayload {
  questionIndex: number;
  connectedPlayersCount?: number;
  answeredPlayersCount: number;
  top10AnsweredIds?: string[];
}

export interface PlayerMePayload {
  me?: PlayerInfo;
  mePatch?: PlayerDeltaPatch;
  revealResult?: PlayerRoundResult | null;
}

export interface RoomSettingsUpdatePayload {
  settings?: RoomSettings;
  settingsPatch?: Partial<RoomSettings>;
  ackSeq?: number;
  customBankCount?: number;
  useCustomBankOnly?: boolean;
  availableQuestionsCount?: number;
  ravusQuestionsCount?: number;
  categoryCounts?: Record<string, number>;
  blindtestV2GenreCounts?: Record<string, number>;
  orderMusicGenreCounts?: Record<string, number>;
  difficultyCounts?: Record<QuestionDifficulty, number>;
}

export interface StreamerWinnerEntry {
  id: string;
  winnerNickname: string;
  winnerTwitchLogin?: string;
  winnerAvatarUrl?: string;
  winnerScore: number;
  runnerUpNickname?: string;
  runnerUpScore?: number;
  totalParticipants: number;
  playedQuestionsCount: number;
  endedAt: number;
}

export interface GameHistoryPlayerEntry {
  nickname: string;
  twitchLogin?: string;
  avatarUrl?: string;
  score: number;
  rank: number;
  isHost: boolean;
  isBot?: boolean;
  isTwitchViewer?: boolean;
}

export interface GameHistoryRecord {
  id: string;
  roomCode: string;
  mode: RoomMode;
  streamerChannel?: string;
  isTestGame?: boolean;
  questionCount: number;
  playedQuestionsCount: number;
  categories: string[];
  difficulties: QuestionDifficulty[];
  startedAt: number;
  endedAt: number;
  players: GameHistoryPlayerEntry[];
  totalParticipants: number;
  autoRavusQuestionIds?: string[];
  autoRavusRevertedAt?: number;
}

export type ReportType = 'question' | 'bug';
export type ReportStatus = 'open' | 'in_progress' | 'resolved' | 'dismissed';

export type QuestionReportReason =
  | 'wrong_answer'
  | 'wrong_category'
  | 'wrong_difficulty'
  | 'typo_clarity'
  | 'broken_media'
  | 'other';

export type BugReportCategory =
  | 'display'
  | 'audio_media'
  | 'gameplay'
  | 'connection'
  | 'twitch'
  | 'other';

export interface ReportOptionMeta<T extends string> {
  id: T;
  label: string;
  shortLabel: string;
  description: string;
}

export const QUESTION_REPORT_REASONS: ReportOptionMeta<QuestionReportReason>[] = [
  {
    id: 'wrong_answer',
    label: 'Fausse réponse',
    shortLabel: 'Réponse',
    description: 'Réponse incorrecte, obsolète ou variante manquante',
  },
  {
    id: 'wrong_category',
    label: 'Mauvaise catégorie',
    shortLabel: 'Catégorie',
    description: 'La question devrait être rangée ailleurs',
  },
  {
    id: 'wrong_difficulty',
    label: 'Mauvaise difficulté',
    shortLabel: 'Difficulté',
    description: 'Niveau facile / moyen / difficile mal calibré',
  },
  {
    id: 'typo_clarity',
    label: 'Faute ou formulation',
    shortLabel: 'Formulation',
    description: 'Orthographe, ambiguïté ou énoncé incomplet',
  },
  {
    id: 'broken_media',
    label: 'Média cassé',
    shortLabel: 'Média',
    description: 'Image absente, son coupé ou vidéo illisible',
  },
  {
    id: 'other',
    label: 'Autre souci',
    shortLabel: 'Autre',
    description: 'Un autre problème à signaler sur cette question',
  },
];

export const BUG_REPORT_CATEGORIES: ReportOptionMeta<BugReportCategory>[] = [
  {
    id: 'display',
    label: 'Affichage / Design',
    shortLabel: 'Affichage',
    description: 'Bouton coupé, texte illisible ou bug visuel',
  },
  {
    id: 'audio_media',
    label: 'Audio / Média',
    shortLabel: 'Audio',
    description: 'Son absent, blindtest bloqué ou vidéo lente',
  },
  {
    id: 'gameplay',
    label: 'Partie / Règles',
    shortLabel: 'Partie',
    description: 'Chrono, score, classement ou passage bloqué',
  },
  {
    id: 'connection',
    label: 'Connexion / Lag',
    shortLabel: 'Réseau',
    description: 'Déconnexion, salon introuvable ou latence',
  },
  {
    id: 'twitch',
    label: 'Mode Streamer',
    shortLabel: 'Twitch',
    description: 'Problème de chat Twitch, viewers ou OAuth',
  },
  {
    id: 'other',
    label: 'Autre bug',
    shortLabel: 'Autre',
    description: 'Comportement inattendu ailleurs sur le site',
  },
];

export const QUESTION_REPORT_REASON_LABELS: Record<QuestionReportReason, string> =
  Object.fromEntries(QUESTION_REPORT_REASONS.map((r) => [r.id, r.label])) as Record<
    QuestionReportReason,
    string
  >;

export const BUG_REPORT_CATEGORY_LABELS: Record<BugReportCategory, string> =
  Object.fromEntries(BUG_REPORT_CATEGORIES.map((r) => [r.id, r.label])) as Record<
    BugReportCategory,
    string
  >;

export const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
  open: 'À traiter',
  in_progress: 'En cours',
  resolved: 'Résolu',
  dismissed: 'Ignoré',
};

export interface ReportClientMeta {
  browserName?: string;
  browserVersion?: string;
  osName?: string;
  osVersion?: string;
  deviceType?: 'mobile' | 'tablet' | 'desktop';
  viewport?: string;
  screen?: string;
  dpr?: number;
  touch?: boolean;
  online?: boolean;
  language?: string;
  timezone?: string;
  gamePhase?: RoomPhase;
  userAgent?: string;
}

export interface QuizReportRecord {
  id: string;
  refCode: string;
  type: ReportType;
  status: ReportStatus;
  reasons: string[];
  message: string;
  suggestedCategory?: string;
  suggestedDifficulty?: QuestionDifficulty;
  questionId?: string;
  questionShortId?: string;
  questionPrompt?: string;
  questionCategory?: string;
  questionDifficulty?: QuestionDifficulty;
  questionAnswerMode?: AnswerMode;
  questionExpectedAnswer?: string;
  userAnswer?: string;
  userAnswerCorrect?: boolean | null;
  roomCode?: string;
  pagePath?: string;
  reporterNickname?: string;
  viewport?: string;
  clientMeta?: ReportClientMeta;
  adminNote?: string;
  createdAt: number;
  updatedAt: number;
  resolvedAt?: number;
}
