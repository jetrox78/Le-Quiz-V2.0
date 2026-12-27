import {
  AlertTriangle,
  Ban,
  Check,
  ChevronRight,
  Clock,
  Copy,
  Crown,
  Eraser,
  Eye,
  EyeOff,
  FastForward,
  Loader2,
  Lock,
  Megaphone,
  MessageSquare,
  MessageSquareOff,
  Minus,
  Pause,
  Play,
  Plus,
  Power,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  ShieldBan,
  ShieldCheck,
  SkipForward,
  Trash2,
  Unlock,
  UserCheck,
  UserX,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { IpBanRecord } from '../../shared/types.ts';
import type {
  AdminFetchFn,
  AdminIpBansResponse,
  AdminRoomDetail,
  AdminRoomPlayerDetail,
  AdminRoomSummary,
  AdminRoomsSnapshot,
} from './types.ts';
import { PHASE_LABELS } from './types.ts';
import {
  AnimatedBadgeCount,
  EASE_OUT_EXPO,
  SPRING_PLAYFUL,
  SegmentedControl,
  formatCountdownSec,
  formatNumber,
  formatRelativeTime,
  formatTime,
  maskCode,
} from './utils.tsx';

type RoomFilter = 'active' | 'playing' | 'lobby' | 'idle' | 'all';
type InspectorTab = 'players' | 'chat' | 'moderation' | 'settings';
type ModerationMode = 'kick' | 'ban';
type BanDurationKey = '1h' | '24h' | '7d' | 'perm';

const QUICK_ANNOUNCEMENTS = [
  'Pause technique de 2 minutes !',
  'Merci de rester respectueux dans le chat.',
  'Attention, pas de spoil svp !',
  'Prochaine question dans un instant !',
];

const MODERATION_REASON_PRESETS = [
  'Pseudo inapproprié',
  'Spam / perturbation',
  'Propos irrespectueux',
  'Triche / anti-jeu',
];

const BAN_DURATIONS: Array<{ key: BanDurationKey; label: string }> = [
  { key: '1h', label: '1 heure' },
  { key: '24h', label: '24 heures' },
  { key: '7d', label: '7 jours' },
  { key: 'perm', label: 'Permanent' },
];

const LIVE_TIME_PRESETS = [10, 15, 20, 30, 45, 60];

function maskIp(ip: string | undefined, discreet: boolean): string {
  if (!ip) return 'Indisponible';
  if (!discreet) return ip;
  if (ip.includes('.')) {
    const parts = ip.split('.');
    return `${parts[0]}.${parts[1]}.•.•`;
  }
  return `${ip.slice(0, 6)}••••`;
}

function formatBanExpiry(expiresAt: number | null | undefined): string {
  if (!expiresAt) return 'Permanent';
  const diffMs = expiresAt - Date.now();
  if (diffMs <= 0) return 'Expiré';
  const mins = Math.ceil(diffMs / 60_000);
  if (mins < 60) return `${mins} min rest.`;
  const hours = Math.ceil(mins / 60);
  if (hours < 48) return `${hours} h rest.`;
  const days = Math.ceil(hours / 24);
  return `${days} j rest.`;
}

interface AdminLiveTabProps {
  snapshot: AdminRoomsSnapshot | null;
  clockOffsetMs: number;
  selectedCode: string | null;
  discreetMode: boolean;
  broadcastOpen: boolean;
  onBroadcastOpenChange: (open: boolean) => void;
  onSelectCode: (code: string | null) => void;
  onRefreshRooms: () => void;
  onJumpToQuestionId: (shortId: string) => void;
  adminFetch: AdminFetchFn;
  pushToast: (kind: 'success' | 'error' | 'info' | 'ravus', message: string) => void;
}

interface ModerationTargetState {
  roomCode: string;
  player: AdminRoomPlayerDetail;
  mode: ModerationMode;
}

export function AdminLiveTab({
  snapshot,
  clockOffsetMs,
  selectedCode,
  discreetMode,
  broadcastOpen,
  onBroadcastOpenChange,
  onSelectCode,
  onRefreshRooms,
  onJumpToQuestionId,
  adminFetch,
  pushToast,
}: AdminLiveTabProps) {
  const [filter, setFilter] = useState<RoomFilter>('active');
  const [search, setSearch] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [broadcastText, setBroadcastText] = useState('');
  const [sendingBroadcast, setSendingBroadcast] = useState(false);
  const [confirmCleanup, setConfirmCleanup] = useState(false);
  const [cleaningUp, setCleaningUp] = useState(false);

  const [detail, setDetail] = useState<AdminRoomDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('players');
  const [playerSearch, setPlayerSearch] = useState('');
  const [roomMessage, setRoomMessage] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [confirmClose, setConfirmClose] = useState(false);
  const [confirmClearChat, setConfirmClearChat] = useState(false);
  const [revealAnswer, setRevealAnswer] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [scoreEditPlayerId, setScoreEditPlayerId] = useState<string | null>(null);
  const [customScoreDelta, setCustomScoreDelta] = useState('');

  // Moderation modal state (Kick vs IP Ban)
  const [modTarget, setModTarget] = useState<ModerationTargetState | null>(null);
  const [modReason, setModReason] = useState('');
  const [banDuration, setBanDuration] = useState<BanDurationKey>('perm');
  const [modSubmitting, setModSubmitting] = useState(false);

  // Local preview of the player-facing floating announcement banner
  const [previewBanner, setPreviewBanner] = useState<{ text: string; global: boolean } | null>(null);

  useEffect(() => {
    if (!previewBanner) return;
    const t = window.setTimeout(() => setPreviewBanner(null), 7000);
    return () => window.clearTimeout(t);
  }, [previewBanner]);

  // Global IP Bans drawer/modal state
  const [bansModalOpen, setBansModalOpen] = useState(false);
  const [ipBans, setIpBans] = useState<IpBanRecord[]>([]);
  const [bansLoading, setBansLoading] = useState(false);
  const [banSearch, setBanSearch] = useState('');
  const [manualBanIp, setManualBanIp] = useState('');
  const [manualBanNick, setManualBanNick] = useState('');
  const [manualBanReason, setManualBanReason] = useState('');
  const [manualBanDuration, setManualBanDuration] = useState<BanDurationKey>('perm');
  const [manualBanBusy, setManualBanBusy] = useState(false);

  const rooms = snapshot?.rooms ?? [];
  const summary = snapshot?.summary ?? {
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

  const activeBansBadge =
    ipBans.length > 0 ? ipBans.length : (snapshot?.activeIpBansCount ?? 0);

  // Single lightweight 500ms tick for live countdowns & closing timers
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);

  const syncedNow = nowMs + clockOffsetMs;

  // Reset inspector UI state when changing room
  useEffect(() => {
    setConfirmClose(false);
    setConfirmClearChat(false);
    setRevealAnswer(false);
    setPlayerSearch('');
    setRoomMessage('');
    setScoreEditPlayerId(null);
    if (!selectedCode) {
      setDetail(null);
    }
  }, [selectedCode]);

  useEffect(() => {
    if (discreetMode) setRevealAnswer(false);
  }, [discreetMode]);

  const fetchDetail = useCallback(
    async (code: string, signal?: AbortSignal, silent = false) => {
      if (!silent) setDetailLoading(true);
      const res = await adminFetch<AdminRoomDetail>(
        `/api/admin/rooms/${encodeURIComponent(code)}`,
        { signal },
      );
      if (signal?.aborted) return;
      if (!silent) setDetailLoading(false);
      if (res.ok) {
        setDetail(res.data);
      } else if (res.status === 404) {
        setDetail(null);
        onSelectCode(null);
      }
    },
    [adminFetch, onSelectCode],
  );

  const fetchIpBans = useCallback(
    async (signal?: AbortSignal) => {
      setBansLoading(true);
      const res = await adminFetch<AdminIpBansResponse>('/api/admin/bans', { signal });
      if (signal?.aborted) return;
      setBansLoading(false);
      if (res.ok) {
        setIpBans(res.data.items);
      }
    },
    [adminFetch],
  );

  useEffect(() => {
    if (!selectedCode) return;
    const ctrl = new AbortController();
    void fetchDetail(selectedCode, ctrl.signal, false);
    const interval = window.setInterval(() => {
      void fetchDetail(selectedCode, ctrl.signal, true);
    }, 2500);
    return () => {
      ctrl.abort();
      window.clearInterval(interval);
    };
  }, [selectedCode, fetchDetail]);

  // Hydrate IP bans when opening bans modal or moderation tab
  useEffect(() => {
    if (!bansModalOpen && inspectorTab !== 'moderation') return;
    const ctrl = new AbortController();
    void fetchIpBans(ctrl.signal);
    return () => ctrl.abort();
  }, [bansModalOpen, inspectorTab, fetchIpBans]);

  const filteredRooms = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rooms.filter((r) => {
      if (filter === 'active') {
        if (r.isIdleEmpty || (r.isTestRoom && r.humanConnectedCount === 0)) return false;
      } else if (filter === 'playing') {
        if (r.isTestRoom || r.phase === 'LOBBY' || r.phase === 'FINISHED' || r.isIdleEmpty) {
          return false;
        }
      } else if (filter === 'lobby') {
        if (r.isTestRoom || r.phase !== 'LOBBY' || r.isIdleEmpty) return false;
      } else if (filter === 'idle') {
        if (!r.isIdleEmpty && !r.isTestRoom && !r.isTestGame) return false;
      }
      if (!q) return true;
      return (
        r.code.toLowerCase().includes(q) ||
        r.hostName.toLowerCase().includes(q) ||
        (r.streamerChannel ?? '').toLowerCase().includes(q)
      );
    });
  }, [rooms, filter, search]);

  const idleCount = useMemo(
    () => rooms.filter((r) => r.isIdleEmpty || r.isTestRoom || r.isTestGame).length,
    [rooms],
  );

  const selectedSummary: AdminRoomSummary | null = useMemo(() => {
    if (!selectedCode) return null;
    return rooms.find((r) => r.code === selectedCode) ?? detail?.room ?? null;
  }, [rooms, selectedCode, detail]);

  const filteredPlayers = useMemo(() => {
    const list = detail?.players ?? [];
    const q = playerSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (p) =>
        p.nickname.toLowerCase().includes(q) ||
        (p.twitchLogin ?? '').toLowerCase().includes(q) ||
        (!discreetMode && (p.ip ?? '').toLowerCase().includes(q)),
    );
  }, [detail?.players, playerSearch, discreetMode]);

  const filteredBans = useMemo(() => {
    const q = banSearch.trim().toLowerCase();
    if (!q) return ipBans;
    return ipBans.filter(
      (b) =>
        b.ip.toLowerCase().includes(q) ||
        (b.nickname ?? '').toLowerCase().includes(q) ||
        (b.reason ?? '').toLowerCase().includes(q),
    );
  }, [ipBans, banSearch]);

  const handleCopy = (text: string) => {
    if (!navigator.clipboard) return;
    void navigator.clipboard.writeText(text).then(() => {
      setCopiedCode(text);
      window.setTimeout(() => setCopiedCode(null), 1400);
    });
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = broadcastText.trim();
    if (!trimmed) return;
    setSendingBroadcast(true);
    const res = await adminFetch<{ ok: true; sentRoomsCount: number }>(
      '/api/admin/rooms/broadcast',
      { method: 'POST', body: { message: trimmed } },
    );
    setSendingBroadcast(false);
    if (res.ok) {
      pushToast(
        'success',
        res.data.sentRoomsCount > 0
          ? `Annonce diffusée dans ${res.data.sentRoomsCount} salon${res.data.sentRoomsCount > 1 ? 's' : ''}.`
          : 'Aucun salon actif avec des joueurs à notifier.',
      );
      setBroadcastText('');
      onBroadcastOpenChange(false);
    } else {
      pushToast('error', res.error);
    }
  };

  const handleCleanupEmpty = async () => {
    setCleaningUp(true);
    const res = await adminFetch<{ ok: true; closedCount: number }>(
      '/api/admin/rooms/cleanup-empty',
      { method: 'POST' },
    );
    setCleaningUp(false);
    setConfirmCleanup(false);
    if (res.ok) {
      pushToast(
        'info',
        res.data.closedCount > 0
          ? `${res.data.closedCount} salon${res.data.closedCount > 1 ? 's' : ''} vide${res.data.closedCount > 1 ? 's' : ''} fermé${res.data.closedCount > 1 ? 's' : ''}.`
          : 'Aucun salon vide à fermer.',
      );
      onRefreshRooms();
    } else {
      pushToast('error', res.error);
    }
  };

  type LiveAction =
    | 'skip'
    | 'reveal'
    | 'next'
    | 'pause'
    | 'resume'
    | 'extend-time'
    | 'reduce-time'
    | 'toggle-lock'
    | 'toggle-chat-lock'
    | 'clear-chat'
    | 'close'
    | 'reset-test';

  const handleRoomAction = async (code: string, action: LiveAction) => {
    setBusyAction(action);
    const res = await adminFetch<{
      ok: true;
      locked?: boolean;
      chatLocked?: boolean;
      paused?: boolean;
    }>(`/api/admin/rooms/${encodeURIComponent(code)}/action`, {
      method: 'POST',
      body: { action },
    });
    setBusyAction(null);
    setConfirmClose(false);
    setConfirmClearChat(false);
    if (res.ok) {
      const msgMap: Record<LiveAction, string> = {
        skip: 'Question remplacée par une nouvelle.',
        reveal: 'Réponse révélée au salon.',
        next: 'Passage à la question suivante.',
        pause: 'Partie mise en pause.',
        resume: 'Chrono relancé !',
        'extend-time': '+15 secondes ajoutées au chrono.',
        'reduce-time': '10 secondes retirées du chrono.',
        'toggle-lock': res.data.locked
          ? 'Entrées du salon verrouillées.'
          : 'Salon rouvert aux nouveaux joueurs.',
        'toggle-chat-lock': res.data.chatLocked
          ? 'Chat temporairement verrouillé.'
          : 'Chat réouvert.',
        'clear-chat': 'Chat effacé.',
        close: `Salon ${maskCode(code, discreetMode)} fermé.`,
        'reset-test': 'Salon TEST réinitialisé.',
      };
      pushToast(action === 'close' ? 'info' : 'success', msgMap[action]);
      if (action === 'close') {
        onSelectCode(null);
        setDetail(null);
      } else {
        void fetchDetail(code, undefined, true);
      }
      onRefreshRooms();
    } else {
      pushToast('error', res.error);
    }
  };

  const handleSendRoomMessage = async (e: React.FormEvent | null, code: string, presetText?: string) => {
    if (e) e.preventDefault();
    const trimmed = (presetText ?? roomMessage).trim();
    if (!trimmed) return;
    setSendingMsg(true);
    const res = await adminFetch<{ ok: true }>(
      `/api/admin/rooms/${encodeURIComponent(code)}/message`,
      { method: 'POST', body: { message: trimmed } },
    );
    setSendingMsg(false);
    if (res.ok) {
      if (!presetText) setRoomMessage('');
      pushToast('success', 'Annonce admin diffusée au salon.');
      void fetchDetail(code, undefined, true);
    } else {
      pushToast('error', res.error);
    }
  };

  const openModerationModal = (
    roomCode: string,
    player: AdminRoomPlayerDetail,
    mode: ModerationMode,
  ) => {
    setModTarget({ roomCode, player, mode });
    setModReason('');
    setBanDuration('perm');
  };

  const handleConfirmModeration = async () => {
    if (!modTarget) return;
    setModSubmitting(true);
    const { roomCode, player, mode } = modTarget;
    if (mode === 'kick') {
      const res = await adminFetch<{ ok: true }>(
        `/api/admin/rooms/${encodeURIComponent(roomCode)}/kick`,
        {
          method: 'POST',
          body: { playerId: player.id, reason: modReason.trim() || undefined },
        },
      );
      setModSubmitting(false);
      if (res.ok) {
        pushToast('info', `${player.nickname} a été expulsé de cette partie.`);
        setModTarget(null);
        void fetchDetail(roomCode, undefined, true);
        onRefreshRooms();
      } else {
        pushToast('error', res.error);
      }
    } else {
      const res = await adminFetch<{ ok: true; ban: IpBanRecord }>(
        `/api/admin/rooms/${encodeURIComponent(roomCode)}/ban`,
        {
          method: 'POST',
          body: {
            playerId: player.id,
            reason: modReason.trim() || undefined,
            duration: banDuration,
          },
        },
      );
      setModSubmitting(false);
      if (res.ok) {
        pushToast('success', `${player.nickname} a été banni IP du site.`);
        setModTarget(null);
        void fetchDetail(roomCode, undefined, true);
        void fetchIpBans();
        onRefreshRooms();
      } else {
        pushToast('error', res.error);
      }
    }
  };

  const handleUnkick = async (code: string, playerId: string, nickname: string) => {
    setBusyAction(`unkick-${playerId}`);
    const res = await adminFetch<{ ok: true }>(
      `/api/admin/rooms/${encodeURIComponent(code)}/unkick`,
      { method: 'POST', body: { playerId } },
    );
    setBusyAction(null);
    if (res.ok) {
      pushToast('success', `${nickname} peut de nouveau rejoindre le salon.`);
      void fetchDetail(code, undefined, true);
      onRefreshRooms();
    } else {
      pushToast('error', res.error);
    }
  };

  const handleUnbanIp = async (ban: IpBanRecord) => {
    setBusyAction(`unban-${ban.id}`);
    const res = await adminFetch<{ ok: true }>(
      `/api/admin/bans/${encodeURIComponent(ban.id)}`,
      { method: 'DELETE' },
    );
    setBusyAction(null);
    if (res.ok) {
      setIpBans((prev) => prev.filter((b) => b.id !== ban.id));
      pushToast('info', `IP ${maskIp(ban.ip, discreetMode)} débannie.`);
      onRefreshRooms();
    } else {
      pushToast('error', res.error);
    }
  };

  const handleManualBanSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ip = manualBanIp.trim();
    if (!ip) return;
    setManualBanBusy(true);
    const res = await adminFetch<{ ok: true; ban: IpBanRecord }>('/api/admin/bans', {
      method: 'POST',
      body: {
        ip,
        nickname: manualBanNick.trim() || undefined,
        reason: manualBanReason.trim() || undefined,
        duration: manualBanDuration,
      },
    });
    setManualBanBusy(false);
    if (res.ok) {
      setManualBanIp('');
      setManualBanNick('');
      setManualBanReason('');
      setIpBans((prev) => [res.data.ban, ...prev.filter((b) => b.ip !== res.data.ban.ip)]);
      pushToast('success', `IP ${maskIp(res.data.ban.ip, discreetMode)} bannie du site.`);
      onRefreshRooms();
    } else {
      pushToast('error', res.error);
    }
  };

  const handleAdjustScore = async (code: string, playerId: string, nickname: string, delta: number) => {
    if (!Number.isFinite(delta) || delta === 0) return;
    setBusyAction(`score-${playerId}`);
    const res = await adminFetch<{ ok: true; score: number }>(
      `/api/admin/rooms/${encodeURIComponent(code)}/adjust-score`,
      { method: 'POST', body: { playerId, delta } },
    );
    setBusyAction(null);
    if (res.ok) {
      setCustomScoreDelta('');
      pushToast(
        'success',
        `${nickname} : ${delta > 0 ? `+${delta}` : delta} pts (${res.data.score} pts).`,
      );
      void fetchDetail(code, undefined, true);
    } else {
      pushToast('error', res.error);
    }
  };

  const handlePromoteHost = async (code: string, playerId: string, nickname: string) => {
    setBusyAction(`host-${playerId}`);
    const res = await adminFetch<{ ok: true }>(
      `/api/admin/rooms/${encodeURIComponent(code)}/promote-host`,
      { method: 'POST', body: { playerId } },
    );
    setBusyAction(null);
    if (res.ok) {
      pushToast('success', `${nickname} est désormais l’hôte du salon.`);
      void fetchDetail(code, undefined, true);
      onRefreshRooms();
    } else {
      pushToast('error', res.error);
    }
  };

  const handleUpdateLiveSettings = async (
    code: string,
    patch: { timePerQuestion?: number; advanceMode?: 'auto' | 'manual'; speedBonus?: boolean },
  ) => {
    setBusyAction('settings');
    const res = await adminFetch<{ ok: true }>(
      `/api/admin/rooms/${encodeURIComponent(code)}/settings`,
      { method: 'POST', body: patch },
    );
    setBusyAction(null);
    if (res.ok) {
      pushToast('success', 'Réglages mis à jour en direct.');
      void fetchDetail(code, undefined, true);
      onRefreshRooms();
    } else {
      pushToast('error', res.error);
    }
  };

  const renderInspectorContent = (room: AdminRoomSummary) => {
    const isLiveQ = room.phase === 'QUESTION';
    const isReveal = room.phase === 'REVEAL';
    const isPaused = Boolean(room.paused);
    const title =
      room.mode === 'streamer' && room.streamerChannel
        ? `#${room.streamerChannel}`
        : `Salon ${maskCode(room.code, discreetMode)}`;
    const targetEnd = isLiveQ ? room.questionEndsAt : room.countdownEndsAt;
    const startRef = isLiveQ ? room.questionStartedAt : null;
    let timeRatio = 0;
    if (isLiveQ && startRef && targetEnd && targetEnd > startRef) {
      const remMs = isPaused ? (room.pausedRemainingMs ?? 0) : targetEnd - syncedNow;
      timeRatio = Math.max(0, Math.min(1, remMs / (targetEnd - startRef)));
    }
    const answerRatio =
      room.eligibleAnswerers > 0
        ? Math.max(0, Math.min(1, room.answeredCount / room.eligibleAnswerers))
        : 0;
    const answerHidden = discreetMode && !revealAnswer;
    const kickedList = detail?.kickedPlayers ?? [];

    return (
      <div className="flex h-full flex-col">
        {/* Inspector Header */}
        <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <h3 className="font-mono text-lg font-bold text-white">{title}</h3>
              {!discreetMode && (
                <button
                  type="button"
                  onClick={() => handleCopy(room.code)}
                  className="rounded-md p-1 text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-white cursor-pointer"
                  title="Copier le code"
                >
                  {copiedCode === room.code ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              )}
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                  isPaused
                    ? 'text-amber-300'
                    : isLiveQ
                      ? 'text-emerald-400'
                      : isReveal
                        ? 'text-amber-400'
                        : 'text-slate-400'
                }`}
              >
                {isPaused ? (
                  <>
                    <Pause className="h-3 w-3" />
                    En pause
                  </>
                ) : (
                  <>
                    {isLiveQ && <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />}
                    {PHASE_LABELS[room.phase]}
                  </>
                )}
              </span>
              {room.locked && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-300">
                  <Lock className="h-3 w-3" />
                  Verrouillé
                </span>
              )}
              {room.chatLocked && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-300">
                  <MessageSquareOff className="h-3 w-3" />
                  Chat muet
                </span>
              )}
              {room.mode === 'streamer' && (
                <span className="text-xs text-[#A970FF]">· Streamer</span>
              )}
              {room.isTestRoom && <span className="text-xs text-slate-400">· Salon test</span>}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Hôte : {room.hostName}
              {!room.hostConnected && !room.isTestRoom ? ' (hors ligne)' : ''} · Créé{' '}
              {formatRelativeTime(room.createdAt, nowMs)}
              {room.closingAt
                ? ` · Fermeture dans ${formatCountdownSec(room.closingAt, syncedNow)}`
                : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSelectCode(null)}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-white xl:hidden cursor-pointer"
            aria-label="Fermer l’inspecteur"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Compact inline counts */}
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-white/[0.06] bg-white/[0.06] sm:grid-cols-4">
            <div className="bg-[#0B0F1A] px-3 py-2.5">
              <div className="text-[11px] text-slate-500">Connectés</div>
              <div className="mt-0.5 font-mono text-sm font-semibold text-white tabular-nums">
                {room.humanConnectedCount}
              </div>
            </div>
            <div className="bg-[#0B0F1A] px-3 py-2.5">
              <div className="text-[11px] text-slate-500">
                {room.mode === 'streamer'
                  ? 'Viewers Twitch'
                  : room.botCount > 0
                    ? 'Bots'
                    : 'Déconnectés'}
              </div>
              <div className="mt-0.5 font-mono text-sm font-semibold text-slate-200 tabular-nums">
                {room.mode === 'streamer'
                  ? formatNumber(room.twitchViewerCountInRoom)
                  : room.botCount > 0
                    ? room.botCount
                    : room.humanDisconnectedCount}
              </div>
            </div>
            <div className="bg-[#0B0F1A] px-3 py-2.5">
              <div className="text-[11px] text-slate-500">Progression</div>
              <div className="mt-0.5 font-mono text-sm font-semibold text-white tabular-nums">
                {room.currentQuestion > 0 && room.phase !== 'LOBBY'
                  ? `${room.currentQuestion} / ${room.totalQuestions}`
                  : `${room.totalQuestions} Q.`}
              </div>
            </div>
            <div className="bg-[#0B0F1A] px-3 py-2.5">
              <div className="text-[11px] text-slate-500">Mode</div>
              <div className="mt-0.5 truncate text-xs font-semibold text-slate-200">
                {room.advanceMode === 'manual' ? 'Manuel' : 'Auto'}
                {room.autoRavusEligible ? ' · Ravus' : ''}
              </div>
            </div>
          </div>

          {room.autoRavusEligible && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-[#A970FF]/25 bg-[#772CE8]/10 px-3 py-2 text-xs text-[#D6BCFA]">
              <span className="inline-flex items-center gap-1.5">
                <Zap className="h-3.5 w-3.5 text-[#A970FF]" />
                Auto-Ravus actif (partie lancée avec 80+ joueurs)
              </span>
              <span className="font-mono tabular-nums">
                {room.autoRavusPendingCount} en attente
              </span>
            </div>
          )}

          {/* Live Room Action Control Deck */}
          <div className="space-y-2 rounded-xl border border-white/[0.08] bg-[#0B0F1A] p-3">
            <div className="flex flex-wrap items-center gap-2">
              {isLiveQ && (
                <>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.94 }}
                    disabled={busyAction !== null}
                    onClick={() => handleRoomAction(room.code, isPaused ? 'resume' : 'pause')}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer ${
                      isPaused
                        ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                        : 'border-amber-400/40 bg-amber-400/12 text-amber-200 hover:bg-amber-400/20'
                    }`}
                  >
                    {busyAction === 'pause' || busyAction === 'resume' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : isPaused ? (
                      <Play className="h-3.5 w-3.5" />
                    ) : (
                      <Pause className="h-3.5 w-3.5" />
                    )}
                    {isPaused ? 'Reprendre' : 'Pause'}
                  </motion.button>

                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.94 }}
                    disabled={busyAction !== null}
                    onClick={() => handleRoomAction(room.code, 'reduce-time')}
                    title="Retirer 10 secondes"
                    className="inline-flex items-center gap-1 rounded-lg border border-white/[0.09] bg-[#0F1422] px-2 py-1.5 font-mono text-[11px] font-semibold text-slate-200 transition-colors hover:border-white/[0.18] hover:text-white disabled:opacity-50 cursor-pointer"
                  >
                    -10s
                  </motion.button>

                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.94 }}
                    disabled={busyAction !== null}
                    onClick={() => handleRoomAction(room.code, 'extend-time')}
                    title="Ajouter 15 secondes"
                    className="inline-flex items-center gap-1 rounded-lg border border-white/[0.09] bg-[#0F1422] px-2 py-1.5 font-mono text-[11px] font-semibold text-emerald-300 transition-colors hover:border-emerald-400/35 hover:text-emerald-200 disabled:opacity-50 cursor-pointer"
                  >
                    +15s
                  </motion.button>

                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.95 }}
                    disabled={busyAction !== null}
                    onClick={() => handleRoomAction(room.code, 'skip')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.10] bg-[#0F1422] px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-white/[0.18] hover:text-white disabled:opacity-50 cursor-pointer"
                  >
                    {busyAction === 'skip' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <SkipForward className="h-3.5 w-3.5 text-amber-400" />
                    )}
                    Remplacer
                  </motion.button>

                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.95 }}
                    disabled={busyAction !== null}
                    onClick={() => handleRoomAction(room.code, 'reveal')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.10] bg-[#0F1422] px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-white/[0.18] hover:text-white disabled:opacity-50 cursor-pointer"
                  >
                    {busyAction === 'reveal' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Eye className="h-3.5 w-3.5 text-emerald-400" />
                    )}
                    Révéler
                  </motion.button>
                </>
              )}

              {isReveal && (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.95 }}
                  disabled={busyAction !== null}
                  onClick={() => handleRoomAction(room.code, 'next')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-400/12 px-3 py-1.5 text-xs font-semibold text-amber-200 transition-colors hover:bg-amber-400/20 disabled:opacity-50 cursor-pointer"
                >
                  {busyAction === 'next' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <FastForward className="h-3.5 w-3.5" />
                  )}
                  Question suivante
                </motion.button>
              )}

              {!isLiveQ && !isReveal && (
                <span className="text-[11px] text-slate-500">Contrôles de modération rapide</span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-white/[0.06] pt-2">
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                disabled={busyAction !== null}
                onClick={() => handleRoomAction(room.code, 'toggle-lock')}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer ${
                  room.locked
                    ? 'border-amber-400/40 bg-amber-400/12 text-amber-200'
                    : 'border-white/[0.08] bg-[#0F1422] text-slate-300 hover:border-white/[0.16] hover:text-white'
                }`}
              >
                {room.locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                {room.locked ? 'Déverrouiller entrées' : 'Verrouiller entrées'}
              </motion.button>

              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                disabled={busyAction !== null}
                onClick={() => handleRoomAction(room.code, 'toggle-chat-lock')}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer ${
                  room.chatLocked
                    ? 'border-rose-400/40 bg-rose-500/12 text-rose-200'
                    : 'border-white/[0.08] bg-[#0F1422] text-slate-300 hover:border-white/[0.16] hover:text-white'
                }`}
              >
                {room.chatLocked ? (
                  <MessageSquareOff className="h-3.5 w-3.5" />
                ) : (
                  <MessageSquare className="h-3.5 w-3.5" />
                )}
                {room.chatLocked ? 'Rouvrir le chat' : 'Verrouiller le chat'}
              </motion.button>

              {!confirmClose ? (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => setConfirmClose(true)}
                  className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-rose-500/20 bg-rose-500/5 px-2.5 py-1.5 text-xs font-medium text-rose-300 transition-colors hover:border-rose-500/35 hover:bg-rose-500/10 disabled:opacity-50 cursor-pointer"
                >
                  {room.isTestRoom ? (
                    <>
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reset TEST
                    </>
                  ) : (
                    <>
                      <Power className="h-3.5 w-3.5" />
                      Fermer
                    </>
                  )}
                </button>
              ) : (
                <div className="ml-auto flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() =>
                      handleRoomAction(room.code, room.isTestRoom ? 'reset-test' : 'close')
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50 cursor-pointer"
                  >
                    Confirmer
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClose(false)}
                    className="rounded-lg border border-white/[0.10] px-2 py-1.5 text-xs text-slate-300 hover:text-white cursor-pointer"
                  >
                    Annuler
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Current question section */}
          {(isLiveQ || isReveal) && room.currentPrompt && (
            <div className="space-y-3 rounded-lg border border-white/[0.08] bg-[#0B0F1A] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-amber-400">
                  {room.currentCategory || 'Question'}
                </span>
                <div className="flex items-center gap-2.5">
                  {room.currentShortId && (
                    <button
                      type="button"
                      onClick={() => onJumpToQuestionId(room.currentShortId!)}
                      className="font-mono text-[11px] text-slate-400 hover:text-white hover:underline cursor-pointer"
                      title="Ouvrir dans l’onglet Questions"
                    >
                      #{room.currentShortId}
                    </button>
                  )}
                  {isLiveQ && targetEnd && (
                    <span
                      className={`font-mono font-semibold tabular-nums ${
                        isPaused ? 'text-amber-300' : 'text-white'
                      }`}
                    >
                      {isPaused
                        ? `PAUSE · ${Math.ceil((room.pausedRemainingMs ?? 0) / 1000)}s`
                        : formatCountdownSec(targetEnd, syncedNow)}
                    </span>
                  )}
                </div>
              </div>

              <p className="text-sm leading-relaxed text-white">{room.currentPrompt}</p>

              {isLiveQ && targetEnd && (
                <div className="h-1.5 w-full overflow-hidden rounded-sm bg-white/[0.08]">
                  <motion.div
                    animate={{ scaleX: timeRatio }}
                    transition={{ duration: isPaused ? 0.15 : 0.45, ease: 'linear' }}
                    className={`h-full origin-left ${
                      isPaused ? 'bg-amber-400' : timeRatio < 0.25 ? 'bg-rose-400' : 'bg-emerald-400'
                    }`}
                  />
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5 text-xs">
                <div className="min-w-0 flex-1">
                  <span className="text-slate-500">Réponse : </span>
                  {answerHidden ? (
                    <button
                      type="button"
                      onClick={() => setRevealAnswer(true)}
                      className="inline-flex items-center gap-1 font-medium text-slate-300 underline decoration-dotted underline-offset-2 hover:text-white cursor-pointer"
                    >
                      <Eye className="h-3 w-3" />
                      Afficher
                    </button>
                  ) : (
                    <span className="font-medium text-emerald-300">
                      {room.currentExpectedAnswer || '—'}
                    </span>
                  )}
                </div>
                {room.eligibleAnswerers > 0 && (
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="h-1 w-14 overflow-hidden rounded-sm bg-white/[0.08]">
                      <motion.div
                        animate={{ scaleX: answerRatio }}
                        transition={{ duration: 0.3, ease: EASE_OUT_EXPO }}
                        className="h-full origin-left bg-amber-400"
                      />
                    </div>
                    <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                      {room.answeredCount}/{room.eligibleAnswerers}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Inspector Sub-tabs */}
          <div>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <SegmentedControl
                name="inspector-subtab"
                size="xs"
                value={inspectorTab}
                onChange={setInspectorTab}
                options={[
                  { value: 'players', label: 'Joueurs', count: detail?.players.length },
                  { value: 'chat', label: 'Chat', count: detail?.chat.length },
                  {
                    value: 'moderation',
                    label: 'Modération',
                    count: kickedList.length + activeBansBadge || undefined,
                  },
                  { value: 'settings', label: 'Réglages' },
                ]}
              />
              {detailLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-500" />}
            </div>

            {inspectorTab === 'players' && (
              <div className="space-y-2.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                  <input
                    type="text"
                    value={playerSearch}
                    onChange={(e) => setPlayerSearch(e.target.value)}
                    placeholder={
                      discreetMode ? 'Filtrer les joueurs…' : 'Filtrer par pseudo ou IP…'
                    }
                    className="w-full rounded-lg border border-white/[0.08] bg-[#0B0F1A] py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-slate-600 focus:border-amber-400/50 focus:outline-none"
                  />
                </div>
                <div className="max-h-80 divide-y divide-white/[0.05] overflow-y-auto rounded-lg border border-white/[0.06] bg-[#0B0F1A]">
                  {filteredPlayers.length === 0 ? (
                    <p className="px-3 py-6 text-center text-xs text-slate-500">
                      Aucun joueur correspondant.
                    </p>
                  ) : (
                    filteredPlayers.map((p) => {
                      const isEditingScore = scoreEditPlayerId === p.id;
                      const isHuman = !p.isBot && !p.isTwitchViewer;
                      return (
                        <div key={p.id} className="px-3 py-2 text-xs transition-colors hover:bg-white/[0.02]">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2">
                              <span className="w-5 text-right font-mono text-[11px] text-slate-500 tabular-nums">
                                {p.rank}
                              </span>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className={`truncate font-medium ${
                                      p.connected || p.isTwitchViewer || p.isBot
                                        ? 'text-slate-100'
                                        : 'text-slate-500 line-through'
                                    }`}
                                  >
                                    {p.nickname}
                                  </span>
                                  {p.isHost && <Crown className="h-3 w-3 shrink-0 text-amber-400" />}
                                  {p.isBot && <span className="text-[10px] text-slate-500">Bot</span>}
                                  {p.isTwitchViewer && (
                                    <span className="text-[10px] text-[#A970FF]">Twitch</span>
                                  )}
                                  {isLiveQ && p.hasAnsweredCurrent && (
                                    <Check className="h-3 w-3 shrink-0 text-emerald-400" />
                                  )}
                                </div>
                                {isHuman && p.ip && (
                                  <span className="font-mono text-[10px] text-slate-600 tabular-nums">
                                    {maskIp(p.ip, discreetMode)}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setScoreEditPlayerId(isEditingScore ? null : p.id);
                                  setCustomScoreDelta('');
                                }}
                                title="Ajuster le score"
                                className="rounded px-1.5 py-0.5 font-mono text-slate-200 tabular-nums transition-colors hover:bg-white/[0.08] hover:text-amber-300 cursor-pointer"
                              >
                                {formatNumber(p.score)}
                              </button>

                              {isHuman && !p.isHost && (
                                <button
                                  type="button"
                                  disabled={busyAction !== null}
                                  onClick={() => handlePromoteHost(room.code, p.id, p.nickname)}
                                  title={`Nommer ${p.nickname} hôte`}
                                  aria-label={`Nommer ${p.nickname} hôte`}
                                  className="rounded p-1 text-slate-500 transition-colors hover:bg-amber-400/12 hover:text-amber-300 cursor-pointer disabled:opacity-40"
                                >
                                  <Crown className="h-3.5 w-3.5" />
                                </button>
                              )}

                              {!p.isBot && (
                                <>
                                  <motion.button
                                    type="button"
                                    whileTap={{ scale: 0.9 }}
                                    onClick={() => openModerationModal(room.code, p, 'kick')}
                                    title={`Expulser ${p.nickname} de cette partie`}
                                    aria-label={`Expulser ${p.nickname}`}
                                    className="rounded p-1 text-slate-500 transition-colors hover:bg-amber-500/15 hover:text-amber-300 cursor-pointer"
                                  >
                                    <UserX className="h-3.5 w-3.5" />
                                  </motion.button>
                                  {isHuman && (
                                    <motion.button
                                      type="button"
                                      whileTap={{ scale: 0.9 }}
                                      onClick={() => openModerationModal(room.code, p, 'ban')}
                                      title={`Bannir IP ${p.nickname} du site`}
                                      aria-label={`Bannir IP ${p.nickname}`}
                                      className="rounded p-1 text-slate-500 transition-colors hover:bg-rose-500/15 hover:text-rose-300 cursor-pointer"
                                    >
                                      <Ban className="h-3.5 w-3.5" />
                                    </motion.button>
                                  )}
                                </>
                              )}
                            </div>
                          </div>

                          <AnimatePresence initial={false}>
                            {isEditingScore && (
                              <motion.div
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: 'auto' }}
                                exit={{ opacity: 0, height: 0 }}
                                transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
                                className="overflow-hidden"
                              >
                                <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-white/[0.06] pt-2 pl-7">
                                  {[-10, -5, 5, 10].map((d) => (
                                    <button
                                      key={d}
                                      type="button"
                                      disabled={busyAction !== null}
                                      onClick={() => handleAdjustScore(room.code, p.id, p.nickname, d)}
                                      className={`rounded border px-2 py-0.5 font-mono text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-40 ${
                                        d > 0
                                          ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                                          : 'border-rose-400/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
                                      }`}
                                    >
                                      {d > 0 ? `+${d}` : d}
                                    </button>
                                  ))}
                                  <form
                                    onSubmit={(e) => {
                                      e.preventDefault();
                                      const n = Number(customScoreDelta);
                                      if (Number.isFinite(n) && n !== 0) {
                                        void handleAdjustScore(room.code, p.id, p.nickname, n);
                                      }
                                    }}
                                    className="flex items-center gap-1"
                                  >
                                    <input
                                      type="number"
                                      value={customScoreDelta}
                                      onChange={(e) => setCustomScoreDelta(e.target.value)}
                                      placeholder="+/- pts"
                                      className="w-16 rounded border border-white/[0.10] bg-[#090C15] px-1.5 py-0.5 font-mono text-[11px] text-white focus:border-amber-400/50 focus:outline-none"
                                    />
                                    <button
                                      type="submit"
                                      disabled={busyAction !== null || !customScoreDelta}
                                      className="rounded bg-amber-400 px-2 py-0.5 text-[11px] font-bold text-[#090D16] hover:bg-amber-300 disabled:opacity-40 cursor-pointer"
                                    >
                                      OK
                                    </button>
                                  </form>
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {inspectorTab === 'chat' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span>Messages en direct (les annonces Admin ressortent en or)</span>
                  <div className="flex items-center gap-1.5">
                    {!confirmClearChat ? (
                      <button
                        type="button"
                        onClick={() => setConfirmClearChat(true)}
                        className="inline-flex items-center gap-1 rounded border border-white/[0.08] bg-[#0B0F1A] px-2 py-1 text-[11px] text-slate-300 transition-colors hover:border-rose-400/35 hover:text-rose-200 cursor-pointer"
                      >
                        <Eraser className="h-3 w-3" />
                        Effacer
                      </button>
                    ) : (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => handleRoomAction(room.code, 'clear-chat')}
                          className="rounded bg-rose-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-rose-500 cursor-pointer"
                        >
                          Vider ?
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmClearChat(false)}
                          className="rounded px-1.5 py-1 text-[11px] text-slate-400 hover:text-white cursor-pointer"
                        >
                          Non
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="max-h-64 space-y-2 overflow-y-auto rounded-lg border border-white/[0.06] bg-[#0B0F1A] p-3 text-xs">
                  {(detail?.chat.length ?? 0) === 0 ? (
                    <p className="py-6 text-center text-slate-500">Aucun message récent.</p>
                  ) : (
                    detail!.chat.map((m) =>
                      m.isAdmin ? (
                        <div
                          key={m.id}
                          className="relative overflow-hidden rounded-lg border border-amber-400/45 bg-[#1B1710] px-2.5 py-2"
                        >
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-y-0 left-0 w-1 bg-amber-400"
                          />
                          <div className="flex items-start gap-2 pl-1">
                            <Megaphone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 text-[10px]">
                                <span className="font-mono font-extrabold uppercase tracking-wider text-amber-300">
                                  Système
                                </span>
                                <span className="font-mono text-slate-500 tabular-nums">
                                  {formatTime(m.timestamp)}
                                </span>
                              </div>
                              <p className="mt-0.5 font-semibold text-white">{m.text}</p>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div key={m.id} className="leading-relaxed">
                          <span className="mr-1.5 font-mono text-[10px] text-slate-600 tabular-nums">
                            {formatTime(m.timestamp)}
                          </span>
                          {m.system ? (
                            <span className="italic text-slate-400">{m.text}</span>
                          ) : (
                            <>
                              <span
                                className={`mr-1 font-semibold ${
                                  m.isHost
                                    ? 'text-amber-400'
                                    : m.fromTwitch
                                      ? 'text-[#A970FF]'
                                      : 'text-slate-300'
                                }`}
                              >
                                {m.nickname} :
                              </span>
                              <span className="text-slate-200">{m.text}</span>
                            </>
                          )}
                        </div>
                      ),
                    )
                  )}
                </div>

                {/* Quick presets */}
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_ANNOUNCEMENTS.map((preset) => (
                    <motion.button
                      key={preset}
                      type="button"
                      whileTap={{ scale: 0.95 }}
                      disabled={sendingMsg}
                      onClick={() => void handleSendRoomMessage(null, room.code, preset)}
                      className="rounded-md border border-white/[0.08] bg-[#0B0F1A] px-2 py-1 text-[11px] text-slate-300 transition-colors hover:border-amber-400/40 hover:text-amber-200 cursor-pointer disabled:opacity-40"
                    >
                      {preset}
                    </motion.button>
                  ))}
                </div>

                <form
                  onSubmit={(e) => handleSendRoomMessage(e, room.code)}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    maxLength={240}
                    value={roomMessage}
                    onChange={(e) => setRoomMessage(e.target.value)}
                    placeholder="Diffuser une annonce Système visible par tous…"
                    className="flex-1 rounded-lg border border-amber-400/25 bg-[#0B0F1A] px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
                  />
                  <motion.button
                    type="submit"
                    whileTap={{ scale: 0.94 }}
                    disabled={sendingMsg || !roomMessage.trim()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-bold text-[#090D16] hover:bg-amber-300 disabled:opacity-40 cursor-pointer"
                  >
                    {sendingMsg ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Megaphone className="h-3.5 w-3.5" />
                    )}
                    Diffuser
                  </motion.button>
                </form>
              </div>
            )}

            {inspectorTab === 'moderation' && (
              <div className="space-y-4 text-xs">
                {/* Expelled players from this room */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 font-display text-xs font-semibold text-white">
                      <UserX className="h-3.5 w-3.5 text-amber-400" />
                      Expulsés de cette partie ({kickedList.length})
                    </span>
                    <span className="text-[11px] text-slate-500">Bloqués dans ce salon</span>
                  </div>
                  {kickedList.length === 0 ? (
                    <div className="rounded-lg border border-white/[0.06] bg-[#0B0F1A] px-3 py-5 text-center text-slate-500">
                      Aucun joueur expulsé de ce salon.
                    </div>
                  ) : (
                    <div className="divide-y divide-white/[0.05] rounded-lg border border-white/[0.06] bg-[#0B0F1A]">
                      {kickedList.map((k) => (
                        <div
                          key={k.id}
                          className="flex items-center justify-between gap-2 px-3 py-2.5"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="truncate font-semibold text-white">{k.nickname}</span>
                              {k.ip && (
                                <span className="font-mono text-[10px] text-slate-500">
                                  {maskIp(k.ip, discreetMode)}
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 truncate text-[11px] text-slate-400">
                              {k.reason || 'Expulsé par un admin'} ·{' '}
                              {formatRelativeTime(k.kickedAt, nowMs)}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() => handleUnkick(room.code, k.id, k.nickname)}
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300 transition-colors hover:bg-emerald-500/20 cursor-pointer disabled:opacity-40"
                          >
                            <UserCheck className="h-3 w-3" />
                            Autoriser
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Global IP bans snapshot */}
                <div className="space-y-2 border-t border-white/[0.06] pt-3">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 font-display text-xs font-semibold text-white">
                      <ShieldBan className="h-3.5 w-3.5 text-rose-400" />
                      Bans IP du site ({ipBans.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setBansModalOpen(true)}
                      className="text-[11px] font-medium text-amber-300 hover:text-amber-200 cursor-pointer"
                    >
                      Gérer tous les bans →
                    </button>
                  </div>
                  {ipBans.length === 0 ? (
                    <div className="rounded-lg border border-white/[0.06] bg-[#0B0F1A] px-3 py-5 text-center text-slate-500">
                      Aucune adresse IP bannie actuellement.
                    </div>
                  ) : (
                    <div className="divide-y divide-white/[0.05] rounded-lg border border-white/[0.06] bg-[#0B0F1A]">
                      {ipBans.slice(0, 5).map((ban) => (
                        <div
                          key={ban.id}
                          className="flex items-center justify-between gap-2 px-3 py-2"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-semibold text-rose-200">
                                {maskIp(ban.ip, discreetMode)}
                              </span>
                              {ban.nickname && (
                                <span className="truncate text-slate-300">{ban.nickname}</span>
                              )}
                            </div>
                            <p className="mt-0.5 truncate text-[11px] text-slate-500">
                              {ban.reason || 'Sans motif'} · {formatBanExpiry(ban.expiresAt)}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() => handleUnbanIp(ban)}
                            className="shrink-0 rounded-lg border border-white/[0.10] px-2 py-1 text-[11px] text-slate-300 transition-colors hover:border-emerald-400/35 hover:text-emerald-300 cursor-pointer disabled:opacity-40"
                          >
                            Débannir
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {inspectorTab === 'settings' && detail && (
              <div className="space-y-4 rounded-lg border border-white/[0.06] bg-[#0B0F1A] p-3.5 text-xs">
                <div className="space-y-2">
                  <div className="text-[11px] font-medium text-slate-400">
                    Temps par question (en direct)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {LIVE_TIME_PRESETS.map((sec) => {
                      const active = detail.settings.timePerQuestion === sec;
                      return (
                        <button
                          key={sec}
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() =>
                            handleUpdateLiveSettings(room.code, { timePerQuestion: sec })
                          }
                          className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-40 ${
                            active
                              ? 'border-amber-400/50 bg-amber-400/15 text-amber-200'
                              : 'border-white/[0.08] bg-[#0F1422] text-slate-300 hover:border-white/[0.18]'
                          }`}
                        >
                          {sec}s
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
                  <div>
                    <div className="text-[11px] text-slate-400">Avancement</div>
                    <div className="mt-1 flex gap-1.5">
                      {(['auto', 'manual'] as const).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => handleUpdateLiveSettings(room.code, { advanceMode: mode })}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-40 ${
                            detail.settings.advanceMode === mode
                              ? 'border-amber-400/50 bg-amber-400/15 text-amber-200'
                              : 'border-white/[0.08] bg-[#0F1422] text-slate-300 hover:border-white/[0.18]'
                          }`}
                        >
                          {mode === 'auto' ? 'Automatique' : 'Manuel'}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">Bonus vitesse</div>
                    <div className="mt-1 flex gap-1.5">
                      {[true, false].map((val) => (
                        <button
                          key={String(val)}
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => handleUpdateLiveSettings(room.code, { speedBonus: val })}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-40 ${
                            detail.settings.speedBonus === val
                              ? 'border-amber-400/50 bg-amber-400/15 text-amber-200'
                              : 'border-white/[0.08] bg-[#0F1422] text-slate-300 hover:border-white/[0.18]'
                          }`}
                        >
                          {val ? 'Activé' : 'Désactivé'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-y-2 border-t border-white/[0.06] pt-3 text-slate-400">
                  <div>
                    Questions :{' '}
                    <span className="font-mono text-white">{detail.settings.questionCount}</span>
                  </div>
                  <div>
                    Tolérance :{' '}
                    <span className="text-white">{detail.settings.freeTextTolerance}</span>
                  </div>
                  <div>
                    Mode Ravus :{' '}
                    <span className={detail.settings.ravusMode ? 'text-[#A970FF]' : 'text-slate-300'}>
                      {detail.settings.ravusMode ? 'Activé' : 'Désactivé'}
                    </span>
                  </div>
                  <div>
                    Médias :{' '}
                    <span className="font-mono text-white">{detail.settings.mediaTimeSec}s</span>
                  </div>
                </div>
                <div className="border-t border-white/[0.06] pt-2.5">
                  <div className="mb-1 text-slate-500">
                    Catégories sélectionnées ({detail.settings.selectedCategories.length})
                  </div>
                  <p className="leading-relaxed text-slate-300">
                    {detail.settings.selectedCategories.join(' · ') || 'Aucune'}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          name="live-room-filter"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'active', label: 'Actifs', count: summary.realActive },
            { value: 'playing', label: 'En jeu', count: summary.realPlaying },
            { value: 'lobby', label: 'Attente', count: summary.realLobby },
            { value: 'idle', label: 'Vides / test', count: idleCount },
            { value: 'all', label: 'Tout', count: rooms.length },
          ]}
        />

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Code ou hôte…"
              className="w-40 rounded-lg border border-white/[0.08] bg-[#0B0F1A] py-1.5 pl-8 pr-2.5 text-xs text-white placeholder:text-slate-600 focus:border-amber-400/50 focus:outline-none sm:w-44"
            />
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            onClick={() => setBansModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/25 bg-[#0F1422] px-3 py-1.5 text-xs font-medium text-rose-200 transition-colors hover:border-rose-400/45 hover:bg-rose-500/10 whitespace-nowrap cursor-pointer"
          >
            <ShieldBan className="h-3.5 w-3.5 text-rose-400" />
            <span>Bans IP</span>
            <AnimatedBadgeCount
              value={activeBansBadge}
              className="rounded bg-rose-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-rose-200 tabular-nums"
            />
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            onClick={() => onBroadcastOpenChange(!broadcastOpen)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              broadcastOpen
                ? 'border-amber-400/45 bg-amber-400/15 text-amber-200'
                : 'border-white/[0.08] bg-[#0F1422] text-slate-200 hover:border-white/[0.16] hover:text-white'
            }`}
          >
            <Megaphone className="h-3.5 w-3.5 text-amber-400" />
            Annonce globale
          </motion.button>

          {summary.emptyIdle > 0 &&
            (!confirmCleanup ? (
              <button
                type="button"
                onClick={() => setConfirmCleanup(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/20 bg-rose-500/5 px-3 py-1.5 text-xs font-medium text-rose-300 transition-colors hover:bg-rose-500/10 whitespace-nowrap cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Nettoyer ({summary.emptyIdle})
              </button>
            ) : (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={cleaningUp}
                  onClick={handleCleanupEmpty}
                  className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 cursor-pointer"
                >
                  {cleaningUp && <Loader2 className="h-3 w-3 animate-spin" />}
                  Fermer {summary.emptyIdle}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmCleanup(false)}
                  className="rounded-lg border border-white/[0.10] px-2 py-1.5 text-xs text-slate-300 hover:text-white cursor-pointer"
                >
                  Annuler
                </button>
              </div>
            ))}

          <motion.button
            type="button"
            whileTap={{ rotate: 180 }}
            transition={SPRING_PLAYFUL}
            onClick={onRefreshRooms}
            className="rounded-lg border border-white/[0.08] bg-[#0F1422] p-1.5 text-slate-300 transition-colors hover:border-white/[0.16] hover:text-white cursor-pointer"
            title="Actualiser la liste"
            aria-label="Actualiser la liste des salons"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </motion.button>
        </div>
      </div>

      {/* Inline Global Broadcast Composer */}
      <AnimatePresence initial={false}>
        {broadcastOpen && (
          <motion.form
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
            onSubmit={handleSendBroadcast}
            className="space-y-3 rounded-xl border border-amber-400/35 bg-[#14120C] p-4"
          >
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <span className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-400 text-[#090D16] sm:inline-flex">
                <Megaphone className="h-4 w-4" />
              </span>
              <input
                type="text"
                maxLength={240}
                autoFocus
                value={broadcastText}
                onChange={(e) => setBroadcastText(e.target.value)}
                placeholder={`Annonce visible en bannière & dans le chat des ${summary.realActive} salon${summary.realActive > 1 ? 's' : ''} actif${summary.realActive > 1 ? 's' : ''}…`}
                className="flex-1 rounded-lg border border-amber-400/25 bg-[#090C15] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
              />
              <div className="flex items-center justify-end gap-2">
                <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                  {broadcastText.length}/240
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setPreviewBanner({
                      text:
                        broadcastText.trim() ||
                        'Pause de 2 minutes, la partie reprend juste après !',
                      global: true,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/30 bg-[#090C15] px-2.5 py-2 text-xs font-medium text-amber-200 transition-colors hover:border-amber-400/55 hover:bg-amber-400/10 whitespace-nowrap cursor-pointer"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Aperçu
                </button>
                <motion.button
                  type="submit"
                  whileTap={{ scale: 0.94 }}
                  disabled={sendingBroadcast || !broadcastText.trim()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-2 text-xs font-bold text-[#090D16] hover:bg-amber-300 disabled:opacity-40 whitespace-nowrap cursor-pointer"
                >
                  {sendingBroadcast ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  Diffuser
                </motion.button>
                <button
                  type="button"
                  onClick={() => onBroadcastOpenChange(false)}
                  className="rounded-lg p-2 text-slate-400 hover:bg-white/[0.06] hover:text-white cursor-pointer"
                  aria-label="Fermer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_ANNOUNCEMENTS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setBroadcastText(preset)}
                  className="rounded-md border border-white/[0.08] bg-[#090C15] px-2 py-1 text-[11px] text-slate-300 transition-colors hover:border-amber-400/40 hover:text-amber-200 cursor-pointer"
                >
                  {preset}
                </button>
              ))}
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* Master-detail split */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#0F1422] xl:col-span-5">
          <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3 text-xs text-slate-400">
            <span>
              <strong className="font-mono text-white tabular-nums">{filteredRooms.length}</strong>{' '}
              salon{filteredRooms.length > 1 ? 's' : ''} affiché{filteredRooms.length > 1 ? 's' : ''}
            </span>
            <span className="inline-flex items-center gap-1 font-mono tabular-nums">
              <Users className="h-3 w-3 text-slate-500" />
              {summary.humansConnected} en ligne
              {summary.bots > 0 ? ` · ${summary.bots} bots` : ''}
            </span>
          </div>

          {filteredRooms.length === 0 ? (
            <div className="px-5 py-12 text-center">
              <Radio className="mx-auto h-7 w-7 text-slate-600" />
              <p className="mt-2.5 text-sm font-medium text-slate-300">
                Aucun salon dans cette vue
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {filter === 'active'
                  ? 'Passez sur « Vides / test » ou « Tout » pour consulter le salon TEST permanent.'
                  : 'Les nouveaux salons apparaissent instantanément.'}
              </p>
              {filter === 'active' && (
                <button
                  type="button"
                  onClick={() => setFilter('all')}
                  className="mt-4 rounded-lg border border-white/[0.10] bg-[#0B0F1A] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-white/[0.18] cursor-pointer"
                >
                  Afficher tous les salons ({rooms.length})
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              <AnimatePresence initial={false}>
                {filteredRooms.map((room) => {
                  const isSelected = room.code === selectedCode;
                  const isLiveQ = room.phase === 'QUESTION';
                  const isPaused = Boolean(room.paused);
                  const title =
                    room.mode === 'streamer' && room.streamerChannel
                      ? `#${room.streamerChannel}`
                      : `Salon ${maskCode(room.code, discreetMode)}`;
                  const targetEnd = isLiveQ ? room.questionEndsAt : room.countdownEndsAt;
                  const startRef = isLiveQ ? room.questionStartedAt : null;
                  let ratio = 0;
                  if (isLiveQ && startRef && targetEnd && targetEnd > startRef) {
                    const remMs = isPaused ? (room.pausedRemainingMs ?? 0) : targetEnd - syncedNow;
                    ratio = Math.max(0, Math.min(1, remMs / (targetEnd - startRef)));
                  }

                  return (
                    <motion.button
                      key={room.code}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
                      type="button"
                      onClick={() => onSelectCode(room.code)}
                      className={`relative flex w-full flex-col gap-2 px-4 py-3.5 text-left transition-colors cursor-pointer ${
                        isSelected ? 'bg-white/[0.055]' : 'hover:bg-white/[0.025]'
                      }`}
                    >
                      {isSelected && (
                        <motion.span
                          layoutId="live-room-selected-bar"
                          className={`absolute bottom-0 left-0 top-0 w-[2px] ${
                            room.mode === 'streamer' ? 'bg-[#A970FF]' : 'bg-amber-400'
                          }`}
                        />
                      )}

                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="font-mono text-sm font-semibold text-white">
                              {title}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                                isPaused
                                  ? 'text-amber-300'
                                  : isLiveQ
                                    ? 'text-emerald-400'
                                    : room.phase === 'REVEAL'
                                      ? 'text-amber-400'
                                      : 'text-slate-400'
                              }`}
                            >
                              {isPaused ? (
                                <>
                                  <Pause className="h-3 w-3" />
                                  Pause
                                </>
                              ) : (
                                <>
                                  {isLiveQ && (
                                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                                  )}
                                  {PHASE_LABELS[room.phase]}
                                </>
                              )}
                            </span>
                            {room.locked && <Lock className="h-3 w-3 text-amber-400" />}
                            {room.chatLocked && (
                              <MessageSquareOff className="h-3 w-3 text-rose-400" />
                            )}
                            {room.mode === 'streamer' && (
                              <span className="text-[11px] text-[#A970FF]">· Streamer</span>
                            )}
                            {room.isTestRoom && (
                              <span className="text-[11px] text-slate-500">· TEST</span>
                            )}
                            {(room.kickedCount ?? 0) > 0 && (
                              <span className="inline-flex items-center gap-0.5 text-[11px] text-amber-300/80">
                                <ShieldAlert className="h-3 w-3" />
                                {room.kickedCount}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 truncate text-xs text-slate-500">
                            {room.hostName}
                            {room.currentQuestion > 0 && room.phase !== 'LOBBY'
                              ? ` · Q${room.currentQuestion}/${room.totalQuestions}`
                              : ` · ${room.totalQuestions} questions`}
                            {room.closingAt
                              ? ` · Fermeture ${formatCountdownSec(room.closingAt, syncedNow)}`
                              : ''}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <div className="text-right font-mono text-xs tabular-nums">
                            <span className="font-semibold text-white">
                              {room.humanConnectedCount}
                            </span>
                            <span className="text-slate-500"> hum.</span>
                            {room.humanDisconnectedCount > 0 && (
                              <span className="block text-[10px] text-slate-500">
                                +{room.humanDisconnectedCount} déco.
                              </span>
                            )}
                            {room.twitchViewerCountInRoom > 0 && (
                              <span className="block text-[10px] text-[#A970FF]">
                                {formatNumber(room.twitchViewerCountInRoom)} Twitch
                              </span>
                            )}
                            {room.botCount > 0 && (
                              <span className="block text-[10px] text-slate-500">
                                {room.botCount} bots
                              </span>
                            )}
                          </div>
                          <ChevronRight className="h-4 w-4 text-slate-600" />
                        </div>
                      </div>

                      {isLiveQ && targetEnd && (
                        <div className="flex items-center gap-2">
                          <div className="h-1 flex-1 overflow-hidden rounded-sm bg-white/[0.08]">
                            <motion.div
                              animate={{ scaleX: ratio }}
                              transition={{ duration: isPaused ? 0.15 : 0.45, ease: 'linear' }}
                              className={`h-full origin-left ${
                                isPaused
                                  ? 'bg-amber-400'
                                  : ratio < 0.25
                                    ? 'bg-rose-400'
                                    : 'bg-emerald-400'
                              }`}
                            />
                          </div>
                          <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                            {room.answeredCount}/{room.eligibleAnswerers} ·{' '}
                            {isPaused
                              ? 'PAUSE'
                              : formatCountdownSec(targetEnd, syncedNow)}
                          </span>
                        </div>
                      )}
                    </motion.button>
                  );
                })}
              </AnimatePresence>
            </div>
          )}
        </div>

        {/* Desktop sticky inspector */}
        <div className="hidden xl:col-span-7 xl:block">
          <div className="sticky top-[76px] overflow-hidden rounded-xl border border-white/[0.08] bg-[#0F1422]">
            {selectedSummary ? (
              renderInspectorContent(selectedSummary)
            ) : (
              <div className="flex min-h-[420px] flex-col items-center justify-center px-6 text-center">
                <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-white/[0.08] bg-[#0B0F1A] text-slate-500">
                  {discreetMode ? <EyeOff className="h-5 w-5" /> : <Radio className="h-5 w-5" />}
                </div>
                <p className="text-sm font-medium text-slate-200">
                  Sélectionnez un salon à gauche
                </p>
                <p className="mt-1 max-w-xs text-xs text-slate-500">
                  Contrôlez le chrono, diffusez des annonces Admin, expulsez ou bannissez par IP en
                  direct.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mobile / Tablet Slide-Over Inspector */}
      <AnimatePresence>
        {selectedSummary && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => onSelectCode(null)}
            className="fixed inset-0 z-50 flex justify-end bg-black/65 xl:hidden"
          >
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.26, ease: EASE_OUT_EXPO }}
              onClick={(e) => e.stopPropagation()}
              className="h-full w-full max-w-lg border-l border-white/[0.10] bg-[#0F1422] shadow-[0_24px_60px_rgba(0,0,0,0.65)]"
            >
              {renderInspectorContent(selectedSummary)}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Kick vs IP Ban Confirmation Modal */}
      <AnimatePresence>
        {modTarget && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !modSubmitting && setModTarget(null)}
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 8 }}
              transition={SPRING_PLAYFUL}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md overflow-hidden rounded-2xl border border-white/[0.12] bg-[#0F1422] shadow-[0_24px_60px_rgba(0,0,0,0.75)]"
            >
              <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
                <div>
                  <h3 className="font-display text-base font-bold text-white">
                    Modérer {modTarget.player.nickname}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Salon {maskCode(modTarget.roomCode, discreetMode)}
                    {modTarget.player.ip
                      ? ` · IP : ${maskIp(modTarget.player.ip, discreetMode)}`
                      : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setModTarget(null)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-white/[0.06] hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-4 p-5 text-xs">
                {/* Explicit Mode Switcher: Expulser (salon) vs Bannir IP (site) */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setModTarget((cur) => (cur ? { ...cur, mode: 'kick' } : cur))}
                    className={`flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                      modTarget.mode === 'kick'
                        ? 'border-amber-400/55 bg-amber-400/12 text-white'
                        : 'border-white/[0.08] bg-[#090C15] text-slate-400 hover:border-white/[0.16]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5 font-display text-xs font-bold">
                      <UserX className="h-4 w-4 text-amber-400" />
                      Expulser
                    </span>
                    <span className="text-[11px] leading-snug text-slate-400">
                      Cette partie uniquement
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={modTarget.player.isTwitchViewer || !modTarget.player.ip}
                    onClick={() => setModTarget((cur) => (cur ? { ...cur, mode: 'ban' } : cur))}
                    className={`flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 ${
                      modTarget.mode === 'ban'
                        ? 'border-rose-500/60 bg-rose-500/15 text-white'
                        : 'border-white/[0.08] bg-[#090C15] text-slate-400 hover:border-white/[0.16]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5 font-display text-xs font-bold">
                      <Ban className="h-4 w-4 text-rose-400" />
                      Bannir IP
                    </span>
                    <span className="text-[11px] leading-snug text-slate-400">
                      Tout le site Le Quiz
                    </span>
                  </button>
                </div>

                {/* Explicit consequence explanation */}
                {modTarget.mode === 'kick' ? (
                  <div className="flex items-start gap-2.5 rounded-xl border border-amber-400/30 bg-amber-400/8 p-3 text-amber-100">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                    <p className="leading-relaxed">
                      <strong>{modTarget.player.nickname}</strong> sera immédiatement retiré de{' '}
                      <strong>cette partie</strong> et ne pourra plus y revenir (même en changeant
                      de pseudo ou en rafraîchissant). Il pourra toujours rejoindre d’autres salons.
                    </p>
                  </div>
                ) : (
                  <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-rose-100">
                    <ShieldBan className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                    <p className="leading-relaxed">
                      L’adresse IP{' '}
                      <strong className="font-mono">
                        {maskIp(modTarget.player.ip, discreetMode)}
                      </strong>{' '}
                      sera <strong>bannie de tout le site</strong> et expulsée de toutes les parties
                      actives.
                    </p>
                  </div>
                )}

                {modTarget.mode === 'ban' && (
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-medium text-slate-400">
                      Durée du bannissement
                    </label>
                    <div className="grid grid-cols-4 gap-1.5">
                      {BAN_DURATIONS.map((d) => (
                        <button
                          key={d.key}
                          type="button"
                          onClick={() => setBanDuration(d.key)}
                          className={`rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                            banDuration === d.key
                              ? 'border-rose-400/55 bg-rose-500/20 text-rose-100'
                              : 'border-white/[0.08] bg-[#090C15] text-slate-400 hover:border-white/[0.16]'
                          }`}
                        >
                          {d.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <label className="text-[11px] font-medium text-slate-400">
                    Motif (optionnel, affiché au joueur)
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={modReason}
                    onChange={(e) => setModReason(e.target.value)}
                    placeholder="Ex : Spam dans le chat, pseudo inapproprié…"
                    className="w-full rounded-lg border border-white/[0.10] bg-[#090C15] px-3 py-2 text-xs text-white placeholder:text-slate-600 focus:border-amber-400/50 focus:outline-none"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {MODERATION_REASON_PRESETS.map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setModReason(r)}
                        className="rounded-md border border-white/[0.08] bg-[#090C15] px-2 py-0.5 text-[10px] text-slate-400 hover:border-white/[0.18] hover:text-white cursor-pointer"
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-white/[0.08] pt-3">
                  <button
                    type="button"
                    disabled={modSubmitting}
                    onClick={() => setModTarget(null)}
                    className="rounded-lg border border-white/[0.10] px-3 py-2 text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
                  >
                    Annuler
                  </button>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    disabled={modSubmitting}
                    onClick={() => void handleConfirmModeration()}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold text-white disabled:opacity-50 cursor-pointer ${
                      modTarget.mode === 'ban'
                        ? 'bg-rose-600 hover:bg-rose-500'
                        : 'bg-amber-500 text-[#090D16] hover:bg-amber-400'
                    }`}
                  >
                    {modSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    {modTarget.mode === 'ban' ? 'Confirmer le ban IP' : 'Expulser de la partie'}
                  </motion.button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Global IP Bans Manager Modal */}
      <AnimatePresence>
        {bansModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setBansModalOpen(false)}
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={SPRING_PLAYFUL}
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-white/[0.12] bg-[#0F1422] shadow-[0_24px_60px_rgba(0,0,0,0.75)]"
            >
              <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-rose-500/15 text-rose-400">
                    <ShieldBan className="h-4 w-4" />
                  </span>
                  <div>
                    <h3 className="font-display text-base font-bold text-white">
                      Adresses IP bannies du site
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Bloquées immédiatement sur tout Le Quiz et dans toutes les parties.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setBansModalOpen(false)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-white/[0.06] hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
                {/* Manual ban form */}
                <form
                  onSubmit={handleManualBanSubmit}
                  className="space-y-2.5 rounded-xl border border-white/[0.08] bg-[#0B0F1A] p-3.5"
                >
                  <div className="font-display text-xs font-semibold text-white">
                    Bannir une adresse IP manuellement
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      type="text"
                      required
                      value={manualBanIp}
                      onChange={(e) => setManualBanIp(e.target.value)}
                      placeholder="Adresse IP (ex : 92.184.10.2)"
                      className="rounded-lg border border-white/[0.10] bg-[#090C15] px-2.5 py-1.5 font-mono text-xs text-white placeholder:text-slate-600 focus:border-rose-400/50 focus:outline-none"
                    />
                    <input
                      type="text"
                      value={manualBanNick}
                      onChange={(e) => setManualBanNick(e.target.value)}
                      placeholder="Pseudo associé (optionnel)"
                      className="rounded-lg border border-white/[0.10] bg-[#090C15] px-2.5 py-1.5 text-xs text-white placeholder:text-slate-600 focus:border-rose-400/50 focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={manualBanReason}
                      onChange={(e) => setManualBanReason(e.target.value)}
                      placeholder="Motif du ban…"
                      className="min-w-[160px] flex-1 rounded-lg border border-white/[0.10] bg-[#090C15] px-2.5 py-1.5 text-xs text-white placeholder:text-slate-600 focus:border-rose-400/50 focus:outline-none"
                    />
                    <select
                      value={manualBanDuration}
                      onChange={(e) => setManualBanDuration(e.target.value as BanDurationKey)}
                      className="rounded-lg border border-white/[0.10] bg-[#090C15] px-2 py-1.5 text-xs text-slate-200 focus:border-rose-400/50 focus:outline-none"
                    >
                      {BAN_DURATIONS.map((d) => (
                        <option key={d.key} value={d.key}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                    <motion.button
                      type="submit"
                      whileTap={{ scale: 0.95 }}
                      disabled={manualBanBusy || !manualBanIp.trim()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-500 disabled:opacity-40 cursor-pointer"
                    >
                      {manualBanBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Plus className="h-3.5 w-3.5" />
                      )}
                      Bannir
                    </motion.button>
                  </div>
                </form>

                {/* Search + List */}
                <div className="space-y-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                    <input
                      type="text"
                      value={banSearch}
                      onChange={(e) => setBanSearch(e.target.value)}
                      placeholder="Rechercher une IP, un pseudo ou un motif…"
                      className="w-full rounded-lg border border-white/[0.08] bg-[#0B0F1A] py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-slate-600 focus:border-white/[0.18] focus:outline-none"
                    />
                  </div>

                  {bansLoading ? (
                    <div className="flex justify-center py-8">
                      <Loader2 className="h-5 w-5 animate-spin text-slate-500" />
                    </div>
                  ) : filteredBans.length === 0 ? (
                    <div className="rounded-xl border border-white/[0.06] bg-[#0B0F1A] px-4 py-10 text-center text-slate-500">
                      <ShieldCheck className="mx-auto h-6 w-6 text-emerald-400/70" />
                      <p className="mt-2 font-medium text-slate-300">Aucun bannissement IP actif</p>
                    </div>
                  ) : (
                    <div className="divide-y divide-white/[0.06] overflow-hidden rounded-xl border border-white/[0.06] bg-[#0B0F1A]">
                      {filteredBans.map((ban) => (
                        <div
                          key={ban.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-3"
                        >
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono font-bold text-rose-200 tabular-nums">
                                {maskIp(ban.ip, discreetMode)}
                              </span>
                              {ban.nickname && (
                                <span className="font-medium text-white">{ban.nickname}</span>
                              )}
                              {ban.roomCode && (
                                <span className="font-mono text-[10px] text-slate-500">
                                  Salon {maskCode(ban.roomCode, discreetMode)}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-400">
                              {ban.reason || 'Sans motif'} ·{' '}
                              <span className="inline-flex items-center gap-1 font-mono text-slate-500">
                                <Clock className="h-3 w-3" />
                                {formatBanExpiry(ban.expiresAt)}
                              </span>
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() => void handleUnbanIp(ban)}
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-300 transition-colors hover:bg-emerald-500/20 cursor-pointer disabled:opacity-40"
                          >
                            {busyAction === `unban-${ban.id}` ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Minus className="h-3 w-3" />
                            )}
                            Débannir
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Local preview matching the exact player-facing floating banner in App.tsx */}
      <AnimatePresence>
        {previewBanner && (
          <motion.div
            key={previewBanner.text}
            initial={{ opacity: 0, y: -24, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -18, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 420, damping: 28 }}
            role="alert"
            className="fixed left-1/2 top-4 z-[80] w-[min(92vw,540px)] -translate-x-1/2 overflow-hidden rounded-2xl border border-amber-400/55 bg-[#19150E]/95 px-4 py-3.5 shadow-[0_18px_50px_rgba(0,0,0,0.65)] backdrop-blur-md"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 w-1.5 bg-amber-400"
            />
            <div className="flex items-start gap-3 pl-1">
              <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-400 text-[#090D16]">
                <Megaphone className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                    {previewBanner.global ? 'Système · Annonce globale' : 'Système · Annonce'}
                  </span>
                </div>
                <p className="mt-0.5 break-words text-sm font-semibold leading-snug text-white">
                  {previewBanner.text}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewBanner(null)}
                aria-label="Fermer l’aperçu"
                className="rounded-lg p-1 text-amber-200/70 transition-colors hover:bg-white/[0.08] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
