import type {
  AdvanceMode,
  AnswerMode,
  FreeTextTolerance,
  GameHistoryRecord,
  IpBanRecord,
  KickedPlayerRecord,
  MediaType,
  OrderItemKind,
  QuestionDifficulty,
  QuizQuestion,
  QuizReportRecord,
  RoomMode,
  RoomPhase,
} from '../../shared/types.ts';

export type AdminTab = 'overview' | 'live' | 'questions' | 'categories' | 'history' | 'reports';

export type AdminSocketStatus = 'connecting' | 'connected' | 'reconnecting' | 'disconnected';

export interface AdminAuthStatus {
  secretConfigured: boolean;
  needsSetup: boolean;
  authenticated: boolean;
}

export interface AdminTopPlayer {
  id: string;
  nickname: string;
  score: number;
  streak: number;
  rank: number;
  isBot: boolean;
  isTwitchViewer: boolean;
  connected: boolean;
}

export interface AdminRoomSummary {
  code: string;
  mode: RoomMode;
  streamerChannel?: string;
  twitchConnected: boolean;
  twitchStreamLive: boolean;
  twitchViewerCount: number;
  phase: RoomPhase;
  isTestRoom: boolean;
  isTestGame: boolean;
  isIdleEmpty: boolean;
  humanConnectedCount: number;
  humanDisconnectedCount: number;
  botCount: number;
  twitchViewerCountInRoom: number;
  playerCount: number;
  hostName: string;
  hostConnected: boolean;
  currentQuestion: number;
  totalQuestions: number;
  playedQuestionsCount: number;
  answeredCount: number;
  eligibleAnswerers: number;
  countdownEndsAt: number | null;
  questionStartedAt: number | null;
  questionEndsAt: number | null;
  paused?: boolean;
  pausedRemainingMs?: number | null;
  locked?: boolean;
  chatLocked?: boolean;
  kickedCount?: number;
  currentCategory?: string;
  currentPrompt?: string;
  currentAnswerMode?: AnswerMode;
  currentShortId?: string;
  currentQuestionId?: string;
  currentExpectedAnswer?: string;
  ravusMode: boolean;
  autoRavusEligible: boolean;
  autoRavusPendingCount: number;
  advanceMode: AdvanceMode;
  selectedCategoriesCount: number;
  customQuestionsCount: number;
  topPlayers: AdminTopPlayer[];
  createdAt: number;
  gameStartedAt: number | null;
  closingAt: number | null;
}

export interface AdminRoomsSummaryCounts {
  realActive: number;
  realPlaying: number;
  realLobby: number;
  realFinished: number;
  emptyIdle: number;
  testActive: number;
  humansConnected: number;
  humansDisconnected: number;
  twitchViewers: number;
  bots: number;
}

export interface AdminRoomsSnapshot {
  serverTime: number;
  rooms: AdminRoomSummary[];
  summary: AdminRoomsSummaryCounts;
  connectedAdminConsoles: number;
  activeIpBansCount?: number;
}

export type AdminIpBanRecord = Omit<IpBanRecord, 'ip'>;
export type AdminKickedPlayerRecord = Omit<KickedPlayerRecord, 'ip'>;

export interface AdminRoomPlayerDetail {
  id: string;
  nickname: string;
  twitchLogin?: string;
  canBanIp?: boolean;
  isHost: boolean;
  isBot: boolean;
  isTwitchViewer: boolean;
  connected: boolean;
  score: number;
  streak: number;
  lastDelta: number;
  hasAnsweredCurrent: boolean;
  lastAnswerCorrect: boolean | null;
  rank: number;
}

export interface AdminRoomChatItem {
  id: string;
  nickname: string;
  text: string;
  timestamp: number;
  system: boolean;
  isHost: boolean;
  isAdmin?: boolean;
  fromTwitch?: boolean;
}

export interface AdminRoomDetail {
  serverTime: number;
  room: AdminRoomSummary;
  players: AdminRoomPlayerDetail[];
  kickedPlayers?: AdminKickedPlayerRecord[];
  chat: AdminRoomChatItem[];
  settings: {
    questionCount: number;
    timePerQuestion: number;
    mediaTimeSec: number;
    orderTimeSec?: number;
    speedBonus: boolean;
    advanceMode: AdvanceMode;
    freeTextTolerance: FreeTextTolerance;
    ravusMode?: boolean;
    selectedDifficulties?: QuestionDifficulty[];
    selectedCategories: string[];
  };
}

export interface AdminIpBansResponse {
  items: AdminIpBanRecord[];
}

export interface AdminActivityEvent {
  id: string;
  kind: 'room' | 'game' | 'question' | 'ravus' | 'admin' | 'report';
  title: string;
  detail?: string;
  roomCode?: string;
  timestamp: number;
}

export interface AdminDailyBucket {
  dateKey: string;
  label: string;
  games: number;
  players: number;
}

