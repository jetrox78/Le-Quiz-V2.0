import { ArrowRight, Check, CheckCircle2, Crown, Eye, EyeOff, Flame, Lock, Radio, Search, Send, SkipForward, Timer, X, XCircle, Zap } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORY_EMOJIS, isBetaCategory, ORDER_MUSIC_CATEGORY } from '../shared/types.ts';
import type { PlayerInfo, PlayerRoundResult, RoomStatePayload } from '../shared/types.ts';
import { soundFx } from '../utils/soundFx.ts';
import { LeaderboardPanel } from './LeaderboardPanel.tsx';
import { QuestionMedia } from './QuestionMedia.tsx';

const OrderMusicStage = lazy(() =>
  import('./OrderMusicStage.tsx').then((m) => ({ default: m.OrderMusicStage })),
);
const OrderGeneralStage = lazy(() =>
  import('./OrderGeneralStage.tsx').then((m) => ({ default: m.OrderGeneralStage })),
);

interface GameViewProps {
  room: RoomStatePayload;
  currentPlayerId: string;
  myPlayer?: PlayerInfo | null;
  myRevealResult?: PlayerRoundResult | null;
  isHost: boolean;
  onSubmitAnswer: (payload: { optionIndex?: number; freeText?: string; orderedIds?: string[] }) => void;
  onUpdateDraft: (questionId: string, text: string) => void;
  onUpdateOrderDraft: (questionId: string, orderedIds: string[]) => void;
  onNextQuestion: () => void;
  onCloseQuestion: () => void;
  onSkipQuestion: () => void;
  onOverrideAnswer: (targetPlayerId: string, isCorrect: boolean) => void;
  onListRevealResults?: (params: {
    search?: string;
    offset?: number;
    limit?: number;
  }) => Promise<{ ok: boolean; results: PlayerRoundResult[]; total: number }>;
}

const OPTION_LABELS = ['A', 'B', 'C', 'D'];
const OPTION_ACCENTS = [
  'border-sky-500/35 hover:border-sky-400 hover:bg-sky-500/12',
  'border-emerald-500/35 hover:border-emerald-400 hover:bg-emerald-500/12',
  'border-amber-500/35 hover:border-amber-400 hover:bg-amber-500/12',
  'border-rose-500/35 hover:border-rose-400 hover:bg-rose-500/12',
];

function formatChrono(ms?: number): string {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return '—';
  return `${(ms / 1000).toFixed(2)}s`;
}

function getFallbackAvatarSrc(seed: string): string {
  return `/api/media/avatar/${encodeURIComponent(seed.trim().toLowerCase() || 'viewer')}.svg`;
}

