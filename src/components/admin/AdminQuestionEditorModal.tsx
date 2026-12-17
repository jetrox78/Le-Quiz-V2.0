import {
  ArrowDown,
  ArrowUp,
  Check,
  Loader2,
  MapPin,
  Plus,
  Search,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import React, { useEffect, useMemo, useState } from 'react';
import { COUNTRY_NAMES_FR_BY_ID } from '../../shared/countryNamesFr.ts';
import type { AnswerMode, MediaType, QuestionDifficulty, QuizQuestion } from '../../shared/types.ts';
import { ALL_CATEGORIES, ALL_DIFFICULTIES } from '../../shared/types.ts';
import type { AdminFetchFn, QuestionFormState } from './types.ts';
import { DIFFICULTY_LABELS, MODE_LABELS } from './types.ts';
import {
  EASE_OUT_EXPO,
  SegmentedControl,
  buildPayloadFromForm,
  createEmptyForm,
  createEmptyOrderItem,
  defaultOrderKindForCategory,
  formFromQuestion,
  safeMediaUrl,
} from './utils.tsx';

interface AdminQuestionEditorModalProps {
  open: boolean;
  editingQuestion: QuizQuestion | null;
  duplicateSource: QuizQuestion | null;
  defaultCategory?: string;
  categories: string[];
  onClose: () => void;
  onSaved: (question: QuizQuestion | undefined, isEdit: boolean) => void;
  adminFetch: AdminFetchFn;
}

const MAX_ORDER_ITEMS = 6;
const MIN_ORDER_ITEMS = 3;

const ALL_COUNTRIES = Object.entries(COUNTRY_NAMES_FR_BY_ID)
  .map(([id, name]) => ({
    id,
    name,
    norm: name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''),
  }))
  .sort((a, b) => a.name.localeCompare(b.name, 'fr'));

