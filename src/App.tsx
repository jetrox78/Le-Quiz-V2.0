/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Megaphone, RefreshCw, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { type ComponentType, lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { ArcadeBackdrop } from './components/ArcadeBackdrop.tsx';
import type { BackdropFlash } from './components/ArcadeBackdrop.tsx';
import { HeaderBar } from './components/HeaderBar.tsx';
import { LandingView } from './components/LandingView.tsx';
import { LobbyView } from './components/LobbyView.tsx';
import { ReportModal } from './components/ReportModal.tsx';
import type { ReportQuestionContext } from './components/ReportModal.tsx';
import type {
  AdminAnnouncementPayload,
  ChatMessage,
  FutHintRevealAck,
  FutRevealKey,
  MovieFrameRevealAck,
  LobbyPresencePayload,
  MapPinCoords,
  PlayerDeltaPatch,
  PlayerInfo,
  PlayerMePayload,
  PlayerRoundResult,
  PlayersDeltaPayload,
  ReportType,
  RoomDeltaPayload,
  RoomSettings,
  RoomSettingsUpdatePayload,
  RoomStatePayload,
  RoundProgressPayload,
  TwitchAuthStatus,
} from './shared/types.ts';
import { areAllMediaSlotsUnlocked, unlockMediaAudio } from './utils/mediaAudioUnlock.ts';
import { soundFx } from './utils/soundFx.ts';

function extractInviteCodeFromUrl(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const paramCode = params.get('code');
    if (paramCode && /^[A-Za-z0-9]{4}$/.test(paramCode.trim())) {
      return paramCode.trim().toUpperCase();
    }
    const pathMatch = window.location.pathname.match(/^\/join\/([A-Za-z0-9]{4})\/?$/i);
    if (pathMatch?.[1]) {
      return pathMatch[1].toUpperCase();
    }
  } catch {
    // ignore URL parsing errors
  }
  return null;
}

const SESSION_KEY = 'lequiz_session';
const ADMIN_PATH = '/atelier-jetrox-gestion-quiz';
const HUMOGRAPH_PATH = '/humograph';

function applyPlayersDelta(
  prevPlayers: PlayerInfo[],
  delta: PlayersDeltaPayload,
): PlayerInfo[] {
  const prevById = new Map<string, PlayerInfo>();
  for (const p of prevPlayers) {
    prevById.set(p.id, p);
  }
  const patchById = new Map<string, PlayerDeltaPatch>();
  if (delta.upserts) {
    for (const u of delta.upserts) {
      patchById.set(u.id, u);
    }
  }
  const next: PlayerInfo[] = [];
  for (const id of delta.order) {
    const prevP = prevById.get(id);
    const patch = patchById.get(id);
    if (prevP && patch) {
      next.push({ ...prevP, ...patch });
    } else if (prevP) {
      next.push(prevP);
    } else if (patch) {
      next.push({
        id: patch.id,
        nickname: patch.nickname ?? 'Joueur',
        ...(patch.twitchLogin !== undefined ? { twitchLogin: patch.twitchLogin } : {}),
        ...(patch.avatarUrl !== undefined ? { avatarUrl: patch.avatarUrl } : {}),
        isHost: Boolean(patch.isHost),
        ...(patch.isBot !== undefined ? { isBot: patch.isBot } : {}),
        ...(patch.isTwitchViewer !== undefined ? { isTwitchViewer: patch.isTwitchViewer } : {}),
        connected: patch.connected ?? true,
        score: patch.score ?? 0,
        streak: patch.streak ?? 0,
        lastDelta: patch.lastDelta ?? 0,
        hasAnsweredCurrent: Boolean(patch.hasAnsweredCurrent),
        lastAnswerCorrect: patch.lastAnswerCorrect ?? null,
        ...(patch.rank !== undefined ? { rank: patch.rank } : {}),
      });
    }
  }
  return next;
}

const CHUNK_RELOAD_GUARD_KEY = 'quiz_chunk_reload_at';

function isDynamicImportError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk \d+ failed|error loading dynamically imported module/i.test(
    msg,
  );
}

function lazyWithRetry<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>,
) {
  return lazy(async () => {
    let lastError: unknown;
    const delays = [250, 750];
    for (let attempt = 0; attempt <= delays.length; attempt += 1) {
      try {
        const mod = await importer();
        try {
          sessionStorage.removeItem(CHUNK_RELOAD_GUARD_KEY);
        } catch {
          // ignore storage errors
        }
        return mod;
      } catch (err) {
        lastError = err;
        if (!isDynamicImportError(err) || attempt >= delays.length) break;
        await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
      }
    }

    if (isDynamicImportError(lastError)) {
      try {
        const lastReload = Number(sessionStorage.getItem(CHUNK_RELOAD_GUARD_KEY) || '0');
        if (!Number.isFinite(lastReload) || Date.now() - lastReload > 15_000) {
          sessionStorage.setItem(CHUNK_RELOAD_GUARD_KEY, String(Date.now()));
          window.location.reload();
          // Keep Suspense pending while the browser reloads cleanly
          return await new Promise<{ default: T }>(() => {});
        }
      } catch {
        // ignore storage errors and fall through to throw
      }
    }

    throw lastError;
  });
}

const HumographPage = lazyWithRetry(() => import('./humograph/HumographPage.tsx'));
const AdminDashboardView = lazyWithRetry(() =>
  import('./components/AdminDashboardView.tsx').then((m) => ({ default: m.AdminDashboardView })),
);
const CountdownView = lazyWithRetry(() =>
  import('./components/CountdownView.tsx').then((m) => ({ default: m.CountdownView })),
);
const GameView = lazyWithRetry(() =>
  import('./components/GameView.tsx').then((m) => ({ default: m.GameView })),
);
const PodiumView = lazyWithRetry(() =>
  import('./components/PodiumView.tsx').then((m) => ({ default: m.PodiumView })),
);

function isAdminRoute(): boolean {
  try {
    return window.location.pathname.replace(/\/+$/, '') === ADMIN_PATH;
  } catch {
    return false;
  }
}

function isHumographRoute(): boolean {
  try {
    return window.location.pathname.replace(/\/+$/, '') === HUMOGRAPH_PATH;
  } catch {
    return false;
  }
}

export default function App() {
  if (isHumographRoute()) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-[#0a0b10]" />}>
        <HumographPage />
      </Suspense>
    );
  }
  if (isAdminRoute()) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-[#0a0b10]" />}>
        <AdminDashboardView />
      </Suspense>
    );
  }
  return <QuizClientApp />;
}

