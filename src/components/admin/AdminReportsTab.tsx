import {
  AlertCircle,
  Bug,
  Check,
  CheckCheck,
  ChevronDown,
  Clock,
  ExternalLink,
  Flag,
  Pencil,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BUG_REPORT_CATEGORIES,
  BUG_REPORT_CATEGORY_LABELS,
  QUESTION_REPORT_REASONS,
  QUESTION_REPORT_REASON_LABELS,
  REPORT_STATUS_LABELS,
} from '../../shared/types.ts';
import type {
  BugReportCategory,
  QuestionReportReason,
  QuizReportRecord,
  ReportStatus,
} from '../../shared/types.ts';
import type { AdminFetchFn, AdminReportsResponse } from './types.ts';
import { EASE_OUT_EXPO, SegmentedControl, formatNumber, formatRelativeTime } from './utils.tsx';

type TypeFilter = 'all' | 'question' | 'bug';
type StatusFilter = 'unresolved' | 'resolved' | 'dismissed' | 'all';
type SortMode = 'volume' | 'newest' | 'oldest';

interface AdminReportsTabProps {
  refreshSignal: number;
  onJumpToQuestionId: (rawId: string) => void;
  onEditQuestionById: (questionId: string, shortId?: string) => void;
  onReportsMutated: () => void;
  adminFetch: AdminFetchFn;
  pushToast: (kind: 'success' | 'error' | 'info' | 'ravus', message: string) => void;
}

interface QuestionReportGroup {
  key: string;
  questionId: string;
  questionShortId?: string;
  questionPrompt?: string;
  questionCategory?: string;
  questionDifficulty?: string;
  questionExpectedAnswer?: string;
  reports: QuizReportRecord[];
  reasonCounts: Array<{ id: string; label: string; count: number }>;
  suggestedCategories: string[];
  suggestedDifficulties: string[];
  unresolvedCount: number;
  inProgressCount: number;
  latestAt: number;
  oldestAt: number;
  status: ReportStatus;
}

function getReasonLabel(type: 'question' | 'bug', id: string): string {
  if (type === 'bug') {
    return BUG_REPORT_CATEGORY_LABELS[id as BugReportCategory] ?? id;
  }
  return QUESTION_REPORT_REASON_LABELS[id as QuestionReportReason] ?? id;
}

function statusTextClass(status: ReportStatus): string {
  if (status === 'open') return 'text-amber-300';
  if (status === 'in_progress') return 'text-sky-300';
  if (status === 'resolved') return 'text-emerald-300';
  return 'text-slate-500';
}

function statusDotClass(status: ReportStatus): string {
  if (status === 'open') return 'bg-amber-400';
  if (status === 'in_progress') return 'bg-sky-400';
  if (status === 'resolved') return 'bg-emerald-400';
  return 'bg-slate-600';
}