export function AdminQuestionEditorModal({
  open,
  editingQuestion,
  duplicateSource,
  defaultCategory,
  categories,
  onClose,
  onSaved,
  adminFetch,
}: AdminQuestionEditorModalProps) {
  const [form, setForm] = useState<QuestionFormState>(() => createEmptyForm(defaultCategory));
  const [countrySearch, setCountrySearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isEdit = Boolean(editingQuestion);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setCountrySearch('');
    if (editingQuestion) {
      setForm(formFromQuestion(editingQuestion));
    } else if (duplicateSource) {
      setForm({ ...formFromQuestion(duplicateSource), isRavus: false });
    } else {
      setForm(createEmptyForm(defaultCategory || 'Culture générale'));
    }
  }, [open, editingQuestion, duplicateSource, defaultCategory]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, saving, onClose]);

  const categoryOptions = useMemo(() => {
    const merged = new Set([...ALL_CATEGORIES, ...categories]);
    if (form.category && !merged.has(form.category)) merged.add(form.category);
    return Array.from(merged).sort((a, b) => a.localeCompare(b, 'fr'));
  }, [categories, form.category]);

  const matchingCountries = useMemo(() => {
    const q = countrySearch.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (!q) return ALL_COUNTRIES.slice(0, 48);
    return ALL_COUNTRIES.filter((c) => c.norm.includes(q) || c.id === q).slice(0, 48);
  }, [countrySearch]);

  const validatedPreviewImg =
    form.mediaType === 'image' ? safeMediaUrl(form.mediaUrl) : null;

  const updateOrderItem = (
    idx: number,
    patch: Partial<QuestionFormState['orderItems'][number]>,
  ) => {
    setForm((prev) => ({
      ...prev,
      orderItems: prev.orderItems.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    }));
  };

  const moveOrderItem = (idx: number, delta: -1 | 1) => {
    setForm((prev) => {
      const next = [...prev.orderItems];
      const target = idx + delta;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...prev, orderItems: next };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!form.prompt.trim()) {
      setError('L’intitulé de la question est requis.');
      return;
    }
    if (form.answerMode === 'qcm' && form.options.some((o) => !o.trim())) {
      setError('Les 4 propositions du QCM doivent être renseignées.');
      return;
    }
    if (form.answerMode === 'order') {
      const filled = form.orderItems.filter((i) => i.title.trim().length > 0).length;
      if (filled < MIN_ORDER_ITEMS || filled > MAX_ORDER_ITEMS) {
        setError(`Un classement nécessite entre ${MIN_ORDER_ITEMS} et ${MAX_ORDER_ITEMS} éléments.`);
        return;
      }
    }
    if (form.answerMode === 'map' && !form.mapTargetCountryId.trim()) {
      setError('Sélectionnez le pays cible sur la carte.');
      return;
    }

    const payload = buildPayloadFromForm(form);
    setSaving(true);
    const res = editingQuestion
      ? await adminFetch<{ ok: true; question?: QuizQuestion }>(
          `/api/admin/questions/${encodeURIComponent(editingQuestion.id)}`,
          { method: 'PUT', body: payload },
        )
      : await adminFetch<{ ok: true; question?: QuizQuestion }>('/api/admin/questions', {
          method: 'POST',
          body: payload,
        });
    setSaving(false);

    if (res.ok) {
      onSaved(res.data.question, isEdit);
      onClose();
    } else {
      setError(res.error);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={() => !saving && onClose()}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-3 sm:p-5"
        >
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={isEdit ? 'Modifier la question' : 'Nouvelle question'}
            className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/[0.12] bg-[#0F1422] shadow-[0_28px_70px_rgba(0,0,0,0.7)]"
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
              <div>
                <h2 className="font-display text-lg font-bold text-white">
                  {isEdit
                    ? 'Modifier la question'
                    : duplicateSource
                      ? 'Dupliquer la question'
                      : 'Nouvelle question'}
                </h2>
                {editingQuestion?.shortId && (
                  <p className="font-mono text-xs text-slate-500">#{editingQuestion.shortId}</p>
                )}
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={onClose}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/[0.06] hover:text-white cursor-pointer"
                aria-label="Fermer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
              {/* Category + Difficulty */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block font-medium text-slate-300">Catégorie</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                    className="w-full rounded-lg border border-white/[0.10] bg-[#0B0F1A] px-3 py-2 text-xs text-white focus:border-amber-400/50 focus:outline-none"
                  >
                    {categoryOptions.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block font-medium text-slate-300">Difficulté</label>
                  <SegmentedControl<QuestionDifficulty>
                    name="editor-difficulty"
                    value={form.difficulty}
                    onChange={(difficulty) => setForm((p) => ({ ...p, difficulty }))}
                    options={ALL_DIFFICULTIES.map((d) => ({ value: d, label: DIFFICULTY_LABELS[d] }))}
                  />
                </div>
              </div>

              {/* Answer Mode */}
              <div>
                <label className="mb-1.5 block font-medium text-slate-300">Type de réponse</label>
                <SegmentedControl<AnswerMode>
                  name="editor-answer-mode"
                  value={form.answerMode}
                  onChange={(answerMode) =>
                    setForm((p) => ({
                      ...p,
                      answerMode,
                      mediaType:
                        answerMode === 'order' || answerMode === 'map' ? 'none' : p.mediaType,
                    }))
                  }
                  options={(['qcm', 'free', 'order', 'map'] as AnswerMode[]).map((m) => ({
                    value: m,
                    label: MODE_LABELS[m],
                  }))}
                />
              </div>

              {/* Prompt */}
              <div>
                <label className="mb-1.5 block font-medium text-slate-300">Question</label>
                <textarea
                  rows={2}
                  value={form.prompt}
                  onChange={(e) => setForm((p) => ({ ...p, prompt: e.target.value }))}
                  placeholder="Ex. Quel pays a remporté la Coupe du monde 1998 ?"
                  className="w-full resize-y rounded-lg border border-white/[0.10] bg-[#0B0F1A] px-3 py-2 text-sm text-white placeholder:text-slate-600 focus:border-amber-400/50 focus:outline-none"
                />
              </div>

              {/* Mode-specific fields */}
              {form.answerMode === 'qcm' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="font-medium text-slate-300">Propositions (cochez la bonne)</label>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {form.options.map((opt, idx) => {
                      const isCorrect = form.correctIndex === idx;
                      const letter = String.fromCharCode(65 + idx);
                      return (
                        <div key={idx} className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setForm((p) => ({ ...p, correctIndex: idx }))}
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border font-mono text-xs font-bold transition-colors cursor-pointer ${
                              isCorrect
                                ? 'border-emerald-400 bg-emerald-400/20 text-emerald-300'
                                : 'border-white/[0.10] bg-[#0B0F1A] text-slate-400 hover:border-white/[0.20]'
                            }`}
                            aria-label={`Marquer ${letter} comme bonne réponse`}
                          >
                            {isCorrect ? <Check className="h-3.5 w-3.5" /> : letter}
                          </button>
                          <input
                            type="text"
                            value={opt}
                            onChange={(e) => {
                              const val = e.target.value;
                              setForm((p) => {
                                const next: [string, string, string, string] = [...p.options];
                                next[idx] = val;
                                return { ...p, options: next };
                              });
                            }}
                            placeholder={`Choix ${letter}`}
                            className="flex-1 rounded-lg border border-white/[0.10] bg-[#0B0F1A] px-3 py-1.5 text-xs text-white placeholder:text-slate-600 focus:border-amber-400/50 focus:outline-none"
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {form.answerMode === 'free' && (
                <div className="space-y-3">
                  <div>
                    <label className="mb-1.5 block font-medium text-slate-300">
                      Réponse affichée à la révélation
                    </label>
                    <input
                      type="text"
                      value={form.correctAnswerDisplay}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, correctAnswerDisplay: e.target.value }))
                      }
                      placeholder="Ex. Victor Hugo"
                      className="w-full rounded-lg border border-white/[0.10] bg-[#0B0F1A] px-3 py-2 text-xs text-white placeholder:text-slate-600 focus:border-amber-400/50 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block font-medium text-slate-300">
                      Variantes acceptées (séparées par des virgules ou retours à la ligne)
                    </label>
                    <textarea
                      rows={2}
                      value={form.acceptedAnswersText}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, acceptedAnswersText: e.target.value }))
                      }
                      placeholder="victor hugo, hugo"
                      className="w-full rounded-lg border border-white/[0.10] bg-[#0B0F1A] px-3 py-2 text-xs text-white placeholder:text-slate-600 focus:border-amber-400/50 focus:outline-none"
                    />
                  </div>
                  <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.disableTypoTolerance}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, disableTypoTolerance: e.target.checked }))
                      }
                      className="rounded border-white/20 bg-[#0B0F1A] accent-amber-400"
                    />
                    Désactiver la tolérance aux fautes de frappe (ex. chiffres, acronymes)
                  </label>
                </div>
              )}

              {form.answerMode === 'order' && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="font-medium text-slate-300">
                      Éléments dans le bon ordre ({form.orderItems.length}/{MAX_ORDER_ITEMS} max)
                    </label>
                    <button
                      type="button"
                      disabled={form.orderItems.length >= MAX_ORDER_ITEMS}
                      onClick={() =>
                        setForm((p) => ({
                          ...p,
                          orderItems: [
                            ...p.orderItems,
                            createEmptyOrderItem(
                              p.orderItems.length + 1,
                              defaultOrderKindForCategory(p.category),
                            ),
                          ],
                        }))
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-white/[0.10] bg-[#0B0F1A] px-2 py-1 text-[11px] font-medium text-slate-200 hover:border-white/[0.20] disabled:opacity-40 cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                      Ajouter
                    </button>
                  </div>

                  <div className="space-y-2">
                    {form.orderItems.map((item, idx) => (
                      <div
                        key={item.id}
                        className="flex flex-wrap items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#0B0F1A] p-2 sm:flex-nowrap"
                      >
                        <span className="w-5 text-center font-mono text-[11px] font-semibold text-amber-400">
                          {idx + 1}
                        </span>
                        <input
                          type="text"
                          value={item.title}
                          onChange={(e) => updateOrderItem(idx, { title: e.target.value })}
                          placeholder="Titre (requis)"
                          className="min-w-0 flex-1 rounded-md border border-white/[0.08] bg-[#0F1422] px-2.5 py-1.5 text-xs text-white placeholder:text-slate-600 focus:border-amber-400/50 focus:outline-none"
                        />
                        <input
                          type="text"
                          value={item.subtitle}
                          onChange={(e) => updateOrderItem(idx, { subtitle: e.target.value })}
                          placeholder="Sous-titre / artiste"
                          className="w-32 rounded-md border border-white/[0.08] bg-[#0F1422] px-2 py-1.5 text-xs text-white placeholder:text-slate-600 focus:border-amber-400/50 focus:outline-none"
                        />
                        <input
                          type="text"
                          value={item.metricDisplay}
                          onChange={(e) => updateOrderItem(idx, { metricDisplay: e.target.value })}
                          placeholder="Valeur (ex. 1998)"
                          className="w-24 rounded-md border border-white/[0.08] bg-[#0F1422] px-2 py-1.5 text-xs text-white placeholder:text-slate-600 focus:border-amber-400/50 focus:outline-none"
                        />
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveOrderItem(idx, -1)}
                            className="rounded p-1 text-slate-400 hover:bg-white/[0.06] hover:text-white disabled:opacity-30 cursor-pointer"
                            aria-label="Monter"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === form.orderItems.length - 1}
                            onClick={() => moveOrderItem(idx, 1)}
                            className="rounded p-1 text-slate-400 hover:bg-white/[0.06] hover:text-white disabled:opacity-30 cursor-pointer"
                            aria-label="Descendre"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={form.orderItems.length <= MIN_ORDER_ITEMS}
                            onClick={() =>
                              setForm((p) => ({
                                ...p,
                                orderItems: p.orderItems.filter((_, i) => i !== idx),
                              }))
                            }
                            className="rounded p-1 text-slate-500 hover:bg-rose-500/10 hover:text-rose-300 disabled:opacity-30 cursor-pointer"
                            aria-label="Retirer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {form.answerMode === 'map' && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="font-medium text-slate-300">Pays cible sur la carte</label>
                    <span className="inline-flex items-center gap-1 font-medium text-indigo-300">
                      <MapPin className="h-3.5 w-3.5" />
                      {form.mapTargetCountryName || 'Aucun'} ({form.mapTargetCountryId})
                    </span>
                  </div>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                    <input
                      type="text"
                      value={countrySearch}
                      onChange={(e) => setCountrySearch(e.target.value)}
                      placeholder="Filtrer un pays par nom…"
                      className="w-full rounded-lg border border-white/[0.10] bg-[#0B0F1A] py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-slate-600 focus:border-amber-400/50 focus:outline-none"
                    />
                  </div>
                  <div className="grid max-h-40 grid-cols-2 gap-1 overflow-y-auto rounded-lg border border-white/[0.08] bg-[#0B0F1A] p-2 sm:grid-cols-3">
                    {matchingCountries.map((c) => {
                      const active = form.mapTargetCountryId === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() =>
                            setForm((p) => ({
                              ...p,
                              mapTargetCountryId: c.id,
                              mapTargetCountryName: c.name,
                            }))
                          }
                          className={`truncate rounded-md px-2 py-1 text-left text-xs transition-colors cursor-pointer ${
                            active
                              ? 'bg-indigo-500/25 font-semibold text-indigo-200'
                              : 'text-slate-300 hover:bg-white/[0.05]'
                          }`}
                        >
                          {c.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Media (QCM / Free) */}
              {(form.answerMode === 'qcm' || form.answerMode === 'free') && (
                <div className="space-y-2.5 border-t border-white/[0.06] pt-3.5">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1.5 block font-medium text-slate-300">Média</label>
                      <select
                        value={form.mediaType}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, mediaType: e.target.value as MediaType }))
                        }
                        className="w-full rounded-lg border border-white/[0.10] bg-[#0B0F1A] px-3 py-2 text-xs text-white focus:border-amber-400/50 focus:outline-none"
                      >
                        <option value="none">Aucun</option>
                        <option value="image">Image</option>
                        <option value="audio">Audio</option>
                        <option value="video">Vidéo</option>
                      </select>
                    </div>
                    {form.mediaType !== 'none' && (
                      <div className="sm:col-span-2">
                        <label className="mb-1.5 block font-medium text-slate-300">
                          URL du média
                        </label>
                        <input
                          type="text"
                          value={form.mediaUrl}
                          onChange={(e) => setForm((p) => ({ ...p, mediaUrl: e.target.value }))}
                          placeholder="https://… ou /api/…"
                          className="w-full rounded-lg border border-white/[0.10] bg-[#0B0F1A] px-3 py-2 text-xs text-white placeholder:text-slate-600 focus:border-amber-400/50 focus:outline-none"
                        />
                      </div>
                    )}
                  </div>
                  {validatedPreviewImg && (
                    <div className="overflow-hidden rounded-lg border border-white/[0.08] bg-[#0B0F1A] p-2">
                      <img
                        src={validatedPreviewImg}
                        alt="Aperçu du média"
                        className="mx-auto max-h-36 rounded object-contain"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Explanation + Author + Ravus */}
              <div className="space-y-3 border-t border-white/[0.06] pt-3.5">
                <div>
                  <label className="mb-1.5 block font-medium text-slate-300">
                    Explication / anecdote (optionnel)
                  </label>
                  <textarea
                    rows={2}
                    value={form.explanation}
                    onChange={(e) => setForm((p) => ({ ...p, explanation: e.target.value }))}
                    placeholder="Affichée pendant la phase de révélation…"
                    className="w-full rounded-lg border border-white/[0.10] bg-[#0B0F1A] px-3 py-2 text-xs text-white placeholder:text-slate-600 focus:border-amber-400/50 focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block font-medium text-slate-300">
                      Auteur (optionnel)
                    </label>
                    <input
                      type="text"
                      value={form.author}
                      onChange={(e) => setForm((p) => ({ ...p, author: e.target.value }))}
                      placeholder="Ex. Jetrox"
                      className="w-full rounded-lg border border-white/[0.10] bg-[#0B0F1A] px-3 py-2 text-xs text-white placeholder:text-slate-600 focus:border-amber-400/50 focus:outline-none"
                    />
                  </div>
                  <div className="flex items-end pb-1">
                    <label className="inline-flex items-center gap-2 rounded-lg border border-white/[0.08] bg-[#0B0F1A] px-3 py-2 text-xs font-medium text-slate-200 cursor-pointer hover:border-[#A970FF]/40">
                      <input
                        type="checkbox"
                        checked={form.isRavus}
                        onChange={(e) => setForm((p) => ({ ...p, isRavus: e.target.checked }))}
                        className="accent-[#772CE8]"
                      />
                      <Zap
                        className={`h-3.5 w-3.5 ${
                          form.isRavus ? 'text-[#A970FF]' : 'text-slate-500'
                        }`}
                      />
                      Exclure en Mode Ravus
                    </label>
                  </div>
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
                >
                  {error}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 border-t border-white/[0.08] pt-4">
                <button
                  type="button"
                  disabled={saving}
                  onClick={onClose}
                  className="rounded-lg border border-white/[0.10] px-3.5 py-2 text-xs font-medium text-slate-300 hover:border-white/[0.18] hover:text-white cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="launch-btn-amber inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-slate-950 disabled:opacity-60 cursor-pointer"
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {isEdit ? 'Enregistrer' : 'Créer la question'}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
