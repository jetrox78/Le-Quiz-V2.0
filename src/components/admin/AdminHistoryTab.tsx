import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Crown,
  Download,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  Trophy,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { GameHistoryRecord } from '../../shared/types.ts';
import type { AdminFetchFn, AdminHistoryAnalytics, RavusHistoryQuestion } from './types.ts';
import {
  EASE_OUT_EXPO,
  SegmentedControl,
  downloadTextFile,
  escapeCsvCell,
  formatDateTime,
  formatDuration,
  formatNumber,
  maskCode,
} from './utils.tsx';

type ModeFilter = 'all' | 'normal' | 'streamer';
type HistorySort = 'recent' | 'players' | 'duration';

const PAGE_SIZE = 20;

interface AdminHistoryTabProps {
  analytics: AdminHistoryAnalytics | null;
  refreshSignal: number;
  discreetMode: boolean;
  onJumpToQuestionId: (shortId: string) => void;
  onHistoryMutated: () => void;
  adminFetch: AdminFetchFn;
  pushToast: (kind: 'success' | 'error' | 'info' | 'ravus', message: string) => void;
}

export function AdminHistoryTab({
  analytics,
  refreshSignal,
  discreetMode,
  onJumpToQuestionId,
  onHistoryMutated,
  adminFetch,
  pushToast,
}: AdminHistoryTabProps) {
  const [records, setRecords] = useState<GameHistoryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [mode, setMode] = useState<ModeFilter>('all');
  const [sort, setSort] = useState<HistorySort>('recent');
  const [onlyAutoRavus, setOnlyAutoRavus] = useState(false);
  const [showTestGames, setShowTestGames] = useState(false);
  const [page, setPage] = useState(1);

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<{
    id: string;
    kind: 'delete' | 'revert';
  } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [ravusDetails, setRavusDetails] = useState<
    Record<string, { loading: boolean; items: RavusHistoryQuestion[] | null }>
  >({});

  const loadHistory = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      const res = await adminFetch<{ items: GameHistoryRecord[] }>('/api/admin/history', {
        signal,
      });
      if (signal?.aborted) return;
      setLoading(false);
      if (res.ok) {
        setRecords(res.data.items);
      } else if (res.status !== 0) {
        pushToast('error', res.error);
      }
    },
    [adminFetch, pushToast],
  );

  useEffect(() => {
    const ctrl = new AbortController();
    void loadHistory(ctrl.signal);
    return () => ctrl.abort();
  }, [refreshSignal, loadHistory]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = records.filter((g) => {
      if (!showTestGames && g.isTestGame) return false;
      if (mode !== 'all' && g.mode !== mode) return false;
      if (onlyAutoRavus && (!g.autoRavusQuestionIds || g.autoRavusQuestionIds.length === 0)) {
        return false;
      }
      if (!q) return true;
      const hay = [
        g.roomCode,
        g.streamerChannel ?? '',
        ...g.players.slice(0, 10).map((p) => p.nickname),
        ...g.categories,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });

    if (sort === 'players') {
      list.sort((a, b) => b.totalParticipants - a.totalParticipants || b.endedAt - a.endedAt);
    } else if (sort === 'duration') {
      list.sort(
        (a, b) => b.endedAt - b.startedAt - (a.endedAt - a.startedAt) || b.endedAt - a.endedAt,
      );
    } else {
      list.sort((a, b) => b.endedAt - a.endedAt);
    }
    return list;
  }, [records, search, mode, sort, onlyAutoRavus, showTestGames]);

  useEffect(() => {
    setPage(1);
  }, [search, mode, sort, onlyAutoRavus, showTestGames]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const realCount = useMemo(() => records.filter((r) => !r.isTestGame).length, [records]);
  const totalParticipants = useMemo(
    () =>
      analytics?.totalParticipants ??
      records.filter((r) => !r.isTestGame).reduce((acc, r) => acc + r.totalParticipants, 0),
    [analytics, records],
  );
  const avgParticipants =
    analytics?.avgParticipants ?? (realCount > 0 ? Math.round(totalParticipants / realCount) : 0);
  const maxParticipants =
    analytics?.maxParticipants ??
    records.filter((r) => !r.isTestGame).reduce((m, r) => Math.max(m, r.totalParticipants), 0);
  const activeAutoRavusCount =
    analytics?.activeAutoRavusQuestions ??
    records.reduce(
      (acc, r) =>
        acc + (r.autoRavusQuestionIds && !r.autoRavusRevertedAt ? r.autoRavusQuestionIds.length : 0),
      0,
    );

  const handleLoadRavusQuestions = async (recordId: string) => {
    if (ravusDetails[recordId]?.items) return;
    setRavusDetails((prev) => ({ ...prev, [recordId]: { loading: true, items: null } }));
    const res = await adminFetch<{ items: RavusHistoryQuestion[] }>(
      `/api/admin/history/${encodeURIComponent(recordId)}/ravus-questions`,
    );
    if (res.ok) {
      setRavusDetails((prev) => ({ ...prev, [recordId]: { loading: false, items: res.data.items } }));
    } else {
      setRavusDetails((prev) => {
        const next = { ...prev };
        delete next[recordId];
        return next;
      });
      pushToast('error', res.error);
    }
  };

  const handleRevertRavus = async (record: GameHistoryRecord) => {
    setBusyId(record.id);
    const res = await adminFetch<{
      ok: true;
      revertedCount: number;
      revertedAt: number;
      alreadyReverted?: boolean;
    }>(`/api/admin/history/${encodeURIComponent(record.id)}/revert-ravus`, {
      method: 'POST',
    });
    setBusyId(null);
    setPendingConfirm(null);
    if (res.ok) {
      setRecords((prev) =>
        prev.map((item) =>
          item.id === record.id ? { ...item, autoRavusRevertedAt: res.data.revertedAt } : item,
        ),
      );
      setRavusDetails((prev) => {
        const next = { ...prev };
        delete next[record.id];
        return next;
      });
      pushToast(
        'ravus',
        res.data.alreadyReverted
          ? 'Ces ajouts Mode Ravus avaient déjà été annulés.'
          : `${res.data.revertedCount} question(s) retirée(s) du Mode Ravus.`,
      );
      onHistoryMutated();
    } else {
      pushToast('error', res.error);
    }
  };

  const handleDelete = async (record: GameHistoryRecord) => {
    setBusyId(record.id);
    const res = await adminFetch<{ ok: true }>(
      `/api/admin/history/${encodeURIComponent(record.id)}`,
      { method: 'DELETE' },
    );
    setBusyId(null);
    setPendingConfirm(null);
    if (res.ok) {
      setRecords((prev) => prev.filter((item) => item.id !== record.id));
      if (expandedId === record.id) setExpandedId(null);
      pushToast('info', 'Partie supprimée de l’historique.');
      onHistoryMutated();
    } else {
      pushToast('error', res.error);
    }
  };

  const handleExportCsv = () => {
    if (filtered.length === 0) return;
    const headers = [
      'Date',
      'Salon',
      'Mode',
      'Chaîne',
      'Joueurs',
      'Questions jouées',
      'Questions prévues',
      'Durée (s)',
      'Gagnant',
      'Score gagnant',
      'Auto-Ravus',
      'Auto-Ravus annulé',
    ];
    const rows = filtered.map((g) => {
      const winner = g.players[0];
      const durSec = Math.max(0, Math.round((g.endedAt - g.startedAt) / 1000));
      return [
        new Date(g.endedAt).toISOString(),
        g.roomCode,
        g.mode,
        g.streamerChannel ?? '',
        g.totalParticipants,
        g.playedQuestionsCount,
        g.questionCount,
        durSec,
        winner?.nickname ?? '',
        winner?.score ?? '',
        g.autoRavusQuestionIds?.length ?? 0,
        g.autoRavusRevertedAt ? 'oui' : 'non',
      ]
        .map(escapeCsvCell)
        .join(',');
    });
    const csv = `\uFEFF${headers.map(escapeCsvCell).join(',')}\n${rows.join('\n')}`;
    downloadTextFile('lequiz-historique.csv', csv, 'text/csv;charset=utf-8');
    pushToast('info', `${filtered.length} partie(s) exportée(s) en CSV.`);
  };

  return (
    <div className="space-y-4">
      {/* Summary Strip */}
      <section className="grid grid-cols-2 divide-x divide-y divide-white/[0.08] overflow-hidden rounded-xl border border-white/[0.08] bg-[#0F1422] sm:grid-cols-5 sm:divide-y-0">
        <div className="px-4 py-3">
          <div className="text-[11px] text-slate-500">Parties réelles</div>
          <div className="mt-0.5 font-mono text-base font-bold text-white tabular-nums">
            {formatNumber(realCount)}
          </div>
        </div>
        <div className="px-4 py-3">
          <div className="text-[11px] text-slate-500">Participations</div>
          <div className="mt-0.5 font-mono text-base font-bold text-white tabular-nums">
            {formatNumber(totalParticipants)}
          </div>
        </div>
        <div className="px-4 py-3">
          <div className="text-[11px] text-slate-500">Moyenne / partie</div>
          <div className="mt-0.5 font-mono text-base font-bold text-slate-200 tabular-nums">
            {formatNumber(avgParticipants)} j.
          </div>
        </div>
        <div className="px-4 py-3">
          <div className="text-[11px] text-slate-500">Record salon</div>
          <div className="mt-0.5 font-mono text-base font-bold text-amber-400 tabular-nums">
            {maxParticipants > 0 ? `${formatNumber(maxParticipants)} j.` : '—'}
          </div>
        </div>
        <div className="col-span-2 px-4 py-3 sm:col-span-1">
          <div className="text-[11px] text-slate-500">Auto-Ravus actif</div>
          <div className="mt-0.5 font-mono text-base font-bold text-[#A970FF] tabular-nums">
            {formatNumber(activeAutoRavusCount)} Q.
          </div>
        </div>
      </section>

      {/* Filters Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Code, chaîne, joueur…"
              className="w-44 rounded-lg border border-white/[0.08] bg-[#0B0F1A] py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-slate-600 focus:border-white/[0.18] focus:outline-none sm:w-52"
            />
          </div>

          <SegmentedControl<ModeFilter>
            name="history-mode"
            size="xs"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'all', label: 'Toutes' },
              { value: 'normal', label: 'Normales' },
              { value: 'streamer', label: 'Streamer' },
            ]}
          />

          <SegmentedControl<HistorySort>
            name="history-sort"
            size="xs"
            value={sort}
            onChange={setSort}
            options={[
              { value: 'recent', label: 'Récentes' },
              { value: 'players', label: 'Joueurs' },
              { value: 'duration', label: 'Durée' },
            ]}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#0B0F1A] px-2.5 py-1.5 text-slate-300 cursor-pointer hover:border-[#A970FF]/35">
            <input
              type="checkbox"
              checked={onlyAutoRavus}
              onChange={(e) => setOnlyAutoRavus(e.target.checked)}
              className="accent-[#772CE8]"
            />
            <Zap className="h-3 w-3 text-[#A970FF]" />
            Auto-Ravus
          </label>
          <label className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#0B0F1A] px-2.5 py-1.5 text-slate-300 cursor-pointer hover:border-white/[0.16]">
            <input
              type="checkbox"
              checked={showTestGames}
              onChange={(e) => setShowTestGames(e.target.checked)}
              className="accent-amber-400"
            />
            Parties test
          </label>
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#0F1422] px-3 py-1.5 font-medium text-slate-200 hover:border-white/[0.16] disabled:opacity-40 whitespace-nowrap cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Exporter CSV
          </button>
          <button
            type="button"
            onClick={() => void loadHistory()}
            className="rounded-lg border border-white/[0.08] bg-[#0F1422] p-1.5 text-slate-300 hover:border-white/[0.16] hover:text-white cursor-pointer"
            title="Actualiser"
            aria-label="Actualiser l’historique"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Records List */}
      <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#0F1422]">
        {loading && records.length === 0 ? (
          <div className="divide-y divide-white/[0.05]">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="space-y-2 px-5 py-4">
                <div className="h-4 w-1/2 animate-pulse rounded bg-white/[0.06]" />
                <div className="h-3 w-1/3 animate-pulse rounded bg-white/[0.04]" />
              </div>
            ))}
          </div>
        ) : pageItems.length === 0 ? (
          <p className="px-6 py-12 text-center text-sm text-slate-500">
            Aucune partie ne correspond à ces filtres.
          </p>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {pageItems.map((record) => {
              const isExpanded = expandedId === record.id;
              const autoCount = record.autoRavusQuestionIds?.length ?? 0;
              const isReverted = Boolean(record.autoRavusRevertedAt);
              const winner = record.players[0];
              const durationMs = Math.max(0, record.endedAt - record.startedAt);
              const label =
                record.mode === 'streamer' && record.streamerChannel
                  ? `#${record.streamerChannel}`
                  : `Salon ${maskCode(record.roomCode, discreetMode)}`;
              const confirmingDelete =
                pendingConfirm?.id === record.id && pendingConfirm.kind === 'delete';
              const confirmingRevert =
                pendingConfirm?.id === record.id && pendingConfirm.kind === 'revert';
              const isBusy = busyId === record.id;
              const ravusState = ravusDetails[record.id];

              return (
                <div key={record.id} className="transition-colors">
                  <div className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : record.id)}
                      className="flex min-w-0 flex-1 items-start gap-3 text-left cursor-pointer"
                    >
                      <ChevronDown
                        className={`mt-1 h-4 w-4 shrink-0 text-slate-500 transition-transform ${
                          isExpanded ? 'rotate-180 text-white' : ''
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                          <span className="font-mono font-semibold text-white">{label}</span>
                          {record.mode === 'streamer' && (
                            <span className="text-xs text-[#A970FF]">· Streamer</span>
                          )}
                          {record.isTestGame && (
                            <span className="text-xs text-slate-500">· Test</span>
                          )}
                          {autoCount > 0 && (
                            <span
                              className={`text-xs font-medium ${
                                isReverted ? 'text-slate-500 line-through' : 'text-[#A970FF]'
                              }`}
                            >
                              ·{' '}
                              {isReverted
                                ? 'Ajouts Ravus annulés'
                                : `+${autoCount} Mode Ravus`}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {formatDateTime(record.endedAt)} ·{' '}
                          <span className="font-mono text-slate-300 tabular-nums">
                            {formatNumber(record.totalParticipants)}
                          </span>{' '}
                          joueur{record.totalParticipants > 1 ? 's' : ''} ·{' '}
                          {record.playedQuestionsCount}/{record.questionCount} Q. ·{' '}
                          {formatDuration(durationMs)}
                          {winner && (
                            <span className="text-slate-300">
                              {' '}
                              · <Trophy className="inline h-3 w-3 text-amber-400" />{' '}
                              {winner.nickname} ({formatNumber(winner.score)})
                            </span>
                          )}
                        </p>
                      </div>
                    </button>

                    <div className="flex flex-wrap items-center justify-end gap-1.5 pl-7 text-xs sm:pl-0 shrink-0">
                      {autoCount > 0 && !isReverted &&
                        (confirmingRevert ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleRevertRavus(record)}
                              className="inline-flex items-center gap-1 rounded-md bg-[#772CE8] px-2.5 py-1 font-semibold text-white hover:bg-[#8B46F2] disabled:opacity-50 cursor-pointer"
                            >
                              {isBusy && <Loader2 className="h-3 w-3 animate-spin" />}
                              Retirer {autoCount} Q.
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingConfirm(null)}
                              className="rounded-md px-1.5 py-1 text-slate-400 hover:text-white cursor-pointer"
                            >
                              Annuler
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setPendingConfirm({ id: record.id, kind: 'revert' })}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#A970FF]/30 bg-[#772CE8]/10 px-2.5 py-1 font-medium text-[#D6BCFA] transition-colors hover:bg-[#772CE8]/20 whitespace-nowrap cursor-pointer"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Annuler ajouts Ravus
                          </button>
                        ))}

                      {confirmingDelete ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDelete(record)}
                            className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2.5 py-1 font-semibold text-white hover:bg-rose-500 disabled:opacity-50 cursor-pointer"
                          >
                            {isBusy && <Loader2 className="h-3 w-3 animate-spin" />}
                            Supprimer
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingConfirm(null)}
                            className="rounded-md px-1.5 py-1 text-slate-400 hover:text-white cursor-pointer"
                          >
                            Non
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setPendingConfirm({ id: record.id, kind: 'delete' })}
                          className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-rose-500/10 hover:text-rose-300 cursor-pointer"
                          title="Supprimer de l’historique"
                          aria-label="Supprimer cette partie"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Expanded Detail */}
                  <AnimatePresence initial={false}>
                    {isExpanded && (
                      <motion.div
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
                        className="border-t border-white/[0.06] bg-[#0B0F1A] px-5 py-4 text-xs sm:pl-12"
                      >
                        {record.categories.length > 0 && (
                          <p className="mb-3 text-slate-400">
                            <span className="text-slate-500">Catégories : </span>
                            {record.categories.join(' · ')}
                          </p>
                        )}

                        {autoCount > 0 && (
                          <div className="mb-4 rounded-lg border border-[#A970FF]/20 bg-[#772CE8]/8 p-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 font-medium text-[#D6BCFA]">
                                <Zap className="h-3.5 w-3.5 text-[#A970FF]" />
                                {autoCount} question{autoCount > 1 ? 's' : ''} ajoutée
                                {autoCount > 1 ? 's' : ''} automatiquement au Mode Ravus
                                {isReverted && record.autoRavusRevertedAt
                                  ? ` (annulé le ${formatDateTime(record.autoRavusRevertedAt)})`
                                  : ''}
                              </span>
                              {!ravusState?.items && (
                                <button
                                  type="button"
                                  disabled={ravusState?.loading}
                                  onClick={() => void handleLoadRavusQuestions(record.id)}
                                  className="inline-flex items-center gap-1 font-medium text-amber-400 hover:underline cursor-pointer"
                                >
                                  {ravusState?.loading && (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  )}
                                  Voir les {autoCount} questions
                                </button>
                              )}
                            </div>

                            {ravusState?.items && (
                              <ul className="mt-2.5 max-h-48 divide-y divide-white/[0.06] overflow-y-auto rounded-md border border-white/[0.06] bg-[#0F1422]">
                                {ravusState.items.map((item) => (
                                  <li
                                    key={item.id}
                                    className="flex items-center justify-between gap-2 px-3 py-1.5"
                                  >
                                    <div className="min-w-0">
                                      <span
                                        className={`block truncate ${
                                          item.missing ? 'italic text-slate-500' : 'text-slate-200'
                                        }`}
                                      >
                                        {item.prompt}
                                      </span>
                                      <span className="text-[11px] text-slate-500">
                                        {item.category}
                                        {item.isRavus ? ' · Toujours Ravus' : ' · Hors Ravus'}
                                      </span>
                                    </div>
                                    {!item.missing && (
                                      <button
                                        type="button"
                                        onClick={() => onJumpToQuestionId(item.shortId)}
                                        className="shrink-0 font-mono text-[11px] text-amber-400 hover:underline cursor-pointer"
                                      >
                                        #{item.shortId}
                                      </button>
                                    )}
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        )}

                        {/* Leaderboard */}
                        <div className="overflow-hidden rounded-lg border border-white/[0.06] bg-[#0F1422]">
                          <div className="max-h-60 divide-y divide-white/[0.05] overflow-y-auto">
                            {record.players.length === 0 ? (
                              <p className="px-3 py-4 text-center text-slate-500">
                                Aucun classement enregistré.
                              </p>
                            ) : (
                              record.players.map((p, idx) => (
                                <div
                                  key={`${p.nickname}-${idx}`}
                                  className="flex items-center justify-between gap-2 px-3 py-2"
                                >
                                  <div className="flex min-w-0 items-center gap-2">
                                    <span className="w-6 text-right font-mono text-[11px] text-slate-500 tabular-nums">
                                      #{p.rank || idx + 1}
                                    </span>
                                    <span className="truncate font-medium text-slate-100">
                                      {p.nickname}
                                    </span>
                                    {p.isHost && <Crown className="h-3 w-3 text-amber-400" />}
                                    {p.isTwitchViewer && (
                                      <span className="text-[10px] text-[#A970FF]">Twitch</span>
                                    )}
                                    {p.isBot && (
                                      <span className="text-[10px] text-slate-500">Bot</span>
                                    )}
                                  </div>
                                  <span className="font-mono font-semibold text-white tabular-nums">
                                    {formatNumber(p.score)}
                                  </span>
                                </div>
                              ))
                            )}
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

        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-white/[0.08] bg-[#0B0F1A] px-4 py-2.5 text-xs">
            <span className="font-mono text-slate-500 tabular-nums">
              Page {safePage} / {totalPages} ({filtered.length} parties)
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-md border border-white/[0.08] p-1 text-slate-300 hover:border-white/[0.16] disabled:opacity-35 cursor-pointer"
                aria-label="Page précédente"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-md border border-white/[0.08] p-1 text-slate-300 hover:border-white/[0.16] disabled:opacity-35 cursor-pointer"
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
