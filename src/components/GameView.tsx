import { Eye, EyeOff, Lock, Radio, Send, SkipForward, Trophy } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  GUESS_LANGUAGE_CATEGORY,
  HISTORY_ORDER_CATEGORY,
  isBetaCategory,
  isFutCardQuestion,
  isGuessScoreQuestion,
  isMovieFramesQuestion,
  MATH_CATEGORY,
  ORDER_MOVIE_CATEGORY,
  ORDER_MUSIC_CATEGORY,
} from '../shared/types.ts';
import { isCountryShapeQuestion } from '../shared/countryShapeQuestions.ts';
import { isFranceMapQuestion } from '../shared/franceCities.ts';
import type {
  FutHintRevealAck,
  FutRevealKey,
  MapPinCoords,
  MovieFrameRevealAck,
  PlayerInfo,
  PlayerRoundResult,
  RoomStatePayload,
} from '../shared/types.ts';
import { isLowPowerDevice } from '../utils/perfMode.ts';
import { soundFx } from '../utils/soundFx.ts';
import { CategoryIllustration } from './CategoryIllustration.tsx';
import { HistoryNotebookFrame } from './HistoryOrderStage.tsx';
import { LeaderboardPanel } from './LeaderboardPanel.tsx';
import { MathChalkboardFrame } from './MathOrderStage.tsx';
import type { ReportQuestionContext } from './ReportModal.tsx';
import { QuestionMedia } from './QuestionMedia.tsx';

const RevealStage = lazy(() =>
  import('./RevealStage.tsx').then((m) => ({ default: m.RevealStage })),
);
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

interface GameViewProps {
  room: RoomStatePayload;
  currentPlayerId: string;
  myPlayer?: PlayerInfo | null;
  myRevealResult?: PlayerRoundResult | null;
  isHost: boolean;
  onSubmitAnswer: (payload: {
    optionIndex?: number;
    freeText?: string;
    orderedIds?: string[];
    mapPin?: MapPinCoords;
  }) => void;
  onUpdateDraft: (questionId: string, text: string) => void;
  onUpdateOrderDraft: (questionId: string, orderedIds: string[]) => void;
  onUpdateMapDraft: (questionId: string, mapPin: MapPinCoords | null) => void;
  onRevealFutHint?: (questionId: string, key: FutRevealKey) => Promise<FutHintRevealAck>;
  onRevealMovieFrame?: (questionId: string, targetCount: number) => Promise<MovieFrameRevealAck>;
  onNextQuestion: () => void;
  onCloseQuestion: () => void;
  onSkipQuestion: () => Promise<boolean> | void;
  onOverrideAnswer: (targetPlayerId: string, isCorrect: boolean) => void;
  onListRevealResults?: (params: {
    search?: string;
    offset?: number;
    limit?: number;
  }) => Promise<{ ok: boolean; results: PlayerRoundResult[]; total: number }>;
  onReportQuestion?: (ctx: ReportQuestionContext) => void;
  reportedQuestionIds?: Set<string>;
}

const OPTION_LABELS = ['A', 'B', 'C', 'D'];
const OPTION_ACCENTS = [
  'border-sky-500/35 hover:border-sky-400 hover:bg-sky-500/12',
  'border-emerald-500/35 hover:border-emerald-400 hover:bg-emerald-500/12',
  'border-amber-500/35 hover:border-amber-400 hover:bg-amber-500/12',
  'border-rose-500/35 hover:border-rose-400 hover:bg-rose-500/12',
];

function isAntiCheatBypassTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target.isContentEditable
  ) {
    return true;
  }
  return Boolean(target.closest('[data-allow-select="true"]'));
}

