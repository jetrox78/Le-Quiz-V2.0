import {
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  Flag,
  Flame,
  ImageOff,
  MapPin,
  Search,
  Timer,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { ImageZoomLightbox } from './ImageZoomLightbox.tsx';
import { normalizeMediaUrl } from '../shared/mediaUrl.ts';
import {
  GUESS_LANGUAGE_CATEGORY,
  HISTORY_ORDER_CATEGORY,
  isFutCardQuestion,
  isGuessScoreQuestion,
  isMovieFramesQuestion,
  MATH_CATEGORY,
  ORDER_MOVIE_CATEGORY,
  ORDER_MUSIC_CATEGORY,
} from '../shared/types.ts';
import { isCountryShapeQuestion } from '../shared/countryShapeQuestions.ts';
import { formatDistanceKm, isFranceMapQuestion } from '../shared/franceCities.ts';
import type {
  MapPinCoords,
  PlayerRoundResult,
  RevealPayload,
  RoomStatePayload,
  SanitizedQuestion,
} from '../shared/types.ts';
import { isLowPowerDevice } from '../utils/perfMode.ts';
import { HistoryNotebookFrame } from './HistoryOrderStage.tsx';
import { MathChalkboardFrame } from './MathOrderStage.tsx';
import { QuestionMedia } from './QuestionMedia.tsx';

const OrderMusicStage = lazy(() =>
  import('./OrderMusicStage.tsx').then((m) => ({ default: m.OrderMusicStage })),
);
const OrderGeneralStage = lazy(() =>
  import('./OrderGeneralStage.tsx').then((m) => ({ default: m.OrderGeneralStage })),
);
const OrderMovieStage = lazy(() =>
  import('./OrderMovieStage.tsx').then((m) => ({ default: m.OrderMovieStage })),
);
const MathOrderStage = lazy(() =>
  import('./MathOrderStage.tsx').then((m) => ({ default: m.MathOrderStage })),
);
const HistoryOrderStage = lazy(() =>
  import('./HistoryOrderStage.tsx').then((m) => ({ default: m.HistoryOrderStage })),
);
const WorldMapPinStage = lazy(() =>
  import('./WorldMapPinStage.tsx').then((m) => ({ default: m.WorldMapPinStage })),
);
const FranceMapPinStage = lazy(() =>
  import('./FranceMapPinStage.tsx').then((m) => ({ default: m.FranceMapPinStage })),
);
const CountryShapeStage = lazy(() =>
  import('./CountryShapeStage.tsx').then((m) => ({ default: m.CountryShapeStage })),
);
const FutCardStage = lazy(() =>
  import('./FutCardStage.tsx').then((m) => ({ default: m.FutCardStage })),
);
const GuessScoreStage = lazy(() =>
  import('./GuessScoreStage.tsx').then((m) => ({ default: m.GuessScoreStage })),
);
const MovieFramesStage = lazy(() =>
  import('./MovieFramesStage.tsx').then((m) => ({ default: m.MovieFramesStage })),
);

const OPTION_LABELS = ['A', 'B', 'C', 'D'];
const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

type ResponseFilter = 'all' | 'correct' | 'fastest';

interface RevealStageProps {
  room: RoomStatePayload;
  question: SanitizedQuestion;
  reveal: RevealPayload;
  currentPlayerId: string;
  myRevealResult: PlayerRoundResult | null;
  isHost: boolean;
  isStreamerMode: boolean;
  hideChoiceLive: boolean;
  selectedOption: number | null;
  submittedFreeText: string | null;
  submittedOrderIds: string[] | null;
  submittedMapPin?: MapPinCoords | null;
  hasAnswered: boolean;
  onUpdateOrderDraft: (questionId: string, orderedIds: string[]) => void;
  onSubmitOrder: (orderedIds: string[]) => void;
  onNextQuestion: () => void;
  onOverrideAnswer: (targetPlayerId: string, isCorrect: boolean) => void;
  onListRevealResults?: (params: {
    search?: string;
    offset?: number;
    limit?: number;
  }) => Promise<{ ok: boolean; results: PlayerRoundResult[]; total: number }>;
  onReportQuestion?: () => void;
  isQuestionReported?: boolean;
}

function formatChrono(ms?: number): string {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return '—';
  return `${(ms / 1000).toFixed(2)}s`;
}

function formatTimeDelta(ms?: number, baseMs?: number): string | null {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return null;
  if (typeof baseMs !== 'number' || !Number.isFinite(baseMs)) return null;
  const diff = Math.max(0, ms - baseMs);
  if (diff < 10) return 'Égalité';
  return `+${(diff / 1000).toFixed(2)}s`;
}

function getFallbackAvatarSrc(seed: string): string {
  return `/api/media/avatar/${encodeURIComponent(seed.trim().toLowerCase() || 'viewer')}.svg`;
}

function getInitials(name: string): string {
  return (
    name
      .trim()
      .replace(/[^a-zA-Z0-9À-ÿ]/g, '')
      .slice(0, 2)
      .toUpperCase() || '?'
  );
}

function RevealExplanationImage({
  src,
  isSquareCover,
}: {
  src: string;
  isSquareCover: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const [zoomOpen, setZoomOpen] = useState(false);

  useEffect(() => {
    setFailed(false);
    setZoomOpen(false);
  }, [src]);

  if (failed) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#070A12] text-slate-500 ${
          isSquareCover ? 'h-16 w-16 sm:h-[72px] sm:w-[72px]' : 'h-16 w-24 sm:h-20 sm:w-28'
        }`}
      >
        <ImageOff className="h-5 w-5" />
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setZoomOpen(true)}
        aria-label="Agrandir le média explicatif"
        title="Cliquer pour zoomer"
        className={`group relative shrink-0 cursor-zoom-in overflow-hidden rounded-lg border border-white/10 bg-[#070A12] transition-colors hover:border-white/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 ${
          isSquareCover
            ? 'h-16 w-16 sm:h-[72px] sm:w-[72px]'
            : 'h-16 max-w-[132px] sm:h-20 sm:max-w-[160px]'
        }`}
      >
        <img
          src={src}
          alt="Média explicatif de la réponse"
          decoding="async"
          referrerPolicy="no-referrer"
          draggable={false}
          onError={() => setFailed(true)}
          className={isSquareCover ? 'h-full w-full object-cover' : 'h-full w-auto object-contain'}
        />
      </button>
      <ImageZoomLightbox
        open={zoomOpen}
        src={src}
        alt="Média explicatif de la réponse"
        onClose={() => setZoomOpen(false)}
        protectImage={true}
      />
    </>
  );
}

function useAnimatedNumber(
  target: number,
  durationMs: number,
  enabled: boolean,
  animKey: string,
  lowPower = false,
): number {
  const [value, setValue] = useState(() => (enabled ? 0 : target));

  useEffect(() => {
    if (!enabled || target <= 0) {
      setValue(target);
      return;
    }

    let rafId = 0;
    const start = performance.now();
    let lastDraw = 0;
    const minFrameMs = lowPower ? 40 : 0;
    setValue(0);

    const tick = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / durationMs);
      if (t < 1 && minFrameMs > 0 && now - lastDraw < minFrameMs) {
        rafId = requestAnimationFrame(tick);
        return;
      }
      lastDraw = now;
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(Math.round(target * eased));
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setValue(target);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target, durationMs, enabled, animKey, lowPower]);

  return value;
}

const RevealTopHairline = React.memo(function RevealTopHairline({
  isAutoMode,
  autoAdvanceAt,
  serverTime,
  durationMs = 5500,
  prefersReducedMotion,
  barColorClass,
}: {
  isAutoMode: boolean;
  autoAdvanceAt: number | null;
  serverTime: number;
  durationMs?: number;
  prefersReducedMotion: boolean;
  barColorClass: string;
}) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const offsetRef = useRef(serverTime - Date.now());

  useEffect(() => {
    offsetRef.current = serverTime - Date.now();
  }, [serverTime]);

  useEffect(() => {
    if (!isAutoMode || !autoAdvanceAt) return;
    setNowMs(Date.now() + offsetRef.current);
    const interval = setInterval(() => {
      if (!document.hidden) {
        setNowMs(Date.now() + offsetRef.current);
      }
    }, 300);
    return () => clearInterval(interval);
  }, [isAutoMode, autoAdvanceAt]);

  const ratio =
    isAutoMode && autoAdvanceAt
      ? Math.max(0, Math.min(1, Math.max(0, autoAdvanceAt - nowMs) / Math.max(1, durationMs)))
      : 1;

  return (
    <div className="relative h-[3px] w-full overflow-hidden bg-white/[0.06]">
      <motion.div
        initial={prefersReducedMotion ? { scaleX: 1 } : { scaleX: 0 }}
        animate={{ scaleX: ratio }}
        transition={
          !isAutoMode
            ? { duration: 0.38, ease: EASE_OUT_EXPO }
            : { duration: 0.12, ease: 'linear' }
        }
        style={{ transformOrigin: 'left' }}
        className={`h-full w-full ${barColorClass}`}
      />
    </div>
  );
});

const RevealAutoAdvancePill = React.memo(function RevealAutoAdvancePill({
  autoAdvanceAt,
  serverTime,
}: {
  autoAdvanceAt: number | null;
  serverTime: number;
}) {
  const calcRemainingSec = () => {
    if (!autoAdvanceAt) return 0;
    const syncedNow = Date.now() + (serverTime - Date.now());
    return Math.ceil(Math.max(0, autoAdvanceAt - syncedNow) / 1000);
  };
  const [sec, setSec] = useState(calcRemainingSec);
  const offsetRef = useRef(serverTime - Date.now());

  useEffect(() => {
    offsetRef.current = serverTime - Date.now();
    setSec(autoAdvanceAt ? Math.ceil(Math.max(0, autoAdvanceAt - (Date.now() + offsetRef.current)) / 1000) : 0);
  }, [serverTime, autoAdvanceAt]);

  useEffect(() => {
    if (!autoAdvanceAt) return;
    const interval = setInterval(() => {
      if (document.hidden) return;
      const next = Math.ceil(Math.max(0, autoAdvanceAt - (Date.now() + offsetRef.current)) / 1000);
      setSec((prev) => (prev === next ? prev : next));
    }, 250);
    return () => clearInterval(interval);
  }, [autoAdvanceAt]);

  return (
    <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#080B14] px-3 py-1.5 font-mono text-xs font-semibold tabular-nums text-amber-300">
      <Timer className="h-3.5 w-3.5 text-amber-400" />
      <span>Suite dans {sec}s</span>
    </div>
  );
});

export const RevealStage = React.memo(function RevealStage({
  room,
  question,
  reveal,
  currentPlayerId,
  myRevealResult,
  isHost,
  isStreamerMode,
  hideChoiceLive,
  selectedOption,
  submittedFreeText,
  submittedOrderIds,
  submittedMapPin,
  hasAnswered,
  onUpdateOrderDraft,
  onSubmitOrder,
  onNextQuestion,
  onOverrideAnswer,
  onListRevealResults,
  onReportQuestion,
  isQuestionReported = false,
}: RevealStageProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [isMobilePerf] = useState(() => isLowPowerDevice());

  const hasExplanationMedia = Boolean(
    reveal.explanationMediaType &&
      reveal.explanationMediaType !== 'none' &&
      reveal.explanationMediaUrl,
  );
  const hasQuestionMedia = Boolean(question.mediaType !== 'none' && question.mediaUrl);
  const isOrderQuestion = question.answerMode === 'order';
  const isMathChalkboard = question.category === MATH_CATEGORY;
  const isHistoryNotebook = question.category === HISTORY_ORDER_CATEGORY;
  const isMovieOrder =
    question.category === ORDER_MOVIE_CATEGORY || Boolean(question.orderMovieTheme);
  const isMusicOrder =
    question.category === ORDER_MUSIC_CATEGORY ||
    Boolean(question.orderItems?.some((item) => Boolean(item.previewUrl)));

  const [responseFilter, setResponseFilter] = useState<ResponseFilter>('all');
  const [allRevealOpen, setAllRevealOpen] = useState(false);
  const [revealSearch, setRevealSearch] = useState('');
  const [revealExtraResults, setRevealExtraResults] = useState<PlayerRoundResult[] | null>(null);
  const [revealExtraTotal, setRevealExtraTotal] = useState<number | null>(null);
  const [loadingRevealExtra, setLoadingRevealExtra] = useState(false);

  useEffect(() => {
    setResponseFilter('all');
    setAllRevealOpen(false);
    setRevealSearch('');
    setRevealExtraResults(null);
    setRevealExtraTotal(null);
  }, [reveal.questionId]);

  // Allow host to advance quickly with Enter or Space in manual advance mode
  useEffect(() => {
    if (!isHost || room.settings?.advanceMode !== 'manual') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'BUTTON' ||
          target.tagName === 'A' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      onNextQuestion();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isHost, room.settings?.advanceMode, onNextQuestion]);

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
        setAllRevealOpen(true);
        setRevealExtraTotal(res.total);
        setRevealExtraResults((prev) =>
          opts.append && prev ? [...prev, ...res.results] : res.results,
        );
      }
    } finally {
      setLoadingRevealExtra(false);
    }
  };

  useEffect(() => {
    if (!allRevealOpen || !isHost || room.phase !== 'REVEAL' || !onListRevealResults) return;
    const timer = setTimeout(() => {
      void fetchRevealResultsPage({ search: revealSearch, offset: 0, append: false });
    }, 240);
    return () => clearTimeout(timer);
  }, [revealSearch, allRevealOpen, isHost, room.phase, onListRevealResults, reveal.playerResults]);

  const { sortedRevealResults, speedRankMap } = useMemo(() => {
    const compareBySpeed = (a: PlayerRoundResult, b: PlayerRoundResult) => {
      const aHasTime = typeof a.responseTimeMs === 'number';
      const bHasTime = typeof b.responseTimeMs === 'number';
      if (aHasTime !== bHasTime) return aHasTime ? -1 : 1;
      if (a.isCorrect !== b.isCorrect) return a.isCorrect ? -1 : 1;
      if (aHasTime && bHasTime && a.responseTimeMs !== b.responseTimeMs) {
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
  }, [reveal.playerResults, myRevealResult, currentPlayerId, allRevealOpen, revealExtraResults]);

  const displayedResponses = useMemo(() => {
    const base =
      responseFilter === 'correct'
        ? sortedRevealResults.filter((r) => r.isCorrect)
        : responseFilter === 'fastest'
          ? [...sortedRevealResults]
              .filter((r) => typeof r.responseTimeMs === 'number')
              .sort((a, b) => (a.responseTimeMs ?? 999999) - (b.responseTimeMs ?? 999999))
          : sortedRevealResults;

    // Keep natural ranking order (#1, #2, #3...) instead of pinning "mine" above #1
    if (responseFilter === 'fastest') {
      return base;
    }
    return [...base].sort((a, b) => {
      const aHasTime = typeof a.responseTimeMs === 'number';
      const bHasTime = typeof b.responseTimeMs === 'number';
      if (aHasTime !== bHasTime) return aHasTime ? -1 : 1;
      if (a.isCorrect !== b.isCorrect) return a.isCorrect ? -1 : 1;
      if (aHasTime && bHasTime && a.responseTimeMs !== b.responseTimeMs) {
        return a.responseTimeMs! - b.responseTimeMs!;
      }
      return b.totalScore - a.totalScore;
    });
  }, [sortedRevealResults, responseFilter]);

  const { podiumResponses, ledgerResponses, pinnedMyResponse } = useMemo(() => {
    const canShowPodium = !allRevealOpen && displayedResponses.length >= 1;
    const correctInView = canShowPodium ? displayedResponses.filter((r) => r.isCorrect) : [];
    const top = correctInView.slice(0, 3);
    const topIds = new Set(top.map((r) => r.playerId));
    const rest = top.length > 0
      ? displayedResponses.filter((r) => !topIds.has(r.playerId))
      : displayedResponses;

    const myEntry = displayedResponses.find((r) => r.playerId === currentPlayerId) ?? null;
    const isMyEntryInTop = myEntry ? topIds.has(myEntry.playerId) : false;

    return {
      podiumResponses: top,
      ledgerResponses: rest,
      pinnedMyResponse: myEntry && !isMyEntryInTop && top.length > 0 ? myEntry : null,
    };
  }, [displayedResponses, allRevealOpen, currentPlayerId]);

  const totalQcmVotes = useMemo(() => {
    if (!reveal.optionCounts) return 0;
    return reveal.optionCounts.reduce((acc, n) => acc + n, 0);
  }, [reveal.optionCounts]);

  const effectiveRevealTimeSec =
    question?.answerMode === 'order'
      ? (room.settings?.orderTimeSec ?? 30)
      : question?.answerMode === 'map' ||
          (question && (isFutCardQuestion(question) || isGuessScoreQuestion(question)))
        ? Math.max(20, room.settings?.timePerQuestion ?? 20)
        : question?.mediaType === 'audio' || question?.mediaType === 'video'
          ? (room.settings?.mediaTimeSec ?? 25)
          : (room.settings?.timePerQuestion ?? 20);
  const maxQuestionMs = Math.max(1000, effectiveRevealTimeSec * 1000);

  const animatedMyPoints = useAnimatedNumber(
    myRevealResult?.pointsEarned ?? 0,
    420,
    !prefersReducedMotion && Boolean(myRevealResult?.pointsEarned),
    `${reveal.questionId}-me`,
    isMobilePerf,
  );

  // Verdict computation
  const orderCorrectCount = myRevealResult?.orderCorrectCount ?? 0;
  const orderTotalCount = myRevealResult?.orderTotalCount ?? question.orderItems?.length ?? 5;
  const isRoundWin = isOrderQuestion
    ? Boolean(myRevealResult && orderCorrectCount > 0)
    : Boolean(myRevealResult?.isCorrect);
  const hasPersonalResult = Boolean(myRevealResult);
  const mySpeedRank = myRevealResult ? speedRankMap.get(currentPlayerId) : undefined;

  const verdictHeadline = (() => {
    if (!hasPersonalResult) {
      return 'Manche terminée';
    }
    if (isOrderQuestion) {
      const placedWord =
        orderCorrectCount > 1
          ? isMusicOrder
            ? 'bien placées'
            : 'bien placés'
          : isMusicOrder
            ? 'bien placée'
            : 'bien placé';
      if (orderCorrectCount >= orderTotalCount) {
        return `Parfait ! ${orderCorrectCount}/${orderTotalCount} ${placedWord}`;
      }
      if (orderCorrectCount > 0) {
        return `${orderCorrectCount}/${orderTotalCount} ${placedWord}`;
      }
      return `0 / ${orderTotalCount} ${isMusicOrder ? 'bien placée' : 'bien placé'}`;
    }
    if (question.answerMode === 'map') {
      const isFr = isFranceMapQuestion(question) || reveal.mapKind === 'france';
      if (isFr) {
        if (!myRevealResult?.mapPin) return 'Aucune épingle posée';
        const dist =
          typeof myRevealResult.mapDistanceKm === 'number'
            ? ` (${formatDistanceKm(myRevealResult.mapDistanceKm)})`
            : '';
        if (myRevealResult.mapInRadius && myRevealResult.mapDeptMatched) {
          return `Parfait : périmètre et département !${dist}`;
        }
        if (myRevealResult.mapInRadius) {
          return `Dans le périmètre ! (autre département)${dist}`;
        }
        if (myRevealResult.mapDeptMatched) {
          return `Bon département ! (hors périmètre)${dist}`;
        }
        if (myRevealResult.isCorrect) {
          return `Dans le périmètre !${dist}`;
        }
        return `Trop loin de la ville${dist}`;
      }
      if (myRevealResult?.isCorrect) return 'Dans les frontières !';
      return myRevealResult?.mapPin ? 'Hors des frontières' : 'Aucune épingle posée';
    }
    if (isGuessScoreQuestion(question) || Boolean(reveal.guessScoreReveal)) {
      return myRevealResult?.isCorrect ? 'Score exact !' : 'Score inexact';
    }
    return myRevealResult?.isCorrect ? 'Bonne réponse !' : 'Raté pour cette manche';
  })();

  const totalResultsCount = reveal.totalResultsCount ?? reveal.playerResults.length;
  const exactCorrectCount = useMemo(
    () => reveal.playerResults.filter((r) => r.isCorrect).length,
    [reveal.playerResults],
  );
  const correctResultsCount = reveal.correctResultsCount ?? exactCorrectCount;
  const wrongResultsCount = Math.max(0, totalResultsCount - correctResultsCount);
  const correctRatePct =
    totalResultsCount > 0 ? Math.round((correctResultsCount / totalResultsCount) * 100) : 0;
  const wrongRatePct = totalResultsCount > 0 ? 100 - correctRatePct : 0;

  const animatedCorrectPct = useAnimatedNumber(
    correctRatePct,
    480,
    !prefersReducedMotion && totalResultsCount > 0,
    `${reveal.questionId}-correct-pct-${correctRatePct}`,
    isMobilePerf,
  );
  const animatedWrongPct = useAnimatedNumber(
    wrongRatePct,
    480,
    !prefersReducedMotion && totalResultsCount > 0,
    `${reveal.questionId}-wrong-pct-${wrongRatePct}`,
    isMobilePerf,
  );

  const shouldPauseQuestionMedia =
    hasExplanationMedia &&
    (reveal.explanationMediaType === 'audio' || reveal.explanationMediaType === 'video');

  return (
    <motion.div
      key={`reveal-stage-${reveal.questionId}`}
      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.99 }}
      transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
      className={`${
        isStreamerMode ? 'streamer-surface' : 'arcade-surface'
      } relative overflow-hidden rounded-2xl`}
    >
      {/* Top Animated Verdict Progress / Accent Hairline */}
      <RevealTopHairline
        isAutoMode={room.settings?.advanceMode !== 'manual'}
        autoAdvanceAt={reveal.autoAdvanceAt ?? null}
        serverTime={room.serverTime}
        durationMs={isOrderQuestion ? 8000 : 5500}
        prefersReducedMotion={prefersReducedMotion}
        barColorClass={
          !hasPersonalResult
            ? isStreamerMode
              ? 'bg-[#9146FF]'
              : 'bg-amber-400'
            : isRoundWin
              ? 'bg-emerald-400'
              : 'bg-rose-500'
        }
      />

      {/* BAND 1: Stage Verdict Header + Primary Next-Question Action */}
      <div className="flex flex-col gap-3 border-b border-white/[0.08] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-6 sm:py-4">
        <div className="flex min-w-0 items-center gap-3.5">
          <motion.div
            initial={prefersReducedMotion ? false : { scale: 0.65, rotate: -10, opacity: 0 }}
            animate={{ scale: 1, rotate: 0, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 440, damping: 24 }}
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${
              !hasPersonalResult
                ? isStreamerMode
                  ? 'border-[#9146FF]/40 bg-[#1B1630] text-[#C49BFF]'
                  : 'border-amber-400/30 bg-amber-400/12 text-amber-300'
                : isRoundWin
                  ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-400'
                  : 'border-rose-500/40 bg-rose-500/15 text-rose-400'
            }`}
          >
            {!hasPersonalResult ? (
              <Eye className="h-5 w-5" />
            ) : isRoundWin ? (
              <CheckCircle2 className="h-5 w-5" />
            ) : (
              <XCircle className="h-5 w-5" />
            )}
          </motion.div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <h2
                className={`font-display text-lg font-extrabold tracking-tight sm:text-xl ${
                  !hasPersonalResult
                    ? 'text-white'
                    : isRoundWin
                      ? 'text-emerald-300'
                      : 'text-rose-300'
                }`}
              >
                {verdictHeadline}
              </h2>

              {myRevealResult && myRevealResult.pointsEarned > 0 && (
                <span className="font-mono text-sm font-extrabold tabular-nums text-emerald-400">
                  +{animatedMyPoints} pts
                </span>
              )}

              <span
                title="Identifiant de la question"
                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-sans text-xs font-extrabold tracking-[0.12em] tabular-nums select-all sm:text-[13px] ${
                  isStreamerMode
                    ? 'border-[#A970FF]/50 bg-[#1B1530] text-white'
                    : 'border-white/25 bg-white/[0.1] text-white'
                }`}
              >
                <span className="text-[10px] font-bold tracking-normal text-slate-300">ID</span>
                <span>{question.shortId ?? question.id}</span>
              </span>

              {onReportQuestion && (
                <button
                  type="button"
                  onClick={onReportQuestion}
                  title={
                    isQuestionReported
                      ? 'Question déjà signalée — cliquer pour ajouter un détail'
                      : 'Signaler un problème sur cette question'
                  }
                  className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 py-0.5 text-[11px] font-semibold transition-colors cursor-pointer sm:min-h-0 sm:px-2 ${
                    isQuestionReported
                      ? 'border-emerald-400/35 bg-emerald-500/12 text-emerald-300 hover:bg-emerald-500/18'
                      : 'border-white/[0.12] bg-white/[0.04] text-slate-300 hover:border-amber-400/45 hover:bg-amber-400/10 hover:text-amber-200'
                  }`}
                >
                  {isQuestionReported ? (
                    <>
                      <Check className="h-3 w-3 shrink-0" />
                      <span>Signalée</span>
                    </>
                  ) : (
                    <>
                      <Flag className="h-3 w-3 shrink-0" />
                      <span>Signaler</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {((myRevealResult && typeof myRevealResult.responseTimeMs === 'number') ||
              mySpeedRank ||
              (myRevealResult && myRevealResult.streak >= 2)) && (
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
                {myRevealResult && typeof myRevealResult.responseTimeMs === 'number' && (
                  <span className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-300">
                    <Timer className="h-3 w-3 text-slate-400" />
                    {formatChrono(myRevealResult.responseTimeMs)}
                  </span>
                )}
                {mySpeedRank && (
                  <>
                    {myRevealResult && typeof myRevealResult.responseTimeMs === 'number' && (
                      <span aria-hidden="true" className="text-slate-600">
                        ·
                      </span>
                    )}
                    <span className="font-mono tabular-nums text-slate-300">
                      #{mySpeedRank} sur {totalResultsCount}
                    </span>
                  </>
                )}
                {myRevealResult && myRevealResult.streak >= 2 && (
                  <>
                    {(typeof myRevealResult.responseTimeMs === 'number' || Boolean(mySpeedRank)) && (
                      <span aria-hidden="true" className="text-slate-600">
                        ·
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 font-mono font-bold tabular-nums text-amber-300">
                      <Flame className="h-3 w-3" />
                      Série ×{myRevealResult.streak}
                    </span>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center justify-end">
          {room.settings?.advanceMode === 'manual' ? (
            isHost ? (
              <motion.button
                type="button"
                whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
                onClick={onNextQuestion}
                className={`${
                  isStreamerMode ? 'launch-btn-twitch' : 'launch-btn-amber'
                } group inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-extrabold whitespace-nowrap shrink-0 cursor-pointer sm:min-h-[42px] sm:w-auto`}
              >
                <span>
                  {room.currentQuestionIndex + 1 >= room.totalQuestions
                    ? 'Voir le podium final'
                    : 'Question suivante'}
                </span>
                <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
              </motion.button>
            ) : (
              <span className="text-xs font-medium text-slate-400">
                L’hôte va passer à la suite...
              </span>
            )
          ) : (
            <RevealAutoAdvancePill
              autoAdvanceAt={reveal.autoAdvanceAt ?? null}
              serverTime={room.serverTime}
            />
          )}
        </div>
      </div>

      {/* BAND 2: Full-Width Question, Clue Media & Official Answer */}
      <div className="border-b border-white/[0.08]">
        <div className="min-w-0 space-y-4 p-4 sm:p-6">
          {isMathChalkboard && isOrderQuestion && question.orderItems ? (
            <MathChalkboardFrame>
              <p className="math-chalk-text text-lg font-bold leading-snug text-white sm:text-2xl [text-wrap:balance]">
                {question.prompt}
              </p>

              <Suspense
                fallback={
                  <div className="mt-4 h-48 rounded-xl border border-dashed border-white/25 bg-white/[0.04]" />
                }
              >
                <MathOrderStage
                  questionId={question.id}
                  genreLabel={question.orderGenreLabel}
                  items={question.orderItems}
                  phase="REVEAL"
                  hasAnswered={hasAnswered}
                  streamerMode={isStreamerMode}
                  hideChoiceLive={hideChoiceLive}
                  revealOrderResults={reveal.orderResults}
                  mySubmittedOrderIds={
                    myRevealResult?.submittedOrderIds ?? submittedOrderIds ?? undefined
                  }
                  onUpdateDraft={onUpdateOrderDraft}
                  onSubmitOrder={onSubmitOrder}
                />
              </Suspense>

              {reveal.explanation && (
                <p className="math-chalk-text mt-4 border-t border-dashed border-white/20 pt-3 text-sm leading-relaxed text-white/90 sm:text-base">
                  {reveal.explanation}
                </p>
              )}
            </MathChalkboardFrame>
          ) : isHistoryNotebook && isOrderQuestion && question.orderItems ? (
            <HistoryNotebookFrame isReveal={true}>
              <p className="font-ink-script text-2xl font-bold leading-snug text-[#14347D] sm:text-[30px] [text-wrap:balance]">
                {question.prompt}
              </p>

              <Suspense
                fallback={
                  <div className="mt-4 h-48 rounded-xl border border-[#1E3A8A]/20 bg-white/60" />
                }
              >
                <HistoryOrderStage
                  questionId={question.id}
                  prompt={question.prompt}
                  genreLabel={question.orderGenreLabel}
                  items={question.orderItems}
                  phase="REVEAL"
                  hasAnswered={hasAnswered}
                  streamerMode={isStreamerMode}
                  hideChoiceLive={hideChoiceLive}
                  revealOrderResults={reveal.orderResults}
                  mySubmittedOrderIds={
                    myRevealResult?.submittedOrderIds ?? submittedOrderIds ?? undefined
                  }
                  onUpdateDraft={onUpdateOrderDraft}
                  onSubmitOrder={onSubmitOrder}
                />
              </Suspense>

              {reveal.explanation && (
                <div className="mt-4 border-t border-dashed border-[#1E3A8A]/25 pt-3">
                  <p className="font-ink text-sm leading-relaxed text-[#334155] sm:text-base">
                    <strong className="font-bold text-[#B91C1C]">Remarque du prof : </strong>
                    {reveal.explanation}
                  </p>
                </div>
              )}
            </HistoryNotebookFrame>
          ) : (
            <>
          <p className="font-display text-base font-bold leading-snug text-white sm:text-lg [text-wrap:balance]">
            {question.prompt}
          </p>

          {/* Country shape reveal with surrounding neighbor context */}
          {(isCountryShapeQuestion(question) || Boolean(reveal.shapeCountryId)) &&
            (reveal.shapeCountryId ?? question.shapeCountryId) && (
              <Suspense
                fallback={
                  <div className="mt-2 h-[220px] rounded-xl border border-[#6B563E]/40 bg-[#DFD7C2]/30" />
                }
              >
                <CountryShapeStage
                  countryId={(reveal.shapeCountryId ?? question.shapeCountryId)!}
                  phase="REVEAL"
                  compact={true}
                  isCorrect={myRevealResult?.isCorrect}
                />
              </Suspense>
            )}

          {/* FUT Card FC 27 full reveal */}
          {(isFutCardQuestion(question) || Boolean(reveal.futCardReveal)) &&
            (reveal.futCardReveal || question.futCardClues) && (
              <Suspense
                fallback={
                  <div className="mx-auto mt-2 h-[342px] w-[228px] rounded-2xl bg-amber-500/10 sm:h-[378px] sm:w-[254px]" />
                }
              >
                <FutCardStage
                  questionId={question.id}
                  clues={
                    question.futCardClues ?? {
                      ovr: reveal.futCardReveal!.ovr,
                      isGk: reveal.futCardReveal!.isGk,
                      isWomen: reveal.futCardReveal!.isWomen,
                      nation: reveal.futCardReveal!.nation,
                      nationFlagUrl: reveal.futCardReveal!.nationFlagUrl,
                      basePoints: 8,
                      maxSpeedBonus: 0,
                    }
                  }
                  reveal={reveal.futCardReveal}
                  compact={true}
                  isCorrect={myRevealResult?.isCorrect}
                />
              </Suspense>
            )}

          {/* Devine le score scoreboard reveal */}
          {(isGuessScoreQuestion(question) || Boolean(reveal.guessScoreReveal)) &&
            (reveal.guessScoreReveal || question.guessScoreMatch) && (
              <Suspense
                fallback={
                  <div className="mx-auto mt-2 h-[180px] w-full max-w-[640px] rounded-xl border border-white/10 bg-[#0C111E]" />
                }
              >
                <GuessScoreStage
                  questionId={question.id}
                  match={question.guessScoreMatch ?? reveal.guessScoreReveal!}
                  reveal={reveal.guessScoreReveal}
                  compact={true}
                  streamerMode={isStreamerMode}
                  submittedScoreText={
                    myRevealResult?.answerText && myRevealResult.answerText !== '—'
                      ? myRevealResult.answerText
                      : submittedFreeText
                  }
                  isCorrect={myRevealResult?.isCorrect}
                />
              </Suspense>
            )}

          {/* Devine le film 5-frame reveal */}
          {(isMovieFramesQuestion(question) || Boolean(reveal.movieFrameReveal)) &&
            (reveal.movieFrameReveal || question.movieFrameClues) && (
              <Suspense
                fallback={
                  <div className="mx-auto mt-2 aspect-[16/9] w-full max-w-[680px] rounded-xl border border-white/[0.08] bg-[#070A12]" />
                }
              >
                <MovieFramesStage
                  roomCode={room.code}
                  playerId={currentPlayerId}
                  questionId={question.id}
                  clues={
                    question.movieFrameClues ?? {
                      frameCount: reveal.movieFrameReveal?.frameCount ?? 5,
                      basePoints: 8,
                      maxSpeedBonus: 0,
                      framePenalties: [0, 1, 2, 3, 5],
                    }
                  }
                  reveal={reveal.movieFrameReveal}
                  compact={true}
                  streamerMode={isStreamerMode}
                  framesUsed={myRevealResult?.movieFramesUsed}
                />
              </Suspense>
            )}

          {/* Question Media kept directly in the reveal flow */}
          {hasQuestionMedia && (
            <QuestionMedia
              key={`${question.id}-reveal-clue`}
              questionId={question.id}
              mediaType={question.mediaType}
              mediaUrl={question.mediaUrl}
              streamerMode={isStreamerMode}
              compact={true}
              presentation={
                question.category === GUESS_LANGUAGE_CATEGORY ? 'speech-bubble' : 'default'
              }
              paused={shouldPauseQuestionMedia}
            />
          )}

          {/* Answer showcase per mode */}
          {question.answerMode === 'free' &&
            !(isGuessScoreQuestion(question) && Boolean(reveal.guessScoreReveal)) && (
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, delay: 0.05, ease: EASE_OUT_EXPO }}
              className="rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-4 py-3"
            >
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300/90">
                <Check className="h-3.5 w-3.5 shrink-0" />
                <span>Réponse attendue</span>
              </div>
              <p className="mt-1 font-display text-lg font-extrabold text-emerald-200 sm:text-2xl [text-wrap:balance]">
                {reveal.correctAnswerDisplay}
              </p>
              {myRevealResult &&
                !myRevealResult.isCorrect &&
                (submittedFreeText || myRevealResult.answerText !== '—') && (
                  <p className="mt-1.5 text-xs text-slate-400">
                    Votre saisie :{' '}
                    <span className="font-medium text-rose-300">
                      {myRevealResult.answerText !== '—'
                        ? myRevealResult.answerText
                        : submittedFreeText}
                    </span>
                  </p>
                )}
              {reveal.acceptedAnswers && reveal.acceptedAnswers.length > 1 && (
                <p className="mt-1.5 truncate text-[11px] text-slate-400">
                  Variantes acceptées : {reveal.acceptedAnswers.slice(1, 4).join(' · ')}
                </p>
              )}
            </motion.div>
          )}

          {question.answerMode === 'qcm' && question.options && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {question.options.map((opt, idx) => {
                const isCorrect = reveal.correctIndex === idx;
                const isWrongSelected =
                  selectedOption === idx && reveal.correctIndex !== idx;
                const optionVotes = reveal.optionCounts?.[idx] ?? 0;
                const optionPct =
                  totalQcmVotes > 0 ? Math.round((optionVotes / totalQcmVotes) * 100) : 0;

                return (
                  <motion.div
                    key={idx}
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.2,
                      delay: prefersReducedMotion ? 0 : idx * 0.035,
                      ease: EASE_OUT_EXPO,
                    }}
                    className={`relative flex min-h-[42px] items-center justify-between gap-2 overflow-hidden rounded-lg border px-3 py-2 text-xs sm:text-sm ${
                      isCorrect
                        ? 'border-emerald-400/65 bg-emerald-500/15 text-emerald-100'
                        : isWrongSelected
                          ? 'border-rose-500/55 bg-rose-500/12 text-rose-200'
                          : 'border-white/[0.07] bg-[#080B14]/75 text-slate-400'
                    }`}
                  >
                    {isStreamerMode && totalQcmVotes > 0 && (
                      <motion.div
                        aria-hidden="true"
                        initial={prefersReducedMotion ? { scaleX: optionPct / 100 } : { scaleX: 0 }}
                        animate={{ scaleX: optionPct / 100 }}
                        transition={{ duration: 0.45, delay: 0.08, ease: EASE_OUT_EXPO }}
                        style={{ transformOrigin: 'left' }}
                        className={`pointer-events-none absolute inset-y-0 left-0 w-full ${
                          isCorrect ? 'bg-emerald-400/15' : 'bg-[#9146FF]/15'
                        }`}
                      />
                    )}

                    <div className="relative z-10 flex min-w-0 items-center gap-2">
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-[11px] font-extrabold ${
                          isCorrect
                            ? 'bg-emerald-400 text-slate-950'
                            : isWrongSelected
                              ? 'bg-rose-500 text-white'
                              : 'bg-white/[0.08] text-slate-300'
                        }`}
                      >
                        {OPTION_LABELS[idx] ?? idx + 1}
                      </span>
                      <span className={`truncate font-semibold ${isCorrect ? 'text-white' : ''}`}>
                        {opt}
                      </span>
                    </div>

                    <div className="relative z-10 flex shrink-0 items-center gap-1.5">
                      {isStreamerMode && totalQcmVotes > 0 && (
                        <span className="font-mono text-[11px] font-bold tabular-nums text-slate-300">
                          {optionPct}%
                        </span>
                      )}
                      {isCorrect && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />}
                      {isWrongSelected && <XCircle className="h-4 w-4 shrink-0 text-rose-400" />}
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}

          {isOrderQuestion && question.orderItems && (
            <Suspense
              fallback={
                <div className="h-48 rounded-xl border border-white/10 bg-[#0A0E17]/70" />
              }
            >
              {isMovieOrder ? (
                <OrderMovieStage
                  questionId={question.id}
                  prompt={question.prompt}
                  genreLabel={question.orderGenreLabel}
                  orderCriterion={question.orderCriterion}
                  movieTheme={question.orderMovieTheme}
                  items={question.orderItems}
                  phase="REVEAL"
                  hasAnswered={hasAnswered}
                  streamerMode={isStreamerMode}
                  hideChoiceLive={hideChoiceLive}
                  revealOrderResults={reveal.orderResults}
                  mySubmittedOrderIds={
                    myRevealResult?.submittedOrderIds ?? submittedOrderIds ?? undefined
                  }
                  onUpdateDraft={onUpdateOrderDraft}
                  onSubmitOrder={onSubmitOrder}
                />
              ) : isMusicOrder ? (
                <OrderMusicStage
                  questionId={question.id}
                  genreLabel={question.orderGenreLabel}
                  orderCriterion={question.orderCriterion}
                  items={question.orderItems}
                  phase="REVEAL"
                  hasAnswered={hasAnswered}
                  streamerMode={isStreamerMode}
                  hideChoiceLive={hideChoiceLive}
                  revealOrderResults={reveal.orderResults}
                  mySubmittedOrderIds={
                    myRevealResult?.submittedOrderIds ?? submittedOrderIds ?? undefined
                  }
                  onUpdateDraft={onUpdateOrderDraft}
                  onSubmitOrder={onSubmitOrder}
                />
              ) : (
                <OrderGeneralStage
                  questionId={question.id}
                  prompt={question.prompt}
                  genreLabel={question.orderGenreLabel}
                  items={question.orderItems}
                  phase="REVEAL"
                  hasAnswered={hasAnswered}
                  streamerMode={isStreamerMode}
                  hideChoiceLive={hideChoiceLive}
                  revealOrderResults={reveal.orderResults}
                  mySubmittedOrderIds={
                    myRevealResult?.submittedOrderIds ?? submittedOrderIds ?? undefined
                  }
                  onUpdateDraft={onUpdateOrderDraft}
                  onSubmitOrder={onSubmitOrder}
                />
              )}
            </Suspense>
          )}

          {question.answerMode === 'map' && (() => {
            const isFr = isFranceMapQuestion(question) || reveal.mapKind === 'france';
            return (
            <div className="space-y-3">
              <motion.div
                initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.24, delay: 0.05, ease: EASE_OUT_EXPO }}
                className="rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-4 py-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300/90">
                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                      <span>{isFr ? 'Ville à localiser' : 'Pays à localiser'}</span>
                    </div>
                    <p className="mt-0.5 font-display text-lg font-extrabold text-emerald-200 sm:text-xl [text-wrap:balance]">
                      {reveal.correctAnswerDisplay}
                    </p>
                  </div>

                  {myRevealResult && (
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-bold ${
                        myRevealResult.isCorrect
                          ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200'
                          : isFr && myRevealResult.pointsEarned > 0
                            ? 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                            : myRevealResult.mapPin
                              ? 'border-rose-400/45 bg-rose-500/15 text-rose-200'
                              : 'border-white/15 bg-white/[0.05] text-slate-300'
                      }`}
                    >
                      {myRevealResult.isCorrect ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>{isFr ? 'Périmètre + département' : 'Dans les frontières'}</span>
                        </>
                      ) : isFr && myRevealResult.mapInRadius ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Périmètre validé</span>
                        </>
                      ) : isFr && myRevealResult.mapDeptMatched ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Bon département</span>
                        </>
                      ) : myRevealResult.mapPin ? (
                        <>
                          <XCircle className="h-3.5 w-3.5" />
                          <span>{isFr ? 'Trop loin' : 'Hors frontières'}</span>
                        </>
                      ) : (
                        <span>Non posée</span>
                      )}
                    </span>
                  )}
                </div>
              </motion.div>

              <Suspense
                fallback={
                  <div className="h-[320px] rounded-xl border border-[#6B563E]/40 bg-[#251D15]" />
                }
              >
                {isFr ? (
                  <FranceMapPinStage
                    questionId={question.id}
                    phase="REVEAL"
                    hasAnswered={hasAnswered}
                    streamerMode={isStreamerMode}
                    submittedPin={myRevealResult?.mapPin ?? submittedMapPin ?? null}
                    toleranceKm={reveal.mapToleranceKm ?? question.mapToleranceKm}
                    difficulty={question.difficulty}
                    revealTargetLat={reveal.mapTargetLat}
                    revealTargetLng={reveal.mapTargetLng}
                    revealTargetDeptCode={reveal.mapTargetDeptCode}
                    revealTargetCityName={reveal.mapTargetCityName ?? reveal.correctAnswerDisplay}
                    revealPlayerResults={reveal.playerResults}
                    currentPlayerId={currentPlayerId}
                    myRevealResult={myRevealResult}
                  />
                ) : (
                  <WorldMapPinStage
                    questionId={question.id}
                    phase="REVEAL"
                    hasAnswered={hasAnswered}
                    streamerMode={isStreamerMode}
                    submittedPin={myRevealResult?.mapPin ?? submittedMapPin ?? null}
                    revealTargetCountryId={reveal.mapTargetCountryId}
                    revealTargetCountryName={reveal.correctAnswerDisplay}
                    revealPlayerResults={reveal.playerResults}
                    currentPlayerId={currentPlayerId}
                    myRevealResult={myRevealResult}
                  />
                )}
              </Suspense>
            </div>
            );
          })()}
            </>
          )}
        </div>
      </div>

      {/* BAND 2B: Full-Width Explanation & Compact Cover / Media Strip */}
      {((reveal.explanation && !((isMathChalkboard || isHistoryNotebook) && isOrderQuestion)) || hasExplanationMedia) && (
        <div className="border-b border-white/[0.08] bg-[#080B14]/60 px-4 py-3 sm:px-5">
          {hasExplanationMedia && reveal.explanationMediaType === 'image' ? (
            <div className="flex items-center gap-3.5">
              <RevealExplanationImage
                key={`${reveal.questionId}-expl-img`}
                src={normalizeMediaUrl(reveal.explanationMediaUrl) ?? reveal.explanationMediaUrl!}
                isSquareCover={question.mediaType === 'audio'}
              />
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-semibold text-slate-400">
                  {question.mediaType === 'audio' ? 'Pochette & explication' : 'Média explicatif'}
                </p>
                {reveal.explanation && (
                  <p className="mt-0.5 text-xs leading-snug text-slate-200 sm:text-sm">
                    {reveal.explanation}
                  </p>
                )}
              </div>
            </div>
          ) : hasExplanationMedia ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-center">
              <div className="min-w-0 sm:col-span-5">
                <p className="text-[11px] font-semibold text-slate-400">Média explicatif</p>
                {reveal.explanation && (
                  <p className="mt-0.5 text-xs leading-snug text-slate-200 sm:text-sm">
                    {reveal.explanation}
                  </p>
                )}
              </div>
              <div className="min-w-0 sm:col-span-7">
                <QuestionMedia
                  key={`${reveal.questionId}-reveal`}
                  questionId={`${reveal.questionId}-reveal`}
                  mediaType={reveal.explanationMediaType!}
                  mediaUrl={reveal.explanationMediaUrl}
                  streamerMode={isStreamerMode}
                  variant="reveal"
                  compact={true}
                />
              </div>
            </div>
          ) : (
            <p className="text-xs leading-relaxed text-slate-300 sm:text-sm">
              {reveal.explanation}
            </p>
          )}
        </div>
      )}

      {/* BAND 3: Round Accuracy Bar + Fastest / Top 3 Podium + Aligned Ledger */}
      <div className="p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
            <h3 className="flex items-center gap-2 font-display text-base font-bold text-white sm:text-lg">
              <Users
                className={`h-4 w-4 shrink-0 ${
                  isStreamerMode ? 'text-[#C49BFF]' : 'text-amber-400'
                }`}
              />
              <span>{isStreamerMode ? 'Top du chat' : 'Réponses de la manche'}</span>
            </h3>
            <span className="font-mono text-xs tabular-nums text-slate-400">
              {totalResultsCount} {totalResultsCount > 1 ? 'réponses' : 'réponse'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {sortedRevealResults.length > 1 && (
              <div
                role="tablist"
                aria-label="Filtrer les réponses"
                className="inline-flex items-center gap-0.5 rounded-lg border border-white/[0.08] bg-[#070A12] p-1"
              >
                {(
                  [
                    { id: 'all', label: 'Toutes' },
                    { id: 'correct', label: 'Bonnes' },
                    { id: 'fastest', label: 'Chrono' },
                  ] as const
                ).map((f) => {
                  const isActive = responseFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setResponseFilter(f.id)}
                      className={`relative min-h-[36px] rounded-md px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer sm:min-h-0 sm:px-2.5 sm:py-1 ${
                        isActive ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId={`reveal-resp-filter-${reveal.questionId}`}
                          transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                          className={`absolute inset-0 rounded-md border ${
                            isStreamerMode
                              ? 'border-[#A970FF]/35 bg-[#772CE8]/35'
                              : 'border-amber-400/30 bg-amber-400/15'
                          }`}
                        />
                      )}
                      <span className="relative z-10">{f.label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {isHost &&
              question.answerMode === 'free' &&
              onListRevealResults &&
              totalResultsCount > reveal.playerResults.length &&
              !allRevealOpen && (
                <button
                  type="button"
                  disabled={loadingRevealExtra}
                  onClick={() =>
                    void fetchRevealResultsPage({ search: '', offset: 0, append: false })
                  }
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-1.5 text-xs font-semibold text-amber-200 transition-colors hover:bg-amber-400/18 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 sm:min-h-[32px] sm:py-1"
                >
                  <Search className="h-3.5 w-3.5" />
                  <span>
                    {loadingRevealExtra
                      ? 'Chargement...'
                      : `Inspecter (${totalResultsCount})`}
                  </span>
                </button>
              )}
          </div>
        </div>

        {/* Clean Dual-Segment Accuracy Ratio Bar */}
        {totalResultsCount > 0 && (
          <div className="mb-5 border-b border-white/[0.08] pb-5">
            <div className="mb-2.5 flex items-end justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-baseline gap-1.5">
                  <span className="font-mono text-xl font-extrabold leading-none tabular-nums text-emerald-300 sm:text-2xl">
                    {animatedCorrectPct}%
                  </span>
                  <span className="font-mono text-[11px] font-medium tabular-nums text-slate-500">
                    {correctResultsCount}/{totalResultsCount}
                  </span>
                </div>
                <p className="mt-1 flex items-center gap-1.5 text-[11px] font-medium text-slate-400 sm:text-xs">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <span className="truncate">Bonnes réponses</span>
                </p>
              </div>

              <div className="min-w-0 text-right">
                <div className="flex items-baseline justify-end gap-1.5">
                  <span className="font-mono text-[11px] font-medium tabular-nums text-slate-500">
                    {wrongResultsCount}/{totalResultsCount}
                  </span>
                  <span className="font-mono text-xl font-extrabold leading-none tabular-nums text-rose-300 sm:text-2xl">
                    {animatedWrongPct}%
                  </span>
                </div>
                <p className="mt-1 flex items-center justify-end gap-1.5 text-[11px] font-medium text-slate-400 sm:text-xs">
                  <span className="truncate">Mauvaises réponses</span>
                  <XCircle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                </p>
              </div>
            </div>

            <div
              role="img"
              aria-label={`${correctRatePct}% de bonnes réponses, ${wrongRatePct}% de mauvaises réponses`}
              className="flex h-2.5 w-full items-stretch gap-[3px] overflow-hidden rounded-full bg-white/[0.06]"
            >
              {correctRatePct > 0 && (
                <motion.div
                  initial={prefersReducedMotion ? { scaleX: 1 } : { scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 0.5, delay: 0.06, ease: EASE_OUT_EXPO }}
                  style={{
                    flexGrow: correctRatePct,
                    flexBasis: 0,
                    transformOrigin: 'left',
                  }}
                  className={`h-full min-w-[6px] bg-gradient-to-r from-emerald-500 to-emerald-400 ${
                    wrongRatePct === 0 ? 'rounded-full' : 'rounded-l-full rounded-r-[2px]'
                  }`}
                />
              )}
              {wrongRatePct > 0 && (
                <motion.div
                  initial={prefersReducedMotion ? { scaleX: 1 } : { scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 0.5, delay: 0.1, ease: EASE_OUT_EXPO }}
                  style={{
                    flexGrow: wrongRatePct,
                    flexBasis: 0,
                    transformOrigin: 'right',
                  }}
                  className={`h-full min-w-[6px] bg-gradient-to-l from-rose-500 to-rose-400 ${
                    correctRatePct === 0 ? 'rounded-full' : 'rounded-r-full rounded-l-[2px]'
                  }`}
                />
              )}
            </div>
          </div>
        )}

        {allRevealOpen && isHost && question.answerMode === 'free' && (
          <div className="mb-4 flex w-full flex-wrap items-center gap-2 border-b border-white/[0.08] pb-3">
            <div className="relative min-w-[180px] flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={revealSearch}
                onChange={(e) => setRevealSearch(e.target.value)}
                placeholder="Rechercher un joueur ou une réponse..."
                className="min-h-[42px] w-full rounded-lg border border-white/15 bg-[#0C101B] py-2 pl-8 pr-3 text-base text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none sm:min-h-0 sm:py-1.5 sm:text-xs"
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
                  className="min-h-[42px] rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/10 cursor-pointer disabled:opacity-50 sm:min-h-0 sm:px-2.5"
                >
                  Charger + ({revealExtraResults.length}/{revealExtraTotal})
                </button>
              )}
            <button
              type="button"
              onClick={() => setAllRevealOpen(false)}
              className="min-h-[42px] rounded-lg border border-white/10 px-3 py-1.5 text-xs text-slate-400 hover:text-white cursor-pointer sm:min-h-0 sm:px-2.5"
            >
              Réduire
            </button>
          </div>
        )}

        <AnimatePresence mode="wait" initial={false}>
          {displayedResponses.length === 0 ? (
            <motion.p
              key="empty-responses"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="py-8 text-center text-xs text-slate-400"
            >
              Aucune réponse dans cette vue.
            </motion.p>
          ) : (
            <motion.div
              key={`resp-list-${responseFilter}-${allRevealOpen ? 'search' : 'std'}`}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -2 }}
              transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
              className="space-y-4"
            >
              {/* Editorial Podium Strip (1 winner or Top 3) — borderless, hairline-divided */}
              {podiumResponses.length === 1 && (() => {
                const res = podiumResponses[0];
                const isMe = res.playerId === currentPlayerId;
                const rank = speedRankMap.get(res.playerId) ?? 1;
                const avatarSrc =
                  res.avatarUrl ||
                  (res.twitchLogin ? getFallbackAvatarSrc(res.twitchLogin) : null);

                return (
                  <motion.div
                    key={res.playerId}
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                    className={`flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-5 sm:flex-nowrap ${
                      isMe
                        ? isStreamerMode
                          ? 'rounded-lg bg-[#772CE8]/[0.07] px-3 pt-3 -mx-3'
                          : 'rounded-lg bg-amber-400/[0.05] px-3 pt-3 -mx-3'
                        : ''
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3.5">
                      <span
                        className={`w-5 shrink-0 font-display text-2xl font-extrabold leading-none tabular-nums ${
                          isStreamerMode ? 'text-[#C49BFF]' : 'text-[#E5C77A]'
                        }`}
                      >
                        {rank}
                      </span>

                      {avatarSrc ? (
                        <img
                          src={avatarSrc}
                          alt=""
                          decoding="async"
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            if (e.currentTarget.dataset.fallback) {
                              e.currentTarget.style.display = 'none';
                              return;
                            }
                            e.currentTarget.dataset.fallback = '1';
                            e.currentTarget.src = getFallbackAvatarSrc(
                              res.twitchLogin || res.nickname,
                            );
                          }}
                          className={`h-10 w-10 shrink-0 rounded-full object-cover ring-1 ${
                            isStreamerMode ? 'ring-[#A970FF]/45' : 'ring-[#E5C77A]/40'
                          }`}
                        />
                      ) : (
                        <span
                          aria-hidden="true"
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-display text-xs font-bold ring-1 ${
                            isStreamerMode
                              ? 'bg-[#772CE8]/15 text-[#E2CEFF] ring-[#A970FF]/35'
                              : 'bg-[#E5C77A]/10 text-[#F2DC9B] ring-[#E5C77A]/35'
                          }`}
                        >
                          {getInitials(res.nickname)}
                        </span>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <span className="truncate font-display text-[15px] font-bold text-white">
                            {res.nickname}
                          </span>
                          {isMe && (
                            <span
                              className={`shrink-0 text-xs font-medium ${
                                isStreamerMode ? 'text-[#C49BFF]' : 'text-[#E5C77A]'
                              }`}
                            >
                              · Vous
                            </span>
                          )}
                          {res.streak >= 2 && (
                            <span className="inline-flex shrink-0 items-center gap-0.5 font-mono text-[11px] font-semibold tabular-nums text-amber-300/90">
                              <Flame className="h-3 w-3" />×{res.streak}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-slate-400">
                          <span
                            className={`font-medium ${
                              isStreamerMode ? 'text-[#C49BFF]/90' : 'text-[#E5C77A]/90'
                            }`}
                          >
                            Le plus rapide
                          </span>
                          <span aria-hidden="true" className="mx-1.5 text-slate-600">
                            ·
                          </span>
                          <span className="text-slate-300">{res.answerText}</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-baseline gap-4">
                      <span
                        className={`font-mono text-lg font-bold tracking-tight tabular-nums ${
                          isStreamerMode ? 'text-[#D6B8FF]' : 'text-[#E5C77A]'
                        }`}
                      >
                        {formatChrono(res.responseTimeMs)}
                      </span>
                      <span className="font-mono text-xs font-semibold tabular-nums text-emerald-400/90">
                        +{res.pointsEarned} pts
                      </span>
                      {isHost && question.answerMode === 'free' && (
                        <button
                          type="button"
                          onClick={() => onOverrideAnswer(res.playerId, !res.isCorrect)}
                          className="min-h-[30px] rounded-md border border-white/12 px-2.5 py-0.5 text-[11px] font-medium text-slate-400 transition-colors hover:border-rose-400/45 hover:text-rose-300 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Annuler
                        </button>
                      )}
                    </div>
                  </motion.div>
                );
              })()}

              {podiumResponses.length >= 2 && (() => {
                const fastestMs = podiumResponses[0]?.responseTimeMs;
                return (
                  <div
                    className={`grid grid-cols-1 divide-y divide-white/[0.07] border-b border-white/[0.08] pb-4 sm:divide-x sm:divide-y-0 sm:pb-5 ${
                      podiumResponses.length === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-3'
                    }`}
                  >
                    {podiumResponses.map((res, idx) => {
                      const isMe = res.playerId === currentPlayerId;
                      const rank = speedRankMap.get(res.playerId) ?? idx + 1;
                      const avatarSrc =
                        res.avatarUrl ||
                        (res.twitchLogin ? getFallbackAvatarSrc(res.twitchLogin) : null);
                      const isFirst = idx === 0;
                      const isSecond = idx === 1;
                      const splitLabel = isFirst
                        ? 'Le plus rapide'
                        : formatTimeDelta(res.responseTimeMs, fastestMs);

                      const rankColorClass = isFirst
                        ? isStreamerMode
                          ? 'text-[#C49BFF]'
                          : 'text-[#E5C77A]'
                        : isSecond
                          ? 'text-slate-300'
                          : 'text-amber-600';

                      const avatarRingClass = isFirst
                        ? isStreamerMode
                          ? 'ring-[#A970FF]/45 bg-[#772CE8]/15 text-[#E2CEFF]'
                          : 'ring-[#E5C77A]/40 bg-[#E5C77A]/10 text-[#F2DC9B]'
                        : isSecond
                          ? 'ring-white/20 bg-white/[0.05] text-slate-200'
                          : 'ring-amber-700/40 bg-amber-700/10 text-amber-300/90';

                      return (
                        <motion.div
                          key={res.playerId}
                          initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{
                            duration: 0.2,
                            delay: prefersReducedMotion ? 0 : idx * 0.04,
                            ease: EASE_OUT_EXPO,
                          }}
                          className={`flex flex-col justify-between gap-3.5 py-3.5 first:pt-1 last:pb-1 sm:px-5 sm:py-1 sm:first:pl-0 sm:last:pr-0 ${
                            isMe
                              ? isStreamerMode
                                ? 'rounded-lg bg-[#772CE8]/[0.06] sm:rounded-none sm:bg-transparent'
                                : 'rounded-lg bg-amber-400/[0.04] sm:rounded-none sm:bg-transparent'
                              : ''
                          }`}
                        >
                          {/* Row 1: Editorial rank number + split status + points */}
                          <div className="flex items-baseline justify-between gap-3">
                            <div className="flex min-w-0 items-baseline gap-2.5">
                              <span
                                className={`font-display text-2xl font-extrabold leading-none tabular-nums ${rankColorClass}`}
                              >
                                {rank}
                              </span>
                              {splitLabel && (
                                <span
                                  className={`truncate text-xs font-medium ${
                                    isFirst
                                      ? isStreamerMode
                                        ? 'text-[#C49BFF]/90'
                                        : 'text-[#E5C77A]/90'
                                      : 'font-mono text-[11px] tabular-nums text-slate-500'
                                  }`}
                                >
                                  {splitLabel}
                                </span>
                              )}
                            </div>

                            <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-emerald-400/90">
                              +{res.pointsEarned} pts
                            </span>
                          </div>

                          {/* Row 2: Avatar + nickname + answer */}
                          <div className="flex min-w-0 items-center gap-3">
                            {avatarSrc ? (
                              <img
                                src={avatarSrc}
                                alt=""
                                decoding="async"
                                referrerPolicy="no-referrer"
                                onError={(e) => {
                                  if (e.currentTarget.dataset.fallback) {
                                    e.currentTarget.style.display = 'none';
                                    return;
                                  }
                                  e.currentTarget.dataset.fallback = '1';
                                  e.currentTarget.src = getFallbackAvatarSrc(
                                    res.twitchLogin || res.nickname,
                                  );
                                }}
                                className={`h-9 w-9 shrink-0 rounded-full object-cover ring-1 ${
                                  isFirst
                                    ? isStreamerMode
                                      ? 'ring-[#A970FF]/45'
                                      : 'ring-[#E5C77A]/40'
                                    : isSecond
                                      ? 'ring-white/20'
                                      : 'ring-amber-700/40'
                                }`}
                              />
                            ) : (
                              <span
                                aria-hidden="true"
                                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-display text-[11px] font-bold ring-1 ${avatarRingClass}`}
                              >
                                {getInitials(res.nickname)}
                              </span>
                            )}

                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`truncate font-display text-[15px] font-bold leading-tight ${
                                    isMe ? 'text-white' : 'text-slate-100'
                                  }`}
                                >
                                  {res.nickname}
                                </span>
                                {isMe && (
                                  <span
                                    className={`shrink-0 text-[11px] font-medium ${
                                      isStreamerMode ? 'text-[#C49BFF]' : 'text-[#E5C77A]'
                                    }`}
                                  >
                                    · Vous
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 truncate text-xs text-slate-400">
                                {res.answerText}
                              </p>
                            </div>
                          </div>

                          {/* Row 3: Chrono + optional host override */}
                          <div className="flex items-center justify-between gap-2 pt-0.5">
                            <span
                              className={`font-mono text-base font-bold tracking-tight tabular-nums ${
                                isFirst
                                  ? isStreamerMode
                                    ? 'text-[#D6B8FF]'
                                    : 'text-[#E5C77A]'
                                  : 'text-slate-200'
                              }`}
                            >
                              {formatChrono(res.responseTimeMs)}
                            </span>

                            {isHost && question.answerMode === 'free' && (
                              <button
                                type="button"
                                onClick={() => onOverrideAnswer(res.playerId, !res.isCorrect)}
                                className="min-h-[28px] rounded-md border border-white/12 px-2 py-0.5 text-[11px] font-medium text-slate-400 transition-colors hover:border-rose-400/45 hover:text-rose-300 whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                Annuler
                              </button>
                            )}
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>
                );
              })()}

              {!allRevealOpen && podiumResponses.length === 0 && totalResultsCount > 0 && (
                <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.02] px-4 py-3 text-xs text-slate-400">
                  <Timer className="h-4 w-4 shrink-0 text-slate-500" />
                  <span>Aucun joueur n’a validé la bonne réponse à temps.</span>
                </div>
              )}

              {/* Dedicated Current Player Summary Strip (when outside Top 3) */}
              {pinnedMyResponse && (() => {
                const myRank = speedRankMap.get(pinnedMyResponse.playerId);
                const myAvatarSrc =
                  pinnedMyResponse.avatarUrl ||
                  (pinnedMyResponse.twitchLogin
                    ? getFallbackAvatarSrc(pinnedMyResponse.twitchLogin)
                    : null);

                return (
                  <div
                    className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border px-3.5 py-2.5 text-xs sm:flex-nowrap sm:text-sm ${
                      isStreamerMode
                        ? 'border-[#A970FF]/35 bg-[#772CE8]/[0.12]'
                        : 'border-amber-400/30 bg-amber-400/[0.08]'
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <span
                        className={`w-8 shrink-0 font-mono text-xs font-extrabold tabular-nums ${
                          isStreamerMode ? 'text-[#D6B8FF]' : 'text-amber-300'
                        }`}
                      >
                        {myRank ? `#${myRank}` : '—'}
                      </span>
                      {myAvatarSrc ? (
                        <img
                          src={myAvatarSrc}
                          alt=""
                          decoding="async"
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            if (e.currentTarget.dataset.fallback) {
                              e.currentTarget.style.display = 'none';
                              return;
                            }
                            e.currentTarget.dataset.fallback = '1';
                            e.currentTarget.src = getFallbackAvatarSrc(
                              pinnedMyResponse.twitchLogin || pinnedMyResponse.nickname,
                            );
                          }}
                          className="h-7 w-7 shrink-0 rounded-lg border border-white/15 object-cover"
                        />
                      ) : (
                        <span
                          aria-hidden="true"
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border font-display text-[10px] font-extrabold ${
                            isStreamerMode
                              ? 'border-[#A970FF]/40 bg-[#772CE8]/20 text-[#E2CEFF]'
                              : 'border-amber-400/40 bg-amber-400/15 text-amber-200'
                          }`}
                        >
                          {getInitials(pinnedMyResponse.nickname)}
                        </span>
                      )}
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        <span className="truncate font-semibold text-white">
                          {pinnedMyResponse.nickname}
                        </span>
                        <span
                          className={`shrink-0 text-[11px] font-semibold ${
                            isStreamerMode ? 'text-[#C49BFF]' : 'text-amber-300'
                          }`}
                        >
                          · Vous
                        </span>
                        <span aria-hidden="true" className="hidden text-slate-600 sm:inline">
                          ·
                        </span>
                        <span className="hidden min-w-0 items-center gap-1 truncate text-xs text-slate-200 sm:inline-flex">
                          {pinnedMyResponse.isCorrect ? (
                            <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                          ) : (
                            <X className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                          )}
                          <span className="truncate">{pinnedMyResponse.answerText}</span>
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-4">
                      <span className="font-mono text-xs font-bold tabular-nums text-slate-100">
                        {formatChrono(pinnedMyResponse.responseTimeMs)}
                      </span>
                      <span
                        className={`w-10 text-right font-mono text-xs font-bold tabular-nums ${
                          pinnedMyResponse.isCorrect ? 'text-emerald-400' : 'text-slate-400'
                        }`}
                      >
                        +{pinnedMyResponse.pointsEarned}
                      </span>
                    </div>
                  </div>
                );
              })()}

              {/* Clean Aligned Ledger (No outer box, hairline dividers only) */}
              {ledgerResponses.length > 0 && (
                <div>
                  <div className="hidden grid-cols-[44px_minmax(130px,1.15fr)_minmax(110px,1.35fr)_116px_52px] items-center gap-3 border-b border-white/[0.08] px-2.5 pb-2 text-[11px] font-medium text-slate-500 sm:grid">
                    <span>Rang</span>
                    <span>Joueur</span>
                    <span>Réponse</span>
                    <span className="text-right">Chrono</span>
                    <span className="text-right">Points</span>
                  </div>

                  <ul className="max-h-[300px] divide-y divide-white/[0.05] overflow-y-auto pr-1 [scrollbar-width:thin] sm:max-h-[340px]">
                    {ledgerResponses.map((res, idx) => {
                      const isMe = res.playerId === currentPlayerId;
                      const speedRank = speedRankMap.get(res.playerId);
                      const hasTime = typeof res.responseTimeMs === 'number';
                      const speedRatio = hasTime
                        ? Math.max(0.08, Math.min(1, 1 - res.responseTimeMs! / maxQuestionMs))
                        : 0;
                      const avatarSrc =
                        res.avatarUrl ||
                        (res.twitchLogin ? getFallbackAvatarSrc(res.twitchLogin) : null);

                      const rankTextClass =
                        speedRank === 1 && res.isCorrect
                          ? 'text-[#ECCE82]'
                          : speedRank === 2 && res.isCorrect
                            ? 'text-slate-200'
                            : speedRank === 3 && res.isCorrect
                              ? 'text-amber-500'
                              : isMe
                                ? isStreamerMode
                                  ? 'text-[#C49BFF]'
                                  : 'text-amber-300'
                                : 'text-slate-500';

                      return (
                        <li
                          key={res.playerId}
                          className={`grid grid-cols-[36px_minmax(0,1fr)_auto] items-center gap-2.5 rounded-lg px-2 py-2.5 text-xs transition-colors sm:grid-cols-[44px_minmax(130px,1.15fr)_minmax(110px,1.35fr)_116px_52px] sm:gap-3 sm:px-2.5 sm:text-sm ${
                            isMe
                              ? isStreamerMode
                                ? 'bg-[#772CE8]/[0.1]'
                                : 'bg-amber-400/[0.07]'
                              : idx % 2 === 1
                                ? 'bg-white/[0.015] hover:bg-white/[0.035]'
                                : 'hover:bg-white/[0.03]'
                          }`}
                        >
                          {/* Rank */}
                          <span
                            className={`font-mono text-xs font-bold tabular-nums ${rankTextClass}`}
                          >
                            {speedRank ? `#${speedRank}` : '—'}
                          </span>

                          {/* Player */}
                          <div className="flex min-w-0 items-center gap-2.5">
                            {avatarSrc ? (
                              <img
                                src={avatarSrc}
                                alt=""
                                decoding="async"
                                referrerPolicy="no-referrer"
                                onError={(e) => {
                                  if (e.currentTarget.dataset.fallback) {
                                    e.currentTarget.style.display = 'none';
                                    return;
                                  }
                                  e.currentTarget.dataset.fallback = '1';
                                  e.currentTarget.src = getFallbackAvatarSrc(
                                    res.twitchLogin || res.nickname,
                                  );
                                }}
                                className="h-7 w-7 shrink-0 rounded-lg border border-white/10 object-cover"
                              />
                            ) : (
                              <span
                                aria-hidden="true"
                                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border font-display text-[10px] font-extrabold ${
                                  isMe
                                    ? isStreamerMode
                                      ? 'border-[#A970FF]/40 bg-[#772CE8]/20 text-[#E2CEFF]'
                                      : 'border-amber-400/35 bg-amber-400/12 text-amber-200'
                                    : 'border-white/[0.08] bg-white/[0.035] text-slate-300'
                                }`}
                              >
                                {getInitials(res.nickname)}
                              </span>
                            )}

                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`truncate font-medium ${
                                    isMe ? 'font-semibold text-white' : 'text-slate-100'
                                  }`}
                                >
                                  {res.nickname}
                                </span>
                                {isMe && (
                                  <span
                                    className={`shrink-0 text-[11px] font-semibold ${
                                      isStreamerMode ? 'text-[#C49BFF]' : 'text-amber-300'
                                    }`}
                                  >
                                    · Vous
                                  </span>
                                )}
                              </div>
                              {/* Mobile-only inline answer */}
                              <p
                                className={`mt-0.5 flex items-center gap-1 truncate text-[11px] sm:hidden ${
                                  res.isCorrect ? 'text-slate-300' : 'text-slate-500'
                                }`}
                              >
                                {res.isCorrect ? (
                                  <Check className="h-3 w-3 shrink-0 text-emerald-400" />
                                ) : (
                                  <X className="h-3 w-3 shrink-0 text-rose-400" />
                                )}
                                <span className="truncate">{res.answerText}</span>
                              </p>
                            </div>
                          </div>

                          {/* Desktop Answer Column */}
                          <div className="hidden min-w-0 items-center gap-2 sm:flex">
                            {res.isCorrect ? (
                              <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                            ) : (
                              <X className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                            )}
                            <span
                              className={`min-w-0 truncate text-[13px] ${
                                res.isCorrect ? 'text-slate-200' : 'text-slate-500'
                              }`}
                            >
                              {res.answerText}
                            </span>
                            {isHost && question.answerMode === 'free' && (
                              <button
                                type="button"
                                onClick={() => onOverrideAnswer(res.playerId, !res.isCorrect)}
                                className={`ml-auto min-h-[28px] rounded-md border px-2 py-0.5 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                  res.isCorrect
                                    ? 'border-white/12 bg-white/[0.04] text-slate-300 hover:border-rose-400/45 hover:text-rose-300'
                                    : 'border-emerald-400/35 bg-emerald-400/10 text-emerald-300 hover:bg-emerald-400/20'
                                }`}
                              >
                                {res.isCorrect ? 'Annuler' : 'Accepter'}
                              </button>
                            )}
                          </div>

                          {/* Chrono + micro-gauge */}
                          <div className="flex flex-col items-end gap-1 sm:flex-row sm:items-center sm:justify-end sm:gap-2.5">
                            {isHost && question.answerMode === 'free' && (
                              <button
                                type="button"
                                onClick={() => onOverrideAnswer(res.playerId, !res.isCorrect)}
                                className={`min-h-[32px] rounded-md border px-2 py-0.5 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer sm:hidden ${
                                  res.isCorrect
                                    ? 'border-white/12 bg-white/[0.04] text-slate-300 hover:border-rose-400/45 hover:text-rose-300'
                                    : 'border-emerald-400/35 bg-emerald-400/10 text-emerald-300 hover:bg-emerald-400/20'
                                }`}
                              >
                                {res.isCorrect ? 'Annuler' : 'Accepter'}
                              </button>
                            )}
                            <span
                              aria-hidden="true"
                              className="hidden h-[3px] w-10 overflow-hidden rounded-full bg-white/[0.07] sm:block"
                            >
                              {hasTime && (
                                <span
                                  style={{
                                    transform: `scaleX(${speedRatio})`,
                                    transformOrigin: 'left',
                                  }}
                                  className={`block h-full w-full ${
                                    res.isCorrect
                                      ? isStreamerMode
                                        ? 'bg-[#A970FF]/80'
                                        : 'bg-emerald-400/75'
                                      : 'bg-slate-500/60'
                                  }`}
                                />
                              )}
                            </span>
                            <span
                              className={`font-mono text-xs tabular-nums ${
                                hasTime
                                  ? res.isCorrect
                                    ? 'font-semibold text-slate-200'
                                    : 'text-slate-500'
                                  : 'text-slate-600'
                              }`}
                            >
                              {formatChrono(res.responseTimeMs)}
                            </span>
                            {/* Mobile points inline under chrono */}
                            <span
                              className={`font-mono text-[11px] font-bold tabular-nums sm:hidden ${
                                res.isCorrect ? 'text-emerald-400' : 'text-slate-500'
                              }`}
                            >
                              +{res.pointsEarned}
                            </span>
                          </div>

                          {/* Desktop Points */}
                          <span
                            className={`hidden text-right font-mono text-xs font-bold tabular-nums sm:block ${
                              res.isCorrect ? 'text-emerald-400' : 'text-slate-500'
                            }`}
                          >
                            +{res.pointsEarned}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
});
