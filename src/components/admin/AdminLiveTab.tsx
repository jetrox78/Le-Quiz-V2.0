import {
  Check,
  ChevronRight,
  Copy,
  Crown,
  Eye,
  EyeOff,
  FastForward,
  Loader2,
  Megaphone,
  MessageSquare,
  Power,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  SkipForward,
  Trash2,
  UserX,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  AdminFetchFn,
  AdminRoomDetail,
  AdminRoomSummary,
  AdminRoomsSnapshot,
} from './types.ts';
import { PHASE_LABELS } from './types.ts';
import {
  EASE_OUT_EXPO,
  SegmentedControl,
  formatCountdownSec,
  formatNumber,
  formatRelativeTime,
  formatTime,
  maskCode,
} from './utils.tsx';

type RoomFilter = 'active' | 'playing' | 'lobby' | 'idle' | 'all';
type InspectorTab = 'players' | 'chat' | 'settings';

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
  const [confirmKickId, setConfirmKickId] = useState<string | null>(null);
  const [revealAnswer, setRevealAnswer] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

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

  // Single lightweight 500ms tick for live countdowns & closing timers
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);

  const syncedNow = nowMs + clockOffsetMs;

  // Reset inspector UI state when changing room
  useEffect(() => {
    setConfirmClose(false);
    setConfirmKickId(null);
    setRevealAnswer(false);
    setPlayerSearch('');
    setRoomMessage('');
    if (!selectedCode) {
      setDetail(null);
    }
  }, [selectedCode]);

  // If discreet mode turns on, re-hide expected answer
  useEffect(() => {
    if (discreetMode) setRevealAnswer(false);
  }, [discreetMode]);

  // Poll selected room detail every 2.5s with AbortController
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
          ? `Annonce envoyée dans ${res.data.sentRoomsCount} salon${res.data.sentRoomsCount > 1 ? 's' : ''}.`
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

  const handleRoomAction = async (
    code: string,
    action: 'skip' | 'reveal' | 'next' | 'close' | 'reset-test',
  ) => {
    setBusyAction(action);
    const res = await adminFetch<{ ok: true }>(
      `/api/admin/rooms/${encodeURIComponent(code)}/action`,
      { method: 'POST', body: { action } },
    );
    setBusyAction(null);
    setConfirmClose(false);
    if (res.ok) {
      const msgMap: Record<typeof action, string> = {
        skip: 'Question remplacée par une nouvelle.',
        reveal: 'Réponse révélée au salon.',
        next: 'Passage à la question suivante.',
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

  const handleSendRoomMessage = async (e: React.FormEvent, code: string) => {
    e.preventDefault();
    const trimmed = roomMessage.trim();
    if (!trimmed) return;
    setSendingMsg(true);
    const res = await adminFetch<{ ok: true }>(
      `/api/admin/rooms/${encodeURIComponent(code)}/message`,
      { method: 'POST', body: { message: trimmed } },
    );
    setSendingMsg(false);
    if (res.ok) {
      setRoomMessage('');
      pushToast('success', 'Message envoyé dans le chat du salon.');
      void fetchDetail(code, undefined, true);
    } else {
      pushToast('error', res.error);
    }
  };

  const handleKickPlayer = async (code: string, playerId: string, nickname: string) => {
    setBusyAction(`kick-${playerId}`);
    const res = await adminFetch<{ ok: true }>(
      `/api/admin/rooms/${encodeURIComponent(code)}/kick`,
      { method: 'POST', body: { playerId } },
    );
    setBusyAction(null);
    setConfirmKickId(null);
    if (res.ok) {
      pushToast('info', `${nickname} a été exclu du salon.`);
      void fetchDetail(code, undefined, true);
      onRefreshRooms();
    } else {
      pushToast('error', res.error);
    }
  };

  const filteredPlayers = useMemo(() => {
    const list = detail?.players ?? [];
    const q = playerSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (p) =>
        p.nickname.toLowerCase().includes(q) ||
        (p.twitchLogin ?? '').toLowerCase().includes(q),
    );
  }, [detail?.players, playerSearch]);

  const renderInspectorContent = (room: AdminRoomSummary) => {
    const isLiveQ = room.phase === 'QUESTION';
    const isReveal = room.phase === 'REVEAL';
    const title =
      room.mode === 'streamer' && room.streamerChannel
        ? `#${room.streamerChannel}`
        : `Salon ${maskCode(room.code, discreetMode)}`;
    const targetEnd = isLiveQ ? room.questionEndsAt : room.countdownEndsAt;
    const startRef = isLiveQ ? room.questionStartedAt : null;
    let timeRatio = 0;
    if (isLiveQ && startRef && targetEnd && targetEnd > startRef) {
      timeRatio = Math.max(0, Math.min(1, (targetEnd - syncedNow) / (targetEnd - startRef)));
    }
    const answerRatio =
      room.eligibleAnswerers > 0
        ? Math.max(0, Math.min(1, room.answeredCount / room.eligibleAnswerers))
        : 0;
    const answerHidden = discreetMode && !revealAnswer;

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
                  isLiveQ
                    ? 'text-emerald-400'
                    : isReveal
                      ? 'text-amber-400'
                      : 'text-slate-400'
                }`}
              >
                {isLiveQ && <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />}
                {PHASE_LABELS[room.phase]}
              </span>
              {room.mode === 'streamer' && (
                <span className="text-xs text-[#A970FF]">· Streamer</span>
              )}
              {room.isTestRoom && (
                <span className="text-xs text-slate-400">· Salon test</span>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Hôte : {room.hostName}
              {!room.hostConnected && !room.isTestRoom ? ' (hors ligne)' : ''} · Créé{' '}
              {formatRelativeTime(room.createdAt, nowMs)}
              {room.closingAt ? ` · Fermeture dans ${formatCountdownSec(room.closingAt, syncedNow)}` : ''}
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

          {/* Room Action Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {isLiveQ && (
              <>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => handleRoomAction(room.code, 'skip')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.10] bg-[#0B0F1A] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-white/[0.18] hover:text-white disabled:opacity-50 cursor-pointer"
                >
                  {busyAction === 'skip' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <SkipForward className="h-3.5 w-3.5 text-amber-400" />
                  )}
                  Remplacer la question
                </button>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => handleRoomAction(room.code, 'reveal')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.10] bg-[#0B0F1A] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-white/[0.18] hover:text-white disabled:opacity-50 cursor-pointer"
                >
                  {busyAction === 'reveal' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Eye className="h-3.5 w-3.5 text-emerald-400" />
                  )}
                  Révéler maintenant
                </button>
              </>
            )}

            {isReveal && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => handleRoomAction(room.code, 'next')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-1.5 text-xs font-medium text-amber-300 transition-colors hover:bg-amber-400/15 disabled:opacity-50 cursor-pointer"
              >
                {busyAction === 'next' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FastForward className="h-3.5 w-3.5" />
                )}
                Question suivante
              </button>
            )}

            {!confirmClose ? (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => setConfirmClose(true)}
                className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-rose-500/20 bg-rose-500/5 px-3 py-1.5 text-xs font-medium text-rose-300 transition-colors hover:border-rose-500/35 hover:bg-rose-500/10 disabled:opacity-50 cursor-pointer"
              >
                {room.isTestRoom ? (
                  <>
                    <RotateCcw className="h-3.5 w-3.5" />
                    Réinitialiser TEST
                  </>
                ) : (
                  <>
                    <Power className="h-3.5 w-3.5" />
                    Fermer le salon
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
                  {busyAction ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
                  Confirmer
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClose(false)}
                  className="rounded-lg border border-white/[0.10] px-2.5 py-1.5 text-xs text-slate-300 hover:text-white cursor-pointer"
                >
                  Annuler
                </button>
              </div>
            )}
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
                    <span className="font-mono font-semibold text-white tabular-nums">
                      {formatCountdownSec(targetEnd, syncedNow)}
                    </span>
                  )}
                </div>
              </div>

              <p className="text-sm leading-relaxed text-white">{room.currentPrompt}</p>

              {isLiveQ && targetEnd && (
                <div className="h-1.5 w-full overflow-hidden rounded-sm bg-white/[0.08]">
                  <motion.div
                    animate={{ scaleX: timeRatio }}
                    transition={{ duration: 0.45, ease: 'linear' }}
                    className={`h-full origin-left ${
                      timeRatio < 0.25 ? 'bg-rose-400' : 'bg-emerald-400'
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
            <div className="mb-3 flex items-center justify-between gap-2">
              <SegmentedControl
                name="inspector-subtab"
                size="xs"
                value={inspectorTab}
                onChange={setInspectorTab}
                options={[
                  { value: 'players', label: 'Joueurs', count: detail?.players.length },
                  { value: 'chat', label: 'Chat', count: detail?.chat.length },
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
                    placeholder="Filtrer les joueurs…"
                    className="w-full rounded-lg border border-white/[0.08] bg-[#0B0F1A] py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-slate-600 focus:border-white/[0.18] focus:outline-none"
                  />
                </div>
                <div className="max-h-72 divide-y divide-white/[0.05] overflow-y-auto rounded-lg border border-white/[0.06] bg-[#0B0F1A]">
                  {filteredPlayers.length === 0 ? (
                    <p className="px-3 py-6 text-center text-xs text-slate-500">
                      Aucun joueur correspondant.
                    </p>
                  ) : (
                    filteredPlayers.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="w-5 text-right font-mono text-[11px] text-slate-500 tabular-nums">
                            {p.rank}
                          </span>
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
                          {p.isBot && <span className="text-[11px] text-slate-500">Bot</span>}
                          {p.isTwitchViewer && (
                            <span className="text-[11px] text-[#A970FF]">Twitch</span>
                          )}
                          {isLiveQ && p.hasAnsweredCurrent && (
                            <Check className="h-3 w-3 shrink-0 text-emerald-400" />
                          )}
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0">
                          <span className="font-mono text-slate-300 tabular-nums">
                            {formatNumber(p.score)}
                          </span>
                          {!p.isBot && (
                            confirmKickId === p.id ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={busyAction !== null}
                                  onClick={() => handleKickPlayer(room.code, p.id, p.nickname)}
                                  className="rounded bg-rose-600 px-1.5 py-0.5 text-[11px] font-medium text-white hover:bg-rose-500 cursor-pointer"
                                >
                                  Exclure
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmKickId(null)}
                                  className="rounded px-1 py-0.5 text-[11px] text-slate-400 hover:text-white cursor-pointer"
                                >
                                  Non
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmKickId(p.id)}
                                className="rounded p-1 text-slate-500 transition-colors hover:bg-rose-500/10 hover:text-rose-300 cursor-pointer"
                                title={`Exclure ${p.nickname}`}
                              >
                                <UserX className="h-3.5 w-3.5" />
                              </button>
                            )
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {inspectorTab === 'chat' && (
              <div className="space-y-2.5">
                <div className="max-h-64 space-y-1.5 overflow-y-auto rounded-lg border border-white/[0.06] bg-[#0B0F1A] p-3 text-xs">
                  {(detail?.chat.length ?? 0) === 0 ? (
                    <p className="py-6 text-center text-slate-500">Aucun message récent.</p>
                  ) : (
                    detail!.chat.map((m) => (
                      <div key={m.id} className="leading-relaxed">
                        <span className="mr-1.5 font-mono text-[10px] text-slate-600 tabular-nums">
                          {formatTime(m.timestamp)}
                        </span>
                        {m.system ? (
                          <span className="italic text-amber-300/90">{m.text}</span>
                        ) : (
                          <>
                            <span
                              className={`mr-1 font-semibold ${
                                m.isHost ? 'text-amber-400' : 'text-slate-300'
                              }`}
                            >
                              {m.nickname} :
                            </span>
                            <span className="text-slate-200">{m.text}</span>
                          </>
                        )}
                      </div>
                    ))
                  )}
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
                    placeholder="Envoyer une annonce système dans ce salon…"
                    className="flex-1 rounded-lg border border-white/[0.08] bg-[#0B0F1A] px-3 py-1.5 text-xs text-white placeholder:text-slate-600 focus:border-amber-400/50 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={sendingMsg || !roomMessage.trim()}
                    className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-300 disabled:opacity-40 cursor-pointer"
                  >
                    {sendingMsg ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    Envoyer
                  </button>
                </form>
              </div>
            )}

            {inspectorTab === 'settings' && detail && (
              <div className="space-y-3 rounded-lg border border-white/[0.06] bg-[#0B0F1A] p-3.5 text-xs">
                <div className="grid grid-cols-2 gap-y-2.5 text-slate-400">
                  <div>
                    Questions :{' '}
                    <span className="font-mono text-white">{detail.settings.questionCount}</span>
                  </div>
                  <div>
                    Chrono :{' '}
                    <span className="font-mono text-white">{detail.settings.timePerQuestion} s</span>
                  </div>
                  <div>
                    Avancement :{' '}
                    <span className="text-white">
                      {detail.settings.advanceMode === 'manual' ? 'Manuel' : 'Automatique'}
                    </span>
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
                    Bonus vitesse :{' '}
                    <span className="text-white">{detail.settings.speedBonus ? 'Oui' : 'Non'}</span>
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
              className="w-40 rounded-lg border border-white/[0.08] bg-[#0B0F1A] py-1.5 pl-8 pr-2.5 text-xs text-white placeholder:text-slate-600 focus:border-white/[0.18] focus:outline-none sm:w-48"
            />
          </div>

          <button
            type="button"
            onClick={() => onBroadcastOpenChange(!broadcastOpen)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              broadcastOpen
                ? 'border-amber-400/40 bg-amber-400/15 text-amber-200'
                : 'border-white/[0.08] bg-[#0F1422] text-slate-200 hover:border-white/[0.16] hover:text-white'
            }`}
          >
            <Megaphone className="h-3.5 w-3.5 text-amber-400" />
            Annonce globale
          </button>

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

          <button
            type="button"
            onClick={onRefreshRooms}
            className="rounded-lg border border-white/[0.08] bg-[#0F1422] p-1.5 text-slate-300 transition-colors hover:border-white/[0.16] hover:text-white cursor-pointer"
            title="Actualiser la liste"
            aria-label="Actualiser la liste des salons"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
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
            className="flex flex-col gap-2.5 rounded-xl border border-amber-400/25 bg-[#0F1422] p-4 sm:flex-row sm:items-center"
          >
            <MessageSquare className="hidden h-4 w-4 shrink-0 text-amber-400 sm:block" />
            <input
              type="text"
              maxLength={240}
              autoFocus
              value={broadcastText}
              onChange={(e) => setBroadcastText(e.target.value)}
              placeholder={`Message affiché dans le chat des ${summary.realActive} salon${summary.realActive > 1 ? 's' : ''} actif${summary.realActive > 1 ? 's' : ''}…`}
              className="flex-1 rounded-lg border border-white/[0.10] bg-[#0B0F1A] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-amber-400/50 focus:outline-none"
            />
            <div className="flex items-center justify-end gap-2">
              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                {broadcastText.length}/240
              </span>
              <button
                type="submit"
                disabled={sendingBroadcast || !broadcastText.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-300 disabled:opacity-40 whitespace-nowrap cursor-pointer"
              >
                {sendingBroadcast ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                Diffuser
              </button>
              <button
                type="button"
                onClick={() => onBroadcastOpenChange(false)}
                className="rounded-lg p-2 text-slate-400 hover:bg-white/[0.06] hover:text-white cursor-pointer"
                aria-label="Fermer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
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
                  const title =
                    room.mode === 'streamer' && room.streamerChannel
                      ? `#${room.streamerChannel}`
                      : `Salon ${maskCode(room.code, discreetMode)}`;
                  const targetEnd = isLiveQ ? room.questionEndsAt : room.countdownEndsAt;
                  const startRef = isLiveQ ? room.questionStartedAt : null;
                  let ratio = 0;
                  if (isLiveQ && startRef && targetEnd && targetEnd > startRef) {
                    ratio = Math.max(0, Math.min(1, (targetEnd - syncedNow) / (targetEnd - startRef)));
                  }

                  return (
                    <motion.button
                      key={room.code}
                      layout="position"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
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
                                isLiveQ
                                  ? 'text-emerald-400'
                                  : room.phase === 'REVEAL'
                                    ? 'text-amber-400'
                                    : 'text-slate-400'
                              }`}
                            >
                              {isLiveQ && (
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                              )}
                              {PHASE_LABELS[room.phase]}
                            </span>
                            {room.mode === 'streamer' && (
                              <span className="text-[11px] text-[#A970FF]">· Streamer</span>
                            )}
                            {room.isTestRoom && (
                              <span className="text-[11px] text-slate-500">· TEST</span>
                            )}
                            {room.autoRavusEligible && (
                              <span className="text-[11px] text-[#A970FF]">· Auto-Ravus</span>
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

                        <div className="flex items-center gap-2 shrink-0">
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
                              transition={{ duration: 0.45, ease: 'linear' }}
                              className={`h-full origin-left ${
                                ratio < 0.25 ? 'bg-rose-400' : 'bg-emerald-400'
                              }`}
                            />
                          </div>
                          <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                            {room.answeredCount}/{room.eligibleAnswerers} ·{' '}
                            {formatCountdownSec(targetEnd, syncedNow)}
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
                  Consultez la question en cours, les joueurs connectés, le chat et les actions
                  de modération en direct.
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
    </div>
  );
}
