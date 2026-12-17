import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Dices,
  Disc3,
  Download,
  Eye,
  Film,
  Image as ImageIcon,
  Loader2,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  Square,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AnswerMode, QuestionDifficulty, QuizQuestion } from '../../shared/types.ts';
import type {
  AdminFetchFn,
  QualityReport,
  QuestionsFilterState,
  QuestionsListResponse,
} from './types.ts';
import { DEFAULT_QUESTIONS_FILTER, DIFFICULTY_LABELS, MODE_LABELS } from './types.ts';
import {
  AudioEqualizer,
  EASE_OUT_EXPO,
  SPRING_POP,
  SegmentedControl,
  downloadTextFile,
  formatExpectedAnswer,
  formatNumber,
  getQuestionShortId,
  isDeezerAutoQuestion,
  safeMediaUrl,
} from './utils.tsx';

interface AdminQuestionsTabProps {
  filters: QuestionsFilterState;
  onFiltersChange: (next: QuestionsFilterState) => void;
  refreshSignal: number;
  discreetMode: boolean;
  qualityOpen: boolean;
  onQualityOpenChange: (open: boolean) => void;
  onNewQuestion: () => void;
  onOpenDeezer: () => void;
  onEditQuestion: (q: QuizQuestion) => void;
  onDuplicateQuestion: (q: QuizQuestion) => void;
  onPreviewQuestion: (q: QuizQuestion) => void;
  onRollRandom: () => void;
  onBankMutated: (opts?: { ravusTotal?: number }) => void;
  adminFetch: AdminFetchFn;
  pushToast: (kind: 'success' | 'error' | 'info' | 'ravus', message: string) => void;
}

