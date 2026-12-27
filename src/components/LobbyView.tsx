import {
  Bot,
  Check,
  ChevronRight,
  Copy,
  Crown,
  Eye,
  EyeOff,
  Link2,
  MessageSquare,
  Minus,
  Play,
  Plus,
  Radio,
  Search,
  SlidersHorizontal,
  Trophy,
  Tv,
  UserMinus,
  Users,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import {
  ALL_CATEGORIES,
  ALL_DIFFICULTIES,
  STREAMER_DISABLED_CATEGORIES,
  THEME_GROUPS,
} from '../shared/types.ts';
import type {
  PlayerInfo,
  QuestionDifficulty,
  RoomSettings,
  RoomStatePayload,
  StreamerWinnerEntry,
} from '../shared/types.ts';
import { LobbyChat } from './LobbyChat.tsx';
import { LobbySettingsView } from './LobbySettingsView.tsx';
import { isLowPowerDevice } from '../utils/perfMode.ts';

const DEFAULT_FALLBACK_SETTINGS: RoomSettings = {
  questionCount: 15,
  timePerQuestion: 20,
  mediaTimeSec: 25,
  orderTimeSec: 30,
  speedBonus: true,
  advanceMode: 'auto',
  freeTextTolerance: 'permissive',
  selectedCategories: [...ALL_CATEGORIES],
  selectedDifficulties: [...ALL_DIFFICULTIES],
  blindtestV2GuessTarget: 'artist',
  orderMusicCriterion: 'mixed',
};

interface LobbyViewProps {
  room: RoomStatePayload;
  currentPlayerId: string;
  isHost: boolean;
  onUpdateSettings: (partial: Partial<RoomSettings> & { _seq?: number }) => void;
  onKickPlayer: (targetPlayerId: string) => void;
  onListLobbyPlayers?: (params: {
    search?: string;
    offset?: number;
    limit?: number;
  }) => Promise<{ ok: boolean; players: PlayerInfo[]; total: number }>;
  onSendChat: (text: string) => void;
  onToggleTwitchSim: () => void;
  onToggleNormalBots?: () => void;
  canSimulateTwitchBots?: boolean;
  onStartGame: () => Promise<void>;
  startError: string | null;
}

const AVATAR_GRADIENTS = [
  'from-amber-400 to-orange-500 text-slate-950',
  'from-sky-400 to-indigo-500 text-slate-950',
  'from-emerald-400 to-teal-500 text-slate-950',
  'from-rose-400 to-pink-500 text-white',
  'from-violet-400 to-fuchsia-500 text-white',
  'from-cyan-400 to-blue-500 text-slate-950',
];

const PLAYER_SWATCHES = [
  'bg-amber-400 text-[#090D16]',
  'bg-sky-400 text-[#090D16]',
  'bg-emerald-400 text-[#090D16]',
  'bg-rose-400 text-white',
  'bg-violet-400 text-white',
  'bg-teal-400 text-[#090D16]',
];

function getPlayerSwatch(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return PLAYER_SWATCHES[hash % PLAYER_SWATCHES.length];
}

function getAvatarGradient(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return AVATAR_GRADIENTS[hash % AVATAR_GRADIENTS.length];
}

function getFallbackAvatarSrc(seed: string): string {
  return `/api/media/avatar/${encodeURIComponent(seed.trim().toLowerCase() || 'viewer')}.svg`;
}

function formatRelativeEndedAt(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return "À l'instant";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Il y a ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `Il y a ${diffHours} h`;
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(timestamp);
}

function WinnerAvatar({
  entry,
  highlight = false,
}: {
  entry: StreamerWinnerEntry;
  highlight?: boolean;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const seed = entry.winnerTwitchLogin || entry.winnerNickname;
  const src = entry.winnerAvatarUrl || getFallbackAvatarSrc(seed);
  const ringClass = highlight
    ? 'ring-2 ring-amber-400/75 ring-offset-2 ring-offset-[#151223]'
    : 'ring-1 ring-[#9146FF]/35';

  if (src && !imgFailed) {
    return (
      <img
        src={src}
        alt={entry.winnerNickname}
        referrerPolicy="no-referrer"
        decoding="async"
        onError={(e) => {
          const fallback = getFallbackAvatarSrc(seed);
          if (e.currentTarget.dataset.fallback) {
            setImgFailed(true);
            return;
          }
          e.currentTarget.dataset.fallback = '1';
          e.currentTarget.src = fallback;
        }}
        className={`h-10 w-10 shrink-0 rounded-full object-cover ${ringClass}`}
      />
    );
  }

  const initials = entry.winnerNickname.trim().slice(0, 2).toUpperCase() || '?';
  return (
    <div
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br font-display text-xs font-extrabold ${getAvatarGradient(entry.winnerNickname)} ${ringClass}`}
      aria-hidden="true"
    >
      {initials}
    </div>
  );
}

export function LobbyView({
  room,
  currentPlayerId,
  isHost,
  onUpdateSettings,
  onKickPlayer,
  onListLobbyPlayers,
  onSendChat,
  onToggleTwitchSim,
  onToggleNormalBots,
  canSimulateTwitchBots = false,
  onStartGame,
  startError,
}: LobbyViewProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [isMobilePerf] = useState(() => isLowPowerDevice());
  const [viewMode, setViewMode] = useState<'salon' | 'settings'>('salon');
  const hasSwitchedViewRef = useRef(false);
  const switchViewMode = (next: 'salon' | 'settings') => {
    if (next === 'settings' && !isHost) return;
    hasSwitchedViewRef.current = true;
    setViewMode(next);
  };
  useEffect(() => {
    if (!isHost && viewMode === 'settings') {
      setViewMode('salon');
    }
  }, [isHost, viewMode]);
  const [mobileTab, setMobileTab] = useState<'players' | 'chat'>('players');
  const [copiedCode, setCopiedCode] = useState(false);
  const [codeHover, setCodeHover] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedViewerGuide, setCopiedViewerGuide] = useState(false);
  const [starting, setStarting] = useState(false);
  const [allPlayersOpen, setAllPlayersOpen] = useState(false);
  const [playerSearch, setPlayerSearch] = useState('');
  const [extraPlayers, setExtraPlayers] = useState<PlayerInfo[] | null>(null);
  const [extraPlayersTotal, setExtraPlayersTotal] = useState<number | null>(null);
  const [loadingExtraPlayers, setLoadingExtraPlayers] = useState(false);

  const serverSettings = room.settings ?? DEFAULT_FALLBACK_SETTINGS;
  const [localSettings, setLocalSettings] = useState<RoomSettings>(serverSettings);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const localSettingsRef = useRef<RoomSettings>(serverSettings);
  const localSeqRef = useRef<number>(0);
  const keyDirtySeqRef = useRef<Partial<Record<keyof RoomSettings, number>>>({});
  const pendingPatchRef = useRef<Partial<RoomSettings>>({});
  const pendingFlushSeqRef = useRef<number>(0);
  const prevRoomCodeRef = useRef<string>(room.code);
  const onUpdateSettingsRef = useRef(onUpdateSettings);
  onUpdateSettingsRef.current = onUpdateSettings;
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savedBadgeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (prevRoomCodeRef.current !== room.code) {
      prevRoomCodeRef.current = room.code;
      localSeqRef.current = 0;
      keyDirtySeqRef.current = {};
      pendingPatchRef.current = {};
      pendingFlushSeqRef.current = 0;
      localSettingsRef.current = serverSettings;
      setLocalSettings(serverSettings);
      return;
    }
    if (!isHost) {
      localSettingsRef.current = serverSettings;
      setLocalSettings(serverSettings);
      return;
    }
    const ackSeq = room.lastAckSettingsSeq ?? 0;
    const merged: RoomSettings = { ...serverSettings };
    const mergedRecord = merged as unknown as Record<string, unknown>;
    const localRecord = localSettingsRef.current as unknown as Record<string, unknown>;
    const dirtyMap = keyDirtySeqRef.current;
    for (const k of Object.keys(dirtyMap) as Array<keyof RoomSettings>) {
      const dirtySeq = dirtyMap[k] ?? 0;
      if (dirtySeq > ackSeq) {
        mergedRecord[k] = localRecord[k];
      } else {
        delete dirtyMap[k];
      }
    }
    localSettingsRef.current = merged;
    setLocalSettings(merged);
  }, [room.code, room.settings, room.lastAckSettingsSeq, isHost]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      if (savedBadgeTimerRef.current) clearTimeout(savedBadgeTimerRef.current);
    };
  }, []);

  const flushPendingSettings = () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    const toSend = pendingPatchRef.current;
    if (Object.keys(toSend).length === 0) return;
    const flushSeq = pendingFlushSeqRef.current;
    pendingPatchRef.current = {};
    onUpdateSettingsRef.current({ ...toSend, _seq: flushSeq });
    setSaveStatus('saved');
    if (savedBadgeTimerRef.current) clearTimeout(savedBadgeTimerRef.current);
    savedBadgeTimerRef.current = setTimeout(() => setSaveStatus('idle'), 1600);
  };

  const queueSettingsUpdate = (
    patchOrUpdater:
      | Partial<RoomSettings>
      | ((prev: RoomSettings) => Partial<RoomSettings>),
  ) => {
    if (!isHost || room.phase !== 'LOBBY') return;

    const prev = localSettingsRef.current;
    const patch =
      typeof patchOrUpdater === 'function' ? patchOrUpdater(prev) : patchOrUpdater;
    const keys = Object.keys(patch) as Array<keyof RoomSettings>;
    if (keys.length === 0) return;

    const nextSeq = ++localSeqRef.current;
    for (const k of keys) {
      keyDirtySeqRef.current[k] = nextSeq;
    }
    const nextLocal: RoomSettings = { ...prev, ...patch };
    localSettingsRef.current = nextLocal;
    setLocalSettings(nextLocal);

    pendingPatchRef.current = { ...pendingPatchRef.current, ...patch };
    pendingFlushSeqRef.current = nextSeq;
    setSaveStatus('saving');

    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(flushPendingSettings, 50);
  };

  const shareUrl = `${window.location.origin}/?code=${room.code}`;
  const selectedSet = new Set(localSettings.selectedCategories);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(room.code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // ignore
    }
  };

  const viewerChatMessage =
    'Le Quiz va commencer ! Pour jouer, répondez directement dans le chat Twitch : envoyez A, B, C ou D pour les QCM, votre réponse directe pour les questions libres, et les 5 chiffres dans l’ordre (ex : 31524 ou 3 1 5 2 4) pour Range dans l’ordre !';

  const handleCopyViewerGuide = async () => {
    try {
      await navigator.clipboard.writeText(viewerChatMessage);
      setCopiedViewerGuide(true);
      setTimeout(() => setCopiedViewerGuide(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleStart = async () => {
    if (!isHost || starting) return;
    flushPendingSettings();
    setStarting(true);
    try {
      await onStartGame();
    } finally {
      setStarting(false);
    }
  };

  const selectedDiffs = localSettings.selectedDifficulties ?? ALL_DIFFICULTIES;
  const difficultyLabels: Record<QuestionDifficulty, string> = {
    facile: 'Facile',
    moyen: 'Moyen',
    difficile: 'Difficile',
  };
  const difficultySummary =
    selectedDiffs.length === ALL_DIFFICULTIES.length
      ? 'Toutes difficultés'
      : selectedDiffs.length === 0
        ? 'Aucune difficulté'
        : selectedDiffs.map((d) => difficultyLabels[d]).join(' · ');

  const isStreamerMode = room.mode === 'streamer';
  const categoryCounts = room.categoryCounts ?? {};
  const chatMessages = room.chat ?? [];
  const knownCatSet = new Set(ALL_CATEGORIES);
  const extraCustomCats = Object.keys(categoryCounts).filter((c) => !knownCatSet.has(c));
  const totalKnownCategories =
    THEME_GROUPS.reduce(
      (acc, g) =>
        acc +
        g.categories.filter((c) => !(isStreamerMode && STREAMER_DISABLED_CATEGORIES.has(c))).length,
      0,
    ) +
    extraCustomCats.filter((c) => !(isStreamerMode && STREAMER_DISABLED_CATEGORIES.has(c))).length;

  const liveAvailableCount = room.availableQuestionsCount ?? 0;
  const loadedQuestionCount = Math.min(localSettings.questionCount, liveAvailableCount);

  const hostPlayer = room.players.find((p) => p.isHost);
  const hostNickname = room.hostNickname || hostPlayer?.nickname || 'l’hôte';
  const connectedCount =
    room.connectedPlayersCount ?? room.players.filter((p) => p.connected).length;
  const userMessagesCount = chatMessages.filter((m) => !m.system).length;
  const winnerHistory = room.winnerHistory ?? [];
  const hideChoiceLive = localSettings.hideStreamerChoice !== false;

  const fetchLobbyPlayersPage = async (opts: {
    search?: string;
    offset?: number;
    append?: boolean;
  }) => {
    if (!onListLobbyPlayers) return;
    setLoadingExtraPlayers(true);
    try {
      const res = await onListLobbyPlayers({
        search: opts.search ?? playerSearch,
        offset: opts.offset ?? 0,
        limit: 48,
      });
      if (res.ok) {
        setExtraPlayers((prev) =>
          opts.append && prev ? [...prev, ...res.players] : res.players,
        );
        setExtraPlayersTotal(res.total);
        setAllPlayersOpen(true);
      }
    } finally {
      setLoadingExtraPlayers(false);
    }
  };

  useEffect(() => {
    if (!allPlayersOpen || !onListLobbyPlayers) return;
    const timer = setTimeout(() => {
      void fetchLobbyPlayersPage({ search: playerSearch, offset: 0, append: false });
    }, 220);
    return () => clearTimeout(timer);
  }, [playerSearch, allPlayersOpen, room.totalPlayersCount]);

  const displayedPlayers =
    allPlayersOpen && extraPlayers !== null ? extraPlayers : room.players;

  return (
    <main className="relative z-10 mx-auto w-full min-w-0 max-w-6xl flex-1 px-3.5 py-4 sm:px-6 sm:py-6 lg:py-8">
      {viewMode === 'salon' || !isHost ? (
        <motion.div
          key="lobby-salon"
          initial={
            hasSwitchedViewRef.current && !prefersReducedMotion
              ? { opacity: 0.75, x: -10 }
              : false
          }
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.12, ease: [0.16, 1, 0.3, 1] }}
          className="w-full min-w-0 space-y-4 sm:space-y-5"
        >
            {/* FULL-WIDTH BANNER: STREAMER STUDIO OR NORMAL TICKET */}
            {isStreamerMode ? (
              <div className="space-y-4 sm:space-y-5">
                {/* 1. STUDIO CONTROL HEADER + SEAMLESS QUICK CONTROLS STRIP */}
                <section className="streamer-surface relative w-full overflow-hidden rounded-2xl">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -left-16 -top-24 h-72 w-96 rounded-full opacity-60"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(145,70,255,0.22) 0%, rgba(145,70,255,0) 68%)',
                    }}
                  />

                  <div className="relative flex flex-col gap-5 p-4 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
                    {/* Streamer Identity & Live IRC Status */}
                    <div className="flex min-w-0 items-center gap-4">
                      {room.streamerAvatarUrl ? (
                        <img
                          src={room.streamerAvatarUrl}
                          alt={room.streamerChannel || 'Streamer'}
                          referrerPolicy="no-referrer"
                          decoding="async"
                          className="h-14 w-14 shrink-0 rounded-full object-cover ring-2 ring-[#9146FF]/65 ring-offset-2 ring-offset-[#171326] sm:h-16 sm:w-16"
                        />
                      ) : (
                        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#9146FF] font-display text-xl font-extrabold text-white ring-2 ring-[#C49BFF]/45 ring-offset-2 ring-offset-[#171326] sm:h-16 sm:w-16">
                          {(room.streamerChannel || 'TW').slice(0, 2).toUpperCase()}
                        </div>
                      )}

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#ADADB8]">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-[#B98CFF]">
                            <Tv className="h-3.5 w-3.5 shrink-0" />
                            <span>Studio Streamer</span>
                          </span>
                          <span aria-hidden="true" className="text-white/20">·</span>
                          <span
                            className={`inline-flex items-center gap-1.5 font-medium ${
                              room.twitchConnected ? 'text-emerald-400' : 'text-amber-300'
                            }`}
                          >
                            <Radio className="h-3.5 w-3.5 shrink-0" />
                            <span>
                              {room.twitchConnected ? 'Chat IRC connecté' : 'Connexion IRC...'}
                            </span>
                          </span>
                        </div>

                        <h1 className="mt-1 truncate font-display text-2xl font-extrabold tracking-tight text-[#EFEFF1] sm:text-3xl">
                          #{room.streamerChannel}
                        </h1>

                        <p className="mt-1 truncate text-xs text-[#ADADB8] tabular-nums">
                          {loadedQuestionCount} questions prêtes
                          <span aria-hidden="true" className="mx-1.5 text-white/20">·</span>
                          {selectedSet.size}/{totalKnownCategories} catégories
                          <span aria-hidden="true" className="mx-1.5 text-white/20">·</span>
                          {difficultySummary}
                          {localSettings.ravusMode && (
                            <>
                              <span aria-hidden="true" className="mx-1.5 text-white/20">·</span>
                              <span className="font-semibold text-[#C49BFF]">Mode Ravus</span>
                            </>
                          )}
                          {(saveStatus !== 'idle' || room.twitchStatusText) && (
                            <>
                              <span aria-hidden="true" className="mx-1.5 text-white/20">·</span>
                              <span className="text-[#9E9EAD]">
                                {saveStatus === 'saving'
                                  ? 'Enregistrement...'
                                  : saveStatus === 'saved'
                                    ? 'Réglages enregistrés'
                                    : room.twitchStatusText}
                              </span>
                            </>
                          )}
                        </p>
                      </div>
                    </div>

                    {/* Primary Studio Actions */}
                    <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center shrink-0">
                      {isHost &&
                        canSimulateTwitchBots &&
                        room.streamerChannel?.toLowerCase() === 'jetrox_' && (
                        <button
                          type="button"
                          onClick={onToggleTwitchSim}
                          aria-pressed={Boolean(room.isTwitchTestSim)}
                          title="Simuler des viewers Twitch dans le chat pour tester votre partie"
                          className={`inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer sm:w-auto sm:text-sm ${
                            room.isTwitchTestSim
                              ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/20'
                              : 'streamer-btn-secondary'
                          }`}
                        >
                          <Bot className="h-4 w-4 shrink-0" />
                          <span>
                            {room.isTwitchTestSim ? '100 Bots : Actifs' : 'Simuler 100 bots'}
                          </span>
                        </button>
                      )}

                      {isHost && (
                        <motion.button
                          type="button"
                          whileHover={!prefersReducedMotion ? { y: -1 } : undefined}
                          whileTap={!prefersReducedMotion ? { scale: 0.97 } : undefined}
                          onClick={() => switchViewMode('settings')}
                          className="group streamer-btn-secondary inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer sm:w-auto sm:text-sm"
                        >
                          <SlidersHorizontal className="h-4 w-4 shrink-0 text-[#ADADB8] transition-transform duration-200 group-hover:rotate-12 group-hover:text-white" />
                          <span>Catégories & réglages</span>
                        </motion.button>
                      )}

                      <button
                        type="button"
                        disabled={starting || loadedQuestionCount === 0}
                        onClick={handleStart}
                        className="launch-btn-twitch inline-flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-lg px-5 py-2.5 text-sm font-bold tracking-tight focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C49BFF] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer sm:w-auto"
                      >
                        <Play className="h-4 w-4 shrink-0 fill-current" />
                        <span>{starting ? 'Lancement...' : 'Lancer le Quiz'}</span>
                        {!starting && (
                          <>
                            <span aria-hidden="true" className="h-4 w-px bg-white/25" />
                            <span className="font-mono text-xs font-extrabold tabular-nums">
                              {loadedQuestionCount}
                            </span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Seamless 4-Column Quick Controls Strip (No Nested Card Boxes) */}
                  <div className="relative grid grid-cols-1 divide-y divide-white/[0.07] border-t border-white/[0.08] bg-[#0F0D18]/45 sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-y-0">
                    {/* Question count */}
                    <div className="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
                      <div className="min-w-0">
                        <span className="block text-xs font-semibold text-[#EFEFF1]">Questions</span>
                        <span className="font-mono text-[11px] tabular-nums text-[#9E9EAD]">
                          {liveAvailableCount} dispo
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <motion.button
                          type="button"
                          disabled={localSettings.questionCount <= 1}
                          whileTap={
                            localSettings.questionCount > 1 && !prefersReducedMotion
                              ? { scale: 0.9 }
                              : undefined
                          }
                          onClick={() =>
                            queueSettingsUpdate({
                              questionCount: Math.max(1, localSettings.questionCount - 1),
                            })
                          }
                          aria-label="Diminuer le nombre de questions"
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-[#EFEFF1] transition-colors hover:border-[#9146FF]/60 hover:bg-[#9146FF]/20 disabled:opacity-35 cursor-pointer"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </motion.button>
                        <span className="min-w-[2.25rem] overflow-hidden text-center font-mono text-sm font-bold tabular-nums text-white">
                          <AnimatePresence mode="popLayout" initial={false}>
                            <motion.span
                              key={localSettings.questionCount}
                              initial={prefersReducedMotion ? false : { y: 8, opacity: 0 }}
                              animate={{ y: 0, opacity: 1 }}
                              exit={prefersReducedMotion ? undefined : { y: -8, opacity: 0 }}
                              transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                              className="inline-block"
                            >
                              {localSettings.questionCount}
                            </motion.span>
                          </AnimatePresence>
                        </span>
                        <motion.button
                          type="button"
                          disabled={localSettings.questionCount >= 100}
                          whileTap={
                            localSettings.questionCount < 100 && !prefersReducedMotion
                              ? { scale: 0.9 }
                              : undefined
                          }
                          onClick={() =>
                            queueSettingsUpdate({
                              questionCount: Math.min(100, localSettings.questionCount + 1),
                            })
                          }
                          aria-label="Augmenter le nombre de questions"
                          className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#9146FF] text-white transition-colors hover:bg-[#772CE8] disabled:opacity-35 cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </motion.button>
                      </div>
                    </div>

                    {/* Time per question */}
                    <div className="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
                      <div className="min-w-0">
                        <span className="block text-xs font-semibold text-[#EFEFF1]">Chrono</span>
                        <span className="font-mono text-[11px] tabular-nums text-[#9E9EAD]">
                          Média {localSettings.mediaTimeSec}s · Ordre {localSettings.orderTimeSec ?? 30}s
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <motion.button
                          type="button"
                          disabled={localSettings.timePerQuestion <= 5}
                          whileTap={
                            localSettings.timePerQuestion > 5 && !prefersReducedMotion
                              ? { scale: 0.9 }
                              : undefined
                          }
                          onClick={() =>
                            queueSettingsUpdate({
                              timePerQuestion: Math.max(5, localSettings.timePerQuestion - 5),
                            })
                          }
                          aria-label="Réduire le temps par question"
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-[#EFEFF1] transition-colors hover:border-[#9146FF]/60 hover:bg-[#9146FF]/20 disabled:opacity-35 cursor-pointer"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </motion.button>
                        <span className="min-w-[2.5rem] overflow-hidden text-center font-mono text-sm font-bold tabular-nums text-white">
                          <AnimatePresence mode="popLayout" initial={false}>
                            <motion.span
                              key={localSettings.timePerQuestion}
                              initial={prefersReducedMotion ? false : { y: 8, opacity: 0 }}
                              animate={{ y: 0, opacity: 1 }}
                              exit={prefersReducedMotion ? undefined : { y: -8, opacity: 0 }}
                              transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                              className="inline-block"
                            >
                              {localSettings.timePerQuestion}s
                            </motion.span>
                          </AnimatePresence>
                        </span>
                        <motion.button
                          type="button"
                          disabled={localSettings.timePerQuestion >= 120}
                          whileTap={
                            localSettings.timePerQuestion < 120 && !prefersReducedMotion
                              ? { scale: 0.9 }
                              : undefined
                          }
                          onClick={() =>
                            queueSettingsUpdate({
                              timePerQuestion: Math.min(120, localSettings.timePerQuestion + 5),
                            })
                          }
                          aria-label="Augmenter le temps par question"
                          className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#9146FF] text-white transition-colors hover:bg-[#772CE8] disabled:opacity-35 cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </motion.button>
                      </div>
                    </div>

                    {/* Advance mode */}
                    <div className="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
                      <span className="text-xs font-semibold text-[#EFEFF1] whitespace-nowrap">
                        Enchaînement
                      </span>
                      <div className="relative grid grid-cols-2 gap-1 rounded-lg border border-white/10 bg-[#171326] p-0.5">
                        {(
                          [
                            { id: 'auto', label: 'Auto' },
                            { id: 'manual', label: 'Manuel' },
                          ] as const
                        ).map((opt) => {
                          const active = localSettings.advanceMode === opt.id;
                          return (
                            <motion.button
                              key={opt.id}
                              type="button"
                              whileTap={!prefersReducedMotion ? { scale: 0.95 } : undefined}
                              onClick={() => queueSettingsUpdate({ advanceMode: opt.id })}
                              className={`relative z-10 min-h-[38px] rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer sm:min-h-0 sm:py-1 ${
                                active ? 'text-white' : 'text-[#ADADB8] hover:text-white'
                              }`}
                            >
                              {active && (
                                <motion.span
                                  layoutId="streamer-quick-advance-pill"
                                  transition={
                                    prefersReducedMotion
                                      ? { duration: 0 }
                                      : { type: 'spring', stiffness: 460, damping: 32 }
                                  }
                                  className="absolute inset-0 -z-10 rounded-md bg-[#9146FF]"
                                />
                              )}
                              {opt.label}
                            </motion.button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Hide streamer choice toggle */}
                    <motion.button
                      type="button"
                      whileTap={!prefersReducedMotion ? { scale: 0.985 } : undefined}
                      onClick={() =>
                        queueSettingsUpdate({
                          hideStreamerChoice: !hideChoiceLive,
                        })
                      }
                      aria-pressed={hideChoiceLive}
                      className="flex items-center justify-between gap-2.5 px-4 py-3.5 text-left transition-colors hover:bg-white/[0.03] cursor-pointer sm:px-5"
                    >
                      <div className="min-w-0">
                        <span className="block truncate text-xs font-semibold text-[#EFEFF1]">
                          {hideChoiceLive ? 'Votre choix : Masqué' : 'Votre choix : Visible'}
                        </span>
                        <span className="block truncate text-[11px] text-[#9E9EAD]">
                          {hideChoiceLive ? 'Anti-spoil OBS activé' : 'Visible sur le stream'}
                        </span>
                      </div>
                      <motion.span
                        key={hideChoiceLive ? 'hidden' : 'shown'}
                        initial={prefersReducedMotion ? false : { scale: 0.85, rotate: -10 }}
                        animate={{ scale: 1, rotate: 0 }}
                        transition={{ type: 'spring', stiffness: 420, damping: 22 }}
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                          hideChoiceLive
                            ? 'border-[#9146FF]/45 bg-[#9146FF]/18 text-[#C49BFF]'
                            : 'border-white/10 bg-white/[0.04] text-[#ADADB8]'
                        }`}
                      >
                        {hideChoiceLive ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </motion.span>
                    </motion.button>
                  </div>
                </section>

                {/* 2. VIEWER ON-STREAM GUIDE (Clean Editorial Columns, No Nested Boxes) */}
                <section className="streamer-surface overflow-hidden rounded-2xl">
                  <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                    <div className="min-w-0">
                      <h2 className="font-display text-base font-bold text-[#EFEFF1] sm:text-lg">
                        Comment vos viewers participent depuis le chat Twitch
                      </h2>
                      <p className="mt-0.5 text-xs text-[#ADADB8]">
                        Lisible directement à l’écran en stream — aucun lien ni inscription externe nécessaire.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleCopyViewerGuide}
                      className={`inline-flex min-h-[38px] items-center justify-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        copiedViewerGuide
                          ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                          : 'streamer-btn-secondary'
                      }`}
                    >
                      {copiedViewerGuide ? (
                        <Check className="h-3.5 w-3.5 shrink-0" />
                      ) : (
                        <Copy className="h-3.5 w-3.5 shrink-0" />
                      )}
                      <span>
                        {copiedViewerGuide
                          ? 'Message copié !'
                          : 'Copier le message pour le chat'}
                      </span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 divide-y divide-white/[0.07] border-t border-white/[0.08] bg-[#0F0D18]/35 md:grid-cols-3 md:divide-x md:divide-y-0">
                    <div className="px-4 py-4 sm:px-6">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-display text-sm font-bold text-[#EFEFF1]">
                          01. Rejoindre
                        </span>
                        <span className="font-mono text-[11px] font-medium text-[#B98CFF]">
                          Automatique
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#ADADB8]">
                        Aucune commande requise : chaque viewer entre dans la partie dès sa première réponse dans le chat.
                      </p>
                    </div>

                    <div className="px-4 py-4 sm:px-6">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-display text-sm font-bold text-[#EFEFF1]">
                          02. Questions QCM
                        </span>
                        <code className="font-mono text-[11px] font-bold text-[#B98CFF]">
                          A · B · C · D
                        </code>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#ADADB8]">
                        Envoyez simplement la lettre correspondante dans le chat :{' '}
                        <strong className="font-mono text-[#EFEFF1]">A</strong>,{' '}
                        <strong className="font-mono text-[#EFEFF1]">B</strong>,{' '}
                        <strong className="font-mono text-[#EFEFF1]">C</strong> ou{' '}
                        <strong className="font-mono text-[#EFEFF1]">D</strong>.
                      </p>
                    </div>

                    <div className="px-4 py-4 sm:px-6">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-display text-sm font-bold text-[#EFEFF1]">
                          03. Libre & Classement
                        </span>
                        <span className="font-mono text-[11px] font-medium text-[#B98CFF]">
                          Chat direct
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#ADADB8]">
                        Écrivez votre réponse libre ou les 5 numéros dans l’ordre (ex :{' '}
                        <strong className="font-mono text-[#EFEFF1]">31524</strong>,{' '}
                        <strong className="font-mono text-[#EFEFF1]">3 1 5 2 4</strong>,{' '}
                        <strong className="font-mono text-[#EFEFF1]">3, 1, 5, 2, 4</strong>).
                      </p>
                    </div>
                  </div>
                </section>
              </div>
            ) : (
              <section className="arcade-surface relative w-full overflow-hidden rounded-2xl">
                <div className="grid grid-cols-1 lg:grid-cols-12">
                  {/* Ticket Left: Mechanical Split-Flap Room Code */}
                  <div className="flex min-w-0 flex-col justify-between bg-[#0A0E19]/65 p-5 sm:p-6 lg:col-span-5 lg:border-r lg:border-white/[0.08]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-xs font-semibold tracking-wide text-slate-400">
                        Code du salon
                      </span>
                      <span className="font-mono text-[11px] font-medium tabular-nums text-slate-500">
                        {connectedCount} connecté{connectedCount > 1 ? 's' : ''}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={handleCopyCode}
                      onMouseEnter={() => setCodeHover(true)}
                      onMouseLeave={() => setCodeHover(false)}
                      title="Cliquer pour copier le code du salon"
                      className="group my-4 flex w-full items-center justify-center gap-2 rounded-xl py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 cursor-pointer sm:my-5 sm:gap-2.5"
                    >
                      {room.code.split('').map((char, idx) => (
                        <motion.span
                          key={`${char}-${idx}`}
                          initial={
                            prefersReducedMotion
                              ? false
                              : { rotateX: -70, opacity: 0, y: 6 }
                          }
                          animate={
                            prefersReducedMotion
                              ? { opacity: 1 }
                              : {
                                  rotateX: 0,
                                  opacity: 1,
                                  y: copiedCode ? -4 : codeHover ? -3 : 0,
                                  scale: copiedCode ? 1.05 : 1,
                                }
                          }
                          transition={{
                            type: 'spring',
                            stiffness: 400,
                            damping: 22,
                            delay: idx * 0.035,
                          }}
                          className={`relative flex h-14 w-12 items-center justify-center overflow-hidden rounded-lg border bg-[#070A11] font-mono text-3xl font-extrabold transition-colors sm:h-16 sm:w-14 sm:text-4xl ${
                            copiedCode
                              ? 'border-emerald-400/50 text-emerald-300'
                              : 'border-white/[0.11] text-amber-400 group-hover:border-amber-400/45'
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-white/[0.06]"
                          />
                          <span className="relative">{char}</span>
                        </motion.span>
                      ))}
                    </button>

                    <div className="flex h-5 items-center justify-center overflow-hidden">
                      <AnimatePresence mode="wait" initial={false}>
                        {copiedCode ? (
                          <motion.span
                            key="code-copied"
                            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                            transition={{ duration: 0.14 }}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>Code copié dans le presse-papiers</span>
                          </motion.span>
                        ) : (
                          <motion.span
                            key="code-idle"
                            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                            transition={{ duration: 0.14 }}
                            className="inline-flex items-center gap-1.5 text-xs text-slate-400"
                          >
                            <Copy className="h-3 w-3 opacity-70" />
                            <span>Cliquer sur le code pour le copier</span>
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>

                  {/* Ticket Right: Invite Link & Primary Action */}
                  <div className="flex min-w-0 flex-col justify-between gap-5 p-5 sm:p-6 lg:col-span-7">
                    <div className="min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-400">
                          Lien d’invitation directe
                        </span>
                        {isHost && saveStatus !== 'idle' && (
                          <span className="font-mono text-[11px] text-slate-400">
                            {saveStatus === 'saving' ? 'Enregistrement...' : 'Enregistré'}
                          </span>
                        )}
                      </div>

                      <div className="mt-2 flex min-w-0 items-center gap-2">
                        <div className="flex min-w-0 flex-1 items-center gap-2.5 overflow-hidden rounded-lg border border-white/[0.09] bg-[#080B12] px-3 py-2.5 text-xs">
                          <Link2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span className="min-w-0 flex-1 truncate font-mono text-slate-300">
                            {shareUrl}
                          </span>
                        </div>
                        <motion.button
                          type="button"
                          whileTap={!prefersReducedMotion ? { scale: 0.96 } : undefined}
                          onClick={handleCopyLink}
                          className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer sm:px-4 ${
                            copiedLink
                              ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300'
                              : 'border-white/[0.14] bg-white/[0.06] text-[#EFEFF1] hover:border-white/25 hover:bg-white/[0.11]'
                          }`}
                        >
                          {copiedLink ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          <span>{copiedLink ? 'Copié' : 'Copier'}</span>
                        </motion.button>
                      </div>
                    </div>

                    {/* Main Salon Actions (Single Dominant Primary CTA) */}
                    {isHost ? (
                      <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3">
                        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                          <motion.button
                            type="button"
                            whileHover={!prefersReducedMotion ? { y: -1 } : undefined}
                            whileTap={!prefersReducedMotion ? { scale: 0.97 } : undefined}
                            onClick={() => switchViewMode('settings')}
                            className="group inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border border-white/[0.12] bg-white/[0.04] px-4 py-2 text-sm font-semibold text-[#EFEFF1] transition-colors hover:border-white/25 hover:bg-white/[0.08] cursor-pointer sm:w-auto whitespace-nowrap shrink-0"
                          >
                            <SlidersHorizontal className="h-4 w-4 shrink-0 text-amber-400 transition-transform duration-200 group-hover:rotate-12" />
                            <span>Réglages complets</span>
                          </motion.button>

                          {room.canTestBots && room.code !== 'TEST' && onToggleNormalBots && (
                            <button
                              type="button"
                              onClick={onToggleNormalBots}
                              aria-pressed={Boolean(room.isNormalTestBots)}
                              title="Ajouter ou retirer 100 bots dans cette partie normale pour tester"
                              className={`inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer sm:w-auto sm:text-sm ${
                                room.isNormalTestBots
                                  ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/20'
                                  : 'arcade-btn-secondary'
                              }`}
                            >
                              <Bot className="h-4 w-4 shrink-0" />
                              <span>
                                {room.isNormalTestBots ? '100 Bots : Actifs' : 'Mode test : 100 bots'}
                              </span>
                            </button>
                          )}
                        </div>

                        <motion.button
                          type="button"
                          disabled={starting || loadedQuestionCount === 0}
                          whileHover={
                            !(starting || loadedQuestionCount === 0) && !prefersReducedMotion
                              ? { y: -1 }
                              : undefined
                          }
                          whileTap={
                            !(starting || loadedQuestionCount === 0) && !prefersReducedMotion
                              ? { scale: 0.97 }
                              : undefined
                          }
                          onClick={handleStart}
                          className="group launch-btn-amber inline-flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-lg px-5 py-2.5 text-sm font-bold tracking-tight focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer sm:w-auto"
                        >
                          <Play className="h-4 w-4 shrink-0 fill-current transition-transform duration-150 group-hover:translate-x-0.5" />
                          <span>{starting ? 'Lancement...' : 'Lancer la partie'}</span>
                          {!starting && (
                            <>
                              <span aria-hidden="true" className="h-4 w-px bg-slate-950/20" />
                              <span className="font-mono text-xs font-extrabold tabular-nums">
                                {loadedQuestionCount}
                              </span>
                            </>
                          )}
                        </motion.button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-center sm:justify-end">
                        <p className="text-center text-xs text-slate-300 sm:text-right">
                          En attente de <strong className="text-amber-400">{hostNickname}</strong>…
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Seamless 3-Column Parameter & Quick-Edit Bar (Zero Pill Spam) */}
                <div className="grid grid-cols-1 divide-y divide-white/[0.07] border-t border-white/[0.08] bg-[#0B0F1A]/75 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                  {/* Questions */}
                  <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6">
                    <div className="min-w-0">
                      <span className="block text-xs font-semibold text-[#EFEFF1]">Questions</span>
                      <span className="font-mono text-[11px] tabular-nums text-slate-400">
                        {liveAvailableCount} disponibles
                      </span>
                    </div>
                    {isHost ? (
                      <div className="flex shrink-0 items-center gap-1.5">
                        <motion.button
                          type="button"
                          disabled={localSettings.questionCount <= 1}
                          whileTap={
                            localSettings.questionCount > 1 && !prefersReducedMotion
                              ? { scale: 0.9 }
                              : undefined
                          }
                          onClick={() =>
                            queueSettingsUpdate({
                              questionCount: Math.max(1, localSettings.questionCount - 1),
                            })
                          }
                          aria-label="Diminuer le nombre de questions"
                          className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-[#EFEFF1] transition-colors hover:border-amber-400/50 hover:bg-amber-400/15 disabled:opacity-35 cursor-pointer sm:h-8 sm:w-8"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </motion.button>
                        <span className="min-w-[2.25rem] overflow-hidden text-center font-mono text-sm font-bold tabular-nums text-white">
                          <AnimatePresence mode="popLayout" initial={false}>
                            <motion.span
                              key={localSettings.questionCount}
                              initial={prefersReducedMotion ? false : { y: 8, opacity: 0 }}
                              animate={{ y: 0, opacity: 1 }}
                              exit={prefersReducedMotion ? undefined : { y: -8, opacity: 0 }}
                              transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                              className="inline-block"
                            >
                              {localSettings.questionCount}
                            </motion.span>
                          </AnimatePresence>
                        </span>
                        <motion.button
                          type="button"
                          disabled={localSettings.questionCount >= 100}
                          whileTap={
                            localSettings.questionCount < 100 && !prefersReducedMotion
                              ? { scale: 0.9 }
                              : undefined
                          }
                          onClick={() =>
                            queueSettingsUpdate({
                              questionCount: Math.min(100, localSettings.questionCount + 1),
                            })
                          }
                          aria-label="Augmenter le nombre de questions"
                          className="flex h-10 w-10 items-center justify-center rounded-lg border border-amber-400/35 bg-amber-400/15 text-amber-300 transition-colors hover:bg-amber-400 hover:text-[#090D16] disabled:opacity-35 cursor-pointer sm:h-8 sm:w-8"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </motion.button>
                      </div>
                    ) : (
                      <span className="font-mono text-sm font-bold tabular-nums text-white">
                        {localSettings.questionCount}
                      </span>
                    )}
                  </div>

                  {/* Time per question */}
                  <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6">
                    <div className="min-w-0">
                      <span className="block text-xs font-semibold text-[#EFEFF1]">Chrono</span>
                      <span className="font-mono text-[11px] tabular-nums text-slate-400">
                        Média {localSettings.mediaTimeSec} s · Ordre {localSettings.orderTimeSec ?? 30} s
                      </span>
                    </div>
                    {isHost ? (
                      <div className="flex shrink-0 items-center gap-1.5">
                        <motion.button
                          type="button"
                          disabled={localSettings.timePerQuestion <= 5}
                          whileTap={
                            localSettings.timePerQuestion > 5 && !prefersReducedMotion
                              ? { scale: 0.9 }
                              : undefined
                          }
                          onClick={() =>
                            queueSettingsUpdate({
                              timePerQuestion: Math.max(5, localSettings.timePerQuestion - 5),
                            })
                          }
                          aria-label="Réduire le temps par question"
                          className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-[#EFEFF1] transition-colors hover:border-amber-400/50 hover:bg-amber-400/15 disabled:opacity-35 cursor-pointer sm:h-8 sm:w-8"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </motion.button>
                        <span className="min-w-[2.75rem] overflow-hidden text-center font-mono text-sm font-bold tabular-nums text-white">
                          <AnimatePresence mode="popLayout" initial={false}>
                            <motion.span
                              key={localSettings.timePerQuestion}
                              initial={prefersReducedMotion ? false : { y: 8, opacity: 0 }}
                              animate={{ y: 0, opacity: 1 }}
                              exit={prefersReducedMotion ? undefined : { y: -8, opacity: 0 }}
                              transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                              className="inline-block"
                            >
                              {localSettings.timePerQuestion} s
                            </motion.span>
                          </AnimatePresence>
                        </span>
                        <motion.button
                          type="button"
                          disabled={localSettings.timePerQuestion >= 120}
                          whileTap={
                            localSettings.timePerQuestion < 120 && !prefersReducedMotion
                              ? { scale: 0.9 }
                              : undefined
                          }
                          onClick={() =>
                            queueSettingsUpdate({
                              timePerQuestion: Math.min(120, localSettings.timePerQuestion + 5),
                            })
                          }
                          aria-label="Augmenter le temps par question"
                          className="flex h-10 w-10 items-center justify-center rounded-lg border border-amber-400/35 bg-amber-400/15 text-amber-300 transition-colors hover:bg-amber-400 hover:text-[#090D16] disabled:opacity-35 cursor-pointer sm:h-8 sm:w-8"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </motion.button>
                      </div>
                    ) : (
                      <span className="font-mono text-sm font-bold tabular-nums text-white">
                        {localSettings.timePerQuestion} s
                      </span>
                    )}
                  </div>

                  {/* Categories & Difficulty summary (clickable shortcut for host only) */}
                  {isHost ? (
                    <button
                      type="button"
                      onClick={() => switchViewMode('settings')}
                      className="group flex min-w-0 items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-white/[0.03] cursor-pointer sm:px-6"
                    >
                      <div className="min-w-0">
                        <span className="block truncate text-xs font-semibold text-[#EFEFF1]">
                          {selectedSet.size}/{totalKnownCategories} catégories
                          {localSettings.ravusMode && (
                            <span className="ml-1.5 text-amber-400">· Mode Ravus</span>
                          )}
                        </span>
                        <span className="block truncate text-[11px] text-slate-400">
                          {difficultySummary}
                        </span>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-amber-400" />
                    </button>
                  ) : (
                    <div className="flex min-w-0 items-center justify-between gap-3 px-4 py-3 text-left sm:px-6">
                      <div className="min-w-0">
                        <span className="block truncate text-xs font-semibold text-[#EFEFF1]">
                          {selectedSet.size}/{totalKnownCategories} catégories
                          {localSettings.ravusMode && (
                            <span className="ml-1.5 text-amber-400">· Mode Ravus</span>
                          )}
                        </span>
                        <span className="block truncate text-[11px] text-slate-400">
                          {difficultySummary}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </section>
            )}

            {startError && (
              <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
                {startError}
              </div>
            )}

            {/* Mobile Tab Switcher (Gagnants / Joueurs vs Chat) */}
            <div className={`relative grid grid-cols-2 gap-1 rounded-xl border p-1 lg:hidden ${
              isStreamerMode
                ? 'border-[#9146FF]/30 bg-[#151223]'
                : 'border-white/10 bg-[#0A0E19]'
            }`}>
              <button
                type="button"
                onClick={() => setMobileTab('players')}
                className={`relative z-10 flex min-h-[42px] items-center justify-center gap-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  mobileTab === 'players'
                    ? isStreamerMode
                      ? 'text-white'
                      : 'text-[#090D16]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {mobileTab === 'players' && (
                  <motion.span
                    layoutId="lobby-mobile-tab-indicator"
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 460, damping: 32 }
                    }
                    className={`absolute inset-0 -z-10 rounded-lg ${
                      isStreamerMode ? 'bg-[#9146FF]' : 'bg-amber-400'
                    }`}
                  />
                )}
                {isStreamerMode ? (
                  <>
                    <Trophy className="h-4 w-4" />
                    <span>Gagnants ({winnerHistory.length})</span>
                  </>
                ) : (
                  <>
                    <Users className="h-4 w-4" />
                    <span>Joueurs ({connectedCount})</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setMobileTab('chat')}
                className={`relative z-10 flex min-h-[42px] items-center justify-center gap-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  mobileTab === 'chat'
                    ? isStreamerMode
                      ? 'text-white'
                      : 'text-[#090D16]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {mobileTab === 'chat' && (
                  <motion.span
                    layoutId="lobby-mobile-tab-indicator"
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 460, damping: 32 }
                    }
                    className={`absolute inset-0 -z-10 rounded-lg ${
                      isStreamerMode ? 'bg-[#9146FF]' : 'bg-amber-400'
                    }`}
                  />
                )}
                <MessageSquare className="h-4 w-4" />
                <span>
                  {isStreamerMode
                    ? `Chat Twitch (${userMessagesCount})`
                    : `Chat (${userMessagesCount})`}
                </span>
              </button>
            </div>

            {/* SPACIOUS 2-COLUMN SALON (DESKTOP) / TABBED (MOBILE) */}
            <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-12 lg:items-stretch">
              {isStreamerMode ? (
                /* Streamer Mode: Sober & Refined Winner History Panel */
                <section
                  className={`streamer-surface min-w-0 flex-col rounded-2xl lg:col-span-7 lg:h-[420px] ${
                    mobileTab === 'players' ? 'flex' : 'hidden lg:flex'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-4 py-3.5 sm:px-6 sm:py-4">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-400/25 bg-amber-400/10 text-amber-300">
                        <Trophy className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <h2 className="font-display text-base font-bold text-[#EFEFF1]">
                          Historique des gagnants
                        </h2>
                        <p className="truncate text-xs text-[#9E9EAD]">
                          Palmarès récent sur #{room.streamerChannel}
                        </p>
                      </div>
                    </div>

                    <span className="shrink-0 font-mono text-xs font-medium tabular-nums text-[#ADADB8]">
                      {winnerHistory.length === 0
                        ? 'Aucune partie'
                        : `${winnerHistory.length} partie${winnerHistory.length > 1 ? 's' : ''}`}
                    </span>
                  </div>

                  {winnerHistory.length === 0 ? (
                    <div className="flex flex-1 flex-col items-center justify-center px-6 py-10 text-center">
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#9146FF]/25 bg-[#9146FF]/10 text-[#B98CFF]">
                        <Crown className="h-5 w-5" />
                      </div>
                      <p className="mt-3.5 font-display text-sm font-bold text-[#EFEFF1]">
                        Aucun gagnant enregistré pour le moment
                      </p>
                      <p className="mt-1 max-w-sm text-xs leading-relaxed text-[#9E9EAD]">
                        À la fin de chaque partie, le vainqueur et son score s’afficheront ici automatiquement.
                      </p>
                    </div>
                  ) : (
                    <ol className="flex-1 divide-y divide-white/[0.06] overflow-y-auto px-2 py-1 sm:px-3">
                      {winnerHistory.map((entry, idx) => {
                        const isLatest = idx === 0;
                        return (
                          <li
                            key={entry.id}
                            className={`flex items-center justify-between gap-3 rounded-xl px-3 py-3 transition-colors ${
                              isLatest ? 'bg-amber-400/[0.05]' : 'hover:bg-white/[0.025]'
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <span
                                className={`flex w-6 shrink-0 items-center justify-center font-mono text-xs font-bold tabular-nums ${
                                  isLatest ? 'text-amber-300' : 'text-[#848496]'
                                }`}
                                title={isLatest ? 'Dernier vainqueur' : `Partie #${idx + 1}`}
                              >
                                {isLatest ? (
                                  <Crown className="h-4 w-4 text-amber-400" />
                                ) : (
                                  `#${idx + 1}`
                                )}
                              </span>

                              <WinnerAvatar entry={entry} highlight={isLatest} />

                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <p className="truncate font-display text-sm font-bold text-[#EFEFF1]">
                                    {entry.winnerNickname}
                                  </p>
                                  {isLatest && (
                                    <span className="shrink-0 font-mono text-[10px] font-semibold uppercase tracking-wider text-amber-300/90">
                                      Dernier
                                    </span>
                                  )}
                                </div>

                                <p className="mt-0.5 truncate text-xs text-[#9E9EAD] tabular-nums">
                                  {entry.playedQuestionsCount} q.
                                  <span aria-hidden="true" className="mx-1.5 text-white/20">·</span>
                                  {entry.totalParticipants} participant{entry.totalParticipants > 1 ? 's' : ''}
                                  <span aria-hidden="true" className="mx-1.5 text-white/20">·</span>
                                  {formatRelativeEndedAt(entry.endedAt)}
                                </p>
                              </div>
                            </div>

                            <div className="shrink-0 text-right">
                              <p
                                className={`font-mono text-sm font-extrabold tabular-nums ${
                                  isLatest ? 'text-amber-300' : 'text-[#D8C8FF]'
                                }`}
                              >
                                {entry.winnerScore.toLocaleString('fr-FR')} pts
                              </p>
                              {entry.runnerUpNickname && (
                                <p className="mt-0.5 max-w-[140px] truncate text-[11px] text-[#848496] tabular-nums">
                                  2e · {entry.runnerUpNickname}
                                </p>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </section>
              ) : (
                /* Normal Mode: Connected Players Roster (Matte Hairline Layout, Zero Nested Cards) */
                <section
                  className={`arcade-surface min-w-0 flex-col overflow-hidden rounded-2xl lg:col-span-7 lg:h-[440px] ${
                    mobileTab === 'players' ? 'flex h-[min(440px,54vh)] min-h-[320px]' : 'hidden lg:flex'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-4 py-3.5 sm:px-6 sm:py-4">
                    <div className="min-w-0">
                      <h1 className="font-display text-base font-bold text-[#EFEFF1]">
                        Salon d’attente
                      </h1>
                      <p className="truncate text-xs text-slate-400">
                        Joueurs prêts pour le lancement
                      </p>
                    </div>

                    <div className="flex shrink-0 items-baseline gap-1.5">
                      <AnimatePresence mode="popLayout" initial={false}>
                        <motion.span
                          key={connectedCount}
                          initial={prefersReducedMotion ? false : { y: -10, opacity: 0, scale: 0.85 }}
                          animate={{ y: 0, opacity: 1, scale: 1 }}
                          exit={prefersReducedMotion ? undefined : { y: 10, opacity: 0, scale: 0.85 }}
                          transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                          className="font-mono text-2xl font-extrabold tabular-nums text-amber-400"
                        >
                          {connectedCount}
                        </motion.span>
                      </AnimatePresence>
                      <span className="text-xs font-medium text-slate-400">
                        joueur{connectedCount > 1 ? 's' : ''}
                      </span>
                    </div>
                  </div>

                  <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6">
                    <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-2.5">
                      <AnimatePresence mode="popLayout" initial={false}>
                        {displayedPlayers.map((p) => {
                          const isMe = p.id === currentPlayerId;
                          const initials = p.nickname.trim().slice(0, 2).toUpperCase();
                          const swatch = getPlayerSwatch(p.nickname);

                          return (
                            <motion.li
                              key={p.id}
                              layout={!prefersReducedMotion && !isMobilePerf && displayedPlayers.length <= 16}
                              initial={
                                prefersReducedMotion
                                  ? { opacity: 0 }
                                  : { opacity: 0, scale: 0.94, y: 8 }
                              }
                              animate={{
                                opacity: p.connected ? 1 : 0.45,
                                scale: 1,
                                y: 0,
                              }}
                              exit={
                                prefersReducedMotion
                                  ? { opacity: 0 }
                                  : { opacity: 0, scale: 0.92, y: -6 }
                              }
                              whileHover={
                                p.connected && !prefersReducedMotion ? { y: -1 } : undefined
                              }
                              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                              className={`group flex min-w-0 items-center justify-between gap-2.5 rounded-lg px-3 py-2.5 transition-colors ${
                                isMe
                                  ? 'bg-sky-400/[0.08] ring-1 ring-inset ring-sky-400/25'
                                  : 'bg-white/[0.03] hover:bg-white/[0.06]'
                              }`}
                            >
                              <div className="flex min-w-0 items-center gap-3">
                                <span
                                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg font-display text-xs font-extrabold shadow-[inset_0_1px_0_rgba(255,255,255,0.28)] transition-transform duration-150 group-hover:-rotate-6 group-hover:scale-105 ${swatch}`}
                                >
                                  {initials}
                                </span>
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-semibold text-[#EFEFF1]">
                                    {p.nickname}
                                  </p>
                                  <div className="mt-0.5 flex items-center gap-1.5 text-[11px]">
                                    {p.isHost && (
                                      <span className="inline-flex items-center gap-1 font-semibold text-amber-400">
                                        <Crown className="h-3 w-3" />
                                        <span>Hôte</span>
                                      </span>
                                    )}
                                    {isMe && !p.isHost && (
                                      <span className="font-semibold text-sky-400">Vous</span>
                                    )}
                                    {!p.isHost && !isMe && p.connected && (
                                      <span className="text-slate-400">Prêt</span>
                                    )}
                                    {!p.connected && (
                                      <span className="text-slate-500">Hors ligne</span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {isHost && !p.isHost && (
                                <button
                                  type="button"
                                  onClick={() => onKickPlayer(p.id)}
                                  title={`Exclure ${p.nickname}`}
                                  className="inline-flex min-h-[40px] items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium text-slate-400 transition-colors hover:bg-rose-500/15 hover:text-rose-300 lg:min-h-[32px] lg:px-2 lg:opacity-65 lg:group-hover:opacity-100 lg:focus-visible:opacity-100 shrink-0 cursor-pointer"
                                >
                                  <UserMinus className="h-3.5 w-3.5" />
                                  <span>Exclure</span>
                                </button>
                              )}
                            </motion.li>
                          );
                        })}
                      </AnimatePresence>

                      {/* Clean Empty Seats so small lobbies feel welcoming instead of empty void */}
                      {!allPlayersOpen &&
                        displayedPlayers.length < 4 &&
                        Array.from({ length: 4 - displayedPlayers.length }).map((_, seatIdx) => (
                          <li key={`empty-seat-${seatIdx}`} className="min-w-0">
                            <button
                              type="button"
                              onClick={handleCopyCode}
                              className="flex w-full items-center gap-3 rounded-lg border border-dashed border-white/[0.08] px-3 py-2.5 text-left transition-colors hover:border-amber-400/30 hover:bg-white/[0.02] cursor-pointer"
                            >
                              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-dashed border-white/[0.1] text-slate-600">
                                <Plus className="h-3.5 w-3.5" />
                              </span>
                              <div className="min-w-0">
                                <p className="truncate text-xs font-medium text-slate-400">
                                  Place libre
                                </p>
                                <p className="truncate text-[11px] text-slate-500">
                                  {copiedCode
                                    ? 'Code copié !'
                                    : `Inviter avec le code ${room.code}`}
                                </p>
                              </div>
                            </button>
                          </li>
                        ))}
                    </ul>
                  </div>

                  {room.totalPlayersCount > room.players.length && (
                    <div className="border-t border-white/[0.08] bg-[#0B0F1A]/65 px-4 py-3 sm:px-6">
                      {!allPlayersOpen ? (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs text-slate-400 tabular-nums">
                            + {room.totalPlayersCount - room.players.length} autres joueurs prêts dans le salon
                          </p>
                          {onListLobbyPlayers && (
                              <button
                                type="button"
                                disabled={loadingExtraPlayers}
                                onClick={() =>
                                  void fetchLobbyPlayersPage({ search: '', offset: 0, append: false })
                                }
                                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.05] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-white/25 hover:bg-white/[0.09] cursor-pointer disabled:opacity-50 sm:min-h-0"
                              >
                                <Search className="h-3.5 w-3.5" />
                                <span>
                                  {loadingExtraPlayers
                                    ? 'Chargement...'
                                    : `Rechercher / voir tout (${room.totalPlayersCount})`}
                                </span>
                              </button>
                            )}
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2">
                            <div className="relative min-w-[180px] flex-1">
                              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                              <input
                                type="text"
                                value={playerSearch}
                                onChange={(e) => setPlayerSearch(e.target.value)}
                                placeholder="Rechercher un joueur par pseudo..."
                                className="min-h-[42px] w-full rounded-lg border border-white/15 bg-[#080B12] py-1.5 pl-8 pr-3 text-base text-white placeholder:text-slate-500 focus:border-amber-400/70 focus:outline-none sm:min-h-0 sm:text-xs"
                              />
                            </div>
                            {extraPlayersTotal !== null &&
                              extraPlayers &&
                              extraPlayers.length < extraPlayersTotal && (
                                <button
                                  type="button"
                                  disabled={loadingExtraPlayers}
                                  onClick={() =>
                                    void fetchLobbyPlayersPage({
                                      search: playerSearch,
                                      offset: extraPlayers.length,
                                      append: true,
                                    })
                                  }
                                  className="min-h-[40px] rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/10 cursor-pointer disabled:opacity-50 sm:min-h-0 sm:px-2.5"
                                >
                                  Charger + ({extraPlayers.length}/{extraPlayersTotal})
                                </button>
                              )}
                            <button
                              type="button"
                              onClick={() => setAllPlayersOpen(false)}
                              className="min-h-[40px] rounded-lg border border-white/10 px-3 py-1.5 text-xs text-slate-400 hover:text-white cursor-pointer sm:min-h-0 sm:px-2.5"
                            >
                              Aperçu ({room.players.length})
                            </button>
                          </div>
                        )}
                    </div>
                  )}
                </section>
              )}

              {/* Live Chat */}
              <div
                className={`min-w-0 lg:col-span-5 ${
                  mobileTab === 'chat' ? 'block' : 'hidden lg:block'
                }`}
              >
                <LobbyChat
                  messages={chatMessages}
                  currentPlayerId={currentPlayerId}
                  onSendMessage={onSendChat}
                  streamerMode={isStreamerMode}
                  streamerChannel={room.streamerChannel}
                  chatLocked={Boolean(room.chatLocked)}
                />
              </div>
            </div>
          </motion.div>
        ) : (
          <LobbySettingsView
            room={room}
            localSettings={localSettings}
            isHost={isHost}
            hostNickname={hostNickname}
            connectedPlayersCount={connectedCount}
            saveStatus={saveStatus}
            starting={starting}
            startError={startError}
            onBackToSalon={() => switchViewMode('salon')}
            onQueueUpdate={queueSettingsUpdate}
            onStartGame={handleStart}
          />
        )}
    </main>
  );
}