const QuestionTimerHud = React.memo(function QuestionTimerHud({
  questionStartedAt,
  questionEndsAt,
  paused,
  pausedRemainingMs,
  serverTime,
  defaultTimeSec,
  isStreamerMode,
  isMobilePerf,
  prefersReducedMotion,
  hasAnswered,
}: {
  questionStartedAt: number | null;
  questionEndsAt: number | null;
  paused?: boolean;
  pausedRemainingMs?: number | null;
  serverTime: number;
  defaultTimeSec: number;
  isStreamerMode: boolean;
  isMobilePerf: boolean;
  prefersReducedMotion: boolean;
  hasAnswered: boolean;
}) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const clockOffsetRef = useRef(serverTime - Date.now());
  const lastSecondTickRef = useRef<number | null>(null);

  useEffect(() => {
    clockOffsetRef.current = serverTime - Date.now();
  }, [serverTime]);

  useEffect(() => {
    lastSecondTickRef.current = null;
  }, [questionStartedAt, questionEndsAt]);

  useEffect(() => {
    if (paused) return;
    const tickMs = isMobilePerf ? 200 : 120;
    setNowMs(Date.now() + clockOffsetRef.current);
    const interval = setInterval(() => {
      if (!document.hidden) {
        setNowMs(Date.now() + clockOffsetRef.current);
      }
    }, tickMs);
    return () => clearInterval(interval);
  }, [isMobilePerf, questionEndsAt, paused]);

  const remainingMs = paused
    ? Math.max(0, pausedRemainingMs ?? 0)
    : questionEndsAt
      ? Math.max(0, questionEndsAt - nowMs)
      : 0;
  const remainingSec = Math.ceil(remainingMs / 1000);
  const totalQuestionMs =
    questionEndsAt && questionStartedAt
      ? Math.max(1000, questionEndsAt - questionStartedAt)
      : defaultTimeSec * 1000;
  const timerRatio = totalQuestionMs > 0 ? Math.max(0, Math.min(1, remainingMs / totalQuestionMs)) : 0;
  const isUrgent = !paused && remainingSec <= 5;

  useEffect(() => {
    if (hasAnswered || paused) return;
    if (remainingSec > 0 && remainingSec <= 3 && lastSecondTickRef.current !== remainingSec) {
      lastSecondTickRef.current = remainingSec;
      soundFx.playTick(true);
    }
  }, [remainingSec, hasAnswered, paused]);

  const ringCircumference = 2 * Math.PI * 18;
  const ringOffset = ringCircumference * (1 - timerRatio);

  return (
    <motion.div
      animate={
        isUrgent && !prefersReducedMotion && !isMobilePerf
          ? { scale: [1, 1.05, 1] }
          : { scale: 1 }
      }
      transition={
        isUrgent && !prefersReducedMotion && !isMobilePerf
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
          stroke={paused ? '#F59E0B' : isUrgent ? '#F43F5E' : isStreamerMode ? '#A970FF' : '#FBBF24'}
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray={ringCircumference}
          strokeDashoffset={ringOffset}
          className="transition-[stroke-dashoffset,stroke] duration-100"
        />
      </svg>
      <span
        className={`min-w-[2.2rem] text-right font-mono text-base font-extrabold tabular-nums sm:text-lg ${
          paused ? 'text-amber-400' : isUrgent ? 'text-rose-400' : 'text-white'
        }`}
      >
        {paused ? 'PAUSE' : `${remainingSec}s`}
      </span>
    </motion.div>
  );
});

const QuestionTimerRail = React.memo(function QuestionTimerRail({
  questionStartedAt,
  questionEndsAt,
  paused,
  pausedRemainingMs,
  serverTime,
  defaultTimeSec,
  isStreamerMode,
  isMobilePerf,
}: {
  questionStartedAt: number | null;
  questionEndsAt: number | null;
  paused?: boolean;
  pausedRemainingMs?: number | null;
  serverTime: number;
  defaultTimeSec: number;
  isStreamerMode: boolean;
  isMobilePerf: boolean;
}) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const clockOffsetRef = useRef(serverTime - Date.now());

  useEffect(() => {
    clockOffsetRef.current = serverTime - Date.now();
  }, [serverTime]);

  useEffect(() => {
    if (paused) return;
    const tickMs = isMobilePerf ? 200 : 120;
    setNowMs(Date.now() + clockOffsetRef.current);
    const interval = setInterval(() => {
      if (!document.hidden) {
        setNowMs(Date.now() + clockOffsetRef.current);
      }
    }, tickMs);
    return () => clearInterval(interval);
  }, [isMobilePerf, questionEndsAt, paused]);

  const remainingMs = paused
    ? Math.max(0, pausedRemainingMs ?? 0)
    : questionEndsAt
      ? Math.max(0, questionEndsAt - nowMs)
      : 0;
  const remainingSec = Math.ceil(remainingMs / 1000);
  const totalQuestionMs =
    questionEndsAt && questionStartedAt
      ? Math.max(1000, questionEndsAt - questionStartedAt)
      : defaultTimeSec * 1000;
  const timerRatio = totalQuestionMs > 0 ? Math.max(0, Math.min(1, remainingMs / totalQuestionMs)) : 0;
  const isUrgent = !paused && remainingSec <= 5;

  return (
    <div className="relative h-[3px] w-full overflow-hidden bg-white/[0.06]">
      <div
        className={`relative h-full w-full origin-left transition-transform duration-100 ${
          isUrgent ? 'bg-rose-500' : isStreamerMode ? 'bg-[#9146FF]' : 'bg-amber-400'
        }`}
        style={{ transform: `scaleX(${timerRatio})` }}
      />
    </div>
  );
});

