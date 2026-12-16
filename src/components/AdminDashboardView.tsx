import {
  Activity,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Check,
  Clock,
  Disc3,
  Eye,
  EyeOff,
  FolderKanban,
  Hash,
  History,
  Layers,
  Lock,
  LogOut,
  Pause,
  Pencil,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Trash2,
  Trophy,
  Undo2,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  COUNTRY_BY_CODE,
  COUNTRY_CATALOG,
  formatPopulationFr,
} from '../shared/orderCountries.ts';
import {
  ALL_CATEGORIES,
  ALL_DIFFICULTIES,
  HISTORY_ORDER_CATEGORY,
  isBetaCategory,
  MATH_CATEGORY,
  ORDER_GENERAL_CATEGORY,
} from '../shared/types.ts';
import { CountryFlag } from './CountryFlag.tsx';
import { DeezerTrackModal } from './DeezerTrackModal.tsx';
import type {
  AnswerMode,
  GameHistoryRecord,
  MediaType,
  OrderMusicItem,
  QuestionDifficulty,
  QuizQuestion,
  RoomMode,
  RoomPhase,
} from '../shared/types.ts';

type AdminTab = 'overview' | 'questions' | 'history';

interface ActiveRoomSummary {
  code: string;
  mode: RoomMode;
  streamerChannel?: string;
  phase: RoomPhase;
  playerCount: number;
  hostName: string;
  currentQuestion: number;
  totalQuestions: number;
  createdAt: number;
}

interface AdminOverviewData {
  totalQuestions: number;
  qcmCount: number;
  freeCount: number;
  orderCount?: number;
  ravusCount?: number;
  byCategory: Record<string, number>;
  byDifficulty: Record<QuestionDifficulty, number>;
  activeRoomsCount: number;
  activeRooms?: ActiveRoomSummary[];
  historyCount: number;
  latestGame: GameHistoryRecord | null;
  recentGames?: GameHistoryRecord[];
  postgres: {
    configured: boolean;
    connected: boolean;
  };
}

interface QuestionsListResponse {
  items: QuizQuestion[];
  total: number;
  ravusTotal?: number;
  page: number;
  limit: number;
  totalPages: number;
  categories: string[];
}

interface QuestionFormState {
  prompt: string;
  category: string;
  difficulty: QuestionDifficulty;
  answerMode: AnswerMode;
  mediaType: MediaType;
  mediaUrl: string;
  options: string[];
  correctIndex: number;
  correctAnswerDisplay: string;
  acceptedAnswersText: string;
  disableTypoTolerance: boolean;
  orderGenreLabel: string;
  orderItems: OrderMusicItem[];
  explanation: string;
  explanationMediaType: MediaType;
  explanationMediaUrl: string;
  author: string;
  isRavus: boolean;
}

const DIFFICULTY_LABELS: Record<QuestionDifficulty, string> = {
  facile: 'Facile',
  moyen: 'Moyen',
  difficile: 'Difficile',
};

const PHASE_LABELS: Record<RoomPhase, string> = {
  LOBBY: 'Salon d’attente',
  COUNTDOWN: 'Lancement',
  QUESTION: 'En jeu',
  REVEAL: 'Révélation',
  FINISHED: 'Podium final',
};

function createEmptyForm(defaultCategory = ALL_CATEGORIES[0] || 'Culture générale'): QuestionFormState {
  const isOrderCountryCategory = defaultCategory === ORDER_GENERAL_CATEGORY;
  const isMathCategory = defaultCategory === MATH_CATEGORY;
  const isHistoryOrderCategory = defaultCategory === HISTORY_ORDER_CATEGORY;
  const isOrderCategory = isOrderCountryCategory || isMathCategory || isHistoryOrderCategory;
  return {
    prompt: isOrderCountryCategory
      ? 'Range ces pays du plus peuplé au moins peuplé :'
      : isMathCategory
        ? 'Classe ces calculs du plus petit résultat au plus grand'
        : isHistoryOrderCategory
          ? 'Replace ces événements du plus ancien au plus récent'
          : '',
    category: defaultCategory,
    difficulty: 'moyen',
    answerMode: isOrderCategory ? 'order' : 'qcm',
    mediaType: 'none',
    mediaUrl: '',
    options: ['', '', '', ''],
    correctIndex: 0,
    correctAnswerDisplay: '',
    acceptedAnswersText: '',
    disableTypoTolerance: false,
    orderGenreLabel: '',
    orderItems: [],
    explanation: '',
    explanationMediaType: 'none',
    explanationMediaUrl: '',
    author: '',
    isRavus: false,
  };
}

function formFromQuestion(q: QuizQuestion): QuestionFormState {
  const opts = q.options && q.options.length > 0 ? [...q.options] : ['', '', '', ''];
  while (opts.length < 4) opts.push('');
  const primaryDisplay = q.correctAnswerDisplay || q.acceptedAnswers?.[0] || '';
  const extraVariants = (q.acceptedAnswers ?? []).filter((a) => a !== primaryDisplay);

  const orderedItems = (() => {
    const raw = q.orderItems ?? [];
    if (raw.length === 0) return [];
    if (q.correctOrderIds && q.correctOrderIds.length > 0) {
      const byId = new Map(raw.map((item) => [item.id, item]));
      const sorted: OrderMusicItem[] = [];
      for (const id of q.correctOrderIds) {
        const found = byId.get(id);
        if (found) {
          sorted.push({ ...found });
          byId.delete(id);
        }
      }
      for (const leftover of byId.values()) {
        sorted.push({ ...leftover });
      }
      return sorted;
    }
    return [...raw]
      .sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0))
      .map((item) => ({ ...item }));
  })();

  return {
    prompt: q.prompt,
    category: q.category,
    difficulty: q.difficulty ?? 'moyen',
    answerMode: q.answerMode,
    mediaType: q.mediaType ?? 'none',
    mediaUrl: q.mediaUrl ?? '',
    options: opts.slice(0, 4),
    correctIndex: q.correctIndex ?? 0,
    correctAnswerDisplay: primaryDisplay,
    acceptedAnswersText: extraVariants.join('\n'),
    disableTypoTolerance: Boolean(q.disableTypoTolerance),
    orderGenreLabel: q.orderGenreLabel ?? '',
    orderItems: orderedItems,
    explanation: q.explanation ?? '',
    explanationMediaType: q.explanationMediaType ?? 'none',
    explanationMediaUrl: q.explanationMediaUrl ?? '',
    author: q.author ?? '',
    isRavus: Boolean(q.isRavus),
  };
}

function formatDateTime(ts: number): string {
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return '—';
  }
}

function formatCompactDate(ts: number): string {
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return '—';
  }
}

function formatDuration(startedAt: number, endedAt: number): string {
  const sec = Math.max(0, Math.round((endedAt - startedAt) / 1000));
  const min = Math.floor(sec / 60);
  const rem = sec % 60;
  if (min === 0) return `${rem} s`;
  return `${min} min ${String(rem).padStart(2, '0')} s`;
}

