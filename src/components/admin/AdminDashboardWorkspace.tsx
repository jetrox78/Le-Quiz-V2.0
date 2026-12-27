import {
  ArrowLeft,
  Eye,
  EyeOff,
  Flag,
  FolderKanban,
  History,
  LayoutDashboard,
  ListChecks,
  Loader2,
  LogOut,
  Menu,
  Plus,
  Radio,
  Search,
  X,
} from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import type { Socket } from 'socket.io-client';
import type { AnswerMode, QuestionDifficulty, QuizQuestion } from '../../shared/types.ts';
import { DeezerTrackModal } from '../DeezerTrackModal.tsx';
import { AdminAuthScreen } from './AdminAuthScreen.tsx';
import { AdminCategoriesTab } from './AdminCategoriesTab.tsx';
import { AdminCommandPalette } from './AdminCommandPalette.tsx';
import { AdminHistoryTab } from './AdminHistoryTab.tsx';
import { AdminLiveTab } from './AdminLiveTab.tsx';
import { AdminOverviewTab } from './AdminOverviewTab.tsx';
import { AdminQuestionEditorModal } from './AdminQuestionEditorModal.tsx';
import { AdminQuestionPreviewModal } from './AdminQuestionPreviewModal.tsx';
import { AdminQuestionsTab } from './AdminQuestionsTab.tsx';
import { AdminReportsTab } from './AdminReportsTab.tsx';
import type {
  AdminActivityEvent,
  AdminAuthStatus,
  AdminFetchFn,
  AdminOverviewData,
  AdminRoomsSnapshot,
  AdminSocketStatus,
  AdminTab,
  AdminToast,
  QuestionsFilterState,
} from './types.ts';
import { DEFAULT_QUESTIONS_FILTER } from './types.ts';
import {
  AdminStudioWordmark,
  AdminTabErrorBoundary,
  AdminToastStack,
  AnimatedBadgeCount,
  EASE_OUT_EXPO,
  SPRING_PLAYFUL,
  SPRING_SNAPPY,
} from './utils.tsx';

const VALID_ADMIN_TABS = new Set<AdminTab>([
  'overview',
  'live',
  'questions',
  'categories',
  'history',
  'reports',
]);

