import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import zlib from 'node:zlib';
import compression from 'compression';
import express from 'express';
import cookieParser from 'cookie-parser';
import { createServer } from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { Server } from 'socket.io';
import {
  SESSION_COOKIE_NAME,
  STATE_COOKIE_NAME,
  consumeOAuthStateDetailed,
  consumeSocketAuthTicket,
  createOAuthState,
  createSocketAuthTicket,
  deleteTwitchSession,
  getAppUrl,
  getRedirectUri,
  getTwitchSession,
  isAllowedRequestOrigin,
  parseCookieHeader,
  popOAuthStateMode,
  renderOAuthCallbackHtml,
  saveTwitchSession,
} from './server/oauthHelpers.ts';
import type { TwitchUserProfile } from './server/oauthHelpers.ts';
import {
  createTwitchIrcClient,
  parseTwitchFreeAnswer,
  parseTwitchOrderChoice,
  parseTwitchQcmChoice,
} from './server/twitchIrc.ts';
import type { TwitchChatIncoming, TwitchIrcClient } from './server/twitchIrc.ts';
import { loadQuestionsFromPostgres } from './server/postgresQuestions.ts';
import type { PostgresLoadStatus } from './server/postgresQuestions.ts';
import {
  buildAmbiguousAnswerWords,
  isFreeAnswerMatch,
} from './server/freeAnswerMatcher.ts';
import { parseUserAgent } from './src/utils/clientDiagnostics.ts';
import {
  adminBulkToggleQuestionsRavusInPostgres,
  adminCreateQuestionInPostgres,
  adminDeleteQuestionInPostgres,
  adminToggleQuestionRavusInPostgres,
  adminUpdateQuestionInPostgres,
  buildQuizQuestionFromInput,
  bulkSetDeezerRavusFlags,
  checkLoginRateLimit,
  claimInitialAdminPassword,
  bulkUpdateReportStatus,
  clearLoginFailures,
  createAdminSessionToken,
  createReportRecord,
  deleteGameHistoryRecord,
  deleteReportRecord,
  ensurePostgresQuestionIds,
  getAdminAuthStatus,
  getDeezerRavusIdSet,
  getGameHistoryRecordById,
  getOpenReportsSummary,
  deleteIpBan,
  initAdminSchema,
  initDeezerRavusIds,
  isValidAdminToken,
  listChannelWinnerHistory,
  listGameHistoryRecords,
  listIpBans,
  listReportRecords,
  markGameHistoryAutoRavusReverted,
  migrateFootballClubsQuestionsInPostgres,
  recordLoginFailure,
  revokeAdminToken,
  saveGameHistoryRecord,
  updateReportRecord,
  upsertIpBan,
  seedDefaultCountryShapeQuestionsIfNeeded,
  seedDefaultFranceMapQuestionsIfNeeded,
  seedDefaultFutCardQuestionsIfNeeded,
  seedDefaultGuessLanguageQuestionsIfNeeded,
  seedDefaultHistoryOrderQuestionsIfNeeded,
  seedDefaultMapQuestionsIfNeeded,
  seedDefaultMathQuestionsIfNeeded,
  seedDefaultOrderCountryQuestionsIfNeeded,
  setDeezerRavusFlag,
  validateAdminQuestionInput,
  verifyAdminPassword,
} from './server/adminStore.ts';
import {
  evaluateFranceCityPin,
  getCountryInsidePoint,
  getRandomBotPinInFranceRadius,
  getRandomWrongBotPinInFrance,
  getRandomWrongPinNearOrGlobal,
  isPointInsideCountry,
  isPointInsideFrance,
} from './server/mapGeo.ts';
import {
  getLanguageClipErrorStatus,
  getOrGenerateLanguageClip,
  prewarmLanguageClips,
  sendAudioWithRangeSupport,
} from './server/languageAudioService.ts';
import {
  getLanguageClipR2Url,
  initLanguageAudioR2Sync,
} from './server/languageAudioR2.ts';
import { humographRouter } from './server/humograph/humographRouter.ts';
import { checkModeration, sanitizeUserText } from './server/moderationFilter.ts';
import {
  buildBlindtestV2QuestionsForGame,
  buildOrderMusicQuestionsForGame,
  ensureDeezerWarmup,
  getAdminDeezerCatalogQuestions,
  getBlindtestV2StatsSummary,
  getDeezerCacheSignature,
  getDeezerChartTracks,
  getDeezerWarmupStatus,
  getLoadedDeezerRavusCount,
  getOrderMusicAvailableStats,
  isDeezerCatalogQuestionId,
  proxyDeezerPreviewAudio,
  searchDeezerTracks,
  warmBlindtestV2Cache,
} from './server/deezerService.ts';
import { COUNTRY_NAMES_FR_BY_ID } from './src/shared/countryNamesFr.ts';
import {
  COUNTRY_SHAPE_QUESTIONS,
  getCountryShapeWeight,
} from './src/shared/countryShapeQuestions.ts';
import {
  FUT_CARD_QUESTIONS,
  computeFutBasePointsAfterPenalty,
  computeFutTotalPenalty,
  getFutCardCluesById,
  getFutCardRevealById,
  getFutHintValue,
  getFutPlayerById,
  isValidFutRevealKey,
} from './src/shared/futCardQuestions.ts';
import {
  GUESS_SCORE_QUESTIONS,
  evaluateExactScoreSubmission,
  getGuessScoreMatchById,
  getGuessScoreRevealById,
} from './src/shared/guessScoreQuestions.ts';
import {
  MOVIE_FRAMES_QUESTIONS,
  SERIES_FRAMES_QUESTIONS,
  buildMovieFrameClues,
  buildMovieFrameReveal,
  fetchMovieFrameImage,
  getMovieFrameEntryById,
  getMovieFrameR2Url,
  initMovieFramesR2Sync,
} from './server/movieFramesService.ts';
import { MOVIE_ORDER_QUESTIONS } from './src/shared/movieOrderQuestions.ts';
import { PROTOTYPE_QUESTIONS } from './src/shared/prototypeQuestions.ts';
import { MAP_QUESTIONS } from './src/shared/mapQuestions.ts';
import {
  FRANCE_CITY_BY_ID,
  FRANCE_MAP_QUESTIONS,
  formatDistanceKm,
  getFranceCityTierPoints,
  getFranceToleranceKm,
  isFranceMapQuestion,
} from './src/shared/franceCities.ts';
import {
  allocateUniqueShortId,
  deriveShortIdFromSeed,
  ensureUniqueShortIds,
} from './src/shared/shortId.ts';
import {
  ALL_BLINDTEST_V2_GENRE_IDS,
  ALL_CATEGORIES,
  ALL_DIFFICULTIES,
  BUG_REPORT_CATEGORIES,
  COUNTRY_SHAPE_CATEGORY,
  FUT_CARD_CATEGORY,
  GUESS_SCORE_CATEGORY,
  MAP_COUNTRY_CATEGORY,
  MAP_FRANCE_CATEGORY,
  MOVIE_FRAME_COUNT,
  MOVIE_FRAMES_CATEGORY,
  ORDER_MOVIE_CATEGORY,
  ORDER_MUSIC_CATEGORY,
  QUESTION_REPORT_REASONS,
  SERIES_FRAMES_CATEGORY,
  STREAMER_DISABLED_CATEGORIES,
  computeMovieFrameBasePoints,
  getMovieFrameCumulativePenalty,
  isFutCardQuestion,
  isGuessScoreQuestion,
  isMovieFramesQuestion,
  isSeriesFramesQuestion,
} from './src/shared/types.ts';
import type {
  BugReportCategory,
  QuestionReportReason,
  ReportClientMeta,
  ReportStatus,
  ReportType,
  AdminAnnouncementPayload,
  ChatMessage,
  FastestResponderInfo,
  FreeTextTolerance,
  FutHintRevealAck,
  FutRevealKey,
  MovieFrameRevealAck,
  GameHistoryPlayerEntry,
  GameHistoryRecord,
  IpBanRecord,
  KickedPlayerRecord,
  LobbyPresencePayload,
  MapPinCoords,
  OrderRevealResult,
  PlayerDeltaPatch,
  PlayerInfo,
  PlayerMePayload,
  PlayerRoundResult,
  PlayersDeltaPayload,
  QuestionDifficulty,
  QuizQuestion,
  RevealPayload,
  RoomDeltaPayload,
  RoomMode,
  RoomPhase,
  RoomSettings,
  RoomSettingsUpdatePayload,
  RoomStatePayload,
  RoundProgressPayload,
  SanitizedQuestion,
  StreamerWinnerEntry,
} from './src/shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

function computeServerBuildId(): string {
  const envBuild = process.env.APP_BUILD_ID?.trim();
  if (envBuild) return envBuild;
  if (process.env.NODE_ENV === 'production') {
    try {
      const distIndex = path.resolve(__dirname, 'dist', 'index.html');
      if (fs.existsSync(distIndex)) {
        const html = fs.readFileSync(distIndex);
        return crypto.createHash('sha256').update(html).digest('hex').slice(0, 16);
      }
    } catch {
      // ignore fallback to boot timestamp
    }
  }
  return String(Date.now());
}

const SERVER_BUILD_ID = computeServerBuildId();
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const AUTO_REVEAL_MS = 5500;
const AUTO_REVEAL_ORDER_MS = 8000;
const START_COUNTDOWN_MS = 3000;
const TEST_ROOM_CODE = 'TEST';
const TEST_AUTO_START_MS = 10000;

const TEST_BOT_NAMES: string[] = [
  'QuizMaster_Bot', 'Lucas_92', 'ChloéFX', 'NéoPixel', 'SoraK',
  'ZeldaFan', 'Kira_77', 'LéaStream', 'MaxTurbo', 'YanisGG',
  'Inès_TV', 'HugoBlitz', 'Camille_fr', 'EnzoV2', 'JadeNova',
  'ThéoCraft', 'Manon_06', 'RayanPro', 'SarahWave', 'LéoArcade',
  'Océane_X', 'Raphaël99', 'ClaraPlay', 'NathanXP', 'EmmaPixel',
  'TomSpeed', 'ZoéTwitch', 'Mehdi_DZ', 'LinaStar', 'Gabin_YT',
  'Julie_fr', 'AxelRush', 'Louna_K', 'SachaQuiz', 'EvaRetro',
  'Benoît44', 'Amélie_V', 'NoéStorm', 'AnaïsGG', 'Milo_33',
  'Nora_Live', 'JulienK', 'Maëva_S', 'AdamZero', 'Alice_B',
  'Romain75', 'Lola_M', 'Victor_X', 'Elise_91', 'Samir_Pro',
  'Célia_N', 'Valentin_R', 'Nina_B', 'Baptiste_T', 'Laura_69',
  'Kévin_FR', 'Margaux_L', 'Dylan_GG', 'Apolline', 'Quentin_Z',
  'Salomé_D', 'Clément_V', 'Agathe_P', 'Jordan_93', 'Pauline_C',
  'Mathis_K', 'Roxane_W', 'Florian_S', 'Elena_M', 'Tanguy_R',
  'Cassandre', 'Simon_78', 'Eva_G', 'Tristan_F', 'Océane_21',
  'Antoine_B', 'Mélissa_T', 'Guillaume_J', 'Jeanne_L', 'Corentin',
  'Bérénice', 'Bastien_59', 'Noémie_A', 'Alexandre_H', 'Victoire_S',
  'Benjamin_O', 'Cécile_M', 'Rémi_84', 'Charline', 'Etienne_P',
  'Fanny_34', 'Loïc_BZH', 'Morgane_K', 'Arnaud_67', 'Sabrina_Z',
  'Yohan_TV', 'Hélène_V', 'Dorian_FR', 'Élodie_13', 'Téo_Nexus',
];

const BOT_WRONG_FREE_ANSWERS = [
  'Je passe',
  'Aucune idée',
  'Peut-être',
  '42',
  'Paris ?',
  'Hésitation',
  'Trop dur !',
];

const TWITCH_SIM_ALLOWED_LOGINS = new Set(['jetrox_']);

const TWITCH_SIM_VIEWERS = TEST_BOT_NAMES.map((displayName, idx) => {
  const login =
    displayName
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '') || `viewer_${idx + 1}`;
  return {
    twitchUserId: `sim-${String(idx + 1).padStart(3, '0')}`,
    login,
    displayName,
  };
});

const TWITCH_SIM_LOBBY_MESSAGES = [
  'Salut le stream !',
  'Chaud pour le quiz !',
  'Let’s gooo !',
  'On est là !',
  'Bonne chance tout le monde',
  'Prêt à tryhard !',
  'Team culture G ce soir',
  'Lance quand tu veux !',
  'Je vise le top 1 ce soir',
  'C’est parti pour la win',
  'Hype !!',
  'Le chat va tout casser',
];

const MAX_AVATAR_CACHE_SIZE = 25000;
const twitchAvatarCache = new Map<string, string>();
const twitchAvatarFailedUntil = new Map<string, number>();

function setTwitchAvatarCache(twitchUserId: string, imageUrl: string) {
  if (twitchAvatarCache.size >= MAX_AVATAR_CACHE_SIZE) {
    const oldestKey = twitchAvatarCache.keys().next().value;
    if (oldestKey) twitchAvatarCache.delete(oldestKey);
  }
  twitchAvatarCache.set(twitchUserId, imageUrl);
}

function getFallbackAvatarUrl(seed: string): string {
  const safeSeed = encodeURIComponent(seed.trim().toLowerCase() || 'viewer');
  return `/api/media/avatar/${safeSeed}.svg`;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildTwitchAvatarSvg(rawSeed: string): string {
  const seed = rawSeed.trim() || 'viewer';
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  const palettes: Array<[string, string, string, string]> = [
    ['#2E3546', '#151A24', '#E2E8F0', '#94A3B8'],
    ['#363046', '#1A1726', '#EDE9FE', '#A78BFA'],
    ['#3A3224', '#1A1610', '#F5E1AE', '#D4AF5A'],
    ['#253740', '#121C22', '#E0F2FE', '#6495B0'],
    ['#263A34', '#121D1A', '#D1FAE5', '#5A9E86'],
    ['#3B2D36', '#1B1419', '#F1E4EA', '#A87D93'],
  ];
  const [c1, c2, fg, rim] = palettes[hash % palettes.length];
  const cleanLabel = seed.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const initials = escapeXml((cleanLabel.slice(0, 2) || 'TW'));

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" role="img" aria-label="${escapeXml(seed)}">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${c1}"/>
      <stop offset="100%" stop-color="${c2}"/>
    </linearGradient>
    <linearGradient id="sheen" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0"/>
      <stop offset="50%" stop-color="#FFFFFF" stop-opacity="0.14"/>
      <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <rect width="96" height="96" rx="20" fill="url(#bg)"/>
  <rect x="2" y="2" width="92" height="92" rx="18" fill="none" stroke="${rim}" stroke-opacity="0.36" stroke-width="1.5"/>
  <rect x="10" y="3" width="76" height="2" rx="1" fill="url(#sheen)"/>
  <text x="48" y="57" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="30" font-weight="800" letter-spacing="1.5" fill="${fg}">${initials}</text>
</svg>`;
}

interface PlayerSubmission {
  optionIndex?: number;
  freeText?: string;
  orderedIds?: string[];
  orderCorrectCount?: number;
  orderTotalCount?: number;
  mapPin?: MapPinCoords;
  mapDistanceKm?: number;
  mapInRadius?: boolean;
  mapDeptMatched?: boolean;
  movieFramesUsed?: number;
  submittedAt: number;
  isCorrect: boolean;
  pointsEarned: number;
  answerText: string;
}

interface InternalPlayer extends PlayerInfo {
  socketId: string | null;
  ip?: string;
  isBot?: boolean;
  isTwitchViewer?: boolean;
  pendingFreeDraft?: { questionId: string; text: string };
  pendingOrderDraft?: { questionId: string; orderedIds: string[] };
  pendingMapDraft?: { questionId: string; lat: number; lng: number };
  futRevealed?: { questionId: string; keys: FutRevealKey[] };
  movieFrameRevealed?: { questionId: string; revealedCount: number };
  disconnectTimer?: ReturnType<typeof setTimeout>;
  lastSentMeSnapshot?: PlayerInfo;
}

interface InternalRoom {
  code: string;
  mode: RoomMode;
  streamerChannel?: string;
  streamerAvatarUrl?: string;
  twitchConnected?: boolean;
  twitchStatusText?: string;
  twitchAccessToken?: string;
  twitchUserId?: string;
  twitchViewerCount?: number;
  twitchStreamLive?: boolean;
  twitchViewerPollTimer?: ReturnType<typeof setInterval>;
  twitchClient?: TwitchIrcClient;
  phase: RoomPhase;
  settings: RoomSettings;
  players: Map<string, InternalPlayer>;
  chat: ChatMessage[];
  locked?: boolean;
  chatLocked?: boolean;
  paused?: boolean;
  pausedRemainingMs?: number | null;
  kickedPlayers?: Map<string, KickedPlayerRecord>;
  kickedIps?: Set<string>;
  kickedNicknames?: Set<string>;
  customQuestions: QuizQuestion[];
  sessionBlindtestQuestions?: QuizQuestion[];
  sessionBlindtestVersion?: number;
  useCustomBankOnly: boolean;
  deck: QuizQuestion[];
  usedQuestionIds: Set<string>;
  currentQuestionIndex: number;
  countdownEndsAt: number | null;
  questionStartedAt: number | null;
  questionEndsAt: number | null;
  submissions: Map<string, PlayerSubmission>;
  reveal: RevealPayload | null;
  fullRevealResults?: PlayerRoundResult[];
  isTestRoom?: boolean;
  canTestBots?: boolean;
  isNormalTestBots?: boolean;
  isStarting?: boolean;
  isTwitchTestSim?: boolean;
  gameRunId?: string;
  gameStartedAt?: number;
  playedQuestionsCount?: number;
  historySaved?: boolean;
  autoRavusEligible?: boolean;
  autoRavusQuestionIds?: string[];
  winnerHistory?: StreamerWinnerEntry[];
  twitchSimLobbyTimer?: ReturnType<typeof setInterval>;
  testAutoStartTimer?: ReturnType<typeof setTimeout>;
  testAutoNoticeTimer?: ReturnType<typeof setTimeout>;
  botTimers: ReturnType<typeof setTimeout>[];
  broadcastThrottleTimer?: ReturnType<typeof setTimeout>;
  lastBroadcastAt?: number;
  lobbyPresenceTimer?: ReturnType<typeof setTimeout>;
  lastLobbyPresenceAt?: number;
  lastLobbyPreviewSig?: string;
  lastLobbyCountsSig?: string;
  questionProgressTimer?: ReturnType<typeof setTimeout>;
  lastQuestionProgressAt?: number;
  lastProgressCounts?: {
    questionIndex: number;
    connected: number;
    answered: number;
    top10Key: string;
  };
  stateRev: number;
  playersRev: number;
  lastBroadcastPlayers?: Map<string, PlayerInfo>;
  lastBroadcastPlayerOrder?: string[];
  lastBroadcastSettings?: RoomSettings;
  lastBroadcastSettingsMeta?: {
    customBankCount: number;
    useCustomBankOnly: boolean;
    availableQuestionsCount: number;
    ravusQuestionsCount: number;
    catCountsSig: string;
    diffCountsSig: string;
  };
  settingsBroadcastTimer?: ReturnType<typeof setTimeout>;
  pendingSettingsIncludeCounts?: boolean;
  lastHostSettingsSeq?: number;
  lastBroadcastHostSettingsSeq?: number;
  avatarBatchQueue?: Map<string, string>;
  avatarBatchTimer?: ReturnType<typeof setTimeout>;
  avatarRateLimitedUntil?: number;
  pendingChatBatch?: ChatMessage[];
  chatBatchTimer?: ReturnType<typeof setTimeout>;
  cachedQuestionStatsKey?: string;
  cachedQuestionStats?: {
    ravusQuestionsCount: number;
    matchingCount: number;
    matchingQuestionIds: string[];
    categoryCounts: Record<string, number>;
    blindtestV2GenreCounts: Record<string, number>;
    orderMusicGenreCounts: Record<string, number>;
    difficultyCounts: Record<QuestionDifficulty, number>;
  };
  cachedAmbiguousKey?: string;
  cachedAmbiguousWords?: Set<string>;
  cachedSortedPlayers?: InternalPlayer[];
  leaderboardDirty?: boolean;
  countdownTimer?: ReturnType<typeof setTimeout>;
  questionTimer?: ReturnType<typeof setTimeout>;
  autoAdvanceTimer?: ReturnType<typeof setTimeout>;
  cleanupTimer?: ReturnType<typeof setTimeout>;
  closingAt?: number;
  createdAt: number;
}

const AUTO_RAVUS_MIN_PLAYERS = 80;
const rooms = new Map<string, InternalRoom>();

function generateRoomCode(): string {
  for (let attempt = 0; attempt < 100; attempt++) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return Math.random().toString(36).substring(2, 6).toUpperCase();
}

function generateId(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

let postgresQuestions: QuizQuestion[] = [];
let runtimeFallbackQuestions: QuizQuestion[] = ensureUniqueShortIds([
  ...PROTOTYPE_QUESTIONS,
  ...MOVIE_FRAMES_QUESTIONS,
  ...SERIES_FRAMES_QUESTIONS,
  ...MOVIE_ORDER_QUESTIONS,
]);
let globalAmbiguousAnswerWords = buildAmbiguousAnswerWords(PROTOTYPE_QUESTIONS);
let questionBankVersion = 1;
let deezerCacheVersion = 1;
let postgresStatus: PostgresLoadStatus = {
  configured: false,
  connected: false,
  tableName: null,
  loadedCount: 0,
  error: null,
};

function getGlobalQuestionBank(): QuizQuestion[] {
  if (postgresQuestions.length === 0) {
    return runtimeFallbackQuestions;
  }
  const extraDefaults: QuizQuestion[] = [];
  if (!postgresQuestions.some((q) => q.category === 'Blindtest V2 (Bêta)')) {
    extraDefaults.push(
      ...PROTOTYPE_QUESTIONS.filter((q) => q.category === 'Blindtest V2 (Bêta)'),
    );
  }
  if (!postgresQuestions.some((q) => q.category === MAP_COUNTRY_CATEGORY)) {
    extraDefaults.push(...MAP_QUESTIONS);
  }
  if (!postgresQuestions.some((q) => q.category === MAP_FRANCE_CATEGORY)) {
    extraDefaults.push(...FRANCE_MAP_QUESTIONS);
  }
  if (!postgresQuestions.some((q) => q.category === COUNTRY_SHAPE_CATEGORY)) {
    extraDefaults.push(...COUNTRY_SHAPE_QUESTIONS);
  }
  if (!postgresQuestions.some((q) => q.category === FUT_CARD_CATEGORY)) {
    extraDefaults.push(...FUT_CARD_QUESTIONS);
  }
  if (!postgresQuestions.some((q) => q.category === GUESS_SCORE_CATEGORY)) {
    extraDefaults.push(...GUESS_SCORE_QUESTIONS);
  }
  if (!postgresQuestions.some((q) => q.category === MOVIE_FRAMES_CATEGORY)) {
    extraDefaults.push(...MOVIE_FRAMES_QUESTIONS);
  }
  if (!postgresQuestions.some((q) => q.category === SERIES_FRAMES_CATEGORY)) {
    extraDefaults.push(...SERIES_FRAMES_QUESTIONS);
  }
  if (!postgresQuestions.some((q) => q.category === ORDER_MOVIE_CATEGORY)) {
    extraDefaults.push(...MOVIE_ORDER_QUESTIONS);
  }
  if (extraDefaults.length === 0) {
    return postgresQuestions;
  }
  return ensureUniqueShortIds([...extraDefaults, ...postgresQuestions]);
}

function getRoomQuestionPool(room: InternalRoom): QuizQuestion[] {
  if (room.useCustomBankOnly && room.customQuestions.length > 0) {
    return room.customQuestions;
  }
  const baseBank = getGlobalQuestionBank();
  const sessionBt = room.sessionBlindtestQuestions ?? [];
  if (sessionBt.length > 0) {
    const baseWithoutProtoBeta = baseBank.filter((q) => !q.id.startsWith('proto-btv2-'));
    return [...room.customQuestions, ...sessionBt, ...baseWithoutProtoBeta];
  }
  return [...room.customQuestions, ...baseBank];
}

function getRoomAmbiguousWords(room: InternalRoom): Set<string> {
  const sessionBtCount = room.sessionBlindtestQuestions?.length ?? 0;
  if (room.customQuestions.length === 0 && !room.useCustomBankOnly && sessionBtCount === 0) {
    return globalAmbiguousAnswerWords;
  }
  const cacheKey = `${questionBankVersion}:${room.useCustomBankOnly ? 1 : 0}:${room.customQuestions.length}:${sessionBtCount}`;
  if (room.cachedAmbiguousKey === cacheKey && room.cachedAmbiguousWords) {
    return room.cachedAmbiguousWords;
  }
  const computed = buildAmbiguousAnswerWords(getRoomQuestionPool(room));
  room.cachedAmbiguousKey = cacheKey;
  room.cachedAmbiguousWords = computed;
  return computed;
}

function getCategoryCounts(pool: QuizQuestion[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const q of pool) {
    counts[q.category] = (counts[q.category] || 0) + 1;
  }
  return counts;
}

function normalizeQuestionDifficulty(d?: QuestionDifficulty): QuestionDifficulty {
  return d === 'facile' || d === 'moyen' || d === 'difficile' ? d : 'moyen';
}

function getDifficultyCounts(
  pool: QuizQuestion[],
  selectedCategories: Set<string>,
): Record<QuestionDifficulty, number> {
  const counts: Record<QuestionDifficulty, number> = {
    facile: 0,
    moyen: 0,
    difficile: 0,
  };
  for (const q of pool) {
    if (selectedCategories.has(q.category)) {
      counts[normalizeQuestionDifficulty(q.difficulty)] += 1;
    }
  }
  return counts;
}

function filterQuestionsBySettings(
  pool: QuizQuestion[],
  settings: RoomSettings,
): QuizQuestion[] {
  const catSet = new Set(settings.selectedCategories);
  const diffSet = new Set(
    settings.selectedDifficulties !== undefined
      ? settings.selectedDifficulties
      : ALL_DIFFICULTIES,
  );
  return pool.filter((q) => {
    if (settings.ravusMode && q.isRavus) return false;
    return catSet.has(q.category) && diffSet.has(normalizeQuestionDifficulty(q.difficulty));
  });
}

function getFutBasePointsForDifficulty(difficulty?: QuestionDifficulty): number {
  const d = normalizeQuestionDifficulty(difficulty);
  if (d === 'facile') return 7;
  if (d === 'difficile') return 10;
  return 8;
}

function getFutPenaltyForPlayer(player: InternalPlayer, question: QuizQuestion): number {
  if (!question.futPlayerId) return 0;
  if (!player.futRevealed || player.futRevealed.questionId !== question.id) return 0;
  return computeFutTotalPenalty(player.futRevealed.keys);
}

function getMovieFramesUsedForPlayer(player: InternalPlayer, question: QuizQuestion): number {
  if (!question.movieFrameId) return 1;
  if (!player.movieFrameRevealed || player.movieFrameRevealed.questionId !== question.id) return 1;
  return Math.max(1, Math.min(MOVIE_FRAME_COUNT, player.movieFrameRevealed.revealedCount));
}

function getMovieFramePenaltyForPlayer(player: InternalPlayer, question: QuizQuestion): number {
  if (!question.movieFrameId) return 0;
  return getMovieFrameCumulativePenalty(getMovieFramesUsedForPlayer(player, question));
}

function sanitizeQuestion(q: QuizQuestion, speedBonusEnabled = true): SanitizedQuestion {
  return {
    id: q.id,
    shortId: q.shortId ?? deriveShortIdFromSeed(q.id),
    theme: q.theme,
    category: q.category,
    difficulty: normalizeQuestionDifficulty(q.difficulty),
    prompt: q.prompt,
    answerMode: q.answerMode,
    mediaType: q.mediaType ?? 'none',
    mediaUrl: q.mediaUrl,
    options: q.answerMode === 'qcm' ? q.options : undefined,
    orderItems:
      q.answerMode === 'order' && q.orderItems
        ? q.orderItems.map(
            ({ rank: _rank, metricValue: _mv, metricDisplay: _md, ...rest }) => rest,
          )
        : undefined,
    orderGenreLabel: q.answerMode === 'order' ? q.orderGenreLabel : undefined,
    orderCriterion: q.answerMode === 'order' ? q.orderCriterion : undefined,
    orderMovieTheme: q.answerMode === 'order' ? q.orderMovieTheme : undefined,
    mapKind:
      q.answerMode === 'map'
        ? isFranceMapQuestion(q)
          ? 'france'
          : 'world'
        : undefined,
    mapToleranceKm:
      q.answerMode === 'map' && isFranceMapQuestion(q)
        ? getFranceToleranceKm(q.mapToleranceKm, q.difficulty)
        : undefined,
    shapeCountryId: q.shapeCountryId,
    futCardClues: q.futPlayerId
      ? getFutCardCluesById(
          q.futPlayerId,
          getFutBasePointsForDifficulty(q.difficulty),
          speedBonusEnabled ? 3 : 0,
        )
      : undefined,
    guessScoreMatch: q.guessScoreId ? getGuessScoreMatchById(q.guessScoreId) : undefined,
    movieFrameClues: q.movieFrameId
      ? buildMovieFrameClues(
          getFutBasePointsForDifficulty(q.difficulty),
          speedBonusEnabled ? 3 : 0,
          1,
          isSeriesFramesQuestion(q) ? 'series' : 'movie',
        )
      : undefined,
    author: q.author,
  };
}

function shuffleOrderQuestionItems(q: QuizQuestion): QuizQuestion {
  if (q.answerMode !== 'order' || !q.orderItems || q.orderItems.length < 2) {
    return q;
  }
  const shuffled = shuffle(q.orderItems);
  if (
    q.correctOrderIds &&
    q.correctOrderIds.length === shuffled.length &&
    shuffled.every((item, idx) => item.id === q.correctOrderIds![idx])
  ) {
    [shuffled[0], shuffled[1]] = [shuffled[1], shuffled[0]];
  }
  return {
    ...q,
    orderItems: shuffled,
  };
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildBalancedDeck(pool: QuizQuestion[], count: number): QuizQuestion[] {
  if (pool.length === 0 || count <= 0) return [];
  const targetCount = Math.min(count, pool.length);

  // 1. Group questions by category and shuffle each bucket
  const buckets = new Map<string, QuizQuestion[]>();
  const categoryTheme = new Map<string, string>();
  for (const q of pool) {
    const cat = q.category || 'Autres';
    if (!buckets.has(cat)) {
      buckets.set(cat, []);
      categoryTheme.set(cat, q.theme || 'Autres');
    }
    buckets.get(cat)!.push(q);
  }
  // Weighted shuffle (Efraimidis–Spirakis) returning items sorted ascending by key
  // so bucket.pop() draws highest-weight items first without replacement.
  const weightedShuffleForPop = (
    items: QuizQuestion[],
    getWeight: (q: QuizQuestion) => number,
  ): QuizQuestion[] => {
    return items
      .map((item) => {
        const w = Math.max(getWeight(item), 1e-6);
        const u = Math.max(Math.random(), 1e-12);
        return { item, key: Math.pow(u, 1 / w) };
      })
      .sort((a, b) => a.key - b.key)
      .map((entry) => entry.item);
  };

  for (const [cat, list] of buckets.entries()) {
    if (cat === COUNTRY_SHAPE_CATEGORY) {
      buckets.set(cat, weightedShuffleForPop(list, getCountryShapeWeight));
    } else {
      buckets.set(cat, shuffle(list));
    }
  }

  // 2. Group categories by theme so smaller games sample evenly across themes & categories
  const byTheme = new Map<string, string[]>();
  for (const cat of buckets.keys()) {
    const theme = categoryTheme.get(cat) || 'Autres';
    if (!byTheme.has(theme)) byTheme.set(theme, []);
    byTheme.get(theme)!.push(cat);
  }
  const themeOrder = shuffle(Array.from(byTheme.keys()));
  for (const theme of themeOrder) {
    byTheme.set(theme, shuffle(byTheme.get(theme)!));
  }

  const interleavedCategories: string[] = [];
  let added = true;
  while (added) {
    added = false;
    for (const theme of themeOrder) {
      const catList = byTheme.get(theme);
      if (catList && catList.length > 0) {
        interleavedCategories.push(catList.shift()!);
        added = true;
      }
    }
  }

  // 3. Round-robin across categories until targetCount questions are selected
  const selectedByCategory = new Map<string, QuizQuestion[]>();
  let pickedCount = 0;
  let roundOrder = [...interleavedCategories];

  while (pickedCount < targetCount && roundOrder.length > 0) {
    const nextRound: string[] = [];
    for (const cat of roundOrder) {
      if (pickedCount >= targetCount) break;
      const bucket = buckets.get(cat);
      if (!bucket || bucket.length === 0) continue;
      const q = bucket.pop()!;
      if (!selectedByCategory.has(cat)) selectedByCategory.set(cat, []);
      selectedByCategory.get(cat)!.push(q);
      pickedCount += 1;
      if (bucket.length > 0) nextRound.push(cat);
    }
    roundOrder = shuffle(nextRound);
  }

  // Shuffle selected items inside weighted categories so easy/medium/hard
  // stay naturally interleaved rather than front-loaded in draw order.
  const shapeSelected = selectedByCategory.get(COUNTRY_SHAPE_CATEGORY);
  if (shapeSelected && shapeSelected.length > 1) {
    selectedByCategory.set(COUNTRY_SHAPE_CATEGORY, shuffle(shapeSelected));
  }

  // 4. Order selected questions randomly while avoiding consecutive questions from the same category
  const ordered: QuizQuestion[] = [];
  let lastCategory: string | null = null;

  while (ordered.length < pickedCount) {
    const activeCats = Array.from(selectedByCategory.entries()).filter(
      ([, list]) => list.length > 0,
    );
    if (activeCats.length === 0) break;

    const nonRepeating = activeCats.filter(([cat]) => cat !== lastCategory);
    const candidates = nonRepeating.length > 0 ? nonRepeating : activeCats;
    const totalRemaining = candidates.reduce((sum, [, list]) => sum + list.length, 0);

    let r = Math.random() * totalRemaining;
    let chosenCat = candidates[0][0];
    for (const [cat, list] of candidates) {
      r -= list.length;
      if (r <= 0) {
        chosenCat = cat;
        break;
      }
    }

    const chosenQuestion = selectedByCategory.get(chosenCat)!.pop()!;
    ordered.push(chosenQuestion);
    lastCategory = chosenCat;
  }

  return ordered;
}

function normalizeOrderReplacementText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function pickReplacementQuestion(
  room: InternalRoom,
  skippedQuestion: QuizQuestion,
): QuizQuestion | null {
  const pool = getRoomQuestionPool(room);
  const filtered = filterQuestionsBySettings(pool, room.settings);
  const unused = filtered.filter((q) => !room.usedQuestionIds.has(q.id));
  if (unused.length === 0) return null;

  const usedOrderItemIds = new Set<string>();
  const usedOrderItemKeys = new Set<string>();
  for (const q of pool) {
    if (q.category !== ORDER_MUSIC_CATEGORY || !q.orderItems) continue;
    if (!room.usedQuestionIds.has(q.id) && !room.deck.some((dq) => dq.id === q.id)) continue;
    for (const item of q.orderItems) {
      usedOrderItemIds.add(String(item.id));
      usedOrderItemKeys.add(
        `${normalizeOrderReplacementText(item.artist)}::${normalizeOrderReplacementText(item.title)}`,
      );
    }
  }

  const deckCategoryCounts = new Map<string, number>();
  room.deck.forEach((q, idx) => {
    if (idx === room.currentQuestionIndex) return;
    deckCategoryCounts.set(q.category, (deckCategoryCounts.get(q.category) ?? 0) + 1);
  });

  const prevCat =
    room.currentQuestionIndex > 0 ? room.deck[room.currentQuestionIndex - 1]?.category : undefined;
  const nextCat =
    room.currentQuestionIndex + 1 < room.deck.length
      ? room.deck[room.currentQuestionIndex + 1]?.category
      : undefined;

  let bestScore = Infinity;
  let bestCandidates: QuizQuestion[] = [];

  for (const q of unused) {
    const countInDeck = deckCategoryCounts.get(q.category) ?? 0;
    const sameAsSkippedPenalty = q.category === skippedQuestion.category ? 0.45 : 0;
    const adjacentPenalty =
      q.category === prevCat || q.category === nextCat ? 0.25 : 0;
    let orderOverlapPenalty = 0;
    if (q.category === ORDER_MUSIC_CATEGORY && q.orderItems) {
      const hasOverlap = q.orderItems.some(
        (item) =>
          usedOrderItemIds.has(String(item.id)) ||
          usedOrderItemKeys.has(
            `${normalizeOrderReplacementText(item.artist)}::${normalizeOrderReplacementText(item.title)}`,
          ),
      );
      if (hasOverlap) orderOverlapPenalty = 1000;
    }
    const score = countInDeck + sameAsSkippedPenalty + adjacentPenalty + orderOverlapPenalty;

    if (score < bestScore - 1e-6) {
      bestScore = score;
      bestCandidates = [q];
    } else if (Math.abs(score - bestScore) <= 1e-6) {
      bestCandidates.push(q);
    }
  }

  const totalWeight = bestCandidates.reduce(
    (sum, q) => sum + (q.category === COUNTRY_SHAPE_CATEGORY ? getCountryShapeWeight(q) : 1),
    0,
  );
  if (totalWeight <= 0) return bestCandidates[0] ?? unused[0];
  let r = Math.random() * totalWeight;
  for (const q of bestCandidates) {
    r -= q.category === COUNTRY_SHAPE_CATEGORY ? getCountryShapeWeight(q) : 1;
    if (r <= 0) return q;
  }
  return bestCandidates[bestCandidates.length - 1] ?? unused[0];
}

function comparePlayersForLeaderboard(a: InternalPlayer, b: InternalPlayer): number {
  if (b.score !== a.score) return b.score - a.score;
  return a.nickname < b.nickname ? -1 : a.nickname > b.nickname ? 1 : 0;
}

function getSortedRoomPlayers(room: InternalRoom): InternalPlayer[] {
  if (!room.cachedSortedPlayers || room.leaderboardDirty) {
    room.cachedSortedPlayers = Array.from(room.players.values()).sort(
      comparePlayersForLeaderboard,
    );
    room.leaderboardDirty = false;
  }
  return room.cachedSortedPlayers;
}

function addPlayerToRoom(room: InternalRoom, player: InternalPlayer) {
  room.players.set(player.id, player);
  if (
    room.phase === 'QUESTION' &&
    player.score === 0 &&
    room.cachedSortedPlayers &&
    !room.leaderboardDirty &&
    room.cachedSortedPlayers.length >= 25
  ) {
    room.cachedSortedPlayers.push(player);
  } else {
    room.leaderboardDirty = true;
  }
}

function getCachedQuestionStats(room: InternalRoom) {
  const diffs = room.settings.selectedDifficulties ?? ALL_DIFFICULTIES;
  const btGenres = room.settings.blindtestV2Genres ?? ALL_BLINDTEST_V2_GENRE_IDS;
  const orderGenres = room.settings.orderMusicGenres ?? ALL_BLINDTEST_V2_GENRE_IDS;
  const sessionBtCount = room.sessionBlindtestQuestions?.length ?? 0;
  const sessionBtVersion = room.sessionBlindtestVersion ?? 0;
  const orderCriterion = room.settings.orderMusicCriterion ?? 'mixed';
  const btAnswerMode = room.settings.blindtestV2AnswerMode ?? 'mixed';
  const btGuessTarget = room.settings.blindtestV2GuessTarget ?? 'artist';
  const statsKey = `${questionBankVersion}:${deezerCacheVersion}:${sessionBtVersion}:${sessionBtCount}:${room.mode}:${room.useCustomBankOnly ? 1 : 0}:${room.customQuestions.length}:${room.settings.ravusMode ? 1 : 0}:${room.settings.selectedCategories.join('\u0001')}:${diffs.join(',')}:${btGenres.join(',')}:${btAnswerMode}:${btGuessTarget}:${orderGenres.join(',')}:${orderCriterion}`;
  if (room.cachedQuestionStatsKey === statsKey && room.cachedQuestionStats) {
    return room.cachedQuestionStats;
  }

  const rawPool = getRoomQuestionPool(room);
  const useAutoDeezer = !(room.useCustomBankOnly && room.customQuestions.length > 0);
  const pool = useAutoDeezer
    ? rawPool.filter((q) => !q.id.startsWith('proto-btv2-'))
    : rawPool;
  const effectivePool = room.settings.ravusMode
    ? pool.filter((q) => !q.isRavus)
    : pool;
  const deezerRavusIds = getDeezerRavusIdSet();
  const excludedDeezerIds = room.settings.ravusMode ? deezerRavusIds : undefined;
  const deezerRavusCount = useAutoDeezer ? getLoadedDeezerRavusCount(deezerRavusIds) : 0;
  const ravusQuestionsCount = pool.filter((q) => q.isRavus).length + deezerRavusCount;
  const selectedSet = new Set(
    room.mode === 'streamer'
      ? room.settings.selectedCategories.filter((c) => !STREAMER_DISABLED_CATEGORIES.has(c))
      : room.settings.selectedCategories,
  );
  const effectiveSettings =
    room.mode === 'streamer'
      ? { ...room.settings, selectedCategories: Array.from(selectedSet) }
      : room.settings;
  const matchingQuestions = filterQuestionsBySettings(pool, effectiveSettings);
  const categoryCounts = getCategoryCounts(effectivePool);
  const difficultyCounts = getDifficultyCounts(effectivePool, selectedSet);

  let matchingCount = matchingQuestions.length;
  let blindtestV2GenreCounts: Record<string, number> = {};
  let orderMusicGenreCounts: Record<string, number> = {};

  if (useAutoDeezer) {
    const allDiffsSelected = diffs.length === ALL_DIFFICULTIES.length;
    const btSummary = getBlindtestV2StatsSummary(btGenres, diffs, excludedDeezerIds);
    blindtestV2GenreCounts = btSummary.genreCounts;
    const staticBtAllCount = categoryCounts['Blindtest V2 (Bêta)'] ?? 0;
    const dynamicAllDiffs = allDiffsSelected
      ? btSummary.totalSelectedCount
      : getBlindtestV2StatsSummary(
          btGenres,
          ALL_DIFFICULTIES,
          excludedDeezerIds,
        ).totalSelectedCount;
    categoryCounts['Blindtest V2 (Bêta)'] = staticBtAllCount + dynamicAllDiffs;

    if (selectedSet.has('Blindtest V2 (Bêta)')) {
      matchingCount += btSummary.totalSelectedCount;
      difficultyCounts.facile += btSummary.difficultyCounts.facile;
      difficultyCounts.moyen += btSummary.difficultyCounts.moyen;
      difficultyCounts.difficile += btSummary.difficultyCounts.difficile;
    }

    const orderStats = getOrderMusicAvailableStats(orderGenres, diffs, excludedDeezerIds);
    orderMusicGenreCounts = orderStats.genreCounts;
    const orderAllDiffsCount = allDiffsSelected
      ? orderStats.totalRounds
      : getOrderMusicAvailableStats(
          orderGenres,
          ALL_DIFFICULTIES,
          excludedDeezerIds,
        ).totalRounds;
    categoryCounts[ORDER_MUSIC_CATEGORY] = orderAllDiffsCount;
    if (selectedSet.has(ORDER_MUSIC_CATEGORY)) {
      matchingCount += orderStats.matchingRounds;
      difficultyCounts.facile += orderStats.difficultyCounts.facile;
      difficultyCounts.moyen += orderStats.difficultyCounts.moyen;
      difficultyCounts.difficile += orderStats.difficultyCounts.difficile;
    }
  }

  const stats = {
    ravusQuestionsCount,
    matchingCount,
    matchingQuestionIds: matchingQuestions.map((q) => q.id),
    categoryCounts,
    blindtestV2GenreCounts,
    orderMusicGenreCounts,
    difficultyCounts,
  };
  room.cachedQuestionStatsKey = statsKey;
  room.cachedQuestionStats = stats;
  return stats;
}

function toCompactPlayerInfo(
  p: InternalPlayer,
  rank: number,
  hasAnswered: boolean,
): PlayerInfo {
  const info: PlayerInfo = {
    id: p.id,
    nickname: p.nickname,
    isHost: p.isHost,
    connected: p.connected,
    score: p.score,
    streak: p.streak,
    lastDelta: p.lastDelta,
    hasAnsweredCurrent: hasAnswered,
    lastAnswerCorrect: p.lastAnswerCorrect,
    rank,
  };
  if (p.twitchLogin) info.twitchLogin = p.twitchLogin;
  if (p.avatarUrl) info.avatarUrl = p.avatarUrl;
  if (p.isBot) info.isBot = true;
  if (p.isTwitchViewer) info.isTwitchViewer = true;
  return info;
}

function cloneRoomSettings(settings: RoomSettings): RoomSettings {
  return {
    ...settings,
    selectedCategories: [...settings.selectedCategories],
    selectedDifficulties: settings.selectedDifficulties ? [...settings.selectedDifficulties] : undefined,
    blindtestV2Genres: settings.blindtestV2Genres ? [...settings.blindtestV2Genres] : undefined,
    orderMusicGenres: settings.orderMusicGenres ? [...settings.orderMusicGenres] : undefined,
  };
}

function arraysEqual(a?: unknown[], b?: unknown[]): boolean {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function diffPlayerInfo(prev: PlayerInfo, next: PlayerInfo): PlayerDeltaPatch | null {
  const patch: PlayerDeltaPatch = { id: next.id };
  let changed = false;

  if (prev.nickname !== next.nickname) {
    patch.nickname = next.nickname;
    changed = true;
  }
  if (prev.twitchLogin !== next.twitchLogin) {
    patch.twitchLogin = next.twitchLogin;
    changed = true;
  }
  if (prev.avatarUrl !== next.avatarUrl) {
    patch.avatarUrl = next.avatarUrl;
    changed = true;
  }
  if (prev.isHost !== next.isHost) {
    patch.isHost = next.isHost;
    changed = true;
  }
  if (Boolean(prev.isBot) !== Boolean(next.isBot)) {
    patch.isBot = Boolean(next.isBot);
    changed = true;
  }
  if (Boolean(prev.isTwitchViewer) !== Boolean(next.isTwitchViewer)) {
    patch.isTwitchViewer = Boolean(next.isTwitchViewer);
    changed = true;
  }
  if (prev.connected !== next.connected) {
    patch.connected = next.connected;
    changed = true;
  }
  if (prev.score !== next.score) {
    patch.score = next.score;
    changed = true;
  }
  if (prev.streak !== next.streak) {
    patch.streak = next.streak;
    changed = true;
  }
  if (prev.lastDelta !== next.lastDelta) {
    patch.lastDelta = next.lastDelta;
    changed = true;
  }
  if (prev.hasAnsweredCurrent !== next.hasAnsweredCurrent) {
    patch.hasAnsweredCurrent = next.hasAnsweredCurrent;
    changed = true;
  }
  if (prev.lastAnswerCorrect !== next.lastAnswerCorrect) {
    patch.lastAnswerCorrect = next.lastAnswerCorrect;
    changed = true;
  }
  if (prev.rank !== next.rank) {
    patch.rank = next.rank;
    changed = true;
  }

  return changed ? patch : null;
}

function getTargetPreviewPlayers(
  room: InternalRoom,
  sortedAll: InternalPlayer[],
): PlayerInfo[] {
  const limit =
    room.phase === 'QUESTION' || room.phase === 'REVEAL'
      ? 10
      : room.phase === 'FINISHED'
        ? 30
        : 24;
  if (room.phase === 'LOBBY') {
    return getLobbyPreviewPlayers(room, limit);
  }
  return sortedAll
    .slice(0, limit)
    .map((p, idx) => toCompactPlayerInfo(p, idx + 1, room.submissions.has(p.id)));
}

function setBroadcastPlayersSnapshot(room: InternalRoom, players: PlayerInfo[]) {
  const map = new Map<string, PlayerInfo>();
  const order: string[] = [];
  for (const p of players) {
    map.set(p.id, { ...p });
    order.push(p.id);
  }
  room.lastBroadcastPlayers = map;
  room.lastBroadcastPlayerOrder = order;
}

function computePlayersDelta(
  room: InternalRoom,
  targetPlayers: PlayerInfo[],
  opts?: { resetAll?: boolean; resetRoundFlags?: boolean },
): PlayersDeltaPayload | undefined {
  if (!room.lastBroadcastPlayers) {
    room.lastBroadcastPlayers = new Map();
    room.lastBroadcastPlayerOrder = [];
  } else if (opts?.resetAll) {
    for (const cached of room.lastBroadcastPlayers.values()) {
      cached.score = 0;
      cached.streak = 0;
      cached.lastDelta = 0;
      cached.hasAnsweredCurrent = false;
      cached.lastAnswerCorrect = null;
    }
  } else if (opts?.resetRoundFlags) {
    for (const cached of room.lastBroadcastPlayers.values()) {
      cached.hasAnsweredCurrent = false;
      cached.lastDelta = 0;
      cached.lastAnswerCorrect = null;
    }
  }

  const nextOrder = targetPlayers.map((p) => p.id);
  const orderChanged = !arraysEqual(room.lastBroadcastPlayerOrder, nextOrder);
  const upserts: PlayerDeltaPatch[] = [];

  for (const nextP of targetPlayers) {
    const prevP = room.lastBroadcastPlayers.get(nextP.id);
    if (!prevP) {
      upserts.push({ ...nextP });
    } else {
      const patch = diffPlayerInfo(prevP, nextP);
      if (patch) upserts.push(patch);
    }
  }

  if (!orderChanged && upserts.length === 0) {
    return undefined;
  }

  const prevPlayersRev = room.playersRev;
  room.playersRev += 1;
  setBroadcastPlayersSnapshot(room, targetPlayers);

  return {
    prevPlayersRev,
    playersRev: room.playersRev,
    order: nextOrder,
    ...(upserts.length > 0 ? { upserts } : {}),
  };
}

function getLobbyPreviewPlayers(
  room: InternalRoom,
  limit = 24,
): PlayerInfo[] {
  const result: PlayerInfo[] = [];
  let host: InternalPlayer | undefined;
  for (const p of room.players.values()) {
    if (p.isHost) {
      host = p;
      break;
    }
  }
  if (host) {
    result.push(toCompactPlayerInfo(host, 1, room.submissions.has(host.id)));
  }
  for (const p of room.players.values()) {
    if (result.length >= limit) break;
    if (host && p.id === host.id) continue;
    result.push(toCompactPlayerInfo(p, result.length + 1, room.submissions.has(p.id)));
  }
  return result;
}

function buildRoomState(
  room: InternalRoom,
  options?: { full?: boolean; forPlayerId?: string; includeLobbyCounts?: boolean },
): RoomStatePayload {
  const full = Boolean(options?.full);
  const isLobby = room.phase === 'LOBBY';
  const sendLobbyCounts = Boolean(options?.includeLobbyCounts || isLobby);
  const includeStaticLobbyMeta = full || isLobby;
  const stats = includeStaticLobbyMeta || room.phase === 'QUESTION' ? getCachedQuestionStats(room) : null;

  let canSkipQuestion = false;
  if (room.phase === 'QUESTION' && stats) {
    for (let i = 0; i < stats.matchingQuestionIds.length; i++) {
      if (!room.usedQuestionIds.has(stats.matchingQuestionIds[i])) {
        canSkipQuestion = true;
        break;
      }
    }
  }

  const activeQuestion =
    (room.phase === 'QUESTION' || (full && room.phase === 'REVEAL')) &&
    room.deck[room.currentQuestionIndex]
      ? sanitizeQuestion(room.deck[room.currentQuestionIndex], room.settings.speedBonus)
      : undefined;

  const sortedAll = getSortedRoomPlayers(room);
  const totalPlayersCount = sortedAll.length;
  let connectedPlayersCount = 0;
  let answeredPlayersCount = 0;
  let hostPlayer: InternalPlayer | undefined;
  let myPlayer: PlayerInfo | undefined;

  for (let idx = 0; idx < sortedAll.length; idx++) {
    const p = sortedAll[idx];
    const hasAnswered = room.submissions.has(p.id);
    if (p.connected) {
      connectedPlayersCount += 1;
      if (hasAnswered) answeredPlayersCount += 1;
    }
    if (p.isHost && !hostPlayer) hostPlayer = p;
    if (options?.forPlayerId && p.id === options.forPlayerId) {
      myPlayer = toCompactPlayerInfo(p, idx + 1, hasAnswered);
    }
  }

  let players: PlayerInfo[];
  if (options?.forPlayerId && room.lastBroadcastPlayers && room.lastBroadcastPlayerOrder) {
    players = room.lastBroadcastPlayerOrder
      .map((id) => room.lastBroadcastPlayers!.get(id))
      .filter((p): p is PlayerInfo => Boolean(p))
      .map((p) => ({ ...p }));
  } else {
    players = getTargetPreviewPlayers(room, sortedAll);
    setBroadcastPlayersSnapshot(room, players);
  }

  const myRevealResult =
    options?.forPlayerId && room.phase === 'REVEAL' && room.fullRevealResults
      ? room.fullRevealResults.find((r) => r.playerId === options.forPlayerId) ?? null
      : undefined;

  const payload: RoomStatePayload = {
    rev: room.stateRev,
    playersRev: room.playersRev,
    code: room.code,
    mode: room.mode,
    phase: room.phase,
    players,
    hostPlayerId: hostPlayer?.id,
    hostNickname: hostPlayer?.nickname,
    totalPlayersCount,
    connectedPlayersCount,
    answeredPlayersCount,
    currentQuestionIndex: room.currentQuestionIndex,
    totalQuestions: room.deck.length,
    countdownEndsAt: room.countdownEndsAt,
    questionStartedAt: room.questionStartedAt,
    questionEndsAt: room.questionEndsAt,
    ...(room.paused ? { paused: true, pausedRemainingMs: room.pausedRemainingMs ?? 0 } : { paused: false, pausedRemainingMs: null }),
    ...(room.locked ? { locked: true } : { locked: false }),
    ...(room.chatLocked ? { chatLocked: true } : { chatLocked: false }),
    reveal: room.phase === 'REVEAL' ? room.reveal : null,
    serverTime: Date.now(),
  };

  if (room.mode === 'streamer') {
    payload.streamerChannel = room.streamerChannel;
    payload.streamerAvatarUrl = room.streamerAvatarUrl;
    payload.twitchConnected = room.twitchConnected;
    payload.twitchStatusText = room.twitchStatusText;
    payload.twitchViewerCount = room.twitchViewerCount;
    payload.twitchStreamLive = room.twitchStreamLive;
    if (room.isTwitchTestSim) payload.isTwitchTestSim = true;
  } else {
    if (room.canTestBots) payload.canTestBots = true;
    if (room.isNormalTestBots) payload.isNormalTestBots = true;
  }

  if (room.phase === 'QUESTION') {
    payload.canSkipQuestion = canSkipQuestion;
  }

  if (activeQuestion !== undefined) {
    payload.currentQuestion = activeQuestion;
  }

  if (myPlayer) {
    payload.myPlayer = myPlayer;
  }
  if (myRevealResult !== undefined) {
    payload.myRevealResult = myRevealResult;
  }

  if (full || isLobby) {
    payload.settings = room.settings;
    if (
      room.lastHostSettingsSeq !== undefined &&
      (room.mode === 'streamer' ||
        Boolean(options?.forPlayerId && hostPlayer && hostPlayer.id === options.forPlayerId))
    ) {
      payload.lastAckSettingsSeq = room.lastHostSettingsSeq;
    }
    payload.customBankCount = room.customQuestions.length;
    payload.useCustomBankOnly = room.useCustomBankOnly;
    if (stats) {
      payload.availableQuestionsCount = stats.matchingCount;
      const includeHostOnlyCounts =
        sendLobbyCounts &&
        (room.mode === 'streamer' ||
          Boolean(options?.forPlayerId && hostPlayer && hostPlayer.id === options.forPlayerId));
      if (includeHostOnlyCounts) {
        payload.ravusQuestionsCount = stats.ravusQuestionsCount;
        payload.categoryCounts = stats.categoryCounts;
        payload.blindtestV2GenreCounts = stats.blindtestV2GenreCounts;
        payload.orderMusicGenreCounts = stats.orderMusicGenreCounts;
        payload.difficultyCounts = stats.difficultyCounts;
      }
      if (!room.lastBroadcastSettings) {
        room.lastBroadcastSettings = cloneRoomSettings(room.settings);
        room.lastBroadcastSettingsMeta = {
          customBankCount: room.customQuestions.length,
          useCustomBankOnly: room.useCustomBankOnly,
          availableQuestionsCount: stats.matchingCount,
          ravusQuestionsCount: stats.ravusQuestionsCount,
          catCountsSig: JSON.stringify([
            stats.categoryCounts,
            stats.blindtestV2GenreCounts,
            stats.orderMusicGenreCounts,
          ]),
          diffCountsSig: JSON.stringify(stats.difficultyCounts),
        };
      }
    }
    if (full && isLobby) {
      const chatLimit = room.players.size >= 50 ? 40 : 80;
      payload.chat = room.chat.slice(-chatLimit);
    }
    if (isLobby && room.mode === 'streamer') {
      payload.winnerHistory = room.winnerHistory ?? [];
    }
  }

  return payload;
}

// Procedural 16-bit PCM WAV synthesis for prototype Blindtest & Musique audio
function synthesizeWav(notes: Array<{ freq: number; dur: number; gap?: number }>, wave: 'square' | 'triangle' = 'square'): Buffer {
  const sampleRate = 22050;
  let totalSamples = 0;
  for (const n of notes) {
    totalSamples += Math.floor((n.dur + (n.gap ?? 0.03)) * sampleRate);
  }
  const dataSize = totalSamples * 2;
  const buffer = Buffer.alloc(44 + dataSize);

  // RIFF header
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16); // PCM chunk size
  buffer.writeUInt16LE(1, 20);  // PCM format
  buffer.writeUInt16LE(1, 22);  // Mono
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);

  let offset = 44;
  for (const note of notes) {
    const noteSamples = Math.floor(note.dur * sampleRate);
    const gapSamples = Math.floor((note.gap ?? 0.03) * sampleRate);
    for (let i = 0; i < noteSamples; i++) {
      const t = i / sampleRate;
      const env = Math.min(1, i / 200) * Math.min(1, (noteSamples - i) / 400);
      let sample = 0;
      if (note.freq > 0) {
        const phase = (t * note.freq) % 1;
        if (wave === 'square') {
          sample = phase < 0.5 ? 0.28 : -0.28;
        } else {
          sample = 0.45 * (1 - 4 * Math.abs(Math.round(phase - 0.25) - (phase - 0.25)));
        }
      }
      const val = Math.max(-32767, Math.min(32767, Math.round(sample * env * 32767)));
      buffer.writeInt16LE(val, offset);
      offset += 2;
    }
    for (let i = 0; i < gapSamples; i++) {
      buffer.writeInt16LE(0, offset);
      offset += 2;
    }
  }
  return buffer;
}

const AUDIO_TRACKS: Record<string, () => Buffer> = {
  tetris: () =>
    synthesizeWav(
      [
        { freq: 659.25, dur: 0.32 }, // E5
        { freq: 493.88, dur: 0.16 }, // B4
        { freq: 523.25, dur: 0.16 }, // C5
        { freq: 587.33, dur: 0.32 }, // D5
        { freq: 523.25, dur: 0.16 }, // C5
        { freq: 493.88, dur: 0.16 }, // B4
        { freq: 440.0, dur: 0.32 },  // A4
        { freq: 440.0, dur: 0.16 },  // A4
        { freq: 523.25, dur: 0.16 }, // C5
        { freq: 659.25, dur: 0.32 }, // E5
        { freq: 587.33, dur: 0.16 }, // D5
        { freq: 523.25, dur: 0.16 }, // C5
        { freq: 493.88, dur: 0.48 }, // B4
        { freq: 523.25, dur: 0.16 }, // C5
        { freq: 587.33, dur: 0.32 }, // D5
        { freq: 659.25, dur: 0.32 }, // E5
        { freq: 523.25, dur: 0.32 }, // C5
        { freq: 440.0, dur: 0.32 },  // A4
        { freq: 440.0, dur: 0.45 },  // A4
      ],
      'square',
    ),
  beethoven: () =>
    synthesizeWav(
      [
        { freq: 392.0, dur: 0.16, gap: 0.04 }, // G4
        { freq: 392.0, dur: 0.16, gap: 0.04 }, // G4
        { freq: 392.0, dur: 0.16, gap: 0.04 }, // G4
        { freq: 311.13, dur: 0.85, gap: 0.25 }, // Eb4
        { freq: 349.23, dur: 0.16, gap: 0.04 }, // F4
        { freq: 349.23, dur: 0.16, gap: 0.04 }, // F4
        { freq: 349.23, dur: 0.16, gap: 0.04 }, // F4
        { freq: 293.66, dur: 0.95, gap: 0.1 }, // D4
      ],
      'triangle',
    ),
  zelda: () =>
    synthesizeWav(
      [
        { freq: 440.0, dur: 0.15 },  // A4
        { freq: 466.16, dur: 0.15 }, // Bb4
        { freq: 493.88, dur: 0.15 }, // B4
        { freq: 523.25, dur: 0.65 }, // C5
        { freq: 0, dur: 0.15 },
        { freq: 523.25, dur: 0.25 }, // C5
        { freq: 440.0, dur: 0.25 },  // A4
        { freq: 659.25, dur: 0.55 }, // E5
        { freq: 587.33, dur: 0.25 }, // D5
        { freq: 523.25, dur: 0.25 }, // C5
        { freq: 493.88, dur: 0.65 }, // B4
      ],
      'triangle',
    ),
};

const SVG_FLAGS: Record<string, string> = {
  norway: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 160">
    <rect width="220" height="160" fill="#BA0C2F"/>
    <rect x="60" width="40" height="160" fill="#FFFFFF"/>
    <rect y="60" width="220" height="40" fill="#FFFFFF"/>
    <rect x="70" width="20" height="160" fill="#00205B"/>
    <rect y="70" width="220" height="20" fill="#00205B"/>
  </svg>`,
  brazil: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 154">
    <rect width="220" height="154" fill="#009C3B"/>
    <polygon points="110,18 202,77 110,136 18,77" fill="#FFDF00"/>
    <circle cx="110" cy="77" r="34" fill="#002776"/>
    <path d="M 76 74 Q 112 58 144 82" stroke="#FFFFFF" stroke-width="5" fill="none"/>
  </svg>`,
  japan: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 150">
    <rect width="220" height="150" fill="#FFFFFF"/>
    <circle cx="110" cy="75" r="42" fill="#BC002D"/>
  </svg>`,
};

const BASE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/',
};

const STATE_COOKIE_BASE = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/auth/callback',
};

async function startServer() {
  await initAdminSchema();
  const seededCountries = await seedDefaultOrderCountryQuestionsIfNeeded();
  const seededLanguages = await seedDefaultGuessLanguageQuestionsIfNeeded();
  const seededMath = await seedDefaultMathQuestionsIfNeeded();
  const seededMap = await seedDefaultMapQuestionsIfNeeded();
  const seededFranceMap = await seedDefaultFranceMapQuestionsIfNeeded();
  const seededCountryShape = await seedDefaultCountryShapeQuestionsIfNeeded();
  const seededFutCards = await seedDefaultFutCardQuestionsIfNeeded();
  const seededHistoryOrder = await seedDefaultHistoryOrderQuestionsIfNeeded();
  const backfilledIds = await ensurePostgresQuestionIds();
  const movedFootballClubs = await migrateFootballClubsQuestionsInPostgres();
  const pgLoaded = await loadQuestionsFromPostgres();
  postgresQuestions = ensureUniqueShortIds(pgLoaded.questions);
  postgresStatus = pgLoaded.status;
  if (seededCountries) {
    console.log('[postgres] Seeded default "Range dans l\'ordre" country questions');
  }
  if (seededLanguages) {
    console.log('[postgres] Seeded default "Devine la langue" questions');
  }
  if (seededMath) {
    console.log('[postgres] Seeded default "Mathématiques" questions');
  }
  if (seededMap) {
    console.log('[postgres] Seeded default "Carte du monde" questions');
  }
  if (seededFranceMap) {
    console.log('[postgres] Seeded default "Villes de France" questions');
  }
  if (seededCountryShape) {
    console.log('[postgres] Seeded default "Devine le pays (forme)" questions');
  }
  if (seededFutCards) {
    console.log('[postgres] Seeded default "Carte FUT (FC 27)" questions');
  }
  if (seededHistoryOrder) {
    console.log('[postgres] Seeded default "Replace l\'Histoire" questions');
  }
  if (backfilledIds > 0) {
    console.log(`[postgres] Assigned permanent IDs to ${backfilledIds} questions`);
  }
  if (movedFootballClubs > 0) {
    console.log(
      `[postgres] Moved ${movedFootballClubs} Football club-career questions to "Qui suis-je ? (Foot)"`,
    );
  }
  if (postgresQuestions.length > 0) {
    globalAmbiguousAnswerWords = buildAmbiguousAnswerWords(postgresQuestions);
  }
  await initDeezerRavusIds();
  if (postgresStatus.configured) {
    console.log(
      `[postgres] connected=${postgresStatus.connected} table=${postgresStatus.tableName ?? 'none'} loaded=${postgresStatus.loadedCount}${postgresStatus.error ? ` error=${postgresStatus.error}` : ''}`,
    );
  }

  const WS_DEFLATE_THRESHOLD = 256;
  const DELTA_EVENTS = new Set([
    'room:delta',
    'lobby:presence',
    'round:progress',
    'room:settings',
    'player:me',
    'player:answered',
    'room:viewerCount',
    'room:twitchStatus',
    'room:hostChanged',
    'room:winnerHistory',
    'chat:batch',
    'chat:message',
  ]);

  const bandwidthStats = {
    startedAt: Date.now(),
    wsBytesOutRaw: 0,
    wsBytesOutCompressed: 0,
    wsMessagesOut: 0,
    wsDeltaMessagesOut: 0,
    wsFullMessagesOut: 0,
    httpBytesOut: 0,
    wsByEvent: {} as Record<string, { messages: number; bytesRaw: number; bytesCompressed: number }>,
  };

  function recordWsOutbound(event: string, payload: unknown, recipients: number) {
    if (recipients <= 0) return;
    let payloadBytes = 0;
    let compressedPayloadBytes = 0;
    try {
      const jsonStr = JSON.stringify(payload);
      payloadBytes = Buffer.byteLength(jsonStr);
      if (payloadBytes >= WS_DEFLATE_THRESHOLD) {
        compressedPayloadBytes =
          recipients > 1
            ? zlib.deflateRawSync(Buffer.from(jsonStr), { level: 2 }).length
            : Math.round(payloadBytes * 0.65);
      } else {
        compressedPayloadBytes = payloadBytes;
      }
    } catch {
      payloadBytes = 0;
      compressedPayloadBytes = 0;
    }
    const totalBytes = payloadBytes * recipients;
    const totalCompressedBytes = compressedPayloadBytes * recipients;
    bandwidthStats.wsBytesOutRaw += totalBytes;
    bandwidthStats.wsBytesOutCompressed += totalCompressedBytes;
    bandwidthStats.wsMessagesOut += recipients;
    if (DELTA_EVENTS.has(event)) {
      bandwidthStats.wsDeltaMessagesOut += recipients;
    } else if (event === 'room:state') {
      bandwidthStats.wsFullMessagesOut += recipients;
    }
    const entry = bandwidthStats.wsByEvent[event] ?? {
      messages: 0,
      bytesRaw: 0,
      bytesCompressed: 0,
    };
    entry.messages += recipients;
    entry.bytesRaw += totalBytes;
    entry.bytesCompressed += totalCompressedBytes;
    bandwidthStats.wsByEvent[event] = entry;
  }

  function emitToRoom(roomCode: string, event: string, payload: unknown) {
    const recipients = io.sockets.adapter.rooms.get(roomCode)?.size ?? 0;
    recordWsOutbound(event, payload, recipients);
    io.to(roomCode).emit(event, payload);
  }

  function emitToRoomExcept(
    roomCode: string,
    excludeSocketId: string | undefined,
    event: string,
    payload: unknown,
  ) {
    if (!excludeSocketId) {
      emitToRoom(roomCode, event, payload);
      return;
    }
    const roomSockets = io.sockets.adapter.rooms.get(roomCode);
    const total = roomSockets?.size ?? 0;
    const recipients = roomSockets?.has(excludeSocketId) ? Math.max(0, total - 1) : total;
    if (recipients <= 0) return;
    recordWsOutbound(event, payload, recipients);
    io.to(roomCode).except(excludeSocketId).emit(event, payload);
  }

  function getConnectedHostSocket(room: InternalRoom) {
    for (const p of room.players.values()) {
      if (p.isHost && p.connected && p.socketId) {
        const sock = io.sockets.sockets.get(p.socketId);
        if (sock) return sock;
      }
    }
    return null;
  }

  function emitHostLobbyCounts(room: InternalRoom) {
    if (room.phase !== 'LOBBY') return;
    const hostSock = getConnectedHostSocket(room);
    if (!hostSock) return;
    const stats = getCachedQuestionStats(room);
    emitToSocket(hostSock, 'room:settings', {
      ravusQuestionsCount: stats.ravusQuestionsCount,
      categoryCounts: stats.categoryCounts,
      blindtestV2GenreCounts: stats.blindtestV2GenreCounts,
      orderMusicGenreCounts: stats.orderMusicGenreCounts,
      difficultyCounts: stats.difficultyCounts,
    });
  }

  function emitToSocket(targetSocket: { emit: (ev: string, p: unknown) => void }, event: string, payload: unknown) {
    recordWsOutbound(event, payload, 1);
    targetSocket.emit(event, payload);
  }

  const app = express();
  app.set('trust proxy', 1);

  const LEGACY_REDIRECT_HOSTS = new Set([
    'lequizz.online',
    'www.lequizz.online',
    'le-quiz.onrender.com',
  ]);
  app.use((req, res, next) => {
    if (req.path === '/api/health' || req.path === '/api/version') {
      next();
      return;
    }
    const rawHostHeader = String(req.get('x-forwarded-host') || req.get('host') || '');
    const primaryHost = rawHostHeader.split(',')[0]?.trim().toLowerCase().replace(/:\d+$/, '') ?? '';
    if (LEGACY_REDIRECT_HOSTS.has(primaryHost)) {
      const rawUrl = req.originalUrl || '/';
      const safePath =
        rawUrl.startsWith('/') && !rawUrl.startsWith('//') && !rawUrl.startsWith('/\\')
          ? rawUrl
          : '/';
      const status = req.method === 'GET' || req.method === 'HEAD' ? 301 : 308;
      res.redirect(status, `https://le-quiz.fr${safePath}`);
      return;
    }
    next();
  });

  app.use((_req, res, next) => {
    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);
    let bytes = 0;
    res.write = ((chunk: unknown, ...args: unknown[]) => {
      if (chunk) {
        bytes += Buffer.isBuffer(chunk) ? chunk.length : Buffer.byteLength(String(chunk));
      }
      return (origWrite as (...a: unknown[]) => boolean)(chunk, ...args);
    }) as typeof res.write;
    res.end = ((chunk?: unknown, ...args: unknown[]) => {
      if (chunk && typeof chunk !== 'function') {
        bytes += Buffer.isBuffer(chunk) ? chunk.length : Buffer.byteLength(String(chunk));
      }
      bandwidthStats.httpBytesOut += bytes;
      return (origEnd as (...a: unknown[]) => typeof res)(chunk, ...args);
    }) as typeof res.end;
    next();
  });
  app.use(compression());

  const httpServer = createServer(app);
  const io = new Server(httpServer, {
    cors: { origin: true, credentials: true },
    maxHttpBufferSize: 5e6,
    perMessageDeflate: {
      threshold: WS_DEFLATE_THRESHOLD,
      zlibDeflateOptions: {
        chunkSize: 1024,
        memLevel: 7,
        level: 2,
      },
      zlibInflateOptions: {
        chunkSize: 10 * 1024,
      },
      clientNoContextTakeover: true,
      serverNoContextTakeover: true,
      serverMaxWindowBits: 15,
      concurrencyLimit: 16,
    },
    httpCompression: {
      threshold: 256,
    },
  });

  const MAINTENANCE_HTML =
    '<html>\r\n' +
    '<head><title>503 Service Temporarily Unavailable</title></head>\r\n' +
    '<body>\r\n' +
    '<center><h1>503 Service Temporarily Unavailable</h1></center>\r\n' +
    '<hr><center>nginx</center>\r\n' +
    '</body>\r\n' +
    '</html>\r\n';

  const isMaintenanceModeEnabled = (): boolean => {
    const raw = process.env['MAINTENANCE_MODE']?.trim().toLowerCase();
    return raw === 'true' || raw === '1' || raw === 'on' || raw === 'yes';
  };

  const isAllowedDuringMaintenance = (reqPath: string, method: string): boolean => {
    const lower = reqPath.toLowerCase();
    const normalized = lower.replace(/\/+$/, '') || '/';

    if (normalized === '/humograph' || normalized.startsWith('/humograph/')) {
      return true;
    }
    if (normalized === '/api/humograph' || normalized.startsWith('/api/humograph/')) {
      return true;
    }
    if (normalized === '/api/health') {
      return true;
    }

    if (method === 'GET' || method === 'HEAD') {
      if (lower.startsWith('/assets/')) {
        return !lower.endsWith('.html');
      }
      if (process.env.NODE_ENV !== 'production') {
        if (
          lower.startsWith('/@vite/') ||
          lower.startsWith('/@react-refresh') ||
          lower.startsWith('/@fs/') ||
          lower.startsWith('/@id/') ||
          lower.startsWith('/src/') ||
          lower.startsWith('/node_modules/')
        ) {
          return true;
        }
      }
      if (/\.(?:js|mjs|css|map|svg|png|jpe?g|webp|ico|woff2?|ttf|otf|webmanifest)$/.test(lower)) {
        return true;
      }
    }

    return false;
  };

  // --- Fast O(1) IP Ban cache & helpers ---
  const activeIpBansByIp = new Map<string, IpBanRecord>();

  function normalizeClientIp(raw: string | string[] | undefined | null): string | null {
    if (!raw) return null;
    const first = Array.isArray(raw) ? raw[0] : raw.split(',')[0];
    if (!first) return null;
    let ip = first.trim();
    if (!ip) return null;
    if (ip.toLowerCase().startsWith('::ffff:')) {
      ip = ip.slice(7);
    }
    if (/^\d{1,3}(?:\.\d{1,3}){3}:\d+$/.test(ip)) {
      ip = ip.replace(/:\d+$/, '');
    }
    if (ip.length > 64 || !/^[0-9a-fA-F.:]+$/.test(ip)) {
      return null;
    }
    return ip.toLowerCase();
  }

  function isLoopbackIp(ip: string | null | undefined): boolean {
    if (!ip) return true;
    return ip === '127.0.0.1' || ip === '::1' || ip === '0.0.0.0';
  }

  function getRequestClientIp(req: express.Request): string | null {
    return (
      normalizeClientIp(req.headers['cf-connecting-ip']) ||
      normalizeClientIp(req.headers['x-forwarded-for']) ||
      normalizeClientIp(req.ip) ||
      normalizeClientIp(req.socket?.remoteAddress)
    );
  }

  function getSocketClientIp(socket: { handshake: { headers: Record<string, unknown>; address?: string } }): string | null {
    const h = socket.handshake.headers;
    return (
      normalizeClientIp(h['cf-connecting-ip'] as string | string[] | undefined) ||
      normalizeClientIp(h['x-forwarded-for'] as string | string[] | undefined) ||
      normalizeClientIp(socket.handshake.address)
    );
  }

  function getActiveIpBan(ip: string | null | undefined): IpBanRecord | null {
    if (!ip) return null;
    const ban = activeIpBansByIp.get(ip);
    if (!ban) return null;
    if (ban.expiresAt && ban.expiresAt <= Date.now()) {
      activeIpBansByIp.delete(ip);
      return null;
    }
    return ban;
  }

  function escapeHtml(raw: string): string {
    return raw
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function renderBannedHtml(ban: IpBanRecord): string {
    const reason = ban.reason ? escapeHtml(ban.reason) : 'Non-respect du règlement.';
    const expiryText = ban.expiresAt
      ? `Fin du bannissement : ${escapeHtml(new Date(ban.expiresAt).toLocaleString('fr-FR'))}`
      : 'Bannissement permanent';
    return `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Accès suspendu — Le Quiz</title>
  <style>
    body { margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center; background:#090C15; color:#F1F5F9; font-family:system-ui,-apple-system,sans-serif; padding:24px; }
    .card { max-width:440px; width:100%; background:#0F1422; border:1px solid rgba(244,63,94,.28); border-radius:16px; padding:28px; text-align:center; }
    h1 { margin:0 0 8px; font-size:20px; color:#FDA4AF; }
    p { margin:8px 0; font-size:14px; line-height:1.5; color:#94A3B8; }
    .reason { margin-top:16px; padding:12px; border-radius:10px; background:#090C15; border:1px solid rgba(255,255,255,.08); color:#E2E8F0; font-size:13px; }
    .meta { margin-top:14px; font-size:12px; color:#64748B; font-family:ui-monospace,monospace; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Accès suspendu</h1>
    <p>Votre adresse IP a été bannie de Le Quiz par un administrateur.</p>
    <div class="reason"><strong>Motif :</strong> ${reason}</div>
    <div class="meta">${expiryText}</div>
  </div>
</body>
</html>`;
  }

  async function refreshIpBanCache() {
    try {
      const list = await listIpBans();
      activeIpBansByIp.clear();
      for (const b of list) {
        activeIpBansByIp.set(b.ip.toLowerCase(), b);
      }
    } catch (err) {
      console.warn('[moderation] Could not hydrate IP bans cache:', err);
    }
  }
  void refreshIpBanCache();

  io.use((socket, next) => {
    if (isMaintenanceModeEnabled()) {
      next(new Error('MAINTENANCE_MODE'));
      return;
    }
    const clientIp = getSocketClientIp(socket);
    const ban = getActiveIpBan(clientIp);
    if (ban) {
      const reason = ban.reason || 'Votre adresse IP a été bannie de Le Quiz.';
      next(new Error(`IP_BANNED:${reason}`));
      return;
    }
    next();
  });

  app.use(express.json({ limit: '5mb' }));
  app.use(cookieParser());
  app.use((req, res, next) => {
    // Allow health, admin routes, and static assets so admins can still manage bans
    const lower = req.path.toLowerCase();
    const isAdminExempt =
      lower === '/api/health' ||
      lower === '/api/version' ||
      lower.startsWith('/api/admin/') ||
      lower.startsWith('/admin') ||
      /\.(?:js|mjs|css|map|svg|png|jpe?g|webp|ico|woff2?|ttf|otf|webmanifest)$/.test(lower);
    if (!isAdminExempt) {
      const ban = getActiveIpBan(getRequestClientIp(req));
      if (ban) {
        res.setHeader('Cache-Control', 'no-store');
        if (lower.startsWith('/api/') || lower.startsWith('/socket.io/')) {
          res.status(403).json({
            error: ban.reason
              ? `Votre adresse IP est bannie du site (${ban.reason}).`
              : 'Votre adresse IP est bannie du site.',
            banned: true,
            expiresAt: ban.expiresAt ?? null,
          });
          return;
        }
        res.status(403).type('html').send(renderBannedHtml(ban));
        return;
      }
    }
    next();
  });
  app.use((req, res, next) => {
    if (!isMaintenanceModeEnabled()) {
      next();
      return;
    }
    if (isAllowedDuringMaintenance(req.path, req.method)) {
      next();
      return;
    }
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    if (req.path.startsWith('/api/') || req.path.startsWith('/socket.io/')) {
      res.status(503).json({ error: 'Site en maintenance' });
      return;
    }
    if (req.method === 'GET' || req.method === 'HEAD') {
      res.status(503).type('html').send(MAINTENANCE_HTML);
      return;
    }
    res.status(503).json({ error: 'Site en maintenance' });
  });
  app.use('/api/humograph', humographRouter);

  app.get('/api/version', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.json({ buildId: SERVER_BUILD_ID });
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      buildId: SERVER_BUILD_ID,
      rooms: rooms.size,
      postgres: postgresStatus,
      bandwidth: bandwidthStats,
    });
  });

  function broadcastQuestionStatsToLobbies() {
    questionBankVersion += 1;
    for (const room of rooms.values()) {
      room.cachedQuestionStatsKey = undefined;
      room.cachedAmbiguousKey = undefined;
      if (room.phase === 'LOBBY') {
        broadcastSettingsUpdate(room, true);
      }
    }
  }

  async function reloadQuestionBankAndBroadcastLobbies() {
    if (postgresStatus.configured) {
      const fresh = await loadQuestionsFromPostgres();
      postgresQuestions = ensureUniqueShortIds(fresh.questions);
      postgresStatus = fresh.status;
    }
    globalAmbiguousAnswerWords = buildAmbiguousAnswerWords(getGlobalQuestionBank());
    broadcastQuestionStatsToLobbies();
    notifyAdminBankUpdated();
  }

  let ravusWriteQueue: Promise<unknown> = Promise.resolve();

  function enqueueRavusMutation<T>(task: () => Promise<T>): Promise<T> {
    const next = ravusWriteQueue.then(task, task);
    ravusWriteQueue = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  function isQuestionEligibleForAutoRavus(room: InternalRoom, question: QuizQuestion): boolean {
    if (!question.id || question.isRavus) return false;
    if (room.customQuestions.some((cq) => cq.id === question.id)) return false;
    if (isDeezerCatalogQuestionId(question.id)) {
      return !getDeezerRavusIdSet().has(question.id);
    }
    const baseBank = postgresStatus.configured ? postgresQuestions : runtimeFallbackQuestions;
    const match = baseBank.find((q) => q.id === question.id);
    return Boolean(match && !match.isRavus);
  }

  async function persistRavusFlagsByIds(
    questionIds: string[],
    isRavus: boolean,
  ): Promise<{ ok: true } | { ok: false; error: string }> {
    const uniqueIds = Array.from(
      new Set(questionIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)),
    );
    if (uniqueIds.length === 0) return { ok: true };

    const deezerIds: string[] = [];
    const staticIds: string[] = [];
    for (const id of uniqueIds) {
      if (isDeezerCatalogQuestionId(id)) {
        deezerIds.push(id);
      } else {
        staticIds.push(id);
      }
    }

    if (staticIds.length > 0 && postgresStatus.configured) {
      const bulkRes = await adminBulkToggleQuestionsRavusInPostgres(staticIds, isRavus);
      if (!bulkRes.ok) {
        return { ok: false, error: bulkRes.error };
      }
    }

    if (deezerIds.length > 0) {
      await bulkSetDeezerRavusFlags(deezerIds, isRavus);
    }

    if (staticIds.length > 0) {
      if (!postgresStatus.configured) {
        const staticSet = new Set(staticIds);
        runtimeFallbackQuestions = runtimeFallbackQuestions.map((q) =>
          staticSet.has(q.id) ? { ...q, isRavus: isRavus || undefined } : q,
        );
      }
      await reloadQuestionBankAndBroadcastLobbies();
    } else if (deezerIds.length > 0) {
      broadcastQuestionStatsToLobbies();
      notifyAdminBankUpdated();
    }

    return { ok: true };
  }

  let cachedCombinedBankKey = '';
  let cachedCombinedBank: QuizQuestion[] = [];
  let cachedCombinedShortIdMap = new Map<string, string>();

  function getAdminCombinedQuestionBank(): QuizQuestion[] {
    const ravusSet = getDeezerRavusIdSet();
    const key = `${questionBankVersion}:${deezerCacheVersion}:${getDeezerCacheSignature()}:${ravusSet.size}:${Array.from(ravusSet).sort().join(',')}`;
    if (cachedCombinedBankKey === key && cachedCombinedBank.length > 0) {
      return cachedCombinedBank;
    }
    const baseBank = getGlobalQuestionBank();
    const deezerItems = getAdminDeezerCatalogQuestions(ravusSet);
    if (deezerItems.length === 0) {
      cachedCombinedBankKey = key;
      cachedCombinedBank = baseBank;
      cachedCombinedShortIdMap = new Map(
        baseBank.map((q) => [q.id, q.shortId ?? deriveShortIdFromSeed(q.id)]),
      );
      return baseBank;
    }
    const baseWithoutProto = baseBank.filter((q) => !q.id.startsWith('proto-btv2-'));
    const combined = ensureUniqueShortIds([...baseWithoutProto, ...deezerItems]);
    cachedCombinedBankKey = key;
    cachedCombinedBank = combined;
    cachedCombinedShortIdMap = new Map(
      combined.map((q) => [q.id, q.shortId ?? deriveShortIdFromSeed(q.id)]),
    );
    return combined;
  }

  function getAdminCombinedShortIdMap(): Map<string, string> {
    getAdminCombinedQuestionBank();
    return cachedCombinedShortIdMap;
  }

  function filterAdminQuestionsList(
    bank: QuizQuestion[],
    params: {
      q?: unknown;
      id?: unknown;
      category?: unknown;
      difficulty?: unknown;
      answerMode?: unknown;
      ravus?: unknown;
      mediaType?: unknown;
      source?: unknown;
      sort?: unknown;
    },
  ): QuizQuestion[] {
    const search = typeof params.q === 'string' ? params.q.trim().toLowerCase() : '';
    const cleanedCodeSearch = search.replace(/^(?:#|id\s*[:·-]?\s*)/i, '').trim();
    const rawIdParam = typeof params.id === 'string' ? params.id.trim().toLowerCase() : '';
    const cleanedIdSearch = rawIdParam.replace(/^(?:#|id\s*[:·-]?\s*)/i, '').trim();
    const categoryFilter = typeof params.category === 'string' ? params.category.trim() : '';
    const difficultyFilter = typeof params.difficulty === 'string' ? params.difficulty.trim() : '';
    const modeFilter = typeof params.answerMode === 'string' ? params.answerMode.trim() : '';
    const ravusFilter = typeof params.ravus === 'string' ? params.ravus.trim() : '';
    const mediaFilter = typeof params.mediaType === 'string' ? params.mediaType.trim() : '';
    const sourceFilter = typeof params.source === 'string' ? params.source.trim() : '';
    const sortFilter = typeof params.sort === 'string' ? params.sort.trim() : '';

    const filtered = bank.filter((q) => {
      if (categoryFilter && q.category !== categoryFilter) return false;
      if (difficultyFilter && normalizeQuestionDifficulty(q.difficulty) !== difficultyFilter) {
        return false;
      }
      if (modeFilter && q.answerMode !== modeFilter) return false;
      if (ravusFilter === 'only' && !q.isRavus) return false;
      if (ravusFilter === 'exclude' && q.isRavus) return false;
      if (sourceFilter === 'deezer' && !isDeezerCatalogQuestionId(q.id)) return false;
      if (sourceFilter === 'bank' && isDeezerCatalogQuestionId(q.id)) return false;
      if (mediaFilter) {
        const mt = q.mediaType ?? 'none';
        if (mediaFilter === 'any' && (mt === 'none' || !q.mediaUrl)) return false;
        if (mediaFilter === 'none' && mt !== 'none') return false;
        if (
          (mediaFilter === 'image' || mediaFilter === 'audio' || mediaFilter === 'video') &&
          mt !== mediaFilter
        ) {
          return false;
        }
      }

      if (cleanedIdSearch) {
        const shortLower = (q.shortId ?? deriveShortIdFromSeed(q.id)).toLowerCase();
        const fullIdLower = q.id.toLowerCase();
        if (!shortLower.includes(cleanedIdSearch) && !fullIdLower.includes(cleanedIdSearch)) {
          return false;
        }
      }

      if (search) {
        const shortLower = (q.shortId ?? deriveShortIdFromSeed(q.id)).toLowerCase();
        if (cleanedCodeSearch.length >= 2 && shortLower.includes(cleanedCodeSearch)) {
          return true;
        }
        const mapName = q.mapTargetCityName
          ? q.mapTargetCityName
          : q.mapTargetCountryId
            ? COUNTRY_NAMES_FR_BY_ID[q.mapTargetCountryId] ?? q.mapTargetCountryName ?? ''
            : '';
        const haystack = [
          q.shortId ?? '',
          q.id,
          q.prompt,
          q.category,
          q.orderGenreLabel ?? '',
          q.explanation ?? '',
          q.author ?? '',
          q.correctAnswerDisplay ?? '',
          mapName,
          ...(q.options ?? []),
          ...(q.acceptedAnswers ?? []),
          ...(q.orderItems?.flatMap((item) => [item.title, item.subtitle ?? item.artist ?? '']) ?? []),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(search)) return false;
      }
      return true;
    });

    const rankKey = cleanedIdSearch || (cleanedCodeSearch.length >= 2 ? cleanedCodeSearch : '');
    if (rankKey) {
      const scoreMatch = (q: QuizQuestion): number => {
        const shortLower = (q.shortId ?? '').toLowerCase();
        const fullLower = q.id.toLowerCase();
        if (shortLower === rankKey) return 4;
        if (fullLower === rankKey) return 3;
        if (shortLower.startsWith(rankKey)) return 2;
        if (fullLower.includes(rankKey)) return 1;
        return 0;
      };
      filtered.sort((a, b) => scoreMatch(b) - scoreMatch(a));
    } else if (sortFilter === 'prompt_asc') {
      filtered.sort((a, b) => a.prompt.localeCompare(b.prompt, 'fr'));
    } else if (sortFilter === 'category') {
      filtered.sort(
        (a, b) =>
          a.category.localeCompare(b.category, 'fr') || a.prompt.localeCompare(b.prompt, 'fr'),
      );
    } else if (sortFilter === 'difficulty') {
      const weight: Record<QuestionDifficulty, number> = { facile: 0, moyen: 1, difficile: 2 };
      filtered.sort(
        (a, b) =>
          weight[normalizeQuestionDifficulty(a.difficulty)] -
            weight[normalizeQuestionDifficulty(b.difficulty)] ||
          a.prompt.localeCompare(b.prompt, 'fr'),
      );
    }

    return filtered;
  }

  function safeDecodeParam(raw: string | undefined): string | null {
    if (typeof raw !== 'string') return '';
    try {
      return decodeURIComponent(raw).trim();
    } catch {
      return null;
    }
  }

  function extractBearerToken(authHeader: string | undefined): string | undefined {
    if (!authHeader) return undefined;
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    return match?.[1]?.trim();
  }

  const ADMIN_SESSION_COOKIE_NAME = 'lequiz_admin_session';
  const ADMIN_SESSION_COOKIE_MAX_AGE_MS = 12 * 60 * 60 * 1000;

  function getAdminCookieOptions(req: express.Request) {
    const forwardedProto = String(req.headers['x-forwarded-proto'] ?? '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '');
    const isLocalHttp =
      !req.secure &&
      forwardedProto !== 'https' &&
      /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host);
    const appUrl = process.env['APP_URL']?.trim() || '';
    const isHttps =
      !isLocalHttp && (req.secure || forwardedProto === 'https' || appUrl.startsWith('https://'));
    return {
      ...BASE_COOKIE_OPTIONS,
      secure: isHttps,
      sameSite: (isHttps ? 'none' : 'lax') as 'none' | 'lax',
    };
  }

  function extractAdminToken(req: express.Request): string | undefined {
    const bearer = extractBearerToken(req.headers.authorization);
    if (bearer) return bearer;
    const cookieVal = req.cookies?.[ADMIN_SESSION_COOKIE_NAME];
    return typeof cookieVal === 'string' && cookieVal.trim() ? cookieVal.trim() : undefined;
  }

  function isAllowedAdminOrigin(
    origin: string | undefined,
    reqHost: string | undefined,
  ): boolean {
    if (!origin) return true;
    if (isAllowedRequestOrigin(origin)) return true;
    try {
      const originHost = new URL(origin).host;
      if (reqHost && originHost === reqHost) return true;
    } catch {
      // invalid origin URL
    }
    return false;
  }

  function checkAdminOrigin(req: express.Request, res: express.Response): boolean {
    const reqHost = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
    if (isAllowedAdminOrigin(req.headers.origin, reqHost)) return true;
    res.status(403).json({ error: 'Origine non autorisée.' });
    return false;
  }

  function requireAdminAuth(
    req: express.Request,
    res: express.Response,
    next: express.NextFunction,
  ): void {
    const method = req.method.toUpperCase();
    if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
      if (!checkAdminOrigin(req, res)) return;
    }
    const token = extractAdminToken(req);
    if (!isValidAdminToken(token)) {
      if (req.cookies?.[ADMIN_SESSION_COOKIE_NAME]) {
        res.clearCookie(ADMIN_SESSION_COOKIE_NAME, getAdminCookieOptions(req));
      }
      res.status(401).json({ error: 'Session administrateur invalide ou expirée.' });
      return;
    }
    next();
  }

  // Real-time Admin Socket.IO Namespace (/admin) & Live Room Tracking
  interface AdminActivityEvent {
    id: string;
    kind: 'room' | 'game' | 'question' | 'ravus' | 'admin' | 'report';
    title: string;
    detail?: string;
    roomCode?: string;
    timestamp: number;
  }

  const MAX_ADMIN_EVENTS = 40;
  const MAX_ADMIN_SOCKETS = 25;
  const adminActivityLog: AdminActivityEvent[] = [];
  const adminBroadcastCooldown = new Map<string, number>();

  function formatQuestionExpectedPreview(q: QuizQuestion): string {
    if (q.answerMode === 'map') {
      return (
        q.mapTargetCityName ||
        q.mapTargetCountryName ||
        (q.mapTargetCountryId ? COUNTRY_NAMES_FR_BY_ID[q.mapTargetCountryId] : undefined) ||
        q.correctAnswerDisplay ||
        '—'
      );
    }
    if (q.answerMode === 'order' && q.orderItems && q.orderItems.length > 0) {
      let ordered = [...q.orderItems];
      if (q.correctOrderIds && q.correctOrderIds.length > 0) {
        const byId = new Map(q.orderItems.map((i) => [i.id, i]));
        const mapped = q.correctOrderIds
          .map((id) => byId.get(id))
          .filter((x): x is NonNullable<typeof x> => Boolean(x));
        if (mapped.length > 0) ordered = mapped;
      } else {
        ordered.sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0));
      }
      return ordered.map((item, idx) => `#${idx + 1} ${item.title}`).join(' › ');
    }
    if (q.answerMode === 'qcm') {
      return q.options?.[q.correctIndex ?? 0] ?? '—';
    }
    return q.correctAnswerDisplay || q.acceptedAnswers?.[0] || '—';
  }

  function buildAdminRoomSummary(room: InternalRoom) {
    let humanConnectedCount = 0;
    let humanDisconnectedCount = 0;
    let botCount = 0;
    let twitchViewerCountInRoom = 0;
    let hostName = room.streamerChannel ? `#${room.streamerChannel}` : 'Hôte';
    let hostConnected = false;

    for (const p of room.players.values()) {
      if (p.isBot) {
        botCount += 1;
      } else if (p.isTwitchViewer) {
        twitchViewerCountInRoom += 1;
      } else if (p.connected) {
        humanConnectedCount += 1;
      } else {
        humanDisconnectedCount += 1;
      }
      if (p.isHost) {
        hostName = p.nickname;
        hostConnected = Boolean(p.connected);
      }
    }

    const isTestRoom = Boolean(room.isTestRoom);
    const isTestGame = Boolean(room.isTestRoom || room.isTwitchTestSim || room.isNormalTestBots);
    const isIdleEmpty = !isTestRoom && humanConnectedCount === 0;
    const isInRound =
      room.phase === 'COUNTDOWN' || room.phase === 'QUESTION' || room.phase === 'REVEAL';
    const totalQuestions = room.deck.length || room.settings.questionCount;
    const currentQuestion = isInRound
      ? Math.min(totalQuestions, Math.max(1, room.currentQuestionIndex + 1))
      : room.phase === 'FINISHED'
        ? room.playedQuestionsCount ?? totalQuestions
        : 0;
    const activeQ =
      (room.phase === 'QUESTION' || room.phase === 'REVEAL') &&
      room.currentQuestionIndex >= 0 &&
      room.currentQuestionIndex < room.deck.length
        ? room.deck[room.currentQuestionIndex]
        : null;
    const eligibleAnswerers =
      room.mode === 'streamer'
        ? Math.max(room.submissions.size, twitchViewerCountInRoom + botCount + humanConnectedCount)
        : Math.max(room.submissions.size, humanConnectedCount + botCount);

    const sorted = getSortedRoomPlayers(room);
    const topPlayers = sorted.slice(0, 3).map((p, idx) => ({
      id: p.id,
      nickname: p.nickname,
      score: p.score,
      streak: p.streak,
      rank: idx + 1,
      isBot: Boolean(p.isBot),
      isTwitchViewer: Boolean(p.isTwitchViewer),
      connected: Boolean(p.connected),
    }));

    return {
      code: room.code,
      mode: room.mode,
      streamerChannel: room.streamerChannel,
      twitchConnected: Boolean(room.twitchConnected),
      twitchStreamLive: Boolean(room.twitchStreamLive),
      twitchViewerCount: room.twitchViewerCount ?? 0,
      phase: room.phase,
      isTestRoom,
      isTestGame,
      isIdleEmpty,
      humanConnectedCount,
      humanDisconnectedCount,
      botCount,
      twitchViewerCountInRoom,
      playerCount: room.players.size,
      hostName,
      hostConnected,
      currentQuestion,
      totalQuestions,
      playedQuestionsCount: room.playedQuestionsCount ?? 0,
      answeredCount: room.phase === 'QUESTION' || room.phase === 'REVEAL' ? room.submissions.size : 0,
      eligibleAnswerers: room.phase === 'QUESTION' || room.phase === 'REVEAL' ? eligibleAnswerers : 0,
      countdownEndsAt: room.countdownEndsAt,
      questionStartedAt: room.questionStartedAt,
      questionEndsAt: room.questionEndsAt,
      paused: Boolean(room.paused),
      pausedRemainingMs: room.paused ? (room.pausedRemainingMs ?? 0) : null,
      locked: Boolean(room.locked),
      chatLocked: Boolean(room.chatLocked),
      kickedCount: room.kickedPlayers?.size ?? 0,
      currentCategory: activeQ?.category,
      currentPrompt: activeQ?.prompt,
      currentAnswerMode: activeQ?.answerMode,
      currentShortId: activeQ ? activeQ.shortId ?? deriveShortIdFromSeed(activeQ.id) : undefined,
      currentQuestionId: activeQ?.id,
      currentExpectedAnswer: activeQ ? formatQuestionExpectedPreview(activeQ) : undefined,
      ravusMode: Boolean(room.settings.ravusMode),
      autoRavusEligible: Boolean(room.autoRavusEligible),
      autoRavusPendingCount: room.autoRavusQuestionIds?.length ?? 0,
      advanceMode: room.settings.advanceMode,
      selectedCategoriesCount: room.settings.selectedCategories.length,
      customQuestionsCount: room.customQuestions.length,
      topPlayers,
      createdAt: room.createdAt,
      gameStartedAt: room.gameStartedAt ?? null,
      closingAt: room.closingAt ?? null,
    };
  }

  function buildAdminRoomsSnapshot() {
    const list = Array.from(rooms.values())
      .map(buildAdminRoomSummary)
      .sort((a, b) => {
        // Real active rooms first, then playing before lobby, then by connected humans, then newest
        const aRank = a.isTestRoom ? 3 : a.isIdleEmpty ? 2 : a.isTestGame ? 1 : 0;
        const bRank = b.isTestRoom ? 3 : b.isIdleEmpty ? 2 : b.isTestGame ? 1 : 0;
        if (aRank !== bRank) return aRank - bRank;
        const aPlaying = a.phase === 'QUESTION' || a.phase === 'REVEAL' || a.phase === 'COUNTDOWN' ? 0 : 1;
        const bPlaying = b.phase === 'QUESTION' || b.phase === 'REVEAL' || b.phase === 'COUNTDOWN' ? 0 : 1;
        if (aPlaying !== bPlaying) return aPlaying - bPlaying;
        if (b.humanConnectedCount !== a.humanConnectedCount) {
          return b.humanConnectedCount - a.humanConnectedCount;
        }
        return b.createdAt - a.createdAt;
      });

    const summary = {
      realActive: 0,
      realPlaying: 0,
      realLobby: 0,
      realFinished: 0,
      emptyIdle: 0,
      testActive: 0,
      humansConnected: 0,
      humansDisconnected: 0,
      twitchViewers: 0,
      bots: 0,
    };

    for (const r of list) {
      summary.humansConnected += r.humanConnectedCount;
      summary.humansDisconnected += r.humanDisconnectedCount;
      summary.bots += r.botCount;
      if (!r.isTestGame) {
        summary.twitchViewers += r.twitchViewerCountInRoom;
      }
      if (r.isTestRoom || r.isTestGame) {
        if (r.humanConnectedCount > 0 || !r.isTestRoom) summary.testActive += 1;
      } else if (r.isIdleEmpty) {
        summary.emptyIdle += 1;
      } else {
        summary.realActive += 1;
        if (r.phase === 'LOBBY') summary.realLobby += 1;
        else if (r.phase === 'FINISHED') summary.realFinished += 1;
        else summary.realPlaying += 1;
      }
    }

    let activeIpBansCount = 0;
    const nowTs = Date.now();
    for (const [k, ban] of activeIpBansByIp.entries()) {
      if (ban.expiresAt && ban.expiresAt <= nowTs) {
        activeIpBansByIp.delete(k);
      } else {
        activeIpBansCount += 1;
      }
    }

    return {
      serverTime: nowTs,
      rooms: list,
      summary,
      connectedAdminConsoles: adminNsp.sockets.size,
      activeIpBansCount,
    };
  }

  function buildAdminRoomDetail(room: InternalRoom) {
    const base = buildAdminRoomSummary(room);
    const sorted = getSortedRoomPlayers(room);
    const players = sorted.slice(0, 250).map((p, idx) => ({
      id: p.id,
      nickname: p.nickname,
      twitchLogin: p.twitchLogin,
      canBanIp: Boolean(p.ip && !p.isBot && !p.isTwitchViewer),
      isHost: Boolean(p.isHost),
      isBot: Boolean(p.isBot),
      isTwitchViewer: Boolean(p.isTwitchViewer),
      connected: Boolean(p.connected),
      score: p.score,
      streak: p.streak,
      lastDelta: p.lastDelta,
      hasAnsweredCurrent: room.submissions.has(p.id),
      lastAnswerCorrect: p.lastAnswerCorrect,
      rank: idx + 1,
    }));
    const chat = room.chat.slice(-40).map((m) => ({
      id: m.id,
      nickname: m.nickname,
      text: m.text,
      timestamp: m.timestamp,
      system: Boolean(m.system),
      isHost: Boolean(m.isHost),
      isAdmin: Boolean(m.isAdmin),
      fromTwitch: Boolean(m.fromTwitch),
    }));
    const kickedPlayers = room.kickedPlayers
      ? Array.from(room.kickedPlayers.values())
          .map(({ ip: _hiddenIp, ...rest }) => rest)
          .sort((a, b) => b.kickedAt - a.kickedAt)
      : [];
    return {
      serverTime: Date.now(),
      room: base,
      players,
      kickedPlayers,
      chat,
      settings: {
        questionCount: room.settings.questionCount,
        timePerQuestion: room.settings.timePerQuestion,
        mediaTimeSec: room.settings.mediaTimeSec,
        orderTimeSec: room.settings.orderTimeSec,
        speedBonus: room.settings.speedBonus,
        advanceMode: room.settings.advanceMode,
        freeTextTolerance: room.settings.freeTextTolerance,
        ravusMode: room.settings.ravusMode,
        selectedDifficulties: room.settings.selectedDifficulties,
        selectedCategories: room.settings.selectedCategories,
      },
    };
  }

  const adminNsp = io.of('/admin');
  adminNsp.use((socket, next) => {
    if (adminNsp.sockets.size >= MAX_ADMIN_SOCKETS) {
      next(new Error('Trop de consoles administrateur connectées.'));
      return;
    }
    const reqHost =
      (socket.handshake.headers['x-forwarded-host'] as string | undefined) ||
      socket.handshake.headers.host;
    const origin = socket.handshake.headers.origin;
    if (!isAllowedAdminOrigin(origin, reqHost)) {
      next(new Error('Origine non autorisée.'));
      return;
    }
    const handshakeBearer =
      typeof socket.handshake.auth?.token === 'string' && socket.handshake.auth.token.trim()
        ? socket.handshake.auth.token.trim()
        : undefined;
    const cookies = parseCookieHeader(socket.handshake.headers.cookie);
    const cookieToken = cookies[ADMIN_SESSION_COOKIE_NAME]?.trim() || undefined;
    const authToken = handshakeBearer ?? cookieToken;
    if (!isValidAdminToken(authToken)) {
      next(new Error('Session administrateur invalide ou expirée.'));
      return;
    }
    socket.data.adminToken = authToken;
    next();
  });

  let adminRoomsBroadcastTimer: ReturnType<typeof setTimeout> | undefined;
  let adminHeartbeatTimer: ReturnType<typeof setInterval> | undefined;
  let adminBankNotifyTimer: ReturnType<typeof setTimeout> | undefined;

  function emitAdminRoomsNow() {
    if (adminRoomsBroadcastTimer) {
      clearTimeout(adminRoomsBroadcastTimer);
      adminRoomsBroadcastTimer = undefined;
    }
    if (adminNsp.sockets.size === 0) return;
    adminNsp.emit('admin:rooms', buildAdminRoomsSnapshot());
  }

  function scheduleAdminRoomsBroadcast(immediate = false) {
    if (adminNsp.sockets.size === 0) return;
    if (immediate) {
      emitAdminRoomsNow();
      return;
    }
    if (adminRoomsBroadcastTimer) return;
    adminRoomsBroadcastTimer = setTimeout(() => {
      adminRoomsBroadcastTimer = undefined;
      if (adminNsp.sockets.size > 0) {
        adminNsp.emit('admin:rooms', buildAdminRoomsSnapshot());
      }
    }, 220);
  }

  function notifyAdminBankUpdated() {
    if (adminNsp.sockets.size === 0) return;
    if (adminBankNotifyTimer) return;
    adminBankNotifyTimer = setTimeout(() => {
      adminBankNotifyTimer = undefined;
      if (adminNsp.sockets.size > 0) {
        adminNsp.emit('admin:bankUpdated', { timestamp: Date.now() });
      }
    }, 350);
  }

  function pushAdminEvent(
    kind: AdminActivityEvent['kind'],
    title: string,
    detail?: string,
    roomCode?: string,
  ) {
    const evt: AdminActivityEvent = {
      id: generateId('aevt'),
      kind,
      title,
      ...(detail ? { detail } : {}),
      ...(roomCode ? { roomCode } : {}),
      timestamp: Date.now(),
    };
    adminActivityLog.unshift(evt);
    if (adminActivityLog.length > MAX_ADMIN_EVENTS) {
      adminActivityLog.length = MAX_ADMIN_EVENTS;
    }
    if (adminNsp.sockets.size > 0) {
      adminNsp.emit('admin:event', evt);
    }
  }

  function ensureAdminHeartbeat() {
    if (adminHeartbeatTimer) return;
    adminHeartbeatTimer = setInterval(() => {
      if (adminNsp.sockets.size === 0) {
        if (adminHeartbeatTimer) {
          clearInterval(adminHeartbeatTimer);
          adminHeartbeatTimer = undefined;
        }
        return;
      }
      for (const sock of adminNsp.sockets.values()) {
        if (!isValidAdminToken(sock.data.adminToken as string | undefined)) {
          sock.emit('admin:expired');
          sock.disconnect(true);
        }
      }
      if (adminNsp.sockets.size > 0) {
        adminNsp.emit('admin:rooms', buildAdminRoomsSnapshot());
      }
    }, 3000);
  }

  function disconnectAdminSocketsForToken(token: string | undefined) {
    if (!token) return;
    for (const sock of adminNsp.sockets.values()) {
      if (sock.data.adminToken === token) {
        sock.disconnect(true);
      }
    }
  }

  function closeRoomByAdmin(room: InternalRoom, reason: string) {
    persistGameHistory(room);
    if (room.cleanupTimer) {
      clearTimeout(room.cleanupTimer);
      room.cleanupTimer = undefined;
    }
    room.closingAt = undefined;
    clearRoomTimers(room);
    clearRoomNetworkTimers(room);
    for (const p of room.players.values()) {
      if (p.disconnectTimer) clearTimeout(p.disconnectTimer);
      if (p.socketId) {
        const targetSock = io.sockets.sockets.get(p.socketId);
        if (targetSock) {
          targetSock.emit('room:kicked', { reason });
          targetSock.leave(room.code);
        }
      }
    }
    room.twitchClient?.close();
    rooms.delete(room.code);
  }

  adminNsp.on('connection', (socket) => {
    socket.emit('admin:rooms', buildAdminRoomsSnapshot());
    socket.emit('admin:eventsInit', adminActivityLog.slice(0, 25));
    ensureAdminHeartbeat();

    socket.on('admin:requestRooms', () => {
      if (!isValidAdminToken(socket.data.adminToken as string | undefined)) {
        socket.emit('admin:expired');
        socket.disconnect(true);
        return;
      }
      socket.emit('admin:rooms', buildAdminRoomsSnapshot());
    });

    socket.on('disconnect', () => {
      if (adminNsp.sockets.size === 0) {
        if (adminHeartbeatTimer) {
          clearInterval(adminHeartbeatTimer);
          adminHeartbeatTimer = undefined;
        }
        if (adminRoomsBroadcastTimer) {
          clearTimeout(adminRoomsBroadcastTimer);
          adminRoomsBroadcastTimer = undefined;
        }
      }
    });
  });

  // Cached bank aggregate stats (recomputed only when bank/Deezer/Ravus version changes)
  let cachedAdminBankStatsKey = '';
  let cachedAdminBankStats: {
    totalQuestions: number;
    qcmCount: number;
    freeCount: number;
    orderCount: number;
    mapCount: number;
    ravusCount: number;
    deezerCount: number;
    mediaCount: number;
    audioCount: number;
    imageCount: number;
    videoCount: number;
    withExplanationCount: number;
    byCategory: Record<string, number>;
    ravusByCategory: Record<string, number>;
    byDifficulty: Record<QuestionDifficulty, number>;
    categories: string[];
  } | null = null;

  function getAdminBankStats() {
    const bank = getAdminCombinedQuestionBank();
    if (cachedAdminBankStats && cachedAdminBankStatsKey === cachedCombinedBankKey) {
      return { bank, stats: cachedAdminBankStats };
    }
    const byCategory: Record<string, number> = {};
    const ravusByCategory: Record<string, number> = {};
    const byDifficulty: Record<QuestionDifficulty, number> = {
      facile: 0,
      moyen: 0,
      difficile: 0,
    };
    let qcmCount = 0;
    let freeCount = 0;
    let orderCount = 0;
    let mapCount = 0;
    let ravusCount = 0;
    let deezerCount = 0;
    let mediaCount = 0;
    let audioCount = 0;
    let imageCount = 0;
    let videoCount = 0;
    let withExplanationCount = 0;

    for (const q of bank) {
      byCategory[q.category] = (byCategory[q.category] ?? 0) + 1;
      byDifficulty[normalizeQuestionDifficulty(q.difficulty)] += 1;
      if (q.answerMode === 'qcm') qcmCount += 1;
      else if (q.answerMode === 'order') orderCount += 1;
      else if (q.answerMode === 'map') mapCount += 1;
      else freeCount += 1;
      if (q.isRavus) {
        ravusCount += 1;
        ravusByCategory[q.category] = (ravusByCategory[q.category] ?? 0) + 1;
      }
      if (isDeezerCatalogQuestionId(q.id)) deezerCount += 1;
      if (q.mediaType && q.mediaType !== 'none' && q.mediaUrl) {
        mediaCount += 1;
        if (q.mediaType === 'audio') audioCount += 1;
        else if (q.mediaType === 'image') imageCount += 1;
        else if (q.mediaType === 'video') videoCount += 1;
      }
      if (q.explanation && q.explanation.trim().length > 0) {
        withExplanationCount += 1;
      }
    }

    const categories = Object.keys(byCategory).sort((a, b) => a.localeCompare(b, 'fr'));
    cachedAdminBankStatsKey = cachedCombinedBankKey;
    cachedAdminBankStats = {
      totalQuestions: bank.length,
      qcmCount,
      freeCount,
      orderCount,
      mapCount,
      ravusCount,
      deezerCount,
      mediaCount,
      audioCount,
      imageCount,
      videoCount,
      withExplanationCount,
      byCategory,
      ravusByCategory,
      byDifficulty,
      categories,
    };
    return { bank, stats: cachedAdminBankStats };
  }

  function buildHistoryAnalytics(history: GameHistoryRecord[]) {
    const realGames = history.filter((h) => !h.isTestGame);
    let totalParticipants = 0;
    let maxParticipants = 0;
    let maxParticipantsLabel = '';
    let activeAutoRavusGames = 0;
    let activeAutoRavusQuestions = 0;
    const catFreq: Record<string, number> = {};

    const now = new Date();
    const dayBuckets: Array<{ dateKey: string; label: string; games: number; players: number }> = [];
    const dayMap = new Map<string, { games: number; players: number }>();
    for (let offset = 13; offset >= 0; offset -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
      const dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate(),
      ).padStart(2, '0')}`;
      const label = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short' }).format(d);
      const bucket = { dateKey, label, games: 0, players: 0 };
      dayBuckets.push(bucket);
      dayMap.set(dateKey, bucket);
    }

    for (const g of realGames) {
      totalParticipants += g.totalParticipants;
      if (g.totalParticipants > maxParticipants) {
        maxParticipants = g.totalParticipants;
        maxParticipantsLabel =
          g.mode === 'streamer' ? `#${g.streamerChannel ?? g.roomCode}` : `Salon ${g.roomCode}`;
      }
      const autoCount = g.autoRavusQuestionIds?.length ?? 0;
      if (autoCount > 0 && !g.autoRavusRevertedAt) {
        activeAutoRavusGames += 1;
        activeAutoRavusQuestions += autoCount;
      }
      for (const c of g.categories) {
        catFreq[c] = (catFreq[c] ?? 0) + 1;
      }
      const d = new Date(g.endedAt);
      const dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate(),
      ).padStart(2, '0')}`;
      const bucket = dayMap.get(dateKey);
      if (bucket) {
        bucket.games += 1;
        bucket.players += g.totalParticipants;
      }
    }

    const topPlayedCategories = Object.entries(catFreq)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr'))
      .slice(0, 6)
      .map(([category, count]) => ({ category, count }));

    return {
      realHistoryCount: realGames.length,
      totalParticipants,
      avgParticipants: realGames.length > 0 ? Math.round(totalParticipants / realGames.length) : 0,
      maxParticipants,
      maxParticipantsLabel,
      activeAutoRavusGames,
      activeAutoRavusQuestions,
      dailyActivity: dayBuckets,
      topPlayedCategories,
    };
  }

  // Never cache admin API responses
  app.use('/api/admin', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    next();
  });

  // Admin Auth & Management Routes (/atelier-jetrox-gestion-quiz)
  app.get('/api/admin/status', async (req, res) => {
    try {
      const authStatus = await getAdminAuthStatus();
      const token = extractAdminToken(req);
      const authenticated = isValidAdminToken(token);
      if (!authenticated && req.cookies?.[ADMIN_SESSION_COOKIE_NAME]) {
        res.clearCookie(ADMIN_SESSION_COOKIE_NAME, getAdminCookieOptions(req));
      }
      res.json({
        ...authStatus,
        authenticated,
      });
    } catch {
      res.status(500).json({ error: 'Erreur lors de la vérification du statut admin.' });
    }
  });

  app.post('/api/admin/setup', async (req, res) => {
    if (!checkAdminOrigin(req, res)) return;
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const claimed = await claimInitialAdminPassword(password);
    if (!claimed.ok) {
      res.status(400).json({ error: claimed.error || 'Configuration impossible.' });
      return;
    }
    const token = createAdminSessionToken();
    res.cookie(ADMIN_SESSION_COOKIE_NAME, token, {
      ...getAdminCookieOptions(req),
      maxAge: ADMIN_SESSION_COOKIE_MAX_AGE_MS,
    });
    res.json({ ok: true, token });
  });

  app.post('/api/admin/login', async (req, res) => {
    if (!checkAdminOrigin(req, res)) return;
    const ipKey = req.ip || 'unknown';
    const rate = checkLoginRateLimit(ipKey);
    if (!rate.allowed) {
      res.status(429).json({
        error: `Trop de tentatives. Réessayez dans ${rate.retryAfterSec} secondes.`,
      });
      return;
    }

    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const valid = await verifyAdminPassword(password);
    if (!valid) {
      recordLoginFailure(ipKey);
      res.status(401).json({ error: 'Mot de passe incorrect.' });
      return;
    }
    clearLoginFailures(ipKey);
    const token = createAdminSessionToken();
    res.cookie(ADMIN_SESSION_COOKIE_NAME, token, {
      ...getAdminCookieOptions(req),
      maxAge: ADMIN_SESSION_COOKIE_MAX_AGE_MS,
    });
    res.json({ ok: true, token });
  });

  const ADMIN_ROOM_CODE_RE = /^[A-Z0-9]{2,12}$/;
  const ADMIN_ALLOWED_ROOM_ACTIONS = new Set([
    'skip',
    'reveal',
    'next',
    'pause',
    'resume',
    'extend-time',
    'reduce-time',
    'toggle-lock',
    'toggle-chat-lock',
    'clear-chat',
    'close',
    'reset-test',
  ]);
  const ADMIN_BROADCAST_COOLDOWN_MS = 2000;

  function sanitizeAdminAnnouncement(raw: unknown): string | null {
    if (typeof raw !== 'string') return null;
    const cleaned = raw
      .replace(/[\u0000-\u001F\u007F]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleaned || cleaned.length > 240) return null;
    return cleaned;
  }

  function parseAdminRoomCode(raw: string | undefined): string | null {
    const decoded = safeDecodeParam(raw);
    if (!decoded) return null;
    const upper = decoded.toUpperCase();
    return ADMIN_ROOM_CODE_RE.test(upper) ? upper : null;
  }

  function handleDeezerWarmupDone() {
    deezerCacheVersion += 1;
    for (const room of rooms.values()) {
      room.cachedQuestionStatsKey = undefined;
      if (room.phase === 'LOBBY') {
        broadcastSettingsUpdate(room, true);
      }
    }
    notifyAdminBankUpdated();
  }

  function normalizePromptForQuality(prompt: string): string {
    return prompt
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .replace(/[?!.,;:'"«»]+$/g, '');
  }

  app.post('/api/admin/logout', (req, res) => {
    if (!checkAdminOrigin(req, res)) return;
    const token = extractAdminToken(req);
    disconnectAdminSocketsForToken(token);
    if (token) adminBroadcastCooldown.delete(token);
    revokeAdminToken(token);
    res.clearCookie(ADMIN_SESSION_COOKIE_NAME, getAdminCookieOptions(req));
    res.json({ ok: true });
  });

  app.get('/api/admin/overview', requireAdminAuth, async (_req, res) => {
    const { stats } = getAdminBankStats();
    const roomsSnapshot = buildAdminRoomsSnapshot();
    await ravusWriteQueue;
    const history = await listGameHistoryRecords(200);
    const openReports = await getOpenReportsSummary();
    const historyAnalytics = buildHistoryAnalytics(history);
    const wsSavedPct =
      bandwidthStats.wsBytesOutRaw > 0
        ? Math.max(
            0,
            Math.round(
              ((bandwidthStats.wsBytesOutRaw - bandwidthStats.wsBytesOutCompressed) /
                bandwidthStats.wsBytesOutRaw) *
                100,
            ),
          )
        : 0;
    const uptimeSec = Math.max(0, Math.floor((Date.now() - bandwidthStats.startedAt) / 1000));

    res.json({
      ...stats,
      activeRoomsCount: roomsSnapshot.rooms.length,
      activeRooms: roomsSnapshot.rooms,
      roomsSummary: roomsSnapshot.summary,
      serverTime: roomsSnapshot.serverTime,
      connectedAdminConsoles: roomsSnapshot.connectedAdminConsoles,
      historyCount: history.length,
      openReportsCount: openReports.totalOpen,
      openQuestionReportsCount: openReports.questionOpen,
      openBugReportsCount: openReports.bugOpen,
      historyAnalytics,
      latestGame: history[0] ?? null,
      recentGames: history.slice(0, 6),
      recentEvents: adminActivityLog.slice(0, 25),
      deezer: getDeezerWarmupStatus(),
      serverHealth: {
        uptimeSec,
        wsSavedPct,
        wsMessagesOut: bandwidthStats.wsMessagesOut,
      },
      postgres: {
        configured: postgresStatus.configured,
        connected: postgresStatus.connected,
      },
    });
  });

  app.post('/api/admin/deezer/refresh', requireAdminAuth, (req, res) => {
    if (!checkAdminOrigin(req, res)) return;
    const status = getDeezerWarmupStatus();
    if (!status.warming) {
      void warmBlindtestV2Cache(handleDeezerWarmupDone);
      pushAdminEvent('admin', 'Actualisation Deezer lancée');
    }
    res.json({ ok: true, deezer: getDeezerWarmupStatus() });
  });

  app.get('/api/admin/rooms', requireAdminAuth, (_req, res) => {
    res.json(buildAdminRoomsSnapshot());
  });

  app.post('/api/admin/rooms/broadcast', requireAdminAuth, (req, res) => {
    if (!checkAdminOrigin(req, res)) return;
    const token = extractAdminToken(req) ?? '';
    const now = Date.now();
    const lastSent = adminBroadcastCooldown.get(token) ?? 0;
    if (now - lastSent < ADMIN_BROADCAST_COOLDOWN_MS) {
      res.status(429).json({ error: 'Patientez 2 secondes avant une nouvelle annonce globale.' });
      return;
    }
    const cleanMsg = sanitizeAdminAnnouncement(req.body?.message);
    if (!cleanMsg) {
      res.status(400).json({ error: 'Message invalide (1 à 240 caractères requis).' });
      return;
    }
    if (adminBroadcastCooldown.size > 200) {
      for (const [k, ts] of adminBroadcastCooldown.entries()) {
        if (now - ts > 60_000) adminBroadcastCooldown.delete(k);
      }
    }
    adminBroadcastCooldown.set(token, now);

    let sentRoomsCount = 0;
    for (const room of rooms.values()) {
      if (room.isTestRoom) continue;
      const hasHuman = Array.from(room.players.values()).some(
        (p) => !p.isBot && !p.isTwitchViewer && p.connected,
      );
      if (!hasHuman) continue;
      appendAdminChat(room, cleanMsg, { global: true });
      sentRoomsCount += 1;
    }
    pushAdminEvent('admin', 'Annonce globale envoyée', `${sentRoomsCount} salon(s) actif(s)`);
    res.json({ ok: true, sentRoomsCount });
  });

  app.post('/api/admin/rooms/cleanup-empty', requireAdminAuth, (req, res) => {
    if (!checkAdminOrigin(req, res)) return;
    const toClose: InternalRoom[] = [];
    for (const room of rooms.values()) {
      if (room.isTestRoom) continue;
      const hasHuman = Array.from(room.players.values()).some(
        (p) => !p.isBot && !p.isTwitchViewer && p.connected,
      );
      if (!hasHuman) toClose.push(room);
    }
    for (const room of toClose) {
      closeRoomByAdmin(room, 'Salon fermé pour inactivité par un administrateur.');
    }
    if (toClose.length > 0) {
      scheduleAdminRoomsBroadcast(true);
      pushAdminEvent('admin', 'Salons vides nettoyés', `${toClose.length} salon(s) fermé(s)`);
    }
    res.json({ ok: true, closedCount: toClose.length });
  });

  app.get('/api/admin/rooms/:code', requireAdminAuth, (req, res) => {
    const code = parseAdminRoomCode(req.params.code);
    if (!code) {
      res.status(400).json({ error: 'Code de salon invalide.' });
      return;
    }
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ error: 'Salon introuvable.' });
      return;
    }
    res.json(buildAdminRoomDetail(room));
  });

  app.post('/api/admin/rooms/:code/message', requireAdminAuth, (req, res) => {
    if (!checkAdminOrigin(req, res)) return;
    const code = parseAdminRoomCode(req.params.code);
    if (!code) {
      res.status(400).json({ error: 'Code de salon invalide.' });
      return;
    }
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ error: 'Salon introuvable.' });
      return;
    }
    const cleanMsg = sanitizeAdminAnnouncement(req.body?.message);
    if (!cleanMsg) {
      res.status(400).json({ error: 'Message invalide (1 à 240 caractères requis).' });
      return;
    }
    appendAdminChat(room, cleanMsg);
    pushAdminEvent('admin', 'Message admin envoyé', cleanMsg.slice(0, 60), room.code);
    res.json({ ok: true });
  });

  app.post('/api/admin/rooms/:code/action', requireAdminAuth, (req, res) => {
    if (!checkAdminOrigin(req, res)) return;
    const code = parseAdminRoomCode(req.params.code);
    if (!code) {
      res.status(400).json({ error: 'Code de salon invalide.' });
      return;
    }
    const action = typeof req.body?.action === 'string' ? req.body.action.trim() : '';
    if (!ADMIN_ALLOWED_ROOM_ACTIONS.has(action)) {
      res.status(400).json({ error: 'Action non autorisée.' });
      return;
    }
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ error: 'Salon introuvable.' });
      return;
    }

    if (action === 'skip') {
      if (room.phase !== 'QUESTION') {
        res.status(400).json({ error: 'Impossible de passer hors de la phase de question.' });
        return;
      }
      const skipped = room.deck[room.currentQuestionIndex];
      if (!skipped) {
        res.status(400).json({ error: 'Aucune question active à remplacer.' });
        return;
      }
      room.paused = false;
      room.pausedRemainingMs = null;
      room.usedQuestionIds.add(skipped.id);
      const replacement = pickReplacementQuestion(room, skipped);
      if (!replacement) {
        res.status(400).json({ error: 'Aucune autre question disponible dans les filtres du salon.' });
        return;
      }
      room.deck[room.currentQuestionIndex] = replacement;
      room.usedQuestionIds.add(replacement.id);
      appendAdminChat(room, 'Un administrateur a remplacé cette question.');
      startQuestion(room, room.currentQuestionIndex);
      pushAdminEvent('admin', 'Question remplacée', undefined, room.code);
    } else if (action === 'reveal') {
      if (room.phase !== 'QUESTION') {
        res.status(400).json({ error: 'Aucune question en cours à révéler.' });
        return;
      }
      room.paused = false;
      room.pausedRemainingMs = null;
      finishQuestion(room);
      pushAdminEvent('admin', 'Réponse révélée', undefined, room.code);
    } else if (action === 'next') {
      if (room.phase !== 'REVEAL') {
        res.status(400).json({ error: 'Action disponible uniquement pendant la révélation.' });
        return;
      }
      room.paused = false;
      room.pausedRemainingMs = null;
      startQuestion(room, room.currentQuestionIndex + 1);
      pushAdminEvent('admin', 'Question suivante déclenchée', undefined, room.code);
    } else if (action === 'pause') {
      if (room.phase !== 'QUESTION' || room.paused) {
        res.status(400).json({ error: 'Impossible de mettre en pause actuellement.' });
        return;
      }
      const now = Date.now();
      const remaining = Math.max(1000, (room.questionEndsAt ?? now) - now);
      clearRoomTimers(room);
      room.paused = true;
      room.pausedRemainingMs = remaining;
      broadcastDelta(room, (prevRev, rev) => ({
        rev,
        prevRev,
        serverTime: now,
        paused: true,
        pausedRemainingMs: remaining,
      }));
      appendAdminChat(room, 'Partie mise en pause par un administrateur.');
      pushAdminEvent('admin', 'Partie en pause', `${Math.ceil(remaining / 1000)} s restantes`, room.code);
    } else if (action === 'resume') {
      if (room.phase !== 'QUESTION' || !room.paused) {
        res.status(400).json({ error: 'Cette partie n’est pas en pause.' });
        return;
      }
      const now = Date.now();
      const remaining = Math.max(1500, room.pausedRemainingMs ?? 10000);
      room.paused = false;
      room.pausedRemainingMs = null;
      room.questionEndsAt = now + remaining;
      room.questionTimer = setTimeout(() => {
        finishQuestion(room);
      }, remaining + 150);
      broadcastDelta(room, (prevRev, rev) => ({
        rev,
        prevRev,
        serverTime: now,
        paused: false,
        pausedRemainingMs: null,
        questionEndsAt: room.questionEndsAt,
      }));
      appendAdminChat(room, 'La partie reprend !');
      pushAdminEvent('admin', 'Partie reprise', `${Math.ceil(remaining / 1000)} s restantes`, room.code);
    } else if (action === 'extend-time' || action === 'reduce-time') {
      if (room.phase !== 'QUESTION') {
        res.status(400).json({ error: 'Ajustement du chrono disponible uniquement pendant une question.' });
        return;
      }
      const deltaMs = action === 'extend-time' ? 15_000 : -10_000;
      const now = Date.now();
      if (room.paused) {
        const nextRemaining = Math.max(3000, Math.min(180_000, (room.pausedRemainingMs ?? 10000) + deltaMs));
        room.pausedRemainingMs = nextRemaining;
        broadcastDelta(room, (prevRev, rev) => ({
          rev,
          prevRev,
          serverTime: now,
          paused: true,
          pausedRemainingMs: nextRemaining,
        }));
      } else {
        const currentRemaining = Math.max(0, (room.questionEndsAt ?? now) - now);
        const nextRemaining = Math.max(3000, Math.min(180_000, currentRemaining + deltaMs));
        if (room.questionTimer) {
          clearTimeout(room.questionTimer);
          room.questionTimer = undefined;
        }
        room.questionEndsAt = now + nextRemaining;
        room.questionTimer = setTimeout(() => {
          finishQuestion(room);
        }, nextRemaining + 150);
        broadcastDelta(room, (prevRev, rev) => ({
          rev,
          prevRev,
          serverTime: now,
          questionEndsAt: room.questionEndsAt,
        }));
      }
      appendAdminChat(
        room,
        action === 'extend-time'
          ? '+15 secondes ajoutées par un administrateur.'
          : '-10 secondes retirées par un administrateur.',
      );
      pushAdminEvent('admin', action === 'extend-time' ? 'Chrono +15s' : 'Chrono -10s', undefined, room.code);
    } else if (action === 'toggle-lock') {
      room.locked = !room.locked;
      const now = Date.now();
      broadcastDelta(room, (prevRev, rev) => ({
        rev,
        prevRev,
        serverTime: now,
        locked: room.locked,
      }));
      appendSystemChat(
        room,
        room.locked
          ? 'Les entrées du salon ont été verrouillées par un administrateur.'
          : 'Le salon est de nouveau ouvert aux nouveaux joueurs.',
      );
      pushAdminEvent('admin', room.locked ? 'Salon verrouillé' : 'Salon déverrouillé', undefined, room.code);
    } else if (action === 'toggle-chat-lock') {
      room.chatLocked = !room.chatLocked;
      const now = Date.now();
      broadcastDelta(room, (prevRev, rev) => ({
        rev,
        prevRev,
        serverTime: now,
        chatLocked: room.chatLocked,
      }));
      appendAdminChat(
        room,
        room.chatLocked
          ? 'Le chat a été temporairement verrouillé par un administrateur.'
          : 'Le chat a été réouvert.',
      );
      pushAdminEvent('admin', room.chatLocked ? 'Chat verrouillé' : 'Chat réouvert', undefined, room.code);
    } else if (action === 'clear-chat') {
      room.chat = [];
      emitToRoom(room.code, 'chat:cleared', {});
      appendSystemChat(room, 'Le chat a été effacé par un administrateur.');
      pushAdminEvent('admin', 'Chat effacé', undefined, room.code);
    } else if (action === 'close') {
      if (room.isTestRoom) {
        res.status(400).json({
          error: 'Le salon TEST permanent ne peut pas être supprimé (utilisez Réinitialiser).',
        });
        return;
      }
      const closedCode = room.code;
      closeRoomByAdmin(room, 'Ce salon a été fermé par un administrateur.');
      pushAdminEvent('admin', 'Salon fermé', undefined, closedCode);
    } else if (action === 'reset-test') {
      if (!room.isTestRoom) {
        res.status(400).json({ error: 'Action réservée au salon TEST.' });
        return;
      }
      for (const p of room.players.values()) {
        if (!p.isBot && p.socketId) {
          const targetSock = io.sockets.sockets.get(p.socketId);
          if (targetSock) {
            targetSock.emit('room:kicked', {
              reason: 'Le salon TEST a été réinitialisé par un administrateur.',
            });
            targetSock.leave(room.code);
          }
        }
      }
      createOrResetTestRoom(false);
      pushAdminEvent('admin', 'Salon TEST réinitialisé', undefined, TEST_ROOM_CODE);
    }

    scheduleAdminRoomsBroadcast(true);
    res.json({ ok: true, locked: Boolean(room.locked), chatLocked: Boolean(room.chatLocked), paused: Boolean(room.paused) });
  });

  function kickPlayerFromRoomInternal(
    room: InternalRoom,
    target: InternalPlayer,
    reasonText: string,
    opts?: { blockRejoin?: boolean; banReasonForEvent?: string },
  ) {
    if (target.disconnectTimer) clearTimeout(target.disconnectTimer);
    if (opts?.blockRejoin !== false) {
      room.kickedPlayers ??= new Map();
      room.kickedIps ??= new Set();
      room.kickedNicknames ??= new Set();
      room.kickedPlayers.set(target.id, {
        id: target.id,
        nickname: target.nickname,
        ...(target.ip ? { ip: target.ip } : {}),
        ...(reasonText ? { reason: reasonText } : {}),
        kickedAt: Date.now(),
      });
      room.kickedNicknames.add(target.nickname.toLowerCase());
      if (target.ip && !isLoopbackIp(target.ip)) {
        room.kickedIps.add(target.ip.toLowerCase());
      }
    }
    if (target.socketId) {
      const targetSocket = io.sockets.sockets.get(target.socketId);
      if (targetSocket) {
        targetSocket.emit('room:kicked', { reason: reasonText });
        targetSocket.leave(room.code);
      }
    }
    room.players.delete(target.id);
    room.submissions.delete(target.id);
    room.leaderboardDirty = true;
    promoteNextHostIfNeeded(room);
    scheduleCleanupIfEmpty(room);
    if (room.phase === 'LOBBY') {
      scheduleLobbyPresenceBroadcast(room, { forcePlayers: true });
    } else if (room.phase === 'QUESTION') {
      scheduleQuestionProgressBroadcast(room);
    } else if (room.phase === 'REVEAL' || room.phase === 'FINISHED') {
      emitRevealOrFinishedPlayersDelta(room);
    }
  }

  app.post('/api/admin/rooms/:code/kick', requireAdminAuth, (req, res) => {
    if (!checkAdminOrigin(req, res)) return;
    const code = parseAdminRoomCode(req.params.code);
    if (!code) {
      res.status(400).json({ error: 'Code de salon invalide.' });
      return;
    }
    const playerId = typeof req.body?.playerId === 'string' ? req.body.playerId.trim() : '';
    if (!playerId || playerId.length > 128) {
      res.status(400).json({ error: 'Identifiant joueur invalide.' });
      return;
    }
    const customReason =
      typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 160) : '';
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ error: 'Salon introuvable.' });
      return;
    }
    const target = room.players.get(playerId);
    if (!target) {
      res.status(404).json({ error: 'Joueur introuvable dans ce salon.' });
      return;
    }
    if (target.isBot) {
      res.status(400).json({ error: 'Impossible d’expulser un bot.' });
      return;
    }

    const reasonText = customReason
      ? `Vous avez été expulsé de cette partie par un administrateur (${customReason}).`
      : 'Vous avez été expulsé de cette partie par un administrateur. Vous ne pouvez plus revenir dans ce salon.';
    kickPlayerFromRoomInternal(room, target, reasonText, { blockRejoin: true });
    appendAdminChat(
      room,
      customReason
        ? `${target.nickname} a été exclu de la partie (${customReason}).`
        : `${target.nickname} a été exclu de la partie.`,
      { banner: false },
    );
    scheduleAdminRoomsBroadcast(true);
    pushAdminEvent('admin', 'Joueur expulsé', `${target.nickname}${customReason ? ` · ${customReason}` : ''}`, room.code);
    res.json({ ok: true });
  });

  app.post('/api/admin/rooms/:code/unkick', requireAdminAuth, (req, res) => {
    if (!checkAdminOrigin(req, res)) return;
    const code = parseAdminRoomCode(req.params.code);
    if (!code) {
      res.status(400).json({ error: 'Code de salon invalide.' });
      return;
    }
    const playerId = typeof req.body?.playerId === 'string' ? req.body.playerId.trim() : '';
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ error: 'Salon introuvable.' });
      return;
    }
    const record = room.kickedPlayers?.get(playerId);
    if (!record) {
      res.status(404).json({ error: 'Entrée d’expulsion introuvable.' });
      return;
    }
    room.kickedPlayers?.delete(playerId);
    room.kickedNicknames?.delete(record.nickname.toLowerCase());
    if (record.ip) {
      room.kickedIps?.delete(record.ip.toLowerCase());
    }
    scheduleAdminRoomsBroadcast(true);
    pushAdminEvent('admin', 'Expulsion levée', record.nickname, room.code);
    res.json({ ok: true });
  });

  function resolveBanExpiresAt(durationKey: unknown): number | null {
    const now = Date.now();
    if (durationKey === '1h') return now + 60 * 60 * 1000;
    if (durationKey === '24h') return now + 24 * 60 * 60 * 1000;
    if (durationKey === '7d') return now + 7 * 24 * 60 * 60 * 1000;
    return null;
  }

  function evictBannedIpEverywhere(ip: string, reasonText: string, publicReason?: string) {
    const normalized = ip.toLowerCase();
    for (const room of rooms.values()) {
      const targets: InternalPlayer[] = [];
      for (const p of room.players.values()) {
        if (!p.isBot && !p.isTwitchViewer && p.ip?.toLowerCase() === normalized) {
          targets.push(p);
        }
      }
      for (const target of targets) {
        kickPlayerFromRoomInternal(room, target, reasonText, { blockRejoin: true });
      }
      if (targets.length > 0) {
        const names = targets.map((t) => t.nickname).join(', ');
        const verb = targets.length > 1 ? 'ont été bannis' : 'a été banni';
        const suffix = publicReason ? ` (${publicReason})` : '';
        appendAdminChat(room, `${names} ${verb} du site${suffix}.`, { banner: false });
      }
    }
    for (const sock of io.sockets.sockets.values()) {
      const sockIp = getSocketClientIp(sock);
      if (sockIp === normalized) {
        sock.emit('room:kicked', { reason: reasonText });
        sock.disconnect(true);
      }
    }
  }

  app.post('/api/admin/rooms/:code/ban', requireAdminAuth, async (req, res) => {
    if (!checkAdminOrigin(req, res)) return;
    const code = parseAdminRoomCode(req.params.code);
    if (!code) {
      res.status(400).json({ error: 'Code de salon invalide.' });
      return;
    }
    const playerId = typeof req.body?.playerId === 'string' ? req.body.playerId.trim() : '';
    const customReason =
      typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 180) : '';
    const expiresAt = resolveBanExpiresAt(req.body?.duration);
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ error: 'Salon introuvable.' });
      return;
    }
    const target = room.players.get(playerId);
    if (!target) {
      res.status(404).json({ error: 'Joueur introuvable dans ce salon.' });
      return;
    }
    if (target.isBot || target.isTwitchViewer) {
      res.status(400).json({ error: 'Impossible de bannir par IP un bot ou un viewer Twitch.' });
      return;
    }
    const targetIp = normalizeClientIp(target.ip);
    if (!targetIp) {
      res.status(400).json({
        error: 'Adresse IP indisponible pour ce joueur. Utilisez « Expulser » à la place.',
      });
      return;
    }
    const adminIp = getRequestClientIp(req);
    if (adminIp && targetIp === adminIp) {
      res.status(400).json({ error: 'Impossible de bannir votre propre adresse IP.' });
      return;
    }

    const record = await upsertIpBan({
      ip: targetIp,
      nickname: target.nickname,
      reason: customReason || 'Comportement inapproprié',
      roomCode: room.code,
      expiresAt,
    });
    activeIpBansByIp.set(record.ip.toLowerCase(), record);

    const reasonText = customReason
      ? `Votre adresse IP a été bannie du site (${customReason}).`
      : 'Votre adresse IP a été bannie du site par un administrateur.';
    evictBannedIpEverywhere(record.ip, reasonText, customReason || undefined);

    scheduleAdminRoomsBroadcast(true);
    pushAdminEvent(
      'admin',
      'IP bannie du site',
      `${target.nickname}${customReason ? ` · ${customReason}` : ''}`,
      room.code,
    );
    res.json({ ok: true, ban: toAdminIpBanView(record) });
  });

  app.post('/api/admin/rooms/:code/adjust-score', requireAdminAuth, (req, res) => {
    if (!checkAdminOrigin(req, res)) return;
    const code = parseAdminRoomCode(req.params.code);
    if (!code) {
      res.status(400).json({ error: 'Code de salon invalide.' });
      return;
    }
    const playerId = typeof req.body?.playerId === 'string' ? req.body.playerId.trim() : '';
    const rawDelta = Number(req.body?.delta);
    if (!Number.isFinite(rawDelta) || Math.trunc(rawDelta) === 0) {
      res.status(400).json({ error: 'Ajustement de score invalide.' });
      return;
    }
    const delta = Math.max(-500, Math.min(500, Math.trunc(rawDelta)));
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ error: 'Salon introuvable.' });
      return;
    }
    const target = room.players.get(playerId);
    if (!target) {
      res.status(404).json({ error: 'Joueur introuvable.' });
      return;
    }
    target.score = Math.max(0, target.score + delta);
    target.lastDelta = delta;
    room.leaderboardDirty = true;
    emitRevealOrFinishedPlayersDelta(room);
    if (room.phase === 'LOBBY') {
      scheduleLobbyPresenceBroadcast(room, { forcePlayers: true });
    } else if (room.phase === 'QUESTION') {
      scheduleQuestionProgressBroadcast(room);
    }
    if (target.socketId) {
      const sock = io.sockets.sockets.get(target.socketId);
      if (sock) {
        sock.emit('player:me', {
          mePatch: { score: target.score, lastDelta: delta },
        });
      }
    }
    scheduleAdminRoomsBroadcast(true);
    pushAdminEvent(
      'admin',
      'Score ajusté',
      `${target.nickname} (${delta > 0 ? `+${delta}` : delta} pts → ${target.score})`,
      room.code,
    );
    res.json({ ok: true, score: target.score });
  });

  app.post('/api/admin/rooms/:code/promote-host', requireAdminAuth, (req, res) => {
    if (!checkAdminOrigin(req, res)) return;
    const code = parseAdminRoomCode(req.params.code);
    if (!code) {
      res.status(400).json({ error: 'Code de salon invalide.' });
      return;
    }
    const playerId = typeof req.body?.playerId === 'string' ? req.body.playerId.trim() : '';
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ error: 'Salon introuvable.' });
      return;
    }
    const target = room.players.get(playerId);
    if (!target || target.isBot || target.isTwitchViewer) {
      res.status(400).json({ error: 'Choisissez un joueur humain valide.' });
      return;
    }
    for (const p of room.players.values()) {
      p.isHost = p.id === target.id;
    }
    emitToRoom(room.code, 'room:hostChanged', {
      hostPlayerId: target.id,
      hostNickname: target.nickname,
    });
    appendAdminChat(room, `${target.nickname} est désormais l’hôte du salon.`);
    scheduleAdminRoomsBroadcast(true);
    pushAdminEvent('admin', 'Hôte transféré', target.nickname, room.code);
    res.json({ ok: true });
  });

  app.post('/api/admin/rooms/:code/settings', requireAdminAuth, (req, res) => {
    if (!checkAdminOrigin(req, res)) return;
    const code = parseAdminRoomCode(req.params.code);
    if (!code) {
      res.status(400).json({ error: 'Code de salon invalide.' });
      return;
    }
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ error: 'Salon introuvable.' });
      return;
    }
    if (typeof req.body?.timePerQuestion === 'number' && Number.isFinite(req.body.timePerQuestion)) {
      room.settings.timePerQuestion = Math.max(5, Math.min(120, Math.round(req.body.timePerQuestion)));
    }
    if (req.body?.advanceMode === 'auto' || req.body?.advanceMode === 'manual') {
      room.settings.advanceMode = req.body.advanceMode;
    }
    if (typeof req.body?.speedBonus === 'boolean') {
      room.settings.speedBonus = req.body.speedBonus;
    }
    broadcastSettingsUpdate(room, false);
    scheduleAdminRoomsBroadcast(true);
    pushAdminEvent('admin', 'Réglages modifiés en direct', undefined, room.code);
    res.json({ ok: true, settings: room.settings });
  });

  function toAdminIpBanView(record: IpBanRecord): Omit<IpBanRecord, 'ip'> {
    const { ip: _hiddenIp, ...rest } = record;
    return rest;
  }

  app.get('/api/admin/bans', requireAdminAuth, async (_req, res) => {
    const items = await listIpBans();
    activeIpBansByIp.clear();
    for (const b of items) {
      activeIpBansByIp.set(b.ip.toLowerCase(), b);
    }
    res.json({ items: items.map(toAdminIpBanView) });
  });

  app.post('/api/admin/bans', requireAdminAuth, async (req, res) => {
    if (!checkAdminOrigin(req, res)) return;
    const ip = normalizeClientIp(req.body?.ip);
    if (!ip) {
      res.status(400).json({ error: 'Adresse IP invalide.' });
      return;
    }
    const adminIp = getRequestClientIp(req);
    if (adminIp && ip === adminIp) {
      res.status(400).json({ error: 'Impossible de bannir votre propre adresse IP.' });
      return;
    }
    const nickname =
      typeof req.body?.nickname === 'string' ? req.body.nickname.trim().slice(0, 40) : undefined;
    const reason =
      typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 180) : undefined;
    const expiresAt = resolveBanExpiresAt(req.body?.duration);
    const record = await upsertIpBan({
      ip,
      nickname,
      reason: reason || 'Bannissement manuel',
      expiresAt,
    });
    activeIpBansByIp.set(record.ip.toLowerCase(), record);
    evictBannedIpEverywhere(
      record.ip,
      reason ? `Votre adresse IP a été bannie du site (${reason}).` : 'Votre adresse IP a été bannie du site.',
      reason || undefined,
    );
    scheduleAdminRoomsBroadcast(true);
    pushAdminEvent(
      'admin',
      'IP bannie manuellement',
      `${nickname || 'Adresse masquée'}${reason ? ` · ${reason}` : ''}`,
    );
    res.json({ ok: true, ban: toAdminIpBanView(record) });
  });

  app.delete('/api/admin/bans/:id', requireAdminAuth, async (req, res) => {
    if (!checkAdminOrigin(req, res)) return;
    const id = String(req.params.id || '').trim();
    if (!id || id.length > 64) {
      res.status(400).json({ error: 'Identifiant de ban invalide.' });
      return;
    }
    const removed = await deleteIpBan(id);
    if (!removed) {
      res.status(404).json({ error: 'Bannissement introuvable.' });
      return;
    }
    activeIpBansByIp.delete(removed.ip.toLowerCase());
    scheduleAdminRoomsBroadcast(true);
    pushAdminEvent('admin', 'IP débannie', removed.nickname || 'Bannissement levé');
    res.json({ ok: true });
  });

  app.get('/api/admin/questions/random', requireAdminAuth, (req, res) => {
    const bank = getAdminCombinedQuestionBank();
    const filtered = filterAdminQuestionsList(bank, {
      q: req.query['q'],
      id: req.query['id'],
      category: req.query['category'],
      difficulty: req.query['difficulty'],
      answerMode: req.query['answerMode'],
      ravus: req.query['ravus'],
      mediaType: req.query['mediaType'],
      source: req.query['source'],
    });
    if (filtered.length === 0) {
      res.json({ question: null, poolSize: 0 });
      return;
    }
    const pick = filtered[Math.floor(Math.random() * filtered.length)];
    res.json({ question: pick, poolSize: filtered.length });
  });

  app.get('/api/admin/questions/quality', requireAdminAuth, (_req, res) => {
    const bank = getAdminCombinedQuestionBank();
    const byNorm = new Map<string, QuizQuestion[]>();
    const shortPrompts: Array<{ id: string; shortId: string; prompt: string; category: string }> = [];
    const missingAnswers: Array<{ id: string; shortId: string; prompt: string; category: string }> = [];
    let totalScanned = 0;
    let missingExplanationCount = 0;

    for (const q of bank) {
      if (isDeezerCatalogQuestionId(q.id)) continue;
      totalScanned += 1;
      const trimmed = q.prompt.trim();
      const shortId = q.shortId ?? deriveShortIdFromSeed(q.id);
      if (trimmed.length < 10 && shortPrompts.length < 40) {
        shortPrompts.push({ id: q.id, shortId, prompt: q.prompt, category: q.category });
      }
      if (!q.explanation || !q.explanation.trim()) {
        missingExplanationCount += 1;
      }
      if (
        q.answerMode === 'free' &&
        (!q.acceptedAnswers || q.acceptedAnswers.length === 0) &&
        !q.correctAnswerDisplay?.trim() &&
        missingAnswers.length < 40
      ) {
        missingAnswers.push({ id: q.id, shortId, prompt: q.prompt, category: q.category });
      }
      const norm = normalizePromptForQuality(trimmed);
      if (norm.length >= 6) {
        const list = byNorm.get(norm);
        if (list) list.push(q);
        else byNorm.set(norm, [q]);
      }
    }

    const duplicateGroups: Array<{
      prompt: string;
      count: number;
      items: Array<{ id: string; shortId: string; category: string }>;
    }> = [];
    for (const group of byNorm.values()) {
      if (group.length < 2) continue;
      duplicateGroups.push({
        prompt: group[0].prompt,
        count: group.length,
        items: group.map((q) => ({
          id: q.id,
          shortId: q.shortId ?? deriveShortIdFromSeed(q.id),
          category: q.category,
        })),
      });
      if (duplicateGroups.length >= 40) break;
    }
    duplicateGroups.sort((a, b) => b.count - a.count);

    res.json({
      totalScanned,
      duplicateGroups,
      shortPrompts,
      missingAnswers,
      missingExplanationCount,
    });
  });

  app.get('/api/admin/questions', requireAdminAuth, (req, res) => {
    const { bank, stats } = getAdminBankStats();
    const filtered = filterAdminQuestionsList(bank, {
      q: req.query['q'],
      id: req.query['id'],
      category: req.query['category'],
      difficulty: req.query['difficulty'],
      answerMode: req.query['answerMode'],
      ravus: req.query['ravus'],
      mediaType: req.query['mediaType'],
      source: req.query['source'],
      sort: req.query['sort'],
    });
    const page = Math.max(1, Number(req.query['page']) || 1);
    const limit = Math.max(10, Math.min(100, Number(req.query['limit']) || 25));

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * limit;
    const items = filtered.slice(start, start + limit);

    res.json({
      items,
      total,
      ravusTotal: stats.ravusCount,
      page: safePage,
      limit,
      totalPages,
      categories: stats.categories,
      deezer: getDeezerWarmupStatus(),
    });
  });

  app.post('/api/admin/questions', requireAdminAuth, async (req, res) => {
    if (!checkAdminOrigin(req, res)) return;
    const validated = validateAdminQuestionInput(req.body);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    if (postgresStatus.configured) {
      const created = await adminCreateQuestionInPostgres(validated.data);
      if (!created.ok) {
        res.status(500).json({ error: created.error });
        return;
      }
      await reloadQuestionBankAndBroadcastLobbies();
      const createdItem = getGlobalQuestionBank().find((q) => q.id === created.id);
      pushAdminEvent('question', 'Question ajoutée', validated.data.category);
      res.status(201).json({ ok: true, question: createdItem });
      return;
    }

    const newId = `adm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const seenShortIds = new Set(
      runtimeFallbackQuestions
        .map((q) => q.shortId)
        .filter((sid): sid is string => Boolean(sid)),
    );
    const shortId = allocateUniqueShortId(newId, seenShortIds);
    const question = buildQuizQuestionFromInput(newId, validated.data, shortId);
    runtimeFallbackQuestions.unshift(question);
    await reloadQuestionBankAndBroadcastLobbies();
    pushAdminEvent('question', 'Question ajoutée', validated.data.category);
    res.status(201).json({ ok: true, question });
  });

  app.post('/api/admin/questions/ravus-bulk', requireAdminAuth, async (req, res) => {
    if (!checkAdminOrigin(req, res)) return;
    if (typeof req.body?.isRavus !== 'boolean') {
      res.status(400).json({ error: 'Paramètre isRavus invalide.' });
      return;
    }
    const isRavus = req.body.isRavus === true;
    const rawIds = req.body?.ids;
    if (rawIds !== undefined && !Array.isArray(rawIds)) {
      res.status(400).json({ error: 'Liste d’identifiants invalide.' });
      return;
    }
    if (Array.isArray(rawIds) && rawIds.length > 200) {
      res.status(400).json({ error: 'Maximum 200 identifiants par sélection.' });
      return;
    }

    try {
      const outcome = await enqueueRavusMutation(async () => {
        const bank = getAdminCombinedQuestionBank();
        let targetIds: string[];
        if (Array.isArray(rawIds) && rawIds.length > 0) {
          const requested = new Set(
            rawIds
              .filter((id): id is string => typeof id === 'string')
              .map((id) => id.trim())
              .filter((id) => id.length > 0 && id.length <= 200),
          );
          targetIds = bank.filter((q) => requested.has(q.id)).map((q) => q.id);
        } else {
          const filtered = filterAdminQuestionsList(bank, {
            q: req.body?.q,
            id: req.body?.id,
            category: req.body?.category,
            difficulty: req.body?.difficulty,
            answerMode: req.body?.answerMode,
            ravus: req.body?.ravus,
            mediaType: req.body?.mediaType,
            source: req.body?.source,
          });
          targetIds = filtered.map((q) => q.id);
        }

        if (targetIds.length === 0) {
          return {
            status: 200 as const,
            body: { ok: true, updatedCount: 0, ravusTotal: getAdminBankStats().stats.ravusCount },
          };
        }

        const result = await persistRavusFlagsByIds(targetIds, isRavus);
        if (!result.ok) {
          return { status: 500 as const, body: { error: result.error } };
        }

        pushAdminEvent(
          'ravus',
          isRavus ? 'Ajout groupé Mode Ravus' : 'Retrait groupé Mode Ravus',
          `${targetIds.length} question(s)`,
        );
        return {
          status: 200 as const,
          body: {
            ok: true,
            updatedCount: targetIds.length,
            ravusTotal: getAdminBankStats().stats.ravusCount,
          },
        };
      });
      res.status(outcome.status).json(outcome.body);
    } catch (err) {
      console.error('[admin] Bulk ravus error:', err);
      res.status(500).json({ error: 'Erreur lors de la mise à jour groupée Mode Ravus.' });
    }
  });

  app.put('/api/admin/questions/:id', requireAdminAuth, async (req, res) => {
    if (!checkAdminOrigin(req, res)) return;
    const questionId = safeDecodeParam(req.params.id);
    if (!questionId || questionId.length > 200) {
      res.status(400).json({ error: 'Identifiant manquant ou invalide.' });
      return;
    }
    if (isDeezerCatalogQuestionId(questionId)) {
      res.status(400).json({
        error:
          'Les questions auto-générées par Deezer ne peuvent pas être éditées manuellement.',
      });
      return;
    }
    const validated = validateAdminQuestionInput(req.body);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    if (postgresStatus.configured) {
      const updated = await adminUpdateQuestionInPostgres(questionId, validated.data);
      if (!updated.ok) {
        res.status(404).json({ error: updated.error });
        return;
      }
      await reloadQuestionBankAndBroadcastLobbies();
      const updatedItem = getGlobalQuestionBank().find((q) => q.id === questionId);
      pushAdminEvent('question', 'Question modifiée', validated.data.category);
      res.json({ ok: true, question: updatedItem });
      return;
    }

    const idx = runtimeFallbackQuestions.findIndex((q) => q.id === questionId);
    if (idx === -1) {
      res.status(404).json({ error: 'Question introuvable.' });
      return;
    }
    const updatedQ = buildQuizQuestionFromInput(
      questionId,
      validated.data,
      runtimeFallbackQuestions[idx].shortId,
    );
    runtimeFallbackQuestions[idx] = updatedQ;
    await reloadQuestionBankAndBroadcastLobbies();
    pushAdminEvent('question', 'Question modifiée', validated.data.category);
    res.json({ ok: true, question: updatedQ });
  });

  app.patch('/api/admin/questions/:id/ravus', requireAdminAuth, async (req, res) => {
    if (!checkAdminOrigin(req, res)) return;
    const questionId = safeDecodeParam(req.params.id);
    if (!questionId || questionId.length > 200) {
      res.status(400).json({ error: 'Identifiant manquant ou invalide.' });
      return;
    }
    if (typeof req.body?.isRavus !== 'boolean') {
      res.status(400).json({ error: 'Paramètre isRavus invalide.' });
      return;
    }
    const isRavus = req.body.isRavus === true;

    try {
      const outcome = await enqueueRavusMutation(async () => {
        const exists = getAdminCombinedQuestionBank().some((q) => q.id === questionId);
        if (!exists) {
          return { status: 404 as const, body: { error: 'Question introuvable.' } };
        }
        const result = await persistRavusFlagsByIds([questionId], isRavus);
        if (!result.ok) {
          return { status: 500 as const, body: { error: result.error } };
        }
        const updatedItem = getAdminCombinedQuestionBank().find((q) => q.id === questionId);
        pushAdminEvent(
          'ravus',
          isRavus ? 'Ajoutée au Mode Ravus' : 'Retirée du Mode Ravus',
          updatedItem?.category,
        );
        return {
          status: 200 as const,
          body: {
            ok: true,
            question: updatedItem,
            ravusTotal: getAdminBankStats().stats.ravusCount,
          },
        };
      });
      res.status(outcome.status).json(outcome.body);
    } catch (err) {
      console.error('[admin] Toggle ravus error:', err);
      res.status(500).json({ error: 'Erreur lors de la mise à jour du Mode Ravus.' });
    }
  });

  app.delete('/api/admin/questions/:id', requireAdminAuth, async (req, res) => {
    if (!checkAdminOrigin(req, res)) return;
    const questionId = safeDecodeParam(req.params.id);
    if (!questionId || questionId.length > 200) {
      res.status(400).json({ error: 'Identifiant manquant ou invalide.' });
      return;
    }
    if (isDeezerCatalogQuestionId(questionId)) {
      res.status(400).json({
        error:
          'Les questions auto-générées par Deezer ne peuvent pas être supprimées (utilisez Mode Ravus pour les exclure).',
      });
      return;
    }

    if (postgresStatus.configured) {
      const deleted = await adminDeleteQuestionInPostgres(questionId);
      if (!deleted.ok) {
        res.status(404).json({ error: deleted.error });
        return;
      }
      await reloadQuestionBankAndBroadcastLobbies();
      pushAdminEvent('question', 'Question supprimée');
      res.json({ ok: true });
      return;
    }

    const prevLen = runtimeFallbackQuestions.length;
    runtimeFallbackQuestions = runtimeFallbackQuestions.filter((q) => q.id !== questionId);
    if (runtimeFallbackQuestions.length === prevLen) {
      res.status(404).json({ error: 'Question introuvable.' });
      return;
    }
    await reloadQuestionBankAndBroadcastLobbies();
    pushAdminEvent('question', 'Question supprimée');
    res.json({ ok: true });
  });

  app.get('/api/admin/history', requireAdminAuth, async (_req, res) => {
    await ravusWriteQueue;
    const items = await listGameHistoryRecords(200);
    res.json({ items });
  });

  app.get('/api/admin/history/:id/ravus-questions', requireAdminAuth, async (req, res) => {
    const historyId = safeDecodeParam(req.params.id);
    if (!historyId || historyId.length > 128) {
      res.status(400).json({ error: 'Identifiant manquant ou invalide.' });
      return;
    }
    await ravusWriteQueue;
    const record = await getGameHistoryRecordById(historyId);
    if (!record) {
      res.status(404).json({ error: 'Partie introuvable dans l’historique.' });
      return;
    }
    const ids = Array.isArray(record.autoRavusQuestionIds) ? record.autoRavusQuestionIds : [];
    const byId = new Map(getAdminCombinedQuestionBank().map((q) => [q.id, q]));
    const items = ids.map((id) => {
      const found = byId.get(id);
      if (!found) {
        return {
          id,
          shortId: deriveShortIdFromSeed(id),
          prompt: 'Question supprimée ou non chargée',
          category: 'Inconnue',
          isRavus: false,
          missing: true,
        };
      }
      return {
        id: found.id,
        shortId: found.shortId ?? deriveShortIdFromSeed(found.id),
        prompt: found.prompt,
        category: found.category,
        isRavus: Boolean(found.isRavus),
      };
    });
    res.json({
      id: record.id,
      revertedAt: record.autoRavusRevertedAt ?? null,
      items,
    });
  });

  app.post('/api/admin/history/:id/revert-ravus', requireAdminAuth, async (req, res) => {
    if (!checkAdminOrigin(req, res)) return;
    const historyId = safeDecodeParam(req.params.id);
    if (!historyId || historyId.length > 128) {
      res.status(400).json({ error: 'Identifiant manquant ou invalide.' });
      return;
    }

    try {
      const outcome = await enqueueRavusMutation(async () => {
        const record = await getGameHistoryRecordById(historyId);
        if (!record) {
          return {
            status: 404 as const,
            body: { error: 'Partie introuvable dans l’historique.' },
          };
        }
        const ids = Array.isArray(record.autoRavusQuestionIds)
          ? Array.from(
              new Set(
                record.autoRavusQuestionIds.filter(
                  (id): id is string => typeof id === 'string' && id.trim().length > 0,
                ),
              ),
            )
          : [];
        if (ids.length === 0) {
          return {
            status: 400 as const,
            body: {
              error:
                'Aucune question n’a été ajoutée automatiquement au Mode Ravus pour cette partie.',
            },
          };
        }
        if (record.autoRavusRevertedAt) {
          return {
            status: 200 as const,
            body: {
              ok: true,
              alreadyReverted: true,
              revertedCount: 0,
              revertedAt: record.autoRavusRevertedAt,
            },
          };
        }

        const result = await persistRavusFlagsByIds(ids, false);
        if (!result.ok) {
          return { status: 500 as const, body: { error: result.error } };
        }

        const revertedAt = Date.now();
        await markGameHistoryAutoRavusReverted(historyId, revertedAt);
        pushAdminEvent('ravus', 'Ajouts auto-Ravus annulés', `${ids.length} question(s)`);
        if (adminNsp.sockets.size > 0) {
          adminNsp.emit('admin:historyUpdated');
        }
        return {
          status: 200 as const,
          body: {
            ok: true,
            revertedCount: ids.length,
            revertedAt,
          },
        };
      });
      res.status(outcome.status).json(outcome.body);
    } catch (err) {
      console.error('[admin] Revert auto-ravus error:', err);
      res.status(500).json({ error: 'Erreur lors de l’annulation des ajouts Mode Ravus.' });
    }
  });

  app.delete('/api/admin/history/:id', requireAdminAuth, async (req, res) => {
    if (!checkAdminOrigin(req, res)) return;
    const historyId = safeDecodeParam(req.params.id);
    if (!historyId || historyId.length > 128) {
      res.status(400).json({ error: 'Identifiant manquant ou invalide.' });
      return;
    }
    await ravusWriteQueue;
    const deleted = await deleteGameHistoryRecord(historyId);
    if (!deleted) {
      res.status(404).json({ error: 'Entrée introuvable.' });
      return;
    }
    if (adminNsp.sockets.size > 0) {
      adminNsp.emit('admin:historyUpdated');
    }
    res.json({ ok: true });
  });

  // Public & Admin Report Routes (Questions & Site Bugs)
  const REPORT_WINDOW_MS = 10 * 60 * 1000;
  const REPORT_MAX_PER_WINDOW = 15;
  const REPORT_DUPLICATE_COOLDOWN_MS = 15 * 1000;
  const reportIpHits = new Map<string, number[]>();
  const reportDuplicateCache = new Map<string, number>();
  const VALID_QUESTION_REASON_SET = new Set<string>(QUESTION_REPORT_REASONS.map((r) => r.id));
  const VALID_BUG_CATEGORY_SET = new Set<string>(BUG_REPORT_CATEGORIES.map((c) => c.id));
  const VALID_REPORT_STATUS_SET = new Set<ReportStatus>([
    'open',
    'in_progress',
    'resolved',
    'dismissed',
  ]);
  const sanitizeReportText = (value: unknown, maxLen: number): string =>
    typeof value === 'string'
      ? value
          .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
          .trim()
          .slice(0, maxLen)
      : '';

  app.post('/api/reports', async (req, res) => {
    const ip = req.ip || 'unknown';
    const now = Date.now();
    const recentHits = (reportIpHits.get(ip) ?? []).filter((t) => now - t < REPORT_WINDOW_MS);
    if (recentHits.length >= REPORT_MAX_PER_WINDOW) {
      res.status(429).json({
        error: 'Trop de signalements envoyés récemment. Réessayez dans quelques minutes.',
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const rawType = body['type'];
    const type: ReportType | null =
      rawType === 'question' || rawType === 'bug' ? rawType : null;
    if (!type) {
      res.status(400).json({ error: 'Type de signalement invalide.' });
      return;
    }

    const message = sanitizeReportText(body['message'], type === 'bug' ? 1000 : 600);
    const rawReasons = Array.isArray(body['reasons']) ? body['reasons'] : [];
    const allowedSet =
      type === 'question' ? VALID_QUESTION_REASON_SET : VALID_BUG_CATEGORY_SET;
    const reasons = Array.from(
      new Set(
        rawReasons
          .filter((r): r is string => typeof r === 'string' && allowedSet.has(r))
          .slice(0, 6),
      ),
    );

    if (reasons.length === 0) {
      res.status(400).json({
        error:
          type === 'question'
            ? 'Sélectionnez au moins un motif de signalement.'
            : 'Sélectionnez une catégorie de bug.',
      });
      return;
    }

    if (type === 'bug' && message.length < 8) {
      res.status(400).json({
        error: 'Décrivez le bug en quelques mots (8 caractères minimum).',
      });
      return;
    }

    const roomCodeRaw = sanitizeReportText(body['roomCode'], 12).toUpperCase();
    const roomCode = /^[A-Z0-9]{2,12}$/.test(roomCodeRaw) ? roomCodeRaw : undefined;
    const pagePath = sanitizeReportText(body['pagePath'], 160) || undefined;
    const reporterNickname = sanitizeReportText(body['reporterNickname'], 40) || undefined;
    const viewport = sanitizeReportText(body['viewport'], 60) || undefined;

    let questionId: string | undefined;
    let questionShortId: string | undefined;
    let questionPrompt: string | undefined;
    let questionCategory: string | undefined;
    let questionDifficulty: QuestionDifficulty | undefined;
    let questionAnswerMode: 'qcm' | 'free' | 'order' | 'map' | undefined;
    let questionExpectedAnswer: string | undefined;
    let userAnswer: string | undefined;
    let userAnswerCorrect: boolean | null | undefined;
    let suggestedCategory: string | undefined;
    let suggestedDifficulty: QuestionDifficulty | undefined;
    let clientMeta: ReportClientMeta | undefined;

    if (type === 'bug') {
      const rawMeta =
        body['clientMeta'] && typeof body['clientMeta'] === 'object' && !Array.isArray(body['clientMeta'])
          ? (body['clientMeta'] as Record<string, unknown>)
          : {};
      const headerUa = sanitizeReportText(req.headers['user-agent'], 320);
      const userAgent = sanitizeReportText(rawMeta['userAgent'], 320) || headerUa || undefined;
      const parsedUa = userAgent ? parseUserAgent(userAgent) : {};
      const rawDevice = rawMeta['deviceType'];
      const deviceType: ReportClientMeta['deviceType'] =
        rawDevice === 'mobile' || rawDevice === 'tablet' || rawDevice === 'desktop'
          ? rawDevice
          : parsedUa.deviceType;
      const rawPhase = rawMeta['gamePhase'];
      const gamePhase: RoomPhase | undefined =
        rawPhase === 'LOBBY' ||
        rawPhase === 'COUNTDOWN' ||
        rawPhase === 'QUESTION' ||
        rawPhase === 'REVEAL' ||
        rawPhase === 'FINISHED'
          ? rawPhase
          : undefined;
      const rawDpr = rawMeta['dpr'];
      const dpr =
        typeof rawDpr === 'number' && Number.isFinite(rawDpr) && rawDpr > 0 && rawDpr <= 8
          ? Math.round(rawDpr * 100) / 100
          : undefined;

      clientMeta = {
        browserName: sanitizeReportText(rawMeta['browserName'], 40) || parsedUa.browserName,
        browserVersion: sanitizeReportText(rawMeta['browserVersion'], 24) || parsedUa.browserVersion,
        osName: sanitizeReportText(rawMeta['osName'], 40) || parsedUa.osName,
        osVersion: sanitizeReportText(rawMeta['osVersion'], 24) || parsedUa.osVersion,
        deviceType,
        viewport: sanitizeReportText(rawMeta['viewport'], 40) || viewport,
        screen: sanitizeReportText(rawMeta['screen'], 40) || undefined,
        dpr,
        touch: typeof rawMeta['touch'] === 'boolean' ? rawMeta['touch'] : undefined,
        online: typeof rawMeta['online'] === 'boolean' ? rawMeta['online'] : undefined,
        language: sanitizeReportText(rawMeta['language'], 24) || undefined,
        timezone: sanitizeReportText(rawMeta['timezone'], 64) || undefined,
        gamePhase,
        userAgent,
      };
    }

    if (type === 'question') {
      const rawQId = sanitizeReportText(body['questionId'], 128);
      if (!rawQId) {
        res.status(400).json({ error: 'Identifiant de question manquant.' });
        return;
      }

      const bankQuestion = getGlobalQuestionBank().find(
        (q) => q.id === rawQId || (q.shortId && q.shortId.toUpperCase() === rawQId.toUpperCase()),
      );

      questionId = bankQuestion?.id ?? rawQId;
      questionShortId =
        bankQuestion?.shortId ??
        (sanitizeReportText(body['questionShortId'], 32) || undefined);
      questionPrompt =
        bankQuestion?.prompt.slice(0, 400) ??
        (sanitizeReportText(body['questionPrompt'], 400) || undefined);
      questionCategory =
        bankQuestion?.category ??
        (sanitizeReportText(body['questionCategory'], 80) || undefined);
      questionDifficulty =
        bankQuestion?.difficulty ??
        (body['questionDifficulty'] === 'facile' ||
        body['questionDifficulty'] === 'moyen' ||
        body['questionDifficulty'] === 'difficile'
          ? (body['questionDifficulty'] as QuestionDifficulty)
          : undefined);
      questionAnswerMode =
        bankQuestion?.answerMode ??
        (body['questionAnswerMode'] === 'qcm' ||
        body['questionAnswerMode'] === 'free' ||
        body['questionAnswerMode'] === 'order' ||
        body['questionAnswerMode'] === 'map'
          ? body['questionAnswerMode']
          : undefined);
      questionExpectedAnswer =
        bankQuestion?.correctAnswerDisplay?.slice(0, 220) ??
        (sanitizeReportText(body['questionExpectedAnswer'], 220) || undefined);

      const rawSuggestedCat = sanitizeReportText(body['suggestedCategory'], 80);
      if (rawSuggestedCat && reasons.includes('wrong_category')) {
        suggestedCategory = rawSuggestedCat;
      }
      const rawSuggestedDiff = body['suggestedDifficulty'];
      if (
        reasons.includes('wrong_difficulty') &&
        (rawSuggestedDiff === 'facile' ||
          rawSuggestedDiff === 'moyen' ||
          rawSuggestedDiff === 'difficile')
      ) {
        suggestedDifficulty = rawSuggestedDiff;
      }
      userAnswer = sanitizeReportText(body['userAnswer'], 300) || undefined;
      userAnswerCorrect =
        typeof body['userAnswerCorrect'] === 'boolean'
          ? body['userAnswerCorrect']
          : null;
    }

    const dupKey = `${ip}|${type}|${questionId ?? ''}|${reasons.join(',')}|${message.slice(0, 80)}`;
    const lastDup = reportDuplicateCache.get(dupKey) ?? 0;
    if (now - lastDup < REPORT_DUPLICATE_COOLDOWN_MS) {
      res.status(429).json({
        error: 'Ce signalement vient déjà d’être envoyé.',
      });
      return;
    }

    recentHits.push(now);
    reportIpHits.set(ip, recentHits);
    reportDuplicateCache.set(dupKey, now);
    if (reportDuplicateCache.size > 1500) {
      for (const [k, ts] of reportDuplicateCache) {
        if (now - ts > REPORT_WINDOW_MS) reportDuplicateCache.delete(k);
      }
    }

    try {
      const created = await createReportRecord({
        type,
        reasons: reasons as Array<QuestionReportReason | BugReportCategory>,
        message,
        suggestedCategory,
        suggestedDifficulty,
        questionId,
        questionShortId,
        questionPrompt,
        questionCategory,
        questionDifficulty,
        questionAnswerMode,
        questionExpectedAnswer,
        userAnswer,
        userAnswerCorrect,
        roomCode,
        pagePath,
        reporterNickname,
        viewport,
        clientMeta,
      });

      if (adminNsp.sockets.size > 0) {
        adminNsp.emit('admin:reportsUpdated');
      }
      pushAdminEvent(
        'report',
        type === 'question'
          ? `Signalement question ${questionShortId ? `#${questionShortId}` : ''}`.trim()
          : 'Signalement de bug site',
        message ? message.slice(0, 90) : reasons.join(', '),
        roomCode,
      );

      res.status(201).json({
        ok: true,
        id: created.id,
        refCode: created.refCode,
      });
    } catch (err) {
      console.error('[reports] Failed to save report:', err);
      res.status(500).json({ error: 'Impossible d’enregistrer le signalement.' });
    }
  });

  app.get('/api/admin/reports', requireAdminAuth, async (_req, res) => {
    const items = await listReportRecords(600);
    let openTotal = 0;
    let openQuestions = 0;
    let openBugs = 0;
    let inProgress = 0;
    let resolved = 0;
    let dismissed = 0;
    for (const r of items) {
      if (r.status === 'open') {
        openTotal += 1;
        if (r.type === 'bug') openBugs += 1;
        else openQuestions += 1;
      } else if (r.status === 'in_progress') {
        inProgress += 1;
        if (r.type === 'bug') openBugs += 1;
        else openQuestions += 1;
      } else if (r.status === 'resolved') {
        resolved += 1;
      } else {
        dismissed += 1;
      }
    }
    res.json({
      items,
      counts: {
        total: items.length,
        open: openTotal,
        inProgress,
        unresolved: openTotal + inProgress,
        openQuestions,
        openBugs,
        resolved,
        dismissed,
      },
    });
  });

  app.patch('/api/admin/reports/:id', requireAdminAuth, async (req, res) => {
    if (!checkAdminOrigin(req, res)) return;
    const reportId = safeDecodeParam(req.params.id);
    if (!reportId || reportId.length > 128) {
      res.status(400).json({ error: 'Identifiant invalide.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const patch: { status?: ReportStatus; adminNote?: string | null } = {};
    if (body['status'] !== undefined) {
      if (
        typeof body['status'] !== 'string' ||
        !VALID_REPORT_STATUS_SET.has(body['status'] as ReportStatus)
      ) {
        res.status(400).json({ error: 'Statut invalide.' });
        return;
      }
      patch.status = body['status'] as ReportStatus;
    }
    if (body['adminNote'] !== undefined) {
      patch.adminNote =
        body['adminNote'] === null
          ? null
          : sanitizeReportText(body['adminNote'], 400);
    }
    const updated = await updateReportRecord(reportId, patch);
    if (!updated) {
      res.status(404).json({ error: 'Signalement introuvable.' });
      return;
    }
    if (adminNsp.sockets.size > 0) {
      adminNsp.emit('admin:reportsUpdated');
    }
    res.json({ ok: true, report: updated });
  });

  app.post('/api/admin/reports/bulk-status', requireAdminAuth, async (req, res) => {
    if (!checkAdminOrigin(req, res)) return;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const rawStatus = body['status'];
    if (
      typeof rawStatus !== 'string' ||
      !VALID_REPORT_STATUS_SET.has(rawStatus as ReportStatus)
    ) {
      res.status(400).json({ error: 'Statut invalide.' });
      return;
    }
    const questionId = sanitizeReportText(body['questionId'], 128) || undefined;
    const ids = Array.isArray(body['ids'])
      ? body['ids']
          .filter((x): x is string => typeof x === 'string' && x.trim().length > 0 && x.length <= 128)
          .slice(0, 200)
      : undefined;
    const adminNote = sanitizeReportText(body['adminNote'], 400) || undefined;
    if (!questionId && (!ids || ids.length === 0)) {
      res.status(400).json({ error: 'Aucune cible précisée.' });
      return;
    }
    const updatedCount = await bulkUpdateReportStatus({
      questionId,
      ids,
      status: rawStatus as ReportStatus,
      adminNote,
    });
    if (adminNsp.sockets.size > 0) {
      adminNsp.emit('admin:reportsUpdated');
    }
    res.json({ ok: true, updatedCount });
  });

  app.delete('/api/admin/reports/:id', requireAdminAuth, async (req, res) => {
    if (!checkAdminOrigin(req, res)) return;
    const reportId = safeDecodeParam(req.params.id);
    if (!reportId || reportId.length > 128) {
      res.status(400).json({ error: 'Identifiant invalide.' });
      return;
    }
    const deleted = await deleteReportRecord(reportId);
    if (!deleted) {
      res.status(404).json({ error: 'Signalement introuvable.' });
      return;
    }
    if (adminNsp.sockets.size > 0) {
      adminNsp.emit('admin:reportsUpdated');
    }
    res.json({ ok: true });
  });

  // Twitch OAuth 2.0 Routes
  app.get('/api/auth/url', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const clientId = process.env['TWITCH_CLIENT_ID']?.trim();
    const clientSecret = process.env['TWITCH_CLIENT_SECRET']?.trim();
    if (!clientId || !clientSecret) {
      res.status(500).json({
        error:
          'TWITCH_CLIENT_ID et TWITCH_CLIENT_SECRET doivent être configurés dans Settings > Secrets.',
      });
      return;
    }

    const flowMode = req.query['mode'] === 'redirect' ? 'redirect' : 'popup';
    const appUrl = getAppUrl(req);
    const isHttps = appUrl.startsWith('https://') || req.secure;
    // Top-level same-tab redirect flows use first-party SameSite=Lax cookies (never blocked by
    // Safari ITP / Brave Shields / Firefox ETP). Iframe popup flows require SameSite=None; Secure.
    const stateCookieOptions = {
      ...STATE_COOKIE_BASE,
      secure: isHttps,
      sameSite: (flowMode === 'redirect' ? 'lax' : isHttps ? 'none' : 'lax') as 'none' | 'lax',
    };

    const { state, nonce } = createOAuthState(flowMode);
    res.cookie(STATE_COOKIE_NAME, nonce, {
      ...stateCookieOptions,
      maxAge: 10 * 60 * 1000,
    });

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: getRedirectUri('/auth/callback', req),
      response_type: 'code',
      scope: 'chat:read',
      state,
    });
    res.json({
      url: `https://id.twitch.tv/oauth2/authorize?${params.toString()}`,
      expectedOrigin: appUrl,
    });
  });

  app.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
    const errorDescription =
      typeof req.query['error_description'] === 'string'
        ? req.query['error_description']
        : undefined;
    const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
    const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
    const stateNonce = req.cookies?.[STATE_COOKIE_NAME] as string | undefined;

    const appUrl = getAppUrl(req);
    const isHttps = appUrl.startsWith('https://') || req.secure;
    const clearStateCookie = (mode: 'popup' | 'redirect') => {
      res.clearCookie(STATE_COOKIE_NAME, {
        ...STATE_COOKIE_BASE,
        secure: isHttps,
        sameSite: (mode === 'redirect' ? 'lax' : isHttps ? 'none' : 'lax') as 'none' | 'lax',
      });
    };
    const respondError = (mode: 'popup' | 'redirect', status: number, message: string) => {
      if (mode === 'redirect') {
        res.redirect(302, `/?twitch_error=${encodeURIComponent(message)}`);
        return;
      }
      res.status(status).type('html').send(renderOAuthCallbackHtml(false, message));
    };

    if (error) {
      const mode = popOAuthStateMode(state);
      clearStateCookie(mode);
      const msg =
        error === 'access_denied'
          ? 'Autorisation Twitch annulée.'
          : errorDescription || `Erreur Twitch : ${error}`;
      console.warn('[twitch-oauth] callback error from provider:', error);
      respondError(mode, 400, msg);
      return;
    }

    if (!code) {
      const mode = popOAuthStateMode(state);
      clearStateCookie(mode);
      console.warn('[twitch-oauth] callback missing authorization code');
      respondError(mode, 400, 'Code d’autorisation Twitch manquant.');
      return;
    }

    const stateCheck = consumeOAuthStateDetailed(state, stateNonce);
    clearStateCookie(stateCheck.mode);
    if (!stateCheck.ok) {
      console.warn('[twitch-oauth] state check failed:', stateCheck.reason);
      const reasonMsg =
        stateCheck.reason === 'missing_cookie'
          ? 'Cookie de sécurité OAuth absent. Vérifiez que votre navigateur autorise les cookies sur ce site puis réessayez.'
          : stateCheck.reason === 'expired'
            ? 'La demande de connexion Twitch a expiré. Veuillez réessayer.'
            : 'Session OAuth invalide ou réinitialisée. Veuillez réessayer.';
      respondError(stateCheck.mode, 400, reasonMsg);
      return;
    }

    const flowMode = stateCheck.mode;
    const sessionCookieOptions = {
      ...BASE_COOKIE_OPTIONS,
      secure: isHttps,
      sameSite: (flowMode === 'redirect' ? 'lax' : isHttps ? 'none' : 'lax') as 'none' | 'lax',
    };

    const clientId = process.env['TWITCH_CLIENT_ID']?.trim() || '';
    const clientSecret = process.env['TWITCH_CLIENT_SECRET']?.trim() || '';
    if (!clientId || !clientSecret) {
      respondError(flowMode, 500, 'Identifiants Twitch manquants côté serveur.');
      return;
    }

    try {
      const tokenResp = await fetch('https://id.twitch.tv/oauth2/token', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          code,
          grant_type: 'authorization_code',
          redirect_uri: getRedirectUri('/auth/callback', req),
        }),
        signal: AbortSignal.timeout(8000),
      });

      const tokenData = (await tokenResp.json()) as {
        access_token?: string;
        message?: string;
        error?: string;
      };
      if (!tokenResp.ok || !tokenData.access_token) {
        throw new Error(tokenData.message || tokenData.error || 'Échec échange de token Twitch');
      }

      const userResp = await fetch('https://api.twitch.tv/helix/users', {
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
          'Client-Id': clientId,
        },
        signal: AbortSignal.timeout(8000),
      });
      const userJson = (await userResp.json()) as {
        data?: Array<{
          id: string;
          login: string;
          display_name: string;
          profile_image_url: string;
        }>;
      };
      const rawUser = userJson.data?.[0];
      if (!userResp.ok || !rawUser) {
        throw new Error('Impossible de récupérer le profil Twitch.');
      }

      const twitchUser: TwitchUserProfile = {
        id: rawUser.id,
        login: rawUser.login,
        displayName: rawUser.display_name || rawUser.login,
        profileImageUrl: rawUser.profile_image_url || '',
      };

      const sessionId = crypto.randomBytes(32).toString('hex');
      saveTwitchSession(sessionId, tokenData.access_token, twitchUser);
      res.cookie(SESSION_COOKIE_NAME, sessionId, {
        ...sessionCookieOptions,
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
      if (flowMode === 'redirect') {
        res.redirect(302, '/?twitch=connected');
        return;
      }
      res.type('html').send(renderOAuthCallbackHtml(true));
    } catch (err) {
      console.error('Twitch OAuth callback error:', err);
      respondError(flowMode, 500, 'Erreur lors de la connexion à Twitch.');
    }
  });

  app.get('/api/auth/status', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const configured = Boolean(
      process.env['TWITCH_CLIENT_ID']?.trim() && process.env['TWITCH_CLIENT_SECRET']?.trim(),
    );
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const session = getTwitchSession(sid);
    res.json({
      configured,
      connected: Boolean(session),
      user: session ? session.user : null,
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Forbidden origin' });
      return;
    }
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    deleteTwitchSession(sid);
    const appUrl = getAppUrl(req);
    const isHttps = appUrl.startsWith('https://') || req.secure;
    res.clearCookie(SESSION_COOKIE_NAME, {
      ...BASE_COOKIE_OPTIONS,
      secure: isHttps,
      sameSite: (isHttps ? 'none' : 'lax') as 'none' | 'lax',
    });
    res.json({ ok: true });
  });

  app.post('/api/auth/socket-ticket', (req, res) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Forbidden origin' });
      return;
    }
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const session = getTwitchSession(sid);
    if (!sid || !session) {
      res.status(401).json({ error: 'Session Twitch expirée ou absente.' });
      return;
    }
    res.json({ ticket: createSocketAuthTicket(sid) });
  });

  app.get('/api/deezer/search', async (req, res) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      const genre = typeof req.query.genre === 'string' ? req.query.genre.trim() : '';
      const rawLimit = Number(req.query.limit ?? 20);
      const limit = Number.isFinite(rawLimit) ? Math.min(40, Math.max(1, Math.trunc(rawLimit))) : 20;
      const tracks =
        !q && genre
          ? await getDeezerChartTracks(genre, limit)
          : await searchDeezerTracks(q, limit);
      res.json({ tracks });
    } catch (err) {
      console.error('[deezer] search error:', err);
      res.status(502).json({ error: 'Impossible de contacter l’API Deezer pour le moment.' });
    }
  });

  app.get('/api/deezer/preview/:trackId', async (req, res) => {
    await proxyDeezerPreviewAudio(req.params.trackId || '', req, res);
  });

  // Server-authoritative proxy for Devine le film frames (prevents URL title leaks & peeking locked frames)
  app.get('/api/movie-frames/:roomCode/:questionId/:frameIndex', async (req, res) => {
    const roomCode = (req.params.roomCode || '').toUpperCase().trim();
    const questionId = (req.params.questionId || '').trim();
    const frameIndex = Number.parseInt(req.params.frameIndex || '', 10);
    const requesterPlayerId = typeof req.query['p'] === 'string' ? req.query['p'].trim() : '';

    if (
      !roomCode ||
      !questionId ||
      !Number.isInteger(frameIndex) ||
      frameIndex < 0 ||
      frameIndex >= MOVIE_FRAME_COUNT
    ) {
      res.status(400).send('Requête invalide');
      return;
    }

    const room = rooms.get(roomCode);
    if (!room) {
      res.status(404).send('Salon introuvable');
      return;
    }

    const activeQuestion = room.deck[room.currentQuestionIndex];
    if (
      !activeQuestion ||
      activeQuestion.id !== questionId ||
      !isMovieFramesQuestion(activeQuestion) ||
      !activeQuestion.movieFrameId
    ) {
      res.status(404).send('Question introuvable');
      return;
    }

    if (room.phase === 'QUESTION') {
      const player = requesterPlayerId ? room.players.get(requesterPlayerId) : undefined;
      if (!player) {
        res.setHeader('Cache-Control', 'no-store');
        res.status(403).send('Accès refusé');
        return;
      }
      const unlocked = getMovieFramesUsedForPlayer(player, activeQuestion);
      if (frameIndex >= unlocked) {
        res.setHeader('Cache-Control', 'no-store');
        res.status(403).send('Image verrouillée');
        return;
      }
    } else if (room.phase !== 'REVEAL' && room.phase !== 'FINISHED') {
      res.setHeader('Cache-Control', 'no-store');
      res.status(403).send('Image indisponible');
      return;
    }

    // Fast path: once uploaded to Cloudflare R2, redirect directly to the CDN (0 bytes through Node)
    const r2Url = getMovieFrameR2Url(activeQuestion.movieFrameId, frameIndex);
    if (r2Url) {
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.redirect(302, r2Url);
      return;
    }

    const img = await fetchMovieFrameImage(activeQuestion.movieFrameId, frameIndex);
    if (!img) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(502).send('Image indisponible');
      return;
    }

    // Private browser cache lets main view, filmstrip thumbnail, zoom lightbox & reveal share one download
    res.setHeader('ETag', img.etag);
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.headers['if-none-match'] === img.etag) {
      res.status(304).end();
      return;
    }
    res.setHeader('Content-Type', img.contentType);
    res.send(img.buffer);
  });

  const cachedAudioBuffers = new Map<string, { buf: Buffer; mime: string }>();

  app.get('/api/media/audio/:track', (req, res) => {
    const key = req.params.track.replace(/\.(wav|mp3)$/i, '').toLowerCase();
    const synth = AUDIO_TRACKS[key];
    if (!synth) {
      res.status(404).send('Audio not found');
      return;
    }

    let cached = cachedAudioBuffers.get(key);
    if (!cached) {
      const mp3Candidates = [
        path.resolve(__dirname, 'public', 'media', 'audio', `${key}.mp3`),
        path.resolve(__dirname, 'dist', 'media', 'audio', `${key}.mp3`),
      ];
      let loadedMp3: Buffer | null = null;
      for (const candidate of mp3Candidates) {
        if (fs.existsSync(candidate)) {
          try {
            loadedMp3 = fs.readFileSync(candidate);
            break;
          } catch {
            // fallback to next candidate or WAV
          }
        }
      }
      cached = loadedMp3
        ? { buf: loadedMp3, mime: 'audio/mpeg' }
        : { buf: synth(), mime: 'audio/wav' };
      cachedAudioBuffers.set(key, cached);
    }

    res.setHeader('Content-Type', cached.mime);
    res.setHeader('Content-Length', cached.buf.length);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(cached.buf);
  });

  app.get('/api/media/language/:clipKey', async (req, res) => {
    try {
      const r2Url = getLanguageClipR2Url(req.params.clipKey || '');
      if (r2Url) {
        res.setHeader('Cache-Control', 'public, max-age=604800');
        res.redirect(302, r2Url);
        return;
      }
      const clip = await getOrGenerateLanguageClip(req.params.clipKey || '');
      if (!clip) {
        res.status(404).send('Language audio clip not found');
        return;
      }
      sendAudioWithRangeSupport(req, res, clip.buffer, clip.mimeType);
    } catch (err) {
      const status = getLanguageClipErrorStatus(err);
      console.error('[language-audio] Failed to serve language clip:', err);
      res.status(status).json({
        error:
          status === 429
            ? 'Quota TTS atteint temporairement. Réessayez plus tard ou utilisez une clé API facturée.'
            : 'Impossible de générer cet extrait vocal pour le moment.',
      });
    }
  });

  app.get('/api/media/flag/:country', (req, res) => {
    const key = req.params.country.replace(/\.svg$/i, '').toLowerCase();
    const svg = SVG_FLAGS[key];
    if (!svg) {
      res.status(404).send('Flag not found');
      return;
    }
    res.setHeader('Content-Type', 'image/svg+xml');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(svg);
  });

  app.get('/api/media/avatar/:seed', (req, res) => {
    const key = req.params.seed.replace(/\.svg$/i, '').slice(0, 48);
    const svg = buildTwitchAvatarSvg(key);
    res.setHeader('Content-Type', 'image/svg+xml');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(svg);
  });

  let cachedWorldTopoJson: Buffer | null = null;
  app.get('/assets/world-110m-v1.topo.json', (_req, res) => {
    if (!cachedWorldTopoJson) {
      const candidates = [
        path.resolve(__dirname, 'public', 'assets', 'world-110m-v1.topo.json'),
        path.resolve(__dirname, 'dist', 'assets', 'world-110m-v1.topo.json'),
      ];
      const found = candidates.find((p) => fs.existsSync(p));
      if (!found) {
        res.status(404).send('World map topology not found');
        return;
      }
      cachedWorldTopoJson = fs.readFileSync(found);
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(cachedWorldTopoJson);
  });

  let cachedFranceDeptsGeoJson: Buffer | null = null;
  app.get('/assets/france-departements.geo.json', (_req, res) => {
    if (!cachedFranceDeptsGeoJson) {
      const candidates = [
        path.resolve(__dirname, 'public', 'assets', 'france-departements.geo.json'),
        path.resolve(__dirname, 'dist', 'assets', 'france-departements.geo.json'),
      ];
      const found = candidates.find((p) => fs.existsSync(p));
      if (!found) {
        res.status(404).send('France departments GeoJSON not found');
        return;
      }
      cachedFranceDeptsGeoJson = fs.readFileSync(found);
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(cachedFranceDeptsGeoJson);
  });

  let cachedFranceRegionsGeoJson: Buffer | null = null;
  app.get('/assets/france-regions.geo.json', (_req, res) => {
    if (!cachedFranceRegionsGeoJson) {
      const candidates = [
        path.resolve(__dirname, 'public', 'assets', 'france-regions.geo.json'),
        path.resolve(__dirname, 'dist', 'assets', 'france-regions.geo.json'),
      ];
      const found = candidates.find((p) => fs.existsSync(p));
      if (!found) {
        res.status(404).send('France regions GeoJSON not found');
        return;
      }
      cachedFranceRegionsGeoJson = fs.readFileSync(found);
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(cachedFranceRegionsGeoJson);
  });

  function broadcastDelta(
    room: InternalRoom,
    buildDelta: (prevRev: number, nextRev: number) => RoomDeltaPayload,
  ) {
    if (room.broadcastThrottleTimer) {
      clearTimeout(room.broadcastThrottleTimer);
      room.broadcastThrottleTimer = undefined;
    }
    if (room.lobbyPresenceTimer) {
      clearTimeout(room.lobbyPresenceTimer);
      room.lobbyPresenceTimer = undefined;
    }
    if (room.questionProgressTimer) {
      clearTimeout(room.questionProgressTimer);
      room.questionProgressTimer = undefined;
    }
    room.lastBroadcastAt = Date.now();
    const prevRev = room.stateRev;
    const nextRev = prevRev + 1;
    room.stateRev = nextRev;
    const delta = buildDelta(prevRev, nextRev);
    if (room.phase === 'LOBBY') {
      room.lastLobbyPreviewSig = (room.lastBroadcastPlayerOrder ?? [])
        .map((id) => {
          const p = room.lastBroadcastPlayers?.get(id);
          return p ? `${p.id}:${p.connected ? 1 : 0}:${p.isHost ? 1 : 0}` : id;
        })
        .join(',');
    }
    emitToRoom(room.code, 'room:delta', delta);
    scheduleAdminRoomsBroadcast();
  }

  function broadcastState(room: InternalRoom, options?: { full?: boolean }) {
    if (room.broadcastThrottleTimer) {
      clearTimeout(room.broadcastThrottleTimer);
      room.broadcastThrottleTimer = undefined;
    }
    if (room.lobbyPresenceTimer) {
      clearTimeout(room.lobbyPresenceTimer);
      room.lobbyPresenceTimer = undefined;
    }
    if (room.questionProgressTimer) {
      clearTimeout(room.questionProgressTimer);
      room.questionProgressTimer = undefined;
    }
    room.lastBroadcastAt = Date.now();
    room.stateRev += 1;
    room.playersRev += 1;
    const state = buildRoomState(room, { full: options?.full });
    if (room.phase === 'LOBBY') {
      room.lastLobbyPreviewSig = state.players
        .map((p) => `${p.id}:${p.connected ? 1 : 0}:${p.isHost ? 1 : 0}`)
        .join(',');
    }
    emitToRoom(room.code, 'room:state', state);
    if (room.phase === 'LOBBY' && room.mode !== 'streamer') {
      emitHostLobbyCounts(room);
    }
    scheduleAdminRoomsBroadcast();
  }

  function scheduleThrottledBroadcast(room: InternalRoom) {
    if (room.phase === 'LOBBY') {
      scheduleLobbyPresenceBroadcast(room);
      return;
    }
    if (room.phase === 'QUESTION') {
      scheduleQuestionProgressBroadcast(room);
      return;
    }
    const intervalMs = 350;
    const now = Date.now();
    const elapsed = now - (room.lastBroadcastAt ?? 0);
    if (elapsed >= intervalMs) {
      emitRevealOrFinishedPlayersDelta(room);
      return;
    }
    if (!room.broadcastThrottleTimer) {
      room.broadcastThrottleTimer = setTimeout(() => {
        room.broadcastThrottleTimer = undefined;
        emitRevealOrFinishedPlayersDelta(room);
      }, intervalMs - elapsed);
    }
  }

  function emitRevealOrFinishedPlayersDelta(room: InternalRoom) {
    if (!rooms.has(room.code) || (room.phase !== 'REVEAL' && room.phase !== 'FINISHED')) return;
    const sortedAll = getSortedRoomPlayers(room);
    const targetPlayers = getTargetPreviewPlayers(room, sortedAll);
    const playersDelta = computePlayersDelta(room, targetPlayers);
    if (!playersDelta) return;
    broadcastDelta(room, (prevRev, rev) => ({
      rev,
      prevRev,
      serverTime: Date.now(),
      playersDelta,
      ...(room.phase === 'REVEAL' && room.reveal
        ? {
            revealPatch: {
              questionId: room.reveal.questionId,
              playerResults: room.reveal.playerResults,
              fastestResponder: room.reveal.fastestResponder,
            },
          }
        : {}),
    }));
  }

  function emitLobbyPresenceNow(room: InternalRoom, forcePlayers = false) {
    if (!rooms.has(room.code) || room.phase !== 'LOBBY') return;
    room.lastLobbyPresenceAt = Date.now();
    let connectedPlayersCount = 0;
    let hostPlayer: InternalPlayer | undefined;
    for (const p of room.players.values()) {
      if (p.connected) connectedPlayersCount += 1;
      if (p.isHost && !hostPlayer) hostPlayer = p;
    }
    const totalPlayersCount = room.players.size;
    const countsSig = `${totalPlayersCount}:${connectedPlayersCount}:${hostPlayer?.id ?? ''}`;
    const countsChanged = countsSig !== room.lastLobbyCountsSig;
    room.lastLobbyCountsSig = countsSig;

    const previewPlayers = getLobbyPreviewPlayers(room, 24);
    const sig = previewPlayers
      .map((p) => `${p.id}:${p.connected ? 1 : 0}:${p.isHost ? 1 : 0}:${p.avatarUrl ?? ''}`)
      .join(',');
    const playersChanged = forcePlayers || sig !== room.lastLobbyPreviewSig;
    room.lastLobbyPreviewSig = sig;

    const playersDelta = playersChanged
      ? computePlayersDelta(room, previewPlayers)
      : undefined;

    if (!countsChanged && !playersDelta) {
      return;
    }

    const payload: LobbyPresencePayload = {
      serverTime: Date.now(),
    };
    if (countsChanged) {
      payload.totalPlayersCount = totalPlayersCount;
      payload.connectedPlayersCount = connectedPlayersCount;
      if (hostPlayer) {
        payload.hostPlayerId = hostPlayer.id;
        payload.hostNickname = hostPlayer.nickname;
      }
    }
    if (playersDelta) {
      payload.playersDelta = playersDelta;
    }
    emitToRoom(room.code, 'lobby:presence', payload);
  }

  function scheduleLobbyPresenceBroadcast(room: InternalRoom, opts?: { forcePlayers?: boolean }) {
    if (room.phase !== 'LOBBY') return;
    scheduleAdminRoomsBroadcast();
    if (opts?.forcePlayers) {
      if (room.lobbyPresenceTimer) {
        clearTimeout(room.lobbyPresenceTimer);
        room.lobbyPresenceTimer = undefined;
      }
      emitLobbyPresenceNow(room, true);
      return;
    }
    const intervalMs = room.players.size >= 150 ? 700 : 500;
    const now = Date.now();
    const elapsed = now - (room.lastLobbyPresenceAt ?? 0);
    if (elapsed >= intervalMs) {
      if (room.lobbyPresenceTimer) {
        clearTimeout(room.lobbyPresenceTimer);
        room.lobbyPresenceTimer = undefined;
      }
      emitLobbyPresenceNow(room, false);
      return;
    }
    if (!room.lobbyPresenceTimer) {
      room.lobbyPresenceTimer = setTimeout(() => {
        room.lobbyPresenceTimer = undefined;
        emitLobbyPresenceNow(room, false);
      }, intervalMs - elapsed);
    }
  }

  function emitQuestionProgressNow(room: InternalRoom) {
    if (!rooms.has(room.code) || room.phase !== 'QUESTION') return;
    room.lastQuestionProgressAt = Date.now();
    const sortedAll = getSortedRoomPlayers(room);
    let connectedPlayersCount = 0;
    let answeredPlayersCount = 0;
    for (const p of sortedAll) {
      if (p.connected) {
        connectedPlayersCount += 1;
        if (room.submissions.has(p.id)) answeredPlayersCount += 1;
      }
    }
    const top10AnsweredIds: string[] = [];
    for (let i = 0; i < sortedAll.length && i < 10; i++) {
      const p = sortedAll[i];
      if (room.submissions.has(p.id)) top10AnsweredIds.push(p.id);
    }
    const top10Key = top10AnsweredIds.join(',');
    const prev = room.lastProgressCounts;
    const sameQuestion = prev?.questionIndex === room.currentQuestionIndex;
    if (
      sameQuestion &&
      prev.connected === connectedPlayersCount &&
      prev.answered === answeredPlayersCount &&
      prev.top10Key === top10Key
    ) {
      return;
    }

    const payload: RoundProgressPayload = {
      questionIndex: room.currentQuestionIndex,
      answeredPlayersCount,
    };
    if (!sameQuestion || prev?.connected !== connectedPlayersCount) {
      payload.connectedPlayersCount = connectedPlayersCount;
    }
    if (!sameQuestion || prev?.top10Key !== top10Key) {
      payload.top10AnsweredIds = top10AnsweredIds;
    }
    room.lastProgressCounts = {
      questionIndex: room.currentQuestionIndex,
      connected: connectedPlayersCount,
      answered: answeredPlayersCount,
      top10Key,
    };
    emitToRoom(room.code, 'round:progress', payload);
  }

  function scheduleQuestionProgressBroadcast(room: InternalRoom) {
    if (room.phase !== 'QUESTION') return;
    scheduleAdminRoomsBroadcast();
    const intervalMs = room.players.size >= 150 ? 1100 : room.players.size >= 40 ? 800 : 600;
    const now = Date.now();
    const elapsed = now - (room.lastQuestionProgressAt ?? 0);
    if (elapsed >= intervalMs) {
      if (room.questionProgressTimer) {
        clearTimeout(room.questionProgressTimer);
        room.questionProgressTimer = undefined;
      }
      emitQuestionProgressNow(room);
      return;
    }
    if (!room.questionProgressTimer) {
      room.questionProgressTimer = setTimeout(() => {
        room.questionProgressTimer = undefined;
        emitQuestionProgressNow(room);
      }, intervalMs - elapsed);
    }
  }

  function diffRoomSettings(
    prev: RoomSettings | undefined,
    next: RoomSettings,
  ): Partial<RoomSettings> | null {
    if (!prev) return cloneRoomSettings(next);
    const patch: Partial<RoomSettings> = {};
    let changed = false;
    if (prev.questionCount !== next.questionCount) {
      patch.questionCount = next.questionCount;
      changed = true;
    }
    if (prev.timePerQuestion !== next.timePerQuestion) {
      patch.timePerQuestion = next.timePerQuestion;
      changed = true;
    }
    if (prev.mediaTimeSec !== next.mediaTimeSec) {
      patch.mediaTimeSec = next.mediaTimeSec;
      changed = true;
    }
    if (prev.orderTimeSec !== next.orderTimeSec) {
      patch.orderTimeSec = next.orderTimeSec;
      changed = true;
    }
    if (prev.speedBonus !== next.speedBonus) {
      patch.speedBonus = next.speedBonus;
      changed = true;
    }
    if (prev.advanceMode !== next.advanceMode) {
      patch.advanceMode = next.advanceMode;
      changed = true;
    }
    if (prev.freeTextTolerance !== next.freeTextTolerance) {
      patch.freeTextTolerance = next.freeTextTolerance;
      changed = true;
    }
    if (!arraysEqual(prev.selectedCategories, next.selectedCategories)) {
      patch.selectedCategories = [...next.selectedCategories];
      changed = true;
    }
    if (!arraysEqual(prev.selectedDifficulties, next.selectedDifficulties)) {
      patch.selectedDifficulties = next.selectedDifficulties ? [...next.selectedDifficulties] : undefined;
      changed = true;
    }
    if (!arraysEqual(prev.blindtestV2Genres, next.blindtestV2Genres)) {
      patch.blindtestV2Genres = next.blindtestV2Genres ? [...next.blindtestV2Genres] : undefined;
      changed = true;
    }
    if (!arraysEqual(prev.orderMusicGenres, next.orderMusicGenres)) {
      patch.orderMusicGenres = next.orderMusicGenres ? [...next.orderMusicGenres] : undefined;
      changed = true;
    }
    if (prev.orderMusicCriterion !== next.orderMusicCriterion) {
      patch.orderMusicCriterion = next.orderMusicCriterion;
      changed = true;
    }
    if (prev.blindtestV2AnswerMode !== next.blindtestV2AnswerMode) {
      patch.blindtestV2AnswerMode = next.blindtestV2AnswerMode;
      changed = true;
    }
    if (prev.blindtestV2GuessTarget !== next.blindtestV2GuessTarget) {
      patch.blindtestV2GuessTarget = next.blindtestV2GuessTarget;
      changed = true;
    }
    if (prev.hideStreamerChoice !== next.hideStreamerChoice) {
      patch.hideStreamerChoice = next.hideStreamerChoice;
      changed = true;
    }
    if (prev.ravusMode !== next.ravusMode) {
      patch.ravusMode = next.ravusMode;
      changed = true;
    }
    return changed ? patch : null;
  }

  function emitSettingsUpdateNow(room: InternalRoom, includeCounts = true) {
    if (!rooms.has(room.code)) return;
    const stats = getCachedQuestionStats(room);
    const settingsPatch = diffRoomSettings(room.lastBroadcastSettings, room.settings);
    const prevMeta = room.lastBroadcastSettingsMeta;
    const nextCatCountsSig = includeCounts
      ? JSON.stringify([
          stats.categoryCounts,
          stats.blindtestV2GenreCounts,
          stats.orderMusicGenreCounts,
        ])
      : (prevMeta?.catCountsSig ?? '');
    const nextDiffCountsSig = includeCounts
      ? JSON.stringify(stats.difficultyCounts)
      : (prevMeta?.diffCountsSig ?? '');

    const sharedPayload: RoomSettingsUpdatePayload = {};
    const hostPayload: RoomSettingsUpdatePayload = {};
    let hasSharedChanges = false;
    let hasHostOnlyChanges = false;

    if (settingsPatch) {
      sharedPayload.settingsPatch = settingsPatch;
      hostPayload.settingsPatch = settingsPatch;
      hasSharedChanges = true;
    }
    if (!prevMeta || prevMeta.customBankCount !== room.customQuestions.length) {
      sharedPayload.customBankCount = room.customQuestions.length;
      hostPayload.customBankCount = room.customQuestions.length;
      hasSharedChanges = true;
    }
    if (!prevMeta || prevMeta.useCustomBankOnly !== room.useCustomBankOnly) {
      sharedPayload.useCustomBankOnly = room.useCustomBankOnly;
      hostPayload.useCustomBankOnly = room.useCustomBankOnly;
      hasSharedChanges = true;
    }
    if (!prevMeta || prevMeta.availableQuestionsCount !== stats.matchingCount) {
      sharedPayload.availableQuestionsCount = stats.matchingCount;
      hostPayload.availableQuestionsCount = stats.matchingCount;
      hasSharedChanges = true;
    }
    if (!prevMeta || prevMeta.ravusQuestionsCount !== stats.ravusQuestionsCount) {
      hostPayload.ravusQuestionsCount = stats.ravusQuestionsCount;
      hasHostOnlyChanges = true;
    }
    if (includeCounts && (!prevMeta || prevMeta.catCountsSig !== nextCatCountsSig)) {
      hostPayload.categoryCounts = stats.categoryCounts;
      hostPayload.blindtestV2GenreCounts = stats.blindtestV2GenreCounts;
      hostPayload.orderMusicGenreCounts = stats.orderMusicGenreCounts;
      hasHostOnlyChanges = true;
    }
    if (includeCounts && (!prevMeta || prevMeta.diffCountsSig !== nextDiffCountsSig)) {
      hostPayload.difficultyCounts = stats.difficultyCounts;
      hasHostOnlyChanges = true;
    }

    const hostSeqChanged =
      room.lastHostSettingsSeq !== undefined &&
      room.lastHostSettingsSeq !== room.lastBroadcastHostSettingsSeq;
    if (hostSeqChanged) {
      hostPayload.ackSeq = room.lastHostSettingsSeq;
      hasHostOnlyChanges = true;
    }

    if (!hasSharedChanges && !hasHostOnlyChanges) return;

    room.lastBroadcastSettings = cloneRoomSettings(room.settings);
    room.lastBroadcastHostSettingsSeq = room.lastHostSettingsSeq;
    room.lastBroadcastSettingsMeta = {
      customBankCount: room.customQuestions.length,
      useCustomBankOnly: room.useCustomBankOnly,
      availableQuestionsCount: stats.matchingCount,
      ravusQuestionsCount: stats.ravusQuestionsCount,
      catCountsSig: nextCatCountsSig,
      diffCountsSig: nextDiffCountsSig,
    };

    if (room.mode === 'streamer') {
      emitToRoom(room.code, 'room:settings', hostPayload);
      return;
    }

    const hostSock = getConnectedHostSocket(room);
    if (hostSock) {
      emitToSocket(hostSock, 'room:settings', hostPayload);
    }
    if (hasSharedChanges) {
      emitToRoomExcept(room.code, hostSock?.id, 'room:settings', sharedPayload);
    }
  }

  function broadcastSettingsUpdate(room: InternalRoom, includeCounts = true) {
    if (room.players.size < 30 || room.mode === 'streamer') {
      if (room.settingsBroadcastTimer) {
        clearTimeout(room.settingsBroadcastTimer);
        room.settingsBroadcastTimer = undefined;
      }
      room.pendingSettingsIncludeCounts = undefined;
      emitSettingsUpdateNow(room, includeCounts);
      return;
    }
    room.pendingSettingsIncludeCounts = Boolean(room.pendingSettingsIncludeCounts || includeCounts);
    if (!room.settingsBroadcastTimer) {
      room.settingsBroadcastTimer = setTimeout(() => {
        room.settingsBroadcastTimer = undefined;
        const withCounts = Boolean(room.pendingSettingsIncludeCounts);
        room.pendingSettingsIncludeCounts = undefined;
        emitSettingsUpdateNow(room, withCounts);
      }, 260);
    }
  }

  function emitPersonalStateToRoom(room: InternalRoom, opts?: { includeReveal?: boolean }) {
    const sortedAll = getSortedRoomPlayers(room);
    let revealById: Map<string, PlayerRoundResult> | null = null;
    if (opts?.includeReveal && room.fullRevealResults) {
      revealById = new Map();
      for (const r of room.fullRevealResults) {
        revealById.set(r.playerId, r);
      }
    }
    for (let idx = 0; idx < sortedAll.length; idx++) {
      const p = sortedAll[idx];
      if (!p.connected || !p.socketId || p.isBot || p.isTwitchViewer) continue;
      const targetSocket = io.sockets.sockets.get(p.socketId);
      if (!targetSocket) continue;
      const compactMe = toCompactPlayerInfo(p, idx + 1, room.submissions.has(p.id));
      const mePatch = p.lastSentMeSnapshot ? diffPlayerInfo(p.lastSentMeSnapshot, compactMe) : null;
      const revealResult = opts?.includeReveal && revealById ? (revealById.get(p.id) ?? null) : undefined;
      if (p.lastSentMeSnapshot && !mePatch && revealResult === undefined) {
        continue;
      }
      const payload: PlayerMePayload = {};
      if (!p.lastSentMeSnapshot) {
        payload.me = compactMe;
      } else if (mePatch) {
        payload.mePatch = mePatch;
      }
      if (revealResult !== undefined) {
        payload.revealResult = revealResult;
      }
      p.lastSentMeSnapshot = { ...compactMe };
      emitToSocket(targetSocket, 'player:me', payload);
    }
  }

  function stopSimulatedTwitchLobbyChat(room: InternalRoom) {
    if (room.twitchSimLobbyTimer) {
      clearInterval(room.twitchSimLobbyTimer);
      room.twitchSimLobbyTimer = undefined;
    }
  }

  function clearBotTimers(room: InternalRoom) {
    for (const t of room.botTimers) {
      clearTimeout(t);
    }
    room.botTimers = [];
  }

  function clearRoomNetworkTimers(room: InternalRoom) {
    if (room.avatarBatchTimer) {
      clearTimeout(room.avatarBatchTimer);
      room.avatarBatchTimer = undefined;
    }
    room.avatarBatchQueue?.clear();
    if (room.chatBatchTimer) {
      clearTimeout(room.chatBatchTimer);
      room.chatBatchTimer = undefined;
    }
    room.pendingChatBatch = [];
    if (room.settingsBroadcastTimer) {
      clearTimeout(room.settingsBroadcastTimer);
      room.settingsBroadcastTimer = undefined;
    }
    room.pendingSettingsIncludeCounts = undefined;
    if (room.twitchViewerPollTimer) {
      clearInterval(room.twitchViewerPollTimer);
      room.twitchViewerPollTimer = undefined;
    }
  }

  function clearRoomTimers(room: InternalRoom) {
    clearBotTimers(room);
    stopSimulatedTwitchLobbyChat(room);
    if (room.broadcastThrottleTimer) {
      clearTimeout(room.broadcastThrottleTimer);
      room.broadcastThrottleTimer = undefined;
    }
    if (room.lobbyPresenceTimer) {
      clearTimeout(room.lobbyPresenceTimer);
      room.lobbyPresenceTimer = undefined;
    }
    if (room.questionProgressTimer) {
      clearTimeout(room.questionProgressTimer);
      room.questionProgressTimer = undefined;
    }
    if (room.settingsBroadcastTimer) {
      clearTimeout(room.settingsBroadcastTimer);
      room.settingsBroadcastTimer = undefined;
    }
    room.pendingSettingsIncludeCounts = undefined;
    if (room.chatBatchTimer) {
      clearTimeout(room.chatBatchTimer);
      room.chatBatchTimer = undefined;
    }
    room.pendingChatBatch = [];
    if (room.testAutoStartTimer) {
      clearTimeout(room.testAutoStartTimer);
      room.testAutoStartTimer = undefined;
    }
    if (room.testAutoNoticeTimer) {
      clearTimeout(room.testAutoNoticeTimer);
      room.testAutoNoticeTimer = undefined;
    }
    if (room.countdownTimer) {
      clearTimeout(room.countdownTimer);
      room.countdownTimer = undefined;
    }
    if (room.questionTimer) {
      clearTimeout(room.questionTimer);
      room.questionTimer = undefined;
    }
    if (room.autoAdvanceTimer) {
      clearTimeout(room.autoAdvanceTimer);
      room.autoAdvanceTimer = undefined;
    }
  }

  function appendSystemChat(room: InternalRoom, text: string) {
    const msg: ChatMessage = {
      id: generateId('sys'),
      playerId: 'system',
      nickname: 'Système',
      isHost: false,
      text,
      timestamp: Date.now(),
      system: true,
    };
    room.chat.push(msg);
    if (room.chat.length > 100) room.chat.shift();
    emitToRoom(room.code, 'chat:message', msg);
  }

  function appendAdminChat(
    room: InternalRoom,
    text: string,
    opts?: { global?: boolean; banner?: boolean },
  ) {
    const now = Date.now();
    const msg: ChatMessage = {
      id: generateId('adm'),
      playerId: 'admin',
      nickname: 'Système',
      isHost: false,
      isAdmin: true,
      text,
      timestamp: now,
    };
    room.chat.push(msg);
    if (room.chat.length > 100) room.chat.shift();
    emitToRoom(room.code, 'chat:message', msg);
    if (opts?.banner !== false) {
      const announcement: AdminAnnouncementPayload = {
        id: msg.id,
        text,
        timestamp: now,
        ...(opts?.global ? { global: true } : {}),
      };
      emitToRoom(room.code, 'admin:announcement', announcement);
    }
  }

  const MAX_SPEED_BONUS_POINTS = 3;

  function getDifficultyBasePoints(difficulty?: QuestionDifficulty): number {
    const d = normalizeQuestionDifficulty(difficulty);
    if (d === 'facile') return 7;
    if (d === 'difficile') return 10;
    return 8;
  }

  function getDifficultyAccuracyDelta(difficulty?: QuestionDifficulty): number {
    const d = normalizeQuestionDifficulty(difficulty);
    if (d === 'facile') return 0.12;
    if (d === 'difficile') return -0.14;
    return 0;
  }

  function computeAnswerPoints(
    isCorrect: boolean,
    speedBonusEnabled: boolean,
    speedRatio: number,
    difficulty?: QuestionDifficulty,
    hintPenalty = 0,
  ): number {
    if (!isCorrect) return 0;
    const clamped = Math.max(0, Math.min(1, speedRatio));
    const speedPts = speedBonusEnabled ? Math.round(MAX_SPEED_BONUS_POINTS * clamped) : 0;
    const rawBase = getDifficultyBasePoints(difficulty);
    const effectiveBase =
      hintPenalty > 0 ? computeFutBasePointsAfterPenalty(rawBase, hintPenalty) : rawBase;
    return effectiveBase + speedPts;
  }

  function computeStreakBonus(streak: number): number {
    if (streak < 2) return 0;
    return Math.min(3, Math.floor(streak / 2));
  }

  function evaluateFranceCitySubmission(
    question: QuizQuestion,
    pinLat: number,
    pinLng: number,
    speedBonusEnabled: boolean,
    speedRatio: number,
  ): {
    isCorrect: boolean;
    inRadius: boolean;
    deptMatched: boolean;
    distanceKm: number;
    pointsEarned: number;
    answerText: string;
  } {
    const targetDeptCode =
      question.mapTargetDeptCode ??
      (question.mapTargetCityId ? FRANCE_CITY_BY_ID[question.mapTargetCityId]?.departmentCode : undefined);
    const toleranceKm = getFranceToleranceKm(question.mapToleranceKm, question.difficulty);
    const evalRes = evaluateFranceCityPin(
      question.mapTargetLat,
      question.mapTargetLng,
      toleranceKm,
      pinLat,
      pinLng,
      targetDeptCode,
    );
    const d = normalizeQuestionDifficulty(question.difficulty);
    const tierPts = getFranceCityTierPoints(d);
    const distLabel = formatDistanceKm(evalRes.distanceKm);

    if (evalRes.tier === 'both') {
      return {
        isCorrect: true,
        inRadius: true,
        deptMatched: true,
        distanceKm: evalRes.distanceKm,
        pointsEarned: computeAnswerPoints(true, speedBonusEnabled, speedRatio, d),
        answerText: `Parfait · ${distLabel}`,
      };
    }
    if (evalRes.tier === 'radius') {
      return {
        isCorrect: false,
        inRadius: true,
        deptMatched: false,
        distanceKm: evalRes.distanceKm,
        pointsEarned: tierPts.radiusOnly,
        answerText: `Périmètre · ${distLabel}`,
      };
    }
    if (evalRes.tier === 'dept') {
      return {
        isCorrect: false,
        inRadius: false,
        deptMatched: true,
        distanceKm: evalRes.distanceKm,
        pointsEarned: tierPts.deptOnly,
        answerText: `Bon département · ${distLabel}`,
      };
    }
    return {
      isCorrect: false,
      inRadius: false,
      deptMatched: false,
      distanceKm: evalRes.distanceKm,
      pointsEarned: 0,
      answerText: `Trop loin (${distLabel})`,
    };
  }

  function evaluateOrderSubmission(
    question: QuizQuestion,
    rawOrderedIds: unknown,
    speedBonusEnabled: boolean,
    speedRatio: number,
  ): {
    isCorrect: boolean;
    pointsEarned: number;
    correctCount: number;
    totalCount: number;
    answerText: string;
    normalizedOrderedIds: string[];
  } | null {
    const correctOrderIds = question.correctOrderIds ?? [];
    if (correctOrderIds.length === 0 || !Array.isArray(rawOrderedIds)) return null;

    const cleanIds = rawOrderedIds
      .filter((id): id is string => typeof id === 'string')
      .map((id) => id.trim());
    if (cleanIds.length !== correctOrderIds.length) return null;

    const expectedSet = new Set(correctOrderIds);
    const seen = new Set<string>();
    for (const id of cleanIds) {
      if (!expectedSet.has(id) || seen.has(id)) return null;
      seen.add(id);
    }

    let correctCount = 0;
    for (let i = 0; i < correctOrderIds.length; i++) {
      if (cleanIds[i] === correctOrderIds[i]) {
        correctCount += 1;
      }
    }

    const totalCount = correctOrderIds.length;
    const basePts = correctCount * 2;
    const clampedRatio = Math.max(0, Math.min(1, speedRatio));
    const speedPts =
      correctCount === totalCount && speedBonusEnabled
        ? Math.round(MAX_SPEED_BONUS_POINTS * clampedRatio)
        : 0;
    const pointsEarned = basePts + speedPts;
    const isCorrect = correctCount >= Math.ceil(totalCount * 0.6);
    const wordSuffix = question.category === ORDER_MUSIC_CATEGORY ? 'placée' : 'placé';
    const answerText = `${correctCount}/${totalCount} bien ${wordSuffix}${correctCount > 1 ? 's' : ''}`;

    return {
      isCorrect,
      pointsEarned,
      correctCount,
      totalCount,
      answerText,
      normalizedOrderedIds: cleanIds,
    };
  }

  function submitBotAnswersBatch(
    room: InternalRoom,
    bots: InternalPlayer[],
    question: QuizQuestion,
    durationMs: number,
  ) {
    if (room.phase !== 'QUESTION') return;
    const now = Date.now();
    const remainingMs = Math.max(0, (room.questionEndsAt ?? now) - now);
    const speedRatio = Math.max(0, Math.min(1, remainingMs / Math.max(1000, durationMs)));
    const diffDelta = getDifficultyAccuracyDelta(question.difficulty);

    for (const bot of bots) {
      if (room.submissions.has(bot.id)) continue;
      const idxMatch = bot.id.match(/(\d+)$/);
      const botIndex = idxMatch ? Number(idxMatch[1]) : 1;
      const accuracy = Math.max(0.22, Math.min(0.92, 0.44 + (botIndex % 7) * 0.055 + diffDelta));
      const isCorrect = Math.random() < accuracy;

      if (question.answerMode === 'order' && question.correctOrderIds && question.correctOrderIds.length > 0) {
        const ordered = isCorrect
          ? [...question.correctOrderIds]
          : shuffle([...question.correctOrderIds]);
        const evaluated = evaluateOrderSubmission(
          question,
          ordered,
          room.settings.speedBonus,
          speedRatio,
        );
        if (evaluated) {
          room.submissions.set(bot.id, {
            orderedIds: evaluated.normalizedOrderedIds,
            orderCorrectCount: evaluated.correctCount,
            orderTotalCount: evaluated.totalCount,
            submittedAt: now,
            isCorrect: evaluated.isCorrect,
            pointsEarned: evaluated.pointsEarned,
            answerText: evaluated.answerText,
          });
        }
        continue;
      }

      if (question.answerMode === 'map') {
        if (isFranceMapQuestion(question)) {
          const targetLat = question.mapTargetLat ?? 46.603;
          const targetLng = question.mapTargetLng ?? 2.439;
          const toleranceKm = getFranceToleranceKm(question.mapToleranceKm, question.difficulty);
          const pin: MapPinCoords = isCorrect
            ? getRandomBotPinInFranceRadius(targetLat, targetLng, toleranceKm)
            : getRandomWrongBotPinInFrance(targetLat, targetLng, toleranceKm);
          const scored = evaluateFranceCitySubmission(
            question,
            pin.lat,
            pin.lng,
            room.settings.speedBonus,
            speedRatio,
          );
          room.submissions.set(bot.id, {
            mapPin: pin,
            mapDistanceKm: scored.distanceKm,
            mapInRadius: scored.inRadius,
            mapDeptMatched: scored.deptMatched,
            submittedAt: now,
            isCorrect: scored.isCorrect,
            pointsEarned: scored.pointsEarned,
            answerText: scored.answerText,
          });
          continue;
        }
        let pin: MapPinCoords;
        if (isCorrect) {
          const base = getCountryInsidePoint(question.mapTargetCountryId) ?? { lat: 0, lng: 0 };
          let picked = base;
          for (let attempt = 0; attempt < 3; attempt++) {
            const jLat = Number((base.lat + (Math.random() - 0.5) * 0.8).toFixed(3));
            const jLng = Number((base.lng + (Math.random() - 0.5) * 0.8).toFixed(3));
            if (isPointInsideCountry(question.mapTargetCountryId, jLat, jLng)) {
              picked = { lat: jLat, lng: jLng };
              break;
            }
          }
          pin = picked;
        } else {
          pin = getRandomWrongPinNearOrGlobal(question.mapTargetCountryId);
        }
        const validatedCorrect = isPointInsideCountry(
          question.mapTargetCountryId,
          pin.lat,
          pin.lng,
        );
        const pointsEarned = computeAnswerPoints(
          validatedCorrect,
          room.settings.speedBonus,
          speedRatio,
          question.difficulty,
        );
        room.submissions.set(bot.id, {
          mapPin: pin,
          submittedAt: now,
          isCorrect: validatedCorrect,
          pointsEarned,
          answerText: validatedCorrect ? 'Dans les frontières' : 'Hors frontières',
        });
        continue;
      }

      let answerText = '';
      let optionIndex: number | undefined;
      let freeText: string | undefined;

      if (question.answerMode === 'qcm' && question.options && question.options.length > 0) {
        const correctIdx = question.correctIndex ?? 0;
        if (isCorrect) {
          optionIndex = correctIdx;
        } else {
          const wrongChoices = question.options
            .map((_, i) => i)
            .filter((i) => i !== correctIdx);
          optionIndex =
            wrongChoices.length > 0
              ? wrongChoices[Math.floor(Math.random() * wrongChoices.length)]
              : correctIdx;
        }
        answerText = question.options[optionIndex] ?? `Option ${optionIndex + 1}`;
      } else {
        if (isCorrect) {
          freeText =
            question.correctAnswerDisplay || question.acceptedAnswers?.[0] || 'Réponse';
          answerText = freeText;
        } else {
          freeText =
            BOT_WRONG_FREE_ANSWERS[Math.floor(Math.random() * BOT_WRONG_FREE_ANSWERS.length)];
          answerText = freeText;
        }
      }

      const pointsEarned = computeAnswerPoints(
        isCorrect,
        room.settings.speedBonus,
        speedRatio,
        question.difficulty,
      );

      room.submissions.set(bot.id, {
        optionIndex,
        freeText,
        submittedAt: now,
        isCorrect,
        pointsEarned,
        answerText,
      });
    }

    scheduleQuestionProgressBroadcast(room);

    const allConnectedAnswered = Array.from(room.players.values())
      .filter((p) => p.connected)
      .every((p) => room.submissions.has(p.id));

    if (allConnectedAnswered) {
      clearRoomTimers(room);
      room.questionTimer = setTimeout(() => {
        finishQuestion(room);
      }, 450);
    }
  }

  function scheduleBotWaves(room: InternalRoom, question: QuizQuestion, durationMs: number) {
    clearBotTimers(room);
    const bots = shuffle(
      Array.from(room.players.values()).filter((p) => p.isBot && p.connected),
    );
    if (bots.length === 0) return;

    const waveCount = 6;
    const minDelay = 1100;
    const maxDelay = Math.max(minDelay + 1200, durationMs - 1800);
    const chunkSize = Math.ceil(bots.length / waveCount);

    for (let w = 0; w < waveCount; w++) {
      const waveBots = bots.slice(w * chunkSize, (w + 1) * chunkSize);
      if (waveBots.length === 0) continue;
      const delay = Math.round(
        minDelay + ((maxDelay - minDelay) * w) / Math.max(1, waveCount - 1),
      );
      const timer = setTimeout(() => {
        submitBotAnswersBatch(room, waveBots, question, durationMs);
      }, delay);
      room.botTimers.push(timer);
    }
  }

  function applyResolvedViewerAvatar(
    room: InternalRoom,
    playerId: string,
    imageUrl: string,
  ): boolean {
    let updated = false;
    const player = room.players.get(playerId);
    if (player && player.avatarUrl !== imageUrl) {
      player.avatarUrl = imageUrl;
      updated = true;
    }
    if (room.reveal) {
      if (room.reveal.fastestResponder?.playerId === playerId && room.reveal.fastestResponder.avatarUrl !== imageUrl) {
        room.reveal.fastestResponder.avatarUrl = imageUrl;
        updated = true;
      }
      const resultRow = room.reveal.playerResults.find((r) => r.playerId === playerId);
      if (resultRow && resultRow.avatarUrl !== imageUrl) {
        resultRow.avatarUrl = imageUrl;
        updated = true;
      }
      const fullRow = room.fullRevealResults?.find((r) => r.playerId === playerId);
      if (fullRow && fullRow.avatarUrl !== imageUrl) {
        fullRow.avatarUrl = imageUrl;
      }
    }
    return updated;
  }

  function scheduleAvatarBatchFlush(room: InternalRoom, delayMs: number) {
    if (room.avatarBatchTimer || !room.avatarBatchQueue || room.avatarBatchQueue.size === 0) return;
    room.avatarBatchTimer = setTimeout(() => {
      room.avatarBatchTimer = undefined;
      void flushTwitchAvatarBatch(room);
    }, delayMs);
  }

  async function flushTwitchAvatarBatch(room: InternalRoom) {
    if (!rooms.has(room.code) || !room.avatarBatchQueue || room.avatarBatchQueue.size === 0) return;
    const now = Date.now();
    if (room.avatarRateLimitedUntil && room.avatarRateLimitedUntil > now) {
      scheduleAvatarBatchFlush(room, room.avatarRateLimitedUntil - now + 100);
      return;
    }

    const clientId = process.env['TWITCH_CLIENT_ID']?.trim();
    const token = room.twitchAccessToken;
    if (!clientId || !token) {
      room.avatarBatchQueue.clear();
      return;
    }

    const batchEntries: Array<[string, string]> = [];
    for (const entry of room.avatarBatchQueue.entries()) {
      batchEntries.push(entry);
      if (batchEntries.length >= 100) break;
    }
    for (const [uid] of batchEntries) {
      room.avatarBatchQueue.delete(uid);
    }

    const query = batchEntries.map(([uid]) => `id=${encodeURIComponent(uid)}`).join('&');
    try {
      const resp = await fetch(`https://api.twitch.tv/helix/users?${query}`, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Client-Id': clientId,
        },
        signal: AbortSignal.timeout(8000),
      });

      if (resp.status === 429) {
        const resetSec = Number(resp.headers.get('ratelimit-reset') || '0');
        const waitMs =
          Number.isFinite(resetSec) && resetSec > 0
            ? Math.min(15000, Math.max(1500, resetSec * 1000 - Date.now()))
            : 3000;
        room.avatarRateLimitedUntil = Date.now() + waitMs;
        for (const [uid, pid] of batchEntries) {
          if (room.avatarBatchQueue.size < 3000) {
            room.avatarBatchQueue.set(uid, pid);
          }
        }
        scheduleAvatarBatchFlush(room, waitMs);
        return;
      }

      if (!resp.ok) {
        const retryCooldown = Date.now() + 5 * 60 * 1000;
        for (const [uid] of batchEntries) {
          twitchAvatarFailedUntil.set(uid, retryCooldown);
        }
      } else {
        const json = (await resp.json()) as {
          data?: Array<{ id?: string; profile_image_url?: string }>;
        };
        if (rooms.has(room.code)) {
          const resolvedIds = new Set<string>();
          let anyUpdated = false;
          const batchMap = new Map(batchEntries);
          for (const item of json?.data ?? []) {
            if (!item.id || !item.profile_image_url) continue;
            resolvedIds.add(item.id);
            setTwitchAvatarCache(item.id, item.profile_image_url);
            const pid = batchMap.get(item.id);
            if (pid && applyResolvedViewerAvatar(room, pid, item.profile_image_url)) {
              anyUpdated = true;
            }
          }
          const failUntil = Date.now() + 10 * 60 * 1000;
          for (const [uid] of batchEntries) {
            if (!resolvedIds.has(uid)) {
              twitchAvatarFailedUntil.set(uid, failUntil);
            }
          }
          if (anyUpdated && room.phase !== 'QUESTION') {
            scheduleThrottledBroadcast(room);
          }
        }
      }
    } catch {
      const failUntil = Date.now() + 2 * 60 * 1000;
      for (const [uid] of batchEntries) {
        twitchAvatarFailedUntil.set(uid, failUntil);
      }
    }

    if (rooms.has(room.code) && room.avatarBatchQueue.size > 0) {
      scheduleAvatarBatchFlush(room, 140);
    }
  }

  function fetchTwitchViewerAvatar(
    room: InternalRoom,
    twitchUserId: string,
    playerId: string,
  ) {
    if (!twitchUserId || twitchUserId.startsWith('sim-')) return;
    const cachedUrl = twitchAvatarCache.get(twitchUserId);
    if (cachedUrl) {
      applyResolvedViewerAvatar(room, playerId, cachedUrl);
      return;
    }
    const failedUntil = twitchAvatarFailedUntil.get(twitchUserId);
    if (failedUntil && failedUntil > Date.now()) return;
    if (!process.env['TWITCH_CLIENT_ID']?.trim() || !room.twitchAccessToken) return;

    if (!room.avatarBatchQueue) {
      room.avatarBatchQueue = new Map();
    }
    if (room.avatarBatchQueue.has(twitchUserId)) return;
    room.avatarBatchQueue.set(twitchUserId, playerId);

    if (room.avatarBatchQueue.size >= 100) {
      if (room.avatarBatchTimer) {
        clearTimeout(room.avatarBatchTimer);
        room.avatarBatchTimer = undefined;
      }
      void flushTwitchAvatarBatch(room);
    } else {
      scheduleAvatarBatchFlush(room, 350);
    }
  }

  function startTwitchViewerPolling(room: InternalRoom) {
    if (room.twitchViewerPollTimer) {
      clearInterval(room.twitchViewerPollTimer);
      room.twitchViewerPollTimer = undefined;
    }

    const refresh = async () => {
      if (!rooms.has(room.code) || room.mode !== 'streamer') return;
      const channelLogin = (room.streamerChannel || '').toLowerCase();
      if (!channelLogin) return;

      let nextCount = room.twitchViewerCount ?? 0;
      let nextLive = Boolean(room.twitchStreamLive);

      if (channelLogin === 'jetrox_') {
        const current =
          typeof room.twitchViewerCount === 'number' &&
          room.twitchViewerCount >= 2000 &&
          room.twitchViewerCount <= 3000
            ? room.twitchViewerCount
            : 2380 + Math.floor(Math.random() * 280);
        // Drift naturally inside [2000, 3000] while alternating up & down
        const centerPull = current > 2750 ? -18 : current < 2250 ? 18 : 0;
        let delta = Math.round((Math.random() - 0.5) * 140 + centerPull);
        if (delta === 0) delta = Math.random() < 0.5 ? 7 : -7;
        nextCount = Math.max(2000, Math.min(3000, current + delta));
        nextLive = true;
      } else {
        const clientId = process.env['TWITCH_CLIENT_ID']?.trim();
        const token = room.twitchAccessToken;
        if (!clientId || !token) return;
        try {
          const resp = await fetch(
            `https://api.twitch.tv/helix/streams?user_login=${encodeURIComponent(channelLogin)}`,
            {
              headers: {
                Authorization: `Bearer ${token}`,
                'Client-Id': clientId,
              },
              signal: AbortSignal.timeout(8000),
            },
          );
          if (!resp.ok) return;
          const json = (await resp.json()) as {
            data?: Array<{ viewer_count?: number; type?: string }>;
          };
          const stream = json.data?.[0];
          if (stream) {
            nextLive = true;
            nextCount = Math.max(0, Math.round(Number(stream.viewer_count) || 0));
          } else {
            nextLive = false;
            nextCount = 0;
          }
        } catch {
          return;
        }
      }

      if (
        !rooms.has(room.code) ||
        (room.twitchViewerCount === nextCount && room.twitchStreamLive === nextLive)
      ) {
        return;
      }

      room.twitchViewerCount = nextCount;
      room.twitchStreamLive = nextLive;
      emitToRoom(room.code, 'room:viewerCount', {
        viewerCount: nextCount,
        isLive: nextLive,
      });
    };

    void refresh();
    room.twitchViewerPollTimer = setInterval(() => {
      void refresh();
    }, 10_000);
  }

  function compareRoundResults(a: PlayerRoundResult, b: PlayerRoundResult): number {
    const aAnswered = typeof a.responseTimeMs === 'number';
    const bAnswered = typeof b.responseTimeMs === 'number';
    if (aAnswered !== bAnswered) return aAnswered ? -1 : 1;
    if (a.isCorrect !== b.isCorrect) return a.isCorrect ? -1 : 1;
    if (aAnswered && bAnswered && a.responseTimeMs! !== b.responseTimeMs!) {
      return a.responseTimeMs! - b.responseTimeMs!;
    }
    if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
    return a.nickname.localeCompare(b.nickname);
  }

  function computeFastestResponder(results: PlayerRoundResult[]): FastestResponderInfo | null {
    const correctWithTime = results.filter(
      (r) => r.isCorrect && typeof r.responseTimeMs === 'number',
    );
    if (correctWithTime.length === 0) return null;
    const sorted = [...correctWithTime].sort(
      (a, b) => (a.responseTimeMs ?? Infinity) - (b.responseTimeMs ?? Infinity),
    );
    const best = sorted[0];
    return {
      playerId: best.playerId,
      nickname: best.nickname,
      twitchLogin: best.twitchLogin,
      avatarUrl: best.avatarUrl,
      isTwitchViewer: best.isTwitchViewer,
      responseTimeMs: best.responseTimeMs!,
      pointsEarned: best.pointsEarned,
      answerText: best.answerText,
      streak: best.streak,
    };
  }

  function enqueueBatchedChat(
    room: InternalRoom,
    chatEntry: ChatMessage,
    maxHistory = 140,
    keepHistory = 100,
  ) {
    room.chat.push(chatEntry);
    if (room.chat.length > maxHistory) {
      room.chat = room.chat.slice(-keepHistory);
    }
    if (!room.pendingChatBatch) {
      room.pendingChatBatch = [];
    }
    const maxBatch = room.players.size >= 150 ? 15 : 40;
    const batchDelayMs = room.players.size >= 150 ? 550 : 220;
    room.pendingChatBatch.push(chatEntry);
    if (room.pendingChatBatch.length > maxBatch * 2) {
      room.pendingChatBatch = room.pendingChatBatch.slice(-maxBatch);
    }
    if (!room.chatBatchTimer) {
      room.chatBatchTimer = setTimeout(() => {
        room.chatBatchTimer = undefined;
        if (!rooms.has(room.code) || !room.pendingChatBatch || room.pendingChatBatch.length === 0) {
          return;
        }
        const batch = room.pendingChatBatch.slice(-maxBatch);
        room.pendingChatBatch = [];
        emitToRoom(room.code, 'chat:batch', batch);
      }, batchDelayMs);
    }
  }

  function handleIncomingTwitchMessage(room: InternalRoom, twMsg: TwitchChatIncoming) {
    if (!rooms.has(room.code)) return;
    const channelLogin = (room.streamerChannel || '').toLowerCase();
    const viewerId = `tw-${twMsg.twitchUserId}`;
    const viewerNick = sanitizeUserText(twMsg.displayName, 20) || twMsg.login;
    const isChannelHost = Boolean(channelLogin && twMsg.login.toLowerCase() === channelLogin);
    const resolvedAvatar =
      twitchAvatarCache.get(twMsg.twitchUserId) || getFallbackAvatarUrl(twMsg.login || viewerNick);

    if (room.phase === 'LOBBY') {
      const cleanLobbyText = sanitizeUserText(twMsg.text, 200);
      if (!cleanLobbyText) return;
      if (!isChannelHost) {
        if (!checkModeration(cleanLobbyText).allowed || !checkModeration(viewerNick).allowed) {
          return;
        }
      }
      const chatEntry: ChatMessage = {
        id: generateId('twm'),
        playerId: viewerId,
        nickname: viewerNick,
        isHost: isChannelHost,
        text: cleanLobbyText,
        timestamp: Date.now(),
        fromTwitch: true,
      };
      enqueueBatchedChat(room, chatEntry);

      if (!isChannelHost && /^!join\b/i.test(cleanLobbyText) && !room.players.has(viewerId)) {
        addPlayerToRoom(room, {
          id: viewerId,
          nickname: viewerNick,
          twitchLogin: twMsg.login,
          avatarUrl: resolvedAvatar,
          isHost: false,
          isTwitchViewer: true,
          connected: true,
          score: 0,
          streak: 0,
          lastDelta: 0,
          hasAnsweredCurrent: false,
          lastAnswerCorrect: null,
          socketId: null,
        });
        fetchTwitchViewerAvatar(room, twMsg.twitchUserId, viewerId);
        scheduleLobbyPresenceBroadcast(room);
      }
      return;
    }

    if (room.phase !== 'QUESTION' || isChannelHost) return;
    const question = room.deck[room.currentQuestionIndex];
    if (!question) return;
    if (room.submissions.has(viewerId)) return;

    const now = Date.now();
    const totalMs = Math.max(
      1000,
      (room.questionEndsAt ?? now) - (room.questionStartedAt ?? now),
    );
    const remainingMs = Math.max(0, (room.questionEndsAt ?? now) - now);
    const speedRatio = remainingMs / totalMs;

    let isCorrect = false;
    let pointsEarned = 0;
    let answerText = '';
    let optionIndex: number | undefined;
    let freeText: string | undefined;
    let orderedIds: string[] | undefined;
    let orderCorrectCount: number | undefined;
    let orderTotalCount: number | undefined;

    if (question.answerMode === 'qcm' && question.options && question.options.length > 0) {
      const parsedIdx = parseTwitchQcmChoice(twMsg.text, question.options.length);
      if (parsedIdx === null) return;
      optionIndex = parsedIdx;
      answerText = question.options[parsedIdx] ?? `Option ${parsedIdx + 1}`;
      isCorrect = parsedIdx === question.correctIndex;
      pointsEarned = computeAnswerPoints(
        isCorrect,
        room.settings.speedBonus,
        speedRatio,
        question.difficulty,
      );
    } else if (question.answerMode === 'free') {
      const parsedFree = parseTwitchFreeAnswer(twMsg.text);
      if (!parsedFree) return;
      freeText = parsedFree;
      answerText = parsedFree;
      isCorrect = isFreeAnswerMatch(
        parsedFree,
        question.acceptedAnswers ?? [],
        {
          tolerance: room.settings.freeTextTolerance,
          ambiguousWords: getRoomAmbiguousWords(room),
          disableTypoTolerance: question.disableTypoTolerance,
        },
      );
      pointsEarned = computeAnswerPoints(
        isCorrect,
        room.settings.speedBonus,
        speedRatio,
        question.difficulty,
      );
    } else if (
      question.answerMode === 'order' &&
      question.orderItems &&
      question.orderItems.length > 0
    ) {
      const parsedIndices = parseTwitchOrderChoice(twMsg.text, question.orderItems.length);
      if (!parsedIndices) return;

      const rawOrderedIds = parsedIndices.map((idx) => question.orderItems![idx].id);
      const evaluated = evaluateOrderSubmission(
        question,
        rawOrderedIds,
        room.settings.speedBonus,
        speedRatio,
      );
      if (!evaluated) return;

      orderedIds = evaluated.normalizedOrderedIds;
      orderCorrectCount = evaluated.correctCount;
      orderTotalCount = evaluated.totalCount;
      isCorrect = evaluated.isCorrect;
      pointsEarned = evaluated.pointsEarned;
      const seqLabel = parsedIndices.map((idx) => idx + 1).join(' ');
      answerText = `${seqLabel} (${evaluated.correctCount}/${evaluated.totalCount})`;
    } else {
      return;
    }

    if (!room.players.has(viewerId)) {
      addPlayerToRoom(room, {
        id: viewerId,
        nickname: viewerNick,
        twitchLogin: twMsg.login,
        avatarUrl: resolvedAvatar,
        isHost: false,
        isTwitchViewer: true,
        connected: true,
        score: 0,
        streak: 0,
        lastDelta: 0,
        hasAnsweredCurrent: false,
        lastAnswerCorrect: null,
        socketId: null,
      });
      fetchTwitchViewerAvatar(room, twMsg.twitchUserId, viewerId);
    } else {
      const existingViewer = room.players.get(viewerId)!;
      existingViewer.nickname = viewerNick;
      existingViewer.twitchLogin = twMsg.login;
      if (!existingViewer.avatarUrl) {
        existingViewer.avatarUrl = resolvedAvatar;
      }
      existingViewer.connected = true;
    }

    room.submissions.set(viewerId, {
      optionIndex,
      freeText,
      orderedIds,
      orderCorrectCount,
      orderTotalCount,
      submittedAt: now,
      isCorrect,
      pointsEarned,
      answerText,
    });

    scheduleQuestionProgressBroadcast(room);
  }

  function startSimulatedTwitchLobbyChat(room: InternalRoom) {
    stopSimulatedTwitchLobbyChat(room);
    if (!room.isTwitchTestSim || room.phase !== 'LOBBY') return;

    const sendRandomChat = () => {
      if (!rooms.has(room.code) || !room.isTwitchTestSim || room.phase !== 'LOBBY') {
        stopSimulatedTwitchLobbyChat(room);
        return;
      }
      const viewer = TWITCH_SIM_VIEWERS[Math.floor(Math.random() * TWITCH_SIM_VIEWERS.length)];
      const text =
        TWITCH_SIM_LOBBY_MESSAGES[Math.floor(Math.random() * TWITCH_SIM_LOBBY_MESSAGES.length)];
      handleIncomingTwitchMessage(room, { ...viewer, text });
    };

    const t1 = setTimeout(sendRandomChat, 450);
    const t2 = setTimeout(sendRandomChat, 1100);
    const t3 = setTimeout(sendRandomChat, 1850);
    room.botTimers.push(t1, t2, t3);

    room.twitchSimLobbyTimer = setInterval(sendRandomChat, 2200);
  }

  function scheduleSimulatedTwitchQuestionWaves(
    room: InternalRoom,
    question: QuizQuestion,
    durationMs: number,
  ) {
    if (room.mode !== 'streamer' || !room.isTwitchTestSim) return;

    const participatingCount = Math.min(
      TWITCH_SIM_VIEWERS.length,
      78 + Math.floor(Math.random() * 19),
    );
    const bots = shuffle(TWITCH_SIM_VIEWERS).slice(0, participatingCount);
    const letters = ['A', 'B', 'C', 'D'];
    const fastCap = Math.min(1800, Math.max(900, Math.round(durationMs * 0.18)));
    const midCap = Math.max(fastCap + 1000, Math.round(durationMs * 0.72));
    const maxCap = Math.max(midCap + 400, durationMs - 850);

    bots.forEach((bot, idx) => {
      let delay: number;
      if (idx < Math.max(4, Math.floor(bots.length * 0.1))) {
        delay = Math.round(580 + Math.random() * (fastCap - 580));
      } else if (idx < Math.floor(bots.length * 0.74)) {
        delay = Math.round(fastCap + Math.random() * (midCap - fastCap));
      } else {
        delay = Math.round(midCap + Math.random() * (maxCap - midCap));
      }

      const timer = setTimeout(() => {
        if (room.phase !== 'QUESTION' || !room.isTwitchTestSim) return;
        const idxNum = Number(bot.twitchUserId.replace(/\D+/g, '')) || 1;
        const accuracy = Math.max(
          0.22,
          Math.min(0.92, 0.44 + (idxNum % 7) * 0.055 + getDifficultyAccuracyDelta(question.difficulty)),
        );
        const willAnswerCorrectly = Math.random() < accuracy;

        let chatText = '';
        if (question.answerMode === 'qcm' && question.options && question.options.length > 0) {
          const correctIdx = question.correctIndex ?? 0;
          let chosenIdx = correctIdx;
          if (!willAnswerCorrectly) {
            const wrongIndices = question.options
              .map((_, i) => i)
              .filter((i) => i !== correctIdx);
            if (wrongIndices.length > 0) {
              chosenIdx = wrongIndices[Math.floor(Math.random() * wrongIndices.length)];
            }
          }
          const letter = letters[chosenIdx] ?? 'A';
          chatText = Math.random() < 0.25 ? letter.toLowerCase() : letter;
        } else if (
          question.answerMode === 'order' &&
          question.orderItems &&
          question.correctOrderIds &&
          question.correctOrderIds.length > 0
        ) {
          const correctSeq = question.correctOrderIds.map(
            (id) => question.orderItems!.findIndex((item) => item.id === id) + 1,
          );
          const chosenSeq = willAnswerCorrectly ? correctSeq : shuffle(correctSeq);
          const stylePick = Math.random();
          chatText =
            stylePick < 0.35
              ? chosenSeq.join('')
              : stylePick < 0.7
                ? chosenSeq.join(' ')
                : stylePick < 0.9
                  ? chosenSeq.join(', ')
                  : chosenSeq.join('-');
        } else {
          if (willAnswerCorrectly) {
            chatText =
              question.acceptedAnswers?.[0] || question.correctAnswerDisplay || 'Réponse';
          } else {
            chatText =
              BOT_WRONG_FREE_ANSWERS[
                Math.floor(Math.random() * BOT_WRONG_FREE_ANSWERS.length)
              ];
          }
        }

        handleIncomingTwitchMessage(room, {
          ...bot,
          text: chatText,
        });
      }, delay);

      room.botTimers.push(timer);
    });
  }

  function persistGameHistory(room: InternalRoom) {
    if (room.historySaved || !room.gameRunId) return;
    if ((room.playedQuestionsCount ?? 0) === 0 && room.phase !== 'FINISHED') return;
    room.historySaved = true;

    const sortedPlayers = getSortedRoomPlayers(room);
    const totalParticipants = sortedPlayers.length;

    const players: GameHistoryPlayerEntry[] = sortedPlayers
      .slice(0, 200)
      .map((p, idx) => ({
        nickname: p.nickname,
        twitchLogin: p.twitchLogin,
        avatarUrl: p.avatarUrl,
        score: p.score,
        rank: idx + 1,
        isHost: p.isHost,
        isBot: p.isBot,
        isTwitchViewer: p.isTwitchViewer,
      }));

    const endedAt = Date.now();
    if (room.mode === 'streamer' && sortedPlayers[0] && sortedPlayers[0].score > 0) {
      const winner = sortedPlayers[0];
      const runnerUp = sortedPlayers[1] && sortedPlayers[1].score > 0 ? sortedPlayers[1] : undefined;
      const entry: StreamerWinnerEntry = {
        id: room.gameRunId,
        winnerNickname: winner.nickname,
        winnerTwitchLogin: winner.twitchLogin,
        winnerAvatarUrl: winner.avatarUrl,
        winnerScore: winner.score,
        runnerUpNickname: runnerUp?.nickname,
        runnerUpScore: runnerUp?.score,
        totalParticipants,
        playedQuestionsCount: room.playedQuestionsCount ?? 0,
        endedAt,
      };
      const existing = room.winnerHistory ?? [];
      room.winnerHistory = [entry, ...existing.filter((item) => item.id !== entry.id)].slice(0, 12);
    }

    const playedCategories = Array.from(
      new Set(room.deck.map((q) => q.category).filter(Boolean)),
    );

    const isTestGame = Boolean(room.isTestRoom || room.isTwitchTestSim || room.isNormalTestBots);
    const autoRavusIds =
      room.autoRavusEligible && !isTestGame && Array.isArray(room.autoRavusQuestionIds)
        ? Array.from(new Set(room.autoRavusQuestionIds))
        : [];
    room.autoRavusQuestionIds = [];
    room.autoRavusEligible = false;

    const baseRecord = {
      id: room.gameRunId,
      roomCode: room.code,
      mode: room.mode,
      streamerChannel: room.streamerChannel,
      isTestGame,
      questionCount: room.deck.length,
      playedQuestionsCount: room.playedQuestionsCount ?? 0,
      categories: playedCategories,
      difficulties: room.settings.selectedDifficulties ?? [...ALL_DIFFICULTIES],
      startedAt: room.gameStartedAt ?? endedAt,
      endedAt,
      players,
      totalParticipants,
    };

    const notifyHistorySaved = (autoCount = 0) => {
      pushAdminEvent(
        'game',
        'Partie terminée',
        autoCount > 0
          ? `${totalParticipants} joueurs · +${autoCount} Mode Ravus`
          : `${totalParticipants} joueur(s)`,
        room.code,
      );
      if (adminNsp.sockets.size > 0) {
        adminNsp.emit('admin:historyUpdated');
      }
      scheduleAdminRoomsBroadcast();
    };

    if (autoRavusIds.length > 0) {
      void enqueueRavusMutation(async () => {
        try {
          const deezerRavus = getDeezerRavusIdSet();
          const baseBank = postgresStatus.configured ? postgresQuestions : runtimeFallbackQuestions;
          const staticById = new Map(baseBank.map((q) => [q.id, q]));
          const stillEligibleIds = autoRavusIds.filter((id) => {
            if (isDeezerCatalogQuestionId(id)) return !deezerRavus.has(id);
            const match = staticById.get(id);
            return Boolean(match && !match.isRavus);
          });
          if (stillEligibleIds.length === 0) {
            await saveGameHistoryRecord(baseRecord);
            notifyHistorySaved(0);
            return;
          }
          const applied = await persistRavusFlagsByIds(stillEligibleIds, true);
          if (!applied.ok) {
            console.error(
              `[ravus] Auto-Ravus failed for run ${baseRecord.id} (${stillEligibleIds.length} questions): ${applied.error}`,
            );
            await saveGameHistoryRecord(baseRecord);
            notifyHistorySaved(0);
            return;
          }
          await saveGameHistoryRecord({
            ...baseRecord,
            autoRavusQuestionIds: stillEligibleIds,
          });
          notifyHistorySaved(stillEligibleIds.length);
        } catch (err) {
          console.error(`[ravus] Auto-Ravus error for run ${baseRecord.id}:`, err);
          await saveGameHistoryRecord(baseRecord);
          notifyHistorySaved(0);
        }
      });
    } else {
      void saveGameHistoryRecord(baseRecord).then(() => notifyHistorySaved(0));
    }
  }

  function startCountdown(room: InternalRoom) {
    clearRoomTimers(room);
    const isTestGame = Boolean(room.isTestRoom || room.isTwitchTestSim || room.isNormalTestBots);
    let launchPlayerCount = 0;
    for (const p of room.players.values()) {
      if (!p.isBot && (p.connected || p.isTwitchViewer)) {
        launchPlayerCount += 1;
      }
    }
    room.autoRavusEligible = Boolean(
      room.settings.ravusMode && !isTestGame && launchPlayerCount >= AUTO_RAVUS_MIN_PLAYERS,
    );
    room.autoRavusQuestionIds = [];
    room.phase = 'COUNTDOWN';
    room.gameRunId = generateId('run');
    room.gameStartedAt = Date.now();
    room.playedQuestionsCount = 0;
    room.historySaved = false;
    room.currentQuestionIndex = 0;
    room.questionStartedAt = null;
    room.questionEndsAt = null;
    room.reveal = null;
    room.fullRevealResults = undefined;
    room.submissions.clear();
    room.countdownEndsAt = Date.now() + START_COUNTDOWN_MS;
    for (const p of room.players.values()) {
      if (p.lastSentMeSnapshot) {
        p.lastSentMeSnapshot.score = 0;
        p.lastSentMeSnapshot.streak = 0;
        p.lastSentMeSnapshot.lastDelta = 0;
        p.lastSentMeSnapshot.hasAnsweredCurrent = false;
        p.lastSentMeSnapshot.lastAnswerCorrect = null;
      }
    }
    const sortedAll = getSortedRoomPlayers(room);
    const connectedPlayersCount = sortedAll.filter((p) => p.connected).length;
    const playersDelta = computePlayersDelta(
      room,
      getTargetPreviewPlayers(room, sortedAll),
      { resetAll: true },
    );
    broadcastDelta(room, (prevRev, rev) => ({
      rev,
      prevRev,
      serverTime: Date.now(),
      phase: 'COUNTDOWN',
      countdownEndsAt: room.countdownEndsAt,
      currentQuestionIndex: 0,
      totalQuestions: room.deck.length,
      currentQuestion: null,
      reveal: null,
      answeredPlayersCount: 0,
      totalPlayersCount: sortedAll.length,
      connectedPlayersCount,
      playersReset: true,
      ...(playersDelta ? { playersDelta } : {}),
    }));

    const languageClipKeys = room.deck
      .map((q) => {
        const match = typeof q.mediaUrl === 'string'
          ? /\/api\/media\/language\/([^/?#]+?)(?:\.(?:wav|mp3))?(?:[?#]|$)/i.exec(q.mediaUrl)
          : null;
        return match?.[1] ?? null;
      })
      .filter((k): k is string => Boolean(k));
    if (languageClipKeys.length > 0) {
      prewarmLanguageClips(languageClipKeys);
    }

    pushAdminEvent(
      'game',
      'Partie lancée',
      room.autoRavusEligible
        ? `${launchPlayerCount} joueur(s) · Auto-Ravus actif`
        : `${launchPlayerCount} joueur(s)`,
      room.code,
    );
    scheduleAdminRoomsBroadcast(true);

    room.countdownTimer = setTimeout(() => {
      startQuestion(room, 0);
    }, START_COUNTDOWN_MS + 80);
  }

  function startQuestion(room: InternalRoom, index: number) {
    clearRoomTimers(room);
    room.countdownEndsAt = null;
    if (index >= room.deck.length) {
      room.phase = 'FINISHED';
      room.questionStartedAt = null;
      room.questionEndsAt = null;
      room.reveal = null;
      room.fullRevealResults = undefined;
      persistGameHistory(room);
      const sortedAll = getSortedRoomPlayers(room);
      const connectedPlayersCount = sortedAll.filter((p) => p.connected).length;
      const playersDelta = computePlayersDelta(
        room,
        getTargetPreviewPlayers(room, sortedAll),
      );
      broadcastDelta(room, (prevRev, rev) => ({
        rev,
        prevRev,
        serverTime: Date.now(),
        phase: 'FINISHED',
        questionStartedAt: null,
        questionEndsAt: null,
        currentQuestion: null,
        reveal: null,
        totalPlayersCount: sortedAll.length,
        connectedPlayersCount,
        ...(playersDelta ? { playersDelta } : {}),
        ...(room.mode === 'streamer' && room.winnerHistory ? { winnerHistory: room.winnerHistory } : {}),
      }));
      emitPersonalStateToRoom(room);
      return;
    }

    room.phase = 'QUESTION';
    room.paused = false;
    room.pausedRemainingMs = null;
    room.currentQuestionIndex = index;
    room.submissions.clear();
    room.reveal = null;
    room.fullRevealResults = undefined;
    room.lastProgressCounts = undefined;

    for (const player of room.players.values()) {
      player.lastDelta = 0;
      player.lastAnswerCorrect = null;
      player.pendingFreeDraft = undefined;
      player.pendingOrderDraft = undefined;
      player.pendingMapDraft = undefined;
      player.futRevealed = undefined;
      player.movieFrameRevealed = undefined;
      if (player.lastSentMeSnapshot) {
        player.lastSentMeSnapshot.hasAnsweredCurrent = false;
        player.lastSentMeSnapshot.lastDelta = 0;
        player.lastSentMeSnapshot.lastAnswerCorrect = null;
      }
    }

    const rawActiveQ = room.deck[index];
    const activeQ = shuffleOrderQuestionItems(rawActiveQ);
    if (activeQ !== rawActiveQ) {
      room.deck[index] = activeQ;
    }
    const isMediaQ = activeQ.mediaType === 'audio' || activeQ.mediaType === 'video';
    const effectiveSec =
      activeQ.answerMode === 'order'
        ? Math.max(10, Math.min(180, Math.round(room.settings.orderTimeSec ?? 30)))
        : activeQ.answerMode === 'map' ||
            isFutCardQuestion(activeQ) ||
            isGuessScoreQuestion(activeQ)
          ? Math.max(20, room.settings.timePerQuestion)
          : isMediaQ
            ? room.settings.mediaTimeSec
            : room.settings.timePerQuestion;

    const now = Date.now();
    const durationMs = effectiveSec * 1000;
    room.questionStartedAt = now;
    room.questionEndsAt = now + durationMs;

    const stats = getCachedQuestionStats(room);
    let canSkipQuestion = false;
    for (let i = 0; i < stats.matchingQuestionIds.length; i++) {
      if (!room.usedQuestionIds.has(stats.matchingQuestionIds[i])) {
        canSkipQuestion = true;
        break;
      }
    }

    const sortedAll = getSortedRoomPlayers(room);
    const connectedPlayersCount = sortedAll.filter((p) => p.connected).length;
    const playersDelta = computePlayersDelta(
      room,
      getTargetPreviewPlayers(room, sortedAll),
      { resetRoundFlags: true },
    );

    broadcastDelta(room, (prevRev, rev) => ({
      rev,
      prevRev,
      serverTime: now,
      phase: 'QUESTION',
      currentQuestionIndex: index,
      countdownEndsAt: null,
      questionStartedAt: room.questionStartedAt,
      questionEndsAt: room.questionEndsAt,
      currentQuestion: sanitizeQuestion(activeQ, room.settings.speedBonus),
      canSkipQuestion,
      reveal: null,
      answeredPlayersCount: 0,
      totalPlayersCount: sortedAll.length,
      connectedPlayersCount,
      resetRoundFlags: true,
      ...(playersDelta ? { playersDelta } : {}),
    }));

    scheduleBotWaves(room, activeQ, durationMs);
    scheduleSimulatedTwitchQuestionWaves(room, activeQ, durationMs);

    room.questionTimer = setTimeout(() => {
      finishQuestion(room);
    }, durationMs + 150);
  }

  function finishQuestion(room: InternalRoom) {
    if (room.phase !== 'QUESTION') return;
    clearRoomTimers(room);

    const question = room.deck[room.currentQuestionIndex];
    if (!question) return;

    room.phase = 'REVEAL';
    room.paused = false;
    room.pausedRemainingMs = null;
    room.playedQuestionsCount = (room.playedQuestionsCount ?? 0) + 1;
    if (
      room.autoRavusEligible &&
      isQuestionEligibleForAutoRavus(room, question)
    ) {
      const tracked = (room.autoRavusQuestionIds ??= []);
      if (!tracked.includes(question.id)) {
        tracked.push(question.id);
      }
    }

    const now = Date.now();
    const totalMs = Math.max(1000, (room.questionEndsAt ?? now) - (room.questionStartedAt ?? now));
    const remainingMs = Math.max(0, (room.questionEndsAt ?? now) - now);
    const speedRatio = remainingMs / totalMs;
    const autoSubmittedAt = Math.min(now, room.questionEndsAt ?? now);

    if (question.answerMode === 'free') {
      for (const player of room.players.values()) {
        if (room.submissions.has(player.id)) continue;
        const draft = player.pendingFreeDraft;
        player.pendingFreeDraft = undefined;
        player.pendingOrderDraft = undefined;
        if (!draft || draft.questionId !== question.id) continue;
        const answerTextRaw = draft.text.trim().slice(0, 140);
        if (!answerTextRaw) continue;

        let isCorrect = false;
        let answerText = answerTextRaw;
        if (question.guessScoreId) {
          const scored = evaluateExactScoreSubmission(question.guessScoreId, answerTextRaw);
          isCorrect = scored.isCorrect;
          answerText = scored.formattedAnswer;
        } else {
          isCorrect = isFreeAnswerMatch(
            answerTextRaw,
            question.acceptedAnswers ?? [],
            {
              tolerance: room.settings.freeTextTolerance,
              ambiguousWords: getRoomAmbiguousWords(room),
              disableTypoTolerance: question.disableTypoTolerance,
            },
          );
        }
        const movieFramesUsed = question.movieFrameId
          ? getMovieFramesUsedForPlayer(player, question)
          : undefined;
        const pointsEarned = computeAnswerPoints(
          isCorrect,
          room.settings.speedBonus,
          speedRatio,
          question.difficulty,
          question.movieFrameId
            ? getMovieFramePenaltyForPlayer(player, question)
            : getFutPenaltyForPlayer(player, question),
        );
        room.submissions.set(player.id, {
          freeText: answerText,
          submittedAt: autoSubmittedAt,
          isCorrect,
          pointsEarned,
          answerText,
          ...(movieFramesUsed !== undefined ? { movieFramesUsed } : {}),
        });
      }
    } else if (question.answerMode === 'order') {
      for (const player of room.players.values()) {
        if (room.submissions.has(player.id)) continue;
        const orderDraft = player.pendingOrderDraft;
        player.pendingFreeDraft = undefined;
        player.pendingOrderDraft = undefined;
        player.pendingMapDraft = undefined;
        if (!orderDraft || orderDraft.questionId !== question.id) continue;

        const evaluated = evaluateOrderSubmission(
          question,
          orderDraft.orderedIds,
          room.settings.speedBonus,
          speedRatio,
        );
        if (!evaluated) continue;

        room.submissions.set(player.id, {
          orderedIds: evaluated.normalizedOrderedIds,
          orderCorrectCount: evaluated.correctCount,
          orderTotalCount: evaluated.totalCount,
          submittedAt: autoSubmittedAt,
          isCorrect: evaluated.isCorrect,
          pointsEarned: evaluated.pointsEarned,
          answerText: evaluated.answerText,
        });
      }
    } else if (question.answerMode === 'map') {
      for (const player of room.players.values()) {
        if (room.submissions.has(player.id)) continue;
        const mapDraft = player.pendingMapDraft;
        player.pendingFreeDraft = undefined;
        player.pendingOrderDraft = undefined;
        player.pendingMapDraft = undefined;
        if (!mapDraft || mapDraft.questionId !== question.id) continue;

        if (isFranceMapQuestion(question)) {
          const scored = evaluateFranceCitySubmission(
            question,
            mapDraft.lat,
            mapDraft.lng,
            room.settings.speedBonus,
            speedRatio,
          );
          room.submissions.set(player.id, {
            mapPin: { lat: mapDraft.lat, lng: mapDraft.lng },
            mapDistanceKm: scored.distanceKm,
            mapInRadius: scored.inRadius,
            mapDeptMatched: scored.deptMatched,
            submittedAt: autoSubmittedAt,
            isCorrect: scored.isCorrect,
            pointsEarned: scored.pointsEarned,
            answerText: scored.answerText,
          });
          continue;
        }

        const isCorrect = isPointInsideCountry(
          question.mapTargetCountryId,
          mapDraft.lat,
          mapDraft.lng,
        );
        const pointsEarned = computeAnswerPoints(
          isCorrect,
          room.settings.speedBonus,
          speedRatio,
          question.difficulty,
        );
        room.submissions.set(player.id, {
          mapPin: { lat: mapDraft.lat, lng: mapDraft.lng },
          submittedAt: autoSubmittedAt,
          isCorrect,
          pointsEarned,
          answerText: isCorrect ? 'Dans les frontières' : 'Hors frontières',
        });
      }
    } else {
      for (const player of room.players.values()) {
        player.pendingFreeDraft = undefined;
        player.pendingOrderDraft = undefined;
        player.pendingMapDraft = undefined;
        player.futRevealed = undefined;
        player.movieFrameRevealed = undefined;
      }
    }

    const rawResults: Array<{ result: PlayerRoundResult; isVirtual: boolean }> = [];
    const optionCounts =
      question.answerMode === 'qcm' && question.options
        ? new Array<number>(question.options.length).fill(0)
        : undefined;

    const startedAt = room.questionStartedAt ?? Date.now();
    for (const player of room.players.values()) {
      const sub = room.submissions.get(player.id);
      if (sub) {
        if (optionCounts && typeof sub.optionIndex === 'number' && sub.optionIndex < optionCounts.length) {
          optionCounts[sub.optionIndex] += 1;
        }
        if (sub.isCorrect) {
          player.streak += 1;
          const streakBonus = computeStreakBonus(player.streak);
          const totalEarned = sub.pointsEarned + streakBonus;
          sub.pointsEarned = totalEarned;
          player.score += totalEarned;
          player.lastDelta = totalEarned;
          player.lastAnswerCorrect = true;
        } else if (sub.pointsEarned > 0) {
          // Partial credit (e.g. 1 or 2 well-placed tracks in order mode)
          player.streak = 0;
          player.score += sub.pointsEarned;
          player.lastDelta = sub.pointsEarned;
          player.lastAnswerCorrect = false;
        } else {
          player.streak = 0;
          player.lastDelta = 0;
          player.lastAnswerCorrect = false;
        }
        const responseTimeMs = Math.max(10, sub.submittedAt - startedAt);
        rawResults.push({
          isVirtual: Boolean(player.isBot || player.isTwitchViewer),
          result: {
            playerId: player.id,
            nickname: player.nickname,
            twitchLogin: player.twitchLogin,
            avatarUrl: player.avatarUrl,
            isTwitchViewer: player.isTwitchViewer,
            answerText: sub.answerText,
            isCorrect: sub.isCorrect,
            pointsEarned: sub.pointsEarned,
            totalScore: player.score,
            streak: player.streak,
            responseTimeMs,
            orderCorrectCount: sub.orderCorrectCount,
            orderTotalCount: sub.orderTotalCount,
            submittedOrderIds: sub.orderedIds,
            ...(sub.mapPin ? { mapPin: sub.mapPin } : {}),
            ...(typeof sub.mapDistanceKm === 'number' ? { mapDistanceKm: sub.mapDistanceKm } : {}),
            ...(typeof sub.mapInRadius === 'boolean' ? { mapInRadius: sub.mapInRadius } : {}),
            ...(typeof sub.mapDeptMatched === 'boolean' ? { mapDeptMatched: sub.mapDeptMatched } : {}),
            ...(typeof sub.movieFramesUsed === 'number' ? { movieFramesUsed: sub.movieFramesUsed } : {}),
          },
        });
      } else {
        player.streak = 0;
        player.lastDelta = 0;
        player.lastAnswerCorrect = false;
        rawResults.push({
          isVirtual: Boolean(player.isBot || player.isTwitchViewer),
          result: {
            playerId: player.id,
            nickname: player.nickname,
            twitchLogin: player.twitchLogin,
            avatarUrl: player.avatarUrl,
            isTwitchViewer: player.isTwitchViewer,
            answerText: 'Pas de réponse',
            isCorrect: false,
            pointsEarned: 0,
            totalScore: player.score,
            streak: 0,
          },
        });
      }
    }

    rawResults.sort((a, b) => compareRoundResults(a.result, b.result));
    const allResults = rawResults.map((entry) => entry.result);
    room.fullRevealResults = allResults;
    const answeredChronosCount = allResults.reduce(
      (acc, r) => (typeof r.responseTimeMs === 'number' ? acc + 1 : acc),
      0,
    );
    const correctResultsCount = allResults.reduce(
      (acc, r) => (r.isCorrect ? acc + 1 : acc),
      0,
    );
    const playerResults = allResults.slice(0, 15);
    const fastestResponder = computeFastestResponder(allResults);

    const revealDurationMs =
      question.answerMode === 'order' ? AUTO_REVEAL_ORDER_MS : AUTO_REVEAL_MS;
    const autoAdvanceAt =
      room.settings.advanceMode === 'auto' ? Date.now() + revealDurationMs : null;

    const correctAnswerDisplay =
      question.correctAnswerDisplay ||
      (question.answerMode === 'qcm' && question.options && question.correctIndex !== undefined
        ? question.options[question.correctIndex]
        : question.acceptedAnswers?.[0] ?? '');

    let orderResults: OrderRevealResult[] | undefined;
    if (question.answerMode === 'order' && question.orderItems && question.correctOrderIds) {
      const itemMap = new Map(question.orderItems.map((item) => [item.id, item]));
      const built: OrderRevealResult[] = [];
      question.correctOrderIds.forEach((id, idx) => {
        const item = itemMap.get(id);
        if (!item) return;
        built.push({
          id: item.id,
          title: item.title,
          artist: item.artist,
          ...(item.subtitle ? { subtitle: item.subtitle } : {}),
          ...(item.coverUrl ? { coverUrl: item.coverUrl } : {}),
          ...(item.previewUrl ? { previewUrl: item.previewUrl } : {}),
          ...(item.genreLabel ? { genreLabel: item.genreLabel } : {}),
          rank: item.rank ?? 0,
          correctPosition: idx + 1,
          ...(item.itemKind ? { itemKind: item.itemKind } : {}),
          ...(item.countryCode ? { countryCode: item.countryCode } : {}),
          ...(item.flagColors ? { flagColors: item.flagColors } : {}),
          ...(item.metricValue !== undefined ? { metricValue: item.metricValue } : {}),
          ...(item.metricDisplay ? { metricDisplay: item.metricDisplay } : {}),
        });
      });
      orderResults = built;
    }

    room.reveal = {
      questionId: question.id,
      correctIndex: question.correctIndex,
      correctAnswerDisplay,
      explanation: question.explanation,
      explanationMediaType: question.explanationMediaType ?? 'none',
      explanationMediaUrl: question.explanationMediaUrl,
      optionCounts,
      orderResults,
      ...(question.answerMode === 'map'
        ? isFranceMapQuestion(question)
          ? {
              mapKind: 'france' as const,
              mapTargetCityName: question.mapTargetCityName ?? correctAnswerDisplay,
              mapTargetDeptCode:
                question.mapTargetDeptCode ??
                (question.mapTargetCityId
                  ? FRANCE_CITY_BY_ID[question.mapTargetCityId]?.departmentCode
                  : undefined),
              mapTargetLat: question.mapTargetLat,
              mapTargetLng: question.mapTargetLng,
              mapToleranceKm: getFranceToleranceKm(question.mapToleranceKm, question.difficulty),
            }
          : question.mapTargetCountryId
            ? {
                mapKind: 'world' as const,
                mapTargetCountryId: question.mapTargetCountryId,
              }
            : {}
        : {}),
      ...(question.shapeCountryId ? { shapeCountryId: question.shapeCountryId } : {}),
      ...(question.futPlayerId
        ? (() => {
            const futCardReveal = getFutCardRevealById(question.futPlayerId);
            return futCardReveal ? { futCardReveal } : {};
          })()
        : {}),
      ...(question.guessScoreId
        ? (() => {
            const guessScoreReveal = getGuessScoreRevealById(question.guessScoreId);
            return guessScoreReveal ? { guessScoreReveal } : {};
          })()
        : {}),
      ...(question.movieFrameId
        ? (() => {
            const movieFrameReveal = buildMovieFrameReveal(question.movieFrameId);
            return movieFrameReveal ? { movieFrameReveal } : {};
          })()
        : {}),
      playerResults,
      totalResultsCount: allResults.length,
      correctResultsCount,
      answeredChronosCount,
      fastestResponder,
      autoAdvanceAt,
    };

    room.leaderboardDirty = true;
    const sortedAll = getSortedRoomPlayers(room);
    const connectedPlayersCount = sortedAll.filter((p) => p.connected).length;
    const playersDelta = computePlayersDelta(
      room,
      getTargetPreviewPlayers(room, sortedAll),
    );
    broadcastDelta(room, (prevRev, rev) => ({
      rev,
      prevRev,
      serverTime: Date.now(),
      phase: 'REVEAL',
      reveal: room.reveal,
      totalPlayersCount: sortedAll.length,
      connectedPlayersCount,
      ...(playersDelta ? { playersDelta } : {}),
    }));
    emitPersonalStateToRoom(room, { includeReveal: true });

    if (room.settings.advanceMode === 'auto') {
      room.autoAdvanceTimer = setTimeout(() => {
        startQuestion(room, room.currentQuestionIndex + 1);
      }, revealDurationMs);
    }
  }

  function createOrResetTestRoom(preserveConnectedHumans = false): InternalRoom {
    const existing = rooms.get(TEST_ROOM_CODE);
    const preservedHumans: InternalPlayer[] = [];

    if (existing) {
      clearRoomTimers(existing);
      if (preserveConnectedHumans) {
        for (const p of existing.players.values()) {
          if (!p.isBot && p.connected) {
            p.score = 0;
            p.streak = 0;
            p.lastDelta = 0;
            p.lastAnswerCorrect = null;
            preservedHumans.push(p);
          }
        }
      }
    }

    const players = new Map<string, InternalPlayer>();
    TEST_BOT_NAMES.forEach((name, idx) => {
      const id = `bot-${String(idx + 1).padStart(3, '0')}`;
      players.set(id, {
        id,
        nickname: name,
        isHost: idx === 0,
        isBot: true,
        connected: true,
        score: 0,
        streak: 0,
        lastDelta: 0,
        hasAnsweredCurrent: false,
        lastAnswerCorrect: null,
        socketId: null,
      });
    });

    for (const human of preservedHumans) {
      players.set(human.id, human);
    }

    const testRoom: InternalRoom = {
      code: TEST_ROOM_CODE,
      mode: 'normal',
      phase: 'LOBBY',
      settings: {
        questionCount: 10,
        timePerQuestion: 15,
        mediaTimeSec: 20,
        orderTimeSec: 30,
        speedBonus: true,
        advanceMode: 'auto',
        freeTextTolerance: 'permissive',
        selectedCategories: [...ALL_CATEGORIES],
        selectedDifficulties: [...ALL_DIFFICULTIES],
        blindtestV2Genres: [...ALL_BLINDTEST_V2_GENRE_IDS],
        blindtestV2AnswerMode: 'mixed',
        blindtestV2GuessTarget: 'artist',
        orderMusicGenres: [...ALL_BLINDTEST_V2_GENRE_IDS],
        orderMusicCriterion: 'mixed',
        ravusMode: false,
      },
      players,
      chat: [
        {
          id: generateId('sys'),
          playerId: 'system',
          nickname: 'Système',
          isHost: false,
          text: 'Salon de test avec 100 faux joueurs prêt. La partie démarre 10 secondes après votre arrivée.',
          timestamp: Date.now(),
          system: true,
        },
      ],
      customQuestions: [],
      sessionBlindtestQuestions: undefined,
      useCustomBankOnly: false,
      deck: [],
      usedQuestionIds: new Set(),
      currentQuestionIndex: 0,
      countdownEndsAt: null,
      questionStartedAt: null,
      questionEndsAt: null,
      submissions: new Map(),
      reveal: null,
      stateRev: 1,
      playersRev: 1,
      isTestRoom: true,
      botTimers: [],
      createdAt: Date.now(),
    };

    rooms.set(TEST_ROOM_CODE, testRoom);
    scheduleAdminRoomsBroadcast(true);
    return testRoom;
  }

  async function prepareSessionBlindtestForRoom(room: InternalRoom): Promise<void> {
    room.sessionBlindtestQuestions = undefined;
    room.sessionBlindtestVersion = (room.sessionBlindtestVersion ?? 0) + 1;
    room.cachedAmbiguousKey = undefined;
    room.cachedQuestionStatsKey = undefined;
    if (room.useCustomBankOnly && room.customQuestions.length > 0) return;

    const wantBlindtestV2 = room.settings.selectedCategories.includes('Blindtest V2 (Bêta)');
    const wantOrderMusic = room.settings.selectedCategories.includes(ORDER_MUSIC_CATEGORY);

    if (!wantBlindtestV2 && !wantOrderMusic) return;

    const diffs = room.settings.selectedDifficulties ?? ALL_DIFFICULTIES;
    const excludedRavusIds = room.settings.ravusMode ? getDeezerRavusIdSet() : undefined;
    const onlyBlindtestV2 =
      room.settings.selectedCategories.length === 1 &&
      room.settings.selectedCategories[0] === 'Blindtest V2 (Bêta)';
    const onlyOrderMusic =
      room.settings.selectedCategories.length === 1 &&
      room.settings.selectedCategories[0] === ORDER_MUSIC_CATEGORY;

    const tasks: Array<Promise<QuizQuestion[]>> = [];

    if (wantBlindtestV2) {
      const genres = room.settings.blindtestV2Genres ?? ALL_BLINDTEST_V2_GENRE_IDS;
      if (genres.length > 0) {
        const targetCount = onlyBlindtestV2
          ? Math.min(96, room.settings.questionCount + 12)
          : Math.min(64, Math.max(room.settings.questionCount + 8, 24));

        tasks.push(
          buildBlindtestV2QuestionsForGame({
            genreIds: genres,
            count: targetCount,
            answerMode: room.settings.blindtestV2AnswerMode ?? 'mixed',
            guessTarget: room.settings.blindtestV2GuessTarget ?? 'artist',
            difficulties: diffs,
            excludedRavusIds,
            preferCache: !onlyBlindtestV2,
          }).catch((err) => {
            console.warn('[game:start] blindtest v2 prep failed:', err);
            return [];
          }),
        );
      }
    }

    if (wantOrderMusic) {
      const orderGenres = room.settings.orderMusicGenres ?? ALL_BLINDTEST_V2_GENRE_IDS;
      if (orderGenres.length > 0) {
        const orderTargetCount = onlyOrderMusic
          ? Math.min(96, room.settings.questionCount + 12)
          : Math.min(48, Math.max(Math.ceil(room.settings.questionCount * 0.75), 16));

        tasks.push(
          buildOrderMusicQuestionsForGame({
            genreIds: orderGenres,
            count: orderTargetCount,
            criterion: room.settings.orderMusicCriterion ?? 'mixed',
            difficulties: diffs,
            excludedRavusIds,
            preferCache: !onlyOrderMusic,
          }).catch((err) => {
            console.warn('[game:start] order music prep failed:', err);
            return [];
          }),
        );
      }
    }

    let deadlineTimer: ReturnType<typeof setTimeout> | null = null;
    const allGenerated = await Promise.race([
      Promise.all(tasks),
      new Promise<QuizQuestion[][]>((resolve) => {
        deadlineTimer = setTimeout(() => resolve([]), 2500);
      }),
    ]);
    if (deadlineTimer) clearTimeout(deadlineTimer);

    const combined: QuizQuestion[] = allGenerated.flat();

    if (combined.length > 0) {
      const shortIdById = getAdminCombinedShortIdMap();
      room.sessionBlindtestQuestions = combined.map((q) => {
        const resolvedShort = shortIdById.get(q.id);
        return resolvedShort ? { ...q, shortId: resolvedShort } : q;
      });
      room.sessionBlindtestVersion = (room.sessionBlindtestVersion ?? 0) + 1;
      room.cachedAmbiguousKey = undefined;
      room.cachedQuestionStatsKey = undefined;
    }
  }

  async function launchTestRoomGame(room: InternalRoom) {
    if (!room.isTestRoom || room.phase !== 'LOBBY' || room.isStarting) return;
    room.isStarting = true;
    try {
      clearRoomTimers(room);
      await prepareSessionBlindtestForRoom(room);
      if (room.phase !== 'LOBBY') return;

      const pool = getRoomQuestionPool(room);
      const filtered = filterQuestionsBySettings(pool, room.settings);
      if (filtered.length === 0) return;

      room.deck = buildBalancedDeck(filtered, room.settings.questionCount);
      room.usedQuestionIds = new Set(room.deck.map((q) => q.id));

      for (const p of room.players.values()) {
        p.score = 0;
        p.streak = 0;
        p.lastDelta = 0;
        p.lastAnswerCorrect = null;
      }

      startCountdown(room);
    } finally {
      room.isStarting = false;
    }
  }

  function scheduleTestAutoStart(room: InternalRoom) {
    if (!room.isTestRoom || room.phase !== 'LOBBY' || room.testAutoStartTimer) return;
    appendSystemChat(
      room,
      'Partie test détectée : lancement automatique dans 10 secondes !',
    );
    room.testAutoNoticeTimer = setTimeout(() => {
      if (room.phase === 'LOBBY') {
        appendSystemChat(room, 'Démarrage dans 5 secondes...');
      }
    }, 5000);
    room.testAutoStartTimer = setTimeout(() => {
      room.testAutoStartTimer = undefined;
      room.testAutoNoticeTimer = undefined;
      void launchTestRoomGame(room);
    }, TEST_AUTO_START_MS);
  }

  ensureTestRoom();

  function ensureTestRoom() {
    if (!rooms.has(TEST_ROOM_CODE)) {
      createOrResetTestRoom(false);
    }
  }

  function promoteNextHostIfNeeded(room: InternalRoom) {
    if (room.isTestRoom || room.mode === 'streamer') return;
    const hasConnectedHost = Array.from(room.players.values()).some(
      (p) => p.isHost && p.connected,
    );
    if (hasConnectedHost) return;
    const nextCandidate = Array.from(room.players.values()).find(
      (p) => p.connected && !p.isBot && !p.isTwitchViewer,
    );
    if (nextCandidate) {
      for (const p of room.players.values()) p.isHost = false;
      nextCandidate.isHost = true;
      appendSystemChat(room, `${nextCandidate.nickname} est maintenant l’hôte de la partie.`);
      emitToRoom(room.code, 'room:hostChanged', {
        hostPlayerId: nextCandidate.id,
        hostNickname: nextCandidate.nickname,
      });
      if (nextCandidate.socketId) {
        const hostSock = io.sockets.sockets.get(nextCandidate.socketId);
        if (hostSock) {
          const sortedAll = getSortedRoomPlayers(room);
          const idx = sortedAll.indexOf(nextCandidate);
          const compactMe = toCompactPlayerInfo(
            nextCandidate,
            idx >= 0 ? idx + 1 : 1,
            room.submissions.has(nextCandidate.id),
          );
          const mePatch = nextCandidate.lastSentMeSnapshot
            ? diffPlayerInfo(nextCandidate.lastSentMeSnapshot, compactMe)
            : null;
          nextCandidate.lastSentMeSnapshot = { ...compactMe };
          if (!mePatch) {
            emitToSocket(hostSock, 'player:me', { me: compactMe });
          } else {
            emitToSocket(hostSock, 'player:me', { mePatch });
          }
        }
      }
      if (room.phase === 'LOBBY') {
        emitHostLobbyCounts(room);
        scheduleLobbyPresenceBroadcast(room);
      } else {
        emitRevealOrFinishedPlayersDelta(room);
      }
    }
  }

  function scheduleCleanupIfEmpty(room: InternalRoom) {
    if (room.isTestRoom) {
      const anyHumanConnected = Array.from(room.players.values()).some(
        (p) => !p.isBot && p.connected,
      );
      if (!anyHumanConnected) {
        if (room.cleanupTimer) clearTimeout(room.cleanupTimer);
        room.cleanupTimer = setTimeout(() => {
          const stillNoHuman = Array.from(room.players.values()).every(
            (p) => p.isBot || !p.connected,
          );
          if (stillNoHuman) {
            createOrResetTestRoom(false);
          }
        }, 4000);
      } else if (room.cleanupTimer) {
        clearTimeout(room.cleanupTimer);
        room.cleanupTimer = undefined;
      }
      return;
    }

    const anyConnected = Array.from(room.players.values()).some(
      (p) => !p.isTwitchViewer && !p.isBot && p.connected,
    );
    if (!anyConnected) {
      if (room.cleanupTimer) clearTimeout(room.cleanupTimer);
      const delayMs = room.mode === 'streamer' ? 5 * 60 * 1000 : 15 * 60 * 1000;
      room.closingAt = Date.now() + delayMs;
      room.cleanupTimer = setTimeout(() => {
        const stillEmpty = Array.from(room.players.values()).every(
          (p) => p.isTwitchViewer || p.isBot || !p.connected,
        );
        if (stillEmpty) {
          persistGameHistory(room);
          clearRoomTimers(room);
          clearRoomNetworkTimers(room);
          room.twitchClient?.close();
          rooms.delete(room.code);
          scheduleAdminRoomsBroadcast(true);
        }
      }, delayMs);
      scheduleAdminRoomsBroadcast(true);
    } else if (room.cleanupTimer || room.closingAt) {
      if (room.cleanupTimer) {
        clearTimeout(room.cleanupTimer);
        room.cleanupTimer = undefined;
      }
      room.closingAt = undefined;
      scheduleAdminRoomsBroadcast(true);
    }
  }

  io.on('connection', (socket) => {
    let currentRoomCode: string | null = null;
    let currentPlayerId: string | null = null;
    let lastChatAt = 0;
    let lastSyncAt = 0;

    socket.emit('app:version', { buildId: SERVER_BUILD_ID });

    socket.on('room:sync', () => {
      if (!currentRoomCode || !currentPlayerId) return;
      const now = Date.now();
      if (now - lastSyncAt < 2000) return;
      lastSyncAt = now;
      const room = rooms.get(currentRoomCode);
      if (!room) return;
      const player = room.players.get(currentPlayerId);
      if (!player) return;
      const state = buildRoomState(room, { full: true, forPlayerId: player.id });
      if (state.myPlayer) {
        player.lastSentMeSnapshot = { ...state.myPlayer };
      }
      emitToSocket(socket, 'room:state', state);
    });

    socket.on(
      'lobby:listPlayers',
      (
        { search, offset, limit }: { search?: string; offset?: number; limit?: number } = {},
        cb?: (res: { ok: boolean; players: PlayerInfo[]; total: number }) => void,
      ) => {
        if (!currentRoomCode || !currentPlayerId) {
          cb?.({ ok: false, players: [], total: 0 });
          return;
        }
        const room = rooms.get(currentRoomCode);
        if (!room) {
          cb?.({ ok: false, players: [], total: 0 });
          return;
        }
        const sortedAll = getSortedRoomPlayers(room);
        const query = typeof search === 'string' ? search.trim().toLowerCase() : '';
        const filtered: Array<{ player: InternalPlayer; rank: number }> = [];
        for (let i = 0; i < sortedAll.length; i++) {
          const p = sortedAll[i];
          if (query && !p.nickname.toLowerCase().includes(query)) continue;
          filtered.push({ player: p, rank: i + 1 });
        }
        const safeOffset = Math.max(0, Math.trunc(Number(offset ?? 0) || 0));
        const safeLimit = Math.min(100, Math.max(1, Math.trunc(Number(limit ?? 50) || 50)));
        const slice = filtered
          .slice(safeOffset, safeOffset + safeLimit)
          .map(({ player, rank }) =>
            toCompactPlayerInfo(player, rank, room.submissions.has(player.id)),
          );
        cb?.({ ok: true, players: slice, total: filtered.length });
      },
    );

    socket.on(
      'reveal:listResults',
      (
        { search, offset, limit }: { search?: string; offset?: number; limit?: number } = {},
        cb?: (res: { ok: boolean; results: PlayerRoundResult[]; total: number }) => void,
      ) => {
        if (!currentRoomCode || !currentPlayerId) {
          cb?.({ ok: false, results: [], total: 0 });
          return;
        }
        const room = rooms.get(currentRoomCode);
        if (!room || room.phase !== 'REVEAL' || !room.reveal) {
          cb?.({ ok: false, results: [], total: 0 });
          return;
        }
        const requester = room.players.get(currentPlayerId);
        if (!requester?.isHost) {
          cb?.({ ok: false, results: [], total: 0 });
          return;
        }
        const all = room.fullRevealResults ?? room.reveal.playerResults;
        const query = typeof search === 'string' ? search.trim().toLowerCase() : '';
        const filtered = query
          ? all.filter(
              (r) =>
                r.nickname.toLowerCase().includes(query) ||
                r.answerText.toLowerCase().includes(query),
            )
          : all;
        const safeOffset = Math.max(0, Math.trunc(Number(offset ?? 0) || 0));
        const safeLimit = Math.min(100, Math.max(1, Math.trunc(Number(limit ?? 50) || 50)));
        cb?.({
          ok: true,
          results: filtered.slice(safeOffset, safeOffset + safeLimit),
          total: filtered.length,
        });
      },
    );

    socket.on(
      'room:preview',
      ({ code }: { code: string }, cb?: (res: { ok: boolean; error?: string; code?: string; hostName?: string; playerCount?: number; phase?: RoomPhase }) => void) => {
        const cleanCode = String(code || '').trim().toUpperCase();
        const room = rooms.get(cleanCode);
        if (!room) {
          cb?.({ ok: false, error: 'Aucune partie trouvée avec ce code.' });
          return;
        }
        const host = Array.from(room.players.values()).find((p) => p.isHost);
        const connectedCount = Array.from(room.players.values()).filter((p) => p.connected).length;
        cb?.({
          ok: true,
          code: room.code,
          hostName: host?.nickname || 'Hôte',
          playerCount: connectedCount,
          phase: room.phase,
        });
      },
    );

    socket.on(
      'room:create',
      (
        { nickname }: { nickname: string },
        cb?: (res: { ok: boolean; error?: string; code?: string; playerId?: string }) => void,
      ) => {
        const cleanNick = sanitizeUserText(nickname, 20);
        if (cleanNick.length < 2) {
          cb?.({ ok: false, error: 'Le pseudo doit contenir au moins 2 caractères.' });
          return;
        }
        if (!checkModeration(cleanNick).allowed) {
          cb?.({
            ok: false,
            error: 'Ce pseudo contient un mot interdit ou inapproprié. Merci d’en choisir un autre.',
          });
          return;
        }

        const code = generateRoomCode();
        const playerId = generateId('plr');
        const canTestBots = cleanNick.toLowerCase() === 'jetroox78';

        const room: InternalRoom = {
          code,
          mode: 'normal',
          canTestBots,
          isNormalTestBots: false,
          phase: 'LOBBY',
          settings: {
            questionCount: 10,
            timePerQuestion: 15,
            mediaTimeSec: 25,
            orderTimeSec: 30,
            speedBonus: true,
            advanceMode: 'auto',
            freeTextTolerance: 'permissive',
            selectedCategories: [...ALL_CATEGORIES],
            selectedDifficulties: [...ALL_DIFFICULTIES],
            blindtestV2Genres: [...ALL_BLINDTEST_V2_GENRE_IDS],
            blindtestV2AnswerMode: 'mixed',
            blindtestV2GuessTarget: 'artist',
            orderMusicGenres: [...ALL_BLINDTEST_V2_GENRE_IDS],
            orderMusicCriterion: 'mixed',
            ravusMode: false,
          },
          players: new Map(),
          chat: [],
          customQuestions: [],
          useCustomBankOnly: false,
          deck: [],
          usedQuestionIds: new Set(),
          currentQuestionIndex: 0,
          countdownEndsAt: null,
          questionStartedAt: null,
          questionEndsAt: null,
          submissions: new Map(),
          reveal: null,
          stateRev: 1,
          playersRev: 1,
          botTimers: [],
          createdAt: Date.now(),
        };

        room.players.set(playerId, {
          id: playerId,
          nickname: cleanNick,
          isHost: true,
          connected: true,
          score: 0,
          streak: 0,
          lastDelta: 0,
          hasAnsweredCurrent: false,
          lastAnswerCorrect: null,
          socketId: socket.id,
          ip: getSocketClientIp(socket) ?? undefined,
        });

        rooms.set(code, room);
        pushAdminEvent('room', 'Salon créé', cleanNick, code);
        scheduleAdminRoomsBroadcast(true);
        currentRoomCode = code;
        currentPlayerId = playerId;
        socket.join(code);

        appendSystemChat(room, `${cleanNick} a créé le salon ${code}.`);
        cb?.({ ok: true, code, playerId });
        const initialState = buildRoomState(room, { full: true, forPlayerId: playerId });
        const creator = room.players.get(playerId);
        if (creator && initialState.myPlayer) {
          creator.lastSentMeSnapshot = { ...initialState.myPlayer };
        }
        emitToSocket(socket, 'room:state', initialState);
      },
    );

    socket.on(
      'room:createStreamer',
      (
        payloadOrCb?:
          | { ticket?: string }
          | ((res: { ok: boolean; error?: string; code?: string; playerId?: string }) => void),
        maybeCb?: (res: { ok: boolean; error?: string; code?: string; playerId?: string }) => void,
      ) => {
        const cb = typeof payloadOrCb === 'function' ? payloadOrCb : maybeCb;
        const ticket =
          typeof payloadOrCb === 'object' && payloadOrCb !== null
            ? payloadOrCb.ticket
            : undefined;
        const ticketSessionId = consumeSocketAuthTicket(ticket);
        const cookies = parseCookieHeader(socket.handshake.headers.cookie);
        const session = getTwitchSession(ticketSessionId ?? cookies[SESSION_COOKIE_NAME]);
        if (!session) {
          cb?.({
            ok: false,
            error: 'Connexion Twitch OAuth requise pour lancer un salon en mode Streamer.',
          });
          return;
        }

        const code = generateRoomCode();
        const playerId = generateId('host');
        const channelLogin = session.user.login.toLowerCase();
        const hostDisplay = (session.user.displayName || session.user.login).slice(0, 20);
        const isTestSim = false;

        const initialViewers =
          channelLogin === 'jetrox_' ? 2360 + Math.floor(Math.random() * 340) : 0;

        const room: InternalRoom = {
          code,
          mode: 'streamer',
          streamerChannel: channelLogin,
          streamerAvatarUrl: session.user.profileImageUrl,
          twitchConnected: false,
          twitchStatusText: `Connexion au chat #${channelLogin}...`,
          twitchAccessToken: session.accessToken,
          twitchUserId: session.user.id,
          twitchViewerCount: initialViewers,
          twitchStreamLive: channelLogin === 'jetrox_',
          isTwitchTestSim: isTestSim,
          phase: 'LOBBY',
          settings: {
            questionCount: 10,
            timePerQuestion: 25,
            mediaTimeSec: 30,
            orderTimeSec: 30,
            speedBonus: true,
            advanceMode: 'manual',
            freeTextTolerance: 'permissive',
            selectedCategories: ALL_CATEGORIES.filter((c) => !STREAMER_DISABLED_CATEGORIES.has(c)),
            selectedDifficulties: [...ALL_DIFFICULTIES],
            blindtestV2Genres: [...ALL_BLINDTEST_V2_GENRE_IDS],
            blindtestV2AnswerMode: 'mixed',
            blindtestV2GuessTarget: 'artist',
            orderMusicGenres: [...ALL_BLINDTEST_V2_GENRE_IDS],
            orderMusicCriterion: 'mixed',
            hideStreamerChoice: true,
            ravusMode: false,
          },
          players: new Map(),
          chat: [],
          customQuestions: [],
          useCustomBankOnly: false,
          deck: [],
          usedQuestionIds: new Set(),
          currentQuestionIndex: 0,
          countdownEndsAt: null,
          questionStartedAt: null,
          questionEndsAt: null,
          submissions: new Map(),
          reveal: null,
          stateRev: 1,
          playersRev: 1,
          botTimers: [],
          createdAt: Date.now(),
        };

        room.players.set(playerId, {
          id: playerId,
          nickname: hostDisplay,
          twitchLogin: channelLogin,
          avatarUrl: session.user.profileImageUrl || getFallbackAvatarUrl(channelLogin),
          isHost: true,
          connected: true,
          score: 0,
          streak: 0,
          lastDelta: 0,
          hasAnsweredCurrent: false,
          lastAnswerCorrect: null,
          socketId: socket.id,
          ip: getSocketClientIp(socket) ?? undefined,
        });

        room.twitchClient = createTwitchIrcClient({
          channelLogin,
          botLogin: channelLogin,
          accessToken: session.accessToken,
          onStatus: (connected, statusText) => {
            if (!rooms.has(room.code)) return;
            room.twitchConnected = connected;
            room.twitchStatusText = statusText;
            emitToRoom(room.code, 'room:twitchStatus', {
              twitchConnected: connected,
              twitchStatusText: statusText,
            });
          },
          onMessage: (twMsg) => {
            handleIncomingTwitchMessage(room, twMsg);
          },
        });

        rooms.set(code, room);
        pushAdminEvent('room', 'Salon streamer créé', `#${channelLogin}`, code);
        scheduleAdminRoomsBroadcast(true);
        currentRoomCode = code;
        currentPlayerId = playerId;
        socket.join(code);

        appendSystemChat(
          room,
          isTestSim
            ? `Mode test activé pour #${channelLogin} : 100 bots simulent un vrai chat Twitch (messages et réponses A/B/C/D ou libres).`
            : `Studio Streamer ouvert sur #${channelLogin}. Les viewers jouent depuis le chat Twitch !`,
        );
        if (isTestSim) {
          startSimulatedTwitchLobbyChat(room);
        }
        void listChannelWinnerHistory(channelLogin, 12).then((loadedHistory) => {
          if (!rooms.has(room.code) || loadedHistory.length === 0) return;
          const localEntries = room.winnerHistory ?? [];
          const merged = [
            ...localEntries,
            ...loadedHistory.filter((item) => !localEntries.some((l) => l.id === item.id)),
          ].slice(0, 12);
          room.winnerHistory = merged;
          if (room.phase === 'LOBBY') {
            emitToRoom(room.code, 'room:winnerHistory', { winnerHistory: merged });
          }
        });
        startTwitchViewerPolling(room);
        cb?.({ ok: true, code, playerId });
        const initialStreamerState = buildRoomState(room, { full: true, forPlayerId: playerId });
        const streamerHost = room.players.get(playerId);
        if (streamerHost && initialStreamerState.myPlayer) {
          streamerHost.lastSentMeSnapshot = { ...initialStreamerState.myPlayer };
        }
        emitToSocket(socket, 'room:state', initialStreamerState);
      },
    );

    socket.on('room:toggleTwitchSim', () => {
      if (!currentRoomCode || !currentPlayerId) return;
      const room = rooms.get(currentRoomCode);
      if (!room || room.mode !== 'streamer' || room.phase !== 'LOBBY') return;
      const player = room.players.get(currentPlayerId);
      if (!player?.isHost) return;
      const channelLogin = (room.streamerChannel || '').toLowerCase();
      const playerLogin = (player.twitchLogin || '').toLowerCase();
      if (!TWITCH_SIM_ALLOWED_LOGINS.has(channelLogin) || !TWITCH_SIM_ALLOWED_LOGINS.has(playerLogin)) {
        return;
      }

      const next = !room.isTwitchTestSim;
      room.isTwitchTestSim = next;
      if (next) {
        appendSystemChat(
          room,
          'Simulation de chat Twitch activée : des bots vont envoyer des messages et répondre aux questions comme de vrais viewers.',
        );
        startSimulatedTwitchLobbyChat(room);
      } else {
        stopSimulatedTwitchLobbyChat(room);
        for (const [pid] of room.players) {
          if (pid.startsWith('tw-sim-')) {
            room.players.delete(pid);
          }
        }
        room.leaderboardDirty = true;
        appendSystemChat(room, 'Simulation de chat Twitch désactivée.');
      }
      const sortedAll = getSortedRoomPlayers(room);
      const connectedPlayersCount = sortedAll.filter((p) => p.connected).length;
      const playersDelta = computePlayersDelta(
        room,
        getTargetPreviewPlayers(room, sortedAll),
      );
      broadcastDelta(room, (prevRev, rev) => ({
        rev,
        prevRev,
        serverTime: Date.now(),
        isTwitchTestSim: next,
        totalPlayersCount: sortedAll.length,
        connectedPlayersCount,
        ...(playersDelta ? { playersDelta } : {}),
      }));
    });

    socket.on('room:toggleNormalBots', () => {
      if (!currentRoomCode || !currentPlayerId) return;
      const room = rooms.get(currentRoomCode);
      if (!room || room.mode !== 'normal' || room.phase !== 'LOBBY' || room.isTestRoom) return;
      if (!room.canTestBots) return;
      const player = room.players.get(currentPlayerId);
      if (!player?.isHost) return;

      const next = !room.isNormalTestBots;
      room.isNormalTestBots = next;
      if (next) {
        TEST_BOT_NAMES.forEach((name, idx) => {
          const id = `bot-${String(idx + 1).padStart(3, '0')}`;
          if (!room.players.has(id)) {
            addPlayerToRoom(room, {
              id,
              nickname: name,
              isHost: false,
              isBot: true,
              connected: true,
              score: 0,
              streak: 0,
              lastDelta: 0,
              hasAnsweredCurrent: false,
              lastAnswerCorrect: null,
              socketId: null,
            });
          }
        });
        appendSystemChat(
          room,
          'Mode test activé : 100 bots ont rejoint la partie.',
        );
      } else {
        for (const [pid, p] of room.players) {
          if (p.isBot) {
            room.players.delete(pid);
          }
        }
        room.leaderboardDirty = true;
        appendSystemChat(
          room,
          'Mode test désactivé : les 100 bots ont quitté le salon.',
        );
      }

      const sortedAll = getSortedRoomPlayers(room);
      const connectedPlayersCount = sortedAll.filter((p) => p.connected).length;
      const playersDelta = computePlayersDelta(
        room,
        getTargetPreviewPlayers(room, sortedAll),
      );
      broadcastDelta(room, (prevRev, rev) => ({
        rev,
        prevRev,
        serverTime: Date.now(),
        isNormalTestBots: next,
        totalPlayersCount: sortedAll.length,
        connectedPlayersCount,
        ...(playersDelta ? { playersDelta } : {}),
      }));
    });

    socket.on(
      'room:join',
      (
        { code, nickname, playerId: existingPlayerId }: { code: string; nickname: string; playerId?: string },
        cb?: (res: { ok: boolean; error?: string; code?: string; playerId?: string }) => void,
      ) => {
        const cleanCode = String(code || '').trim().toUpperCase();
        if (cleanCode === TEST_ROOM_CODE) {
          ensureTestRoom();
          const currentTest = rooms.get(TEST_ROOM_CODE)!;
          const anyHumanActive = Array.from(currentTest.players.values()).some(
            (p) => !p.isBot && p.connected,
          );
          if (currentTest.phase === 'FINISHED' || (currentTest.phase !== 'LOBBY' && !anyHumanActive)) {
            createOrResetTestRoom(false);
          }
        }

        const room = rooms.get(cleanCode);
        if (!room) {
          cb?.({ ok: false, error: `La partie "${cleanCode}" est introuvable.` });
          return;
        }

        if (room.mode === 'streamer' && (!existingPlayerId || !room.players.has(existingPlayerId))) {
          cb?.({
            ok: false,
            error: 'Ce salon est en mode Streamer : les joueurs participent directement depuis le chat Twitch !',
          });
          return;
        }

        const joinerIp = getSocketClientIp(socket);

        // Enforce permanent room kick blocks (playerId, IP, nickname)
        if (
          (existingPlayerId && room.kickedPlayers?.has(existingPlayerId)) ||
          (joinerIp && !isLoopbackIp(joinerIp) && room.kickedIps?.has(joinerIp.toLowerCase()))
        ) {
          cb?.({
            ok: false,
            error: 'Vous avez été expulsé de cette partie et ne pouvez plus y revenir.',
          });
          return;
        }

        // Attempt reconnection by existingPlayerId
        if (existingPlayerId && room.players.has(existingPlayerId)) {
          const existing = room.players.get(existingPlayerId)!;
          if (existing.disconnectTimer) {
            clearTimeout(existing.disconnectTimer);
            existing.disconnectTimer = undefined;
          }
          existing.connected = true;
          existing.socketId = socket.id;
          if (joinerIp) existing.ip = joinerIp;
          currentRoomCode = room.code;
          currentPlayerId = existing.id;
          socket.join(room.code);
          scheduleCleanupIfEmpty(room);
          cb?.({ ok: true, code: room.code, playerId: existing.id });
          const reconnectState = buildRoomState(room, { full: true, forPlayerId: existing.id });
          if (reconnectState.myPlayer) {
            existing.lastSentMeSnapshot = { ...reconnectState.myPlayer };
          }
          emitToSocket(socket, 'room:state', reconnectState);
          if (room.phase === 'LOBBY') {
            scheduleLobbyPresenceBroadcast(room);
          } else if (room.phase === 'QUESTION') {
            scheduleQuestionProgressBroadcast(room);
          }
          if (room.isTestRoom && room.phase === 'LOBBY') {
            scheduleTestAutoStart(room);
          }
          return;
        }

        if (room.locked) {
          cb?.({
            ok: false,
            error: 'Ce salon est actuellement verrouillé par un administrateur.',
          });
          return;
        }

        const cleanNick = sanitizeUserText(nickname, 20);
        if (cleanNick.length < 2) {
          cb?.({ ok: false, error: 'Le pseudo doit contenir au moins 2 caractères.' });
          return;
        }
        if (room.kickedNicknames?.has(cleanNick.toLowerCase())) {
          cb?.({
            ok: false,
            error: 'Ce pseudo a été expulsé de cette partie.',
          });
          return;
        }
        if (!checkModeration(cleanNick).allowed) {
          cb?.({
            ok: false,
            error: 'Ce pseudo contient un mot interdit ou inapproprié. Merci d’en choisir un autre.',
          });
          return;
        }

        const targetNickLower = cleanNick.toLowerCase();
        let nickTaken = false;
        for (const [pid, p] of room.players) {
          if (p.nickname.toLowerCase() === targetNickLower) {
            if (p.connected) {
              nickTaken = true;
              break;
            }
            // Drop stale disconnected ghost with the same nickname so replays don't accumulate duplicates
            if (!p.isHost && !p.isBot && !p.isTwitchViewer) {
              if (p.disconnectTimer) clearTimeout(p.disconnectTimer);
              room.players.delete(pid);
              room.leaderboardDirty = true;
            }
          }
        }
        if (nickTaken) {
          cb?.({ ok: false, error: 'Ce pseudo est déjà pris dans cette partie.' });
          return;
        }

        const playerId = generateId('plr');
        addPlayerToRoom(room, {
          id: playerId,
          nickname: cleanNick,
          isHost: false,
          connected: true,
          score: 0,
          streak: 0,
          lastDelta: 0,
          hasAnsweredCurrent: false,
          lastAnswerCorrect: null,
          socketId: socket.id,
          ip: joinerIp ?? undefined,
        });

        currentRoomCode = room.code;
        currentPlayerId = playerId;
        socket.join(room.code);
        scheduleCleanupIfEmpty(room);

        if (room.players.size <= 40) {
          appendSystemChat(room, `${cleanNick} a rejoint la partie.`);
        }
        cb?.({ ok: true, code: room.code, playerId });
        const joinedState = buildRoomState(room, {
          full: true,
          forPlayerId: playerId,
          includeLobbyCounts: true,
        });
        const joinedPlayer = room.players.get(playerId);
        if (joinedPlayer && joinedState.myPlayer) {
          joinedPlayer.lastSentMeSnapshot = { ...joinedState.myPlayer };
        }
        emitToSocket(socket, 'room:state', joinedState);
        if (room.phase === 'LOBBY') {
          scheduleLobbyPresenceBroadcast(room);
        } else if (room.phase === 'QUESTION') {
          scheduleQuestionProgressBroadcast(room);
        }
        if (room.isTestRoom && room.phase === 'LOBBY') {
          scheduleTestAutoStart(room);
        }
      },
    );

    socket.on('room:updateSettings', (partial: Partial<RoomSettings> & { _seq?: number }) => {
      if (!currentRoomCode || !currentPlayerId) return;
      const room = rooms.get(currentRoomCode);
      if (!room || room.phase !== 'LOBBY') return;
      const player = room.players.get(currentPlayerId);
      if (!player?.isHost) return;

      if (typeof partial._seq === 'number' && Number.isFinite(partial._seq)) {
        const nextSeq = Math.trunc(partial._seq);
        if (nextSeq > (room.lastHostSettingsSeq ?? 0)) {
          room.lastHostSettingsSeq = nextSeq;
        }
      }

      if (typeof partial.questionCount === 'number') {
        room.settings.questionCount = Math.max(1, Math.min(100, Math.round(partial.questionCount)));
      }
      if (typeof partial.timePerQuestion === 'number') {
        room.settings.timePerQuestion = Math.max(5, Math.min(120, Math.round(partial.timePerQuestion)));
      }
      if (typeof partial.mediaTimeSec === 'number') {
        room.settings.mediaTimeSec = Math.max(5, Math.min(120, Math.round(partial.mediaTimeSec)));
      }
      if (typeof partial.orderTimeSec === 'number') {
        room.settings.orderTimeSec = Math.max(10, Math.min(180, Math.round(partial.orderTimeSec)));
      }
      if (typeof partial.speedBonus === 'boolean') {
        room.settings.speedBonus = partial.speedBonus;
      }
      if (partial.advanceMode === 'auto' || partial.advanceMode === 'manual') {
        room.settings.advanceMode = partial.advanceMode;
      }
      if (
        partial.freeTextTolerance === 'strict' ||
        partial.freeTextTolerance === 'normal' ||
        partial.freeTextTolerance === 'permissive'
      ) {
        room.settings.freeTextTolerance = partial.freeTextTolerance;
      }
      if (Array.isArray(partial.selectedCategories)) {
        const filteredCats = partial.selectedCategories.filter(
          (c) => typeof c === 'string' && c.trim().length > 0,
        );
        room.settings.selectedCategories =
          room.mode === 'streamer'
            ? filteredCats.filter((c) => !STREAMER_DISABLED_CATEGORIES.has(c))
            : filteredCats;
      }
      if (Array.isArray(partial.selectedDifficulties)) {
        const validSet = new Set<QuestionDifficulty>(ALL_DIFFICULTIES);
        room.settings.selectedDifficulties = Array.from(
          new Set(
            partial.selectedDifficulties.filter((d): d is QuestionDifficulty =>
              validSet.has(d as QuestionDifficulty),
            ),
          ),
        );
      }
      if (Array.isArray(partial.blindtestV2Genres)) {
        const validGenreSet = new Set(ALL_BLINDTEST_V2_GENRE_IDS);
        room.settings.blindtestV2Genres = Array.from(
          new Set(
            partial.blindtestV2Genres.filter(
              (g): g is string => typeof g === 'string' && validGenreSet.has(g),
            ),
          ),
        );
      }
      if (Array.isArray(partial.orderMusicGenres)) {
        const validGenreSet = new Set(ALL_BLINDTEST_V2_GENRE_IDS);
        room.settings.orderMusicGenres = Array.from(
          new Set(
            partial.orderMusicGenres.filter(
              (g): g is string => typeof g === 'string' && validGenreSet.has(g),
            ),
          ),
        );
      }
      if (
        partial.blindtestV2AnswerMode === 'mixed' ||
        partial.blindtestV2AnswerMode === 'qcm' ||
        partial.blindtestV2AnswerMode === 'free'
      ) {
        room.settings.blindtestV2AnswerMode = partial.blindtestV2AnswerMode;
      }
      if (
        partial.blindtestV2GuessTarget === 'mixed' ||
        partial.blindtestV2GuessTarget === 'title' ||
        partial.blindtestV2GuessTarget === 'artist'
      ) {
        room.settings.blindtestV2GuessTarget = partial.blindtestV2GuessTarget;
      }
      if (
        partial.orderMusicCriterion === 'mixed' ||
        partial.orderMusicCriterion === 'streams' ||
        partial.orderMusicCriterion === 'year'
      ) {
        room.settings.orderMusicCriterion = partial.orderMusicCriterion;
      }
      if (typeof partial.hideStreamerChoice === 'boolean') {
        room.settings.hideStreamerChoice = partial.hideStreamerChoice;
      }
      if (typeof partial.ravusMode === 'boolean') {
        room.settings.ravusMode = partial.ravusMode;
      }

      const affectsCounts =
        Array.isArray(partial.selectedCategories) ||
        Array.isArray(partial.selectedDifficulties) ||
        Array.isArray(partial.blindtestV2Genres) ||
        Array.isArray(partial.orderMusicGenres) ||
        typeof partial.ravusMode === 'boolean';

      broadcastSettingsUpdate(room, affectsCounts);
    });

    socket.on('room:kick', ({ targetPlayerId }: { targetPlayerId: string }) => {
      if (!currentRoomCode || !currentPlayerId) return;
      const room = rooms.get(currentRoomCode);
      if (!room || room.phase !== 'LOBBY') return;
      const host = room.players.get(currentPlayerId);
      if (!host?.isHost) return;
      if (targetPlayerId === currentPlayerId) return;

      const target = room.players.get(targetPlayerId);
      if (!target) return;

      if (target.disconnectTimer) clearTimeout(target.disconnectTimer);
      if (target.socketId) {
        const targetSocket = io.sockets.sockets.get(target.socketId);
        if (targetSocket) {
          targetSocket.emit('room:kicked', { reason: 'Vous avez été exclu du salon par l’hôte.' });
          targetSocket.leave(room.code);
        }
      }
      room.players.delete(targetPlayerId);
      room.leaderboardDirty = true;
      appendAdminChat(room, `${target.nickname} a été exclu du salon par l’hôte.`, {
        banner: false,
      });
      scheduleLobbyPresenceBroadcast(room, { forcePlayers: true });
    });

    socket.on(
      'room:importQuestions',
      (
        { questions, mode }: { questions: QuizQuestion[]; mode: 'merge' | 'replace' },
        cb?: (res: { ok: boolean; count?: number; error?: string }) => void,
      ) => {
        if (!currentRoomCode || !currentPlayerId) return;
        const room = rooms.get(currentRoomCode);
        if (!room || room.phase !== 'LOBBY') {
          cb?.({ ok: false, error: 'Import disponible uniquement dans le salon d’attente.' });
          return;
        }
        const player = room.players.get(currentPlayerId);
        if (!player?.isHost) {
          cb?.({ ok: false, error: 'Seul l’hôte peut importer des questions.' });
          return;
        }
        if (!Array.isArray(questions) || questions.length === 0) {
          cb?.({ ok: false, error: 'Aucune question valide à importer.' });
          return;
        }

        if (mode === 'replace') {
          room.customQuestions = questions;
          room.useCustomBankOnly = true;
        } else {
          room.customQuestions = [...questions, ...room.customQuestions];
          room.useCustomBankOnly = false;
        }

        // Auto-select any new custom categories if not already in selectedCategories
        const catSet = new Set(room.settings.selectedCategories);
        for (const q of questions) {
          catSet.add(q.category);
        }
        room.settings.selectedCategories = Array.from(catSet);

        room.cachedQuestionStatsKey = undefined;
        room.cachedAmbiguousKey = undefined;

        appendSystemChat(
          room,
          `${player.nickname} a importé ${questions.length} question${questions.length > 1 ? 's' : ''} (.json).`,
        );
        cb?.({ ok: true, count: questions.length });
        broadcastSettingsUpdate(room, true);
      },
    );

    socket.on(
      'room:addDeezerQuestions',
      (
        { questions }: { questions: QuizQuestion[] },
        cb?: (res: { ok: boolean; addedCount?: number; error?: string }) => void,
      ) => {
        if (!currentRoomCode || !currentPlayerId) return;
        const room = rooms.get(currentRoomCode);
        if (!room || room.phase !== 'LOBBY') {
          cb?.({ ok: false, error: 'Ajout disponible uniquement dans le salon d’attente.' });
          return;
        }
        const player = room.players.get(currentPlayerId);
        if (!player?.isHost) {
          cb?.({ ok: false, error: 'Seul l’hôte peut ajouter des extraits Deezer.' });
          return;
        }
        if (!Array.isArray(questions) || questions.length === 0) {
          cb?.({ ok: false, error: 'Aucun extrait valide à ajouter.' });
          return;
        }

        const existingMediaUrls = new Set(
          room.customQuestions
            .map((q) => q.mediaUrl?.trim())
            .filter((u): u is string => Boolean(u)),
        );

        const sanitized: QuizQuestion[] = [];
        for (const raw of questions.slice(0, 30)) {
          if (!raw || typeof raw !== 'object') continue;
          const prompt = typeof raw.prompt === 'string' ? raw.prompt.trim().slice(0, 500) : '';
          const mediaUrl = typeof raw.mediaUrl === 'string' ? raw.mediaUrl.trim() : '';
          if (!prompt || !mediaUrl.startsWith('/api/deezer/preview/')) continue;
          if (existingMediaUrls.has(mediaUrl)) continue;

          const answerMode = raw.answerMode === 'qcm' ? 'qcm' : 'free';
          const difficulty =
            raw.difficulty === 'facile' || raw.difficulty === 'difficile' ? raw.difficulty : 'moyen';

          if (answerMode === 'qcm') {
            const options = Array.isArray(raw.options)
              ? raw.options.map((o) => String(o || '').trim()).filter(Boolean).slice(0, 4)
              : [];
            if (options.length < 2) continue;
            const correctIndex = Math.max(
              0,
              Math.min(options.length - 1, Math.trunc(Number(raw.correctIndex ?? 0))),
            );
            sanitized.push({
              id: generateId('dz'),
              theme: 'Divertissement',
              category: 'Blindtest V2 (Bêta)',
              difficulty,
              prompt,
              answerMode: 'qcm',
              mediaType: 'audio',
              mediaUrl,
              options,
              correctIndex,
              correctAnswerDisplay: options[correctIndex],
              explanation: typeof raw.explanation === 'string' ? raw.explanation.trim().slice(0, 600) : undefined,
              explanationMediaType: raw.explanationMediaUrl ? 'image' : 'none',
              explanationMediaUrl:
                typeof raw.explanationMediaUrl === 'string' ? raw.explanationMediaUrl.trim() : undefined,
              author: player.nickname,
            });
          } else {
            const accepted = Array.isArray(raw.acceptedAnswers)
              ? raw.acceptedAnswers.map((a) => String(a || '').trim()).filter(Boolean)
              : [];
            const display =
              typeof raw.correctAnswerDisplay === 'string' && raw.correctAnswerDisplay.trim()
                ? raw.correctAnswerDisplay.trim()
                : accepted[0] || '';
            if (!display) continue;
            if (!accepted.includes(display)) accepted.unshift(display);
            sanitized.push({
              id: generateId('dz'),
              theme: 'Divertissement',
              category: 'Blindtest V2 (Bêta)',
              difficulty,
              prompt,
              answerMode: 'free',
              mediaType: 'audio',
              mediaUrl,
              acceptedAnswers: accepted,
              correctAnswerDisplay: display,
              explanation: typeof raw.explanation === 'string' ? raw.explanation.trim().slice(0, 600) : undefined,
              explanationMediaType: raw.explanationMediaUrl ? 'image' : 'none',
              explanationMediaUrl:
                typeof raw.explanationMediaUrl === 'string' ? raw.explanationMediaUrl.trim() : undefined,
              author: player.nickname,
            });
          }
          existingMediaUrls.add(mediaUrl);
        }

        if (sanitized.length === 0) {
          cb?.({ ok: false, error: 'Cet extrait est déjà dans votre partie ou est invalide.' });
          return;
        }

        room.customQuestions = [...sanitized, ...room.customQuestions];
        const catSet = new Set(room.settings.selectedCategories);
        catSet.add('Blindtest V2 (Bêta)');
        room.settings.selectedCategories = Array.from(catSet);

        room.cachedQuestionStatsKey = undefined;
        room.cachedAmbiguousKey = undefined;

        appendSystemChat(
          room,
          `${player.nickname} a ajouté ${sanitized.length} extrait${sanitized.length > 1 ? 's' : ''} Deezer dans Blindtest V2 (Bêta).`,
        );
        cb?.({ ok: true, addedCount: sanitized.length });
        broadcastSettingsUpdate(room, true);
      },
    );

    socket.on('room:resetQuestions', () => {
      if (!currentRoomCode || !currentPlayerId) return;
      const room = rooms.get(currentRoomCode);
      if (!room || room.phase !== 'LOBBY') return;
      const player = room.players.get(currentPlayerId);
      if (!player?.isHost) return;

      room.customQuestions = [];
      room.useCustomBankOnly = false;
      room.cachedQuestionStatsKey = undefined;
      room.cachedAmbiguousKey = undefined;
      appendSystemChat(room, 'Banque de questions réinitialisée sur les questions prototypes.');
      broadcastSettingsUpdate(room, true);
    });

    socket.on('chat:send', ({ text }: { text: string }) => {
      if (!currentRoomCode || !currentPlayerId) return;
      const room = rooms.get(currentRoomCode);
      if (!room) return;
      const player = room.players.get(currentPlayerId);
      if (!player) return;

      const now = Date.now();
      const chatCooldownMs =
        room.players.size >= 200
          ? 3500
          : room.players.size >= 100
            ? 2200
            : room.players.size > 25
              ? 900
              : 0;
      if (!player.isHost && chatCooldownMs > 0 && now - lastChatAt < chatCooldownMs) {
        return;
      }
      lastChatAt = now;

      const clean = sanitizeUserText(text, 280);
      if (!clean) return;

      if (room.chatLocked) {
        emitToSocket(socket, 'chat:message', {
          id: generateId('lock'),
          playerId: 'system',
          nickname: 'Modération',
          isHost: false,
          text: 'Le chat est temporairement verrouillé par un administrateur.',
          timestamp: now,
          system: true,
        });
        return;
      }

      if (!checkModeration(clean).allowed) {
        emitToSocket(socket, 'chat:message', {
          id: generateId('mod'),
          playerId: 'system',
          nickname: 'Modération',
          isHost: false,
          text: 'Message bloqué : merci de rester respectueux dans le chat.',
          timestamp: now,
          system: true,
        });
        return;
      }

      const msg: ChatMessage = {
        id: generateId('msg'),
        playerId: player.id,
        nickname: player.nickname,
        isHost: player.isHost,
        text: clean,
        timestamp: now,
      };
      if (room.players.size >= 15) {
        enqueueBatchedChat(room, msg, 100, 100);
      } else {
        room.chat.push(msg);
        if (room.chat.length > 100) room.chat.shift();
        emitToRoom(room.code, 'chat:message', msg);
      }
    });

    socket.on('game:start', async (cb?: (res: { ok: boolean; error?: string }) => void) => {
      if (!currentRoomCode || !currentPlayerId) return;
      const room = rooms.get(currentRoomCode);
      if (!room || room.phase !== 'LOBBY') {
        cb?.({ ok: false, error: 'La partie a déjà démarré.' });
        return;
      }
      if (room.isStarting) {
        cb?.({ ok: false, error: 'Lancement de la partie déjà en cours...' });
        return;
      }
      const player = room.players.get(currentPlayerId);
      if (!player?.isHost) {
        cb?.({ ok: false, error: 'Seul l’hôte peut lancer la partie.' });
        return;
      }

      room.isStarting = true;
      const launchStart = Date.now();
      try {
        if (room.settings.ravusMode) {
          let ravusTimer: ReturnType<typeof setTimeout> | null = null;
          await Promise.race([
            ravusWriteQueue,
            new Promise<void>((resolve) => {
              ravusTimer = setTimeout(resolve, 500);
            }),
          ]);
          if (ravusTimer) clearTimeout(ravusTimer);
        }
        await prepareSessionBlindtestForRoom(room);
        if (room.phase !== 'LOBBY') {
          cb?.({ ok: false, error: 'La partie a déjà démarré.' });
          return;
        }

        const pool = getRoomQuestionPool(room);
        const filtered = filterQuestionsBySettings(pool, room.settings);

        if (filtered.length === 0) {
          const onlyBt =
            room.settings.selectedCategories.length === 1 &&
            room.settings.selectedCategories[0] === 'Blindtest V2 (Bêta)';
          const noGenres = (room.settings.blindtestV2Genres ?? ALL_BLINDTEST_V2_GENRE_IDS).length === 0;
          const onlyOrderMusic =
            room.settings.selectedCategories.length === 1 &&
            room.settings.selectedCategories[0] === ORDER_MUSIC_CATEGORY;
          const noOrderGenres =
            (room.settings.orderMusicGenres ?? ALL_BLINDTEST_V2_GENRE_IDS).length === 0;
          cb?.({
            ok: false,
            error:
              onlyBt && noGenres
                ? 'Sélectionnez au moins un genre musical dans Blindtest V2 (Bêta).'
                : onlyOrderMusic && noOrderGenres
                  ? "Sélectionnez au moins un genre musical dans Range dans l'ordre (Musique)."
                  : 'Sélectionnez au moins une catégorie et une difficulté contenant des questions.',
          });
          return;
        }

        const deck = buildBalancedDeck(filtered, room.settings.questionCount);
        room.deck = deck;
        room.usedQuestionIds = new Set(deck.map((q) => q.id));

        for (const p of room.players.values()) {
          p.score = 0;
          p.streak = 0;
          p.lastDelta = 0;
          p.lastAnswerCorrect = null;
        }
        room.leaderboardDirty = true;

        const elapsed = Date.now() - launchStart;
        if (elapsed > 1000) {
          console.warn(`[game:start] slow launch (${elapsed}ms) room=${room.code}`);
        }
        cb?.({ ok: true });
        startCountdown(room);
      } catch (err) {
        console.error('[game:start] error:', err);
        cb?.({ ok: false, error: 'Impossible de préparer les extraits musicaux Deezer.' });
      } finally {
        room.isStarting = false;
      }
    });

    socket.on(
      'game:updateDraft',
      ({ questionId, text }: { questionId?: string; text?: string }) => {
        if (!currentRoomCode || !currentPlayerId) return;
        const room = rooms.get(currentRoomCode);
        if (!room || room.phase !== 'QUESTION') return;
        const player = room.players.get(currentPlayerId);
        if (!player || room.submissions.has(player.id)) return;
        const question = room.deck[room.currentQuestionIndex];
        if (!question || question.answerMode !== 'free' || question.id !== questionId) return;

        const clean = typeof text === 'string' ? text.slice(0, 140) : '';
        if (!clean.trim()) {
          player.pendingFreeDraft = undefined;
        } else {
          player.pendingFreeDraft = { questionId: question.id, text: clean };
        }
      },
    );

    socket.on(
      'game:updateOrderDraft',
      ({ questionId, orderedIds }: { questionId?: string; orderedIds?: string[] }) => {
        if (!currentRoomCode || !currentPlayerId) return;
        const room = rooms.get(currentRoomCode);
        if (!room || room.phase !== 'QUESTION') return;
        const player = room.players.get(currentPlayerId);
        if (!player || room.submissions.has(player.id)) return;
        const question = room.deck[room.currentQuestionIndex];
        if (!question || question.answerMode !== 'order' || question.id !== questionId) return;
        if (!Array.isArray(orderedIds) || orderedIds.length !== (question.correctOrderIds?.length ?? 0)) {
          return;
        }

        const expectedSet = new Set(question.correctOrderIds ?? []);
        const cleanIds = orderedIds.filter((id): id is string => typeof id === 'string');
        if (cleanIds.length !== expectedSet.size || new Set(cleanIds).size !== expectedSet.size) {
          return;
        }
        if (!cleanIds.every((id) => expectedSet.has(id))) return;

        player.pendingOrderDraft = { questionId: question.id, orderedIds: cleanIds };
      },
    );

    socket.on(
      'game:updateMapDraft',
      ({
        questionId,
        mapPin,
      }: {
        questionId?: string;
        mapPin?: { lat?: number; lng?: number } | null;
      }) => {
        if (!currentRoomCode || !currentPlayerId) return;
        const room = rooms.get(currentRoomCode);
        if (!room || room.phase !== 'QUESTION') return;
        const player = room.players.get(currentPlayerId);
        if (!player || room.submissions.has(player.id)) return;
        const question = room.deck[room.currentQuestionIndex];
        if (!question || question.answerMode !== 'map' || question.id !== questionId) return;

        if (!mapPin) {
          player.pendingMapDraft = undefined;
          return;
        }
        const lat = typeof mapPin.lat === 'number' ? mapPin.lat : Number.NaN;
        const lng = typeof mapPin.lng === 'number' ? mapPin.lng : Number.NaN;
        if (
          !Number.isFinite(lat) ||
          !Number.isFinite(lng) ||
          lat < -90 ||
          lat > 90 ||
          lng < -180 ||
          lng > 180
        ) {
          return;
        }
        const roundedLat = Math.round(lat * 1000) / 1000;
        const roundedLng = Math.round(lng * 1000) / 1000;
        if (isFranceMapQuestion(question) && !isPointInsideFrance(roundedLat, roundedLng)) {
          return;
        }
        player.pendingMapDraft = {
          questionId: question.id,
          lat: roundedLat,
          lng: roundedLng,
        };
      },
    );

    socket.on(
      'game:revealFutHint',
      (
        payload: { questionId?: string; key?: string },
        ack?: (res: FutHintRevealAck) => void,
      ) => {
        const respond = (res: FutHintRevealAck) => {
          if (typeof ack === 'function') ack(res);
        };
        if (!currentRoomCode || !currentPlayerId) return respond({ ok: false });
        const room = rooms.get(currentRoomCode);
        if (!room || room.phase !== 'QUESTION') return respond({ ok: false });
        const player = room.players.get(currentPlayerId);
        if (!player || room.submissions.has(player.id)) return respond({ ok: false });
        const question = room.deck[room.currentQuestionIndex];
        if (
          !question ||
          !question.futPlayerId ||
          question.id !== payload?.questionId ||
          !isValidFutRevealKey(payload?.key)
        ) {
          return respond({ ok: false });
        }
        const futPlayer = getFutPlayerById(question.futPlayerId);
        if (!futPlayer) return respond({ ok: false });

        if (!player.futRevealed || player.futRevealed.questionId !== question.id) {
          player.futRevealed = { questionId: question.id, keys: [] };
        }
        if (!player.futRevealed.keys.includes(payload.key)) {
          player.futRevealed.keys.push(payload.key);
        }
        // Revealing the club automatically unlocks its league (no double-charging if league was already revealed).
        if (payload.key === 'club' && !player.futRevealed.keys.includes('league')) {
          player.futRevealed.keys.push('league');
        }
        const revealedCount = player.futRevealed.keys.length;
        const totalPenalty = computeFutTotalPenalty(player.futRevealed.keys);
        const basePoints = getFutBasePointsForDifficulty(question.difficulty);
        const remainingBasePoints = computeFutBasePointsAfterPenalty(basePoints, totalPenalty);
        const penalty = Math.max(0, basePoints - remainingBasePoints);

        respond({
          ok: true,
          key: payload.key,
          value: getFutHintValue(futPlayer, payload.key),
          clubLogoUrl: payload.key === 'club' ? futPlayer.clubLogoUrl : undefined,
          leagueValue: payload.key === 'club' ? futPlayer.league : undefined,
          revealedCount,
          penalty,
          remainingBasePoints,
        });
      },
    );

    socket.on(
      'game:revealMovieFrame',
      (
        payload: { questionId?: string; targetCount?: number },
        ack?: (res: MovieFrameRevealAck) => void,
      ) => {
        const respond = (res: MovieFrameRevealAck) => {
          if (typeof ack === 'function') ack(res);
        };
        if (!currentRoomCode || !currentPlayerId) return respond({ ok: false });
        const room = rooms.get(currentRoomCode);
        if (!room || room.phase !== 'QUESTION') return respond({ ok: false });
        const player = room.players.get(currentPlayerId);
        if (!player || room.submissions.has(player.id)) return respond({ ok: false });
        const question = room.deck[room.currentQuestionIndex];
        if (
          !question ||
          !question.movieFrameId ||
          question.id !== payload?.questionId ||
          !getMovieFrameEntryById(question.movieFrameId)
        ) {
          return respond({ ok: false });
        }

        const currentCount = getMovieFramesUsedForPlayer(player, question);
        const requested =
          typeof payload?.targetCount === 'number' && Number.isFinite(payload.targetCount)
            ? Math.floor(payload.targetCount)
            : currentCount + 1;
        const nextCount = Math.max(currentCount, Math.min(MOVIE_FRAME_COUNT, requested));
        player.movieFrameRevealed = { questionId: question.id, revealedCount: nextCount };

        const penalty = getMovieFrameCumulativePenalty(nextCount);
        const basePoints = getDifficultyBasePoints(question.difficulty);
        const remainingBasePoints = computeMovieFrameBasePoints(basePoints, nextCount);

        respond({
          ok: true,
          revealedCount: nextCount,
          penalty,
          remainingBasePoints,
        });
      },
    );

    socket.on(
      'game:submitAnswer',
      ({
        optionIndex,
        freeText,
        orderedIds,
        mapPin,
      }: {
        optionIndex?: number;
        freeText?: string;
        orderedIds?: string[];
        mapPin?: { lat?: number; lng?: number };
      }) => {
        if (!currentRoomCode || !currentPlayerId) return;
        const room = rooms.get(currentRoomCode);
        if (!room || room.phase !== 'QUESTION') return;
        const player = room.players.get(currentPlayerId);
        if (!player || room.submissions.has(player.id)) return;

        const question = room.deck[room.currentQuestionIndex];
        if (!question) return;

        const now = Date.now();
        const totalMs = Math.max(1000, (room.questionEndsAt ?? now) - (room.questionStartedAt ?? now));
        const remainingMs = Math.max(0, (room.questionEndsAt ?? now) - now);
        const speedRatio = remainingMs / totalMs;

        if (question.answerMode === 'order') {
          const evaluated = evaluateOrderSubmission(
            question,
            orderedIds,
            room.settings.speedBonus,
            speedRatio,
          );
          if (!evaluated) return;

          player.pendingFreeDraft = undefined;
          player.pendingOrderDraft = undefined;
          player.pendingMapDraft = undefined;
          room.submissions.set(player.id, {
            orderedIds: evaluated.normalizedOrderedIds,
            orderCorrectCount: evaluated.correctCount,
            orderTotalCount: evaluated.totalCount,
            submittedAt: now,
            isCorrect: evaluated.isCorrect,
            pointsEarned: evaluated.pointsEarned,
            answerText: evaluated.answerText,
          });
        } else if (question.answerMode === 'map') {
          const rawLat = mapPin && typeof mapPin.lat === 'number' ? mapPin.lat : Number.NaN;
          const rawLng = mapPin && typeof mapPin.lng === 'number' ? mapPin.lng : Number.NaN;
          if (
            !Number.isFinite(rawLat) ||
            !Number.isFinite(rawLng) ||
            rawLat < -90 ||
            rawLat > 90 ||
            rawLng < -180 ||
            rawLng > 180
          ) {
            return;
          }
          const lat = Math.round(rawLat * 1000) / 1000;
          const lng = Math.round(rawLng * 1000) / 1000;
          if (isFranceMapQuestion(question)) {
            if (!isPointInsideFrance(lat, lng)) {
              return;
            }
            const scored = evaluateFranceCitySubmission(
              question,
              lat,
              lng,
              room.settings.speedBonus,
              speedRatio,
            );
            player.pendingFreeDraft = undefined;
            player.pendingOrderDraft = undefined;
            player.pendingMapDraft = undefined;
            room.submissions.set(player.id, {
              mapPin: { lat, lng },
              mapDistanceKm: scored.distanceKm,
              mapInRadius: scored.inRadius,
              mapDeptMatched: scored.deptMatched,
              submittedAt: now,
              isCorrect: scored.isCorrect,
              pointsEarned: scored.pointsEarned,
              answerText: scored.answerText,
            });
          } else {
            const isCorrect = isPointInsideCountry(question.mapTargetCountryId, lat, lng);
            const pointsEarned = computeAnswerPoints(
              isCorrect,
              room.settings.speedBonus,
              speedRatio,
              question.difficulty,
            );
            player.pendingFreeDraft = undefined;
            player.pendingOrderDraft = undefined;
            player.pendingMapDraft = undefined;
            room.submissions.set(player.id, {
              mapPin: { lat, lng },
              submittedAt: now,
              isCorrect,
              pointsEarned,
              answerText: isCorrect ? 'Dans les frontières' : 'Hors frontières',
            });
          }
        } else {
          let isCorrect = false;
          let answerText = '';

          if (question.answerMode === 'qcm' && typeof optionIndex === 'number') {
            answerText = question.options?.[optionIndex] ?? `Option ${optionIndex + 1}`;
            isCorrect = optionIndex === question.correctIndex;
          } else if (question.answerMode === 'free' && typeof freeText === 'string') {
            const rawText = freeText.trim().slice(0, 140) || '—';
            if (question.guessScoreId) {
              const scored = evaluateExactScoreSubmission(question.guessScoreId, rawText);
              answerText = scored.formattedAnswer;
              isCorrect = scored.isCorrect;
            } else {
              answerText = rawText;
              isCorrect = isFreeAnswerMatch(
                answerText,
                question.acceptedAnswers ?? [],
                {
                  tolerance: room.settings.freeTextTolerance,
                  ambiguousWords: getRoomAmbiguousWords(room),
                  disableTypoTolerance: question.disableTypoTolerance,
                },
              );
            }
          } else {
            return;
          }

          player.pendingFreeDraft = undefined;
          player.pendingOrderDraft = undefined;
          player.pendingMapDraft = undefined;
          const movieFramesUsed = question.movieFrameId
            ? getMovieFramesUsedForPlayer(player, question)
            : undefined;
          const pointsEarned = computeAnswerPoints(
            isCorrect,
            room.settings.speedBonus,
            speedRatio,
            question.difficulty,
            question.movieFrameId
              ? getMovieFramePenaltyForPlayer(player, question)
              : getFutPenaltyForPlayer(player, question),
          );

          room.submissions.set(player.id, {
            optionIndex,
            freeText,
            submittedAt: now,
            isCorrect,
            pointsEarned,
            answerText,
            ...(movieFramesUsed !== undefined ? { movieFramesUsed } : {}),
          });
        }

        if (player.lastSentMeSnapshot) {
          player.lastSentMeSnapshot.hasAnsweredCurrent = true;
        }
        emitToSocket(socket, 'player:answered', { questionIndex: room.currentQuestionIndex });
        scheduleQuestionProgressBroadcast(room);

        // In Streamer mode, Twitch chat viewers keep answering until timer ends or host closes round
        if (room.mode === 'streamer') {
          return;
        }

        // If all connected humans have answered and there are pending bots,
        // let remaining bots answer promptly so the player doesn't wait idly.
        let allHumansAnswered = true;
        let allConnectedAnswered = true;
        let pendingBots: InternalPlayer[] | null = null;
        for (const p of room.players.values()) {
          if (!p.connected) continue;
          if (!room.submissions.has(p.id)) {
            allConnectedAnswered = false;
            if (p.isBot) {
              if (!pendingBots) pendingBots = [];
              pendingBots.push(p);
            } else {
              allHumansAnswered = false;
              break;
            }
          }
        }

        if (allHumansAnswered && pendingBots && pendingBots.length > 0) {
          clearBotTimers(room);
          const wrapTimer = setTimeout(() => {
            submitBotAnswersBatch(room, pendingBots!, question, totalMs);
          }, 550);
          room.botTimers.push(wrapTimer);
          return;
        }

        // If all connected players have answered, wrap up the round cleanly
        if (allConnectedAnswered) {
          clearRoomTimers(room);
          room.questionTimer = setTimeout(() => {
            finishQuestion(room);
          }, 450);
        }
      },
    );

    socket.on('game:closeQuestion', () => {
      if (!currentRoomCode || !currentPlayerId) return;
      const room = rooms.get(currentRoomCode);
      if (!room || room.phase !== 'QUESTION') return;
      const player = room.players.get(currentPlayerId);
      if (!player?.isHost) return;
      finishQuestion(room);
    });

    socket.on('game:skipQuestion', (cb?: (res: { ok: boolean; error?: string }) => void) => {
      if (!currentRoomCode || !currentPlayerId) return;
      const room = rooms.get(currentRoomCode);
      if (!room || room.phase !== 'QUESTION') {
        cb?.({ ok: false, error: 'Impossible de passer cette question actuellement.' });
        return;
      }
      const player = room.players.get(currentPlayerId);
      if (!player?.isHost) {
        cb?.({ ok: false, error: 'Seul l’hôte peut passer une question.' });
        return;
      }

      const skipped = room.deck[room.currentQuestionIndex];
      if (!skipped) {
        cb?.({ ok: false, error: 'Aucune question active.' });
        return;
      }

      room.usedQuestionIds.add(skipped.id);
      const replacement = pickReplacementQuestion(room, skipped);
      if (!replacement) {
        appendSystemChat(
          room,
          'Impossible de passer : aucune autre question disponible dans les filtres actuels.',
        );
        cb?.({ ok: false, error: 'Aucune autre question disponible.' });
        return;
      }

      room.deck[room.currentQuestionIndex] = replacement;
      room.usedQuestionIds.add(replacement.id);
      appendSystemChat(room, 'L’hôte a remplacé cette question par une nouvelle.');
      cb?.({ ok: true });
      startQuestion(room, room.currentQuestionIndex);
    });

    socket.on(
      'game:overrideAnswer',
      ({ targetPlayerId, isCorrect }: { targetPlayerId: string; isCorrect: boolean }) => {
        if (!currentRoomCode || !currentPlayerId) return;
        const room = rooms.get(currentRoomCode);
        if (!room || room.phase !== 'REVEAL' || !room.reveal) return;
        const host = room.players.get(currentPlayerId);
        if (!host?.isHost) return;

        const target = room.players.get(targetPlayerId);
        const allResults = room.fullRevealResults ?? room.reveal.playerResults;
        const resultItem = allResults.find((r) => r.playerId === targetPlayerId);
        if (!target || !resultItem) return;
        if (resultItem.isCorrect === isCorrect) return;

        if (isCorrect) {
          target.streak += 1;
          const sub = room.submissions.get(targetPlayerId);
          const startedAt = room.questionStartedAt ?? Date.now();
          const totalMs = Math.max(1000, (room.questionEndsAt ?? startedAt) - startedAt);
          const speedRatio = sub
            ? Math.max(
                0,
                Math.min(1, ((room.questionEndsAt ?? sub.submittedAt) - sub.submittedAt) / totalMs),
              )
            : 0;
          const currentQ = room.deck[room.currentQuestionIndex];
          const awarded =
            computeAnswerPoints(true, room.settings.speedBonus, speedRatio, currentQ?.difficulty) +
            computeStreakBonus(target.streak);
          target.score += awarded;
          target.lastDelta = awarded;
          target.lastAnswerCorrect = true;
          resultItem.isCorrect = true;
          resultItem.pointsEarned = awarded;
          resultItem.totalScore = target.score;
          resultItem.streak = target.streak;
        } else {
          target.score = Math.max(0, target.score - resultItem.pointsEarned);
          target.streak = 0;
          target.lastDelta = 0;
          target.lastAnswerCorrect = false;
          resultItem.isCorrect = false;
          resultItem.pointsEarned = 0;
          resultItem.totalScore = target.score;
          resultItem.streak = 0;
        }

        allResults.sort(compareRoundResults);
        room.reveal.playerResults = allResults.slice(0, 15);
        room.reveal.correctResultsCount = allResults.reduce(
          (acc, r) => (r.isCorrect ? acc + 1 : acc),
          0,
        );
        room.reveal.fastestResponder = computeFastestResponder(allResults);
        room.leaderboardDirty = true;
        const sortedAll = getSortedRoomPlayers(room);
        const playersDelta = computePlayersDelta(
          room,
          getTargetPreviewPlayers(room, sortedAll),
        );
        broadcastDelta(room, (prevRev, rev) => ({
          rev,
          prevRev,
          serverTime: Date.now(),
          revealPatch: {
            questionId: room.reveal!.questionId,
            playerResults: room.reveal!.playerResults,
            correctResultsCount: room.reveal!.correctResultsCount,
            fastestResponder: room.reveal!.fastestResponder,
          },
          ...(playersDelta ? { playersDelta } : {}),
        }));
        if (target.connected && target.socketId) {
          const targetSock = io.sockets.sockets.get(target.socketId);
          if (targetSock) {
            const idx = sortedAll.indexOf(target);
            const compactMe = toCompactPlayerInfo(
              target,
              idx >= 0 ? idx + 1 : 1,
              room.submissions.has(target.id),
            );
            const mePatch = target.lastSentMeSnapshot
              ? diffPlayerInfo(target.lastSentMeSnapshot, compactMe)
              : null;
            target.lastSentMeSnapshot = { ...compactMe };
            emitToSocket(targetSock, 'player:me', {
              ...(mePatch ? { mePatch } : { me: compactMe }),
              revealResult: resultItem,
            });
          }
        }
      },
    );

    socket.on('game:next', () => {
      if (!currentRoomCode || !currentPlayerId) return;
      const room = rooms.get(currentRoomCode);
      if (!room || room.phase !== 'REVEAL') return;
      const player = room.players.get(currentPlayerId);
      if (!player?.isHost) return;

      startQuestion(room, room.currentQuestionIndex + 1);
    });

    socket.on('game:playAgain', () => {
      if (!currentRoomCode || !currentPlayerId) return;
      const room = rooms.get(currentRoomCode);
      if (!room) return;
      const player = room.players.get(currentPlayerId);
      if (!player?.isHost) return;

      persistGameHistory(room);
      room.autoRavusEligible = false;
      room.autoRavusQuestionIds = [];
      clearRoomTimers(room);
      room.phase = 'LOBBY';
      room.deck = [];
      room.sessionBlindtestQuestions = undefined;
      room.sessionBlindtestVersion = (room.sessionBlindtestVersion ?? 0) + 1;
      room.usedQuestionIds.clear();
      room.cachedAmbiguousKey = undefined;
      room.cachedQuestionStatsKey = undefined;
      room.currentQuestionIndex = 0;
      room.countdownEndsAt = null;
      room.questionStartedAt = null;
      room.questionEndsAt = null;
      room.submissions.clear();
      room.reveal = null;
      room.fullRevealResults = undefined;
      room.lastProgressCounts = undefined;

      for (const [pid, p] of room.players) {
        if (room.mode === 'streamer') {
          // Twitch viewers are re-added automatically on !join or when answering in the new game
          if (!p.isHost && p.isTwitchViewer) {
            if (p.disconnectTimer) clearTimeout(p.disconnectTimer);
            room.players.delete(pid);
            continue;
          }
        } else if (!p.isHost && !p.connected && !p.isBot) {
          if (p.disconnectTimer) clearTimeout(p.disconnectTimer);
          room.players.delete(pid);
          continue;
        }
        p.score = 0;
        p.streak = 0;
        p.lastDelta = 0;
        p.lastAnswerCorrect = null;
        if (p.lastSentMeSnapshot) {
          p.lastSentMeSnapshot.score = 0;
          p.lastSentMeSnapshot.streak = 0;
          p.lastSentMeSnapshot.lastDelta = 0;
          p.lastSentMeSnapshot.hasAnsweredCurrent = false;
          p.lastSentMeSnapshot.lastAnswerCorrect = null;
        }
      }
      if (room.mode === 'streamer' && room.avatarBatchQueue) {
        room.avatarBatchQueue.clear();
        if (room.avatarBatchTimer) {
          clearTimeout(room.avatarBatchTimer);
          room.avatarBatchTimer = undefined;
        }
      }
      room.leaderboardDirty = true;

      appendSystemChat(room, 'Nouvelle partie prête dans le salon.');
      if (room.mode === 'streamer' && room.isTwitchTestSim) {
        startSimulatedTwitchLobbyChat(room);
      }
      const sortedAll = getSortedRoomPlayers(room);
      const connectedPlayersCount = sortedAll.filter((p) => p.connected).length;
      const playersDelta = computePlayersDelta(
        room,
        getTargetPreviewPlayers(room, sortedAll),
        { resetAll: true },
      );
      broadcastDelta(room, (prevRev, rev) => ({
        rev,
        prevRev,
        serverTime: Date.now(),
        phase: 'LOBBY',
        currentQuestionIndex: 0,
        totalQuestions: 0,
        countdownEndsAt: null,
        questionStartedAt: null,
        questionEndsAt: null,
        currentQuestion: null,
        reveal: null,
        answeredPlayersCount: 0,
        totalPlayersCount: sortedAll.length,
        connectedPlayersCount,
        playersReset: true,
        ...(playersDelta ? { playersDelta } : {}),
      }));
      emitPersonalStateToRoom(room);
    });

    socket.on('room:leave', () => {
      if (!currentRoomCode || !currentPlayerId) return;
      const room = rooms.get(currentRoomCode);
      if (!room) return;
      const player = room.players.get(currentPlayerId);
      if (player) {
        if (player.disconnectTimer) clearTimeout(player.disconnectTimer);
        if (room.mode === 'streamer' && player.isHost) {
          persistGameHistory(room);
          room.players.delete(currentPlayerId);
          clearRoomTimers(room);
          clearRoomNetworkTimers(room);
          room.twitchClient?.close();
          rooms.delete(room.code);
          pushAdminEvent('room', 'Salon streamer fermé', undefined, room.code);
          scheduleAdminRoomsBroadcast(true);
        } else {
          room.players.delete(currentPlayerId);
          room.leaderboardDirty = true;
          if (room.players.size <= 40) {
            appendSystemChat(room, `${player.nickname} a quitté la partie.`);
          }
          promoteNextHostIfNeeded(room);
          scheduleCleanupIfEmpty(room);
          if (room.phase === 'LOBBY') {
            scheduleLobbyPresenceBroadcast(room);
          } else if (room.phase === 'QUESTION') {
            scheduleQuestionProgressBroadcast(room);
          } else {
            scheduleAdminRoomsBroadcast();
          }
        }
      }
      socket.leave(currentRoomCode);
      currentRoomCode = null;
      currentPlayerId = null;
    });

    socket.on('disconnect', () => {
      if (!currentRoomCode || !currentPlayerId) return;
      const room = rooms.get(currentRoomCode);
      if (!room) return;
      const player = room.players.get(currentPlayerId);
      if (!player) return;

      player.connected = false;
      player.socketId = null;

      // Give 20s grace period for page reloads / momentary drops before promoting host
      if (player.disconnectTimer) clearTimeout(player.disconnectTimer);
      if (player.isHost) {
        player.disconnectTimer = setTimeout(() => {
          if (!player.connected) {
            promoteNextHostIfNeeded(room);
          }
        }, 20000);
      } else if (room.phase === 'LOBBY' || room.phase === 'FINISHED') {
        // Remove disconnected non-host players after 45s outside active rounds
        player.disconnectTimer = setTimeout(() => {
          if (
            !player.connected &&
            rooms.has(room.code) &&
            (room.phase === 'LOBBY' || room.phase === 'FINISHED')
          ) {
            room.players.delete(player.id);
            room.leaderboardDirty = true;
            scheduleCleanupIfEmpty(room);
            if (room.phase === 'LOBBY') {
              scheduleLobbyPresenceBroadcast(room);
            } else {
              scheduleAdminRoomsBroadcast();
            }
          }
        }, 45000);
      }

      scheduleCleanupIfEmpty(room);
      if (room.phase === 'LOBBY') {
        scheduleLobbyPresenceBroadcast(room);
      } else if (room.phase === 'QUESTION') {
        scheduleQuestionProgressBroadcast(room);
      } else {
        scheduleAdminRoomsBroadcast();
      }
    });
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache, must-revalidate');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`) && !filePath.includes(`${path.sep}aistudio${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else {
            res.setHeader('Cache-Control', 'public, max-age=604800');
          }
        },
      }),
    );
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        next();
        return;
      }
      if (req.path.startsWith('/api/') || req.path.startsWith('/socket.io/')) {
        next();
        return;
      }
      res.setHeader('Cache-Control', 'no-cache, must-revalidate');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Le Quiz server listening on http://localhost:${PORT}`);
  });

  void warmBlindtestV2Cache(handleDeezerWarmupDone);
  initMovieFramesR2Sync();
  initLanguageAudioR2Sync();
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