export function AdminReportsTab({
  refreshSignal,
  onJumpToQuestionId,
  onEditQuestionById,
  onReportsMutated,
  adminFetch,
  pushToast,
}: AdminReportsTabProps) {
  const [data, setData] = useState<AdminReportsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('unresolved');
  const [reasonFilter, setReasonFilter] = useState<string>('');
  const [sortMode, setSortMode] = useState<SortMode>('volume');
  const [search, setSearch] = useState('');
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(() => new Set());
  const [busyKeys, setBusyKeys] = useState<Set<string>>(() => new Set());
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  const loadReports = useCallback(async () => {
    setLoading(true);
    const res = await adminFetch<AdminReportsResponse>('/api/admin/reports');
    setLoading(false);
    if (res.ok) {
      setData(res.data);
    } else {
      pushToast('error', res.error);
    }
  }, [adminFetch, pushToast]);

  useEffect(() => {
    void loadReports();
  }, [loadReports, refreshSignal]);

  // Reset reason filter if switching between incompatible report types
  useEffect(() => {
    setReasonFilter('');
  }, [typeFilter]);

  const setBusy = (key: string, busy: boolean) => {
    setBusyKeys((prev) => {
      const next = new Set(prev);
      if (busy) next.add(key);
      else next.delete(key);
      return next;
    });
  };

  const toggleExpand = (key: string) => {
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleUpdateStatus = async (id: string, status: ReportStatus) => {
    setBusy(id, true);
    const res = await adminFetch<{ ok: true; report: QuizReportRecord }>(
      `/api/admin/reports/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: { status } },
    );
    setBusy(id, false);
    if (res.ok) {
      setData((prev) =>
        prev
          ? {
              ...prev,
              items: prev.items.map((item) => (item.id === id ? res.data.report : item)),
            }
          : prev,
      );
      onReportsMutated();
      pushToast('success', `Statut : ${REPORT_STATUS_LABELS[status]}.`);
    } else {
      pushToast('error', res.error);
    }
  };

  const handleSaveNote = async (id: string) => {
    setBusy(id, true);
    const res = await adminFetch<{ ok: true; report: QuizReportRecord }>(
      `/api/admin/reports/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: { adminNote: noteDraft.trim() || null } },
    );
    setBusy(id, false);
    if (res.ok) {
      setData((prev) =>
        prev
          ? {
              ...prev,
              items: prev.items.map((item) => (item.id === id ? res.data.report : item)),
            }
          : prev,
      );
      setEditingNoteId(null);
      setNoteDraft('');
      pushToast('success', 'Note enregistrée.');
    } else {
      pushToast('error', res.error);
    }
  };

  const handleBulkGroupStatus = async (group: QuestionReportGroup, status: ReportStatus) => {
    setBusy(group.key, true);
    const ids = group.reports.map((r) => r.id);
    const res = await adminFetch<{ ok: true; updatedCount: number }>(
      '/api/admin/reports/bulk-status',
      { method: 'POST', body: { ids, status } },
    );
    setBusy(group.key, false);
    if (res.ok) {
      const idSet = new Set(ids);
      const now = Date.now();
      setData((prev) =>
        prev
          ? {
              ...prev,
              items: prev.items.map((item) =>
                idSet.has(item.id)
                  ? {
                      ...item,
                      status,
                      updatedAt: now,
                      resolvedAt: status === 'resolved' || status === 'dismissed' ? now : undefined,
                    }
                  : item,
              ),
            }
          : prev,
      );
      onReportsMutated();
      pushToast(
        'success',
        `${res.data.updatedCount} signalement${res.data.updatedCount > 1 ? 's' : ''} marqué${res.data.updatedCount > 1 ? 's' : ''} « ${REPORT_STATUS_LABELS[status]} ».`,
      );
    } else {
      pushToast('error', res.error);
    }
  };

  const handleDelete = async (id: string) => {
    setBusy(id, true);
    const res = await adminFetch<{ ok: true }>(
      `/api/admin/reports/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    );
    setBusy(id, false);
    if (res.ok) {
      setData((prev) =>
        prev ? { ...prev, items: prev.items.filter((item) => item.id !== id) } : prev,
      );
      onReportsMutated();
      pushToast('info', 'Signalement supprimé.');
    } else {
      pushToast('error', res.error);
    }
  };

  const allItems = data?.items ?? [];

  const liveCounts = useMemo(() => {
    let open = 0;
    let inProgress = 0;
    let openQuestions = 0;
    let openBugs = 0;
    let resolved = 0;
    let dismissed = 0;
    for (const r of allItems) {
      if (r.status === 'open') {
        open += 1;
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
    return {
      total: allItems.length,
      unresolved: open + inProgress,
      open,
      inProgress,
      openQuestions,
      openBugs,
      resolved,
      dismissed,
    };
  }, [allItems]);

  const reasonFilterOptions = useMemo(() => {
    if (typeFilter === 'question') return QUESTION_REPORT_REASONS;
    if (typeFilter === 'bug') return BUG_REPORT_CATEGORIES;
    return [
      ...QUESTION_REPORT_REASONS.map((r) => ({ ...r, label: `Q · ${r.label}` })),
      ...BUG_REPORT_CATEGORIES.map((c) => ({ ...c, label: `Bug · ${c.label}` })),
    ];
  }, [typeFilter]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allItems.filter((item) => {
      if (typeFilter !== 'all' && item.type !== typeFilter) return false;
      if (statusFilter === 'unresolved') {
        if (item.status !== 'open' && item.status !== 'in_progress') return false;
      } else if (statusFilter !== 'all' && item.status !== statusFilter) {
        return false;
      }
      if (reasonFilter && !item.reasons.includes(reasonFilter)) return false;
      if (q) {
        const hay = [
          item.refCode,
          item.questionShortId,
          item.questionId,
          item.questionPrompt,
          item.questionCategory,
          item.message,
          item.reporterNickname,
          item.roomCode,
          item.pagePath,
          item.adminNote,
          item.suggestedCategory,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allItems, typeFilter, statusFilter, reasonFilter, search]);

  type FeedEntry =
    | { kind: 'question-group'; sortTime: number; volume: number; group: QuestionReportGroup }
    | { kind: 'bug'; sortTime: number; volume: number; report: QuizReportRecord };

  const entries = useMemo<FeedEntry[]>(() => {
    const qMap = new Map<string, QuizReportRecord[]>();
    const bugs: QuizReportRecord[] = [];

    for (const item of filteredItems) {
      if (item.type === 'bug') {
        bugs.push(item);
      } else {
        const key = item.questionId || item.id;
        const list = qMap.get(key);
        if (list) list.push(item);
        else qMap.set(key, [item]);
      }
    }

    const out: FeedEntry[] = [];

    for (const [key, list] of qMap) {
      list.sort((a, b) => b.createdAt - a.createdAt);
      const latest = list[0];
      const oldest = list[list.length - 1];
      const reasonMap = new Map<string, number>();
      const catSet = new Set<string>();
      const diffSet = new Set<string>();
      let unresolvedCount = 0;
      let inProgressCount = 0;
      for (const r of list) {
        for (const reason of r.reasons) {
          reasonMap.set(reason, (reasonMap.get(reason) ?? 0) + 1);
        }
        if (r.suggestedCategory) catSet.add(r.suggestedCategory);
        if (r.suggestedDifficulty) diffSet.add(r.suggestedDifficulty);
        if (r.status === 'open' || r.status === 'in_progress') unresolvedCount += 1;
        if (r.status === 'in_progress') inProgressCount += 1;
      }

      const reasonCounts = Array.from(reasonMap.entries())
        .map(([id, count]) => ({ id, label: getReasonLabel('question', id), count }))
        .sort((a, b) => b.count - a.count);

      const groupStatus: ReportStatus =
        unresolvedCount > 0
          ? list.some((r) => r.status === 'open')
            ? 'open'
            : 'in_progress'
          : list.some((r) => r.status === 'resolved')
            ? 'resolved'
            : 'dismissed';

      const group: QuestionReportGroup = {
        key: `q-${key}`,
        questionId: latest.questionId ?? key,
        questionShortId: latest.questionShortId,
        questionPrompt: latest.questionPrompt,
        questionCategory: latest.questionCategory,
        questionDifficulty: latest.questionDifficulty,
        questionExpectedAnswer: latest.questionExpectedAnswer,
        reports: list,
        reasonCounts,
        suggestedCategories: Array.from(catSet),
        suggestedDifficulties: Array.from(diffSet),
        unresolvedCount,
        inProgressCount,
        latestAt: latest.createdAt,
        oldestAt: oldest.createdAt,
        status: groupStatus,
      };
      out.push({
        kind: 'question-group',
        sortTime: sortMode === 'oldest' ? group.oldestAt : group.latestAt,
        volume: list.length,
        group,
      });
    }

    for (const report of bugs) {
      out.push({
        kind: 'bug',
        sortTime: report.createdAt,
        volume: 1,
        report,
      });
    }

    out.sort((a, b) => {
      if (sortMode === 'volume') {
        if (b.volume !== a.volume) return b.volume - a.volume;
        return b.sortTime - a.sortTime;
      }
      if (sortMode === 'oldest') return a.sortTime - b.sortTime;
      return b.sortTime - a.sortTime;
    });

    return out;
  }, [filteredItems, sortMode]);

  return (
    <div className="space-y-5">
      {/* Compact KPI summary strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-white/[0.08] bg-[#0F1422] px-4 py-3">
          <div className="text-[11px] font-medium text-slate-400">À traiter</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-display text-2xl font-bold text-white font-mono tabular-nums">
              {formatNumber(liveCounts.unresolved)}
            </span>
            {liveCounts.inProgress > 0 && (
              <span className="font-mono text-[11px] text-sky-300 tabular-nums">
                {liveCounts.inProgress} en cours
              </span>
            )}
          </div>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#0F1422] px-4 py-3">
          <div className="text-[11px] font-medium text-slate-400">Questions signalées</div>
          <div className="mt-1 font-display text-2xl font-bold text-amber-300 font-mono tabular-nums">
            {formatNumber(liveCounts.openQuestions)}
          </div>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#0F1422] px-4 py-3">
          <div className="text-[11px] font-medium text-slate-400">Bugs site ouverts</div>
          <div className="mt-1 font-display text-2xl font-bold text-rose-300 font-mono tabular-nums">
            {formatNumber(liveCounts.openBugs)}
          </div>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#0F1422] px-4 py-3">
          <div className="text-[11px] font-medium text-slate-400">Traités</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-display text-2xl font-bold text-emerald-300 font-mono tabular-nums">
              {formatNumber(liveCounts.resolved)}
            </span>
            {liveCounts.dismissed > 0 && (
              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                {liveCounts.dismissed} ignoré{liveCounts.dismissed > 1 ? 's' : ''}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Filters & sorting toolbar */}
      <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#0F1422] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <SegmentedControl
            name="reports-type"
            size="xs"
            value={typeFilter}
            onChange={setTypeFilter}
            options={[
              { value: 'all', label: 'Tous', count: liveCounts.total },
              { value: 'question', label: 'Questions', count: liveCounts.openQuestions },
              { value: 'bug', label: 'Bugs site', count: liveCounts.openBugs },
            ]}
          />

          <div className="flex flex-wrap items-center gap-2">
            <SegmentedControl
              name="reports-status"
              size="xs"
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: 'unresolved', label: 'À traiter', count: liveCounts.unresolved },
                { value: 'resolved', label: 'Résolus' },
                { value: 'dismissed', label: 'Ignorés' },
                { value: 'all', label: 'Tous' },
              ]}
            />

            <button
              type="button"
              onClick={() => void loadReports()}
              title="Actualiser"
              aria-label="Actualiser les signalements"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-[#090C15] text-slate-400 transition-colors hover:border-white/[0.18] hover:text-white cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-white/[0.06] pt-3">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher (ID, question, commentaire, pseudo, réf.)…"
              className="w-full rounded-lg border border-white/[0.08] bg-[#090C15] py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-slate-600 focus:border-white/[0.18] focus:outline-none"
            />
          </div>

          <select
            value={reasonFilter}
            onChange={(e) => setReasonFilter(e.target.value)}
            aria-label="Filtrer par motif"
            className="rounded-lg border border-white/[0.08] bg-[#090C15] px-2.5 py-1.5 text-xs text-slate-200 focus:border-white/[0.18] focus:outline-none"
          >
            <option value="">Tous les motifs</option>
            {reasonFilterOptions.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>

          <select
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as SortMode)}
            aria-label="Trier les signalements"
            className="rounded-lg border border-white/[0.08] bg-[#090C15] px-2.5 py-1.5 text-xs text-slate-200 focus:border-white/[0.18] focus:outline-none"
          >
            <option value="volume">Tri : Plus signalées</option>
            <option value="newest">Tri : Plus récents</option>
            <option value="oldest">Tri : Plus anciens</option>
          </select>
        </div>
      </div>

      {/* Reports list */}
      {loading && !data ? (
        <div className="rounded-xl border border-white/[0.08] bg-[#0F1422] px-6 py-12 text-center text-xs text-slate-500">
          Chargement des signalements…
        </div>
      ) : entries.length === 0 ? (
        <div className="rounded-xl border border-white/[0.08] bg-[#0F1422] px-6 py-14 text-center">
          <AlertCircle className="mx-auto h-6 w-6 text-slate-600" />
          <p className="mt-2.5 font-display text-sm font-semibold text-slate-200">
            Aucun signalement à afficher
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {statusFilter === 'unresolved'
              ? 'Tout est traité pour ce filtre.'
              : 'Essayez d’élargir vos filtres de recherche.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <AnimatePresence initial={false}>
            {entries.map((entry) => {
              if (entry.kind === 'question-group') {
                const { group } = entry;
                const expanded =
                  expandedKeys.has(group.key) || group.reports.length === 1;
                const isBusy = busyKeys.has(group.key);

                return (
                  <motion.article
                    key={group.key}
                    layout
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                    className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#0F1422]"
                  >
                    {/* Header row */}
                    <div className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-400">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-amber-300">
                            <Flag className="h-3 w-3 shrink-0" />
                            <span>Question</span>
                          </span>
                          <span aria-hidden="true" className="text-slate-600">·</span>
                          <span className="font-mono font-bold text-slate-200 tabular-nums">
                            {group.questionShortId ?? group.questionId}
                          </span>
                          {group.questionCategory && (
                            <>
                              <span aria-hidden="true" className="text-slate-600">·</span>
                              <span>{group.questionCategory}</span>
                            </>
                          )}
                          {group.questionDifficulty && (
                            <>
                              <span aria-hidden="true" className="text-slate-600">·</span>
                              <span className="capitalize">{group.questionDifficulty}</span>
                            </>
                          )}
                          <span aria-hidden="true" className="text-slate-600">·</span>
                          <span className="inline-flex items-center gap-1.5">
                            <span className={`h-1.5 w-1.5 rounded-full ${statusDotClass(group.status)}`} />
                            <span className={statusTextClass(group.status)}>
                              {REPORT_STATUS_LABELS[group.status]}
                            </span>
                          </span>
                          <span aria-hidden="true" className="text-slate-600">·</span>
                          <span className="font-mono tabular-nums text-slate-500">
                            {formatRelativeTime(group.latestAt)}
                          </span>
                        </div>

                        <p className="font-display text-sm font-semibold leading-snug text-white">
                          {group.questionPrompt || 'Question supprimée ou introuvable'}
                        </p>

                        {group.questionExpectedAnswer && (
                          <p className="text-xs text-slate-400">
                            Réponse actuelle :{' '}
                            <span className="font-medium text-emerald-300">
                              {group.questionExpectedAnswer}
                            </span>
                          </p>
                        )}

                        {/* Merged reason summary */}
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-0.5 text-xs">
                          <span className="font-mono font-bold text-white tabular-nums">
                            {group.reports.length} signalement{group.reports.length > 1 ? 's' : ''}
                          </span>
                          <span aria-hidden="true" className="text-slate-600">·</span>
                          {group.reasonCounts.map((rc) => (
                            <span key={rc.id} className="text-slate-300">
                              {rc.label}
                              {rc.count > 1 && (
                                <span className="ml-1 font-mono text-[11px] font-bold text-amber-300 tabular-nums">
                                  ×{rc.count}
                                </span>
                              )}
                            </span>
                          ))}
                        </div>

                        {(group.suggestedCategories.length > 0 ||
                          group.suggestedDifficulties.length > 0) && (
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
                            {group.suggestedCategories.length > 0 && (
                              <span>
                                Catégorie suggérée :{' '}
                                <span className="font-medium text-sky-300">
                                  {group.suggestedCategories.join(', ')}
                                </span>
                              </span>
                            )}
                            {group.suggestedDifficulties.length > 0 && (
                              <span>
                                Difficulté suggérée :{' '}
                                <span className="font-medium capitalize text-sky-300">
                                  {group.suggestedDifficulties.join(', ')}
                                </span>
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Quick group actions */}
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            onEditQuestionById(group.questionId, group.questionShortId)
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-400/10 px-2.5 py-1.5 text-xs font-semibold text-amber-200 transition-colors hover:bg-amber-400/18 cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Éditer</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            onJumpToQuestionId(group.questionShortId ?? group.questionId)
                          }
                          title="Voir dans la banque"
                          aria-label="Voir dans la banque de questions"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-[#090C15] text-slate-400 transition-colors hover:border-white/[0.18] hover:text-white cursor-pointer"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </button>

                        {group.unresolvedCount > 0 ? (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleBulkGroupStatus(group, 'resolved')}
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/35 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-semibold text-emerald-300 transition-colors hover:bg-emerald-500/18 cursor-pointer disabled:opacity-50"
                            >
                              <CheckCheck className="h-3.5 w-3.5" />
                              <span>{group.reports.length > 1 ? 'Tout résoudre' : 'Résolu'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleBulkGroupStatus(group, 'dismissed')}
                              title="Ignorer"
                              aria-label="Ignorer les signalements de cette question"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-[#090C15] text-slate-400 transition-colors hover:border-white/[0.18] hover:text-slate-200 cursor-pointer disabled:opacity-50"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleBulkGroupStatus(group, 'open')}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/[0.10] bg-[#090C15] px-2.5 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-white/[0.20] hover:text-white cursor-pointer disabled:opacity-50"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>Rouvrir</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Expand toggle when multiple reports */}
                    {group.reports.length > 1 && (
                      <button
                        type="button"
                        onClick={() => toggleExpand(group.key)}
                        className="flex w-full items-center justify-between border-t border-white/[0.06] bg-[#0B0F1B] px-4 py-2 text-[11px] font-medium text-slate-400 transition-colors hover:text-slate-200 cursor-pointer"
                      >
                        <span>
                          {expanded
                            ? 'Masquer le détail des signalements'
                            : `Afficher les ${group.reports.length} signalements`}
                        </span>
                        <ChevronDown
                          className={`h-3.5 w-3.5 transition-transform duration-150 ${
                            expanded ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                    )}

                    {/* Individual reports inside group */}
                    <AnimatePresence initial={false}>
                      {expanded && (
                        <motion.ul
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                          className="divide-y divide-white/[0.06] overflow-hidden border-t border-white/[0.06] bg-[#090C15]/70"
                        >
                          {group.reports.map((report) => {
                            const rBusy = busyKeys.has(report.id);
                            const isEditingNote = editingNoteId === report.id;
                            return (
                              <li key={report.id} className="space-y-2 px-4 py-3 text-xs">
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                  <div className="min-w-0 flex-1 space-y-1">
                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                                      <span className="font-mono font-semibold text-slate-300 tabular-nums">
                                        {report.refCode}
                                      </span>
                                      <span aria-hidden="true">·</span>
                                      <span>
                                        {report.reasons
                                          .map((id) => getReasonLabel('question', id))
                                          .join(', ')}
                                      </span>
                                      {report.reporterNickname && (
                                        <>
                                          <span aria-hidden="true">·</span>
                                          <span className="text-slate-300">
                                            {report.reporterNickname}
                                          </span>
                                        </>
                                      )}
                                      {report.roomCode && (
                                        <>
                                          <span aria-hidden="true">·</span>
                                          <span className="font-mono tabular-nums">
                                            Salon {report.roomCode}
                                          </span>
                                        </>
                                      )}
                                      <span aria-hidden="true">·</span>
                                      <span className="font-mono tabular-nums">
                                        {formatRelativeTime(report.createdAt)}
                                      </span>
                                    </div>

                                    {report.message && (
                                      <p className="leading-relaxed text-slate-200">
                                        {report.message}
                                      </p>
                                    )}

                                    {report.adminNote && !isEditingNote && (
                                      <p className="text-[11px] text-sky-300/90">
                                        Note admin : {report.adminNote}
                                      </p>
                                    )}
                                  </div>

                                  <div className="flex shrink-0 items-center gap-1">
                                    {report.status === 'open' && (
                                      <button
                                        type="button"
                                        disabled={rBusy}
                                        onClick={() =>
                                          void handleUpdateStatus(report.id, 'in_progress')
                                        }
                                        title="Marquer en cours"
                                        className="rounded-md border border-white/[0.08] p-1 text-slate-400 transition-colors hover:border-sky-400/40 hover:text-sky-300 cursor-pointer disabled:opacity-50"
                                      >
                                        <Clock className="h-3.5 w-3.5" />
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (isEditingNote) {
                                          setEditingNoteId(null);
                                        } else {
                                          setEditingNoteId(report.id);
                                          setNoteDraft(report.adminNote ?? '');
                                        }
                                      }}
                                      className="rounded-md border border-white/[0.08] px-2 py-1 text-[11px] text-slate-400 transition-colors hover:border-white/[0.18] hover:text-white cursor-pointer"
                                    >
                                      Note
                                    </button>
                                    <button
                                      type="button"
                                      disabled={rBusy}
                                      onClick={() => void handleDelete(report.id)}
                                      title="Supprimer ce signalement"
                                      aria-label="Supprimer ce signalement"
                                      className="rounded-md border border-white/[0.08] p-1 text-slate-500 transition-colors hover:border-rose-500/45 hover:text-rose-300 cursor-pointer disabled:opacity-50"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </div>

                                {isEditingNote && (
                                  <div className="flex items-center gap-2 pt-1">
                                    <input
                                      type="text"
                                      maxLength={400}
                                      value={noteDraft}
                                      onChange={(e) => setNoteDraft(e.target.value)}
                                      placeholder="Note interne pour l’équipe…"
                                      className="flex-1 rounded-lg border border-white/[0.10] bg-[#0F1422] px-2.5 py-1.5 text-xs text-white placeholder:text-slate-600 focus:border-white/[0.22] focus:outline-none"
                                    />
                                    <button
                                      type="button"
                                      disabled={rBusy}
                                      onClick={() => void handleSaveNote(report.id)}
                                      className="rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-300 cursor-pointer disabled:opacity-50"
                                    >
                                      OK
                                    </button>
                                  </div>
                                )}
                              </li>
                            );
                          })}
                        </motion.ul>
                      )}
                    </AnimatePresence>
                  </motion.article>
                );
              }

              // Site Bug report card
              const { report } = entry;
              const isBusy = busyKeys.has(report.id);
              const isEditingNote = editingNoteId === report.id;

              return (
                <motion.article
                  key={report.id}
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                  className="rounded-xl border border-white/[0.08] bg-[#0F1422] px-4 py-3.5"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-400">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-rose-300">
                          <Bug className="h-3 w-3 shrink-0" />
                          <span>Bug site</span>
                        </span>
                        <span aria-hidden="true" className="text-slate-600">·</span>
                        <span className="font-mono font-bold text-slate-200 tabular-nums">
                          {report.refCode}
                        </span>
                        <span aria-hidden="true" className="text-slate-600">·</span>
                        <span className="text-slate-200">
                          {report.reasons.map((id) => getReasonLabel('bug', id)).join(', ')}
                        </span>
                        <span aria-hidden="true" className="text-slate-600">·</span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className={`h-1.5 w-1.5 rounded-full ${statusDotClass(report.status)}`} />
                          <span className={statusTextClass(report.status)}>
                            {REPORT_STATUS_LABELS[report.status]}
                          </span>
                        </span>
                        <span aria-hidden="true" className="text-slate-600">·</span>
                        <span className="font-mono tabular-nums text-slate-500">
                          {formatRelativeTime(report.createdAt)}
                        </span>
                      </div>

                      <p className="whitespace-pre-wrap text-sm leading-relaxed text-white">
                        {report.message}
                      </p>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                        {report.reporterNickname && <span>{report.reporterNickname}</span>}
                        {report.pagePath && (
                          <>
                            {report.reporterNickname && <span aria-hidden="true">·</span>}
                            <span>{report.pagePath}</span>
                          </>
                        )}
                        {report.roomCode && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Salon {report.roomCode}</span>
                          </>
                        )}
                        {report.viewport && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{report.viewport}</span>
                          </>
                        )}
                      </div>

                      {report.adminNote && !isEditingNote && (
                        <p className="text-xs text-sky-300/90">
                          Note admin : {report.adminNote}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {(report.status === 'open' || report.status === 'in_progress') ? (
                        <>
                          {report.status === 'open' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleUpdateStatus(report.id, 'in_progress')}
                              className="inline-flex items-center gap-1 rounded-lg border border-sky-400/30 bg-sky-500/10 px-2.5 py-1.5 text-xs font-semibold text-sky-300 transition-colors hover:bg-sky-500/18 cursor-pointer disabled:opacity-50"
                            >
                              <Clock className="h-3.5 w-3.5" />
                              <span>En cours</span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleUpdateStatus(report.id, 'resolved')}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/35 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-semibold text-emerald-300 transition-colors hover:bg-emerald-500/18 cursor-pointer disabled:opacity-50"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>Résolu</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleUpdateStatus(report.id, 'dismissed')}
                            title="Ignorer"
                            aria-label="Ignorer ce bug"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-[#090C15] text-slate-400 transition-colors hover:border-white/[0.18] hover:text-slate-200 cursor-pointer disabled:opacity-50"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleUpdateStatus(report.id, 'open')}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/[0.10] bg-[#090C15] px-2.5 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-white/[0.20] hover:text-white cursor-pointer disabled:opacity-50"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>Rouvrir</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          if (isEditingNote) {
                            setEditingNoteId(null);
                          } else {
                            setEditingNoteId(report.id);
                            setNoteDraft(report.adminNote ?? '');
                          }
                        }}
                        className="rounded-lg border border-white/[0.08] bg-[#090C15] px-2.5 py-1.5 text-xs font-medium text-slate-400 transition-colors hover:border-white/[0.18] hover:text-white cursor-pointer"
                      >
                        Note
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDelete(report.id)}
                        title="Supprimer ce signalement"
                        aria-label="Supprimer ce signalement"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-[#090C15] text-slate-500 transition-colors hover:border-rose-500/45 hover:text-rose-300 cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {isEditingNote && (
                    <div className="mt-3 flex items-center gap-2 border-t border-white/[0.06] pt-3">
                      <input
                        type="text"
                        maxLength={400}
                        value={noteDraft}
                        onChange={(e) => setNoteDraft(e.target.value)}
                        placeholder="Note interne pour l’équipe…"
                        className="flex-1 rounded-lg border border-white/[0.10] bg-[#090C15] px-2.5 py-1.5 text-xs text-white placeholder:text-slate-600 focus:border-white/[0.22] focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleSaveNote(report.id)}
                        className="rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-300 cursor-pointer disabled:opacity-50"
                      >
                        OK
                      </button>
                    </div>
                  )}
                </motion.article>
              );
            })}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