export function GameView({
  room,
  currentPlayerId,
  myPlayer: myPlayerProp,
  myRevealResult: myRevealResultProp,
  isHost,
  onSubmitAnswer,
  onUpdateDraft,
  onUpdateOrderDraft,
  onUpdateMapDraft,
  onRevealFutHint,
  onRevealMovieFrame,
  onNextQuestion,
  onCloseQuestion,
  onSkipQuestion,
  onOverrideAnswer,
  onListRevealResults,
  onReportQuestion,
  reportedQuestionIds,
}: GameViewProps) {
  const question = room.currentQuestion;
  const reveal = room.reveal;
  const me = myPlayerProp ?? room.players.find((p) => p.id === currentPlayerId) ?? null;
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [isMobilePerf] = useState(() => isLowPowerDevice());

  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [freeDraft, setFreeDraft] = useState('');
  const [submittedFreeText, setSubmittedFreeText] = useState<string | null>(null);
  const [submittedOrderIds, setSubmittedOrderIds] = useState<string[] | null>(null);
  const draftOrderIdsRef = useRef<{ questionId: string; ids: string[] } | null>(null);
  const [submittedMapPin, setSubmittedMapPin] = useState<MapPinCoords | null>(null);
  const [historyPencilStep, setHistoryPencilStep] = useState(0);
  const [skipping, setSkipping] = useState(false);
  const [isClosingSoon, setIsClosingSoon] = useState(false);
  const clockOffsetRef = useRef(0);
  const revealedQuestionIdRef = useRef<string | null>(null);

  useEffect(() => {
    clockOffsetRef.current = room.serverTime - Date.now();
  }, [room.serverTime]);

  useEffect(() => {
    if (room.phase !== 'QUESTION') {
      setSkipping(false);
    }
  }, [room.phase]);

  useEffect(() => {
    if (!question) return;
    setSelectedOption(null);
    setFreeDraft('');
    setSubmittedFreeText(null);
    setSubmittedOrderIds(null);
    draftOrderIdsRef.current = null;
    setSubmittedMapPin(null);
    setHistoryPencilStep(0);
    setSkipping(false);
    setIsClosingSoon(false);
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
      if (question?.answerMode === 'order' || Boolean(reveal.orderResults?.length)) {
        return;
      }
      if (myRevealResult.isCorrect) {
        soundFx.playCorrect();
      } else if (myRevealResult.pointsEarned > 0) {
        soundFx.playPartial();
      } else {
        soundFx.playWrong();
      }
    }
  }, [room.phase, reveal, myRevealResult, question?.answerMode]);

  useEffect(() => {
    if (room.phase !== 'QUESTION' || !room.questionEndsAt) {
      setIsClosingSoon(false);
      return;
    }
    const nowSynced = Date.now() + clockOffsetRef.current;
    const delayMs = Math.max(0, room.questionEndsAt - 900 - nowSynced);
    if (delayMs === 0) {
      setIsClosingSoon(true);
      return;
    }
    setIsClosingSoon(false);
    const timer = setTimeout(() => {
      setIsClosingSoon(true);
    }, delayMs);
    return () => clearTimeout(timer);
  }, [room.phase, room.questionEndsAt, room.serverTime]);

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
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement ||
        (e.target instanceof HTMLElement && e.target.isContentEditable)
      ) {
        return;
      }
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

  const hasAnswered =
    Boolean(me?.hasAnsweredCurrent) ||
    selectedOption !== null ||
    submittedFreeText !== null ||
    submittedOrderIds !== null ||
    submittedMapPin !== null;

  useEffect(() => {
    if (
      !question ||
      room.phase !== 'QUESTION' ||
      question.answerMode !== 'free' ||
      isGuessScoreQuestion(question) ||
      hasAnswered
    ) {
      return;
    }
    if (isClosingSoon) {
      onUpdateDraft(question.id, freeDraft);
      return;
    }
    const timer = setTimeout(() => {
      onUpdateDraft(question.id, freeDraft);
    }, 700);
    return () => clearTimeout(timer);
  }, [
    room.phase,
    question?.id,
    question?.answerMode,
    hasAnswered,
    freeDraft,
    isClosingSoon,
    onUpdateDraft,
  ]);

  useEffect(() => {
    if (room.phase === 'QUESTION') {
      void import('./RevealStage.tsx').catch(() => {});
    }
  }, [room.phase]);

  const handleLocalOrderDraftChange = useCallback((qId: string, orderedIds: string[]) => {
    draftOrderIdsRef.current = { questionId: qId, ids: orderedIds };
    setHistoryPencilStep((s) => s + 1);
  }, []);

  const handleSubmitOrder = useCallback(
    (orderedIds: string[]) => {
      if (room.phase !== 'QUESTION' || hasAnswered) return;
      setSubmittedOrderIds(orderedIds);
      onSubmitAnswer({ orderedIds });
    },
    [room.phase, hasAnswered, onSubmitAnswer],
  );

  const handleSubmitMapPin = useCallback(
    (mapPin: MapPinCoords) => {
      if (room.phase !== 'QUESTION' || hasAnswered) return;
      setSubmittedMapPin(mapPin);
      onSubmitAnswer({ mapPin });
    },
    [room.phase, hasAnswered, onSubmitAnswer],
  );

  const handleSubmitGuessScore = useCallback(
    (formattedScore: string) => {
      if (room.phase !== 'QUESTION' || hasAnswered) return;
      const trimmed = formattedScore.trim();
      if (!trimmed) return;
      setSubmittedFreeText(trimmed);
      onSubmitAnswer({ freeText: trimmed });
    },
    [room.phase, hasAnswered, onSubmitAnswer],
  );

  const handleChooseOption = useCallback(
    (idx: number) => {
      if (room.phase !== 'QUESTION' || hasAnswered) return;
      setSelectedOption(idx);
      onSubmitAnswer({ optionIndex: idx });
    },
    [room.phase, hasAnswered, onSubmitAnswer],
  );

  // Keyboard shortcuts (A-D or 1-4) for fast QCM answering on desktop
  useEffect(() => {
    if (
      !question ||
      room.phase !== 'QUESTION' ||
      hasAnswered ||
      question.answerMode !== 'qcm' ||
      !question.options?.length
    ) {
      return;
    }
    const optionCount = question.options.length;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (document.querySelector('[role="dialog"]')) return;
      const key = e.key.toLowerCase();
      let idx = -1;
      if (key === '1' || key === 'a') idx = 0;
      else if (key === '2' || key === 'b') idx = 1;
      else if (key === '3' || key === 'c') idx = 2;
      else if (key === '4' || key === 'd') idx = 3;
      if (idx >= 0 && idx < optionCount) {
        e.preventDefault();
        handleChooseOption(idx);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [question, room.phase, hasAnswered, handleChooseOption]);

  if (!question) return null;

  const isStreamerMode = room.mode === 'streamer';
  const hideChoiceLive = isStreamerMode && room.settings?.hideStreamerChoice !== false;
  const connectedCount = room.connectedPlayersCount ?? room.players.filter((p) => p.connected).length;
  const answeredCount = room.answeredPlayersCount ?? room.players.filter((p) => p.hasAnsweredCurrent).length;

  const handleSubmitFree = (e: React.FormEvent) => {
    e.preventDefault();
    if (room.phase !== 'QUESTION' || hasAnswered) return;
    const trimmed = freeDraft.trim();
    if (!trimmed) return;
    setSubmittedFreeText(trimmed);
    onSubmitAnswer({ freeText: trimmed });
  };

  const handleCloseRound = () => {
    if (!isHost || room.phase !== 'QUESTION') return;
    if (question.answerMode === 'free' && !isGuessScoreQuestion(question) && !hasAnswered) {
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
    Promise.resolve(onSkipQuestion())
      .then((ok) => {
        if (ok === false) {
          setSkipping(false);
        }
      })
      .catch(() => {
        setSkipping(false);
      });
  };

  const difficultyMeta =
    question.difficulty === 'facile'
      ? { label: 'Facile', textClass: 'text-emerald-400' }
      : question.difficulty === 'difficile'
        ? { label: 'Difficile', textClass: 'text-rose-400' }
        : { label: 'Moyen', textClass: 'text-amber-300' };

  return (
    <main className="relative z-10 mx-auto w-full min-w-0 max-w-6xl flex-1 px-3 py-3 pb-6 sm:px-6 sm:py-6 lg:py-8">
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
                ) : isGuessScoreQuestion(question) ? (
                  <>
                    Chat Twitch : envoyez le score exact (ex :{' '}
                    <strong className="font-mono font-bold text-[#C49BFF]">2-1</strong> ou{' '}
                    <strong className="font-mono font-bold text-[#C49BFF]">2 1</strong>)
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
                  className="streamer-btn-secondary inline-flex min-h-[42px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer sm:min-h-[34px] sm:py-1"
                >
                  <Lock className="h-3 w-3 text-[#C49BFF]" />
                  <span>Clôturer la manche</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Main Question Metadata + Actions + Circular Countdown */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:flex-nowrap sm:gap-4 sm:px-5 sm:py-3.5">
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
                <CategoryIllustration
                  category={question.category}
                  className="h-5 w-5 shrink-0"
                />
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
                    : question.answerMode === 'map'
                      ? 'Carte'
                      : isGuessScoreQuestion(question)
                        ? 'Score exact'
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
                className="group inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-2.5 text-xs font-medium text-slate-300 transition-colors hover:border-white/25 hover:bg-white/[0.09] hover:text-white disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer sm:h-9 sm:min-h-0 sm:min-w-0 sm:px-3"
              >
                <SkipForward className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5" />
                <span className="hidden sm:inline">Passer</span>
              </button>
            )}

            {room.phase === 'QUESTION' && (
              <QuestionTimerHud
                questionStartedAt={room.questionStartedAt}
                questionEndsAt={room.questionEndsAt}
                paused={room.paused}
                pausedRemainingMs={room.pausedRemainingMs}
                serverTime={room.serverTime}
                defaultTimeSec={
                  question?.answerMode === 'order'
                    ? (room.settings?.orderTimeSec ?? 30)
                    : question?.answerMode === 'map' ||
                        (question && (isFutCardQuestion(question) || isGuessScoreQuestion(question)))
                      ? Math.max(20, room.settings?.timePerQuestion ?? 20)
                      : question?.mediaType === 'audio' || question?.mediaType === 'video'
                        ? (room.settings?.mediaTimeSec ?? 25)
                        : (room.settings?.timePerQuestion ?? 20)
                }
                isStreamerMode={isStreamerMode}
                isMobilePerf={isMobilePerf}
                prefersReducedMotion={prefersReducedMotion}
                hasAnswered={Boolean(me?.hasAnsweredCurrent)}
              />
            )}
          </div>
        </div>

        {/* Seamless Edge-to-Edge Live Timer Rail */}
        {room.phase === 'QUESTION' && (
          <QuestionTimerRail
            questionStartedAt={room.questionStartedAt}
            questionEndsAt={room.questionEndsAt}
            paused={room.paused}
            pausedRemainingMs={room.pausedRemainingMs}
            serverTime={room.serverTime}
            defaultTimeSec={
              question?.answerMode === 'order'
                ? (room.settings?.orderTimeSec ?? 30)
                : question?.answerMode === 'map' ||
                    (question && (isFutCardQuestion(question) || isGuessScoreQuestion(question)))
                  ? Math.max(20, room.settings?.timePerQuestion ?? 20)
                  : question?.mediaType === 'audio' || question?.mediaType === 'video'
                    ? (room.settings?.mediaTimeSec ?? 25)
                    : (room.settings?.timePerQuestion ?? 20)
            }
            isStreamerMode={isStreamerMode}
            isMobilePerf={isMobilePerf}
          />
        )}
      </header>

      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-12">
        {/* Left: Question / Reveal Stage (8 cols) */}
        <section className="min-w-0 space-y-4 sm:space-y-5 lg:col-span-8">
          <AnimatePresence mode="wait" initial={false}>
            {room.phase === 'REVEAL' && reveal ? (
              <Suspense
                fallback={
                  <div className="min-h-[340px] rounded-2xl border border-white/10 bg-[#0A0E17]/70" />
                }
              >
                <RevealStage
                  key={`reveal-${reveal.questionId}`}
                  room={room}
                  question={question}
                  reveal={reveal}
                  currentPlayerId={currentPlayerId}
                  myRevealResult={myRevealResult}
                  isHost={isHost}
                  isStreamerMode={isStreamerMode}
                  hideChoiceLive={hideChoiceLive}
                  selectedOption={selectedOption}
                  submittedFreeText={submittedFreeText}
                  submittedOrderIds={
                    submittedOrderIds ??
                    (draftOrderIdsRef.current?.questionId === question.id
                      ? draftOrderIdsRef.current.ids
                      : null)
                  }
                  submittedMapPin={submittedMapPin}
                  hasAnswered={hasAnswered}
                  onUpdateOrderDraft={onUpdateOrderDraft}
                  onSubmitOrder={handleSubmitOrder}
                  onNextQuestion={onNextQuestion}
                  onOverrideAnswer={onOverrideAnswer}
                  onListRevealResults={onListRevealResults}
                  onReportQuestion={
                    onReportQuestion
                      ? () => {
                          let fallbackAnswer: string | undefined;
                          if (myRevealResult?.answerText && myRevealResult.answerText.trim()) {
                            fallbackAnswer = myRevealResult.answerText.trim();
                          } else if (question.answerMode === 'qcm' && selectedOption !== null && question.options?.[selectedOption]) {
                            fallbackAnswer = question.options[selectedOption];
                          } else if (question.answerMode === 'free' && submittedFreeText?.trim()) {
                            fallbackAnswer = submittedFreeText.trim();
                          } else if (question.answerMode === 'order') {
                            const ordIds =
                              submittedOrderIds ??
                              (draftOrderIdsRef.current?.questionId === question.id
                                ? draftOrderIdsRef.current.ids
                                : null);
                            if (ordIds && ordIds.length > 0 && question.orderItems) {
                              const byId = new Map(question.orderItems.map((it) => [it.id, it.title]));
                              const mapped = ordIds.map((id) => byId.get(id)).filter(Boolean);
                              if (mapped.length > 0) fallbackAnswer = mapped.join(' › ');
                            }
                          } else if (question.answerMode === 'map' && submittedMapPin) {
                            fallbackAnswer = `${submittedMapPin.lat.toFixed(1)}, ${submittedMapPin.lng.toFixed(1)}`;
                          }
                          onReportQuestion({
                            id: question.id,
                            shortId: question.shortId,
                            prompt: question.prompt,
                            category: question.category,
                            difficulty: question.difficulty ?? 'moyen',
                            answerMode: question.answerMode,
                            expectedAnswer: reveal.correctAnswerDisplay,
                            userAnswer: fallbackAnswer,
                            userAnswerCorrect: myRevealResult ? Boolean(myRevealResult.isCorrect) : null,
                          });
                        }
                      : undefined
                  }
                  isQuestionReported={Boolean(reportedQuestionIds?.has(question.id))}
                />
              </Suspense>
            ) : (
              <motion.div
                key={`question-${question.id}`}
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.99 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.99 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                onCopy={(e) => {
                  if (!isAntiCheatBypassTarget(e.target)) e.preventDefault();
                }}
                onCut={(e) => {
                  if (!isAntiCheatBypassTarget(e.target)) e.preventDefault();
                }}
                onContextMenu={(e) => {
                  if (!isAntiCheatBypassTarget(e.target)) e.preventDefault();
                }}
                onDragStart={(e) => {
                  if (!isAntiCheatBypassTarget(e.target)) e.preventDefault();
                }}
                className={
                  question.category === MATH_CATEGORY || question.category === HISTORY_ORDER_CATEGORY
                    ? 'min-w-0 select-none [-webkit-touch-callout:none]'
                    : `${isStreamerMode ? 'streamer-surface' : 'arcade-surface'} min-w-0 select-none rounded-2xl p-4 [-webkit-touch-callout:none] sm:p-7`
                }
              >
                {(() => {
                  const isMathBoard = question.category === MATH_CATEGORY;
                  const isHistoryNotebook = question.category === HISTORY_ORDER_CATEGORY;
                  const innerContent = (
                    <>
            <div className="flex items-start justify-between gap-3">
              <h1
                className={
                  isMathBoard
                    ? 'math-chalk-text min-w-0 flex-1 select-none text-xl font-bold leading-snug text-white break-words sm:text-[26px] [text-wrap:balance]'
                    : isHistoryNotebook
                      ? 'font-ink-script min-w-0 flex-1 select-none text-2xl font-bold leading-snug text-[#14347D] break-words sm:text-[31px] [text-wrap:balance]'
                      : 'font-display min-w-0 flex-1 select-none text-lg font-bold leading-snug text-white break-words sm:text-2xl [text-wrap:balance]'
                }
              >
                {question.prompt}
              </h1>
              <span
                data-allow-select="true"
                title="Identifiant de la question"
                className={`mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-md border px-1.5 py-0.5 font-sans text-[11px] font-extrabold tracking-[0.1em] tabular-nums select-all sm:gap-1.5 sm:px-2 sm:py-1 sm:text-[13px] sm:tracking-[0.12em] ${
                  isMathBoard
                    ? 'border-white/30 bg-black/40 text-white'
                    : isHistoryNotebook
                      ? 'border-[#1E3A8A]/35 bg-white/95 text-[#0F172A] shadow-xs'
                      : isStreamerMode
                        ? 'border-[#A970FF]/50 bg-[#1B1530] text-white'
                        : 'border-white/25 bg-white/[0.1] text-white'
                }`}
              >
                <span
                  className={`text-[10px] font-bold tracking-normal ${
                    isHistoryNotebook ? 'text-[#475569]' : 'text-slate-300'
                  }`}
                >
                  ID
                </span>
                <span>{question.shortId ?? question.id}</span>
              </span>
            </div>
            {question.author && (
              <p
                className={`mt-1.5 text-xs ${
                  isMathBoard
                    ? 'math-chalk-text text-white/75'
                    : isHistoryNotebook
                      ? 'font-ink text-sm text-[#475569]'
                      : isStreamerMode
                        ? 'text-[#ADADB8]'
                        : 'text-slate-400'
                }`}
              >
                Question proposée par{' '}
                <span
                  className={`font-semibold ${
                    isMathBoard
                      ? 'text-white'
                      : isHistoryNotebook
                        ? 'text-[#14347D]'
                        : isStreamerMode
                          ? 'text-[#D4B8FF]'
                          : 'text-slate-200'
                  }`}
                >
                  {question.author}
                </span>
              </p>
            )}

            {isCountryShapeQuestion(question) && question.shapeCountryId && (
              <Suspense
                fallback={
                  <div className="mt-4 h-[280px] rounded-xl border border-[#6B563E]/40 bg-[#DFD7C2]/30" />
                }
              >
                <CountryShapeStage
                  countryId={question.shapeCountryId}
                  phase={room.phase}
                  hasAnswered={hasAnswered}
                />
              </Suspense>
            )}

            {isFutCardQuestion(question) && question.futCardClues && (
              <Suspense
                fallback={
                  <div className="mx-auto mt-4 h-[396px] w-[266px] rounded-2xl bg-amber-500/10 sm:h-[464px] sm:w-[318px]" />
                }
              >
                <FutCardStage
                  questionId={question.id}
                  clues={question.futCardClues}
                  hasAnswered={hasAnswered}
                  onRevealHint={onRevealFutHint}
                />
              </Suspense>
            )}

            {isGuessScoreQuestion(question) && question.guessScoreMatch && (
              <Suspense
                fallback={
                  <div className="mx-auto mt-4 h-[230px] w-full max-w-[640px] rounded-xl border border-white/10 bg-[#0C111E]" />
                }
              >
                <GuessScoreStage
                  questionId={question.id}
                  match={question.guessScoreMatch}
                  streamerMode={isStreamerMode}
                  hasAnswered={hasAnswered}
                  hideChoiceLive={hideChoiceLive}
                  submittedScoreText={submittedFreeText}
                  onDraftChange={onUpdateDraft}
                  onSubmitScore={handleSubmitGuessScore}
                />
              </Suspense>
            )}

            {isMovieFramesQuestion(question) && question.movieFrameClues && (
              <Suspense
                fallback={
                  <div className="mx-auto mt-4 aspect-[16/9] w-full max-w-[740px] rounded-xl border border-white/[0.08] bg-[#070A12]" />
                }
              >
                <MovieFramesStage
                  roomCode={room.code}
                  playerId={currentPlayerId}
                  questionId={question.id}
                  clues={question.movieFrameClues}
                  hasAnswered={hasAnswered}
                  streamerMode={isStreamerMode}
                  onRevealFrame={onRevealMovieFrame}
                />
              </Suspense>
            )}

            {question.mediaType !== 'none' && question.mediaUrl && (
              <div className="mt-4 sm:mt-5">
                <QuestionMedia
                  key={question.id}
                  questionId={question.id}
                  mediaType={question.mediaType}
                  mediaUrl={question.mediaUrl}
                  streamerMode={isStreamerMode}
                  presentation={
                    question.category === GUESS_LANGUAGE_CATEGORY ? 'speech-bubble' : 'default'
                  }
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
                      : 'border-amber-400 bg-amber-400/15 text-amber-100 shadow-[0_3px_0_rgba(0,0,0,0.65)]';
                  }

                  return (
                    <motion.button
                      key={idx}
                      type="button"
                      disabled={room.phase !== 'QUESTION' || hasAnswered}
                      onClick={() => handleChooseOption(idx)}
                      whileHover={!isMobilePerf && room.phase === 'QUESTION' && !hasAnswered ? { y: -1 } : undefined}
                      whileTap={room.phase === 'QUESTION' && !hasAnswered ? { y: 1, scale: 0.99 } : undefined}
                      className={`relative flex min-h-[56px] flex-col justify-center overflow-hidden rounded-xl border px-3.5 py-3.5 text-left transition-colors sm:min-h-[52px] sm:px-4 sm:py-4 ${stateStyle} ${
                        room.phase === 'QUESTION' && !hasAnswered ? 'cursor-pointer' : 'cursor-default'
                      }`}
                    >
                      <div className="relative z-10 flex w-full items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3 sm:gap-3.5">
                          <span
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-extrabold ${
                              showSelectedLive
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
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            )}

            {/* Free Text Input */}
            {question.answerMode === 'free' && !isGuessScoreQuestion(question) && (
              <div className="mt-4 sm:mt-6">
                {room.phase === 'QUESTION' && !hasAnswered && (
                  <div>
                    <form onSubmit={handleSubmitFree} className="flex flex-col gap-2.5 sm:flex-row sm:gap-3">
                      <input
                        type="text"
                        autoFocus={!isMobilePerf}
                        enterKeyHint="send"
                        autoComplete="off"
                        autoCorrect="off"
                        spellCheck={false}
                        maxLength={140}
                        value={freeDraft}
                        onChange={(e) => setFreeDraft(e.target.value)}
                        onBlur={() => {
                          if (room.phase === 'QUESTION' && !hasAnswered) {
                            onUpdateDraft(question.id, freeDraft);
                          }
                        }}
                        placeholder="Tapez votre réponse ici..."
                        className={`min-h-[48px] min-w-0 flex-1 select-text rounded-xl border px-4 py-3 text-base text-white placeholder:text-slate-500 focus:outline-none ${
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
                        } inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-extrabold disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer sm:min-h-[48px] sm:w-auto`}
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

            {/* Range dans l'ordre (Mathématiques, Musique ou Général / Pays) */}
            {question.answerMode === 'order' && question.orderItems && (
              <Suspense
                fallback={
                  <div className="mt-5 h-64 rounded-xl border border-white/10 bg-[#0A0E17]/70" />
                }
              >
                {question.category === MATH_CATEGORY ? (
                  <MathOrderStage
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
                    onLocalDraftChange={handleLocalOrderDraftChange}
                    onUpdateDraft={onUpdateOrderDraft}
                    onSubmitOrder={handleSubmitOrder}
                  />
                ) : question.category === HISTORY_ORDER_CATEGORY ? (
                  <HistoryOrderStage
                    questionId={question.id}
                    prompt={question.prompt}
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
                    onLocalDraftChange={handleLocalOrderDraftChange}
                    onUpdateDraft={onUpdateOrderDraft}
                    onSubmitOrder={handleSubmitOrder}
                  />
                ) : question.category === ORDER_MOVIE_CATEGORY ||
                Boolean(question.orderMovieTheme) ? (
                  <OrderMovieStage
                    questionId={question.id}
                    prompt={question.prompt}
                    genreLabel={question.orderGenreLabel}
                    orderCriterion={question.orderCriterion}
                    movieTheme={question.orderMovieTheme}
                    items={question.orderItems}
                    phase={room.phase}
                    hasAnswered={hasAnswered}
                    streamerMode={isStreamerMode}
                    hideChoiceLive={hideChoiceLive}
                    revealOrderResults={reveal?.orderResults}
                    mySubmittedOrderIds={
                      myRevealResult?.submittedOrderIds ?? submittedOrderIds ?? undefined
                    }
                    onLocalDraftChange={handleLocalOrderDraftChange}
                    onUpdateDraft={onUpdateOrderDraft}
                    onSubmitOrder={handleSubmitOrder}
                  />
                ) : question.category === ORDER_MUSIC_CATEGORY ||
                question.orderItems.some((item) => Boolean(item.previewUrl)) ? (
                  <OrderMusicStage
                    questionId={question.id}
                    genreLabel={question.orderGenreLabel}
                    orderCriterion={question.orderCriterion}
                    items={question.orderItems}
                    phase={room.phase}
                    hasAnswered={hasAnswered}
                    streamerMode={isStreamerMode}
                    hideChoiceLive={hideChoiceLive}
                    revealOrderResults={reveal?.orderResults}
                    mySubmittedOrderIds={
                      myRevealResult?.submittedOrderIds ?? submittedOrderIds ?? undefined
                    }
                    onLocalDraftChange={handleLocalOrderDraftChange}
                    onUpdateDraft={onUpdateOrderDraft}
                    onSubmitOrder={handleSubmitOrder}
                  />
                ) : (
                  <OrderGeneralStage
                    questionId={question.id}
                    prompt={question.prompt}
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
                    onLocalDraftChange={handleLocalOrderDraftChange}
                    onUpdateDraft={onUpdateOrderDraft}
                    onSubmitOrder={handleSubmitOrder}
                  />
                )}
              </Suspense>
            )}

            {/* Carte du monde / Villes de France */}
            {question.answerMode === 'map' && (
              <Suspense
                fallback={
                  <div className="mt-4 h-[340px] rounded-xl border border-[#6B563E]/40 bg-[#251D15]" />
                }
              >
                {isFranceMapQuestion(question) ? (
                  <FranceMapPinStage
                    questionId={question.id}
                    phase={room.phase}
                    hasAnswered={hasAnswered}
                    streamerMode={isStreamerMode}
                    submittedPin={submittedMapPin}
                    toleranceKm={question.mapToleranceKm}
                    isClosingSoon={isClosingSoon}
                    onUpdateMapDraft={onUpdateMapDraft}
                    onSubmitMapPin={handleSubmitMapPin}
                  />
                ) : (
                  <WorldMapPinStage
                    questionId={question.id}
                    phase={room.phase}
                    hasAnswered={hasAnswered}
                    streamerMode={isStreamerMode}
                    submittedPin={submittedMapPin}
                    isClosingSoon={isClosingSoon}
                    onUpdateMapDraft={onUpdateMapDraft}
                    onSubmitMapPin={handleSubmitMapPin}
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

            {me && (
              <div className="mt-4 flex items-center justify-between gap-3 lg:hidden">
                <a
                  href="#live-leaderboard"
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 py-1 font-mono text-[11px] font-semibold tabular-nums transition-colors ${
                    isMathBoard
                      ? 'border-white/15 bg-black/25 text-white/90 hover:bg-black/40'
                      : isHistoryNotebook
                        ? 'border-[#1E3A8A]/25 bg-white/85 text-[#14347D] hover:bg-white'
                        : isStreamerMode
                          ? 'border-[#9146FF]/28 bg-[#120E1E] text-[#D8D6E8] hover:border-[#A970FF]/55'
                          : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/[0.08] hover:text-white'
                  }`}
                >
                  <Trophy
                    className={`h-3 w-3 shrink-0 ${
                      isHistoryNotebook
                        ? 'text-[#B45309]'
                        : isStreamerMode
                          ? 'text-[#C49BFF]'
                          : 'text-amber-400'
                    }`}
                  />
                  <span>{me.score} pts</span>
                  <span aria-hidden="true" className="opacity-45">·</span>
                  <span>Classement ↓</span>
                </a>
              </div>
            )}
                    </>
                  );

                  return isMathBoard ? (
                    <MathChalkboardFrame>{innerContent}</MathChalkboardFrame>
                  ) : isHistoryNotebook ? (
                    <HistoryNotebookFrame
                      pencilActive={hasAnswered}
                      pencilStep={historyPencilStep}
                    >
                      {innerContent}
                    </HistoryNotebookFrame>
                  ) : (
                    innerContent
                  );
                })()}
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        {/* Right: Live Leaderboard (4 cols) */}
        <div id="live-leaderboard" className="min-w-0 scroll-mt-4 lg:col-span-4">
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
