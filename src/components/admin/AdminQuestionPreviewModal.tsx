import { Check, Dices, Eye, MapPin, Pencil, X, Zap } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import React, { useEffect, useState } from 'react';
import type { QuizQuestion } from '../../shared/types.ts';
import { CountryFlag } from '../CountryFlag.tsx';
import { QuestionMedia } from '../QuestionMedia.tsx';
import { DIFFICULTY_LABELS, MODE_LABELS } from './types.ts';
import {
  EASE_OUT_EXPO,
  SPRING_POP,
  formatExpectedAnswer,
  getQuestionShortId,
  isDeezerAutoQuestion,
  safeMediaUrl,
} from './utils.tsx';

interface AdminQuestionPreviewModalProps {
  question: QuizQuestion | null;
  poolSize?: number;
  rolling?: boolean;
  discreetMode: boolean;
  onClose: () => void;
  onRollNext?: () => void;
  onEdit?: (q: QuizQuestion) => void;
  onToggleRavus?: (q: QuizQuestion) => void;
}

export function AdminQuestionPreviewModal({
  question,
  poolSize,
  rolling = false,
  discreetMode,
  onClose,
  onRollNext,
  onEdit,
  onToggleRavus,
}: AdminQuestionPreviewModalProps) {
  const [reveal, setReveal] = useState(!discreetMode);
  const [spinCount, setSpinCount] = useState(0);

  useEffect(() => {
    setReveal(!discreetMode);
  }, [question?.id, discreetMode]);

  useEffect(() => {
    if (!question) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [question, onClose]);

  const validMedia = question?.mediaType && question.mediaType !== 'none'
    ? safeMediaUrl(question.mediaUrl)
    : null;
  const isDeezer = question ? isDeezerAutoQuestion(question.id) : false;

  const orderedItems = (() => {
    if (!question?.orderItems || question.orderItems.length === 0) return [];
    if (question.correctOrderIds && question.correctOrderIds.length > 0) {
      const byId = new Map(question.orderItems.map((i) => [i.id, i]));
      const mapped = question.correctOrderIds
        .map((id) => byId.get(id))
        .filter((x): x is NonNullable<typeof x> => Boolean(x));
      if (mapped.length > 0) return mapped;
    }
    return [...question.orderItems].sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0));
  })();

  return (
    <AnimatePresence>
      {question && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-[65] flex items-center justify-center bg-black/72 p-4"
        >
          <motion.div
            key={question.id}
            initial={{ opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Aperçu de la question"
            className="flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-white/[0.12] bg-[#0F1422] shadow-[0_28px_70px_rgba(0,0,0,0.7)]"
          >
            <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
                  <span className="font-semibold text-amber-400">{question.category}</span>
                  <span>· {MODE_LABELS[question.answerMode]}</span>
                  <span>
                    ·{' '}
                    {DIFFICULTY_LABELS[
                      question.difficulty === 'facile' || question.difficulty === 'difficile'
                        ? question.difficulty
                        : 'moyen'
                    ]}
                  </span>
                  <span className="font-mono text-slate-500">· #{getQuestionShortId(question)}</span>
                  {isDeezer && <span className="text-sky-400">· Deezer</span>}
                </div>
                {typeof poolSize === 'number' && poolSize > 0 && (
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Tirage aléatoire parmi {poolSize} question{poolSize > 1 ? 's' : ''}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/[0.06] hover:text-white cursor-pointer"
                aria-label="Fermer l’aperçu"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              <h3 className="font-display text-lg font-semibold leading-snug text-white">
                {question.prompt}
              </h3>

              {validMedia && question.mediaType && question.mediaType !== 'none' && (
                <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#0B0F1A] p-3">
                  <QuestionMedia
                    questionId={question.id}
                    mediaType={question.mediaType}
                    mediaUrl={validMedia}
                    compact
                  />
                </div>
              )}

              {/* Answers */}
              {question.answerMode === 'qcm' && question.options && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {question.options.map((opt, idx) => {
                    const isCorrect = idx === (question.correctIndex ?? 0);
                    const highlight = reveal && isCorrect;
                    return (
                      <div
                        key={idx}
                        className={`flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-xs ${
                          highlight
                            ? 'border-emerald-400/50 bg-emerald-400/10 text-emerald-100'
                            : 'border-white/[0.08] bg-[#0B0F1A] text-slate-300'
                        }`}
                      >
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded font-mono text-[11px] font-bold ${
                            highlight
                              ? 'bg-emerald-400 text-slate-950'
                              : 'bg-white/[0.06] text-slate-400'
                          }`}
                        >
                          {highlight ? <Check className="h-3 w-3" /> : String.fromCharCode(65 + idx)}
                        </span>
                        <span className="min-w-0 flex-1">{opt}</span>
                      </div>
                    );
                  })}
                </div>
              )}

              {question.answerMode === 'free' && (
                <div className="rounded-lg border border-white/[0.08] bg-[#0B0F1A] p-3.5 text-xs">
                  <div className="mb-1 text-slate-500">Bonne réponse</div>
                  {reveal ? (
                    <>
                      <p className="text-sm font-semibold text-emerald-300">
                        {formatExpectedAnswer(question)}
                      </p>
                      {question.acceptedAnswers && question.acceptedAnswers.length > 0 && (
                        <p className="mt-1.5 text-[11px] text-slate-400">
                          Variantes : {question.acceptedAnswers.join(' · ')}
                        </p>
                      )}
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setReveal(true)}
                      className="inline-flex items-center gap-1.5 font-medium text-slate-200 underline decoration-dotted underline-offset-2 hover:text-white cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Révéler la réponse
                    </button>
                  )}
                </div>
              )}

              {question.answerMode === 'map' && (
                <div className="rounded-lg border border-white/[0.08] bg-[#0B0F1A] p-3.5 text-xs">
                  <div className="mb-1 text-slate-500">Pays à placer</div>
                  {reveal ? (
                    <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-300">
                      <MapPin className="h-4 w-4" />
                      {formatExpectedAnswer(question)}
                    </p>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setReveal(true)}
                      className="inline-flex items-center gap-1.5 font-medium text-slate-200 underline decoration-dotted underline-offset-2 hover:text-white cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Révéler le pays
                    </button>
                  )}
                </div>
              )}

              {question.answerMode === 'order' && orderedItems.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-xs text-slate-500">
                    {reveal ? 'Ordre correct' : 'Éléments (réponse masquée)'}
                  </div>
                  {reveal ? (
                    orderedItems.map((item, idx) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-[#0B0F1A] px-3 py-2 text-xs"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="w-5 font-mono font-bold text-amber-400">#{idx + 1}</span>
                          {item.countryCode && (
                            <CountryFlag code={item.countryCode} className="h-3.5 w-5 shrink-0 rounded-[2px]" />
                          )}
                          <span className="truncate font-medium text-white">{item.title}</span>
                          {(item.subtitle || item.artist) && (
                            <span className="truncate text-slate-500">
                              · {item.subtitle ?? item.artist}
                            </span>
                          )}
                        </div>
                        {item.metricDisplay && (
                          <span className="shrink-0 font-mono text-[11px] text-slate-300">
                            {item.metricDisplay}
                          </span>
                        )}
                      </div>
                    ))
                  ) : (
                    <button
                      type="button"
                      onClick={() => setReveal(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#0B0F1A] px-3 py-2 text-xs font-medium text-slate-200 hover:border-white/[0.16] cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Révéler le classement
                    </button>
                  )}
                </div>
              )}

              {question.explanation && reveal && (
                <div className="rounded-lg border border-white/[0.06] bg-white/[0.025] px-3.5 py-2.5 text-xs leading-relaxed text-slate-300">
                  {question.explanation}
                </div>
              )}

              {question.author && (
                <p className="text-[11px] text-slate-500">Auteur : {question.author}</p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] bg-[#0B0F1A] px-5 py-3">
              <div className="flex items-center gap-2">
                {onToggleRavus && (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.94 }}
                    transition={SPRING_POP}
                    onClick={() => onToggleRavus(question)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      question.isRavus
                        ? 'border-[#A970FF]/45 bg-[#772CE8]/20 text-[#D6BCFA]'
                        : 'border-white/[0.10] bg-[#0F1422] text-slate-300 hover:text-white'
                    }`}
                  >
                    <Zap className="h-3.5 w-3.5" />
                    {question.isRavus ? 'Dans Mode Ravus' : 'Mode Ravus'}
                  </motion.button>
                )}
                {onEdit && !isDeezer && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onEdit(question);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.10] bg-[#0F1422] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-white/[0.18] cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Éditer
                  </button>
                )}
                {!reveal && question.answerMode === 'qcm' && (
                  <button
                    type="button"
                    onClick={() => setReveal(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.10] bg-[#0F1422] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-white/[0.18] cursor-pointer"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Révéler
                  </button>
                )}
              </div>

              {onRollNext && (
                <button
                  type="button"
                  disabled={rolling}
                  onClick={() => {
                    setSpinCount((c) => c + 1);
                    onRollNext();
                  }}
                  className="launch-btn-amber inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold text-slate-950 disabled:opacity-60 cursor-pointer"
                >
                  <motion.span
                    animate={{ rotate: spinCount * 360 }}
                    transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
                    className="inline-flex"
                  >
                    <Dices className="h-3.5 w-3.5" />
                  </motion.span>
                  Suivante au hasard
                </button>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
