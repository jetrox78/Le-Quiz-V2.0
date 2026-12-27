import {
  Activity,
  ArrowUpRight,
  Database,
  Dices,
  Disc3,
  Flag,
  History,
  ListChecks,
  Radio,
  RefreshCw,
  ShieldAlert,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import React, { useEffect, useMemo, useState } from 'react';
import type { AnswerMode, QuestionDifficulty } from '../../shared/types.ts';
import type {
  AdminActivityEvent,
  AdminOverviewData,
  AdminRoomsSnapshot,
  AdminTab,
} from './types.ts';
import { DIFFICULTY_LABELS, MODE_LABELS, PHASE_LABELS } from './types.ts';
import {
  AnimatedCounter,
  EASE_OUT_EXPO,
  SPRING_PLAYFUL,
  SPRING_SETTLE,
  SegmentedControl,
  formatCountdownSec,
  formatDateTime,
  formatNumber,
  formatRelativeTime,
  formatUptime,
  maskCode,
} from './utils.tsx';

interface AdminOverviewTabProps {
  overview: AdminOverviewData | null;
  overviewError?: string | null;
  roomsSnapshot: AdminRoomsSnapshot | null;
  events: AdminActivityEvent[];
  clockOffsetMs: number;
  discreetMode: boolean;
  refreshingDeezer: boolean;
  onRetryOverview?: () => void;
  onNavigate: (tab: AdminTab) => void;
  onOpenRoom: (code: string) => void;
  onFilterQuestions: (patch: {
    answerMode?: AnswerMode;
    difficulty?: QuestionDifficulty;
    ravus?: 'only';
  }) => void;
  onRefreshDeezer: () => void;
  onRollRandom: () => void;
  onOpenQuality: () => void;
}

export function AdminOverviewTab({
  overview,
  overviewError,
  roomsSnapshot,
  events,
  clockOffsetMs,
  discreetMode,
  refreshingDeezer,
  onRetryOverview,
  onNavigate,
  onOpenRoom,
  onFilterQuestions,
  onRefreshDeezer,
  onRollRandom,
  onOpenQuality,
}: AdminOverviewTabProps) {
  const [chartMetric, setChartMetric] = useState<'games' | 'players'>('games');
  const [hoveredDayIdx, setHoveredDayIdx] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const summary = roomsSnapshot?.summary ?? overview?.roomsSummary ?? {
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
  const allRooms = roomsSnapshot?.rooms ?? overview?.activeRooms ?? [];

  const liveHighlightRooms = useMemo(
    () =>
      allRooms
        .filter((r) => !r.isTestRoom && !r.isIdleEmpty)
        .slice(0, 4),
    [allRooms],
  );

  const hasTickingRoom = useMemo(
    () => liveHighlightRooms.some((r) => r.phase === 'QUESTION' || r.phase === 'COUNTDOWN'),
    [liveHighlightRooms],
  );

  useEffect(() => {
    if (!hasTickingRoom) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [hasTickingRoom]);

  const syncedNow = nowMs + clockOffsetMs;

  if (!overview) {
    if (overviewError) {
      return (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-rose-500/25 bg-[#0F1422] px-6 py-16 text-center">
          <p className="font-display text-base font-semibold text-white">
            Impossible de charger la vue d’ensemble
          </p>
          <p className="mt-1.5 max-w-md text-xs text-slate-400">{overviewError}</p>
          {onRetryOverview && (
            <button
              type="button"
              onClick={onRetryOverview}
              className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3.5 py-2 text-xs font-semibold text-[#090D16] transition-colors hover:bg-amber-300 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Réessayer
            </button>
          )}
        </div>
      );
    }
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-1 divide-y divide-white/[0.08] overflow-hidden rounded-xl border border-white/[0.08] bg-[#0F1422] sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="space-y-3 p-5">
              <div className="h-3.5 w-24 animate-pulse rounded bg-white/[0.06]" />
              <div className="h-8 w-20 animate-pulse rounded bg-white/[0.08]" />
              <div className="h-3 w-36 animate-pulse rounded bg-white/[0.04]" />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="h-72 animate-pulse rounded-xl border border-white/[0.08] bg-[#0F1422] lg:col-span-7" />
          <div className="h-72 animate-pulse rounded-xl border border-white/[0.08] bg-[#0F1422] lg:col-span-5" />
        </div>
      </div>
    );
  }

  const daily = overview.historyAnalytics.dailyActivity;
  const maxVal = Math.max(
    1,
    ...daily.map((d) => (chartMetric === 'games' ? d.games : d.players)),
  );
  const inspectedDay =
    hoveredDayIdx !== null && daily[hoveredDayIdx]
      ? daily[hoveredDayIdx]
      : daily[daily.length - 1] ?? null;
  const sumGames14 = daily.reduce((acc, d) => acc + d.games, 0);
  const sumPlayers14 = daily.reduce((acc, d) => acc + d.players, 0);

  const totalQ = Math.max(1, overview.totalQuestions);
  const modeSegments: Array<{
    mode: AnswerMode;
    count: number;
    color: string;
    dot: string;
  }> = [
    { mode: 'qcm', count: overview.qcmCount, color: 'bg-amber-400', dot: 'bg-amber-400' },
    { mode: 'free', count: overview.freeCount, color: 'bg-emerald-400', dot: 'bg-emerald-400' },
    { mode: 'order', count: overview.orderCount, color: 'bg-sky-400', dot: 'bg-sky-400' },
    { mode: 'map', count: overview.mapCount, color: 'bg-indigo-400', dot: 'bg-indigo-400' },
  ];

  const ravusPct = overview.totalQuestions > 0
    ? Math.round((overview.ravusCount / overview.totalQuestions) * 100)
    : 0;
  const topCat = overview.historyAnalytics.topPlayedCategories[0] ?? null;
  const realRecentGames = overview.recentGames.filter((g) => !g.isTestGame).slice(0, 5);
  const visibleEvents = (events.length > 0 ? events : overview.recentEvents).slice(0, 8);

  const humansSub = [
    summary.twitchViewers > 0 ? `${formatNumber(summary.twitchViewers)} Twitch` : null,
    summary.humansDisconnected > 0 ? `${summary.humansDisconnected} déco.` : null,
  ]
    .filter(Boolean)
    .join(' · ') || 'Connectés à l’instant';

  const roomsSub = [
    summary.realPlaying > 0 ? `${summary.realPlaying} en jeu` : null,
    summary.realLobby > 0 ? `${summary.realLobby} en attente` : null,
    summary.emptyIdle > 0 ? `${summary.emptyIdle} vide${summary.emptyIdle > 1 ? 's' : ''}` : null,
  ]
    .filter(Boolean)
    .join(' · ') || 'Salon TEST prêt en veille';

  const questionsSub = overview.deezer.warming
    ? `Chargement Deezer ${overview.deezer.loaded}/${overview.deezer.total}…`
    : `${formatNumber(overview.ravusCount)} Mode Ravus · ${formatNumber(overview.deezerCount)} Deezer`;

  const historySub =
    overview.historyAnalytics.realHistoryCount > 0
      ? `Moy. ${formatNumber(overview.historyAnalytics.avgParticipants)} joueurs · record ${formatNumber(overview.historyAnalytics.maxParticipants)}`
      : 'Aucune partie enregistrée';

  return (
    <div className="space-y-5">
      {/* Primary KPI Hairline Strip */}
      <section
        aria-label="Indicateurs clés"
        className="grid grid-cols-1 divide-y divide-white/[0.08] overflow-hidden rounded-xl border border-white/[0.08] bg-[#0F1422] sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x"
      >
        <button
          type="button"
          onClick={() => onNavigate('live')}
          className="group flex flex-col justify-between p-5 text-left transition-colors hover:bg-white/[0.025] sm:border-b sm:border-r sm:border-white/[0.08] lg:border-b-0 lg:border-r-0 cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-emerald-400" />
              Joueurs en ligne
            </span>
            <ArrowUpRight className="h-3.5 w-3.5 text-slate-600 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-slate-300" />
          </div>
          <div className="mt-3 font-display text-3xl font-bold tracking-tight text-white">
            <AnimatedCounter value={summary.humansConnected} />
          </div>
          <p className="mt-1.5 truncate text-xs text-slate-500">{humansSub}</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('live')}
          className="group flex flex-col justify-between p-5 text-left transition-colors hover:bg-white/[0.025] sm:border-b sm:border-white/[0.08] lg:border-b-0 cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Radio className="h-3.5 w-3.5 text-amber-400" />
              Salons actifs
            </span>
            <ArrowUpRight className="h-3.5 w-3.5 text-slate-600 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-slate-300" />
          </div>
          <div className="mt-3 font-display text-3xl font-bold tracking-tight text-white">
            <AnimatedCounter value={summary.realActive} />
          </div>
          <p className="mt-1.5 truncate text-xs text-slate-500">{roomsSub}</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('questions')}
          className="group flex flex-col justify-between p-5 text-left transition-colors hover:bg-white/[0.025] sm:border-r sm:border-white/[0.08] lg:border-r-0 cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <ListChecks className="h-3.5 w-3.5 text-sky-400" />
              Questions prêtes
            </span>
            <ArrowUpRight className="h-3.5 w-3.5 text-slate-600 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-slate-300" />
          </div>
          <div className="mt-3 font-display text-3xl font-bold tracking-tight text-white">
            <AnimatedCounter value={overview.totalQuestions} />
          </div>
          <p className="mt-1.5 truncate text-xs text-slate-500">{questionsSub}</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('history')}
          className="group flex flex-col justify-between p-5 text-left transition-colors hover:bg-white/[0.025] cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <History className="h-3.5 w-3.5 text-[#A970FF]" />
              Parties jouées
            </span>
            <ArrowUpRight className="h-3.5 w-3.5 text-slate-600 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-slate-300" />
          </div>
          <div className="mt-3 font-display text-3xl font-bold tracking-tight text-white">
            <AnimatedCounter value={overview.historyAnalytics.realHistoryCount} />
          </div>
          <p className="mt-1.5 truncate text-xs text-slate-500">{historySub}</p>
        </button>
      </section>

      {/* Actionable Open Reports Strip */}
      {(overview.openReportsCount ?? 0) > 0 && (
        <motion.button
          type="button"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: EASE_OUT_EXPO }}
          whileHover={{ x: 2 }}
          onClick={() => onNavigate('reports')}
          className="group flex w-full flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/25 bg-[#0F1422] px-5 py-3.5 text-left transition-colors hover:border-rose-400/45 hover:bg-rose-500/[0.04] cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-rose-400/25 bg-rose-500/10 text-rose-300 transition-transform group-hover:-rotate-6">
              <Flag className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white">
                <span className="font-mono tabular-nums text-rose-300">
                  {formatNumber(overview.openReportsCount ?? 0)}
                </span>{' '}
                signalement{(overview.openReportsCount ?? 0) > 1 ? 's' : ''} en attente
              </p>
              <p className="text-xs text-slate-400">
                {[
                  (overview.openQuestionReportsCount ?? 0) > 0
                    ? `${overview.openQuestionReportsCount} question${(overview.openQuestionReportsCount ?? 0) > 1 ? 's' : ''}`
                    : null,
                  (overview.openBugReportsCount ?? 0) > 0
                    ? `${overview.openBugReportsCount} bug${(overview.openBugReportsCount ?? 0) > 1 ? 's' : ''} site`
                    : null,
                ]
                  .filter(Boolean)
                  .join(' · ') || 'Cliquez pour examiner et corriger'}
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-400 group-hover:text-amber-300 whitespace-nowrap">
            Traiter maintenant
            <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </span>
        </motion.button>
      )}

      {/* En direct maintenant */}
      <section className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#0F1422]">
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <h2 className="font-display text-base font-semibold text-white">
              En direct maintenant
            </h2>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {liveHighlightRooms.length}/{summary.realActive}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('live')}
            className="inline-flex items-center gap-1 text-xs font-medium text-amber-400 transition-colors hover:text-amber-300 whitespace-nowrap cursor-pointer"
          >
            Ouvrir la régie
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {liveHighlightRooms.length === 0 ? (
          <div className="flex flex-col items-start justify-between gap-3 px-5 py-5 sm:flex-row sm:items-center">
            <p className="text-sm text-slate-400">
              Aucun salon actif avec des joueurs en ce moment.
              {summary.emptyIdle > 0 && (
                <span className="text-slate-500">
                  {' '}
                  {summary.emptyIdle} salon{summary.emptyIdle > 1 ? 's' : ''} vide
                  {summary.emptyIdle > 1 ? 's' : ''} en attente de fermeture.
                </span>
              )}
            </p>
            <button
              type="button"
              onClick={() => onOpenRoom('TEST')}
              className="rounded-lg border border-white/[0.10] bg-[#0B0F1A] px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-white/[0.18] hover:text-white whitespace-nowrap cursor-pointer"
            >
              Inspecter le salon TEST
            </button>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {liveHighlightRooms.map((room) => {
              const title =
                room.mode === 'streamer' && room.streamerChannel
                  ? `#${room.streamerChannel}`
                  : `Salon ${maskCode(room.code, discreetMode)}`;
              const isLiveQuestion = room.phase === 'QUESTION';
              const targetEnd = isLiveQuestion ? room.questionEndsAt : room.countdownEndsAt;
              const startRef = isLiveQuestion ? room.questionStartedAt : null;
              let ratio = 0;
              if (isLiveQuestion && startRef && targetEnd && targetEnd > startRef) {
                ratio = Math.max(0, Math.min(1, (targetEnd - syncedNow) / (targetEnd - startRef)));
              }
              return (
                <button
                  key={room.code}
                  type="button"
                  onClick={() => onOpenRoom(room.code)}
                  className="group relative flex w-full flex-col gap-2 px-5 py-3.5 text-left transition-colors hover:bg-white/[0.025] sm:flex-row sm:items-center sm:justify-between cursor-pointer"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <span className="font-mono text-sm font-semibold text-white">
                        {title}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                          isLiveQuestion
                            ? 'text-emerald-400'
                            : room.phase === 'REVEAL'
                              ? 'text-amber-400'
                              : 'text-slate-400'
                        }`}
                      >
                        {isLiveQuestion && (
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                        )}
                        {PHASE_LABELS[room.phase]}
                      </span>
                      {room.currentQuestion > 0 && room.phase !== 'LOBBY' && (
                        <span className="font-mono text-xs text-slate-400 tabular-nums">
                          · Q{room.currentQuestion}/{room.totalQuestions}
                        </span>
                      )}
                      {room.mode === 'streamer' && (
                        <span className="text-xs text-[#A970FF]">· Streamer</span>
                      )}
                      {room.autoRavusEligible && (
                        <span className="text-xs text-[#A970FF]">· Auto-Ravus</span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      Hôte : {room.hostName}
                      {room.currentCategory ? ` · ${room.currentCategory}` : ''}
                      {isLiveQuestion && room.eligibleAnswerers > 0
                        ? ` · ${room.answeredCount}/${room.eligibleAnswerers} réponses`
                        : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    {isLiveQuestion && targetEnd && (
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-16 overflow-hidden rounded-sm bg-white/[0.08]">
                          <motion.div
                            animate={{ scaleX: ratio }}
                            transition={{ duration: 0.45, ease: 'linear' }}
                            className={`h-full origin-left ${
                              ratio < 0.25 ? 'bg-rose-400' : 'bg-emerald-400'
                            }`}
                          />
                        </div>
                        <span className="w-8 text-right font-mono text-xs text-slate-300 tabular-nums">
                          {formatCountdownSec(targetEnd, syncedNow)}
                        </span>
                      </div>
                    )}
                    <div className="text-right font-mono text-xs tabular-nums">
                      <span className="font-semibold text-white">{room.humanConnectedCount}</span>
                      <span className="text-slate-500">
                        {' '}
                        joueur{room.humanConnectedCount > 1 ? 's' : ''}
                      </span>
                      {room.twitchViewerCountInRoom > 0 && (
                        <span className="block text-[11px] text-[#A970FF]">
                          {formatNumber(room.twitchViewerCountInRoom)} Twitch
                        </span>
                      )}
                    </div>
                    <ArrowUpRight className="h-4 w-4 text-slate-600 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-slate-200" />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Analytics + Bank Breakdown */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* 14-day Activity Chart */}
        <section className="flex flex-col justify-between rounded-xl border border-white/[0.08] bg-[#0F1422] p-5 lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                Activité sur 14 jours
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                {inspectedDay ? (
                  <>
                    <span className="text-slate-200">{inspectedDay.label}</span> ·{' '}
                    <span className="font-mono tabular-nums text-white">{inspectedDay.games}</span>{' '}
                    partie{inspectedDay.games > 1 ? 's' : ''} ·{' '}
                    <span className="font-mono tabular-nums text-white">
                      {formatNumber(inspectedDay.players)}
                    </span>{' '}
                    joueur{inspectedDay.players > 1 ? 's' : ''}
                  </>
                ) : (
                  'Parties réelles terminées'
                )}
              </p>
            </div>
            <SegmentedControl
              name="overview-chart-metric"
              size="xs"
              value={chartMetric}
              onChange={setChartMetric}
              options={[
                { value: 'games', label: 'Parties' },
                { value: 'players', label: 'Joueurs' },
              ]}
            />
          </div>

          <div className="relative mt-6 flex h-36 items-end gap-1.5 sm:gap-2" role="img" aria-label="Graphique d’activité sur 14 jours">
            {daily.map((day, idx) => {
              const raw = chartMetric === 'games' ? day.games : day.players;
              const scale = raw > 0 ? Math.max(0.08, raw / maxVal) : 0.03;
              const isHovered = hoveredDayIdx === idx;
              const active = isHovered || (hoveredDayIdx === null && idx === daily.length - 1);
              return (
                <button
                  key={day.dateKey}
                  type="button"
                  onMouseEnter={() => setHoveredDayIdx(idx)}
                  onFocus={() => setHoveredDayIdx(idx)}
                  onMouseLeave={() => setHoveredDayIdx(null)}
                  onBlur={() => setHoveredDayIdx(null)}
                  className="group relative flex h-full flex-1 flex-col items-center justify-end gap-1.5 focus:outline-none cursor-pointer"
                  aria-label={`${day.label} : ${day.games} parties, ${day.players} joueurs`}
                >
                  <AnimatePresence>
                    {isHovered && (
                      <motion.div
                        initial={{ opacity: 0, y: 4, scale: 0.94 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 2, scale: 0.95 }}
                        transition={{ duration: 0.14 }}
                        className="pointer-events-none absolute -top-9 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-md border border-white/[0.12] bg-[#080B14] px-2 py-1 font-mono text-[10px] font-semibold text-white shadow-[0_8px_20px_rgba(0,0,0,0.5)] tabular-nums"
                      >
                        {formatNumber(raw)} {chartMetric === 'games' ? 'part.' : 'j.'}
                      </motion.div>
                    )}
                  </AnimatePresence>
                  <div className="relative flex h-full w-full items-end">
                    <motion.div
                      initial={{ scaleY: 0 }}
                      animate={{ scaleY: scale }}
                      transition={
                        hoveredDayIdx === null
                          ? { ...SPRING_SETTLE, delay: idx * 0.015 }
                          : { duration: 0.25, ease: EASE_OUT_EXPO }
                      }
                      className={`h-full w-full origin-bottom rounded-t-sm transition-colors ${
                        raw === 0
                          ? 'bg-white/[0.06]'
                          : active
                            ? 'bg-amber-400'
                            : 'bg-amber-400/35 group-hover:bg-amber-400/75'
                      }`}
                    />
                  </div>
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
            <span>{daily[0]?.label ?? ''}</span>
            <span className="font-mono tabular-nums text-slate-400">
              Total : {formatNumber(sumGames14)} parties · {formatNumber(sumPlayers14)} participations
            </span>
            <span>{daily[daily.length - 1]?.label ?? ''}</span>
          </div>

          <div className="mt-5 grid grid-cols-3 divide-x divide-white/[0.06] border-t border-white/[0.06] pt-4 text-xs">
            <div className="pr-3">
              <div className="text-slate-500">Record salon</div>
              <div className="mt-0.5 font-mono text-sm font-semibold text-white tabular-nums">
                {overview.historyAnalytics.maxParticipants > 0
                  ? `${formatNumber(overview.historyAnalytics.maxParticipants)} j.`
                  : '—'}
              </div>
              {overview.historyAnalytics.maxParticipantsLabel && (
                <div className="truncate text-[11px] text-slate-500">
                  {overview.historyAnalytics.maxParticipantsLabel}
                </div>
              )}
            </div>
            <div className="px-3">
              <div className="text-slate-500">Auto-Ravus actif</div>
              <div className="mt-0.5 font-mono text-sm font-semibold text-[#A970FF] tabular-nums">
                {formatNumber(overview.historyAnalytics.activeAutoRavusQuestions)} Q.
              </div>
              <div className="truncate text-[11px] text-slate-500">
                {overview.historyAnalytics.activeAutoRavusGames} partie
                {overview.historyAnalytics.activeAutoRavusGames > 1 ? 's' : ''}
              </div>
            </div>
            <div className="pl-3">
              <div className="text-slate-500">Catégorie phare</div>
              <div className="mt-0.5 truncate text-sm font-semibold text-white">
                {topCat ? topCat.category : '—'}
              </div>
              <div className="text-[11px] text-slate-500">
                {topCat ? `${topCat.count} partie${topCat.count > 1 ? 's' : ''}` : 'En attente'}
              </div>
            </div>
          </div>
        </section>

        {/* Bank Breakdown */}
        <section className="flex flex-col justify-between rounded-xl border border-white/[0.08] bg-[#0F1422] p-5 lg:col-span-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-white">
                Répartition de la banque
              </h2>
              <span className="font-mono text-xs text-slate-400 tabular-nums">
                {overview.categories.length} catégories
              </span>
            </div>

            {/* Mode proportion bar */}
            <svg
              viewBox="0 0 100 10"
              preserveAspectRatio="none"
              className="mt-4 h-2.5 w-full overflow-hidden rounded-sm bg-white/[0.06]"
              role="img"
              aria-label="Répartition par mode de réponse"
            >
              {(() => {
                const fills: Record<AnswerMode, string> = {
                  qcm: '#FBBF24',
                  free: '#34D399',
                  order: '#38BDF8',
                  map: '#818CF8',
                };
                let cursor = 0;
                return modeSegments.map((seg) => {
                  if (seg.count === 0) return null;
                  const pct = Math.max(1.5, (seg.count / totalQ) * 100);
                  const w = Math.min(pct, 100 - cursor);
                  const x = cursor;
                  cursor += w;
                  return (
                    <rect
                      key={seg.mode}
                      x={x}
                      y={0}
                      width={w}
                      height={10}
                      fill={fills[seg.mode]}
                    >
                      <title>
                        {MODE_LABELS[seg.mode]} : {formatNumber(seg.count)}
                      </title>
                    </rect>
                  );
                });
              })()}
            </svg>

            <div className="mt-3.5 grid grid-cols-2 gap-2">
              {modeSegments.map((seg) => (
                <button
                  key={seg.mode}
                  type="button"
                  onClick={() => onFilterQuestions({ answerMode: seg.mode })}
                  className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-[#0B0F1A] px-3 py-2 text-xs transition-colors hover:border-white/[0.14] cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2 text-slate-300">
                    <span className={`h-2 w-2 rounded-[2px] ${seg.dot}`} />
                    {MODE_LABELS[seg.mode]}
                  </span>
                  <span className="font-mono font-semibold text-white tabular-nums">
                    {formatNumber(seg.count)}
                  </span>
                </button>
              ))}
            </div>

            {/* Difficulty bars */}
            <div className="mt-5 space-y-2.5 border-t border-white/[0.06] pt-4">
              <div className="text-xs font-medium text-slate-400">Par difficulté</div>
              {(['facile', 'moyen', 'difficile'] as QuestionDifficulty[]).map((diff) => {
                const count = overview.byDifficulty[diff] ?? 0;
                const ratio = count / totalQ;
                const barColor =
                  diff === 'facile'
                    ? 'bg-emerald-400/80'
                    : diff === 'moyen'
                      ? 'bg-amber-400/85'
                      : 'bg-rose-400/80';
                return (
                  <button
                    key={diff}
                    type="button"
                    onClick={() => onFilterQuestions({ difficulty: diff })}
                    className="group block w-full text-left cursor-pointer"
                  >
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="text-slate-300 group-hover:text-white">
                        {DIFFICULTY_LABELS[diff]}
                      </span>
                      <span className="font-mono text-slate-400 tabular-nums">
                        {formatNumber(count)} ({Math.round(ratio * 100)}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-sm bg-white/[0.06]">
                      <motion.div
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: Math.max(0.02, ratio) }}
                        transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
                        className={`h-full origin-left ${barColor}`}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3.5 text-xs text-slate-400">
            <button
              type="button"
              onClick={() => onFilterQuestions({ ravus: 'only' })}
              className="inline-flex items-center gap-1.5 font-medium text-[#A970FF] hover:text-[#C49BFF] cursor-pointer"
            >
              <Zap className="h-3.5 w-3.5" />
              Mode Ravus : {formatNumber(overview.ravusCount)} ({ravusPct}%)
            </button>
            <span className="font-mono text-[11px] text-slate-500 tabular-nums">
              {formatNumber(overview.mediaCount)} médias · {formatNumber(overview.withExplanationCount)} explications
            </span>
          </div>
        </section>
      </div>

      {/* Recent Games + Live Activity Feed */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#0F1422] lg:col-span-7">
          <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-3.5">
            <h2 className="font-display text-base font-semibold text-white">Dernières parties</h2>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-400 transition-colors hover:text-white cursor-pointer"
            >
              Tout voir
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
          {realRecentGames.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-slate-500">
              Aucune partie réelle enregistrée pour le moment.
            </p>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {realRecentGames.map((game) => {
                const winner = game.players[0];
                const autoCount = game.autoRavusQuestionIds?.length ?? 0;
                const label =
                  game.mode === 'streamer' && game.streamerChannel
                    ? `#${game.streamerChannel}`
                    : `Salon ${maskCode(game.roomCode, discreetMode)}`;
                return (
                  <button
                    key={game.id}
                    type="button"
                    onClick={() => onNavigate('history')}
                    className="flex w-full items-center justify-between gap-3 px-5 py-3 text-left transition-colors hover:bg-white/[0.025] cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 text-sm">
                        <span className="font-mono font-semibold text-white">{label}</span>
                        {winner && (
                          <span className="inline-flex items-center gap-1 truncate text-xs text-slate-300">
                            · <Trophy className="h-3 w-3 text-amber-400" />
                            {winner.nickname}
                          </span>
                        )}
                        {autoCount > 0 && !game.autoRavusRevertedAt && (
                          <span className="text-xs text-[#A970FF]">· +{autoCount} Ravus</span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {formatDateTime(game.endedAt)} · {game.playedQuestionsCount}/{game.questionCount} questions
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-xs text-slate-300 tabular-nums">
                      {formatNumber(game.totalParticipants)} j.
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#0F1422] lg:col-span-5">
          <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-3.5">
            <h2 className="inline-flex items-center gap-2 font-display text-base font-semibold text-white">
              <Activity className="h-4 w-4 text-slate-400" />
              Journal d’activité
            </h2>
            <span className="text-[11px] text-slate-500">Temps réel</span>
          </div>
          {visibleEvents.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-slate-500">
              Les créations de salons et actions récentes s’afficheront ici.
            </p>
          ) : (
            <ul className="divide-y divide-white/[0.05]">
              <AnimatePresence initial={false}>
                {visibleEvents.map((evt) => {
                  const dotColor =
                    evt.kind === 'room'
                      ? 'bg-sky-400'
                      : evt.kind === 'game'
                        ? 'bg-emerald-400'
                        : evt.kind === 'ravus'
                          ? 'bg-[#A970FF]'
                          : evt.kind === 'question'
                            ? 'bg-amber-400'
                            : evt.kind === 'report'
                              ? 'bg-rose-400'
                              : 'bg-slate-400';
                  const roomStillLive = evt.roomCode
                    ? allRooms.some((r) => r.code === evt.roomCode)
                    : false;
                  return (
                    <motion.li
                      key={evt.id}
                      initial={{ opacity: 0, y: -8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                      className="flex items-start justify-between gap-3 px-5 py-2.5 text-xs"
                    >
                      <div className="flex min-w-0 items-start gap-2.5">
                        <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${dotColor}`} />
                        <div className="min-w-0">
                          <span className="font-medium text-slate-200">{evt.title}</span>
                          {evt.roomCode && (
                            roomStillLive ? (
                              <button
                                type="button"
                                onClick={() => onOpenRoom(evt.roomCode!)}
                                className="ml-1.5 font-mono text-amber-400 hover:underline cursor-pointer"
                              >
                                {maskCode(evt.roomCode, discreetMode)}
                              </button>
                            ) : (
                              <span className="ml-1.5 font-mono text-slate-500">
                                {maskCode(evt.roomCode, discreetMode)}
                              </span>
                            )
                          )}
                          {evt.detail && (
                            <p className="truncate text-[11px] text-slate-500">{evt.detail}</p>
                          )}
                        </div>
                      </div>
                      <span className="shrink-0 text-[11px] text-slate-500 whitespace-nowrap">
                        {formatRelativeTime(evt.timestamp, nowMs)}
                      </span>
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </ul>
          )}
        </section>
      </div>

      {/* Quiet System & Quick Tools Strip */}
      <footer className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-[#0B0F1A] px-4 py-3 text-xs text-slate-400">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <span className="inline-flex items-center gap-1.5">
            <Database className="h-3.5 w-3.5 text-slate-500" />
            {overview.postgres.configured
              ? overview.postgres.connected
                ? 'Base PostgreSQL active'
                : 'PostgreSQL déconnectée'
              : 'Stockage mémoire locale'}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Disc3 className={`h-3.5 w-3.5 text-sky-400 ${overview.deezer.warming ? 'animate-spin' : ''}`} />
            Deezer :{' '}
            <span className="font-mono tabular-nums text-slate-200">
              {overview.deezer.loaded}/{overview.deezer.total}
            </span>
            <button
              type="button"
              disabled={refreshingDeezer || overview.deezer.warming}
              onClick={onRefreshDeezer}
              className="ml-1 inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-3 w-3 ${refreshingDeezer ? 'animate-spin' : ''}`} />
              Actualiser
            </button>
          </span>
          <span className="hidden text-slate-500 sm:inline">
            Actif depuis {formatUptime(overview.serverHealth.uptimeSec)}
            {overview.serverHealth.wsSavedPct > 0
              ? ` · Compression ${overview.serverHealth.wsSavedPct} %`
              : ''}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <motion.button
            type="button"
            whileHover="hover"
            whileTap={{ scale: 0.96 }}
            onClick={onRollRandom}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#0F1422] px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-amber-400/35 hover:text-white cursor-pointer"
          >
            <motion.span
              variants={{ hover: { rotate: 180, scale: 1.1 } }}
              transition={SPRING_PLAYFUL}
              className="inline-flex"
            >
              <Dices className="h-3.5 w-3.5 text-amber-400" />
            </motion.span>
            Tirage QA
          </motion.button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={onOpenQuality}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#0F1422] px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-emerald-400/35 hover:text-white cursor-pointer"
          >
            <ShieldAlert className="h-3.5 w-3.5 text-emerald-400" />
            Contrôle qualité
          </motion.button>
        </div>
      </footer>
    </div>
  );
}