export function AdminQuestionsTab({
  filters,
  onFiltersChange,
  refreshSignal,
  discreetMode,
  qualityOpen,
  onQualityOpenChange,
  onNewQuestion,
  onOpenDeezer,
  onEditQuestion,
  onDuplicateQuestion,
  onPreviewQuestion,
  onRollRandom,
  onBankMutated,
  adminFetch,
  pushToast,
}: AdminQuestionsTabProps) {
  const [searchInput, setSearchInput] = useState(filters.q);
  const [idInput, setIdInput] = useState(filters.id);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<QuestionsListResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [confirmBulk, setConfirmBulk] = useState<{
    scope: 'selected' | 'filtered';
    isRavus: boolean;
  } | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);

  const [togglingRavusId, setTogglingRavusId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [peekIds, setPeekIds] = useState<Set<string>>(() => new Set());

  const [playingId, setPlayingId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [quality, setQuality] = useState<QualityReport | null>(null);
  const [qualityLoading, setQualityLoading] = useState(false);

  // Sync local text inputs if filters are reset or updated externally (e.g. command palette)
  useEffect(() => {
    setSearchInput(filters.q);
  }, [filters.q]);
  useEffect(() => {
    setIdInput(filters.id);
  }, [filters.id]);

  // Clear peeked answers when discreet mode turns on
  useEffect(() => {
    if (discreetMode) setPeekIds(new Set());
  }, [discreetMode]);

  // Debounce text search & ID inputs
  useEffect(() => {
    if (searchInput === filters.q && idInput === filters.id) return;
    const t = window.setTimeout(() => {
      setPage(1);
      onFiltersChange({ ...filters, q: searchInput, id: idInput });
    }, 220);
    return () => window.clearTimeout(t);
  }, [searchInput, idInput, filters, onFiltersChange]);

  // Cleanup audio on unmount
  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const stopAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setPlayingId(null);
  }, []);

  const toggleAudioPreview = useCallback(
    (q: QuizQuestion) => {
      if (playingId === q.id) {
        stopAudio();
        return;
      }
      const valid = safeMediaUrl(q.mediaUrl);
      if (!valid) {
        pushToast('error', 'URL audio invalide.');
        return;
      }
      stopAudio();
      const audio = new Audio(valid);
      audio.volume = 0.7;
      audioRef.current = audio;
      setPlayingId(q.id);
      let retried = false;

      audio.onended = () => setPlayingId((cur) => (cur === q.id ? null : cur));
      audio.onerror = () => {
        if (!retried && valid.startsWith('/api/deezer/preview/') && !valid.includes('fresh=1')) {
          retried = true;
          const sep = valid.includes('?') ? '&' : '?';
          audio.src = `${valid}${sep}fresh=1`;
          void audio.play().catch(() => {
            setPlayingId((cur) => (cur === q.id ? null : cur));
            pushToast('error', 'Impossible de lire cet extrait audio.');
          });
          return;
        }
        setPlayingId((cur) => (cur === q.id ? null : cur));
        pushToast('error', 'Impossible de lire cet extrait audio.');
      };

      void audio.play().catch(() => {
        setPlayingId((cur) => (cur === q.id ? null : cur));
      });
    },
    [playingId, stopAudio, pushToast],
  );

  // Fetch paginated questions with AbortController
  useEffect(() => {
    const ctrl = new AbortController();
    const params = new URLSearchParams();
    if (filters.q.trim()) params.set('q', filters.q.trim());
    if (filters.id.trim()) params.set('id', filters.id.trim());
    if (filters.category) params.set('category', filters.category);
    if (filters.difficulty) params.set('difficulty', filters.difficulty);
    if (filters.answerMode) params.set('answerMode', filters.answerMode);
    if (filters.ravus) params.set('ravus', filters.ravus);
    if (filters.mediaType) params.set('mediaType', filters.mediaType);
    if (filters.source) params.set('source', filters.source);
    if (filters.sort) params.set('sort', filters.sort);
    params.set('page', String(page));
    params.set('limit', '25');

    setLoading(true);
    void adminFetch<QuestionsListResponse>(`/api/admin/questions?${params.toString()}`, {
      signal: ctrl.signal,
    }).then((res) => {
      if (ctrl.signal.aborted) return;
      setLoading(false);
      if (res.ok) {
        setData(res.data);
        setSelectedIds(new Set());
        setConfirmBulk(null);
      } else if (res.status !== 0) {
        pushToast('error', res.error);
      }
    });

    return () => ctrl.abort();
  }, [filters, page, refreshSignal, adminFetch, pushToast]);

  // Load quality report when drawer opens
  useEffect(() => {
    if (!qualityOpen) return;
    const ctrl = new AbortController();
    setQualityLoading(true);
    void adminFetch<QualityReport>('/api/admin/questions/quality', { signal: ctrl.signal }).then(
      (res) => {
        if (ctrl.signal.aborted) return;
        setQualityLoading(false);
        if (res.ok) setQuality(res.data);
        else pushToast('error', res.error);
      },
    );
    return () => ctrl.abort();
  }, [qualityOpen, refreshSignal, adminFetch, pushToast]);

  const hasActiveFilters = useMemo(
    () =>
      Boolean(
        filters.q ||
          filters.id ||
          filters.category ||
          filters.difficulty ||
          filters.answerMode ||
          filters.ravus ||
          filters.mediaType ||
          filters.source ||
          filters.sort,
      ),
    [filters],
  );

  const updateFilter = <K extends keyof QuestionsFilterState>(
    key: K,
    value: QuestionsFilterState[K],
  ) => {
    setPage(1);
    onFiltersChange({ ...filters, [key]: value });
  };

  const resetFilters = () => {
    setSearchInput('');
    setIdInput('');
    setPage(1);
    onFiltersChange(DEFAULT_QUESTIONS_FILTER);
  };

  const items = data?.items ?? [];
  const allOnPageSelected = items.length > 0 && items.every((q) => selectedIds.has(q.id));

  const toggleSelectAllPage = () => {
    if (allOnPageSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(items.map((q) => q.id)));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleToggleRavus = async (q: QuizQuestion) => {
    const nextVal = !q.isRavus;
    setTogglingRavusId(q.id);
    // Optimistic update on local list
    setData((prev) =>
      prev
        ? {
            ...prev,
            items: prev.items.map((item) =>
              item.id === q.id ? { ...item, isRavus: nextVal || undefined } : item,
            ),
            ravusTotal: Math.max(0, prev.ravusTotal + (nextVal ? 1 : -1)),
          }
        : prev,
    );
    const res = await adminFetch<{ ok: true; ravusTotal?: number }>(
      `/api/admin/questions/${encodeURIComponent(q.id)}/ravus`,
      { method: 'PATCH', body: { isRavus: nextVal } },
    );
    setTogglingRavusId(null);
    if (res.ok) {
      if (typeof res.data.ravusTotal === 'number') {
        setData((prev) => (prev ? { ...prev, ravusTotal: res.data.ravusTotal! } : prev));
        onBankMutated({ ravusTotal: res.data.ravusTotal });
      }
      pushToast(
        'ravus',
        nextVal ? 'Ajoutée au Mode Ravus.' : 'Retirée du Mode Ravus.',
      );
    } else {
      // Revert optimistic update
      setData((prev) =>
        prev
          ? {
              ...prev,
              items: prev.items.map((item) =>
                item.id === q.id ? { ...item, isRavus: q.isRavus } : item,
              ),
              ravusTotal: Math.max(0, prev.ravusTotal + (nextVal ? -1 : 1)),
            }
          : prev,
      );
      pushToast('error', res.error);
    }
  };

  const handleBulkRavus = async () => {
    if (!confirmBulk) return;
    setBulkBusy(true);
    const body =
      confirmBulk.scope === 'selected'
        ? { ids: Array.from(selectedIds), isRavus: confirmBulk.isRavus }
        : {
            q: filters.q,
            id: filters.id,
            category: filters.category,
            difficulty: filters.difficulty,
            answerMode: filters.answerMode,
            ravus: filters.ravus,
            mediaType: filters.mediaType,
            source: filters.source,
            isRavus: confirmBulk.isRavus,
          };

    const res = await adminFetch<{ ok: true; updatedCount: number; ravusTotal?: number }>(
      '/api/admin/questions/ravus-bulk',
      { method: 'POST', body },
    );
    setBulkBusy(false);
    setConfirmBulk(null);
    if (res.ok) {
      pushToast(
        'ravus',
        confirmBulk.isRavus
          ? `${formatNumber(res.data.updatedCount)} question(s) ajoutées au Mode Ravus.`
          : `${formatNumber(res.data.updatedCount)} question(s) retirées du Mode Ravus.`,
      );
      setSelectedIds(new Set());
      onBankMutated();
    } else {
      pushToast('error', res.error);
    }
  };

  const handleDelete = async (q: QuizQuestion) => {
    setDeletingId(q.id);
    const res = await adminFetch<{ ok: true }>(
      `/api/admin/questions/${encodeURIComponent(q.id)}`,
      { method: 'DELETE' },
    );
    setDeletingId(null);
    setConfirmDeleteId(null);
    if (res.ok) {
      if (playingId === q.id) stopAudio();
      pushToast('info', 'Question supprimée.');
      onBankMutated();
    } else {
      pushToast('error', res.error);
    }
  };

  const handleExportJson = () => {
    if (items.length === 0) return;
    downloadTextFile(
      `lequiz-questions-page-${page}.json`,
      JSON.stringify(items, null, 2),
      'application/json;charset=utf-8',
    );
    pushToast('info', `${items.length} question(s) exportées en JSON.`);
  };

  const totalPages = data?.totalPages ?? 1;
  const pageNumbers = useMemo(() => {
    const pages: number[] = [];
    const start = Math.max(1, page - 2);
    const end = Math.min(totalPages, start + 4);
    for (let p = Math.max(1, end - 4); p <= end; p += 1) pages.push(p);
    return pages;
  }, [page, totalPages]);

  return (
    <div className="space-y-4">
      {/* Header Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-slate-400">
          <strong className="font-mono text-sm text-white tabular-nums">
            {formatNumber(data?.total ?? 0)}
          </strong>{' '}
          question{(data?.total ?? 0) > 1 ? 's' : ''}
          {data ? (
            <span className="text-slate-500">
              {' '}
              · <span className="text-[#A970FF] font-mono tabular-nums">{formatNumber(data.ravusTotal)}</span> Mode Ravus
              {data.deezer.warming
                ? ` · Deezer ${data.deezer.loaded}/${data.deezer.total}…`
                : ''}
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRollRandom}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#0F1422] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-white/[0.16] whitespace-nowrap cursor-pointer"
          >
            <Dices className="h-3.5 w-3.5 text-amber-400" />
            Tirage QA
          </button>
          <button
            type="button"
            onClick={() => onQualityOpenChange(!qualityOpen)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              qualityOpen
                ? 'border-emerald-400/40 bg-emerald-400/10 text-emerald-200'
                : 'border-white/[0.08] bg-[#0F1422] text-slate-200 hover:border-white/[0.16]'
            }`}
          >
            <ShieldAlert className="h-3.5 w-3.5 text-emerald-400" />
            Qualité
          </button>
          <button
            type="button"
            onClick={onOpenDeezer}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#0F1422] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-white/[0.16] whitespace-nowrap cursor-pointer"
          >
            <Disc3 className="h-3.5 w-3.5 text-sky-400" />
            Via Deezer
          </button>
          <button
            type="button"
            onClick={onNewQuestion}
            className="launch-btn-amber inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-950 whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Nouvelle question
          </button>
        </div>
      </div>

      {/* Collapsible Quality Audit Drawer */}
      <AnimatePresence initial={false}>
        {qualityOpen && (
          <motion.section
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
            className="overflow-hidden rounded-xl border border-emerald-400/20 bg-[#0F1422]"
          >
            <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
              <div className="flex items-center gap-2 text-xs">
                <ShieldAlert className="h-4 w-4 text-emerald-400" />
                <span className="font-semibold text-white">Contrôle qualité de la banque</span>
                {quality && (
                  <span className="text-slate-500 font-mono tabular-nums">
                    ({formatNumber(quality.totalScanned)} questions analysées hors Deezer auto)
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => onQualityOpenChange(false)}
                className="rounded p-1 text-slate-400 hover:bg-white/[0.06] hover:text-white cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            {qualityLoading || !quality ? (
              <div className="flex items-center gap-2 px-4 py-6 text-xs text-slate-400">
                <Loader2 className="h-4 w-4 animate-spin" />
                Analyse en cours…
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 p-4 text-xs lg:grid-cols-2">
                <div className="space-y-2">
                  <div className="font-medium text-slate-300">
                    Doublons potentiels ({quality.duplicateGroups.length})
                  </div>
                  {quality.duplicateGroups.length === 0 ? (
                    <p className="text-slate-500">Aucun intitulé identique détecté.</p>
                  ) : (
                    <div className="max-h-48 divide-y divide-white/[0.05] overflow-y-auto rounded-lg border border-white/[0.06] bg-[#0B0F1A]">
                      {quality.duplicateGroups.map((g, i) => (
                        <div key={i} className="flex items-start justify-between gap-2 px-3 py-2">
                          <div className="min-w-0">
                            <p className="truncate text-slate-200">{g.prompt}</p>
                            <div className="mt-0.5 flex flex-wrap gap-1.5 text-[11px] text-slate-500">
                              {g.items.map((it) => (
                                <button
                                  key={it.id}
                                  type="button"
                                  onClick={() => {
                                    setIdInput(it.shortId);
                                    updateFilter('id', it.shortId);
                                  }}
                                  className="font-mono text-amber-400 hover:underline cursor-pointer"
                                >
                                  #{it.shortId} ({it.category})
                                </button>
                              ))}
                            </div>
                          </div>
                          <span className="shrink-0 font-mono text-slate-400">×{g.count}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="font-medium text-slate-300">
                    Intitulés courts & réponses manquantes (
                    {quality.shortPrompts.length + quality.missingAnswers.length})
                  </div>
                  {quality.shortPrompts.length === 0 && quality.missingAnswers.length === 0 ? (
                    <p className="text-slate-500">Aucune anomalie critique repérée.</p>
                  ) : (
                    <div className="max-h-48 divide-y divide-white/[0.05] overflow-y-auto rounded-lg border border-white/[0.06] bg-[#0B0F1A]">
                      {[...quality.missingAnswers, ...quality.shortPrompts].map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setIdInput(item.shortId);
                            updateFilter('id', item.shortId);
                          }}
                          className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-white/[0.03] cursor-pointer"
                        >
                          <span className="truncate text-slate-200">{item.prompt}</span>
                          <span className="shrink-0 font-mono text-[11px] text-amber-400">
                            #{item.shortId}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                  <p className="text-[11px] text-slate-500">
                    {formatNumber(quality.missingExplanationCount)} questions sans anecdote
                    d’explication.
                  </p>
                </div>
              </div>
            )}
          </motion.section>
        )}
      </AnimatePresence>

      {/* Filter Panel */}
      <section className="space-y-3 rounded-xl border border-white/[0.08] bg-[#0F1422] p-4">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-12">
          <div className="relative lg:col-span-4">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Rechercher texte, réponse, pays, auteur…"
              className="w-full rounded-lg border border-white/[0.08] bg-[#0B0F1A] py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-slate-600 focus:border-amber-400/50 focus:outline-none"
            />
          </div>
          <div className="lg:col-span-2">
            <input
              type="text"
              value={idInput}
              onChange={(e) => setIdInput(e.target.value)}
              placeholder="ID direct (#…)"
              className="w-full rounded-lg border border-white/[0.08] bg-[#0B0F1A] px-3 py-1.5 font-mono text-xs text-white placeholder:font-sans placeholder:text-slate-600 focus:border-amber-400/50 focus:outline-none"
            />
          </div>
          <div className="lg:col-span-2">
            <select
              value={filters.category}
              onChange={(e) => updateFilter('category', e.target.value)}
              className="w-full rounded-lg border border-white/[0.08] bg-[#0B0F1A] px-2.5 py-1.5 text-xs text-white focus:border-amber-400/50 focus:outline-none"
              aria-label="Catégorie"
            >
              <option value="">Toutes catégories</option>
              {(data?.categories ?? []).map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:col-span-2 lg:col-span-4">
            <select
              value={filters.mediaType}
              onChange={(e) =>
                updateFilter('mediaType', e.target.value as QuestionsFilterState['mediaType'])
              }
              className="rounded-lg border border-white/[0.08] bg-[#0B0F1A] px-2 py-1.5 text-xs text-white focus:border-amber-400/50 focus:outline-none"
              aria-label="Média"
            >
              <option value="">Média : tous</option>
              <option value="any">Avec média</option>
              <option value="audio">Audio</option>
              <option value="image">Image</option>
              <option value="video">Vidéo</option>
              <option value="none">Sans média</option>
            </select>
            <select
              value={filters.source}
              onChange={(e) =>
                updateFilter('source', e.target.value as QuestionsFilterState['source'])
              }
              className="rounded-lg border border-white/[0.08] bg-[#0B0F1A] px-2 py-1.5 text-xs text-white focus:border-amber-400/50 focus:outline-none"
              aria-label="Source"
            >
              <option value="">Source : toutes</option>
              <option value="bank">Banque</option>
              <option value="deezer">Deezer auto</option>
            </select>
            <select
              value={filters.sort}
              onChange={(e) =>
                updateFilter('sort', e.target.value as QuestionsFilterState['sort'])
              }
              className="rounded-lg border border-white/[0.08] bg-[#0B0F1A] px-2 py-1.5 text-xs text-white focus:border-amber-400/50 focus:outline-none"
              aria-label="Tri"
            >
              <option value="">Tri par défaut</option>
              <option value="prompt_asc">Question A→Z</option>
              <option value="category">Catégorie</option>
              <option value="difficulty">Difficulté</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <SegmentedControl<'' | AnswerMode>
              name="q-filter-mode"
              size="xs"
              value={filters.answerMode}
              onChange={(v) => updateFilter('answerMode', v)}
              options={[
                { value: '', label: 'Tous' },
                { value: 'qcm', label: 'QCM' },
                { value: 'free', label: 'Libre' },
                { value: 'order', label: 'Classement' },
                { value: 'map', label: 'Carte' },
              ]}
            />
            <SegmentedControl<'' | QuestionDifficulty>
              name="q-filter-diff"
              size="xs"
              value={filters.difficulty}
              onChange={(v) => updateFilter('difficulty', v)}
              options={[
                { value: '', label: 'Toutes' },
                { value: 'facile', label: 'Facile' },
                { value: 'moyen', label: 'Moyen' },
                { value: 'difficile', label: 'Difficile' },
              ]}
            />
            <SegmentedControl<'' | 'only' | 'exclude'>
              name="q-filter-ravus"
              size="xs"
              accent="violet"
              value={filters.ravus}
              onChange={(v) => updateFilter('ravus', v)}
              options={[
                { value: '', label: 'Ravus : tout' },
                { value: 'only', label: 'Ravus seul' },
                { value: 'exclude', label: 'Hors Ravus' },
              ]}
            />
          </div>

          <div className="flex items-center gap-2">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-400 hover:text-white cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                Réinitialiser
              </button>
            )}
            <button
              type="button"
              disabled={items.length === 0}
              onClick={handleExportJson}
              className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#0B0F1A] px-2.5 py-1 text-xs text-slate-300 hover:border-white/[0.16] hover:text-white disabled:opacity-40 cursor-pointer"
              title="Exporter la page affichée en JSON"
            >
              <Download className="h-3 w-3" />
              JSON
            </button>
          </div>
        </div>
      </section>

      {/* Bulk Ravus Action Bar (when selection or active filter) */}
      <AnimatePresence initial={false}>
        {(selectedIds.size > 0 || (hasActiveFilters && (data?.total ?? 0) > 0)) && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18 }}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#A970FF]/25 bg-[#772CE8]/10 px-4 py-2.5 text-xs"
          >
            <span className="text-[#E9D8FD]">
              {selectedIds.size > 0 ? (
                <>
                  <strong className="font-mono">{selectedIds.size}</strong> sélectionnée
                  {selectedIds.size > 1 ? 's' : ''} sur cette page
                </>
              ) : (
                <>
                  Action groupée sur les{' '}
                  <strong className="font-mono">{formatNumber(data?.total ?? 0)}</strong> résultats
                  du filtre
                </>
              )}
            </span>

            {confirmBulk ? (
              <div className="flex items-center gap-1.5">
                <span className="text-[#D6BCFA]">
                  {confirmBulk.isRavus ? 'Ajouter' : 'Retirer'}{' '}
                  {confirmBulk.scope === 'selected'
                    ? selectedIds.size
                    : formatNumber(data?.total ?? 0)}{' '}
                  Q. ?
                </span>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={handleBulkRavus}
                  className="inline-flex items-center gap-1 rounded-md bg-[#772CE8] px-2.5 py-1 font-semibold text-white hover:bg-[#8B46F2] disabled:opacity-50 cursor-pointer"
                >
                  {bulkBusy && <Loader2 className="h-3 w-3 animate-spin" />}
                  Confirmer
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmBulk(null)}
                  className="rounded-md px-2 py-1 text-slate-300 hover:text-white cursor-pointer"
                >
                  Annuler
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setConfirmBulk({
                      scope: selectedIds.size > 0 ? 'selected' : 'filtered',
                      isRavus: true,
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-[#A970FF]/35 bg-[#772CE8]/25 px-2.5 py-1 font-medium text-[#E9D8FD] hover:bg-[#772CE8]/40 cursor-pointer"
                >
                  <Zap className="h-3 w-3" />
                  Ajouter au Mode Ravus
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setConfirmBulk({
                      scope: selectedIds.size > 0 ? 'selected' : 'filtered',
                      isRavus: false,
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-white/[0.12] bg-[#0B0F1A] px-2.5 py-1 font-medium text-slate-200 hover:text-white cursor-pointer"
                >
                  Retirer du Mode Ravus
                </button>
                {selectedIds.size > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedIds(new Set())}
                    className="ml-1 text-slate-400 hover:text-white cursor-pointer"
                  >
                    Effacer
                  </button>
                )}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Questions Table */}
      <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#0F1422]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-white/[0.08] bg-[#0B0F1A] text-[11px] font-medium text-slate-400">
                <th className="w-10 px-3 py-2.5 text-center">
                  <input
                    type="checkbox"
                    checked={allOnPageSelected}
                    onChange={toggleSelectAllPage}
                    aria-label="Tout sélectionner sur la page"
                    className="accent-amber-400 cursor-pointer"
                  />
                </th>
                <th className="px-3 py-2.5">Question & réponse</th>
                <th className="w-44 px-3 py-2.5">Catégorie</th>
                <th className="w-32 px-3 py-2.5">Type</th>
                <th className="w-20 px-3 py-2.5 text-center">Ravus</th>
                <th className="w-40 px-3 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {loading && !data ? (
                Array.from({ length: 8 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={6} className="px-4 py-3.5">
                      <div className="h-4 w-3/4 animate-pulse rounded bg-white/[0.06]" />
                      <div className="mt-1.5 h-3 w-1/3 animate-pulse rounded bg-white/[0.04]" />
                    </td>
                  </tr>
                ))
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-sm text-slate-500">
                    Aucune question ne correspond à ces critères.
                  </td>
                </tr>
              ) : (
                items.map((q) => {
                  const isDeezer = isDeezerAutoQuestion(q.id);
                  const shortId = getQuestionShortId(q);
                  const validUrl =
                    q.mediaType && q.mediaType !== 'none' ? safeMediaUrl(q.mediaUrl) : null;
                  const isPlaying = playingId === q.id;
                  const isHidden = discreetMode && !peekIds.has(q.id);
                  const diffKey: QuestionDifficulty =
                    q.difficulty === 'facile' || q.difficulty === 'difficile'
                      ? q.difficulty
                      : 'moyen';
                  const diffColor =
                    diffKey === 'facile'
                      ? 'text-emerald-400'
                      : diffKey === 'moyen'
                        ? 'text-amber-400'
                        : 'text-rose-400';

                  return (
                    <tr
                      key={q.id}
                      className={`group transition-colors hover:bg-white/[0.025] ${
                        loading ? 'opacity-60' : ''
                      }`}
                    >
                      <td className="px-3 py-3 text-center align-top">
                        <input
                          type="checkbox"
                          checked={selectedIds.has(q.id)}
                          onChange={() => toggleSelectOne(q.id)}
                          aria-label={`Sélectionner ${q.prompt}`}
                          className="mt-0.5 accent-amber-400 cursor-pointer"
                        />
                      </td>

                      <td className="px-3 py-3 align-top">
                        <div className="flex items-start gap-2.5">
                          {q.mediaType === 'audio' && validUrl && (
                            <button
                              type="button"
                              onClick={() => toggleAudioPreview(q)}
                              className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                                isPlaying
                                  ? 'border-amber-400/50 bg-amber-400/15 text-amber-300'
                                  : 'border-white/[0.10] bg-[#0B0F1A] text-slate-300 hover:border-amber-400/40 hover:text-amber-300'
                              }`}
                              title={isPlaying ? 'Arrêter l’extrait' : 'Écouter l’extrait'}
                              aria-label={isPlaying ? 'Arrêter' : 'Écouter'}
                            >
                              {isPlaying ? (
                                <AudioEqualizer />
                              ) : (
                                <Play className="h-3 w-3 translate-x-[0.5px]" />
                              )}
                            </button>
                          )}
                          {q.mediaType === 'image' && validUrl && (
                            <button
                              type="button"
                              onClick={() => onPreviewQuestion(q)}
                              className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/[0.10] bg-[#0B0F1A] cursor-pointer"
                              title="Voir l’image"
                            >
                              <img
                                src={validUrl}
                                alt=""
                                loading="lazy"
                                className="h-full w-full object-cover"
                              />
                            </button>
                          )}
                          {q.mediaType === 'image' && !validUrl && (
                            <ImageIcon className="mt-1 h-4 w-4 shrink-0 text-slate-600" />
                          )}
                          {q.mediaType === 'video' && (
                            <Film className="mt-1 h-4 w-4 shrink-0 text-sky-400" />
                          )}

                          <div className="min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={() => onPreviewQuestion(q)}
                              className="line-clamp-2 text-left text-[13px] font-medium leading-snug text-slate-100 hover:text-amber-300 transition-colors cursor-pointer"
                            >
                              {q.prompt}
                            </button>
                            <div className="mt-1 flex flex-wrap items-center gap-x-2 text-[11px]">
                              <span className="font-mono text-slate-500">#{shortId}</span>
                              {isHidden ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPeekIds((prev) => new Set(prev).add(q.id))
                                  }
                                  className="text-slate-400 underline decoration-dotted underline-offset-2 hover:text-white cursor-pointer"
                                >
                                  · Afficher la réponse
                                </button>
                              ) : (
                                <span className="max-w-md truncate text-emerald-300/90">
                                  · {formatExpectedAnswer(q)}
                                </span>
                              )}
                              {isPlaying && (
                                <button
                                  type="button"
                                  onClick={stopAudio}
                                  className="inline-flex items-center gap-1 text-amber-300 hover:underline cursor-pointer"
                                >
                                  <Square className="h-2.5 w-2.5 fill-current" />
                                  Stop
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-3 py-3 align-top">
                        <div className="truncate font-medium text-slate-200">{q.category}</div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {isDeezer ? (
                            <span className="text-sky-400/90">Auto Deezer</span>
                          ) : q.author ? (
                            q.author
                          ) : (
                            'Banque'
                          )}
                        </div>
                      </td>

                      <td className="px-3 py-3 align-top">
                        <div className="text-slate-200">{MODE_LABELS[q.answerMode]}</div>
                        <div className={`mt-0.5 text-[11px] ${diffColor}`}>
                          {DIFFICULTY_LABELS[diffKey]}
                        </div>
                      </td>

                      <td className="px-3 py-3 text-center align-top">
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.82 }}
                          animate={{ scale: q.isRavus ? [1, 1.18, 1] : 1 }}
                          transition={SPRING_POP}
                          disabled={togglingRavusId === q.id}
                          onClick={() => handleToggleRavus(q)}
                          className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                            q.isRavus
                              ? 'border-[#A970FF]/45 bg-[#772CE8]/20 text-[#C49BFF]'
                              : 'border-white/[0.08] bg-[#0B0F1A] text-slate-600 hover:border-[#A970FF]/30 hover:text-[#A970FF]'
                          }`}
                          title={
                            q.isRavus
                              ? 'Retirer du Mode Ravus'
                              : 'Ajouter au Mode Ravus'
                          }
                          aria-label={
                            q.isRavus
                              ? 'Retirer du Mode Ravus'
                              : 'Ajouter au Mode Ravus'
                          }
                        >
                          <Zap className={`h-3.5 w-3.5 ${q.isRavus ? 'fill-current' : ''}`} />
                        </motion.button>
                      </td>

                      <td className="px-3 py-3 text-right align-top">
                        {confirmDeleteId === q.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={deletingId === q.id}
                              onClick={() => handleDelete(q)}
                              className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-rose-500 cursor-pointer"
                            >
                              {deletingId === q.id && <Loader2 className="h-3 w-3 animate-spin" />}
                              Supprimer
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-md px-1.5 py-1 text-[11px] text-slate-400 hover:text-white cursor-pointer"
                            >
                              Non
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => onPreviewQuestion(q)}
                              className="rounded-md p-1.5 text-slate-400 hover:bg-white/[0.06] hover:text-white cursor-pointer"
                              title="Aperçu"
                              aria-label="Aperçu"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                            {!isDeezer && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onDuplicateQuestion(q)}
                                  className="rounded-md p-1.5 text-slate-400 hover:bg-white/[0.06] hover:text-white cursor-pointer"
                                  title="Dupliquer"
                                  aria-label="Dupliquer"
                                >
                                  <Copy className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onEditQuestion(q)}
                                  className="rounded-md p-1.5 text-slate-400 hover:bg-white/[0.06] hover:text-amber-300 cursor-pointer"
                                  title="Éditer"
                                  aria-label="Éditer"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(q.id)}
                                  className="rounded-md p-1.5 text-slate-500 hover:bg-rose-500/10 hover:text-rose-300 cursor-pointer"
                                  title="Supprimer"
                                  aria-label="Supprimer"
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
        {totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] bg-[#0B0F1A] px-4 py-2.5 text-xs">
            <span className="font-mono text-slate-500 tabular-nums">
              Page {data?.page ?? page} / {totalPages}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-md border border-white/[0.08] p-1 text-slate-300 hover:border-white/[0.16] hover:text-white disabled:opacity-35 cursor-pointer"
                aria-label="Page précédente"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              {pageNumbers.map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => setPage(num)}
                  className={`min-w-[28px] rounded-md px-2 py-1 font-mono tabular-nums transition-colors cursor-pointer ${
                    num === page
                      ? 'bg-amber-400 font-semibold text-slate-950'
                      : 'text-slate-400 hover:bg-white/[0.06] hover:text-white'
                  }`}
                >
                  {num}
                </button>
              ))}
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-md border border-white/[0.08] p-1 text-slate-300 hover:border-white/[0.16] hover:text-white disabled:opacity-35 cursor-pointer"
                aria-label="Page suivante"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
