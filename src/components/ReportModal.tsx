import {
  AlertTriangle,
  Bug,
  Check,
  ChevronRight,
  Flag,
  ImageOff,
  Loader2,
  Send,
  Tag,
  WifiOff,
  Wrench,
  X,
  VolumeX,
  Gamepad2,
  Monitor,
  Tv,
  MessageSquareWarning,
  BarChart3,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ALL_CATEGORIES,
  ALL_DIFFICULTIES,
  BUG_REPORT_CATEGORIES,
  QUESTION_REPORT_REASONS,
} from '../shared/types.ts';
import type {
  AnswerMode,
  BugReportCategory,
  QuestionDifficulty,
  QuestionReportReason,
  ReportClientMeta,
  ReportType,
  RoomPhase,
} from '../shared/types.ts';
import { collectClientDiagnostics, formatClientMetaSummary } from '../utils/clientDiagnostics.ts';

export interface ReportQuestionContext {
  id: string;
  shortId?: string;
  prompt: string;
  category: string;
  difficulty: QuestionDifficulty;
  answerMode: AnswerMode;
  expectedAnswer?: string;
  userAnswer?: string;
  userAnswerCorrect?: boolean | null;
}

interface ReportModalProps {
  open: boolean;
  type: ReportType;
  streamerMode?: boolean;
  roomCode?: string | null;
  gamePhase?: RoomPhase;
  reporterNickname?: string | null;
  question?: ReportQuestionContext | null;
  onClose: () => void;
  onSubmitted?: (payload: { type: ReportType; questionId?: string; refCode: string }) => void;
}

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

const QUESTION_REASON_ICONS: Record<QuestionReportReason, React.ReactNode> = {
  wrong_answer: <AlertTriangle className="h-4 w-4" />,
  wrong_category: <Tag className="h-4 w-4" />,
  wrong_difficulty: <BarChart3 className="h-4 w-4" />,
  typo_clarity: <MessageSquareWarning className="h-4 w-4" />,
  broken_media: <ImageOff className="h-4 w-4" />,
  other: <Wrench className="h-4 w-4" />,
};

const BUG_CATEGORY_ICONS: Record<BugReportCategory, React.ReactNode> = {
  display: <Monitor className="h-4 w-4" />,
  audio_media: <VolumeX className="h-4 w-4" />,
  gameplay: <Gamepad2 className="h-4 w-4" />,
  connection: <WifiOff className="h-4 w-4" />,
  twitch: <Tv className="h-4 w-4" />,
  other: <Bug className="h-4 w-4" />,
};

const DIFFICULTY_LABELS: Record<QuestionDifficulty, string> = {
  facile: 'Facile',
  moyen: 'Moyen',
  difficile: 'Difficile',
};