export function GameView({
  room,
  currentPlayerId,
  myPlayer: myPlayerProp,
  myRevealResult: myRevealResultProp,
  isHost,
  onSubmitAnswer,
  onUpdateDraft,
  onUpdateOrderDraft,
  onNextQuestion,
  onCloseQuestion,
  onSkipQuestion,
  onOverrideAnswer,
  onListRevealResults,
}: GameViewProps) {
  const question = room.currentQuestion;
  const reveal = room.reveal;
  const me = myPlayerProp ?? room.players.find((p) => p.id === currentPlayerId) ?? null;
  const prefersReducedMotion = Boolean(useReducedMotion());

  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [freeDraft, setFreeDraft] = useState('');
  const [submittedFreeText, setSubmittedFreeText] = useState<string | null>(null);
  const [submittedOrderIds, setSubmittedOrderIds] = useState<string[] | null>(null);
  const [skipping, setSkipping] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [allRevealOpen, setAllRevealOpen] = useState(false);
  const [revealSearch, setRevealSearch] = useState('');
  const [revealExtraResults, setRevealExtraResults] = useState<PlayerRoundResult[] | null>(null);
  const [revealExtraTotal, setRevealExtraTotal] = useState<number | null>(null);
  const [loadingRevealExtra, setLoadingRevealExtra] = useState(false);
  const clockOffsetRef = useRef(0);
  const lastSecondTickRef = useRef<number | null>(null);
  const revealedQuestionIdRef = useRef<string | null>(null);

  useEffect(() => {
    clockOffsetRef.current = room.serverTime - Date.now();
  }, [room.serverTime]);

  useEffect(() => {
    if (!question) return;
    setSelectedOption(null);
    setFreeDraft('');
    setSubmittedFreeText(null);
    setSubmittedOrderIds(null);
    setSkipping(false);
    setAllRevealOpen(false);
    setRevealSearch('');
    setRevealExtraResults(null);
    setRevealExtraTotal(null);
    lastSecondTickRef.current = null;
    if (room.phase === 'QUESTION') {
      soundFx.playQuestionStart();
    }
  }, [question?.id]);

  const myRevealResult =
    myRevealResultProp ??
    reveal?.playerResults.find((r) => r.playerId === currentPlayerId) ??
    null;

  useEffect(() => {
    if (
      room.phase === 'REVEAL' &&
      reveal &&
      myRevealResult &&
      revealedQuestionIdRef.current !== reveal.questionId
    ) {
      revealedQuestionIdRef.current = reveal.questionId;
      if (myRevealResult.isCorrect) {
        soundFx.playCorrect();
      } else {
        soundFx.playWrong();
      }
    }
  }, [room.phase, reveal, myRevealResult]);

  useEffect(() => {
    const interval = setInterval(() => {
      setNowMs(Date.now() + clockOffsetRef.current);
    }, 80);
    return () => clearInterval(interval);
  }, []);

  const remainingMs = useMemo(() => {
    if (room.phase === 'QUESTION' && room.questionEndsAt) {
      return Math.max(0, room.questionEndsAt - nowMs);
    }
    if (room.phase === 'REVEAL' && reveal?.autoAdvanceAt) {
      return Math.max(0, reveal.autoAdvanceAt - nowMs);
    }
    return 0;
  }, [room.phase, room.questionEndsAt, reveal?.autoAdvanceAt, nowMs]);

  const remainingSec = Math.ceil(remainingMs / 1000);
  const totalQuestionMs =
    room.questionEndsAt && room.questionStartedAt
      ? Math.max(1000, room.questionEndsAt - room.questionStartedAt)
      : (room.settings?.timePerQuestion ?? 20) * 1000;
  const timerRatio =
    room.phase === 'QUESTION' && totalQuestionMs > 0
      ? Math.max(0, Math.min(1, remainingMs / totalQuestionMs))
      : 0;

  useEffect(() => {
    if (room.phase !== 'QUESTION' || me?.hasAnsweredCurrent) return;
    if (remainingSec > 0 && remainingSec <= 3 && lastSecondTickRef.current !== remainingSec) {
      lastSecondTickRef.current = remainingSec;
      soundFx.playTick(true);
    }
  }, [room.phase, remainingSec, me?.hasAnsweredCurrent]);

  useEffect(() => {
    if (
      room.phase !== 'QUESTION' ||
      question?.answerMode !== 'qcm' ||
      me?.hasAnsweredCurrent ||
      selectedOption !== null
    ) {
      return;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const key = e.key.toUpperCase();
      const map: Record<string, number> = { '1': 0, A: 0, '2': 1, B: 1, '3': 2, C: 2, '4': 3, D: 3 };
      const idx = map[key];
      if (idx !== undefined && question.options && idx < question.options.length) {
        setSelectedOption(idx);
        onSubmitAnswer({ optionIndex: idx });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [room.phase, question, me?.hasAnsweredCurrent, selectedOption, onSubmitAnswer]);

  if (!question) return null;

  const isStreamerMode = room.mode === 'streamer';
  const hideChoiceLive = isStreamerMode && room.settings?.hideStreamerChoice !== false;
  const hasAnswered =
    Boolean(me?.hasAnsweredCurrent) ||
    selectedOption !== null ||
    submittedFreeText !== null ||
    submittedOrderIds !== null;
  const connectedCount = room.connectedPlayersCount ?? room.players.filter((p) => p.connected).length;
  const answeredCount = room.answeredPlayersCount ?? room.players.filter((p) => p.hasAnsweredCurrent).length;
  const totalQcmVotes =
    reveal?.optionCounts?.reduce((sum, count) => sum + count, 0) ?? 0;

  useEffect(() => {
    if (
      room.phase !== 'QUESTION' ||
      question.answerMode !== 'free' ||
      hasAnswered
    ) {
      return;
    }
    if (remainingMs <= 600) {
      onUpdateDraft(question.id, freeDraft);
      return;
    }
    const timer = setTimeout(() => {
      onUpdateDraft(question.id, freeDraft);
    }, 700);
    return () => clearTimeout(timer);
  }, [room.phase, question.id, question.answerMode, hasAnswered, freeDraft, remainingMs <= 600, onUpdateDraft]);

  const handleChooseOption = (idx: number) => {
    if (room.phase !== 'QUESTION' || hasAnswered) return;
    setSelectedOption(idx);
    onSubmitAnswer({ optionIndex: idx });
  };

  const handleSubmitFree = (e: React.FormEvent) => {
    e.preventDefault();
    if (room.phase !== 'QUESTION' || hasAnswered) return;
    const trimmed = freeDraft.trim();
    if (!trimmed) return;
    setSubmittedFreeText(trimmed);
    onSubmitAnswer({ freeText: trimmed });
  };

  const handleSubmitOrder = (orderedIds: string[]) => {
    if (room.phase !== 'QUESTION' || hasAnswered) return;
    setSubmittedOrderIds(orderedIds);
    onSubmitAnswer({ orderedIds });
  };

  const handleCloseRound = () => {
    if (!isHost || room.phase !== 'QUESTION') return;
    if (question.answerMode === 'free' && !hasAnswered) {
      const trimmed = freeDraft.trim();
      if (trimmed) {
        setSubmittedFreeText(trimmed);
        onSubmitAnswer({ freeText: trimmed });
      }
    }
    onCloseQuestion();
  };

  const handleSkip = () => {
    if (!isHost || room.phase !== 'QUESTION' || skipping || room.canSkipQuestion === false) {
      return;
    }
    setSkipping(true);
    onSkipQuestion();
  };

  const fetchRevealResultsPage = async (opts: {
    search?: string;
    offset?: number;
    append?: boolean;
  }) => {
    if (!onListRevealResults) return;
    setLoadingRevealExtra(true);
    try {
      const res = await onListRevealResults({
        search: opts.search ?? revealSearch,
        offset: opts.offset ?? 0,
        limit: 50,
      });
      if (res.ok) {
        setRevealExtraResults((prev) =>
          opts.append && prev ? [...prev, ...res.results] : res.results,
        );
        setRevealExtraTotal(res.total);
        setAllRevealOpen(true);
      }
    } finally {
      setLoadingRevealExtra(false);
    }
  };

  useEffect(() => {
    if (!allRevealOpen || !isHost || room.phase !== 'REVEAL' || !onListRevealResults) return;
    const timer = setTimeout(() => {
      void fetchRevealResultsPage({ search: revealSearch, offset: 0, append: false });
    }, 220);
    return () => clearTimeout(timer);
  }, [revealSearch, allRevealOpen, reveal?.playerResults]);

  const { sortedRevealResults, speedRankMap } = useMemo(() => {
    if (!reveal) {
      return { sortedRevealResults: [], speedRankMap: new Map<string, number>() };
    }
    const compareBySpeed = (
      a: (typeof reveal.playerResults)[number],
      b: (typeof reveal.playerResults)[number],
    ) => {
      const aAnswered = typeof a.responseTimeMs === 'number';
      const bAnswered = typeof b.responseTimeMs === 'number';
      if (aAnswered !== bAnswered) return aAnswered ? -1 : 1;
      if (a.isCorrect !== b.isCorrect) return a.isCorrect ? -1 : 1;
      if (aAnswered && bAnswered && a.responseTimeMs! !== b.responseTimeMs!) {
        return a.responseTimeMs! - b.responseTimeMs!;
      }
      return b.totalScore - a.totalScore;
    };

    const baseList =
      allRevealOpen && revealExtraResults !== null ? revealExtraResults : reveal.playerResults;
    const deduped = [...baseList];
    if (
      !allRevealOpen &&
      myRevealResult &&
      !deduped.some((r) => r.playerId === currentPlayerId)
    ) {
      deduped.push(myRevealResult);
    }

    const globallyRanked = deduped.sort(compareBySpeed);
    const rankMap = new Map<string, number>();
    let speedCounter = 0;
    for (const item of globallyRanked) {
      if (typeof item.responseTimeMs === 'number') {
        speedCounter += 1;
        rankMap.set(item.playerId, speedCounter);
      }
    }

    const mine = globallyRanked.filter((r) => r.playerId === currentPlayerId);
    const others = globallyRanked.filter((r) => r.playerId !== currentPlayerId);
    return {
      sortedRevealResults: [...mine, ...others],
      speedRankMap: rankMap,
    };
  }, [reveal, myRevealResult, currentPlayerId, allRevealOpen, revealExtraResults]);

  const fastest = reveal?.fastestResponder ?? null;
  const ringCircumference = 2 * Math.PI * 18;
  const ringOffset = ringCircumference * (1 - timerRatio);

  const categoryEmoji = CATEGORY_EMOJIS[question.category];
  const difficultyMeta =
    question.difficulty === 'facile'
      ? { label: 'Facile', textClass: 'text-emerald-400' }
      : question.difficulty === 'difficile'
        ? { label: 'Difficile', textClass: 'text-rose-400' }
        : { label: 'Moyen', textClass: 'text-amber-300' };
  const isUrgent = room.phase === 'QUESTION' && remainingSec <= 5;

  return (
    <main className="relative z-10 mx-auto w-full min-w-0 max-w-6xl flex-1 px-3.5 py-4 sm:px-6 sm:py-6 lg:py-8">
      {/* Unified Question & Broadcast HUD */}
      <header
        className={`${
          isStreamerMode ? 'streamer-surface' : 'arcade-surface'
        } relative mb-4 overflow-hidden rounded-2xl sm:mb-6`}
      >
        {/* Subtle ambient top sheen matching active mode */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px opacity-75"
          style={{
            background: isStreamerMode
              ? 'linear-gradient(90deg, transparent 0%, rgba(169,112,255,0.65) 50%, transparent 100%)'
              : 'linear-gradient(90deg, transparent 0%, rgba(251,191,36,0.5) 50%, transparent 100%)',
          }}
        />

        {/* Streamer Mode Broadcast Bar (Clean hairline tier, no thick left bar or nested pills) */}
        {isStreamerMode && (
          <div className="flex flex-col gap-2.5 border-b border-white/[0.07] bg-white/[0.02] px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
              <span className="inline-flex items-center gap-1.5 font-mono font-bold text-[#C49BFF]">
                <Radio className="h-3.5 w-3.5 shrink-0 text-[#A970FF]" />
                <span>#{room.streamerChannel}</span>
              </span>

              {room.isTwitchTestSim && (
                <>
                  <span aria-hidden="true" className="text-white/20">·</span>
                  <span className="font-mono font-semibold text-emerald-400">
                    Chat test (100 bots)
                  </span>
                </>
              )}

              <span aria-hidden="true" className="text-white/20">·</span>
              <span className="inline-flex items-center gap-1 text-[#ADADB8]">
                {hideChoiceLive ? (
                  <>
                    <EyeOff className="h-3.5 w-3.5 shrink-0 text-[#A970FF]" />
                    <span>Choix masqué</span>
                  </>
                ) : (
                  <>
                    <Eye className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    <span>Choix visible</span>
                  </>
                )}
              </span>

              <span aria-hidden="true" className="hidden text-white/20 sm:inline">·</span>
              <span className="w-full text-[#EAE8F4] sm:w-auto">
                {room.phase === 'REVEAL' ? (
                  'Manche terminée · Révélation des résultats'
                ) : question.answerMode === 'qcm' ? (
                  <>
                    Chat Twitch : répondez avec{' '}
                    <strong className="font-mono font-bold text-[#C49BFF]">A, B, C ou D</strong>
                  </>
                ) : question.answerMode === 'order' ? (
                  <>
                    Chat Twitch : envoyez les {question.orderItems?.length ?? 5} numéros violets dans l’ordre (ex :{' '}
                    <strong className="font-mono font-bold text-[#C49BFF]">31524</strong>,{' '}
                    <strong className="font-mono font-bold text-[#C49BFF]">3 1 5 2 4</strong> ou{' '}
                    <strong className="font-mono font-bold text-[#C49BFF]">3, 1, 5, 2, 4</strong>)
                  </>
                ) : (
                  'Chat Twitch : écrivez votre réponse directement dans le chat'
                )}
              </span>
            </div>

            <div className="flex shrink-0 items-center justify-between gap-3 sm:justify-end">
              <div className="flex items-center gap-1.5 font-mono text-xs tabular-nums text-[#D8D6E8]">
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span
                    key={answeredCount}
                    initial={prefersReducedMotion ? false : { y: -8, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={prefersReducedMotion ? undefined : { y: 8, opacity: 0 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                    className="inline-block font-extrabold text-white"
                  >
                    {answeredCount}
                  </motion.span>
                </AnimatePresence>
                <span className="text-[#ADADB8]">
                  réponse{answeredCount > 1 ? 's' : ''}
                </span>
              </div>

              {isHost && room.phase === 'QUESTION' && (
                <button
                  type="button"
                  onClick={handleCloseRound}
                  className="streamer-btn-secondary inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Lock className="h-3 w-3 text-[#C49BFF]" />
                  <span>Clôturer la manche</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Main Question Metadata + Actions + Circular Countdown */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:flex-nowrap sm:gap-4 sm:px-5 sm:py-3.5">
          {/* Left: Animated Question Index & Clean Unboxed Category Metadata */}
          <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
            <div
              className={`flex shrink-0 items-baseline gap-1 font-mono tabular-nums ${
                isStreamerMode ? 'text-[#C49BFF]' : 'text-amber-400'
              }`}
            >
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mr-0.5 hidden sm:inline">
                Question
              </span>
              <span className="text-xs font-bold sm:hidden">Q</span>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={room.currentQuestionIndex}
                  initial={prefersReducedMotion ? false : { y: -10, opacity: 0, scale: 0.9 }}
                  animate={{ y: 0, opacity: 1, scale: 1 }}
                  exit={prefersReducedMotion ? undefined : { y: 10, opacity: 0, scale: 0.9 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  className="inline-block font-display text-lg font-extrabold leading-none text-white sm:text-xl"
                >
                  {room.currentQuestionIndex + 1}
                </motion.span>
              </AnimatePresence>
              <span className="text-xs font-semibold text-slate-400">
                /{room.totalQuestions}
              </span>
            </div>

            <span aria-hidden="true" className="h-5 w-px shrink-0 bg-white/10" />

            <motion.div
              key={question.id}
              initial={prefersReducedMotion ? false : { opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-xs sm:text-sm"
            >
              <span className="inline-flex min-w-0 items-center gap-1.5 font-display font-bold text-white">
                {categoryEmoji && (
                  <span aria-hidden="true" className="text-sm sm:text-base leading-none">
                    {categoryEmoji}
                  </span>
                )}
                <span className="truncate">
                  {question.category === 'Blindtest V2 (Bêta)'
                    ? 'Blindtest V2'
                    : question.category === ORDER_MUSIC_CATEGORY
                      ? "Range dans l'ordre (Musique)"
                      : question.category}
                </span>
                {isBetaCategory(question.category) && (
                  <span className="shrink-0 rounded-md border border-sky-400/40 bg-sky-400/15 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-sky-300">
                    Bêta
                  </span>
                )}
              </span>

              <span aria-hidden="true" className="hidden text-white/20 sm:inline">·</span>
              <span className="hidden truncate text-slate-400 sm:inline">
                {question.orderGenreLabel || question.theme}
              </span>

              {question.difficulty && (
                <>
                  <span aria-hidden="true" className="text-white/20">·</span>
                  <span className={`shrink-0 font-semibold ${difficultyMeta.textClass}`}>
                    {difficultyMeta.label}
                  </span>
                </>
              )}

              <span aria-hidden="true" className="hidden text-white/20 md:inline">·</span>
              <span className="hidden shrink-0 text-slate-400 md:inline">
                {question.answerMode === 'qcm'
                  ? 'QCM'
                  : question.answerMode === 'order'
                    ? 'Classement'
                    : 'Réponse libre'}
              </span>
            </motion.div>
          </div>

          {/* Right: Live Response Counter (Normal Mode), Skip Button & Animated Timer */}
          <div className="flex shrink-0 items-center gap-2.5 sm:gap-3.5">
            {!isStreamerMode && (
              <div className="flex items-center gap-1 font-mono text-xs tabular-nums text-slate-300">
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span
                    key={answeredCount}
                    initial={prefersReducedMotion ? false : { y: -7, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={prefersReducedMotion ? undefined : { y: 7, opacity: 0 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                    className="inline-block font-bold text-white"
                  >
                    {answeredCount}
                  </motion.span>
                </AnimatePresence>
                <span className="text-slate-500">/</span>
                <span>{connectedCount}</span>
                <span className="hidden text-slate-400 sm:inline">
                  réponse{answeredCount > 1 ? 's' : ''}
                </span>
              </div>
            )}

            {isHost && room.phase === 'QUESTION' && (
              <button
                type="button"
                disabled={skipping || room.canSkipQuestion === false}
                onClick={handleSkip}
                aria-label="Passer cette question"
                title={
                  room.canSkipQuestion === false
                    ? 'Aucune autre question disponible pour remplacer celle-ci'
                    : 'Passer cette question et en piocher une autre'
                }
                className="group inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-2.5 text-xs font-medium text-slate-300 transition-colors hover:border-white/25 hover:bg-white/[0.09] hover:text-white disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer sm:px-3"
              >
                <SkipForward className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5" />
                <span className="hidden sm:inline">Passer</span>
              </button>
            )}

            {room.phase === 'QUESTION' && (
              <motion.div
                animate={
                  isUrgent && !prefersReducedMotion
                    ? { scale: [1, 1.05, 1] }
                    : { scale: 1 }
                }
                transition={
                  isUrgent && !prefersReducedMotion
                    ? { duration: 0.75, repeat: Infinity, ease: 'easeInOut' }
                    : { duration: 0.15 }
                }
                className="flex items-center gap-2 pl-0.5"
              >
                <svg className="h-8 w-8 -rotate-90 sm:h-9 sm:w-9" viewBox="0 0 44 44" aria-hidden="true">
                  <circle
                    cx="22"
                    cy="22"
                    r="18"
                    fill="none"
                    stroke={isStreamerMode ? 'rgba(145, 70, 255, 0.2)' : 'rgba(255,255,255,0.1)'}
                    strokeWidth="3.5"
                  />
                  <circle
                    cx="22"
                    cy="22"
                    r="18"
                    fill="none"
                    stroke={
                      isUrgent
                        ? '#F43F5E'
                        : isStreamerMode
                          ? '#A970FF'
                          : '#FBBF24'
                    }
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    className="transition-[stroke-dashoffset,stroke] duration-100"
                  />
                </svg>
                <span
                  className={`min-w-[2.2rem] text-right font-mono text-base font-extrabold tabular-nums sm:text-lg ${
                    isUrgent ? 'text-rose-400' : 'text-white'
                  }`}
                >
                  {remainingSec}s
                </span>
              </motion.div>
            )}
          </div>
        </div>

        {/* Seamless Edge-to-Edge Live Timer Rail */}
        {room.phase === 'QUESTION' && (
          <div className="relative h-[3px] w-full overflow-hidden bg-white/[0.06]">
            <div
              className={`relative h-full w-full origin-left transition-transform duration-100 ${
                isUrgent
                  ? 'bg-gradient-to-r from-rose-600 to-rose-400'
                  : isStreamerMode
                    ? 'bg-gradient-to-r from-[#772CE8] via-[#9146FF] to-[#D4B8FF]'
                    : 'bg-gradient-to-r from-amber-500 to-amber-300'
              }`}
              style={{ transform: `scaleX(${timerRatio})` }}
            />
          </div>
        )}
      </header>

      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-12">
        {/* Left: Question Stage (8 cols) */}
        <section className="min-w-0 space-y-4 sm:space-y-5 lg:col-span-8">
          <motion.div
            key={question.id}
            initial={{ opacity: 0, y: 10, scale: 0.99 }}
            animate={
              room.phase === 'REVEAL' && myRevealResult
                ? myRevealResult.isCorrect
                  ? { opacity: 1, y: 0, scale: [1, 1.015, 1], x: 0 }
                  : { opacity: 1, y: 0, scale: 1, x: [0, -7, 7, -5, 5, 0] }
                : { opacity: 1, y: 0, scale: 1, x: 0 }
            }
            transition={{ duration: room.phase === 'REVEAL' ? 0.34 : 0.24, ease: [0.16, 1, 0.3, 1] }}
            className={`${
              isStreamerMode ? 'streamer-surface' : 'arcade-surface'
            } min-w-0 rounded-2xl p-4 sm:p-7 transition-colors duration-300 ${
              room.phase === 'REVEAL' && myRevealResult
                ? myRevealResult.isCorrect
                  ? 'border-emerald-400/45'
                  : 'border-rose-500/45'
                : ''
            }`}
          >
            <h1 className="font-display text-lg font-bold leading-snug text-white break-words sm:text-2xl [text-wrap:balance]">
              {question.prompt}
            </h1>
            {question.author && (
              <p
                className={`mt-1.5 text-xs ${
                  isStreamerMode ? 'text-[#ADADB8]' : 'text-slate-400'
                }`}
              >
                Question proposée par{' '}
                <span
                  className={`font-semibold ${
                    isStreamerMode ? 'text-[#D4B8FF]' : 'text-slate-200'
                  }`}
                >
                  {question.author}
                </span>
              </p>
            )}

            {question.mediaType !== 'none' && question.mediaUrl && (
              <div className="mt-4 sm:mt-5">
                <QuestionMedia
                  key={question.id}
                  questionId={question.id}
                  mediaType={question.mediaType}
                  mediaUrl={question.mediaUrl}
                  streamerMode={isStreamerMode}
                  paused={
                    room.phase === 'REVEAL' &&
                    Boolean(
                      reveal?.explanationMediaType &&
                        reveal.explanationMediaType !== 'none' &&
                        reveal.explanationMediaUrl,
                    )
                  }
                />
              </div>
            )}

            {/* QCM Options */}
            {question.answerMode === 'qcm' && question.options && (
              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:mt-6 sm:grid-cols-2 sm:gap-3.5">
                {question.options.map((opt, idx) => {
                  const isSelected = selectedOption === idx;
                  const showSelectedLive = isSelected && !hideChoiceLive;
                  const isCorrect = room.phase === 'REVEAL' && reveal?.correctIndex === idx;
                  const isWrongSelected =
                    room.phase === 'REVEAL' && isSelected && reveal?.correctIndex !== idx;
                  const optionVotes =
                    room.phase === 'REVEAL' && reveal?.optionCounts
                      ? reveal.optionCounts[idx] ?? 0
                      : 0;
                  const optionPct =
                    room.phase === 'REVEAL' && totalQcmVotes > 0
                      ? Math.round((optionVotes / totalQcmVotes) * 100)
                      : 0;

                  let stateStyle = isStreamerMode
                    ? `border-[#9146FF]/28 bg-[#100E1B] text-[#EFEFF1] ${
                        !hasAnswered && room.phase === 'QUESTION'
                          ? 'hover:border-[#9146FF]/75 hover:bg-[#19152B]'
                          : ''
                      }`
                    : `border-white/10 bg-[#070A10]/80 text-slate-100 shadow-[0_4px_0_rgba(255,255,255,0.06)] ${
                        !hasAnswered && room.phase === 'QUESTION' ? OPTION_ACCENTS[idx % 4] : ''
                      }`;

                  if (room.phase === 'QUESTION' && showSelectedLive) {
                    stateStyle = isStreamerMode
                      ? 'border-[#A970FF] bg-[#1E1835] text-white'
                      : 'border-amber-400 bg-amber-400/20 text-amber-100 shadow-[0_4px_0_rgba(251,191,36,0.3)]';
                  } else if (isCorrect) {
                    stateStyle = isStreamerMode
                      ? 'border-emerald-400/75 bg-emerald-500/15 text-emerald-100'
                      : 'border-emerald-400 bg-emerald-500/20 text-emerald-100 shadow-[0_4px_0_rgba(16,185,129,0.3)]';
                  } else if (isWrongSelected) {
                    stateStyle = 'border-rose-500/75 bg-rose-500/15 text-rose-200';
                  } else if (room.phase === 'REVEAL') {
                    stateStyle = isStreamerMode
                      ? 'border-[#9146FF]/15 bg-[#0E0C17]/75 text-[#ADADB8]'
                      : 'border-white/5 bg-[#070A10]/45 text-slate-400';
                  }

                  return (
                    <motion.button
                      key={idx}
                      type="button"
                      disabled={room.phase !== 'QUESTION' || hasAnswered}
                      onClick={() => handleChooseOption(idx)}
                      whileHover={room.phase === 'QUESTION' && !hasAnswered ? { y: -1 } : undefined}
                      whileTap={room.phase === 'QUESTION' && !hasAnswered ? { y: 1, scale: 0.99 } : undefined}
                      className={`relative flex min-h-[52px] flex-col justify-center overflow-hidden rounded-xl border px-3.5 py-3.5 text-left transition-colors sm:px-4 sm:py-4 ${stateStyle} ${
                        room.phase === 'QUESTION' && !hasAnswered ? 'cursor-pointer' : 'cursor-default'
                      }`}
                    >
                      {room.phase === 'REVEAL' && isStreamerMode && totalQcmVotes > 0 && (
                        <div
                          aria-hidden="true"
                          className={`pointer-events-none absolute inset-y-0 left-0 transition-all duration-500 ${
                            isCorrect ? 'bg-emerald-400/15' : 'bg-[#9146FF]/18'
                          }`}
                          style={{ width: `${optionPct}%` }}
                        />
                      )}

                      <div className="relative z-10 flex w-full items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3 sm:gap-3.5">
                          <span
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-extrabold ${
                              isCorrect
                                ? 'bg-emerald-400 text-slate-950'
                                : isWrongSelected
                                  ? 'bg-rose-500 text-white'
                                  : showSelectedLive
                                    ? isStreamerMode
                                      ? 'bg-[#9146FF] text-white'
                                      : 'bg-amber-400 text-slate-950'
                                    : isStreamerMode
                                      ? 'border border-[#9146FF]/35 bg-[#9146FF]/15 text-[#C4B5FD]'
                                      : 'bg-white/10 text-slate-200'
                            }`}
                          >
                            {OPTION_LABELS[idx] ?? idx + 1}
                          </span>
                          <span className="text-sm font-semibold sm:text-base break-words">
                            {opt}
                          </span>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          {room.phase === 'REVEAL' && isStreamerMode && totalQcmVotes > 0 && (
                            <span className="font-mono text-xs font-bold tabular-nums text-slate-300">
                              {optionPct}% ({optionVotes})
                            </span>
                          )}
                          {isCorrect && <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />}
                          {isWrongSelected && <XCircle className="h-5 w-5 shrink-0 text-rose-400" />}
                        </div>
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            )}

            {/* Free Text Input */}
            {question.answerMode === 'free' && (
              <div className="mt-4 sm:mt-6">
                {room.phase === 'QUESTION' && !hasAnswered && (
                  <div>
                    <form onSubmit={handleSubmitFree} className="flex flex-col gap-2.5 sm:flex-row sm:gap-3">
                      <input
                        type="text"
                        autoFocus
                        maxLength={140}
                        value={freeDraft}
                        onChange={(e) => setFreeDraft(e.target.value)}
                        onBlur={() => {
                          if (room.phase === 'QUESTION' && !hasAnswered) {
                            onUpdateDraft(question.id, freeDraft);
                          }
                        }}
                        placeholder="Tapez votre réponse ici..."
                        className={`min-h-[48px] min-w-0 flex-1 rounded-xl border px-4 py-3 text-base text-white placeholder:text-slate-500 focus:outline-none ${
                          isStreamerMode
                            ? 'border-[#9146FF]/30 bg-[#0D0B16] focus:border-[#A970FF]'
                            : 'border-white/15 bg-[#070A10]/85 focus:border-amber-400'
                        }`}
                      />
                      <button
                        type="submit"
                        disabled={!freeDraft.trim()}
                        className={`${
                          isStreamerMode ? 'arcade-btn-twitch' : 'arcade-btn-amber'
                        } inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-extrabold disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer sm:w-auto`}
                      >
                        <Send className="h-4 w-4" />
                        <span>Valider</span>
                      </button>
                    </form>
                    {freeDraft.trim() && (
                      <p className="mt-2 text-[11px] text-slate-400">
                        Votre saisie sera automatiquement validée à la fin du chrono si vous n’appuyez pas sur Valider.
                      </p>
                    )}
                  </div>
                )}

                {room.phase === 'QUESTION' && hasAnswered && (
                  hideChoiceLive ? (
                    <div className="flex items-center gap-2.5 rounded-xl border border-[#9146FF]/30 bg-[#100E1B] px-4 py-3.5 text-sm text-[#D4D2E4]">
                      <EyeOff className="h-4 w-4 shrink-0 text-[#A970FF]" />
                      <span>
                        Réponse enregistrée et masquée pour le chat jusqu’à la révélation...
                      </span>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-amber-400/35 bg-amber-400/12 px-4 py-3.5 text-sm text-amber-200">
                      Réponse envoyée : <strong className="text-white">{submittedFreeText ?? 'Enregistrée'}</strong> — en attente des autres joueurs...
                    </div>
                  )
                )}

                {room.phase === 'REVEAL' && reveal && (
                  <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/12 px-4 py-3.5 sm:py-4">
                    <span className="block text-xs font-medium text-emerald-300/80">
                      Bonne réponse
                    </span>
                    <p className="mt-1 font-display text-lg font-bold text-emerald-300 sm:text-xl">
                      {reveal.correctAnswerDisplay}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Range dans l'ordre (Musique ou Général / Pays) */}
            {question.answerMode === 'order' && question.orderItems && (
              <Suspense
                fallback={
                  <div className="mt-5 h-64 rounded-xl border border-white/10 bg-[#0A0E17]/70" />
                }
              >
                {question.category === ORDER_MUSIC_CATEGORY ||
                question.orderItems.some((item) => Boolean(item.previewUrl)) ? (
                  <OrderMusicStage
                    questionId={question.id}
                    genreLabel={question.orderGenreLabel}
                    items={question.orderItems}
                    phase={room.phase}
                    hasAnswered={hasAnswered}
                    streamerMode={isStreamerMode}
                    hideChoiceLive={hideChoiceLive}
                    revealOrderResults={reveal?.orderResults}
                    mySubmittedOrderIds={
                      myRevealResult?.submittedOrderIds ?? submittedOrderIds ?? undefined
                    }
                    onUpdateDraft={onUpdateOrderDraft}
                    onSubmitOrder={handleSubmitOrder}
                  />
                ) : (
                  <OrderGeneralStage
                    questionId={question.id}
                    genreLabel={question.orderGenreLabel}
                    items={question.orderItems}
                    phase={room.phase}
                    hasAnswered={hasAnswered}
                    streamerMode={isStreamerMode}
                    hideChoiceLive={hideChoiceLive}
                    revealOrderResults={reveal?.orderResults}
                    mySubmittedOrderIds={
                      myRevealResult?.submittedOrderIds ?? submittedOrderIds ?? undefined
                    }
                    onUpdateDraft={onUpdateOrderDraft}
                    onSubmitOrder={handleSubmitOrder}
                  />
                )}
              </Suspense>
            )}

            {room.phase === 'QUESTION' && question.answerMode === 'qcm' && hasAnswered && (
              <p className={`mt-4 flex items-center justify-center gap-1.5 text-center text-xs ${hideChoiceLive ? 'text-[#ADADB8]' : 'text-slate-400'}`}>
                {hideChoiceLive && <EyeOff className="h-3.5 w-3.5 shrink-0 text-[#A970FF]" />}
                <span>
                  {hideChoiceLive
                    ? 'Réponse verrouillée et masquée à l’écran · Le chat continue de répondre'
                    : 'Réponse verrouillée · En attente des autres joueurs'}
                </span>
              </p>
            )}
          </motion.div>

          {/* Reveal Panel */}
          {room.phase === 'REVEAL' && reveal && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22 }}
              className={`${
                isStreamerMode ? 'streamer-surface' : 'arcade-surface'
              } space-y-4 rounded-2xl p-4 sm:space-y-5 sm:p-6`}
            >
              <div className="flex flex-col gap-3 border-b border-white/10 pb-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    {question.answerMode === 'order' ? (
                      (() => {
                        const isMusicOrder =
                          question.category === ORDER_MUSIC_CATEGORY ||
                          Boolean(question.orderItems?.some((item) => Boolean(item.previewUrl)));
                        const placedSingular = isMusicOrder ? 'bien placée' : 'bien placé';
                        const placedPlural = isMusicOrder ? 'bien placées' : 'bien placés';
                        const correctCount = myRevealResult?.orderCorrectCount ?? 0;
                        const totalCount = myRevealResult?.orderTotalCount ?? 5;
                        const placedWord = correctCount > 1 ? placedPlural : placedSingular;

                        return myRevealResult && correctCount > 0 ? (
                          <>
                            <span className="inline-flex items-center gap-1.5 font-display text-base font-bold text-emerald-400 sm:text-lg">
                              <CheckCircle2 className="h-5 w-5 shrink-0" />
                              {correctCount >= totalCount
                                ? `Parfait ! ${correctCount}/${totalCount} ${placedWord} (+${myRevealResult.pointsEarned} pts)`
                                : `${correctCount}/${totalCount} ${placedWord} (+${myRevealResult.pointsEarned} pts)`}
                            </span>
                            {myRevealResult.streak >= 2 && (
                              <span className="inline-flex items-center gap-1 rounded-lg border border-amber-400/35 bg-amber-400/15 px-2 py-0.5 font-mono text-xs font-bold text-amber-300">
                                <Flame className="h-3.5 w-3.5" />
                                Série ×{myRevealResult.streak}
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 font-display text-base font-bold text-rose-400 sm:text-lg">
                            <XCircle className="h-5 w-5 shrink-0" />
                            0 / {totalCount} {placedSingular} cette manche
                          </span>
                        );
                      })()
                    ) : myRevealResult?.isCorrect ? (
                      <>
                        <span className="inline-flex items-center gap-1.5 font-display text-base font-bold text-emerald-400 sm:text-lg">
                          <CheckCircle2 className="h-5 w-5 shrink-0" />
                          Bonne réponse ! (+{myRevealResult.pointsEarned} pts)
                        </span>
                        {myRevealResult.streak >= 2 && (
                          <span className="inline-flex items-center gap-1 rounded-lg border border-amber-400/35 bg-amber-400/15 px-2 py-0.5 font-mono text-xs font-bold text-amber-300">
                            <Flame className="h-3.5 w-3.5" />
                            Série ×{myRevealResult.streak}
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 font-display text-base font-bold text-rose-400 sm:text-lg">
                        <XCircle className="h-5 w-5 shrink-0" />
                        Raté pour cette manche
                      </span>
                    )}
                  </div>
                  {reveal.explanation && (
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
                      {reveal.explanation}
                    </p>
                  )}
                </div>

                {room.settings?.advanceMode === 'manual' ? (
                  isHost ? (
                    <button
                      type="button"
                      onClick={onNextQuestion}
                      className={`${
                        isStreamerMode ? 'arcade-btn-twitch' : 'arcade-btn-amber'
                      } inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-extrabold whitespace-nowrap shrink-0 cursor-pointer sm:w-auto`}
                    >
                      <span>
                        {room.currentQuestionIndex + 1 >= room.totalQuestions
                          ? 'Voir le podium final'
                          : 'Question suivante'}
                      </span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  ) : (
                    <span className="text-xs font-medium text-slate-400">
                      L’hôte va passer à la suite...
                    </span>
                  )
                ) : (
                  <span className="font-mono text-xs font-semibold tabular-nums text-amber-400">
                    Suite automatique dans {remainingSec}s
                  </span>
                )}
              </div>

              {reveal.explanationMediaType &&
                reveal.explanationMediaType !== 'none' &&
                reveal.explanationMediaUrl && (
                  <div className="border-b border-white/10 pb-4">
                    <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Média explicatif de la réponse
                    </p>
                    <QuestionMedia
                      key={`${reveal.questionId}-reveal`}
                      questionId={`${reveal.questionId}-reveal`}
                      mediaType={reveal.explanationMediaType}
                      mediaUrl={reveal.explanationMediaUrl}
                      streamerMode={isStreamerMode}
                      variant="reveal"
                    />
                  </div>
                )}

              {/* Fastest Responder Glory Spotlight */}
              {fastest && (() => {
                const fastestInitials =
                  fastest.nickname
                    .trim()
                    .replace(/[^a-zA-Z0-9À-ÿ]/g, '')
                    .slice(0, 2)
                    .toUpperCase() || '?';
                const fastestHasRealAvatar = Boolean(fastest.avatarUrl);

                return (
                  <motion.div
                    key={`fastest-${reveal.questionId}-${fastest.playerId}`}
                    initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.98, y: 6 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                    className={`overflow-hidden rounded-2xl p-4 sm:p-5 ${
                      isStreamerMode ? 'metallic-spotlight-streamer' : 'metallic-spotlight'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-white/[0.07] pb-2.5">
                      <div className="flex min-w-0 items-center gap-2 text-xs font-semibold tracking-wide text-slate-300">
                        <Zap className="h-3.5 w-3.5 shrink-0 fill-[#E2C275] text-[#E2C275]" />
                        <span className="truncate">
                          <strong className="font-bold text-white">{fastest.nickname}</strong> a répondu le plus vite cette manche
                        </span>
                      </div>
                    </div>

                    <div className="mt-3.5 flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 items-center gap-3.5 sm:gap-4">
                        <div className="relative shrink-0">
                          {fastestHasRealAvatar ? (
                            <img
                              src={fastest.avatarUrl}
                              alt={fastest.nickname}
                              referrerPolicy="no-referrer"
                              onError={(e) => {
                                if (e.currentTarget.dataset.fallback) return;
                                e.currentTarget.dataset.fallback = '1';
                                e.currentTarget.src = getFallbackAvatarSrc(fastest.twitchLogin || fastest.nickname);
                              }}
                              className="h-14 w-14 rounded-xl border border-slate-300/30 bg-[#0D111A] object-cover shadow-md sm:h-16 sm:w-16"
                            />
                          ) : (
                            <div
                              aria-hidden="true"
                              className="metallic-monogram flex h-14 w-14 items-center justify-center rounded-xl font-display text-lg font-extrabold tracking-wider text-slate-100 [text-shadow:0_1px_2px_rgba(0,0,0,0.7)] sm:h-16 sm:w-16 sm:text-xl"
                            >
                              {fastestInitials}
                            </div>
                          )}
                          <span
                            aria-hidden="true"
                            className="metallic-gold-crest absolute -bottom-1.5 -right-1.5 flex h-6 w-6 items-center justify-center rounded-md"
                          >
                            <Crown className="h-3.5 w-3.5 fill-current" />
                          </span>
                        </div>

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="truncate font-display text-lg font-extrabold tracking-tight text-white sm:text-xl">
                              {fastest.nickname}
                            </span>
                            {fastest.twitchLogin && (
                              <span className="font-mono text-xs font-medium text-slate-400">
                                @{fastest.twitchLogin}
                              </span>
                            )}
                            {fastest.streak >= 2 && (
                              <span className="inline-flex items-center gap-0.5 font-mono text-xs font-bold text-[#E2C275]">
                                <Flame className="h-3.5 w-3.5" />
                                ×{fastest.streak}
                              </span>
                            )}
                          </div>

                          <p className="mt-1 truncate text-xs text-slate-400 sm:text-sm">
                            Réponse :{' '}
                            <strong className="font-semibold text-emerald-300">
                              {fastest.answerText}
                            </strong>
                          </p>
                        </div>
                      </div>

                      <div className="metallic-chrono-insert flex shrink-0 items-center justify-between gap-4 rounded-xl px-4 py-2.5 sm:flex-col sm:items-end sm:justify-center sm:gap-0.5">
                        <div className="flex items-center gap-1.5 font-mono text-xl font-bold tabular-nums text-[#ECCE82] sm:text-2xl">
                          <Timer className="h-4 w-4 text-[#CFA753] sm:h-5 sm:w-5" />
                          <span>{formatChrono(fastest.responseTimeMs)}</span>
                        </div>
                        <span className="font-mono text-xs font-bold tabular-nums text-emerald-400">
                          +{fastest.pointsEarned} pts
                        </span>
                      </div>
                    </div>
                  </motion.div>
                );
              })()}

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    {isStreamerMode ? 'Top du chat Twitch & vos réponses' : 'Réponses des joueurs'}
                  </h3>
                  <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                    {(() => {
                      const chronos =
                        reveal.answeredChronosCount ??
                        reveal.playerResults.filter((r) => typeof r.responseTimeMs === 'number')
                          .length;
                      return `Trié par rapidité · ${chronos} chrono${chronos > 1 ? 's' : ''}`;
                    })()}
                  </span>
                </div>

                {isHost &&
                  question.answerMode === 'free' &&
                  onListRevealResults &&
                  (reveal.totalResultsCount ?? reveal.playerResults.length) >
                    reveal.playerResults.length && (
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#070A10]/60 px-3 py-2">
                      {!allRevealOpen ? (
                        <>
                          <span className="text-xs text-slate-300 tabular-nums">
                            Top {reveal.playerResults.length} affiché sur{' '}
                            {reveal.totalResultsCount} réponses
                          </span>
                          <button
                            type="button"
                            disabled={loadingRevealExtra}
                            onClick={() =>
                              void fetchRevealResultsPage({ search: '', offset: 0, append: false })
                            }
                            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-sky-400/35 bg-sky-400/12 px-3 py-1 text-xs font-semibold text-sky-300 hover:bg-sky-400/20 cursor-pointer disabled:opacity-50"
                          >
                            <Search className="h-3.5 w-3.5" />
                            <span>
                              {loadingRevealExtra
                                ? 'Chargement...'
                                : 'Inspecter / valider toutes les réponses'}
                            </span>
                          </button>
                        </>
                      ) : (
                        <div className="flex w-full flex-wrap items-center gap-2">
                          <div className="relative min-w-[180px] flex-1">
                            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                            <input
                              type="text"
                              value={revealSearch}
                              onChange={(e) => setRevealSearch(e.target.value)}
                              placeholder="Rechercher un joueur ou une réponse..."
                              className="w-full rounded-lg border border-white/15 bg-[#070A10] py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                            />
                          </div>
                          {revealExtraTotal !== null &&
                            revealExtraResults &&
                            revealExtraResults.length < revealExtraTotal && (
                              <button
                                type="button"
                                disabled={loadingRevealExtra}
                                onClick={() =>
                                  void fetchRevealResultsPage({
                                    search: revealSearch,
                                    offset: revealExtraResults.length,
                                    append: true,
                                  })
                                }
                                className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/10 cursor-pointer disabled:opacity-50"
                              >
                                Charger + ({revealExtraResults.length}/{revealExtraTotal})
                              </button>
                            )}
                          <button
                            type="button"
                            onClick={() => setAllRevealOpen(false)}
                            className="rounded-lg border border-white/10 px-2.5 py-1.5 text-xs text-slate-400 hover:text-white cursor-pointer"
                          >
                            Réduire
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                <ul className="mt-3 max-h-[280px] space-y-2 overflow-y-auto pr-1 sm:max-h-[360px]">
                  {sortedRevealResults.map((res) => {
                    const isMe = res.playerId === currentPlayerId;
                    const speedRank = speedRankMap.get(res.playerId);
                    const hasTime = typeof res.responseTimeMs === 'number';
                    const avatarSrc = res.avatarUrl || (res.twitchLogin ? getFallbackAvatarSrc(res.twitchLogin) : null);

                    return (
                      <li
                        key={res.playerId}
                        className={`flex items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 text-xs sm:px-3.5 sm:text-sm ${
                          isMe
                            ? isStreamerMode
                              ? 'border-[#9146FF]/55 bg-[#1B1630]'
                              : 'border-sky-400/50 bg-sky-400/10'
                            : isStreamerMode
                              ? 'border-[#9146FF]/20 bg-[#0F0D18]'
                              : 'border-white/10 bg-[#070A10]/75'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
                          <span
                            className={`w-7 shrink-0 text-center font-mono text-[11px] font-extrabold tabular-nums ${
                              speedRank === 1 && res.isCorrect
                                ? 'text-amber-300'
                                : speedRank === 2 && res.isCorrect
                                  ? 'text-slate-200'
                                  : speedRank === 3 && res.isCorrect
                                    ? 'text-amber-500'
                                    : 'text-slate-500'
                            }`}
                          >
                            {speedRank ? `#${speedRank}` : '—'}
                          </span>

                          {avatarSrc && (
                            <img
                              src={avatarSrc}
                              alt=""
                              referrerPolicy="no-referrer"
                              onError={(e) => {
                                if (e.currentTarget.dataset.fallback) return;
                                e.currentTarget.dataset.fallback = '1';
                                e.currentTarget.src = getFallbackAvatarSrc(res.twitchLogin || res.nickname);
                              }}
                              className="h-6 w-6 shrink-0 rounded-lg border border-white/10 object-cover"
                            />
                          )}

                          {res.isCorrect ? (
                            <Check className="h-4 w-4 shrink-0 text-emerald-400" />
                          ) : (
                            <X className="h-4 w-4 shrink-0 text-rose-400" />
                          )}

                          <span className="max-w-[100px] shrink-0 truncate font-semibold text-white sm:max-w-none">
                            {res.nickname}
                          </span>
                          {isMe && (
                            <span
                              className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                                isStreamerMode
                                  ? 'bg-[#9146FF]/20 text-[#EFEFF1]'
                                  : 'bg-sky-400/20 text-sky-300'
                              }`}
                            >
                              Vous
                            </span>
                          )}
                          <span className="text-slate-600">·</span>
                          <span className="min-w-0 truncate text-slate-300">{res.answerText}</span>
                        </div>

                        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
                          {isHost && question.answerMode === 'free' && (
                            <button
                              type="button"
                              onClick={() => onOverrideAnswer(res.playerId, !res.isCorrect)}
                              className={`min-h-[32px] rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                                res.isCorrect
                                  ? 'border-white/15 text-slate-400 hover:border-rose-500/50 hover:text-rose-300'
                                  : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                              }`}
                            >
                              {res.isCorrect ? 'Annuler' : 'Accepter'}
                            </button>
                          )}

                          <span
                            className={`inline-flex items-center gap-1 font-mono text-xs tabular-nums ${
                              hasTime
                                ? res.isCorrect
                                  ? 'font-bold text-amber-300'
                                  : 'text-slate-400'
                                : 'text-slate-600'
                            }`}
                          >
                            {hasTime && <Timer className="h-3 w-3 opacity-75" />}
                            <span>{formatChrono(res.responseTimeMs)}</span>
                          </span>

                          <span
                            className={`w-12 text-right font-mono text-xs font-bold tabular-nums ${
                              res.isCorrect ? 'text-emerald-400' : 'text-slate-500'
                            }`}
                          >
                            +{res.pointsEarned}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </motion.div>
          )}
        </section>

        {/* Right: Live Leaderboard (4 cols) */}
        <div className="min-w-0 lg:col-span-4">
          <LeaderboardPanel
            players={room.players}
            totalPlayersCount={room.totalPlayersCount ?? room.players.length}
            currentPlayerId={currentPlayerId}
            myPlayer={me}
            phase={room.phase}
            streamerMode={isStreamerMode}
          />
        </div>
      </div>
    </main>
  );
}
