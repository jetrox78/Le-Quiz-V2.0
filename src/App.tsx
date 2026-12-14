/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AnimatePresence, motion } from 'motion/react';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { ArcadeBackdrop } from './components/ArcadeBackdrop.tsx';
import type { BackdropFlash } from './components/ArcadeBackdrop.tsx';
import { CountdownView } from './components/CountdownView.tsx';
import { GameView } from './components/GameView.tsx';
import { HeaderBar } from './components/HeaderBar.tsx';
import { LandingView } from './components/LandingView.tsx';
import { LobbyView } from './components/LobbyView.tsx';
import type {
  ChatMessage,
  LobbyPresencePayload,
  PlayerInfo,
  PlayerMePayload,
  PlayerRoundResult,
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

const HumographPage = lazy(() => import('./humograph/HumographPage.tsx'));
const AdminDashboardView = lazy(() =>
  import('./components/AdminDashboardView.tsx').then((m) => ({ default: m.AdminDashboardView })),
);
const PodiumView = lazy(() =>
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
  const [twitchAuth, setTwitchAuth] = useState<TwitchAuthStatus>({
    configured: true,
    connected: false,
    user: null,
  });

  const lastFlashedQuestionIdRef = useRef<string | null>(null);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const playerIdRef = useRef<string | null>(null);
  playerIdRef.current = playerId;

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

    socket.on('room:state', (nextState: RoomStatePayload) => {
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

    socket.on('lobby:presence', (payload: LobbyPresencePayload) => {
      setRoom((prev) => {
        if (!prev || prev.phase !== 'LOBBY') return prev;
        return {
          ...prev,
          totalPlayersCount: payload.totalPlayersCount,
          connectedPlayersCount: payload.connectedPlayersCount,
          players: payload.players ?? prev.players,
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
        const topSet = new Set(payload.top10AnsweredIds);
        return {
          ...prev,
          connectedPlayersCount: payload.connectedPlayersCount,
          answeredPlayersCount: payload.answeredPlayersCount,
          players: prev.players.map((p) => {
            const answered = topSet.has(p.id);
            return p.hasAnsweredCurrent === answered ? p : { ...p, hasAnsweredCurrent: answered };
          }),
        };
      });
    });

    socket.on('room:settings', (payload: RoomSettingsUpdatePayload) => {
      setRoom((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          settings: payload.settings,
          customBankCount: payload.customBankCount,
          useCustomBankOnly: payload.useCustomBankOnly,
          availableQuestionsCount: payload.availableQuestionsCount,
          ravusQuestionsCount: payload.ravusQuestionsCount ?? prev.ravusQuestionsCount,
          categoryCounts: payload.categoryCounts ?? prev.categoryCounts,
          blindtestV2GenreCounts:
            payload.blindtestV2GenreCounts ?? prev.blindtestV2GenreCounts,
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
      setMyPlayer(payload.me);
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

    socket.on('room:kicked', ({ reason }: { reason?: string }) => {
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
  }, []);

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
    clearSession();
    setRoom(null);
    setPlayerId(null);
    setMyPlayer(null);
    setMyRevealResult(null);
    setStartError(null);
    setError(null);
    setInviteCode(null);
    window.history.replaceState({}, '', '/');
  };

  const handleUpdateSettings = (partial: Partial<RoomSettings>) => {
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
    (payload: { optionIndex?: number; freeText?: string; orderedIds?: string[] }) => {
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

  const handleNextQuestion = () => {
    socketRef.current?.emit('game:next');
  };

  const handleCloseQuestion = () => {
    socketRef.current?.emit('game:closeQuestion');
  };

  const handleSkipQuestion = () => {
    socketRef.current?.emit('game:skipQuestion');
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
    <div className="relative flex min-h-screen w-full flex-col overflow-x-hidden text-slate-100">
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
      />

      <AnimatePresence mode="wait">
        <motion.div
          key={viewKey}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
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
              canSimulateTwitchBots={
                twitchAuth.connected && twitchAuth.user?.login?.toLowerCase() === 'jetrox_'
              }
              onStartGame={handleStartGame}
              startError={startError}
            />
          ) : viewKey === 'countdown' && room ? (
            <CountdownView room={room} />
          ) : viewKey === 'game' && room && playerId ? (
            <GameView
              room={room}
              currentPlayerId={playerId}
              myPlayer={me}
              myRevealResult={myRevealResult}
              isHost={isHost}
              onSubmitAnswer={handleSubmitAnswer}
              onUpdateDraft={handleUpdateDraft}
              onUpdateOrderDraft={handleUpdateOrderDraft}
              onNextQuestion={handleNextQuestion}
              onCloseQuestion={handleCloseQuestion}
              onSkipQuestion={handleSkipQuestion}
              onOverrideAnswer={handleOverrideAnswer}
              onListRevealResults={handleListRevealResults}
            />
          ) : room && playerId ? (
            <Suspense fallback={<div className="min-h-[60vh]" />}>
              <PodiumView
                room={room}
                currentPlayerId={playerId}
                myPlayer={me}
                isHost={isHost}
                onPlayAgain={handlePlayAgain}
              />
            </Suspense>
          ) : null}
        </motion.div>
      </AnimatePresence>

      <footer className="relative z-10 mx-auto w-full max-w-6xl px-3.5 pb-4 pt-2.5 sm:px-6 sm:pb-5 sm:pt-3">
        <div className="relative mx-auto flex w-fit flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-full border border-white/10 bg-[#070A10]/45 px-3.5 py-1.5 text-[11px] text-slate-400 backdrop-blur-md sm:gap-x-2.5 sm:px-4 sm:text-xs">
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
                  r="2.6"
                  fill={bulb.fill}
                  fillOpacity="0.16"
                  className="animate-pulse"
                  style={{ animationDelay: bulb.delay, animationDuration: '3.6s' }}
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
          <span aria-hidden="true" className="text-slate-600">·</span>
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
              className="h-3.5 w-3.5 fill-current text-slate-300"
            >
              <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
            </svg>
            <span>Jetrox</span>
          </a>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>© 2026</span>
        </div>
      </footer>
    </div>
  );
}