function AnimatedNumber({ value }: { value: number }) {
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setDisplay(value);
      return;
    }
    const start = display;
    const diff = value - start;
    if (diff === 0) return;

    let rafId = 0;
    const duration = 520;
    const startedAt = performance.now();

    const tick = (now: number) => {
      const elapsed = Math.min(1, (now - startedAt) / duration);
      const eased = 1 - Math.pow(1 - elapsed, 3);
      setDisplay(Math.round(start + diff * eased));
      if (elapsed < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return <>{new Intl.NumberFormat('fr-FR').format(display)}</>;
}

const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

export function AdminDashboardView() {
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [secretConfigured, setSecretConfigured] = useState(true);

  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');

  // Overview state
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(false);

  // Questions & Categories manager state
  const [questionsData, setQuestionsData] = useState<QuestionsListResponse | null>(null);
  const [questionsLoading, setQuestionsLoading] = useState(false);
  const [categoriesPanelOpen, setCategoriesPanelOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [idQuery, setIdQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [difficultyFilter, setDifficultyFilter] = useState<'' | QuestionDifficulty>('');
  const [modeFilter, setModeFilter] = useState<'' | AnswerMode>('');
  const [ravusFilter, setRavusFilter] = useState<'' | 'only' | 'exclude'>('');
  const [togglingRavusIds, setTogglingRavusIds] = useState<Record<string, boolean>>({});
  const [playingPreviewId, setPlayingPreviewId] = useState<string | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const [page, setPage] = useState(1);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [actionBanner, setActionBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Create / Edit modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [deezerModalOpen, setDeezerModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingShortId, setEditingShortId] = useState<string | null>(null);
  const [formState, setFormState] = useState<QuestionFormState>(() => createEmptyForm());
  const [selectedCountryCode, setSelectedCountryCode] = useState<string>('FR');
  const [formSaving, setFormSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // History state
  const [historyItems, setHistoryItems] = useState<GameHistoryRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historySearch, setHistorySearch] = useState('');
  const [historyModeFilter, setHistoryModeFilter] = useState<'all' | 'normal' | 'streamer'>('all');
  const [showTestGames, setShowTestGames] = useState(true);
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);
  const [confirmDeleteHistoryId, setConfirmDeleteHistoryId] = useState<string | null>(null);
  const [confirmRevertRavusId, setConfirmRevertRavusId] = useState<string | null>(null);
  const [revertingRavusId, setRevertingRavusId] = useState<string | null>(null);
  const [historyActionError, setHistoryActionError] = useState<string | null>(null);

  const adminFetch = useCallback(
    async (url: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      if (adminToken) {
        headers.set('Authorization', `Bearer ${adminToken}`);
      }
      if (init.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      const res = await fetch(url, { ...init, headers });
      if (res.status === 401 && adminToken) {
        setAdminToken(null);
        setAuthError('Votre session a expiré. Veuillez vous reconnecter.');
      }
      return res;
    },
    [adminToken],
  );

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/admin/status');
        if (res.ok && active) {
          const data = (await res.json()) as {
            secretConfigured: boolean;
            needsSetup: boolean;
            authenticated: boolean;
          };
          setSecretConfigured(data.secretConfigured);
          setNeedsSetup(data.needsSetup);
        }
      } catch {
        // ignore
      } finally {
        if (active) setAuthLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const loadOverview = useCallback(async () => {
    if (!adminToken) return;
    setOverviewLoading(true);
    try {
      const res = await adminFetch('/api/admin/overview');
      if (res.ok) {
        const data = (await res.json()) as AdminOverviewData;
        setOverview(data);
      }
    } finally {
      setOverviewLoading(false);
    }
  }, [adminToken, adminFetch]);

  const loadQuestions = useCallback(async () => {
    if (!adminToken) return;
    setQuestionsLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: '25',
      });
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      if (idQuery.trim()) params.set('id', idQuery.trim());
      if (categoryFilter) params.set('category', categoryFilter);
      if (difficultyFilter) params.set('difficulty', difficultyFilter);
      if (modeFilter) params.set('answerMode', modeFilter);
      if (ravusFilter) params.set('ravus', ravusFilter);

      const res = await adminFetch(`/api/admin/questions?${params.toString()}`);
      if (res.ok) {
        const data = (await res.json()) as QuestionsListResponse;
        setQuestionsData(data);
      }
    } finally {
      setQuestionsLoading(false);
    }
  }, [adminToken, adminFetch, page, searchQuery, idQuery, categoryFilter, difficultyFilter, modeFilter, ravusFilter]);

  const loadHistory = useCallback(async () => {
    if (!adminToken) return;
    setHistoryLoading(true);
    try {
      const res = await adminFetch('/api/admin/history');
      if (res.ok) {
        const data = (await res.json()) as { items: GameHistoryRecord[] };
        setHistoryItems(data.items ?? []);
      }
    } finally {
      setHistoryLoading(false);
    }
  }, [adminToken, adminFetch]);

  useEffect(() => {
    if (!adminToken) return;
    void loadOverview();
  }, [adminToken, loadOverview]);

  useEffect(() => {
    if (!adminToken || activeTab !== 'questions') return;
    const t = setTimeout(() => {
      void loadQuestions();
    }, 150);
    return () => clearTimeout(t);
  }, [adminToken, activeTab, loadQuestions]);

  useEffect(() => {
    if (!adminToken || activeTab !== 'history') return;
    void loadHistory();
  }, [adminToken, activeTab, loadHistory]);

  useEffect(() => {
    if (activeTab !== 'questions' && previewAudioRef.current) {
      previewAudioRef.current.pause();
      setPlayingPreviewId(null);
    }
  }, [activeTab]);

  useEffect(() => {
    return () => {
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current.removeAttribute('src');
        previewAudioRef.current = null;
      }
    };
  }, []);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!passwordInput) {
      setAuthError('Veuillez saisir le mot de passe.');
      return;
    }
    if (needsSetup && passwordInput !== confirmPasswordInput) {
      setAuthError('Les deux mots de passe ne correspondent pas.');
      return;
    }

    setAuthSubmitting(true);
    try {
      const endpoint = needsSetup ? '/api/admin/setup' : '/api/admin/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: passwordInput }),
      });
      const data = (await res.json()) as { ok?: boolean; token?: string; error?: string };
      if (!res.ok || !data.token) {
        setAuthError(data.error || 'Accès refusé.');
        return;
      }
      setAdminToken(data.token);
      setNeedsSetup(false);
      setPasswordInput('');
      setConfirmPasswordInput('');
    } catch {
      setAuthError('Impossible de contacter le serveur.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    try {
      await adminFetch('/api/admin/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setAdminToken(null);
    setOverview(null);
    setQuestionsData(null);
    setHistoryItems([]);
  };

  const sortedCountryCatalog = useMemo(
    () => [...COUNTRY_CATALOG].sort((a, b) => a.name.localeCompare(b.name, 'fr')),
    [],
  );

  const availableCountryCatalog = useMemo(() => {
    const usedCodes = new Set(
      formState.orderItems
        .map((item) => item.countryCode?.toUpperCase())
        .filter((code): code is string => Boolean(code)),
    );
    return sortedCountryCatalog.filter((c) => !usedCodes.has(c.code));
  }, [sortedCountryCatalog, formState.orderItems]);

  useEffect(() => {
    if (availableCountryCatalog.length === 0) return;
    if (!availableCountryCatalog.some((c) => c.code === selectedCountryCode)) {
      setSelectedCountryCode(availableCountryCatalog[0].code);
    }
  }, [availableCountryCatalog, selectedCountryCode]);

  const handleAddCountryToOrder = (code: string) => {
    const country = COUNTRY_BY_CODE.get(code.toUpperCase());
    if (!country) return;
    setFormState((s) => {
      if (s.orderItems.length >= 8) return s;
      if (s.orderItems.some((item) => item.countryCode?.toUpperCase() === country.code)) {
        return s;
      }
      const nextItems: OrderMusicItem[] = [
        ...s.orderItems,
        {
          id: `country-${country.code.toLowerCase()}-${Date.now().toString(36)}`,
          title: country.name,
          artist: country.region,
          subtitle: country.region,
          countryCode: country.code,
          flagColors: [...country.flagColors],
          metricValue: country.population,
          metricDisplay: formatPopulationFr(country.population),
          itemKind: 'country',
          rank: s.orderItems.length + 1,
        },
      ];
      return { ...s, orderItems: nextItems };
    });
  };

  const handleAddCustomOrderItem = () => {
    setFormState((s) => {
      if (s.orderItems.length >= 8) return s;
      const idx = s.orderItems.length + 1;
      const nextItems: OrderMusicItem[] = [
        ...s.orderItems,
        {
          id: `item-${Date.now().toString(36)}-${idx}`,
          title: '',
          artist: '',
          subtitle: '',
          metricDisplay: '',
          flagColors: ['#38BDF8', '#0EA5E9', '#1E293B'],
          itemKind: s.category === HISTORY_ORDER_CATEGORY ? 'history' : 'generic',
          rank: idx,
        },
      ];
      return { ...s, orderItems: nextItems };
    });
  };

  const handleMoveOrderItem = (index: number, delta: -1 | 1) => {
    setFormState((s) => {
      const target = index + delta;
      if (target < 0 || target >= s.orderItems.length) return s;
      const next = [...s.orderItems];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return {
        ...s,
        orderItems: next.map((item, idx) => ({ ...item, rank: idx + 1 })),
      };
    });
  };

  const handleRemoveOrderItem = (index: number) => {
    setFormState((s) => ({
      ...s,
      orderItems: s.orderItems
        .filter((_, idx) => idx !== index)
        .map((item, idx) => ({ ...item, rank: idx + 1 })),
    }));
  };

  const handleUpdateOrderItem = (index: number, patch: Partial<OrderMusicItem>) => {
    setFormState((s) => ({
      ...s,
      orderItems: s.orderItems.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
    }));
  };

  const openCreateModal = () => {
    setEditingId(null);
    setEditingShortId(null);
    setFormState(createEmptyForm(categoryFilter || ALL_CATEGORIES[0] || 'Culture générale'));
    setSelectedCountryCode('FR');
    setFormError(null);
    setEditorOpen(true);
  };

  const openEditModal = (q: QuizQuestion) => {
    setEditingId(q.id);
    setEditingShortId(q.shortId ?? q.id);
    setFormState(formFromQuestion(q));
    setFormError(null);
    setEditorOpen(true);
  };

  const handleSaveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    let qcmOptions: string[] | undefined;
    let qcmCorrectIndex: number | undefined;
    let normalizedOrderItems: OrderMusicItem[] | undefined;
    let correctOrderIds: string[] | undefined;

    if (formState.answerMode === 'qcm') {
      const indexedOptions = formState.options
        .map((o, idx) => ({ text: o.trim(), originalIdx: idx }))
        .filter((entry) => entry.text.length > 0);
      if (indexedOptions.length < 2) {
        setFormError('Veuillez renseigner au moins 2 choix non vides.');
        return;
      }
      const mappedIdx = indexedOptions.findIndex(
        (entry) => entry.originalIdx === formState.correctIndex,
      );
      if (mappedIdx === -1) {
        setFormError('La bonne réponse sélectionnée ne peut pas être vide.');
        return;
      }
      qcmOptions = indexedOptions.map((entry) => entry.text);
      qcmCorrectIndex = mappedIdx;
    } else if (formState.answerMode === 'order') {
      if (formState.orderItems.length < 2) {
        setFormError('Ajoutez au moins 2 éléments à classer (5 recommandés).');
        return;
      }
      for (let i = 0; i < formState.orderItems.length; i += 1) {
        if (!formState.orderItems[i].title.trim()) {
          setFormError(`L’élément #${i + 1} du classement doit avoir un nom.`);
          return;
        }
      }
      normalizedOrderItems = formState.orderItems.map((item, idx) => {
        const cleanId =
          item.id.trim() ||
          `item-${idx + 1}-${Date.now().toString(36)}`;
        return {
          ...item,
          id: cleanId,
          title: item.title.trim(),
          subtitle: item.subtitle?.trim() || undefined,
          metricDisplay: item.metricDisplay?.trim() || undefined,
          rank: idx + 1,
        };
      });
      correctOrderIds = normalizedOrderItems.map((item) => item.id);
    }

    setFormSaving(true);

    try {
      const acceptedList = formState.acceptedAnswersText
        .split(/\n|,/)
        .map((s) => s.trim())
        .filter(Boolean);

      const payload = {
        prompt: formState.prompt.trim(),
        category: formState.category.trim(),
        difficulty: formState.difficulty,
        answerMode: formState.answerMode,
        mediaType: formState.mediaType,
        mediaUrl: formState.mediaType === 'none' ? undefined : formState.mediaUrl.trim(),
        options: qcmOptions,
        correctIndex: qcmCorrectIndex,
        correctAnswerDisplay:
          formState.answerMode === 'free' ? formState.correctAnswerDisplay.trim() : undefined,
        acceptedAnswers: formState.answerMode === 'free' ? acceptedList : undefined,
        disableTypoTolerance:
          formState.answerMode === 'free' ? formState.disableTypoTolerance : undefined,
        orderItems: normalizedOrderItems,
        correctOrderIds,
        orderGenreLabel:
          formState.answerMode === 'order'
            ? formState.orderGenreLabel.trim() || undefined
            : undefined,
        explanation: formState.explanation.trim() || undefined,
        explanationMediaType: formState.explanationMediaType,
        explanationMediaUrl:
          formState.explanationMediaType === 'none'
            ? undefined
            : formState.explanationMediaUrl.trim(),
        author: formState.author.trim() || undefined,
        isRavus: formState.isRavus,
      };

      const url = editingId
        ? `/api/admin/questions/${encodeURIComponent(editingId)}`
        : '/api/admin/questions';
      const method = editingId ? 'PUT' : 'POST';

      const res = await adminFetch(url, {
        method,
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setFormError(data.error || 'Enregistrement impossible.');
        return;
      }

      setEditorOpen(false);
      setActionBanner({
        type: 'ok',
        text: editingId ? 'Question mise à jour.' : 'Nouvelle question ajoutée.',
      });
      await Promise.all([loadQuestions(), loadOverview()]);
    } catch {
      setFormError('Erreur réseau lors de la sauvegarde.');
    } finally {
      setFormSaving(false);
    }
  };

  const handleAddDeezerAdminQuestion = useCallback(
    async (question: Omit<QuizQuestion, 'id'>): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await adminFetch('/api/admin/questions', {
          method: 'POST',
          body: JSON.stringify(question),
        });
        const data = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok || !data.ok) {
          return { ok: false, error: data.error || 'Enregistrement impossible.' };
        }
        setActionBanner({
          type: 'ok',
          text: 'Extrait Deezer ajouté dans Blindtest V2 (Bêta).',
        });
        await Promise.all([loadQuestions(), loadOverview()]);
        return { ok: true };
      } catch {
        return { ok: false, error: 'Erreur réseau lors de la sauvegarde.' };
      }
    },
    [adminFetch, loadOverview, loadQuestions],
  );

  const handleDeleteQuestion = async (id: string) => {
    setConfirmDeleteId(null);
    try {
      const res = await adminFetch(`/api/admin/questions/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setActionBanner({ type: 'err', text: data.error || 'Suppression impossible.' });
        return;
      }
      setActionBanner({ type: 'ok', text: 'Question supprimée.' });
      await Promise.all([loadQuestions(), loadOverview()]);
    } catch {
      setActionBanner({ type: 'err', text: 'Erreur réseau lors de la suppression.' });
    }
  };

  const handleToggleQuestionRavus = async (q: QuizQuestion) => {
    const nextValue = !q.isRavus;
    setTogglingRavusIds((prev) => ({ ...prev, [q.id]: true }));
    try {
      const res = await adminFetch(
        `/api/admin/questions/${encodeURIComponent(q.id)}/ravus`,
        {
          method: 'PATCH',
          body: JSON.stringify({ isRavus: nextValue }),
        },
      );
      const data = (await res.json()) as {
        ok?: boolean;
        question?: QuizQuestion;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setActionBanner({
          type: 'err',
          text: data.error || 'Impossible de modifier le Mode Ravus.',
        });
        return;
      }

      setQuestionsData((prev) => {
        if (!prev) return prev;
        const delta = nextValue ? 1 : -1;
        const nextItems = prev.items
          .map((item) =>
            item.id === q.id
              ? data.question ?? { ...item, isRavus: nextValue || undefined }
              : item,
          )
          .filter((item) => {
            if (ravusFilter === 'only') return Boolean(item.isRavus);
            if (ravusFilter === 'exclude') return !item.isRavus;
            return true;
          });

        return {
          ...prev,
          items: nextItems,
          ravusTotal: Math.max(0, (prev.ravusTotal ?? 0) + delta),
        };
      });

      void loadOverview();
      if (ravusFilter) {
        void loadQuestions();
      }
    } catch {
      setActionBanner({
        type: 'err',
        text: 'Erreur réseau lors de la mise à jour du Mode Ravus.',
      });
    } finally {
      setTogglingRavusIds((prev) => {
        const copy = { ...prev };
        delete copy[q.id];
        return copy;
      });
    }
  };

  const handleToggleAudioPreview = (q: QuizQuestion) => {
    if (!q.mediaUrl) return;
    if (!previewAudioRef.current) {
      const audio = new Audio();
      audio.preload = 'none';
      audio.addEventListener('ended', () => setPlayingPreviewId(null));
      audio.addEventListener('error', () => setPlayingPreviewId(null));
      previewAudioRef.current = audio;
    }
    const audio = previewAudioRef.current;
    if (playingPreviewId === q.id && !audio.paused) {
      audio.pause();
      setPlayingPreviewId(null);
      return;
    }
    audio.pause();
    audio.src = q.mediaUrl;
    audio.load();
    setPlayingPreviewId(q.id);
    audio.play().catch(() => setPlayingPreviewId(null));
  };

  const handleDeleteHistory = async (id: string) => {
    setConfirmDeleteHistoryId(null);
    setHistoryActionError(null);
    try {
      const res = await adminFetch(`/api/admin/history/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setHistoryItems((prev) => prev.filter((item) => item.id !== id));
        void loadOverview();
      }
    } catch {
      // ignore
    }
  };

  const handleRevertHistoryRavus = async (id: string) => {
    setRevertingRavusId(id);
    setHistoryActionError(null);
    try {
      const res = await adminFetch(`/api/admin/history/${encodeURIComponent(id)}/revert-ravus`, {
        method: 'POST',
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        revertedAt?: number;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setHistoryActionError(
          data.error || 'Impossible d’annuler les ajouts Mode Ravus pour cette partie.',
        );
        return;
      }
      const revertedAt = data.revertedAt ?? Date.now();
      setHistoryItems((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, autoRavusRevertedAt: revertedAt } : item,
        ),
      );
      setConfirmRevertRavusId(null);
      void loadOverview();
      void loadQuestions();
    } catch {
      setHistoryActionError('Erreur réseau lors de l’annulation des ajouts Mode Ravus.');
    } finally {
      setRevertingRavusId(null);
    }
  };

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return historyItems.filter((item) => {
      if (historyModeFilter !== 'all' && item.mode !== historyModeFilter) return false;
      if (!showTestGames && item.isTestGame) return false;
      if (!q) return true;
      const haystack = [
        item.roomCode,
        item.streamerChannel ?? '',
        ...item.players.map((p) => `${p.nickname} ${p.twitchLogin ?? ''}`),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [historyItems, historySearch, historyModeFilter, showTestGames]);

  const categoryOptions = useMemo(() => {
    const set = new Set<string>(ALL_CATEGORIES);
    if (overview) {
      for (const c of Object.keys(overview.byCategory)) set.add(c);
    }
    if (questionsData) {
      for (const c of questionsData.categories) set.add(c);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'fr'));
  }, [overview, questionsData]);

  const sortedCategoriesWithCount = useMemo(() => {
    const counts = overview?.byCategory ?? {};
    return categoryOptions
      .map((cat) => ({ cat, count: counts[cat] ?? 0 }))
      .sort((a, b) => b.count - a.count || a.cat.localeCompare(b.cat, 'fr'));
  }, [categoryOptions, overview]);

  const recentGames = useMemo(() => {
    if (overview?.recentGames && overview.recentGames.length > 0) {
      return overview.recentGames;
    }
    if (overview?.latestGame) {
      return [overview.latestGame];
    }
    return [];
  }, [overview]);

  const activeRooms = overview?.activeRooms ?? [];
  const totalQ = overview?.totalQuestions ?? 0;
  const orderCount = overview?.orderCount ?? 0;
  const qcmPct = totalQ > 0 ? Math.round(((overview?.qcmCount ?? 0) / totalQ) * 100) : 50;
  const orderPct = totalQ > 0 ? Math.round((orderCount / totalQ) * 100) : 0;
  const freePct = totalQ > 0 ? Math.max(0, 100 - qcmPct - orderPct) : 50;

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#090C15] px-4 text-sm text-slate-400">
        Chargement de l’espace de gestion...
      </div>
    );
  }

  if (!adminToken) {
    return (
      <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#090C15] px-4 py-10 text-slate-100">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-36 left-1/2 h-[480px] w-[760px] -translate-x-1/2 rounded-full opacity-35"
          style={{
            background:
              'radial-gradient(circle, rgba(251, 191, 36, 0.16) 0%, rgba(56, 189, 248, 0.08) 50%, transparent 72%)',
          }}
        />
        <motion.div
          initial={{ opacity: 0, y: 14, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
          className="relative z-10 w-full max-w-md rounded-2xl border border-white/10 bg-[#0E1320] p-6 shadow-2xl sm:p-8"
        >
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-400/30 bg-amber-400/10 text-amber-300">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-xl font-bold tracking-tight text-white">
                {needsSetup ? 'Configurer l’accès admin' : 'Atelier Jetrox'}
              </h1>
              <p className="text-xs text-slate-400">
                Espace réservé à l’administration
              </p>
            </div>
          </div>

          {needsSetup && !secretConfigured && (
            <p className="mt-4 rounded-xl border border-amber-400/25 bg-amber-400/8 px-3.5 py-2.5 text-xs leading-relaxed text-amber-200">
              Le secret <code className="font-mono font-semibold">ADMIN_PASSWORD</code> n’est pas encore défini. Créez un mot de passe initial ci-dessous (remplacé automatiquement dès que le secret sera configuré).
            </p>
          )}

          <form onSubmit={handleAuthSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="admin-password" className="block text-xs font-semibold text-slate-300">
                {needsSetup ? 'Nouveau mot de passe (8 caractères min.)' : 'Mot de passe administrateur'}
              </label>
              <div className="relative mt-1.5">
                <input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  autoFocus
                  autoComplete={needsSetup ? 'new-password' : 'current-password'}
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="••••••••••••"
                  className="min-h-[44px] w-full rounded-xl border border-white/12 bg-[#070A12] px-3.5 py-2.5 pr-11 text-sm text-white placeholder:text-slate-600 focus:border-amber-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:text-white cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {needsSetup && (
              <div>
                <label htmlFor="admin-password-confirm" className="block text-xs font-semibold text-slate-300">
                  Confirmer le mot de passe
                </label>
                <input
                  id="admin-password-confirm"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPasswordInput}
                  onChange={(e) => setConfirmPasswordInput(e.target.value)}
                  placeholder="••••••••••••"
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/12 bg-[#070A12] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:border-amber-400 focus:outline-none"
                />
              </div>
            )}

            {authError && (
              <p className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={authSubmitting}
              className="min-h-[44px] w-full rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-300 disabled:opacity-50 cursor-pointer"
            >
              {authSubmitting
                ? 'Vérification...'
                : needsSetup
                  ? 'Enregistrer et ouvrir l’atelier'
                  : 'Se connecter'}
            </button>
          </form>

          <div className="mt-5 border-t border-white/10 pt-4 text-center">
            <a
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Retour à l’accueil</span>
            </a>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen bg-[#090C15] text-slate-100">
      {/* Subtle architectural top glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-[440px] opacity-30"
        style={{
          background:
            'radial-gradient(ellipse at 50% -10%, rgba(251, 191, 36, 0.12) 0%, rgba(56, 189, 248, 0.06) 52%, transparent 74%)',
        }}
      />

      {/* Top Bar Contract: 3 clean zones */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0B0F1A]/96 sm:bg-[#0B0F1A]/90 sm:backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6 lg:px-8">
          <a
            href="/"
            className="relative inline-flex items-center font-display text-lg font-extrabold tracking-tight text-white whitespace-nowrap shrink-0 hover:text-amber-400 transition-colors sm:text-xl"
          >
            <svg
              viewBox="0 0 36 28"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
              className="pointer-events-none absolute -left-2 -top-2 h-[18px] w-[22px] -rotate-12 drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)] sm:-left-2.5 sm:-top-2.5 sm:h-5 sm:w-6"
            >
              <path
                d="M6 21C7 10.5 13 4 21 5C25.8 5.6 29 9.5 30.5 14C27 13.1 24 14.6 22 18.5L6 21Z"
                fill="#EF4444"
              />
              <path
                d="M21 5C24.5 5.6 27.6 8.3 29.5 12.2C26.5 12.2 24.4 13.7 22.8 16.5L19.5 18.2C20.8 13.2 21 8.8 21 5Z"
                fill="#DC2626"
              />
              <rect x="3.5" y="17.2" width="20" height="6.2" rx="3.1" fill="#F8FAFC" />
              <circle cx="30.6" cy="14.2" r="3.6" fill="#FFFFFF" />
            </svg>
            <span>Le Quiz</span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
            {(
              [
                { id: 'overview', label: 'Accueil' },
                { id: 'questions', label: 'Questions & Catégories' },
                { id: 'history', label: 'Historique' },
              ] as const
            ).map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isActive ? 'text-white' : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {tab.label}
                  {isActive && (
                    <motion.span
                      layoutId="admin-nav-underline"
                      transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                      className="absolute inset-x-0 -bottom-[15px] h-0.5 rounded-full bg-amber-400"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <a
              href="/"
              className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Retour au site</span>
            </a>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-white/25 hover:bg-white/[0.08] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Déconnexion</span>
            </button>
          </div>
        </div>

        {/* Mobile sub-navigation */}
        <div className="flex items-center gap-2 border-t border-white/8 px-4 py-2 md:hidden overflow-x-auto">
          {(
            [
              { id: 'overview', label: 'Accueil' },
              { id: 'questions', label: 'Questions & Catégories' },
              { id: 'history', label: 'Historique' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-300 hover:bg-white/5'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl px-4 py-7 sm:px-6 lg:px-8 lg:py-9">
        <AnimatePresence>
          {actionBanner && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
              className={`mb-6 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
                actionBanner.type === 'ok'
                  ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200'
                  : 'border-rose-500/35 bg-rose-500/10 text-rose-300'
              }`}
            >
              <span>{actionBanner.text}</span>
              <button
                type="button"
                onClick={() => setActionBanner(null)}
                aria-label="Fermer le message"
                className="rounded p-1 hover:bg-white/10 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence mode="wait">
          {/* ================================================================= */}
          {/* TAB 1: ACCUEIL ADMIN (ÉPURÉ, ERGONOMIQUE, NON CHARGÉ)             */}
          {/* ================================================================= */}
          {activeTab === 'overview' && (
            <motion.div
              key="tab-overview"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
              className="space-y-7"
            >
              {/* Page Title & Primary CTA */}
              <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl [text-wrap:balance]">
                    Tableau de bord
                  </h1>
                  <p className="mt-1 text-sm text-slate-400">
                    {overview?.postgres.configured
                      ? overview.postgres.connected
                        ? 'Synchronisation PostgreSQL active'
                        : 'Mode secours local actif (PostgreSQL hors ligne)'
                      : 'Stockage local actif'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => void loadOverview()}
                    disabled={overviewLoading}
                    title="Actualiser les données"
                    className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-white/12 bg-white/[0.03] px-3.5 py-2 text-xs font-semibold text-slate-300 hover:border-white/25 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${overviewLoading ? 'animate-spin' : ''}`} />
                    <span>Actualiser</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('questions')}
                    className="group inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-amber-400 px-4.5 py-2 text-sm font-bold text-slate-950 transition-all hover:bg-amber-300 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <FolderKanban className="h-4 w-4" />
                    <span>Gérer les questions & catégories</span>
                    <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                  </button>
                </div>
              </div>

              {/* 1. RÉCAPITULATIF DES QUESTIONS */}
              <motion.section
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, delay: 0.04, ease: EASE_OUT_EXPO }}
                className="rounded-2xl border border-white/10 bg-[#0E1320]/90 p-6 sm:p-7"
              >
                <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
                      <Layers className="h-4 w-4 text-amber-400" />
                      <span>Récapitulatif des questions</span>
                    </div>
                    <div className="flex items-baseline gap-3">
                      <span className="font-mono text-4xl font-bold tracking-tight tabular-nums text-white sm:text-5xl">
                        {overviewLoading && !overview ? '—' : <AnimatedNumber value={totalQ} />}
                      </span>
                      <span className="text-sm text-slate-400">
                        questions prêtes en banque
                      </span>
                    </div>
                  </div>

                  {/* Clean horizontal composition bar + key breakdown */}
                  <div className="w-full max-w-lg space-y-3">
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/[0.06] flex">
                      <motion.div
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: 1 }}
                        transition={{ duration: 0.55, delay: 0.1, ease: EASE_OUT_EXPO }}
                        style={{ width: `${qcmPct}%`, transformOrigin: 'left' }}
                        className="h-full bg-amber-400"
                      />
                      <motion.div
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: 1 }}
                        transition={{ duration: 0.55, delay: 0.16, ease: EASE_OUT_EXPO }}
                        style={{ width: `${freePct}%`, transformOrigin: 'left' }}
                        className="h-full bg-sky-400"
                      />
                      {orderCount > 0 && (
                        <motion.div
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: 1 }}
                          transition={{ duration: 0.55, delay: 0.22, ease: EASE_OUT_EXPO }}
                          style={{ width: `${orderPct}%`, transformOrigin: 'left' }}
                          className="h-full bg-emerald-400"
                        />
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-xs text-slate-300 tabular-nums">
                      <span className="inline-flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full bg-amber-400" />
                        <span>
                          <strong className="font-mono text-white">{overview?.qcmCount ?? 0}</strong> QCM ({qcmPct}%)
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full bg-sky-400" />
                        <span>
                          <strong className="font-mono text-white">{overview?.freeCount ?? 0}</strong> libres ({freePct}%)
                        </span>
                      </span>
                      {orderCount > 0 && (
                        <span className="inline-flex items-center gap-2">
                          <span className="h-2 w-2 rounded-full bg-emerald-400" />
                          <span>
                            <strong className="font-mono text-white">{orderCount}</strong> classements ({orderPct}%)
                          </span>
                        </span>
                      )}
                      <span className="text-[#C49BFF]">
                        <strong className="font-mono">{overview?.ravusCount ?? 0}</strong> Mode Ravus
                      </span>
                    </div>
                  </div>
                </div>

                {/* Hairline-separated quiet summary strip */}
                <div className="mt-6 grid grid-cols-2 gap-4 border-t border-white/8 pt-5 sm:grid-cols-4">
                  <div>
                    <p className="text-xs text-slate-400">Facile</p>
                    <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-emerald-300">
                      {overview?.byDifficulty.facile ?? 0}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400">Moyen</p>
                    <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-amber-300">
                      {overview?.byDifficulty.moyen ?? 0}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400">Difficile</p>
                    <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-rose-300">
                      {overview?.byDifficulty.difficile ?? 0}
                    </p>
                  </div>
                  <div className="flex items-end justify-between sm:justify-end">
                    <button
                      type="button"
                      onClick={openCreateModal}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] px-3.5 py-1.5 text-xs font-semibold text-white hover:border-amber-400/50 hover:text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Ajouter une question</span>
                    </button>
                  </div>
                </div>
              </motion.section>

              {/* 2. PARTIES EN COURS + HISTORIQUE RÉCENT */}
              <section className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
                {/* Parties en cours */}
                <motion.article
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.28, delay: 0.1, ease: EASE_OUT_EXPO }}
                  className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#0E1320]/90 p-6 lg:col-span-5"
                >
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <Activity className="h-4 w-4 text-emerald-400" />
                        <h2 className="font-display text-lg font-bold text-white">
                          Parties en cours
                        </h2>
                      </div>
                      <span className="font-mono text-xs font-semibold tabular-nums text-slate-400">
                        {activeRooms.length} salon{activeRooms.length > 1 ? 's' : ''}
                      </span>
                    </div>

                    {activeRooms.length === 0 ? (
                      <div className="mt-6 border-t border-white/8 py-10 text-center">
                        <Radio className="mx-auto h-7 w-7 text-slate-600" />
                        <p className="mt-3 text-sm font-medium text-slate-300">
                          Aucune partie en cours
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          Les salons ouverts sur le serveur s’afficheront ici en direct.
                        </p>
                      </div>
                    ) : (
                      <div className="mt-4 divide-y divide-white/8 border-t border-white/8">
                        {activeRooms.map((rm) => (
                          <div key={rm.code} className="flex items-center justify-between gap-3 py-3.5">
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-white">
                                {rm.mode === 'streamer'
                                  ? `Stream #${rm.streamerChannel ?? rm.code}`
                                  : `Salon ${rm.code}`}
                              </p>
                              <p className="mt-0.5 text-xs text-slate-400 tabular-nums">
                                {PHASE_LABELS[rm.phase]}
                                {rm.currentQuestion > 0 && (
                                  <> · Question {rm.currentQuestion}/{rm.totalQuestions}</>
                                )}
                                <span aria-hidden="true" className="mx-1.5 text-slate-600">·</span>
                                Hôte : {rm.hostName}
                              </p>
                            </div>

                            <div className="flex items-center gap-1.5 font-mono text-xs font-semibold tabular-nums text-emerald-300 shrink-0">
                              <Users className="h-3.5 w-3.5" />
                              <span>{rm.playerCount}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <p className="mt-4 border-t border-white/8 pt-3.5 text-xs text-slate-500">
                    État en direct à la dernière actualisation.
                  </p>
                </motion.article>

                {/* Historique récent */}
                <motion.article
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.28, delay: 0.16, ease: EASE_OUT_EXPO }}
                  className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#0E1320]/90 p-6 lg:col-span-7"
                >
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <History className="h-4 w-4 text-sky-400" />
                        <h2 className="font-display text-lg font-bold text-white">
                          Historique récent
                        </h2>
                      </div>
                      <span className="font-mono text-xs font-semibold tabular-nums text-slate-400">
                        {overview?.historyCount ?? 0} enregistrée{(overview?.historyCount ?? 0) > 1 ? 's' : ''}
                      </span>
                    </div>

                    {recentGames.length === 0 ? (
                      <div className="mt-6 border-t border-white/8 py-10 text-center">
                        <Trophy className="mx-auto h-7 w-7 text-slate-600" />
                        <p className="mt-3 text-sm font-medium text-slate-300">
                          Aucune partie terminée
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          Les classements et scores des dernières parties apparaîtront ici.
                        </p>
                      </div>
                    ) : (
                      <div className="mt-4 divide-y divide-white/8 border-t border-white/8">
                        {recentGames.map((game) => {
                          const winner = game.players[0];
                          return (
                            <button
                              key={game.id}
                              type="button"
                              onClick={() => {
                                setExpandedHistoryId(game.id);
                                setActiveTab('history');
                              }}
                              className="group flex w-full items-center justify-between gap-3 py-3 text-left transition-colors hover:bg-white/[0.02] cursor-pointer"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-white group-hover:text-amber-300 transition-colors">
                                  {game.mode === 'streamer'
                                    ? `Stream #${game.streamerChannel ?? game.roomCode}`
                                    : `Salon ${game.roomCode}`}
                                  {game.isTestGame && (
                                    <span className="ml-2 text-xs font-normal text-amber-300">
                                      (test)
                                    </span>
                                  )}
                                </p>
                                <p className="mt-0.5 text-xs text-slate-400 tabular-nums">
                                  {formatCompactDate(game.endedAt)}
                                  <span aria-hidden="true" className="mx-1.5 text-slate-600">·</span>
                                  {game.totalParticipants} joueur{game.totalParticipants > 1 ? 's' : ''}
                                  <span aria-hidden="true" className="mx-1.5 text-slate-600">·</span>
                                  {game.playedQuestionsCount}/{game.questionCount} questions
                                </p>
                              </div>

                              <div className="flex items-center gap-3 shrink-0 text-right">
                                {winner && (
                                  <div className="hidden sm:block">
                                    <p className="text-xs font-semibold text-amber-300 truncate max-w-[140px]">
                                      {winner.nickname}
                                    </p>
                                    <p className="font-mono text-[11px] tabular-nums text-slate-400">
                                      {winner.score} pts
                                    </p>
                                  </div>
                                )}
                                <ChevronRight className="h-4 w-4 text-slate-500 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-white" />
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-end border-t border-white/8 pt-3.5">
                    <button
                      type="button"
                      onClick={() => setActiveTab('history')}
                      className="group inline-flex items-center gap-1.5 text-xs font-semibold text-sky-300 hover:text-sky-200 transition-colors cursor-pointer"
                    >
                      <span>Consulter tout l’historique</span>
                      <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
                    </button>
                  </div>
                </motion.article>
              </section>
            </motion.div>
          )}

          {/* ================================================================= */}
          {/* TAB 2: GESTION QUESTIONS & CATÉGORIES                             */}
          {/* ================================================================= */}
          {activeTab === 'questions' && (
            <motion.div
              key="tab-questions"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
              className="space-y-5"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('overview')}
                    className="mb-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white transition-colors cursor-pointer"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Retour à l’accueil</span>
                  </button>
                  <h1 className="font-display text-2xl font-bold tracking-tight text-white">
                    Questions & Catégories
                  </h1>
                  <p className="mt-0.5 text-xs text-slate-400 tabular-nums">
                    {questionsData
                      ? `${questionsData.total} question(s) · ${questionsData.ravusTotal ?? 0} en Mode Ravus · ${categoryOptions.length} catégories`
                      : 'Chargement...'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setCategoriesPanelOpen((v) => !v)}
                    aria-expanded={categoriesPanelOpen}
                    className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      categoriesPanelOpen || categoryFilter
                        ? 'border-sky-400/45 bg-sky-400/12 text-sky-200'
                        : 'border-white/12 bg-white/[0.03] text-slate-200 hover:border-white/25'
                    }`}
                  >
                    <Layers className="h-4 w-4" />
                    <span>
                      {categoryFilter ? `Catégorie : ${categoryFilter}` : 'Parcourir les catégories'}
                    </span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform duration-200 ${
                        categoriesPanelOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeezerModalOpen(true)}
                    className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-sky-400/45 bg-sky-400/15 px-3.5 py-2 text-xs font-bold text-sky-200 hover:bg-sky-400/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Disc3 className="h-4 w-4" />
                    <span>Ajouter via Deezer</span>
                  </button>

                  <button
                    type="button"
                    onClick={openCreateModal}
                    className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2 text-sm font-bold text-slate-950 hover:bg-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Nouvelle question</span>
                  </button>
                </div>
              </div>

              {/* Collapsible Categories Directory inside Questions & Categories */}
              <AnimatePresence initial={false}>
                {categoriesPanelOpen && (
                  <motion.section
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                    className="overflow-hidden"
                  >
                    <div className="rounded-2xl border border-white/10 bg-[#0E1320]/90 p-5">
                      <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/8">
                        <p className="text-xs font-semibold text-slate-300">
                          Filtrer par catégorie ({sortedCategoriesWithCount.length})
                        </p>
                        {categoryFilter && (
                          <button
                            type="button"
                            onClick={() => {
                              setCategoryFilter('');
                              setPage(1);
                            }}
                            className="text-xs font-medium text-amber-300 hover:text-amber-200 cursor-pointer"
                          >
                            Réinitialiser
                          </button>
                        )}
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                        <button
                          type="button"
                          onClick={() => {
                            setCategoryFilter('');
                            setPage(1);
                          }}
                          className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors cursor-pointer ${
                            categoryFilter === ''
                              ? 'border-amber-400/60 bg-amber-400/15 text-amber-200'
                              : 'border-white/8 bg-[#070A12]/70 text-slate-300 hover:border-white/20 hover:text-white'
                          }`}
                        >
                          <span className="truncate">Toutes</span>
                          <span className="font-mono tabular-nums text-slate-400">
                            {overview?.totalQuestions ?? '—'}
                          </span>
                        </button>

                        {sortedCategoriesWithCount.map(({ cat, count }) => {
                          const selected = categoryFilter === cat;
                          return (
                            <button
                              key={cat}
                              type="button"
                              onClick={() => {
                                setCategoryFilter(selected ? '' : cat);
                                setPage(1);
                              }}
                              className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors cursor-pointer ${
                                selected
                                  ? 'border-amber-400/60 bg-amber-400/15 text-amber-200'
                                  : 'border-white/8 bg-[#070A12]/70 text-slate-300 hover:border-white/20 hover:text-white'
                              }`}
                            >
                              <span className="flex min-w-0 items-center gap-1.5">
                                <span className="truncate">{cat}</span>
                                {isBetaCategory(cat) && (
                                  <span className="shrink-0 rounded border border-sky-400/40 bg-sky-400/15 px-1 py-0.5 font-mono text-[9px] font-bold uppercase text-sky-300">
                                    Bêta
                                  </span>
                                )}
                              </span>
                              <span className="font-mono text-[11px] tabular-nums text-slate-400 shrink-0">
                                {count}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </motion.section>
                )}
              </AnimatePresence>

              {/* Filters Toolbar */}
              <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#0E1320]/90 p-4">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                  <div className="relative md:col-span-5">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        setPage(1);
                      }}
                      placeholder="Rechercher un intitulé, réponse, auteur..."
                      className="min-h-[40px] w-full rounded-xl border border-white/12 bg-[#070A12] py-2 pl-9 pr-9 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setPage(1);
                        }}
                        aria-label="Effacer la recherche"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-white cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="relative md:col-span-3">
                    <Hash className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-amber-400/80" />
                    <input
                      type="text"
                      value={idQuery}
                      onChange={(e) => {
                        setIdQuery(e.target.value);
                        setPage(1);
                      }}
                      aria-label="Rechercher directement par ID"
                      placeholder="ID direct (ex: 7K4P)"
                      className="min-h-[40px] w-full rounded-xl border border-white/12 bg-[#070A12] py-2 pl-9 pr-9 font-mono text-sm text-white placeholder:font-sans placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                    />
                    {idQuery && (
                      <button
                        type="button"
                        onClick={() => {
                          setIdQuery('');
                          setPage(1);
                        }}
                        aria-label="Effacer la recherche par ID"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-white cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="md:col-span-4">
                    <select
                      value={categoryFilter}
                      onChange={(e) => {
                        setCategoryFilter(e.target.value);
                        setPage(1);
                      }}
                      aria-label="Filtrer par catégorie"
                      className="min-h-[40px] w-full rounded-xl border border-white/12 bg-[#070A12] px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                    >
                      <option value="">Toutes les catégories</option>
                      {categoryOptions.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#070A12] p-1">
                    {(['', 'facile', 'moyen', 'difficile'] as const).map((diff) => {
                      const active = difficultyFilter === diff;
                      return (
                        <button
                          key={diff || 'all'}
                          type="button"
                          onClick={() => {
                            setDifficultyFilter(diff);
                            setPage(1);
                          }}
                          className={`relative rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                            active ? 'text-slate-950' : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="filter-diff-bg"
                              transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                              className="absolute inset-0 rounded-lg bg-amber-400"
                            />
                          )}
                          <span className="relative z-10">
                            {diff ? DIFFICULTY_LABELS[diff] : 'Toutes'}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#070A12] p-1">
                    {(['', 'qcm', 'free', 'order'] as const).map((mode) => {
                      const active = modeFilter === mode;
                      return (
                        <button
                          key={mode || 'all'}
                          type="button"
                          onClick={() => {
                            setModeFilter(mode);
                            setPage(1);
                          }}
                          className={`relative rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                            active ? 'text-slate-950' : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="filter-mode-bg"
                              transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                              className="absolute inset-0 rounded-lg bg-sky-400"
                            />
                          )}
                          <span className="relative z-10">
                            {mode === 'qcm'
                              ? 'QCM'
                              : mode === 'free'
                                ? 'Libre'
                                : mode === 'order'
                                  ? 'Classement'
                                  : 'Tous'}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#070A12] p-1">
                    {(
                      [
                        { id: '', label: 'Toutes' },
                        { id: 'only', label: 'Mode Ravus' },
                        { id: 'exclude', label: 'Hors Ravus' },
                      ] as const
                    ).map((item) => {
                      const active = ravusFilter === item.id;
                      return (
                        <button
                          key={item.id || 'all-ravus'}
                          type="button"
                          onClick={() => {
                            setRavusFilter(item.id);
                            setPage(1);
                          }}
                          className={`relative rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                            active ? 'text-white' : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="filter-ravus-bg"
                              transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                              className="absolute inset-0 rounded-lg bg-[#9146FF]"
                            />
                          )}
                          <span className="relative z-10">{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Questions Table */}
              <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#0E1320]/90">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-white/10 text-xs font-semibold text-slate-400">
                        <th className="px-4 py-3">Question</th>
                        <th className="px-4 py-3">Réponse attendue</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/8">
                      {questionsLoading ? (
                        <tr>
                          <td colSpan={3} className="px-4 py-10 text-center text-sm text-slate-400">
                            Chargement des questions...
                          </td>
                        </tr>
                      ) : !questionsData || questionsData.items.length === 0 ? (
                        <tr>
                          <td colSpan={3} className="px-4 py-10 text-center text-sm text-slate-400">
                            <p>Aucune question ne correspond à ces filtres.</p>
                            {idQuery.trim() &&
                              (searchQuery.trim() ||
                                categoryFilter ||
                                difficultyFilter ||
                                modeFilter ||
                                ravusFilter) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSearchQuery('');
                                    setCategoryFilter('');
                                    setDifficultyFilter('');
                                    setModeFilter('');
                                    setRavusFilter('');
                                    setPage(1);
                                  }}
                                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-400/10 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-400/20 cursor-pointer"
                                >
                                  Réinitialiser les autres filtres (garder l’ID)
                                </button>
                              )}
                          </td>
                        </tr>
                      ) : (
                        questionsData.items.map((q) => {
                          const isAutoDeezer =
                            q.id.startsWith('deezer-btv2-') || q.id.startsWith('deezer-order-');
                          const isPreviewPlaying = playingPreviewId === q.id;
                          const orderedItemsPreview =
                            q.answerMode === 'order' && q.orderItems && q.orderItems.length > 0
                              ? (() => {
                                  if (q.correctOrderIds && q.correctOrderIds.length > 0) {
                                    const map = new Map(q.orderItems.map((i) => [i.id, i]));
                                    const list = q.correctOrderIds
                                      .map((id) => map.get(id))
                                      .filter((x): x is OrderMusicItem => Boolean(x));
                                    if (list.length > 0) return list;
                                  }
                                  return [...q.orderItems].sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0));
                                })()
                              : [];
                          const expectedPreview =
                            q.answerMode === 'order'
                              ? orderedItemsPreview.length > 0
                                ? orderedItemsPreview.map((item, idx) => `#${idx + 1} ${item.title}`).join(' › ')
                                : '—'
                              : q.answerMode === 'qcm'
                                ? q.options?.[q.correctIndex ?? 0] ?? '—'
                                : q.correctAnswerDisplay || q.acceptedAnswers?.[0] || '—';

                          return (
                            <tr key={q.id} className="hover:bg-white/[0.025] transition-colors">
                              <td className="px-4 py-3.5 align-top">
                                <p className="font-medium text-white line-clamp-2">{q.prompt}</p>
                                <div className="mt-1 text-xs text-slate-400">
                                  {q.category}
                                  <span aria-hidden="true" className="mx-1.5 text-slate-600">·</span>
                                  {DIFFICULTY_LABELS[q.difficulty ?? 'moyen']}
                                  <span aria-hidden="true" className="mx-1.5 text-slate-600">·</span>
                                  {q.answerMode === 'qcm'
                                    ? 'QCM'
                                    : q.answerMode === 'order'
                                      ? 'Classement'
                                      : isAutoDeezer
                                        ? 'QCM / Libre'
                                        : 'Réponse libre'}
                                  {q.orderGenreLabel && (
                                    <>
                                      <span aria-hidden="true" className="mx-1.5 text-slate-600">·</span>
                                      <span className="text-sky-300">{q.orderGenreLabel}</span>
                                    </>
                                  )}
                                  {isAutoDeezer && (
                                    <>
                                      <span aria-hidden="true" className="mx-1.5 text-slate-600">·</span>
                                      <span className="font-semibold text-sky-300">Auto Deezer</span>
                                    </>
                                  )}
                                  {q.mediaType && q.mediaType !== 'none' && (
                                    <>
                                      <span aria-hidden="true" className="mx-1.5 text-slate-600">·</span>
                                      Média : {q.mediaType}
                                    </>
                                  )}
                                  {q.explanationMediaType && q.explanationMediaType !== 'none' && (
                                    <>
                                      <span aria-hidden="true" className="mx-1.5 text-slate-600">·</span>
                                      Média réponse : {q.explanationMediaType}
                                    </>
                                  )}
                                  {q.disableTypoTolerance && (
                                    <>
                                      <span aria-hidden="true" className="mx-1.5 text-slate-600">·</span>
                                      Orthographe stricte
                                    </>
                                  )}
                                  {q.isRavus && (
                                    <>
                                      <span aria-hidden="true" className="mx-1.5 text-slate-600">·</span>
                                      <span className="font-semibold text-[#C49BFF]">Mode Ravus</span>
                                    </>
                                  )}
                                  {q.author && (
                                    <>
                                      <span aria-hidden="true" className="mx-1.5 text-slate-600">·</span>
                                      <span>Par {q.author}</span>
                                    </>
                                  )}
                                  <span aria-hidden="true" className="mx-1.5 text-slate-600">·</span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const val = q.shortId ?? q.id;
                                      void navigator.clipboard?.writeText(val);
                                      setCopiedId(q.id);
                                      setTimeout(() => {
                                        setCopiedId((prev) => (prev === q.id ? null : prev));
                                      }, 1400);
                                    }}
                                    title={`ID complet : ${q.id} (cliquer pour copier)`}
                                    className="inline-flex items-center gap-1 rounded px-1 py-0.5 font-mono text-[11px] tracking-wider tabular-nums text-slate-300 hover:bg-white/10 hover:text-amber-300 transition-colors cursor-pointer"
                                  >
                                    {copiedId === q.id ? (
                                      <>
                                        <Check className="h-3 w-3 text-emerald-400" />
                                        <span className="text-emerald-300">Copié</span>
                                      </>
                                    ) : (
                                      <span>ID {q.shortId ?? q.id}</span>
                                    )}
                                  </button>
                                </div>
                              </td>

                              <td className="max-w-[290px] px-4 py-3.5 align-top text-slate-300">
                                {q.answerMode === 'order' && orderedItemsPreview.length > 0 ? (
                                  <div className="space-y-1.5">
                                    <p className="truncate font-medium text-emerald-300" title={expectedPreview}>
                                      {expectedPreview}
                                    </p>
                                    {orderedItemsPreview.some((i) => i.countryCode) && (
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        {orderedItemsPreview.map((item, idx) =>
                                          item.countryCode ? (
                                            <span
                                              key={item.id}
                                              title={`#${idx + 1} ${item.title}${item.metricDisplay ? ` (${item.metricDisplay})` : ''}`}
                                              className="inline-flex items-center gap-1 rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[10px] font-mono text-slate-300"
                                            >
                                              <CountryFlag
                                                code={item.countryCode}
                                                colors={item.flagColors}
                                                className="h-3 w-4 shrink-0 rounded-[2px]"
                                              />
                                              <span>{item.countryCode}</span>
                                            </span>
                                          ) : null,
                                        )}
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <>
                                    <p className="truncate font-medium text-emerald-300">
                                      {expectedPreview}
                                    </p>
                                    {q.answerMode === 'free' &&
                                      !isAutoDeezer &&
                                      q.acceptedAnswers &&
                                      q.acceptedAnswers.length > 1 && (
                                        <p className="mt-0.5 truncate text-xs text-slate-400">
                                          +{q.acceptedAnswers.length - 1} variante{q.acceptedAnswers.length > 2 ? 's' : ''}
                                        </p>
                                      )}
                                  </>
                                )}
                              </td>

                              <td className="px-4 py-3.5 align-top text-right whitespace-nowrap">
                                {confirmDeleteId === q.id ? (
                                  <div className="inline-flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteQuestion(q.id)}
                                      className="min-h-[34px] rounded-lg bg-rose-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-400 cursor-pointer"
                                    >
                                      Confirmer
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(null)}
                                      className="min-h-[34px] rounded-lg border border-white/12 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-white/5 cursor-pointer"
                                    >
                                      Annuler
                                    </button>
                                  </div>
                                ) : (
                                  <div className="inline-flex items-center gap-2">
                                    {q.mediaType === 'audio' && q.mediaUrl && (
                                      <button
                                        type="button"
                                        onClick={() => handleToggleAudioPreview(q)}
                                        aria-label={
                                          isPreviewPlaying
                                            ? 'Mettre en pause l’extrait'
                                            : 'Écouter l’extrait'
                                        }
                                        title={
                                          isPreviewPlaying
                                            ? 'Mettre en pause l’extrait'
                                            : 'Écouter l’extrait'
                                        }
                                        className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                                          isPreviewPlaying
                                            ? 'border-sky-400/60 bg-sky-400/20 text-sky-200'
                                            : 'border-white/12 text-slate-300 hover:border-sky-400/50 hover:text-white'
                                        }`}
                                      >
                                        {isPreviewPlaying ? (
                                          <Pause className="h-3.5 w-3.5 fill-current" />
                                        ) : (
                                          <Play className="h-3.5 w-3.5 fill-current" />
                                        )}
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      disabled={Boolean(togglingRavusIds[q.id])}
                                      onClick={() => void handleToggleQuestionRavus(q)}
                                      aria-pressed={Boolean(q.isRavus)}
                                      title={
                                        q.isRavus
                                          ? 'Retirer cette question du Mode Ravus'
                                          : 'Inclure cette question dans le Mode Ravus'
                                      }
                                      className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                                        q.isRavus
                                          ? 'border-[#9146FF]/75 bg-[#9146FF]/20 text-[#D4B8FF] hover:bg-[#9146FF]/30'
                                          : 'border-white/12 text-slate-300 hover:border-[#9146FF]/55 hover:text-white'
                                      }`}
                                    >
                                      <Zap
                                        className={`h-3.5 w-3.5 ${
                                          q.isRavus ? 'fill-current text-[#C49BFF]' : ''
                                        }`}
                                      />
                                      <span>Mode Ravus</span>
                                    </button>
                                    {!isAutoDeezer && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => openEditModal(q)}
                                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/12 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-amber-400/50 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                        >
                                          <Pencil className="h-3.5 w-3.5" />
                                          <span>Éditer</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setConfirmDeleteId(q.id)}
                                          aria-label="Supprimer cette question"
                                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/12 px-2.5 py-1.5 text-xs font-semibold text-slate-400 hover:border-rose-500/50 hover:text-rose-300 transition-colors cursor-pointer"
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                      </>
                                    )}
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Pagination */}
                {questionsData && questionsData.totalPages > 1 && (
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 px-4 py-3 text-xs text-slate-400">
                    <span className="font-mono tabular-nums">
                      Page {questionsData.page} / {questionsData.totalPages} · {questionsData.total} questions
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={questionsData.page <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-white/12 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/5 disabled:opacity-35 cursor-pointer"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                        <span>Précédent</span>
                      </button>
                      <button
                        type="button"
                        disabled={questionsData.page >= questionsData.totalPages}
                        onClick={() => setPage((p) => Math.min(questionsData.totalPages, p + 1))}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-white/12 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/5 disabled:opacity-35 cursor-pointer"
                      >
                        <span>Suivant</span>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* ================================================================= */}
          {/* TAB 3: HISTORIQUE COMPLET DES PARTIES                             */}
          {/* ================================================================= */}
          {activeTab === 'history' && (
            <motion.div
              key="tab-history"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
              className="space-y-5"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('overview')}
                    className="mb-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white transition-colors cursor-pointer"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Retour à l’accueil</span>
                  </button>
                  <h1 className="font-display text-2xl font-bold tracking-tight text-white">
                    Historique des parties
                  </h1>
                  <p className="mt-0.5 text-xs text-slate-400 tabular-nums">
                    {filteredHistory.length} partie{filteredHistory.length > 1 ? 's' : ''} affichée{filteredHistory.length > 1 ? 's' : ''}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void loadHistory()}
                  disabled={historyLoading}
                  className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl border border-white/12 bg-white/[0.04] px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-white/[0.08] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${historyLoading ? 'animate-spin' : ''}`} />
                  <span>Actualiser</span>
                </button>
              </div>

              <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#0E1320]/90 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    type="text"
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder="Filtrer par pseudo, chaîne Twitch ou code salon..."
                    className="min-h-[40px] w-full rounded-xl border border-white/12 bg-[#070A12] py-2 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#070A12] p-1">
                    {(
                      [
                        { id: 'all', label: 'Toutes' },
                        { id: 'normal', label: 'Normales' },
                        { id: 'streamer', label: 'Streamer' },
                      ] as const
                    ).map((m) => {
                      const active = historyModeFilter === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setHistoryModeFilter(m.id)}
                          className={`relative rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                            active ? 'text-slate-950' : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="history-mode-bg"
                              transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                              className="absolute inset-0 rounded-lg bg-amber-400"
                            />
                          )}
                          <span className="relative z-10">{m.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showTestGames}
                      onChange={(e) => setShowTestGames(e.target.checked)}
                      className="h-4 w-4 rounded border-white/20 bg-[#070A12] accent-amber-400"
                    />
                    <span>Inclure parties test</span>
                  </label>
                </div>
              </div>

              {historyActionError && (
                <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
                  {historyActionError}
                </div>
              )}

              {historyLoading && historyItems.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-[#0E1320]/90 p-10 text-center text-sm text-slate-400">
                  Chargement de l’historique...
                </div>
              ) : filteredHistory.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-[#0E1320]/90 p-10 text-center text-sm text-slate-400">
                  Aucune partie enregistrée pour ces critères. Dès qu’une partie se termine sur le site, elle apparaît ici avec tous les pseudos.
                </div>
              ) : (
                <div className="divide-y divide-white/8 overflow-hidden rounded-2xl border border-white/10 bg-[#0E1320]/90">
                  {filteredHistory.map((item) => {
                    const isExpanded = expandedHistoryId === item.id;
                    const winner = item.players[0];
                    const autoRavusCount = item.autoRavusQuestionIds?.length ?? 0;
                    const canRevertRavus = autoRavusCount > 0 && !item.autoRavusRevertedAt;

                    return (
                      <div key={item.id} className="p-4 sm:p-5">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-semibold text-white">
                              <span>
                                {item.mode === 'streamer'
                                  ? `Mode Streamer (#${item.streamerChannel ?? item.roomCode})`
                                  : `Salon ${item.roomCode}`}
                              </span>
                              {item.isTestGame && (
                                <span className="text-xs font-normal text-amber-300">
                                  · Partie test
                                </span>
                              )}
                              {autoRavusCount > 0 && (
                                <span
                                  className={`text-xs ${
                                    item.autoRavusRevertedAt
                                      ? 'font-normal text-slate-500'
                                      : 'font-medium text-[#C49BFF]'
                                  }`}
                                >
                                  {item.autoRavusRevertedAt
                                    ? '· Ajouts Ravus annulés'
                                    : `· +${autoRavusCount} Mode Ravus`}
                                </span>
                              )}
                            </div>
                            <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-slate-400 tabular-nums">
                              <Clock className="h-3 w-3 text-slate-500" />
                              <span>{formatDateTime(item.endedAt)}</span>
                              <span aria-hidden="true" className="text-slate-600">·</span>
                              <span>Durée {formatDuration(item.startedAt, item.endedAt)}</span>
                              <span aria-hidden="true" className="text-slate-600">·</span>
                              <span>
                                {item.playedQuestionsCount}/{item.questionCount} questions
                              </span>
                              <span aria-hidden="true" className="text-slate-600">·</span>
                              <span>
                                {item.totalParticipants} participant{item.totalParticipants > 1 ? 's' : ''}
                              </span>
                            </p>
                            <p className="mt-1.5 truncate text-xs text-slate-300">
                              Pseudos :{' '}
                              {item.players.length > 0
                                ? item.players
                                    .slice(0, 8)
                                    .map((p) => p.nickname)
                                    .join(', ') +
                                  (item.players.length > 8
                                    ? ` et ${item.players.length - 8} autres`
                                    : '')
                                : 'Aucun participant'}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {winner && (
                              <span className="mr-2 font-mono text-xs tabular-nums text-amber-300">
                                1er : {winner.nickname} ({winner.score} pts)
                              </span>
                            )}

                            {canRevertRavus &&
                              (confirmRevertRavusId === item.id ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={revertingRavusId === item.id}
                                    onClick={() => void handleRevertHistoryRavus(item.id)}
                                    className="min-h-[36px] rounded-lg bg-[#9146FF] px-2.5 py-1.5 text-xs font-bold text-white hover:bg-[#A56EFF] disabled:opacity-60 cursor-pointer"
                                  >
                                    {revertingRavusId === item.id
                                      ? 'Annulation...'
                                      : `Retirer (${autoRavusCount})`}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={revertingRavusId === item.id}
                                    onClick={() => setConfirmRevertRavusId(null)}
                                    className="min-h-[36px] rounded-lg border border-white/12 px-2.5 py-1.5 text-xs text-slate-300 cursor-pointer"
                                  >
                                    Annuler
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConfirmDeleteHistoryId(null);
                                    setConfirmRevertRavusId(item.id);
                                  }}
                                  title="Retirer du Mode Ravus les questions ajoutées automatiquement par cette partie"
                                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#9146FF]/40 bg-[#9146FF]/12 px-3 py-1.5 text-xs font-semibold text-[#DDD6FE] hover:border-[#9146FF]/70 hover:bg-[#9146FF]/22 transition-colors cursor-pointer"
                                >
                                  <Undo2 className="h-3.5 w-3.5" />
                                  <span>Annuler ajouts Ravus</span>
                                </button>
                              ))}

                            <button
                              type="button"
                              onClick={() =>
                                setExpandedHistoryId(isExpanded ? null : item.id)
                              }
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/12 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-white/25 hover:bg-white/[0.04] transition-colors cursor-pointer"
                            >
                              <ChevronDown
                                className={`h-3.5 w-3.5 transition-transform duration-200 ${
                                  isExpanded ? 'rotate-180' : ''
                                }`}
                              />
                              <span>{isExpanded ? 'Masquer' : 'Voir tous les pseudos'}</span>
                            </button>

                            {confirmDeleteHistoryId === item.id ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteHistory(item.id)}
                                  className="min-h-[36px] rounded-lg bg-rose-500 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-rose-400 cursor-pointer"
                                >
                                  Supprimer
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteHistoryId(null)}
                                  className="min-h-[36px] rounded-lg border border-white/12 px-2.5 py-1.5 text-xs text-slate-300 cursor-pointer"
                                >
                                  Annuler
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmRevertRavusId(null);
                                  setConfirmDeleteHistoryId(item.id);
                                }}
                                aria-label="Supprimer cette partie de l'historique"
                                className="inline-flex min-h-[36px] items-center rounded-lg border border-white/12 px-2.5 py-1.5 text-xs text-slate-400 hover:border-rose-500/50 hover:text-rose-300 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        <AnimatePresence initial={false}>
                          {isExpanded && (
                            <motion.div
                              initial={{ opacity: 0, height: 0 }}
                              animate={{ opacity: 1, height: 'auto' }}
                              exit={{ opacity: 0, height: 0 }}
                              transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                              className="overflow-hidden"
                            >
                              <div className="mt-4 border-t border-white/10 pt-4 space-y-3">
                                {item.categories.length > 0 && (
                                  <p className="text-xs text-slate-400">
                                    Catégories jouées :{' '}
                                    <span className="text-slate-200">
                                      {item.categories.join(', ')}
                                    </span>
                                  </p>
                                )}

                                {autoRavusCount > 0 && (
                                  <p className="text-xs text-slate-400">
                                    Mode Ravus auto :{' '}
                                    {item.autoRavusRevertedAt ? (
                                      <span className="text-slate-300">
                                        {autoRavusCount} question{autoRavusCount > 1 ? 's' : ''} retirée{autoRavusCount > 1 ? 's' : ''} le {formatDateTime(item.autoRavusRevertedAt)}.
                                      </span>
                                    ) : (
                                      <span className="text-[#C49BFF]">
                                        {autoRavusCount} question{autoRavusCount > 1 ? 's' : ''} ajoutée{autoRavusCount > 1 ? 's' : ''} automatiquement (hors questions passées).
                                      </span>
                                    )}
                                  </p>
                                )}

                                <div className="overflow-x-auto">
                                  <table className="w-full min-w-[480px] border-collapse text-left text-xs">
                                    <thead>
                                      <tr className="border-b border-white/10 text-slate-400">
                                        <th className="py-2 pr-3">Rang</th>
                                        <th className="py-2 pr-3">Pseudo</th>
                                        <th className="py-2 pr-3">Rôle</th>
                                        <th className="py-2 text-right">Score</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-white/6">
                                      {item.players.map((p, idx) => (
                                        <tr key={`${p.nickname}-${idx}`}>
                                          <td className="py-2 pr-3 font-mono font-semibold tabular-nums text-slate-400">
                                            #{p.rank}
                                          </td>
                                          <td className="py-2 pr-3 font-medium text-white">
                                            {p.nickname}
                                            {p.twitchLogin && (
                                              <span className="ml-2 font-mono text-purple-300">
                                                @{p.twitchLogin}
                                              </span>
                                            )}
                                          </td>
                                          <td className="py-2 pr-3 text-slate-400">
                                            {p.isHost
                                              ? 'Hôte'
                                              : p.isBot
                                                ? 'Bot'
                                                : p.isTwitchViewer
                                                  ? 'Viewer Twitch'
                                                  : 'Joueur'}
                                          </td>
                                          <td className="py-2 text-right font-mono font-semibold tabular-nums text-emerald-300">
                                            {p.score} pts
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    );
                  })}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* CREATE / EDIT QUESTION MODAL */}
      <AnimatePresence>
        {editorOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="question-editor-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-4 sm:bg-black/75 sm:backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 8 }}
              transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
              className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/12 bg-[#0E1320] p-5 shadow-2xl sm:p-6"
            >
              <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-4">
                <div>
                  <h2 id="question-editor-title" className="font-display text-lg font-bold text-white">
                    {editingId ? 'Modifier la question' : 'Nouvelle question'}
                  </h2>
                  {editingId && (
                    <p className="mt-1 select-none font-mono text-xs tracking-wider tabular-nums text-slate-400">
                      ID {editingShortId ?? editingId}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  aria-label="Fermer"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSaveQuestion} className="mt-5 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300">
                    Intitulé de la question
                  </label>
                  <textarea
                    rows={3}
                    required
                    maxLength={500}
                    value={formState.prompt}
                    onChange={(e) => setFormState((s) => ({ ...s, prompt: e.target.value }))}
                    placeholder="Ex : Quel pays a remporté la Coupe du monde 1998 ?"
                    className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#070A12] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300">Catégorie</label>
                    <select
                      value={formState.category}
                      onChange={(e) => {
                        const nextCat = e.target.value;
                        setFormState((s) => {
                          const switchingToOrderCountry =
                            nextCat === ORDER_GENERAL_CATEGORY && !editingId;
                          const switchingToMath =
                            nextCat === MATH_CATEGORY && !editingId;
                          const switchingToHistoryOrder =
                            nextCat === HISTORY_ORDER_CATEGORY && !editingId;
                          const switchingToOrder =
                            switchingToOrderCountry || switchingToMath || switchingToHistoryOrder;
                          return {
                            ...s,
                            category: nextCat,
                            answerMode: switchingToOrder ? 'order' : s.answerMode,
                            prompt:
                              switchingToOrderCountry && !s.prompt.trim()
                                ? 'Range ces pays du plus peuplé au moins peuplé :'
                                : switchingToMath && !s.prompt.trim()
                                  ? 'Classe ces calculs du plus petit résultat au plus grand'
                                  : switchingToHistoryOrder && !s.prompt.trim()
                                    ? 'Replace ces événements du plus ancien au plus récent'
                                    : s.prompt,
                          };
                        });
                      }}
                      className="mt-1.5 min-h-[42px] w-full rounded-xl border border-white/12 bg-[#070A12] px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                    >
                      {categoryOptions.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300">Difficulté</label>
                    <select
                      value={formState.difficulty}
                      onChange={(e) =>
                        setFormState((s) => ({
                          ...s,
                          difficulty: e.target.value as QuestionDifficulty,
                        }))
                      }
                      className="mt-1.5 min-h-[42px] w-full rounded-xl border border-white/12 bg-[#070A12] px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                    >
                      {ALL_DIFFICULTIES.map((d) => (
                        <option key={d} value={d}>
                          {DIFFICULTY_LABELS[d]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300">Mode</label>
                    <div className="mt-1.5 grid grid-cols-3 gap-1 rounded-xl border border-white/12 bg-[#070A12] p-1">
                      {(['qcm', 'free', 'order'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setFormState((s) => ({ ...s, answerMode: m }))}
                          className={`min-h-[32px] rounded-lg px-1.5 text-[11px] font-bold transition-colors cursor-pointer ${
                            formState.answerMode === m
                              ? 'bg-amber-400 text-slate-950'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          {m === 'qcm' ? 'QCM' : m === 'free' ? 'Libre' : 'Classement'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {formState.answerMode === 'qcm' ? (
                  <div className="space-y-2.5">
                    <label className="block text-xs font-semibold text-slate-300">
                      Choix (cochez la bonne réponse)
                    </label>
                    {formState.options.map((opt, idx) => (
                      <div key={idx} className="flex items-center gap-2.5">
                        <input
                          type="radio"
                          name="qcm-correct-index"
                          checked={formState.correctIndex === idx}
                          onChange={() => setFormState((s) => ({ ...s, correctIndex: idx }))}
                          aria-label={`Bonne réponse ${idx + 1}`}
                          className="h-4 w-4 accent-amber-400 cursor-pointer"
                        />
                        <input
                          type="text"
                          value={opt}
                          onChange={(e) => {
                            const next = [...formState.options];
                            next[idx] = e.target.value;
                            setFormState((s) => ({ ...s, options: next }));
                          }}
                          placeholder={`Option ${String.fromCharCode(65 + idx)}${idx < 2 ? ' (requis)' : ' (optionnel)'}`}
                          className="min-h-[40px] flex-1 rounded-xl border border-white/12 bg-[#070A12] px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                        />
                      </div>
                    ))}
                  </div>
                ) : formState.answerMode === 'order' ? (
                  <div className="space-y-3 rounded-2xl border border-sky-400/25 bg-[#080D18] p-4">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-sky-300">
                          Ordre exact attendu (#1 en haut → #{Math.max(formState.orderItems.length, 2)} en bas)
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          L’ordre est mélangé automatiquement pour les joueurs à chaque manche.
                        </p>
                      </div>
                      <span className="font-mono text-xs font-bold tabular-nums text-slate-300">
                        {formState.orderItems.length} / 8 éléments
                      </span>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300">
                        Sous-thème / Badge (optionnel)
                      </label>
                      <input
                        type="text"
                        maxLength={40}
                        value={formState.orderGenreLabel}
                        onChange={(e) =>
                          setFormState((s) => ({ ...s, orderGenreLabel: e.target.value }))
                        }
                        placeholder="Ex : Géants mondiaux, Europe, Amérique latine..."
                        className="mt-1.5 min-h-[38px] w-full rounded-xl border border-white/12 bg-[#070A12] px-3 py-1.5 text-sm text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                      />
                    </div>

                    {/* Country catalog quick-add + Custom item button */}
                    <div className="flex flex-col gap-2 rounded-xl border border-white/10 bg-[#0A101E] p-3 sm:flex-row sm:items-center">
                      <select
                        value={selectedCountryCode}
                        onChange={(e) => setSelectedCountryCode(e.target.value)}
                        disabled={availableCountryCatalog.length === 0 || formState.orderItems.length >= 8}
                        aria-label="Choisir un pays du catalogue"
                        className="min-h-[38px] flex-1 rounded-xl border border-white/12 bg-[#070A12] px-3 py-1.5 text-xs text-white focus:border-sky-400 focus:outline-none disabled:opacity-50"
                      >
                        {availableCountryCatalog.length === 0 ? (
                          <option value="">Tous les pays du catalogue ont été ajoutés</option>
                        ) : (
                          availableCountryCatalog.map((c) => (
                            <option key={c.code} value={c.code}>
                              {c.name} · {formatPopulationFr(c.population)} ({c.region})
                            </option>
                          ))
                        )}
                      </select>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={availableCountryCatalog.length === 0 || formState.orderItems.length >= 8}
                          onClick={() => handleAddCountryToOrder(selectedCountryCode)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-sky-400 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-sky-300 disabled:opacity-45 cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Ajouter ce pays</span>
                        </button>
                        <button
                          type="button"
                          disabled={formState.orderItems.length >= 8}
                          onClick={handleAddCustomOrderItem}
                          className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-white/30 hover:text-white disabled:opacity-45 cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Libre</span>
                        </button>
                      </div>
                    </div>

                    {formState.orderItems.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-white/12 px-4 py-5 text-center text-xs text-slate-400">
                        Ajoutez 5 pays depuis le sélecteur ci-dessus (du plus peuplé en #1 au moins peuplé) ou créez des éléments personnalisés.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {formState.orderItems.map((item, idx) => (
                          <div
                            key={item.id || idx}
                            className="flex flex-col gap-2.5 rounded-xl border border-white/10 bg-[#0B1222] p-2.5 sm:flex-row sm:items-center"
                          >
                            <div className="flex items-center gap-2 shrink-0">
                              <span
                                className={`flex h-7 w-7 items-center justify-center rounded-lg border font-mono text-xs font-bold ${
                                  idx === 0
                                    ? 'border-emerald-400/50 bg-emerald-400/15 text-emerald-300'
                                    : 'border-white/12 bg-white/[0.04] text-slate-300'
                                }`}
                              >
                                #{idx + 1}
                              </span>
                              {item.countryCode ? (
                                <CountryFlag
                                  code={item.countryCode}
                                  colors={item.flagColors}
                                  className="h-6 w-9 shrink-0 rounded border border-white/15 shadow-sm"
                                />
                              ) : (
                                <div className="flex h-6 w-9 shrink-0 overflow-hidden rounded border border-white/15">
                                  {(item.flagColors && item.flagColors.length > 0
                                    ? item.flagColors
                                    : ['#38BDF8', '#0EA5E9']
                                  )
                                    .slice(0, 3)
                                    .map((hex, cIdx) => (
                                      <span
                                        key={`${hex}-${cIdx}`}
                                        className="flex-1"
                                        style={{ backgroundColor: hex }}
                                      />
                                    ))}
                                </div>
                              )}
                            </div>

                            <div className="grid flex-1 grid-cols-1 gap-2 sm:grid-cols-3">
                              <input
                                type="text"
                                value={item.title}
                                onChange={(e) =>
                                  handleUpdateOrderItem(idx, { title: e.target.value })
                                }
                                placeholder="Nom (ex : France)"
                                className="min-h-[34px] rounded-lg border border-white/12 bg-[#070A12] px-2.5 py-1 text-xs font-semibold text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                              />
                              <input
                                type="text"
                                value={item.subtitle ?? ''}
                                onChange={(e) =>
                                  handleUpdateOrderItem(idx, { subtitle: e.target.value })
                                }
                                placeholder="Sous-titre (ex : Europe de l’Ouest)"
                                className="min-h-[34px] rounded-lg border border-white/12 bg-[#070A12] px-2.5 py-1 text-xs text-slate-200 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                              />
                              <input
                                type="text"
                                value={item.metricDisplay ?? ''}
                                onChange={(e) =>
                                  handleUpdateOrderItem(idx, { metricDisplay: e.target.value })
                                }
                                placeholder="Valeur révélation (ex : 68,5 millions hab.)"
                                className="min-h-[34px] rounded-lg border border-white/12 bg-[#070A12] px-2.5 py-1 font-mono text-xs text-emerald-300 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                              />
                            </div>

                            <div className="flex items-center justify-end gap-1 shrink-0">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => handleMoveOrderItem(idx, -1)}
                                aria-label={`Monter l’élément ${idx + 1}`}
                                className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 text-slate-300 hover:border-white/30 hover:text-white disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === formState.orderItems.length - 1}
                                onClick={() => handleMoveOrderItem(idx, 1)}
                                aria-label={`Descendre l’élément ${idx + 1}`}
                                className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 text-slate-300 hover:border-white/30 hover:text-white disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveOrderItem(idx)}
                                aria-label={`Supprimer l’élément ${idx + 1}`}
                                className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 text-slate-400 hover:border-rose-500/50 hover:text-rose-300 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300">
                        Réponse principale affichée
                      </label>
                      <input
                        type="text"
                        value={formState.correctAnswerDisplay}
                        onChange={(e) =>
                          setFormState((s) => ({ ...s, correctAnswerDisplay: e.target.value }))
                        }
                        placeholder="Ex : Léonard de Vinci"
                        className="mt-1.5 min-h-[40px] w-full rounded-xl border border-white/12 bg-[#070A12] px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300">
                        Autres variantes acceptées (une par ligne ou séparées par des virgules)
                      </label>
                      <textarea
                        rows={2}
                        value={formState.acceptedAnswersText}
                        onChange={(e) =>
                          setFormState((s) => ({ ...s, acceptedAnswersText: e.target.value }))
                        }
                        placeholder="Ex : Vinci, Leonardo da Vinci"
                        className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#070A12] px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                      />
                    </div>
                    <label className="inline-flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formState.disableTypoTolerance}
                        onChange={(e) =>
                          setFormState((s) => ({
                            ...s,
                            disableTypoTolerance: e.target.checked,
                          }))
                        }
                        className="h-4 w-4 rounded border-white/20 bg-[#070A12] accent-amber-400"
                      />
                      <span>Désactiver la tolérance aux fautes sur cette question (pays, noms proches)</span>
                    </label>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300">Média</label>
                    <select
                      value={formState.mediaType}
                      onChange={(e) =>
                        setFormState((s) => ({ ...s, mediaType: e.target.value as MediaType }))
                      }
                      className="mt-1.5 min-h-[40px] w-full rounded-xl border border-white/12 bg-[#070A12] px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                    >
                      <option value="none">Aucun</option>
                      <option value="image">Image</option>
                      <option value="audio">Audio</option>
                      <option value="video">Vidéo</option>
                    </select>
                  </div>

                  {formState.mediaType !== 'none' && (
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-300">
                        URL du média
                      </label>
                      <input
                        type="text"
                        value={formState.mediaUrl}
                        onChange={(e) => setFormState((s) => ({ ...s, mediaUrl: e.target.value }))}
                        placeholder="https://... ou /api/media/..."
                        className="mt-1.5 min-h-[40px] w-full rounded-xl border border-white/12 bg-[#070A12] px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                      />
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300">
                    Explication (optionnelle, affichée à la révélation)
                  </label>
                  <textarea
                    rows={2}
                    maxLength={600}
                    value={formState.explanation}
                    onChange={(e) => setFormState((s) => ({ ...s, explanation: e.target.value }))}
                    placeholder="Anecdote ou précision affichée après la manche..."
                    className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#070A12] px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300">
                      Média à la réponse
                    </label>
                    <select
                      value={formState.explanationMediaType}
                      onChange={(e) =>
                        setFormState((s) => ({
                          ...s,
                          explanationMediaType: e.target.value as MediaType,
                        }))
                      }
                      className="mt-1.5 min-h-[40px] w-full rounded-xl border border-white/12 bg-[#070A12] px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                    >
                      <option value="none">Aucun</option>
                      <option value="image">Image</option>
                      <option value="audio">Audio</option>
                      <option value="video">Vidéo</option>
                    </select>
                  </div>

                  {formState.explanationMediaType !== 'none' && (
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-300">
                        URL du média affiché à la réponse
                      </label>
                      <input
                        type="text"
                        value={formState.explanationMediaUrl}
                        onChange={(e) =>
                          setFormState((s) => ({ ...s, explanationMediaUrl: e.target.value }))
                        }
                        placeholder="https://... ou /api/media/..."
                        className="mt-1.5 min-h-[40px] w-full rounded-xl border border-white/12 bg-[#070A12] px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                      />
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300">
                    Auteur de la question (optionnel)
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={formState.author}
                    onChange={(e) => setFormState((s) => ({ ...s, author: e.target.value }))}
                    placeholder="Ex : Jetrox, PseudoTwitch..."
                    className="mt-1.5 min-h-[40px] w-full rounded-xl border border-white/12 bg-[#070A12] px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                </div>

                <label className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#070A12] px-3.5 py-3 text-xs text-slate-300 cursor-pointer">
                  <span className="min-w-0">
                    <strong className="block text-sm font-semibold text-white">
                      Inclure dans le Mode Ravus
                    </strong>
                    <span className="mt-0.5 block text-xs text-slate-400">
                      Les questions marquées Mode Ravus sont exclues lorsque l’option Mode Ravus est activée dans un salon.
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    checked={formState.isRavus}
                    onChange={(e) =>
                      setFormState((s) => ({
                        ...s,
                        isRavus: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 shrink-0 rounded border-white/20 bg-[#0E1320] accent-[#9146FF]"
                  />
                </label>

                {formError && (
                  <p className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                    {formError}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-end gap-3 border-t border-white/10 pt-4">
                  <button
                    type="button"
                    onClick={() => setEditorOpen(false)}
                    className="min-h-[42px] rounded-xl border border-white/12 px-4 py-2 text-sm font-semibold text-slate-300 hover:bg-white/5 cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={formSaving}
                    className="min-h-[42px] rounded-xl bg-amber-400 px-5 py-2 text-sm font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-50 cursor-pointer"
                  >
                    {formSaving
                      ? 'Enregistrement...'
                      : editingId
                        ? 'Enregistrer les modifications'
                        : 'Créer la question'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <DeezerTrackModal
        open={deezerModalOpen}
        onClose={() => setDeezerModalOpen(false)}
        onAddQuestion={handleAddDeezerAdminQuestion}
      />
    </div>
  );
}