function readInitialTab(): AdminTab {
  if (typeof window === 'undefined') return 'overview';
  const raw = window.location.hash.replace(/^#\/?/, '').trim() as AdminTab;
  return VALID_ADMIN_TABS.has(raw) ? raw : 'overview';
}

const NAV_ITEMS: Array<{ id: AdminTab; label: string; icon: React.ReactNode; shortDesc: string }> = [
  { id: 'overview', label: 'Vue d’ensemble', shortDesc: 'Activité & chiffres', icon: <LayoutDashboard className="h-4 w-4" /> },
  { id: 'live', label: 'En direct', shortDesc: 'Salons en cours', icon: <Radio className="h-4 w-4" /> },
  { id: 'questions', label: 'Questions', shortDesc: 'Banque & Ravus', icon: <ListChecks className="h-4 w-4" /> },
  { id: 'categories', label: 'Catégories', shortDesc: 'Thèmes & volumes', icon: <FolderKanban className="h-4 w-4" /> },
  { id: 'history', label: 'Historique', shortDesc: 'Parties terminées', icon: <History className="h-4 w-4" /> },
  { id: 'reports', label: 'Signalements', shortDesc: 'Questions & bugs', icon: <Flag className="h-4 w-4" /> },
];

const TAB_TITLES: Record<AdminTab, string> = {
  overview: 'Vue d’ensemble',
  live: 'Régie en direct',
  questions: 'Banque de questions',
  categories: 'Catégories',
  history: 'Historique des parties',
  reports: 'Signalements',
};

export function AdminDashboardWorkspace() {
  const [authStatus, setAuthStatus] = useState<AdminAuthStatus | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  // Session persists securely across tabs via an HttpOnly server cookie; token is kept in memory only as optional fallback
  const [token, setToken] = useState<string | null>(null);
  const [authenticated, setAuthenticated] = useState(false);
  const tokenRef = useRef<string | null>(null);
  tokenRef.current = token;
  const authenticatedRef = useRef(false);
  authenticatedRef.current = authenticated;

  const [activeTab, setActiveTabState] = useState<AdminTab>(() => readInitialTab());
  const setActiveTab = useCallback((next: AdminTab) => {
    setActiveTabState(next);
    if (typeof window !== 'undefined') {
      const nextHash = `#${next}`;
      if (window.location.hash !== nextHash) {
        window.history.replaceState(null, '', nextHash);
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      const next = readInitialTab();
      setActiveTabState(next);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [discreetMode, setDiscreetMode] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  const [socketStatus, setSocketStatus] = useState<AdminSocketStatus>('disconnected');
  const socketRef = useRef<Socket | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);

  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [roomsSnapshot, setRoomsSnapshot] = useState<AdminRoomsSnapshot | null>(null);
  const [events, setEvents] = useState<AdminActivityEvent[]>([]);
  const [selectedRoomCode, setSelectedRoomCode] = useState<string | null>(null);
  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [refreshingDeezer, setRefreshingDeezer] = useState(false);

  const [questionFilters, setQuestionFilters] = useState<QuestionsFilterState>(
    DEFAULT_QUESTIONS_FILTER,
  );
  const [questionsRefreshSignal, setQuestionsRefreshSignal] = useState(0);
  const [historyRefreshSignal, setHistoryRefreshSignal] = useState(0);
  const [reportsRefreshSignal, setReportsRefreshSignal] = useState(0);
  const [qualityOpen, setQualityOpen] = useState(false);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<QuizQuestion | null>(null);
  const [duplicateSource, setDuplicateSource] = useState<QuizQuestion | null>(null);
  const [deezerModalOpen, setDeezerModalOpen] = useState(false);

  const [previewQuestion, setPreviewQuestion] = useState<QuizQuestion | null>(null);
  const [previewPoolSize, setPreviewPoolSize] = useState<number | undefined>(undefined);
  const [rollingRandom, setRollingRandom] = useState(false);

  const [toasts, setToasts] = useState<AdminToast[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (kind: AdminToast['kind'], message: string, durationMs = 3600) => {
      const id = `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, kind, message, durationMs }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, durationMs);
    },
    [],
  );

  // Check initial admin auth status (automatically resumes HttpOnly cookie session across tabs)
  useEffect(() => {
    let active = true;
    void fetch('/api/admin/status', { cache: 'no-store', credentials: 'same-origin' })
      .then((r) => r.json())
      .then((data: AdminAuthStatus) => {
        if (!active) return;
        setAuthStatus(data);
        if (data.authenticated) {
          setAuthenticated(true);
        }
      })
      .catch(() => {
        if (active) setAuthError('Impossible de joindre le serveur.');
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSessionExpired = useCallback(() => {
    setToken(null);
    setAuthenticated(false);
    setOverview(null);
    setRoomsSnapshot(null);
    setEvents([]);
    setSelectedRoomCode(null);
    setAuthError('Votre session a expiré. Reconnectez-vous.');
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }
    setSocketStatus('disconnected');
  }, []);

  const adminFetch = useCallback<AdminFetchFn>(
    async (url, options = {}) => {
      const currentToken = tokenRef.current;
      if (!authenticatedRef.current) {
        return { ok: false, error: 'Non authentifié.', status: 401 };
      }
      const headers: Record<string, string> = {};
      if (currentToken) {
        headers.Authorization = `Bearer ${currentToken}`;
      }
      let body: string | undefined;
      if (options.body !== undefined) {
        headers['Content-Type'] = 'application/json';
        body = JSON.stringify(options.body);
      }
      try {
        const res = await fetch(url, {
          method: options.method ?? 'GET',
          headers,
          body,
          signal: options.signal,
          cache: 'no-store',
          credentials: 'same-origin',
        });
        const parsed = await res.json().catch(() => ({}));
        if (res.status === 401) {
          handleSessionExpired();
          return { ok: false, error: 'Session expirée.', status: 401 };
        }
        if (!res.ok) {
          return {
            ok: false,
            error:
              typeof (parsed as { error?: unknown }).error === 'string'
                ? (parsed as { error: string }).error
                : `Erreur serveur (${res.status}).`,
            status: res.status,
          };
        }
        return { ok: true, data: parsed as never, status: res.status };
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') {
          return { ok: false, error: 'Annulé', status: 0 };
        }
        return { ok: false, error: 'Erreur réseau. Vérifiez la connexion.', status: 0 };
      }
    },
    [handleSessionExpired],
  );

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true);
    setOverviewError(null);
    const res = await adminFetch<AdminOverviewData>('/api/admin/overview');
    setOverviewLoading(false);
    if (res.ok) {
      setOverview(res.data);
      setClockOffsetMs(res.data.serverTime - Date.now());
      setRoomsSnapshot((prev) =>
        prev && prev.serverTime >= res.data.serverTime
          ? prev
          : {
              serverTime: res.data.serverTime,
              rooms: res.data.activeRooms,
              summary: res.data.roomsSummary,
              connectedAdminConsoles: res.data.connectedAdminConsoles,
            },
      );
      setEvents((prev) => (prev.length > 0 ? prev : res.data.recentEvents ?? []));
    } else if (res.status !== 401 && res.status !== 0) {
      setOverviewError(res.error);
    }
  }, [adminFetch]);

  // Connect real-time /admin Socket.IO namespace & load overview when authenticated
  useEffect(() => {
    if (!authenticated) return;
    void loadOverview();

    setSocketStatus('connecting');
    const sock = io('/admin', {
      ...(tokenRef.current ? { auth: { token: tokenRef.current } } : {}),
      withCredentials: true,
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 1200,
      reconnectionDelayMax: 6000,
    });
    socketRef.current = sock;

    sock.on('connect', () => {
      setSocketStatus('connected');
    });
    sock.on('disconnect', () => {
      setSocketStatus((cur) => (cur === 'disconnected' ? 'disconnected' : 'reconnecting'));
    });
    sock.io.on('reconnect_attempt', () => {
      setSocketStatus('reconnecting');
    });
    sock.on('connect_error', (err) => {
      const msg = (err?.message ?? '').toLowerCase();
      if (msg.includes('invalide') || msg.includes('expir') || msg.includes('auth')) {
        handleSessionExpired();
      } else {
        setSocketStatus('reconnecting');
      }
    });
    sock.on('admin:expired', () => {
      handleSessionExpired();
    });
    sock.on('admin:rooms', (snap: AdminRoomsSnapshot) => {
      setRoomsSnapshot(snap);
      setClockOffsetMs(snap.serverTime - Date.now());
    });
    sock.on('admin:eventsInit', (initial: AdminActivityEvent[]) => {
      if (Array.isArray(initial)) setEvents(initial);
    });
    sock.on('admin:event', (evt: AdminActivityEvent) => {
      setEvents((prev) => {
        if (prev.some((e) => e.id === evt.id)) return prev;
        return [evt, ...prev].slice(0, 35);
      });
    });
    sock.on('admin:bankUpdated', () => {
      setQuestionsRefreshSignal((n) => n + 1);
      void loadOverview();
    });
    sock.on('admin:historyUpdated', () => {
      setHistoryRefreshSignal((n) => n + 1);
      void loadOverview();
    });
    sock.on('admin:reportsUpdated', () => {
      setReportsRefreshSignal((n) => n + 1);
      void loadOverview();
    });

    return () => {
      sock.disconnect();
      socketRef.current = null;
      setSocketStatus('disconnected');
    };
  }, [authenticated, loadOverview, handleSessionExpired]);

  // Global Ctrl+K / Cmd+K shortcut
  useEffect(() => {
    if (!authenticated) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [authenticated]);

  const handleAuthSubmit = async (password: string) => {
    if (!authStatus) return;
    setAuthSubmitting(true);
    setAuthError(null);
    const endpoint = authStatus.needsSetup ? '/api/admin/setup' : '/api/admin/login';
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
        cache: 'no-store',
        credentials: 'same-origin',
      });
      const data = await res.json().catch(() => ({}));
      setAuthSubmitting(false);
      if (!res.ok || typeof (data as { token?: unknown }).token !== 'string') {
        setAuthError(
          typeof (data as { error?: unknown }).error === 'string'
            ? (data as { error: string }).error
            : 'Connexion impossible.',
        );
        return;
      }
      setToken((data as { token: string }).token);
      setAuthenticated(true);
      setAuthStatus({ secretConfigured: authStatus.secretConfigured, needsSetup: false, authenticated: true });
    } catch {
      setAuthSubmitting(false);
      setAuthError('Erreur réseau lors de la connexion.');
    }
  };

  const handleLogout = async () => {
    await fetch('/api/admin/logout', {
      method: 'POST',
      credentials: 'same-origin',
      headers: tokenRef.current ? { Authorization: `Bearer ${tokenRef.current}` } : undefined,
    }).catch(() => undefined);
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }
    setSocketStatus('disconnected');
    setToken(null);
    setAuthenticated(false);
    setOverview(null);
    setRoomsSnapshot(null);
    setEvents([]);
    setSelectedRoomCode(null);
    setAuthError(null);
  };

  const handleRefreshRooms = useCallback(() => {
    if (socketRef.current?.connected) {
      socketRef.current.emit('admin:requestRooms');
      return;
    }
    void adminFetch<AdminRoomsSnapshot>('/api/admin/rooms').then((res) => {
      if (res.ok) {
        setRoomsSnapshot(res.data);
        setClockOffsetMs(res.data.serverTime - Date.now());
      }
    });
  }, [adminFetch]);

  const handleRefreshDeezer = useCallback(async () => {
    setRefreshingDeezer(true);
    const res = await adminFetch<{ ok: true }>('/api/admin/deezer/refresh', { method: 'POST' });
    setRefreshingDeezer(false);
    if (res.ok) {
      pushToast('info', 'Actualisation du catalogue Deezer lancée en arrière-plan.');
      void loadOverview();
    } else {
      pushToast('error', res.error);
    }
  }, [adminFetch, loadOverview, pushToast]);

  const handleBankMutated = useCallback(
    (opts?: { ravusTotal?: number }) => {
      if (typeof opts?.ravusTotal === 'number') {
        setOverview((prev) => (prev ? { ...prev, ravusCount: opts.ravusTotal! } : prev));
        return;
      }
      setQuestionsRefreshSignal((n) => n + 1);
      void loadOverview();
    },
    [loadOverview],
  );

  const handleRollRandom = useCallback(async () => {
    setRollingRandom(true);
    const params = new URLSearchParams();
    if (activeTab === 'questions') {
      if (questionFilters.category) params.set('category', questionFilters.category);
      if (questionFilters.difficulty) params.set('difficulty', questionFilters.difficulty);
      if (questionFilters.answerMode) params.set('answerMode', questionFilters.answerMode);
      if (questionFilters.ravus) params.set('ravus', questionFilters.ravus);
    }
    const qs = params.toString();
    const res = await adminFetch<{ question: QuizQuestion | null; poolSize: number }>(
      `/api/admin/questions/random${qs ? `?${qs}` : ''}`,
    );
    setRollingRandom(false);
    if (res.ok) {
      if (!res.data.question) {
        pushToast('info', 'Aucune question disponible pour ce tirage.');
        return;
      }
      setPreviewQuestion(res.data.question);
      setPreviewPoolSize(res.data.poolSize);
    } else {
      pushToast('error', res.error);
    }
  }, [activeTab, questionFilters, adminFetch, pushToast]);

  const handlePreviewToggleRavus = useCallback(
    async (q: QuizQuestion) => {
      const nextVal = !q.isRavus;
      const res = await adminFetch<{ ok: true; ravusTotal?: number }>(
        `/api/admin/questions/${encodeURIComponent(q.id)}/ravus`,
        { method: 'PATCH', body: { isRavus: nextVal } },
      );
      if (res.ok) {
        setPreviewQuestion((cur) =>
          cur && cur.id === q.id ? { ...cur, isRavus: nextVal || undefined } : cur,
        );
        setQuestionsRefreshSignal((n) => n + 1);
        if (typeof res.data.ravusTotal === 'number') {
          setOverview((prev) => (prev ? { ...prev, ravusCount: res.data.ravusTotal! } : prev));
        }
        pushToast('ravus', nextVal ? 'Ajoutée au Mode Ravus.' : 'Retirée du Mode Ravus.');
      } else {
        pushToast('error', res.error);
      }
    },
    [adminFetch, pushToast],
  );

  const handleAddDeezerQuestion = useCallback(
    async (question: Omit<QuizQuestion, 'id'>) => {
      const res = await adminFetch<{ ok: true; question?: QuizQuestion }>('/api/admin/questions', {
        method: 'POST',
        body: question,
      });
      if (res.ok) {
        pushToast('success', 'Question Deezer ajoutée à la banque.');
        setQuestionsRefreshSignal((n) => n + 1);
        void loadOverview();
        return { ok: true };
      }
      return { ok: false, error: res.error };
    },
    [adminFetch, loadOverview, pushToast],
  );

  const openRoom = useCallback((code: string) => {
    setSelectedRoomCode(code);
    setActiveTab('live');
    setMobileNavOpen(false);
  }, []);

  const openCategory = useCallback((category: string) => {
    setQuestionFilters({ ...DEFAULT_QUESTIONS_FILTER, category });
    setActiveTab('questions');
    setMobileNavOpen(false);
  }, []);

  const jumpToQuestionId = useCallback((rawId: string) => {
    setQuestionFilters({ ...DEFAULT_QUESTIONS_FILTER, id: rawId });
    setActiveTab('questions');
    setMobileNavOpen(false);
  }, []);

  const openEditQuestionById = useCallback(
    async (questionId: string, shortId?: string) => {
      const lookup = shortId || questionId;
      const res = await adminFetch<{ items: QuizQuestion[] }>(
        `/api/admin/questions?id=${encodeURIComponent(lookup)}&limit=10`,
      );
      if (!res.ok) {
        pushToast('error', res.error);
        return;
      }
      const match =
        res.data.items.find((q) => q.id === questionId) ??
        res.data.items.find((q) => shortId && q.shortId === shortId) ??
        res.data.items[0];
      if (!match) {
        pushToast('info', 'Question introuvable dans la banque actuelle.');
        return;
      }
      setEditingQuestion(match);
      setDuplicateSource(null);
      setEditorOpen(true);
    },
    [adminFetch, pushToast],
  );

  const filterQuestionsFromOverview = useCallback(
    (patch: { answerMode?: AnswerMode; difficulty?: QuestionDifficulty; ravus?: 'only' }) => {
      setQuestionFilters({ ...DEFAULT_QUESTIONS_FILTER, ...patch });
      setActiveTab('questions');
    },
    [],
  );

  const openNewQuestion = useCallback(() => {
    setEditingQuestion(null);
    setDuplicateSource(null);
    setEditorOpen(true);
  }, []);

  const handleCleanupEmptyQuick = useCallback(async () => {
    const res = await adminFetch<{ ok: true; closedCount: number }>(
      '/api/admin/rooms/cleanup-empty',
      { method: 'POST' },
    );
    if (res.ok) {
      pushToast(
        'info',
        res.data.closedCount > 0
          ? `${res.data.closedCount} salon(s) vide(s) fermé(s).`
          : 'Aucun salon vide à fermer.',
      );
      handleRefreshRooms();
    } else {
      pushToast('error', res.error);
    }
  }, [adminFetch, handleRefreshRooms, pushToast]);

  // Initial loading state
  if (!authStatus) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#090C15] text-slate-400">
        {authError ? (
          <p className="text-sm text-rose-300">{authError}</p>
        ) : (
          <Loader2 className="h-5 w-5 animate-spin text-amber-400" />
        )}
      </div>
    );
  }

  // Auth / Setup Screen
  if (!authenticated) {
    return (
      <MotionConfig reducedMotion="user">
        <AdminAuthScreen
          needsSetup={authStatus.needsSetup}
          error={authError}
          submitting={authSubmitting}
          onSubmit={handleAuthSubmit}
        />
      </MotionConfig>
    );
  }

  const liveActiveCount = roomsSnapshot?.summary.realActive ?? overview?.roomsSummary.realActive ?? 0;
  const openReportsCount = overview?.openReportsCount ?? 0;
  const emptyRoomsCount = roomsSnapshot?.summary.emptyIdle ?? overview?.roomsSummary.emptyIdle ?? 0;

  const streamStatusText =
    socketStatus === 'connected'
      ? 'Flux en direct'
      : socketStatus === 'reconnecting'
        ? 'Reconnexion…'
        : 'Connexion…';

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col">
      <div className="flex h-14 items-center justify-between border-b border-white/[0.08] px-4">
        <AdminStudioWordmark compact />
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="rounded-lg p-1 text-slate-400 hover:bg-white/[0.06] hover:text-white lg:hidden cursor-pointer"
          aria-label="Fermer le menu"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="p-3">
        <button
          type="button"
          onClick={() => {
            setMobileNavOpen(false);
            setPaletteOpen(true);
          }}
          className="flex w-full items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-[#0F1422] px-3 py-2 text-xs text-slate-400 transition-colors hover:border-white/[0.16] hover:text-slate-200 cursor-pointer"
        >
          <span className="inline-flex items-center gap-2 truncate">
            <Search className="h-3.5 w-3.5 shrink-0" />
            Rechercher…
          </span>
          <kbd className="rounded border border-white/[0.10] bg-[#090C15] px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
            ⌘K
          </kbd>
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-2.5" aria-label="Navigation administrateur">
        {NAV_ITEMS.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setMobileNavOpen(false);
              }}
              aria-current={active ? 'page' : undefined}
              className={`group relative flex w-full items-center justify-between gap-2.5 rounded-lg px-3 py-2.5 text-[13px] font-medium transition-colors cursor-pointer ${
                active ? 'text-white' : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="admin-sidebar-active"
                  transition={SPRING_SNAPPY}
                  className="absolute inset-0 rounded-lg border border-amber-400/20 bg-white/[0.07]"
                >
                  <span className="absolute bottom-2 left-0 top-2 w-[2.5px] rounded-r bg-amber-400" />
                </motion.span>
              )}
              <span className="relative z-10 inline-flex items-center gap-2.5 min-w-0">
                <motion.span
                  animate={active ? { scale: 1.08, rotate: 0 } : { scale: 1, rotate: 0 }}
                  whileHover={{ scale: 1.12, rotate: -6 }}
                  transition={SPRING_PLAYFUL}
                  className={`shrink-0 ${
                    active ? 'text-amber-400' : 'text-slate-500 group-hover:text-slate-300'
                  }`}
                >
                  {item.icon}
                </motion.span>
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'live' && liveActiveCount > 0 && (
                <AnimatedBadgeCount
                  value={liveActiveCount}
                  className="relative z-10 rounded-md border border-emerald-400/25 bg-emerald-500/12 px-1.5 py-0.5 text-[11px] text-emerald-300"
                />
              )}
              {item.id === 'reports' && openReportsCount > 0 && (
                <AnimatedBadgeCount
                  value={openReportsCount}
                  className="relative z-10 rounded-md border border-rose-400/25 bg-rose-500/12 px-1.5 py-0.5 text-[11px] text-rose-300"
                />
              )}
            </button>
          );
        })}
      </nav>

      <div className="space-y-1 border-t border-white/[0.08] p-3 text-xs">
        <div className="flex items-center gap-2 px-2.5 py-1.5 text-[11px] text-slate-400">
          <span
            className={`h-1.5 w-1.5 shrink-0 rounded-full ${
              socketStatus === 'connected'
                ? 'bg-emerald-400'
                : 'bg-amber-400'
            }`}
          />
          <span>{streamStatusText}</span>
        </div>

        <button
          type="button"
          onClick={() => setDiscreetMode((v) => !v)}
          className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left font-medium transition-colors cursor-pointer ${
            discreetMode
              ? 'bg-[#772CE8]/15 text-[#D6BCFA]'
              : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
          }`}
        >
          {discreetMode ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          {discreetMode ? 'Mode discret actif' : 'Mode discret'}
        </button>

        <a
          href="/"
          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 font-medium text-slate-400 transition-colors hover:bg-white/[0.04] hover:text-slate-200"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Retour au jeu
        </a>

        <button
          type="button"
          onClick={() => void handleLogout()}
          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 font-medium text-slate-500 transition-colors hover:bg-rose-500/10 hover:text-rose-300 cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" />
          Déconnexion
        </button>
      </div>
    </div>
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-screen bg-[#090C15] text-slate-100">
        {/* Desktop Sidebar */}
        <aside className="fixed inset-y-0 left-0 z-40 hidden h-dvh w-[248px] shrink-0 border-r border-white/[0.08] bg-[#0B0F1A] lg:block">
          {renderSidebarContent()}
        </aside>

        {/* Mobile Drawer */}
        <AnimatePresence>
          {mobileNavOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileNavOpen(false)}
              className="fixed inset-0 z-50 bg-black/65 lg:hidden"
            >
              <motion.aside
                initial={{ x: '-100%' }}
                animate={{ x: 0 }}
                exit={{ x: '-100%' }}
                transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
                onClick={(e) => e.stopPropagation()}
                className="h-full w-[260px] border-r border-white/[0.10] bg-[#0B0F1A]"
              >
                {renderSidebarContent()}
              </motion.aside>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Main Column */}
        <div className="flex min-w-0 flex-1 flex-col lg:pl-[248px]">
          <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-white/[0.08] bg-[#090C15] px-4 sm:px-6">
            {/* Subtle top hairline refresh indicator */}
            <AnimatePresence>
              {overviewLoading && (
                <motion.div
                  initial={{ scaleX: 0, opacity: 0.9 }}
                  animate={{ scaleX: 0.72, opacity: 1 }}
                  exit={{ scaleX: 1, opacity: 0 }}
                  transition={{ duration: 0.35, ease: EASE_OUT_EXPO }}
                  className="pointer-events-none absolute bottom-0 left-0 right-0 h-[2px] origin-left bg-amber-400/80"
                />
              )}
            </AnimatePresence>

            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className="rounded-lg p-1.5 text-slate-300 hover:bg-white/[0.06] lg:hidden cursor-pointer"
                aria-label="Ouvrir le menu"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="flex min-w-0 items-baseline gap-2">
                <span className="hidden text-xs font-medium text-slate-500 sm:inline">
                  Atelier /
                </span>
                <motion.h1
                  key={activeTab}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                  className="truncate font-display text-base font-bold tracking-tight text-white sm:text-lg"
                >
                  {TAB_TITLES[activeTab]}
                </motion.h1>
                {discreetMode && (
                  <span className="hidden text-xs font-medium text-[#A970FF] sm:inline">
                    · Discret
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                className="inline-flex h-8 items-center gap-2 rounded-lg border border-white/[0.08] bg-[#0F1422] px-2.5 text-xs text-slate-400 transition-colors hover:border-white/[0.16] hover:text-white cursor-pointer"
                aria-label="Recherche rapide"
              >
                <Search className="h-3.5 w-3.5" />
                <span className="hidden md:inline font-mono text-[10px] text-slate-500">⌘K</span>
              </button>

              {activeTab !== 'questions' && (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={openNewQuestion}
                  className="launch-btn-amber inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-[#090D16] whitespace-nowrap cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Nouvelle question</span>
                  <span className="sm:hidden">Créer</span>
                </motion.button>
              )}
            </div>
          </header>

          <main className="mx-auto w-full max-w-[1380px] flex-1 px-4 py-5 sm:px-6">
            <AdminTabErrorBoundary
              resetKey={activeTab}
              onGoOverview={() => setActiveTab('overview')}
            >
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
              >
                {activeTab === 'overview' && (
                  <AdminOverviewTab
                    overview={overview}
                    overviewError={overviewError}
                    roomsSnapshot={roomsSnapshot}
                    events={events}
                    clockOffsetMs={clockOffsetMs}
                    discreetMode={discreetMode}
                    refreshingDeezer={refreshingDeezer}
                    onRetryOverview={() => void loadOverview()}
                    onNavigate={setActiveTab}
                    onOpenRoom={openRoom}
                    onFilterQuestions={filterQuestionsFromOverview}
                    onRefreshDeezer={() => void handleRefreshDeezer()}
                    onRollRandom={() => void handleRollRandom()}
                    onOpenQuality={() => {
                      setQualityOpen(true);
                      setActiveTab('questions');
                    }}
                  />
                )}

                {activeTab === 'live' && (
                  <AdminLiveTab
                    snapshot={roomsSnapshot}
                    clockOffsetMs={clockOffsetMs}
                    selectedCode={selectedRoomCode}
                    discreetMode={discreetMode}
                    broadcastOpen={broadcastOpen}
                    onBroadcastOpenChange={setBroadcastOpen}
                    onSelectCode={setSelectedRoomCode}
                    onRefreshRooms={handleRefreshRooms}
                    onJumpToQuestionId={jumpToQuestionId}
                    adminFetch={adminFetch}
                    pushToast={pushToast}
                  />
                )}

                {activeTab === 'questions' && (
                  <AdminQuestionsTab
                    filters={questionFilters}
                    onFiltersChange={setQuestionFilters}
                    refreshSignal={questionsRefreshSignal}
                    discreetMode={discreetMode}
                    qualityOpen={qualityOpen}
                    onQualityOpenChange={setQualityOpen}
                    onNewQuestion={openNewQuestion}
                    onOpenDeezer={() => setDeezerModalOpen(true)}
                    onEditQuestion={(q) => {
                      setEditingQuestion(q);
                      setDuplicateSource(null);
                      setEditorOpen(true);
                    }}
                    onDuplicateQuestion={(q) => {
                      setEditingQuestion(null);
                      setDuplicateSource(q);
                      setEditorOpen(true);
                    }}
                    onPreviewQuestion={(q) => {
                      setPreviewQuestion(q);
                      setPreviewPoolSize(undefined);
                    }}
                    onRollRandom={() => void handleRollRandom()}
                    onBankMutated={handleBankMutated}
                    adminFetch={adminFetch}
                    pushToast={pushToast}
                  />
                )}

                {activeTab === 'categories' && (
                  <AdminCategoriesTab
                    overview={overview}
                    onOpenCategory={openCategory}
                  />
                )}

                {activeTab === 'history' && (
                  <AdminHistoryTab
                    analytics={overview?.historyAnalytics ?? null}
                    refreshSignal={historyRefreshSignal}
                    discreetMode={discreetMode}
                    onJumpToQuestionId={jumpToQuestionId}
                    onHistoryMutated={() => {
                      setQuestionsRefreshSignal((n) => n + 1);
                      void loadOverview();
                    }}
                    adminFetch={adminFetch}
                    pushToast={pushToast}
                  />
                )}

                {activeTab === 'reports' && (
                  <AdminReportsTab
                    refreshSignal={reportsRefreshSignal}
                    onJumpToQuestionId={jumpToQuestionId}
                    onEditQuestionById={(qId, sId) => void openEditQuestionById(qId, sId)}
                    onReportsMutated={() => void loadOverview()}
                    adminFetch={adminFetch}
                    pushToast={pushToast}
                  />
                )}
              </motion.div>
            </AdminTabErrorBoundary>
          </main>
        </div>

        {/* Modals & Palette */}
        <AdminCommandPalette
          open={paletteOpen}
          onClose={() => setPaletteOpen(false)}
          rooms={roomsSnapshot?.rooms ?? []}
          categories={overview?.categories ?? []}
          discreetMode={discreetMode}
          emptyRoomsCount={emptyRoomsCount}
          onNavigate={setActiveTab}
          onOpenRoom={openRoom}
          onOpenCategory={openCategory}
          onSearchQuestionId={jumpToQuestionId}
          onNewQuestion={openNewQuestion}
          onOpenDeezer={() => setDeezerModalOpen(true)}
          onRollRandom={() => void handleRollRandom()}
          onOpenQuality={() => {
            setQualityOpen(true);
            setActiveTab('questions');
          }}
          onToggleDiscreet={() => setDiscreetMode((v) => !v)}
          onOpenBroadcast={() => {
            setBroadcastOpen(true);
            setActiveTab('live');
          }}
          onCleanupEmpty={() => void handleCleanupEmptyQuick()}
        />

        <AdminQuestionEditorModal
          open={editorOpen}
          editingQuestion={editingQuestion}
          duplicateSource={duplicateSource}
          defaultCategory={questionFilters.category || undefined}
          categories={overview?.categories ?? []}
          onClose={() => setEditorOpen(false)}
          onSaved={(_saved, isEdit) => {
            pushToast(
              'success',
              isEdit ? 'Question mise à jour.' : 'Nouvelle question ajoutée.',
            );
            setQuestionsRefreshSignal((n) => n + 1);
            void loadOverview();
          }}
          adminFetch={adminFetch}
        />

        <AdminQuestionPreviewModal
          question={previewQuestion}
          poolSize={previewPoolSize}
          rolling={rollingRandom}
          discreetMode={discreetMode}
          onClose={() => setPreviewQuestion(null)}
          onRollNext={previewPoolSize !== undefined ? () => void handleRollRandom() : undefined}
          onEdit={(q) => {
            setEditingQuestion(q);
            setDuplicateSource(null);
            setEditorOpen(true);
          }}
          onToggleRavus={(q) => void handlePreviewToggleRavus(q)}
        />

        <DeezerTrackModal
          open={deezerModalOpen}
          onClose={() => setDeezerModalOpen(false)}
          onAddQuestion={handleAddDeezerQuestion}
        />

        <AdminToastStack toasts={toasts} onDismiss={dismissToast} />
      </div>
    </MotionConfig>
  );
}