export interface AdminHistoryAnalytics {
  realHistoryCount: number;
  totalParticipants: number;
  avgParticipants: number;
  maxParticipants: number;
  maxParticipantsLabel: string;
  activeAutoRavusGames: number;
  activeAutoRavusQuestions: number;
  dailyActivity: AdminDailyBucket[];
  topPlayedCategories: Array<{ category: string; count: number }>;
}

export interface DeezerWarmupStatus {
  loaded: number;
  total: number;
  warming: boolean;
}

export interface AdminOverviewData {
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
  activeRoomsCount: number;
  activeRooms: AdminRoomSummary[];
  roomsSummary: AdminRoomsSummaryCounts;
  serverTime: number;
  connectedAdminConsoles: number;
  historyCount: number;
  openReportsCount?: number;
  openQuestionReportsCount?: number;
  openBugReportsCount?: number;
  historyAnalytics: AdminHistoryAnalytics;
  latestGame: GameHistoryRecord | null;
  recentGames: GameHistoryRecord[];
  recentEvents: AdminActivityEvent[];
  deezer: DeezerWarmupStatus;
  serverHealth: {
    uptimeSec: number;
    wsSavedPct: number;
    wsMessagesOut: number;
  };
  postgres: {
    configured: boolean;
    connected: boolean;
  };
}

export interface QuestionsFilterState {
  q: string;
  id: string;
  category: string;
  difficulty: '' | QuestionDifficulty;
  answerMode: '' | AnswerMode;
  ravus: '' | 'only' | 'exclude';
  mediaType: '' | 'any' | 'none' | 'image' | 'audio' | 'video';
  source: '' | 'bank' | 'deezer';
  sort: '' | 'prompt_asc' | 'category' | 'difficulty';
}

export interface QuestionsListResponse {
  items: QuizQuestion[];
  total: number;
  ravusTotal: number;
  page: number;
  limit: number;
  totalPages: number;
  categories: string[];
  deezer: DeezerWarmupStatus;
}

export interface AdminReportsResponse {
  items: QuizReportRecord[];
  counts: {
    total: number;
    open: number;
    inProgress: number;
    unresolved: number;
    openQuestions: number;
    openBugs: number;
    resolved: number;
    dismissed: number;
  };
}

export interface QualityPromptItem {
  id: string;
  shortId: string;
  prompt: string;
  category: string;
}

export interface QualityDuplicateGroup {
  prompt: string;
  count: number;
  items: Array<{ id: string; shortId: string; category: string }>;
}

export interface QualityReport {
  totalScanned: number;
  duplicateGroups: QualityDuplicateGroup[];
  shortPrompts: QualityPromptItem[];
  missingAnswers: QualityPromptItem[];
  missingExplanationCount: number;
}

export interface OrderItemDraft {
  id: string;
  title: string;
  subtitle: string;
  itemKind: OrderItemKind;
  countryCode: string;
  metricDisplay: string;
}

export interface QuestionFormState {
  prompt: string;
  category: string;
  difficulty: QuestionDifficulty;
  answerMode: AnswerMode;
  mediaType: MediaType;
  mediaUrl: string;
  options: [string, string, string, string];
  correctIndex: number;
  acceptedAnswersText: string;
  correctAnswerDisplay: string;
  disableTypoTolerance: boolean;
  orderItems: OrderItemDraft[];
  orderGenreLabel: string;
  mapTargetCountryId: string;
  mapTargetCountryName: string;
  explanation: string;
  explanationMediaType: MediaType;
  explanationMediaUrl: string;
  author: string;
  isRavus: boolean;
}

export interface RavusHistoryQuestion {
  id: string;
  shortId: string;
  prompt: string;
  category: string;
  isRavus: boolean;
  missing?: boolean;
}

export interface AdminToast {
  id: string;
  kind: 'success' | 'error' | 'info' | 'ravus';
  message: string;
  durationMs: number;
}

export type AdminFetchFn = <T = unknown>(
  url: string,
  options?: {
    method?: string;
    body?: unknown;
    signal?: AbortSignal;
  },
) => Promise<{ ok: true; data: T; status: number } | { ok: false; error: string; status: number }>;

export const DEFAULT_QUESTIONS_FILTER: QuestionsFilterState = {
  q: '',
  id: '',
  category: '',
  difficulty: '',
  answerMode: '',
  ravus: '',
  mediaType: '',
  source: '',
  sort: '',
};

export const DIFFICULTY_LABELS: Record<QuestionDifficulty, string> = {
  facile: 'Facile',
  moyen: 'Moyen',
  difficile: 'Difficile',
};

export const MODE_LABELS: Record<AnswerMode, string> = {
  qcm: 'QCM',
  free: 'Libre',
  order: 'Classement',
  map: 'Carte',
};

export const PHASE_LABELS: Record<RoomPhase, string> = {
  LOBBY: 'Attente',
  COUNTDOWN: 'Départ',
  QUESTION: 'En cours',
  REVEAL: 'Réponse',
  FINISHED: 'Terminée',
};