function QuizClientApp() {
  const socketRef = useRef<Socket | null>(null);
  const [room, setRoom] = useState<RoomStatePayload | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [myPlayer, setMyPlayer] = useState<PlayerInfo | null>(null);
  const [myRevealResult, setMyRevealResult] = useState<PlayerRoundResult | null>(null);
  const [inviteCode, setInviteCode] = useState<string | null>(() => extractInviteCodeFromUrl());
  const [error, setError] = useState<string | null>(null);
  const [startError, setStartError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [muted, setMuted] = useState(() => soundFx.isMuted());
  const [backdropFlash, setBackdropFlash] = useState<BackdropFlash | null>(null);
  const [reportModal, setReportModal] = useState<{
    open: boolean;
    type: ReportType;
    question: ReportQuestionContext | null;
  }>({ open: false, type: 'bug', question: null });
  const [reportedQuestionIds, setReportedQuestionIds] = useState<Set<string>>(() => new Set());
  const [twitchAuth, setTwitchAuth] = useState<TwitchAuthStatus>({
    configured: true,
    connected: false,
    user: null,
  });

  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [updateBannerDismissed, setUpdateBannerDismissed] = useState(false);
  const [adminAnnouncement, setAdminAnnouncement] = useState<AdminAnnouncementPayload | null>(null);
  const adminBannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const lastFlashedQuestionIdRef = useRef<string | null>(null);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const playerIdRef = useRef<string | null>(null);
  playerIdRef.current = playerId;
  const roomRef = useRef<RoomStatePayload | null>(null);
  roomRef.current = room;

  useEffect(() => {
    if (room?.phase === 'LOBBY' && adminAnnouncement) {
      if (adminBannerTimerRef.current) clearTimeout(adminBannerTimerRef.current);
      setAdminAnnouncement(null);
    }
  }, [room?.phase, adminAnnouncement]);
  const initialBuildIdRef = useRef<string | null>(null);
  const hasTriggeredReloadRef = useRef(false);
  const updateAvailableRef = useRef(false);
  updateAvailableRef.current = updateAvailable;
  const lastVersionCheckAtRef = useRef(0);
  const lastRevRef = useRef(0);
  const lastPlayersRevRef = useRef(0);
  const syncRequestedAtRef = useRef(0);

  // Silent background prefetch for game phases once inside a room
  useEffect(() => {
    if (!room) return;
    if (room.phase === 'LOBBY' || room.phase === 'COUNTDOWN') {
      void import('./components/CountdownView.tsx').catch(() => {});
      void import('./components/GameView.tsx').catch(() => {});
    } else if (
      (room.phase === 'QUESTION' || room.phase === 'REVEAL') &&
      room.currentQuestionIndex + 1 >= room.totalQuestions
    ) {
      void import('./components/PodiumView.tsx').catch(() => {});
    }
  }, [room?.phase, room?.currentQuestionIndex, room?.totalQuestions]);

  const triggerSafeReload = useCallback(() => {
    if (hasTriggeredReloadRef.current) return;
    hasTriggeredReloadRef.current = true;
    window.location.reload();
  }, []);

  const handleServerBuildId = useCallback(
    (nextBuildId?: string) => {
      if (!nextBuildId || typeof nextBuildId !== 'string') return;
      if (initialBuildIdRef.current === null) {
        initialBuildIdRef.current = nextBuildId;
        return;
      }
      if (nextBuildId !== initialBuildIdRef.current) {
        if (!roomRef.current) {
          triggerSafeReload();
        } else {
          setUpdateAvailable(true);
        }
      }
    },
    [triggerSafeReload],
  );

  const refreshTwitchAuth = useCallback(async (): Promise<TwitchAuthStatus | null> => {
    try {
      const res = await fetch('/api/auth/status', {
        credentials: 'include',
        cache: 'no-store',
      });
      if (res.ok) {
        const data = (await res.json()) as TwitchAuthStatus;
        setTwitchAuth(data);
        return data;
      }
    } catch {
      // ignore transient auth check errors
    }
    return null;
  }, []);

  useEffect(() => {
    void refreshTwitchAuth();
  }, [refreshTwitchAuth]);

  const handleTwitchLogout = useCallback(async () => {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
      });
    } catch {
      // ignore
    }
    setTwitchAuth((prev) => ({ ...prev, connected: false, user: null }));
  }, []);

  useEffect(() => {
    const unlockAudio = () => {
      soundFx.unlock();
      unlockMediaAudio();
      if (areAllMediaSlotsUnlocked()) {
        cleanup();
      }
    };
    const cleanup = () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('touchend', unlockAudio);
      window.removeEventListener('click', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('touchend', unlockAudio, { passive: true });
    window.addEventListener('click', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio);
    return cleanup;
  }, []);

  useEffect(() => {
    if (room?.phase === 'REVEAL' && room.reveal && playerId) {
      const resolvedMyRes =
        myRevealResult ?? room.reveal.playerResults.find((r) => r.playerId === playerId) ?? null;
      if (!resolvedMyRes) return;
      if (lastFlashedQuestionIdRef.current !== room.reveal.questionId) {
        lastFlashedQuestionIdRef.current = room.reveal.questionId;
        setBackdropFlash({
          type: resolvedMyRes.isCorrect ? 'correct' : 'wrong',
          key: `${room.reveal.questionId}-${Date.now()}`,
        });
        if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
        flashTimerRef.current = setTimeout(() => {
          setBackdropFlash(null);
          flashTimerRef.current = null;
        }, 1300);
      }
    } else if (room?.phase !== 'REVEAL') {
      if (flashTimerRef.current) {
        clearTimeout(flashTimerRef.current);
        flashTimerRef.current = null;
      }
      setBackdropFlash(null);
    }
  }, [room?.phase, room?.reveal, playerId, myRevealResult]);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
      if (adminBannerTimerRef.current) clearTimeout(adminBannerTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const socket = io({
      transports: ['websocket', 'polling'],
      withCredentials: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 600,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      try {
        const raw = sessionStorage.getItem(SESSION_KEY);
        if (raw) {
          const saved = JSON.parse(raw) as { code?: string; playerId?: string; nickname?: string };
          if (saved.code && saved.playerId) {
            socket.emit(
              'room:join',
              {
                code: saved.code,
                nickname: saved.nickname || 'Joueur',
                playerId: saved.playerId,
              },
              (res: { ok: boolean; code?: string; playerId?: string }) => {
                if (res.ok && res.playerId && res.code) {
                  setPlayerId(res.playerId);
                } else {
                  sessionStorage.removeItem(SESSION_KEY);
                }
              },
            );
          }
        }
      } catch {
        // ignore storage errors
      }
    });

    socket.on('connect_error', (err: Error) => {
      if (err?.message?.startsWith('IP_BANNED:')) {
        const detail = err.message.slice('IP_BANNED:'.length).trim();
        setError(detail || 'Votre adresse IP a été bannie de Le Quiz.');
      }
    });

    socket.on('app:version', (payload?: { buildId?: string }) => {
      handleServerBuildId(payload?.buildId);
    });

    const requestFullSync = () => {
      const now = Date.now();
      if (now - syncRequestedAtRef.current < 2200) return;
      syncRequestedAtRef.current = now;
      socket.emit('room:sync');
    };

    socket.on('room:state', (nextState: RoomStatePayload) => {
      if (typeof nextState.rev === 'number') {
        lastRevRef.current = nextState.rev;
      }
      if (typeof nextState.playersRev === 'number') {
        lastPlayersRevRef.current = nextState.playersRev;
      }
      const pid = playerIdRef.current;
      setRoom((prev) => {
        const nextCurrentQuestion =
          nextState.phase === 'QUESTION' || nextState.phase === 'REVEAL'
            ? nextState.currentQuestion !== undefined
              ? nextState.currentQuestion
              : (prev?.currentQuestion ?? null)
            : null;
        return {
          ...prev,
          ...nextState,
          settings: nextState.settings ?? prev?.settings,
          chat: nextState.chat ?? prev?.chat ?? [],
          customBankCount: nextState.customBankCount ?? prev?.customBankCount ?? 0,
          useCustomBankOnly: nextState.useCustomBankOnly ?? prev?.useCustomBankOnly ?? false,
          availableQuestionsCount:
            nextState.availableQuestionsCount ?? prev?.availableQuestionsCount ?? 0,
          categoryCounts: nextState.categoryCounts ?? prev?.categoryCounts ?? {},
          blindtestV2GenreCounts:
            nextState.blindtestV2GenreCounts ?? prev?.blindtestV2GenreCounts,
          orderMusicGenreCounts:
            nextState.orderMusicGenreCounts ?? prev?.orderMusicGenreCounts,
          difficultyCounts: nextState.difficultyCounts ?? prev?.difficultyCounts,
          ravusQuestionsCount: nextState.ravusQuestionsCount ?? prev?.ravusQuestionsCount,
          winnerHistory: nextState.winnerHistory ?? prev?.winnerHistory,
          twitchViewerCount: nextState.twitchViewerCount ?? prev?.twitchViewerCount,
          twitchStreamLive: nextState.twitchStreamLive ?? prev?.twitchStreamLive,
          currentQuestion: nextCurrentQuestion,
        };
      });

      if (nextState.myPlayer) {
        setMyPlayer(nextState.myPlayer);
      } else if (pid) {
        const found = nextState.players.find((p) => p.id === pid);
        if (found) {
          setMyPlayer(found);
        } else if (nextState.phase === 'QUESTION') {
          setMyPlayer((mp) =>
            mp
              ? {
                  ...mp,
                  hasAnsweredCurrent: false,
                  lastDelta: 0,
                  lastAnswerCorrect: null,
                }
              : mp,
          );
        } else if (nextState.phase === 'LOBBY') {
          setMyPlayer((mp) =>
            mp
              ? {
                  ...mp,
                  score: 0,
                  streak: 0,
                  lastDelta: 0,
                  hasAnsweredCurrent: false,
                  lastAnswerCorrect: null,
                }
              : mp,
          );
        }
      }

      if (nextState.myRevealResult !== undefined) {
        setMyRevealResult(nextState.myRevealResult ?? null);
      } else if (nextState.phase === 'REVEAL' && pid) {
        const foundReveal = nextState.reveal?.playerResults.find((r) => r.playerId === pid);
        if (foundReveal) {
          setMyRevealResult(foundReveal);
        }
      } else if (nextState.phase !== 'REVEAL') {
        setMyRevealResult(null);
      }
    });

    socket.on('room:delta', (delta: RoomDeltaPayload) => {
      if (delta.rev <= lastRevRef.current) return;
      if (lastRevRef.current > 0 && delta.prevRev !== lastRevRef.current) {
        requestFullSync();
        return;
      }
      if (
        delta.playersDelta &&
        lastPlayersRevRef.current > 0 &&
        delta.playersDelta.prevPlayersRev !== lastPlayersRevRef.current
      ) {
        requestFullSync();
        return;
      }
      lastRevRef.current = delta.rev;
      if (delta.playersDelta) {
        lastPlayersRevRef.current = delta.playersDelta.playersRev;
      }

      setRoom((prev) => {
        if (!prev) return prev;
        let nextPlayers = prev.players;
        if (delta.playersReset) {
          nextPlayers = nextPlayers.map((p) => ({
            ...p,
            score: 0,
            streak: 0,
            lastDelta: 0,
            hasAnsweredCurrent: false,
            lastAnswerCorrect: null,
          }));
        } else if (delta.resetRoundFlags) {
          nextPlayers = nextPlayers.map((p) => ({
            ...p,
            hasAnsweredCurrent: false,
            lastDelta: 0,
            lastAnswerCorrect: null,
          }));
        }
        if (delta.playersDelta) {
          nextPlayers = applyPlayersDelta(nextPlayers, delta.playersDelta);
        }

        const nextPhase = delta.phase ?? prev.phase;
        const nextCurrentQuestion =
          delta.currentQuestion !== undefined
            ? delta.currentQuestion
            : nextPhase === 'QUESTION' || nextPhase === 'REVEAL'
              ? (prev.currentQuestion ?? null)
              : null;

        let nextReveal = delta.reveal !== undefined ? delta.reveal : prev.reveal;
        if (
          delta.revealPatch &&
          nextReveal &&
          nextReveal.questionId === delta.revealPatch.questionId
        ) {
          nextReveal = {
            ...nextReveal,
            ...(delta.revealPatch.playerResults !== undefined
              ? { playerResults: delta.revealPatch.playerResults }
              : {}),
            ...(delta.revealPatch.fastestResponder !== undefined
              ? { fastestResponder: delta.revealPatch.fastestResponder }
              : {}),
            ...(delta.revealPatch.totalResultsCount !== undefined
              ? { totalResultsCount: delta.revealPatch.totalResultsCount }
              : {}),
            ...(delta.revealPatch.correctResultsCount !== undefined
              ? { correctResultsCount: delta.revealPatch.correctResultsCount }
              : {}),
            ...(delta.revealPatch.answeredChronosCount !== undefined
              ? { answeredChronosCount: delta.revealPatch.answeredChronosCount }
              : {}),
            ...(delta.revealPatch.autoAdvanceAt !== undefined
              ? { autoAdvanceAt: delta.revealPatch.autoAdvanceAt }
              : {}),
          };
        }

        return {
          ...prev,
          rev: delta.rev,
          playersRev: delta.playersDelta ? delta.playersDelta.playersRev : prev.playersRev,
          serverTime: delta.serverTime,
          phase: nextPhase,
          totalPlayersCount: delta.totalPlayersCount ?? prev.totalPlayersCount,
          connectedPlayersCount: delta.connectedPlayersCount ?? prev.connectedPlayersCount,
          answeredPlayersCount: delta.answeredPlayersCount ?? prev.answeredPlayersCount,
          currentQuestionIndex: delta.currentQuestionIndex ?? prev.currentQuestionIndex,
          totalQuestions: delta.totalQuestions ?? prev.totalQuestions,
          countdownEndsAt:
            delta.countdownEndsAt !== undefined ? delta.countdownEndsAt : prev.countdownEndsAt,
          questionStartedAt:
            delta.questionStartedAt !== undefined
              ? delta.questionStartedAt
              : prev.questionStartedAt,
          questionEndsAt:
            delta.questionEndsAt !== undefined ? delta.questionEndsAt : prev.questionEndsAt,
          paused: delta.paused !== undefined ? delta.paused : prev.paused,
          pausedRemainingMs:
            delta.pausedRemainingMs !== undefined
              ? delta.pausedRemainingMs
              : prev.pausedRemainingMs,
          locked: delta.locked !== undefined ? delta.locked : prev.locked,
          chatLocked: delta.chatLocked !== undefined ? delta.chatLocked : prev.chatLocked,
          currentQuestion: nextCurrentQuestion,
          canSkipQuestion:
            delta.canSkipQuestion !== undefined ? delta.canSkipQuestion : prev.canSkipQuestion,
          reveal: nextReveal,
          players: nextPlayers,
          hostPlayerId: delta.hostPlayerId ?? prev.hostPlayerId,
          hostNickname: delta.hostNickname ?? prev.hostNickname,
          winnerHistory: delta.winnerHistory ?? prev.winnerHistory,
          isTwitchTestSim:
            delta.isTwitchTestSim !== undefined ? delta.isTwitchTestSim : prev.isTwitchTestSim,
          isNormalTestBots:
            delta.isNormalTestBots !== undefined ? delta.isNormalTestBots : prev.isNormalTestBots,
          twitchConnected:
            delta.twitchConnected !== undefined ? delta.twitchConnected : prev.twitchConnected,
          twitchStatusText: delta.twitchStatusText ?? prev.twitchStatusText,
          twitchViewerCount: delta.twitchViewerCount ?? prev.twitchViewerCount,
          twitchStreamLive:
            delta.twitchStreamLive !== undefined ? delta.twitchStreamLive : prev.twitchStreamLive,
        };
      });

      const pid = playerIdRef.current;
      if (pid) {
        const updatedFromDelta = delta.playersDelta?.upserts?.find((u) => u.id === pid);
        if (delta.playersReset) {
          setMyPlayer((mp) =>
            mp
              ? {
                  ...mp,
                  score: 0,
                  streak: 0,
                  lastDelta: 0,
                  hasAnsweredCurrent: false,
                  lastAnswerCorrect: null,
                  ...(updatedFromDelta ?? {}),
                }
              : mp,
          );
        } else if (delta.resetRoundFlags) {
          setMyPlayer((mp) =>
            mp
              ? {
                  ...mp,
                  hasAnsweredCurrent: false,
                  lastDelta: 0,
                  lastAnswerCorrect: null,
                  ...(updatedFromDelta ?? {}),
                }
              : mp,
          );
        } else if (updatedFromDelta) {
          setMyPlayer((mp) => (mp ? { ...mp, ...updatedFromDelta } : mp));
        }
      }
      if (delta.phase !== undefined && delta.phase !== 'REVEAL') {
        setMyRevealResult(null);
      }
    });

    socket.on('lobby:presence', (payload: LobbyPresencePayload) => {
      if (payload.playersDelta) {
        if (
          lastPlayersRevRef.current > 0 &&
          payload.playersDelta.prevPlayersRev !== lastPlayersRevRef.current
        ) {
          requestFullSync();
          return;
        }
        lastPlayersRevRef.current = payload.playersDelta.playersRev;
      }
      setRoom((prev) => {
        if (!prev || prev.phase !== 'LOBBY') return prev;
        const nextPlayers = payload.playersDelta
          ? applyPlayersDelta(prev.players, payload.playersDelta)
          : (payload.players ?? prev.players);
        return {
          ...prev,
          playersRev: payload.playersDelta ? payload.playersDelta.playersRev : prev.playersRev,
          totalPlayersCount: payload.totalPlayersCount ?? prev.totalPlayersCount,
          connectedPlayersCount: payload.connectedPlayersCount ?? prev.connectedPlayersCount,
          players: nextPlayers,
          hostPlayerId: payload.hostPlayerId ?? prev.hostPlayerId,
          hostNickname: payload.hostNickname ?? prev.hostNickname,
          serverTime: payload.serverTime,
        };
      });
    });

    socket.on('round:progress', (payload: RoundProgressPayload) => {
      setRoom((prev) => {
        if (
          !prev ||
          prev.phase !== 'QUESTION' ||
          prev.currentQuestionIndex !== payload.questionIndex
        ) {
          return prev;
        }
        let nextPlayers = prev.players;
        if (payload.top10AnsweredIds !== undefined) {
          const topSet = new Set(payload.top10AnsweredIds);
          let anyChanged = false;
          const mapped = prev.players.map((p) => {
            const answered = topSet.has(p.id);
            if (p.hasAnsweredCurrent === answered) return p;
            anyChanged = true;
            return { ...p, hasAnsweredCurrent: answered };
          });
          if (anyChanged) nextPlayers = mapped;
        }
        return {
          ...prev,
          connectedPlayersCount: payload.connectedPlayersCount ?? prev.connectedPlayersCount,
          answeredPlayersCount: payload.answeredPlayersCount,
          players: nextPlayers,
        };
      });
    });

    socket.on('room:settings', (payload: RoomSettingsUpdatePayload) => {
      setRoom((prev) => {
        if (!prev) return prev;
        const nextSettings = payload.settings
          ? payload.settings
          : payload.settingsPatch && prev.settings
            ? { ...prev.settings, ...payload.settingsPatch }
            : prev.settings;
        return {
          ...prev,
          settings: nextSettings,
          lastAckSettingsSeq:
            payload.ackSeq !== undefined
              ? Math.max(prev.lastAckSettingsSeq ?? 0, payload.ackSeq)
              : prev.lastAckSettingsSeq,
          customBankCount: payload.customBankCount ?? prev.customBankCount,
          useCustomBankOnly: payload.useCustomBankOnly ?? prev.useCustomBankOnly,
          availableQuestionsCount: payload.availableQuestionsCount ?? prev.availableQuestionsCount,
          ravusQuestionsCount: payload.ravusQuestionsCount ?? prev.ravusQuestionsCount,
          categoryCounts: payload.categoryCounts ?? prev.categoryCounts,
          blindtestV2GenreCounts:
            payload.blindtestV2GenreCounts ?? prev.blindtestV2GenreCounts,
          orderMusicGenreCounts:
            payload.orderMusicGenreCounts ?? prev.orderMusicGenreCounts,
          difficultyCounts: payload.difficultyCounts ?? prev.difficultyCounts,
        };
      });
    });

    socket.on(
      'room:twitchStatus',
      (payload: { twitchConnected: boolean; twitchStatusText: string }) => {
        setRoom((prev) =>
          prev
            ? {
                ...prev,
                twitchConnected: payload.twitchConnected,
                twitchStatusText: payload.twitchStatusText,
              }
            : prev,
        );
      },
    );

    socket.on('room:winnerHistory', (payload: { winnerHistory: RoomStatePayload['winnerHistory'] }) => {
      setRoom((prev) => (prev ? { ...prev, winnerHistory: payload.winnerHistory } : prev));
    });

    socket.on(
      'room:hostChanged',
      (payload: { hostPlayerId: string; hostNickname: string }) => {
        setRoom((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            hostPlayerId: payload.hostPlayerId,
            hostNickname: payload.hostNickname,
            players: prev.players.map((p) => ({
              ...p,
              isHost: p.id === payload.hostPlayerId,
            })),
          };
        });
        setMyPlayer((mp) =>
          mp ? { ...mp, isHost: mp.id === payload.hostPlayerId } : mp,
        );
      },
    );

    socket.on('player:me', (payload: PlayerMePayload) => {
      if (payload.me) {
        setMyPlayer(payload.me);
      } else if (payload.mePatch) {
        setMyPlayer((mp) => (mp ? { ...mp, ...payload.mePatch } : mp));
      }
      if (payload.revealResult !== undefined) {
        setMyRevealResult(payload.revealResult ?? null);
      }
    });

    socket.on('player:answered', ({ questionIndex }: { questionIndex: number }) => {
      setRoom((prev) => {
        if (!prev || prev.phase !== 'QUESTION' || prev.currentQuestionIndex !== questionIndex) {
          return prev;
        }
        return prev;
      });
      setMyPlayer((mp) => (mp ? { ...mp, hasAnsweredCurrent: true } : mp));
    });

    socket.on(
      'room:viewerCount',
      ({ viewerCount, isLive }: { viewerCount: number; isLive: boolean }) => {
        setRoom((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            twitchViewerCount: viewerCount,
            twitchStreamLive: isLive,
          };
        });
      },
    );

    socket.on('chat:message', (msg: ChatMessage) => {
      setRoom((prev) => {
        if (!prev) return prev;
        const chat = prev.chat ?? [];
        if (chat.some((m) => m.id === msg.id)) return prev;
        return { ...prev, chat: [...chat, msg].slice(-80) };
      });
    });

    socket.on('chat:batch', (batch: ChatMessage[]) => {
      if (!Array.isArray(batch) || batch.length === 0) return;
      setRoom((prev) => {
        if (!prev) return prev;
        const chat = prev.chat ?? [];
        const existingIds = new Set(chat.map((m) => m.id));
        const fresh = batch.filter((m) => !existingIds.has(m.id));
        if (fresh.length === 0) return prev;
        return { ...prev, chat: [...chat, ...fresh].slice(-80) };
      });
    });

    socket.on('chat:cleared', () => {
      setRoom((prev) => (prev ? { ...prev, chat: [] } : prev));
    });

    socket.on('admin:announcement', (payload: AdminAnnouncementPayload) => {
      if (!payload?.text) return;
      // Only show the floating top banner when the lobby chat is not on screen
      if (roomRef.current?.phase === 'LOBBY') return;
      setAdminAnnouncement(payload);
      if (adminBannerTimerRef.current) clearTimeout(adminBannerTimerRef.current);
      adminBannerTimerRef.current = setTimeout(() => {
        setAdminAnnouncement((cur) => (cur?.id === payload.id ? null : cur));
      }, 9000);
    });

    socket.on('room:kicked', ({ reason }: { reason?: string }) => {
      lastRevRef.current = 0;
      lastPlayersRevRef.current = 0;
      syncRequestedAtRef.current = 0;
      clearSession();
      setRoom(null);
      setPlayerId(null);
      setMyPlayer(null);
      setMyRevealResult(null);
      setStartError(null);
      setInviteCode(null);
      setError(reason || 'Vous avez été exclu du salon par l’hôte.');
      window.history.replaceState({}, '', '/');
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [handleServerBuildId]);

  useEffect(() => {
    let hiddenAt = 0;

    const checkVersion = async () => {
      const now = Date.now();
      if (now - lastVersionCheckAtRef.current < 60000) return;
      lastVersionCheckAtRef.current = now;
      try {
        const res = await fetch('/api/version', { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as { buildId?: string };
        handleServerBuildId(data.buildId);
      } catch {
        // ignore transient network failures
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now();
        return;
      }
      if (document.visibilityState === 'visible' && hiddenAt > 0 && Date.now() - hiddenAt >= 60000) {
        hiddenAt = 0;
        void checkVersion();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [handleServerBuildId]);

  const persistSession = (code: string, id: string, nickname: string) => {
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify({ code, playerId: id, nickname }));
    } catch {
      // ignore
    }
  };

  const clearSession = () => {
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch {
      // ignore
    }
  };

  const handleToggleMute = () => {
    const next = !muted;
    soundFx.setMuted(next);
    setMuted(next);
  };

  const handleCreateRoom = useCallback(async (nickname: string) => {
    const socket = socketRef.current;
    if (!socket) return;
    setError(null);
    setLoading(true);

    await new Promise<void>((resolve) => {
      socket.emit(
        'room:create',
        { nickname },
        (res: { ok: boolean; error?: string; code?: string; playerId?: string }) => {
          setLoading(false);
          if (!res.ok || !res.code || !res.playerId) {
            setError(res.error || 'Impossible de créer la partie.');
          } else {
            setPlayerId(res.playerId);
            persistSession(res.code, res.playerId, nickname);
            setInviteCode(null);
            window.history.replaceState({}, '', `/?code=${res.code}`);
          }
          resolve();
        },
      );
    });
  }, []);

  const handleCreateStreamerRoom = useCallback(async () => {
    const socket = socketRef.current;
    if (!socket) return;
    setError(null);
    setLoading(true);

    let ticket: string | undefined;
    try {
      const ticketRes = await fetch('/api/auth/socket-ticket', {
        method: 'POST',
        credentials: 'include',
      });
      if (!ticketRes.ok) {
        setLoading(false);
        if (ticketRes.status === 401) {
          setTwitchAuth((prev) => ({ ...prev, connected: false, user: null }));
          setError('Session Twitch expirée. Veuillez vous reconnecter à Twitch.');
        } else {
          setError('Impossible de vérifier la session Twitch.');
        }
        return;
      }
      const data = (await ticketRes.json()) as { ticket?: string };
      ticket = data.ticket;
    } catch {
      setLoading(false);
      setError('Erreur réseau lors de la vérification de votre session Twitch.');
      return;
    }

    await new Promise<void>((resolve) => {
      socket.emit(
        'room:createStreamer',
        { ticket },
        (res: { ok: boolean; error?: string; code?: string; playerId?: string }) => {
          setLoading(false);
          if (!res.ok || !res.code || !res.playerId) {
            setError(res.error || 'Impossible de lancer le salon Streamer.');
          } else {
            setPlayerId(res.playerId);
            persistSession(
              res.code,
              res.playerId,
              twitchAuth.user?.displayName || twitchAuth.user?.login || 'Streamer',
            );
            setInviteCode(null);
            window.history.replaceState({}, '', `/?code=${res.code}`);
          }
          resolve();
        },
      );
    });
  }, [twitchAuth.user]);

  const handleJoinRoom = useCallback(async (code: string, nickname: string) => {
    const socket = socketRef.current;
    if (!socket) return;
    setError(null);
    setLoading(true);

    await new Promise<void>((resolve) => {
      socket.emit(
        'room:join',
        { code, nickname },
        (res: { ok: boolean; error?: string; code?: string; playerId?: string }) => {
          setLoading(false);
          if (!res.ok || !res.code || !res.playerId) {
            setError(res.error || 'Impossible de rejoindre la partie.');
          } else {
            setPlayerId(res.playerId);
            persistSession(res.code, res.playerId, nickname);
            setInviteCode(null);
            window.history.replaceState({}, '', `/?code=${res.code}`);
          }
          resolve();
        },
      );
    });
  }, []);

  const handlePreviewRoom = useCallback(async (code: string) => {
    const socket = socketRef.current;
    if (!socket) return { ok: false, error: 'Connexion au serveur...' };
    return new Promise<{
      ok: boolean;
      code?: string;
      hostName?: string;
      playerCount?: number;
      error?: string;
    }>((resolve) => {
      socket.emit(
        'room:preview',
        { code },
        (res: {
          ok: boolean;
          code?: string;
          hostName?: string;
          playerCount?: number;
          error?: string;
        }) => {
          resolve(res);
        },
      );
    });
  }, []);

  const handleClearInvite = () => {
    setInviteCode(null);
    setError(null);
    window.history.replaceState({}, '', '/');
  };

  const handleLeaveRoom = () => {
    socketRef.current?.emit('room:leave');
    lastRevRef.current = 0;
    lastPlayersRevRef.current = 0;
    syncRequestedAtRef.current = 0;
    clearSession();
    setRoom(null);
    setPlayerId(null);
    setMyPlayer(null);
    setMyRevealResult(null);
    setStartError(null);
    setError(null);
    setInviteCode(null);
    window.history.replaceState({}, '', '/');
    if (updateAvailableRef.current) {
      triggerSafeReload();
    }
  };

  const handleUpdateSettings = (partial: Partial<RoomSettings> & { _seq?: number }) => {
    socketRef.current?.emit('room:updateSettings', partial);
  };

  const handleKickPlayer = (targetPlayerId: string) => {
    socketRef.current?.emit('room:kick', { targetPlayerId });
  };

  const handleSendChat = (text: string) => {
    socketRef.current?.emit('chat:send', { text });
  };

  const handleListLobbyPlayers = useCallback(
    async (params: { search?: string; offset?: number; limit?: number }) => {
      const socket = socketRef.current;
      if (!socket) return { ok: false, players: [] as PlayerInfo[], total: 0 };
      return new Promise<{ ok: boolean; players: PlayerInfo[]; total: number }>((resolve) => {
        socket.emit(
          'lobby:listPlayers',
          params,
          (res: { ok: boolean; players: PlayerInfo[]; total: number }) => {
            resolve(res ?? { ok: false, players: [], total: 0 });
          },
        );
      });
    },
    [],
  );

  const handleListRevealResults = useCallback(
    async (params: { search?: string; offset?: number; limit?: number }) => {
      const socket = socketRef.current;
      if (!socket) return { ok: false, results: [] as PlayerRoundResult[], total: 0 };
      return new Promise<{ ok: boolean; results: PlayerRoundResult[]; total: number }>(
        (resolve) => {
          socket.emit(
            'reveal:listResults',
            params,
            (res: { ok: boolean; results: PlayerRoundResult[]; total: number }) => {
              resolve(res ?? { ok: false, results: [], total: 0 });
            },
          );
        },
      );
    },
    [],
  );

  const handleStartGame = async () => {
    const socket = socketRef.current;
    if (!socket) return;
    setStartError(null);
    await new Promise<void>((resolve) => {
      socket.emit('game:start', (res: { ok: boolean; error?: string }) => {
        if (!res.ok) {
          setStartError(res.error || 'Impossible de démarrer la partie.');
        }
        resolve();
      });
    });
  };

  const handleSubmitAnswer = useCallback(
    (payload: {
      optionIndex?: number;
      freeText?: string;
      orderedIds?: string[];
      mapPin?: MapPinCoords;
    }) => {
      setMyPlayer((mp) => (mp ? { ...mp, hasAnsweredCurrent: true } : mp));
      socketRef.current?.emit('game:submitAnswer', payload);
    },
    [],
  );

  const handleUpdateDraft = useCallback((questionId: string, text: string) => {
    socketRef.current?.emit('game:updateDraft', { questionId, text });
  }, []);

  const handleUpdateOrderDraft = useCallback((questionId: string, orderedIds: string[]) => {
    socketRef.current?.emit('game:updateOrderDraft', { questionId, orderedIds });
  }, []);

  const handleUpdateMapDraft = useCallback((questionId: string, mapPin: MapPinCoords | null) => {
    socketRef.current?.emit('game:updateMapDraft', { questionId, mapPin });
  }, []);

  const handleRevealFutHint = useCallback(
    (questionId: string, key: FutRevealKey): Promise<FutHintRevealAck> => {
      const socket = socketRef.current;
      if (!socket) return Promise.resolve({ ok: false });
      return new Promise((resolve) => {
        socket.emit('game:revealFutHint', { questionId, key }, (res?: FutHintRevealAck) => {
          resolve(res ?? { ok: false });
        });
      });
    },
    [],
  );

  const handleRevealMovieFrame = useCallback(
    (questionId: string, targetCount: number): Promise<MovieFrameRevealAck> => {
      const socket = socketRef.current;
      if (!socket) return Promise.resolve({ ok: false });
      return new Promise((resolve) => {
        socket.emit(
          'game:revealMovieFrame',
          { questionId, targetCount },
          (res?: MovieFrameRevealAck) => {
            resolve(res ?? { ok: false });
          },
        );
      });
    },
    [],
  );

  const handleNextQuestion = () => {
    socketRef.current?.emit('game:next');
  };

  const handleCloseQuestion = () => {
    socketRef.current?.emit('game:closeQuestion');
  };

  const handleSkipQuestion = (): Promise<boolean> => {
    const socket = socketRef.current;
    if (!socket) return Promise.resolve(false);
    return new Promise((resolve) => {
      socket.emit('game:skipQuestion', (res?: { ok?: boolean }) => {
        resolve(Boolean(res?.ok));
      });
    });
  };

  const handleOverrideAnswer = (targetPlayerId: string, isCorrect: boolean) => {
    socketRef.current?.emit('game:overrideAnswer', { targetPlayerId, isCorrect });
  };

  const handlePlayAgain = () => {
    socketRef.current?.emit('game:playAgain');
  };

  const handleToggleTwitchSim = () => {
    socketRef.current?.emit('room:toggleTwitchSim');
  };

  const handleToggleNormalBots = () => {
    socketRef.current?.emit('room:toggleNormalBots');
  };

  const me = myPlayer ?? room?.players.find((p) => p.id === playerId) ?? null;
  const isHost = Boolean(
    me?.isHost || (playerId && room?.hostPlayerId && room.hostPlayerId === playerId),
  );
  const isStreamerMode = room?.mode === 'streamer';

  const phaseLabel =
    room?.phase === 'LOBBY'
      ? 'Salon d’attente'
      : room?.phase === 'COUNTDOWN'
        ? 'Lancement imminent'
        : room?.phase === 'QUESTION' || room?.phase === 'REVEAL'
          ? `Question ${room.currentQuestionIndex + 1}/${room.totalQuestions}`
          : room?.phase === 'FINISHED'
            ? 'Podium final'
            : undefined;

  const viewKey = !room || !playerId
    ? 'landing'
    : room.phase === 'LOBBY'
      ? 'lobby'
      : room.phase === 'COUNTDOWN'
        ? 'countdown'
        : room.phase === 'FINISHED'
          ? 'podium'
          : 'game';

  return (
    <div className="relative flex min-h-dvh w-full flex-col overflow-x-hidden text-slate-100">
      <ArcadeBackdrop flash={backdropFlash} streamerMode={isStreamerMode} />

      <HeaderBar
        muted={muted}
        onToggleMute={handleToggleMute}
        roomCode={room?.code}
        phaseLabel={phaseLabel}
        streamerMode={isStreamerMode}
        streamerChannel={room?.streamerChannel}
        twitchConnected={room?.twitchConnected}
        twitchViewerCount={room?.twitchViewerCount}
        twitchStreamLive={room?.twitchStreamLive}
        onLeaveRoom={room ? handleLeaveRoom : undefined}
        onReportBug={() => setReportModal({ open: true, type: 'bug', question: null })}
      />

      {updateAvailable && !updateBannerDismissed && (
        <div
          role="status"
          className={`relative z-20 border-b px-4 py-2 ${
            isStreamerMode
              ? 'border-[#9146FF]/35 bg-[#19132B]'
              : 'border-amber-400/25 bg-[#121827]'
          }`}
        >
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 text-xs">
            <div className="flex min-w-0 items-center gap-2 text-slate-200">
              <RefreshCw
                className={`h-3.5 w-3.5 shrink-0 ${
                  isStreamerMode ? 'text-[#C49BFF]' : 'text-amber-300'
                }`}
              />
              <span className="truncate font-medium">
                Une nouvelle version du site est disponible.
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={triggerSafeReload}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  isStreamerMode
                    ? 'bg-[#9146FF] text-white hover:bg-[#772CE8]'
                    : 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                }`}
              >
                Actualiser
              </button>
              <button
                type="button"
                onClick={() => setUpdateBannerDismissed(true)}
                aria-label="Masquer la notification de mise à jour"
                className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      <motion.div
        key={viewKey}
        initial={{ opacity: 0.7 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.1, ease: [0.16, 1, 0.3, 1] }}
        className="flex w-full min-w-0 flex-1 flex-col"
      >
        {viewKey === 'landing' ? (
          <LandingView
            initialInviteCode={inviteCode}
            twitchAuth={twitchAuth}
            onRefreshTwitchAuth={refreshTwitchAuth}
            onTwitchLogout={handleTwitchLogout}
            onCreateRoom={handleCreateRoom}
            onCreateStreamerRoom={handleCreateStreamerRoom}
            onJoinRoom={handleJoinRoom}
            onPreviewRoom={handlePreviewRoom}
            onClearInvite={handleClearInvite}
            error={error}
            loading={loading}
          />
        ) : viewKey === 'lobby' && room && playerId ? (
          <LobbyView
            room={room}
            currentPlayerId={playerId}
            isHost={isHost}
            onUpdateSettings={handleUpdateSettings}
            onKickPlayer={handleKickPlayer}
            onListLobbyPlayers={handleListLobbyPlayers}
            onSendChat={handleSendChat}
            onToggleTwitchSim={handleToggleTwitchSim}
            onToggleNormalBots={handleToggleNormalBots}
            canSimulateTwitchBots={
              twitchAuth.connected && twitchAuth.user?.login?.toLowerCase() === 'jetrox_'
            }
            onStartGame={handleStartGame}
            startError={startError}
          />
        ) : viewKey === 'countdown' && room ? (
          <Suspense fallback={<div className="min-h-[60vh]" />}>
            <CountdownView room={room} />
          </Suspense>
        ) : viewKey === 'game' && room && playerId ? (
          <Suspense fallback={<div className="min-h-[60vh]" />}>
            <GameView
              room={room}
              currentPlayerId={playerId}
              myPlayer={me}
              myRevealResult={myRevealResult}
              isHost={isHost}
              onSubmitAnswer={handleSubmitAnswer}
              onUpdateDraft={handleUpdateDraft}
              onUpdateOrderDraft={handleUpdateOrderDraft}
              onUpdateMapDraft={handleUpdateMapDraft}
              onRevealFutHint={handleRevealFutHint}
              onRevealMovieFrame={handleRevealMovieFrame}
              onNextQuestion={handleNextQuestion}
              onCloseQuestion={handleCloseQuestion}
              onSkipQuestion={handleSkipQuestion}
              onOverrideAnswer={handleOverrideAnswer}
              onListRevealResults={handleListRevealResults}
              onReportQuestion={(q) =>
                setReportModal({ open: true, type: 'question', question: q })
              }
              reportedQuestionIds={reportedQuestionIds}
            />
          </Suspense>
        ) : room && playerId ? (
          <Suspense fallback={<div className="min-h-[60vh]" />}>
            <PodiumView
              room={room}
              currentPlayerId={playerId}
              myPlayer={me}
              isHost={isHost}
              onPlayAgain={handlePlayAgain}
              onListPlayers={handleListLobbyPlayers}
            />
          </Suspense>
        ) : null}
      </motion.div>

      <footer className="relative z-10 mx-auto w-full max-w-6xl px-3.5 pb-4 pt-2.5 sm:px-6 sm:pb-5 sm:pt-3">
        <div className="relative mx-auto flex w-fit flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-full border border-white/10 bg-[#18181B]/92 px-3.5 py-1.5 text-[11px] text-zinc-400 sm:bg-[#17171A]/60 sm:backdrop-blur-md sm:gap-x-2.5 sm:px-4 sm:text-xs">
          {/* Fine guirlande discrète le long du bord supérieur du badge copyright */}
          <svg
            viewBox="0 0 260 12"
            fill="none"
            preserveAspectRatio="none"
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-4 -top-[4px] h-[9px] w-[calc(100%-2rem)] overflow-visible"
          >
            <path
              d="M2 3 Q 44 8, 86 3 T 172 3 T 258 3"
              stroke="#059669"
              strokeOpacity="0.45"
              strokeWidth="1.15"
              strokeLinecap="round"
            />
            {[
              { cx: 26, cy: 5.5, fill: '#FB7185', delay: '0s' },
              { cx: 66, cy: 5, fill: '#FBBF24', delay: '0.6s' },
              { cx: 112, cy: 5.5, fill: '#34D399', delay: '1.2s' },
              { cx: 152, cy: 5, fill: '#38BDF8', delay: '0.3s' },
              { cx: 196, cy: 5.5, fill: '#FBBF24', delay: '0.9s' },
              { cx: 236, cy: 5, fill: '#FB7185', delay: '1.5s' },
            ].map((bulb, idx) => (
              <g key={idx}>
                <circle
                  cx={bulb.cx}
                  cy={bulb.cy}
                  r="2.4"
                  fill={bulb.fill}
                  fillOpacity="0.16"
                />
                <circle
                  cx={bulb.cx}
                  cy={bulb.cy}
                  r="1.3"
                  fill={bulb.fill}
                  fillOpacity="0.72"
                />
              </g>
            ))}
          </svg>

          <span className="font-display font-bold text-white">Le Quiz</span>
          <span aria-hidden="true" className="text-zinc-600">·</span>
          <span>Créé par</span>
          <a
            href="https://x.com/Jetrox_"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-white underline decoration-white/30 underline-offset-4 hover:text-amber-400 hover:decoration-amber-400/60 transition-colors"
          >
            <svg
              viewBox="0 0 24 24"
              aria-hidden="true"
              className="h-3.5 w-3.5 fill-current text-zinc-300"
            >
              <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
            </svg>
            <span>Jetrox</span>
          </a>
          <span aria-hidden="true" className="text-zinc-600">·</span>
          <button
            type="button"
            onClick={() => setReportModal({ open: true, type: 'bug', question: null })}
            className="text-zinc-400 underline decoration-white/20 underline-offset-4 transition-colors hover:text-amber-300 hover:decoration-amber-400/60 cursor-pointer"
          >
            Signaler un bug
          </button>
          <span aria-hidden="true" className="text-zinc-600">·</span>
          <span>© 2026</span>
        </div>
      </footer>

      <AnimatePresence>
        {adminAnnouncement && (
          <motion.div
            key={adminAnnouncement.id}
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
                    {adminAnnouncement.global ? 'Système · Annonce globale' : 'Système · Annonce'}
                  </span>
                </div>
                <p className="mt-0.5 break-words text-sm font-semibold leading-snug text-white">
                  {adminAnnouncement.text}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAdminAnnouncement(null)}
                aria-label="Fermer l’annonce"
                className="rounded-lg p-1 text-amber-200/70 transition-colors hover:bg-white/[0.08] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <ReportModal
        open={reportModal.open}
        type={reportModal.type}
        streamerMode={isStreamerMode}
        roomCode={room?.code}
        gamePhase={room?.phase}
        reporterNickname={me?.nickname}
        question={reportModal.question}
        onClose={() => setReportModal((prev) => ({ ...prev, open: false }))}
        onSubmitted={({ type, questionId }) => {
          if (type === 'question' && questionId) {
            setReportedQuestionIds((prev) => {
              const next = new Set(prev);
              next.add(questionId);
              return next;
            });
          }
        }}
      />
    </div>
  );
}