export function ReportModal({
  open,
  type,
  streamerMode = false,
  roomCode,
  gamePhase,
  reporterNickname,
  question,
  onClose,
  onSubmitted,
}: ReportModalProps) {
  const prefersReducedMotion = useReducedMotion();
  const [selectedReasons, setSelectedReasons] = useState<string[]>([]);
  const [suggestedCategory, setSuggestedCategory] = useState<string>('');
  const [suggestedDifficulty, setSuggestedDifficulty] = useState<QuestionDifficulty | ''>('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const isQuestion = type === 'question' && Boolean(question);

  useEffect(() => {
    if (!open) return;
    setSelectedReasons([]);
    setSuggestedCategory('');
    setSuggestedDifficulty('');
    setMessage('');
    setSubmitting(false);
    setError(null);
    setSubmittedRef(null);
  }, [open, type, question?.id]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, submitting, onClose]);

  const toggleReason = (id: string) => {
    setError(null);
    if (isQuestion) {
      setSelectedReasons((prev) =>
        prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
      );
    } else {
      setSelectedReasons([id]);
    }
  };

  const hasWrongCategory = isQuestion && selectedReasons.includes('wrong_category');
  const hasWrongDifficulty = isQuestion && selectedReasons.includes('wrong_difficulty');
  const hasWrongAnswer = isQuestion && selectedReasons.includes('wrong_answer');

  const maxMessageLen = isQuestion ? 600 : 1000;
  const trimmedMsg = message.trim();

  const canSubmit = useMemo(() => {
    if (submitting) return false;
    if (selectedReasons.length === 0) return false;
    if (!isQuestion && trimmedMsg.length < 8) return false;
    return true;
  }, [submitting, selectedReasons.length, isQuestion, trimmedMsg.length]);

  const categoryChoices = useMemo(
    () =>
      question
        ? ALL_CATEGORIES.filter((cat) => cat !== question.category)
        : ALL_CATEGORIES,
    [question],
  );

  const pageLabel = useMemo(() => {
    if (typeof window === 'undefined') return '/';
    return `${window.location.pathname}${window.location.search}`.slice(0, 120) || '/';
  }, [open]);

  const clientMeta = useMemo<ReportClientMeta>(() => {
    if (!open) return {};
    return collectClientDiagnostics(gamePhase);
  }, [open, gamePhase]);

  const viewportLabel = clientMeta.viewport || '';
  const diagnosticSummary = useMemo(() => formatClientMetaSummary(clientMeta), [clientMeta]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedReasons.length === 0) {
      setError(
        isQuestion
          ? 'Choisissez au moins un motif ci-dessus.'
          : 'Sélectionnez le type de bug rencontré.',
      );
      return;
    }
    if (!isQuestion && trimmedMsg.length < 8) {
      setError('Décrivez le bug en quelques mots (8 caractères minimum).');
      textareaRef.current?.focus();
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const payload: Record<string, unknown> = {
        type: isQuestion ? 'question' : 'bug',
        reasons: selectedReasons,
        message: trimmedMsg,
        roomCode: roomCode ?? undefined,
        pagePath: pageLabel,
        reporterNickname: reporterNickname ?? undefined,
        viewport: viewportLabel || undefined,
      };
      if (isQuestion && question) {
        payload.questionId = question.id;
        payload.questionShortId = question.shortId;
        payload.questionPrompt = question.prompt;
        payload.questionCategory = question.category;
        payload.questionDifficulty = question.difficulty;
        payload.questionAnswerMode = question.answerMode;
        payload.questionExpectedAnswer = question.expectedAnswer;
        if (question.userAnswer) {
          payload.userAnswer = question.userAnswer;
        }
        if (typeof question.userAnswerCorrect === 'boolean') {
          payload.userAnswerCorrect = question.userAnswerCorrect;
        } else {
          payload.userAnswerCorrect = null;
        }
        if (hasWrongCategory && suggestedCategory) {
          payload.suggestedCategory = suggestedCategory;
        }
        if (hasWrongDifficulty && suggestedDifficulty) {
          payload.suggestedDifficulty = suggestedDifficulty;
        }
      } else {
        payload.clientMeta = clientMeta;
      }

      const res = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        refCode?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || 'Impossible d’envoyer le signalement.');
        setSubmitting(false);
        return;
      }
      const refCode = data.refCode || 'SIG-OK';
      setSubmittedRef(refCode);
      setSubmitting(false);
      onSubmitted?.({
        type: isQuestion ? 'question' : 'bug',
        questionId: question?.id,
        refCode,
      });
    } catch {
      setError('Connexion au serveur impossible. Réessayez.');
      setSubmitting(false);
    }
  };

  const accentBorder = streamerMode ? 'border-[#8945F0]' : 'border-amber-400';
  const accentBg = streamerMode ? 'bg-[#772CE8]/18' : 'bg-amber-400/12';
  const accentText = streamerMode ? 'text-[#C49BFF]' : 'text-amber-300';
  const accentCheck = streamerMode
    ? 'bg-[#772CE8] text-white border-[#8945F0]'
    : 'bg-amber-400 text-[#090D16] border-amber-300';
  const surfaceBg = streamerMode ? 'bg-[#120F1F]' : 'bg-[#0F1422]';
  const subSurfaceBg = streamerMode ? 'bg-[#0B0915]' : 'bg-[#080B14]';
  const primaryBtnClass = streamerMode ? 'launch-btn-twitch' : 'launch-btn-amber';

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="report-modal-title"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
            onClick={() => !submitting && onClose()}
            className="absolute inset-0 bg-[#04060C]/86 sm:bg-[#04060C]/80 sm:backdrop-blur-[2px]"
          />

          {/* Dialog Panel with subtle perspective settle */}
          <motion.div
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 28, scale: 0.96 }
            }
            animate={
              prefersReducedMotion
                ? { opacity: 1 }
                : { opacity: 1, y: 0, scale: 1 }
            }
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 18, scale: 0.97 }
            }
            transition={
              prefersReducedMotion
                ? { duration: 0.16 }
                : { type: 'spring', stiffness: 420, damping: 32, mass: 0.9 }
            }
            style={{ boxShadow: '0 24px 64px rgba(0, 0, 0, 0.72)' }}
            className={`relative z-10 flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl border border-white/[0.10] sm:rounded-2xl ${surfaceBg}`}
          >
            {/* Top accent hairline */}
            <div
              aria-hidden="true"
              className={`h-[2px] w-full shrink-0 ${
                streamerMode ? 'bg-[#772CE8]' : 'bg-amber-500'
              }`}
            />

            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
              <div className="flex min-w-0 items-center gap-3">
                <motion.div
                  initial={prefersReducedMotion ? false : { rotate: -14, scale: 0.85 }}
                  animate={{ rotate: 0, scale: 1 }}
                  transition={{ type: 'spring', stiffness: 460, damping: 22 }}
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${accentBorder}/45 ${accentBg} ${accentText}`}
                >
                  {isQuestion ? (
                    <Flag className="h-4 w-4" />
                  ) : (
                    <Bug className="h-4 w-4" />
                  )}
                </motion.div>
                <div className="min-w-0">
                  <h2
                    id="report-modal-title"
                    className="font-display text-base font-bold tracking-tight text-white sm:text-lg"
                  >
                    {isQuestion ? 'Signaler cette question' : 'Signaler un bug'}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {isQuestion
                      ? 'Sélectionnez ce qui ne va pas — envoyé directement aux admins.'
                      : 'Décrivez le souci pour que l’équipe puisse le corriger rapidement.'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => !submitting && onClose()}
                aria-label="Fermer"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] text-slate-400 transition-colors hover:border-white/[0.18] hover:bg-white/[0.06] hover:text-white cursor-pointer sm:h-8 sm:w-8"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4">
              <AnimatePresence mode="wait" initial={false}>
                {submittedRef ? (
                  <motion.div
                    key="report-success"
                    initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
                    className="flex flex-col items-center py-6 text-center"
                  >
                    <div className="relative flex h-16 w-16 items-center justify-center rounded-xl border border-emerald-400/35 bg-emerald-500/12">
                      <svg
                        viewBox="0 0 36 36"
                        fill="none"
                        className="h-9 w-9 text-emerald-400"
                        aria-hidden="true"
                      >
                        <motion.path
                          d="M9 19L15 25L27 11"
                          stroke="currentColor"
                          strokeWidth="3.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          initial={prefersReducedMotion ? { pathLength: 1 } : { pathLength: 0 }}
                          animate={{ pathLength: 1 }}
                          transition={{ duration: 0.42, delay: 0.1, ease: EASE_OUT_EXPO }}
                        />
                      </svg>
                    </div>

                    <h3 className="mt-4 font-display text-lg font-bold text-white">
                      Merci, signalement transmis !
                    </h3>
                    <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-slate-400">
                      {isQuestion
                        ? 'Les admins ont reçu votre retour sur cette question et vont pouvoir la vérifier rapidement.'
                        : 'Votre rapport de bug est enregistré dans le panneau d’administration.'}
                    </p>

                    <div className="mt-4 inline-flex items-center gap-2 rounded-lg border border-white/[0.08] bg-[#080B14] px-3 py-1.5 font-mono text-xs text-slate-300 tabular-nums">
                      <span className="text-slate-500">Réf.</span>
                      <span className="font-bold text-white">{submittedRef}</span>
                    </div>

                    <motion.button
                      type="button"
                      whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
                      onClick={onClose}
                      className={`mt-6 inline-flex min-h-[42px] items-center gap-2 rounded-lg px-5 py-2 text-sm font-bold cursor-pointer ${primaryBtnClass}`}
                    >
                      <span>Retour</span>
                      <ChevronRight className="h-4 w-4" />
                    </motion.button>
                  </motion.div>
                ) : (
                  <motion.form
                    key="report-form"
                    onSubmit={handleSubmit}
                    initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                    className="space-y-4"
                  >
                    {/* Question context hairline block */}
                    {isQuestion && question && (
                      <div
                        className={`rounded-xl border border-white/[0.08] px-3.5 py-2.5 ${subSurfaceBg}`}
                      >
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400">
                          <span className="font-mono font-bold text-slate-200 tabular-nums">
                            {question.shortId ?? question.id}
                          </span>
                          <span aria-hidden="true" className="text-slate-600">·</span>
                          <span>{question.category}</span>
                          <span aria-hidden="true" className="text-slate-600">·</span>
                          <span className="capitalize">{question.difficulty}</span>
                        </div>
                        <p className="mt-1 line-clamp-2 text-xs font-medium leading-snug text-slate-200">
                          {question.prompt}
                        </p>
                        {question.expectedAnswer && (
                          <p className="mt-1 truncate text-[11px] text-slate-400">
                            Réponse affichée :{' '}
                            <span className="font-semibold text-emerald-300">
                              {question.expectedAnswer}
                            </span>
                          </p>
                        )}
                        <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-400">
                          <span>Votre réponse :</span>
                          {question.userAnswer ? (
                            <span className="font-medium text-slate-100">
                              « {question.userAnswer} »
                            </span>
                          ) : (
                            <span className="italic text-slate-500">Non répondu</span>
                          )}
                          <span aria-hidden="true" className="text-slate-600">·</span>
                          {question.userAnswerCorrect === true ? (
                            <span className="font-semibold text-emerald-300">Bonne réponse</span>
                          ) : question.userAnswerCorrect === false ? (
                            <span className="font-semibold text-rose-300">Mauvaise réponse</span>
                          ) : (
                            <span className="text-slate-500">Non évalué</span>
                          )}
                        </p>
                      </div>
                    )}

                    {/* Pre-report selector grid */}
                    <div>
                      <div className="mb-2 flex items-baseline justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-200">
                          {isQuestion
                            ? 'Quel est le problème ?'
                            : 'Où se situe le bug ?'}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {isQuestion ? 'Plusieurs choix possibles' : '1 choix'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {(isQuestion ? QUESTION_REPORT_REASONS : BUG_REPORT_CATEGORIES).map(
                          (option, idx) => {
                            const selected = selectedReasons.includes(option.id);
                            const icon = isQuestion
                              ? QUESTION_REASON_ICONS[option.id as QuestionReportReason]
                              : BUG_CATEGORY_ICONS[option.id as BugReportCategory];

                            return (
                              <motion.button
                                key={option.id}
                                type="button"
                                onClick={() => toggleReason(option.id)}
                                initial={
                                  prefersReducedMotion
                                    ? false
                                    : { opacity: 0, y: 10, scale: 0.98 }
                                }
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                transition={{
                                  duration: 0.24,
                                  delay: prefersReducedMotion ? 0 : idx * 0.032,
                                  ease: EASE_OUT_EXPO,
                                }}
                                whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
                                aria-pressed={selected}
                                className={`group relative flex min-h-[58px] items-start gap-2.5 rounded-lg border p-2.5 text-left transition-colors cursor-pointer ${
                                  selected
                                    ? `${accentBorder} ${accentBg}`
                                    : `border-white/[0.08] ${subSurfaceBg} hover:border-white/[0.18] hover:bg-white/[0.03]`
                                }`}
                              >
                                <span
                                  className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border transition-colors ${
                                    selected
                                      ? `${accentBorder}/60 ${accentText} bg-white/[0.06]`
                                      : 'border-white/[0.08] text-slate-400 group-hover:text-slate-200'
                                  }`}
                                >
                                  {icon}
                                </span>

                                <div className="min-w-0 flex-1 pr-5">
                                  <div
                                    className={`text-xs font-semibold leading-tight ${
                                      selected ? 'text-white' : 'text-slate-200'
                                    }`}
                                  >
                                    {option.label}
                                  </div>
                                  <div className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-slate-400">
                                    {option.description}
                                  </div>
                                </div>

                                {/* Crisp animated checkmark corner */}
                                <span
                                  aria-hidden="true"
                                  className={`absolute right-2.5 top-2.5 flex h-4 w-4 items-center justify-center rounded border transition-colors ${
                                    selected
                                      ? accentCheck
                                      : 'border-white/[0.14] bg-transparent'
                                  }`}
                                >
                                  <AnimatePresence initial={false}>
                                    {selected && (
                                      <motion.span
                                        initial={prefersReducedMotion ? false : { scale: 0, rotate: -20 }}
                                        animate={{ scale: 1, rotate: 0 }}
                                        exit={{ scale: 0 }}
                                        transition={{ type: 'spring', stiffness: 520, damping: 24 }}
                                      >
                                        <Check className="h-3 w-3 stroke-[3]" />
                                      </motion.span>
                                    )}
                                  </AnimatePresence>
                                </span>
                              </motion.button>
                            );
                          },
                        )}
                      </div>
                    </div>

                    {/* Contextual suggestion fields */}
                    <AnimatePresence initial={false}>
                      {(hasWrongCategory || hasWrongDifficulty) && (
                        <motion.div
                          key="contextual-suggestions"
                          initial={
                            prefersReducedMotion
                              ? { opacity: 0 }
                              : { opacity: 0, height: 0, y: -4 }
                          }
                          animate={{ opacity: 1, height: 'auto', y: 0 }}
                          exit={
                            prefersReducedMotion
                              ? { opacity: 0 }
                              : { opacity: 0, height: 0, y: -4 }
                          }
                          transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
                          className="overflow-hidden"
                        >
                          <div className="space-y-3 border-t border-white/[0.08] pt-3">
                            {hasWrongCategory && (
                              <label className="block">
                                <span className="mb-1.5 block text-xs font-medium text-slate-300">
                                  Catégorie suggérée <span className="text-slate-500">· optionnel</span>
                                </span>
                                <select
                                  value={suggestedCategory}
                                  onChange={(e) => setSuggestedCategory(e.target.value)}
                                  className={`w-full rounded-lg border border-white/[0.10] px-3 py-2.5 text-base text-white focus:border-white/[0.25] focus:outline-none sm:py-2 sm:text-xs ${subSurfaceBg}`}
                                >
                                  <option value="">Choisir une catégorie…</option>
                                  {categoryChoices.map((cat) => (
                                    <option key={cat} value={cat}>
                                      {cat}
                                    </option>
                                  ))}
                                </select>
                              </label>
                            )}

                            {hasWrongDifficulty && (
                              <div>
                                <span className="mb-1.5 block text-xs font-medium text-slate-300">
                                  Difficulté suggérée <span className="text-slate-500">· optionnel</span>
                                </span>
                                <div
                                  className={`grid grid-cols-3 gap-1 rounded-lg border border-white/[0.08] p-1 ${subSurfaceBg}`}
                                >
                                  {ALL_DIFFICULTIES.map((diff) => {
                                    const active = suggestedDifficulty === diff;
                                    const isCurrent = question?.difficulty === diff;
                                    return (
                                      <button
                                        key={diff}
                                        type="button"
                                        disabled={isCurrent}
                                        onClick={() =>
                                          setSuggestedDifficulty((cur) => (cur === diff ? '' : diff))
                                        }
                                        className={`relative min-h-[40px] rounded-md py-1.5 text-xs font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-35 sm:min-h-0 ${
                                          active
                                            ? streamerMode
                                              ? 'text-white'
                                              : 'text-[#090D16]'
                                            : 'text-slate-300 hover:text-white'
                                        }`}
                                      >
                                        {active && (
                                          <motion.span
                                            layoutId="report-difficulty-thumb"
                                            transition={{ type: 'spring', stiffness: 460, damping: 30 }}
                                            className={`absolute inset-0 rounded-md ${
                                              streamerMode ? 'bg-[#772CE8]' : 'bg-amber-400'
                                            }`}
                                          />
                                        )}
                                        <span className="relative z-10">
                                          {DIFFICULTY_LABELS[diff]}
                                          {isCurrent ? ' (act.)' : ''}
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {/* Comment / Description */}
                    <div>
                      <div className="mb-1.5 flex items-baseline justify-between gap-2">
                        <label
                          htmlFor="report-message-input"
                          className="text-xs font-semibold text-slate-200"
                        >
                          {isQuestion
                            ? hasWrongAnswer
                              ? 'Quelle serait la bonne réponse ?'
                              : 'Précisions (optionnel)'
                            : 'Décrivez le bug rencontré'}
                        </label>
                        <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                          {message.length}/{maxMessageLen}
                        </span>
                      </div>
                      <textarea
                        ref={textareaRef}
                        id="report-message-input"
                        rows={isQuestion ? 3 : 4}
                        maxLength={maxMessageLen}
                        value={message}
                        onChange={(e) => {
                          setMessage(e.target.value);
                          if (error) setError(null);
                        }}
                        placeholder={
                          isQuestion
                            ? hasWrongAnswer
                              ? 'Ex. la bonne réponse est… / une variante devrait être acceptée.'
                              : 'Expliquez brièvement le souci si besoin…'
                            : 'Ex. sur mobile, le bouton Suivant reste bloqué après la manche 3…'
                        }
                        className={`w-full resize-none rounded-lg border border-white/[0.10] px-3 py-2.5 text-base leading-relaxed text-white placeholder:text-slate-500 focus:border-white/[0.25] focus:outline-none sm:text-xs ${subSurfaceBg}`}
                      />
                    </div>

                    {/* Subtle context footer text (plain dot-separated metadata) */}
                    {!isQuestion && (
                      <div className="space-y-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span>Page {pageLabel}</span>
                          {roomCode && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>Salon {roomCode}</span>
                            </>
                          )}
                          {gamePhase && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{gamePhase}</span>
                            </>
                          )}
                        </div>
                        {diagnosticSummary && (
                          <div className="truncate text-[10px] text-slate-500/90">
                            Joint auto : {diagnosticSummary}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Error banner */}
                    <AnimatePresence>
                      {error && (
                        <motion.p
                          initial={{ opacity: 0, y: -4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0 }}
                          role="alert"
                          className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-200"
                        >
                          {error}
                        </motion.p>
                      )}
                    </AnimatePresence>

                    {/* Actions */}
                    <div className="flex items-center justify-between gap-3 border-t border-white/[0.08] pt-3.5">
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={onClose}
                        className="rounded-lg border border-white/[0.10] bg-white/[0.03] px-3.5 py-2 text-xs font-semibold text-slate-300 transition-colors hover:bg-white/[0.07] hover:text-white cursor-pointer disabled:opacity-50"
                      >
                        Annuler
                      </button>

                      <motion.button
                        type="submit"
                        disabled={!canSubmit}
                        whileTap={!prefersReducedMotion && canSubmit ? { scale: 0.98 } : undefined}
                        className={`inline-flex min-h-[42px] items-center gap-2 rounded-lg px-4 py-2 text-xs font-extrabold whitespace-nowrap cursor-pointer disabled:cursor-not-allowed disabled:opacity-45 sm:text-sm ${primaryBtnClass}`}
                      >
                        {submitting ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            <span>Envoi…</span>
                          </>
                        ) : (
                          <>
                            <Send className="h-3.5 w-3.5" />
                            <span>Envoyer le signalement</span>
                          </>
                        )}
                      </motion.button>
                    </div>
                  </motion.form>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
