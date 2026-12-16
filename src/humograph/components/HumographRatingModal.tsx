import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Check,
  Clock,
  Loader2,
  Sparkles,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  fetchDayHistory,
  type HistoryPoint,
  type JournalEntry,
} from '../services/humographClient';
import {
  MONTHS_FULL,
  buildSmoothSplinePath,
  formatHistoryTime,
  isoDay,
  tierFor,
} from '../humographTheme';
import { MoodFace } from './MoodFace';

const SCORE_PRESETS = [2, 4, 5.5, 7, 8.5, 10];

export interface RatingDialogProps {
  year: number;
  monthIndex: number;
  day: number;
  initial: JournalEntry | null;
  onSave: (
    score: number,
    note: string,
    options?: { addToHistory?: boolean; reason?: string },
  ) => Promise<void>;
  onDelete: () => Promise<void>;
  onClose: () => void;
}

export function RatingDialog({
  year,
  monthIndex,
  day,
  initial,
  onSave,
  onDelete,
  onClose,
}: RatingDialogProps) {
  const reducedMotion = useReducedMotion();
  const [score, setScore] = useState(initial ? initial.score : 7);
  const [note, setNote] = useState(initial ? initial.note : '');
  const [addToHistory, setAddToHistory] = useState(false);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Intra-day evolution history
  const [history, setHistory] = useState<HistoryPoint[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);

  const dayIso = isoDay(year, monthIndex, day);
  const tier = tierFor(score);

  const hasChanged =
    initial !== null && (score !== initial.score || note.trim() !== initial.note.trim());

  // Fetch day evolution history whenever day or refreshKey changes
  useEffect(() => {
    if (!initial && historyRefreshKey === 0) {
      setHistory([]);
      return;
    }
    let cancelled = false;
    setHistoryLoading(true);
    fetchDayHistory(dayIso)
      .then((res) => {
        if (!cancelled) setHistory(res.history ?? []);
      })
      .catch(() => {
        if (!cancelled) setHistory([]);
      })
      .finally(() => {
        if (!cancelled) setHistoryLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [dayIso, initial !== null, historyRefreshKey]);

  // Keyboard shortcuts: Escape to close, Left/Right arrows to nudge score when not typing
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      const isTyping = tag === 'textarea' || (tag === 'input' && (e.target as HTMLInputElement).type !== 'range');

      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        void handleSubmit();
        return;
      }

      if (!isTyping && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        e.preventDefault();
        const delta = e.key === 'ArrowRight' ? 0.5 : -0.5;
        setScore((prev) => Math.max(0, Math.min(10, Math.round((prev + delta) * 2) / 2)));
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  async function handleSubmit(e?: React.FormEvent) {
    e?.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    setSavedNotice(null);

    const recordHistory = Boolean(initial && hasChanged && addToHistory);
    try {
      await onSave(score, note.trim(), {
        addToHistory: recordHistory,
        reason: recordHistory ? reason.trim() : undefined,
      });
      if (recordHistory) {
        setReason('');
        setAddToHistory(false);
        setHistoryRefreshKey((k) => k + 1);
        setSavedNotice('Évolution ajoutée à la courbe du jour.');
      } else {
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible d’enregistrer.');
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      await onDelete();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de supprimer.');
      setSaving(false);
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm overflow-y-auto"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="hg-rating-title"
    >
      <motion.div
        initial={reducedMotion ? false : { opacity: 0, y: 18, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.98 }}
        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
        className="w-full max-w-lg rounded-2xl border border-white/[0.1] bg-[#111520] shadow-[0_24px_70px_rgba(0,0,0,0.65)] overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-white/[0.06]">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-[#64748B] font-medium">
              {initial ? 'Modifier la journée' : 'Noter la journée'}
            </p>
            <h2
              id="hg-rating-title"
              className="font-display text-lg font-bold text-[#F8FAFC] capitalize"
            >
              {day} {MONTHS_FULL[monthIndex]} {year}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="w-9 h-9 rounded-xl border border-white/[0.08] bg-[#0B0E14] text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#192030] inline-flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {/* Interactive Face + Score Readout */}
          <div className="flex items-center gap-5 p-4 rounded-xl bg-[#0D111A] border border-white/[0.06]">
            <MoodFace score={score} size={82} />
            <div className="flex-1 min-w-0">
              <div className="flex items-baseline gap-1.5">
                <span className="font-mono tabular-nums text-4xl font-bold text-[#F8FAFC] leading-none">
                  {score.toFixed(1)}
                </span>
                <span className="font-mono text-sm text-[#64748B]">/ 10</span>
              </div>
              <p
                className="mt-1.5 text-sm font-semibold transition-colors"
                style={{ color: tier.color }}
              >
                {tier.name}
              </p>
              <p className="mt-0.5 text-[11px] text-[#64748B]">
                Glisse le curseur ou utilise les flèches ← →
              </p>
            </div>
          </div>

          {/* Slider + Quick Presets */}
          <div className="space-y-3">
            <div className="px-1">
              <input
                type="range"
                min={0}
                max={10}
                step={0.5}
                value={score}
                onChange={(e) => setScore(Number(e.target.value))}
                aria-label="Note de la journée sur 10"
                className="hg-range w-full"
                style={{
                  accentColor: tier.color,
                  // Custom CSS var for dynamic filled slider track
                  ['--hg-accent' as string]: tier.color,
                  ['--hg-pct' as string]: `${(score / 10) * 100}%`,
                }}
              />
              <div className="flex justify-between mt-1.5 font-mono text-[10px] text-[#64748B]">
                <span>0</span>
                <span>2.5</span>
                <span>5</span>
                <span>7.5</span>
                <span>10</span>
              </div>
            </div>

            <div className="grid grid-cols-6 gap-1.5" role="group" aria-label="Notes rapides">
              {SCORE_PRESETS.map((preset) => {
                const active = score === preset;
                const pTier = tierFor(preset);
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setScore(preset)}
                    className={`py-1.5 rounded-lg font-mono tabular-nums text-xs font-semibold border transition-all cursor-pointer ${
                      active
                        ? 'text-[#090D14] border-transparent scale-[1.03]'
                        : 'bg-[#0B0E14] border-white/[0.07] text-[#CBD5E1] hover:bg-[#171E2E]'
                    }`}
                    style={active ? { backgroundColor: pTier.color } : undefined}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Private Note */}
          <div className="space-y-1.5">
            <label htmlFor="hg-day-note" className="block text-xs font-medium text-[#CBD5E1]">
              Note personnelle <span className="text-[#64748B] font-normal">(privée)</span>
            </label>
            <textarea
              id="hg-day-note"
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Un moment marquant, ce qui a fait pencher la balance..."
              className="w-full rounded-xl bg-[#0B0E14] border border-white/[0.08] px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder:text-[#475569] focus:outline-none focus:border-[#38BDF8] transition-colors resize-none"
            />
          </div>

          {/* Intra-day evolution option when modifying an existing rated day */}
          <AnimatePresence initial={false}>
            {initial && hasChanged && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2 }}
                className="overflow-hidden"
              >
                <div className="rounded-xl bg-[#0D111A] border border-white/[0.07] p-3.5 space-y-3">
                  <label className="flex items-center justify-between gap-3 cursor-pointer select-none">
                    <div className="flex items-center gap-2.5">
                      <TrendingUp className="w-4 h-4 text-[#38BDF8] shrink-0" />
                      <div>
                        <div className="text-xs font-semibold text-[#F8FAFC]">
                          Ajouter à l’évolution de la journée
                        </div>
                        <div className="text-[11px] text-[#64748B]">
                          Enregistre ce changement sur la courbe intra-journalière
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={addToHistory}
                      onClick={() => setAddToHistory((v) => !v)}
                      className={`relative w-10 h-6 rounded-full transition-colors shrink-0 cursor-pointer ${
                        addToHistory ? 'bg-[#38BDF8]' : 'bg-white/[0.12]'
                      }`}
                    >
                      <span
                        className={`block w-4 h-4 rounded-full bg-white transition-transform duration-150 ${
                          addToHistory ? 'translate-x-5' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </label>

                  {addToHistory && (
                    <input
                      type="text"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      maxLength={240}
                      placeholder="Raison du changement (optionnel)..."
                      className="w-full rounded-lg bg-[#0B0E14] border border-white/[0.08] px-3 py-2 text-xs text-[#F8FAFC] placeholder:text-[#475569] focus:outline-none focus:border-[#38BDF8]"
                    />
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Intra-day evolution chart & timeline */}
          {(historyLoading || history.length > 0) && (
            <DayHistoryChart points={history} loading={historyLoading} />
          )}

          {/* Feedback / Error banners */}
          {savedNotice && (
            <div className="flex items-center gap-2 rounded-xl bg-[#10B981]/12 border border-[#10B981]/25 px-3.5 py-2.5 text-xs text-[#34D399]">
              <Check className="w-4 h-4 shrink-0" />
              <span>{savedNotice}</span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-xl bg-[#F43F5E]/12 border border-[#F43F5E]/25 px-3.5 py-2.5 text-xs text-[#FDA4AF]"
            >
              {error}
            </div>
          )}

          {/* Actions Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/[0.06]">
            {initial ? (
              confirmDelete ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleConfirmDelete}
                    className="px-3 py-2 rounded-xl bg-[#F43F5E] hover:bg-[#FB7185] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Confirmer
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setConfirmDelete(false)}
                    className="px-2.5 py-2 rounded-xl text-xs text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
                  >
                    Annuler
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-[#94A3B8] hover:text-[#FDA4AF] hover:bg-[#F43F5E]/10 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Effacer</span>
                </button>
              )
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl border border-white/[0.08] bg-[#0B0E14] hover:bg-[#171E2E] text-xs font-medium text-[#CBD5E1] transition-colors cursor-pointer"
              >
                Fermer
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold text-[#090D14] transition-all cursor-pointer disabled:opacity-60"
                style={{ backgroundColor: tier.color }}
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>{initial ? 'Enregistrer' : 'Valider la note'}</span>
              </button>
            </div>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}

function DayHistoryChart({ points, loading }: { points: HistoryPoint[]; loading: boolean }) {
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  const W = 420;
  const H = 136;
  const PAD_L = 28;
  const PAD_R = 16;
  const PAD_T = 14;
  const PAD_B = 22;
  const PLOT_W = W - PAD_L - PAD_R;
  const PLOT_H = H - PAD_T - PAD_B;

  const coords = useMemo(() => {
    if (points.length === 0) return [];
    return points.map((pt, idx) => {
      const ratio = points.length === 1 ? 0.5 : idx / (points.length - 1);
      return {
        ...pt,
        x: PAD_L + ratio * PLOT_W,
        y: PAD_T + PLOT_H * (1 - Math.max(0, Math.min(10, pt.score)) / 10),
        tier: tierFor(pt.score),
      };
    });
  }, [points]);

  const spline = useMemo(
    () => buildSmoothSplinePath(coords, PAD_T, PAD_T + PLOT_H),
    [coords],
  );

  const area = useMemo(() => {
    if (coords.length < 2) return '';
    const first = coords[0];
    const last = coords[coords.length - 1];
    const baseY = PAD_T + PLOT_H;
    return `${spline} L ${last.x.toFixed(2)} ${baseY.toFixed(2)} L ${first.x.toFixed(2)} ${baseY.toFixed(2)} Z`;
  }, [coords, spline]);

  return (
    <div className="rounded-xl bg-[#0D111A] border border-white/[0.06] p-3.5 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#E2E8F0]">
          <Clock className="w-3.5 h-3.5 text-[#38BDF8]" />
          <span>Évolution de la journée</span>
        </div>
        <span className="font-mono text-[11px] text-[#64748B]">
          {loading ? 'Chargement...' : `${points.length} point${points.length > 1 ? 's' : ''}`}
        </span>
      </div>

      {!loading && coords.length >= 2 && (
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block">
          <defs>
            <linearGradient id="hg-day-fill" x1="0" y1={PAD_T} x2="0" y2={PAD_T + PLOT_H} gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0, 5, 10].map((v) => {
            const y = PAD_T + PLOT_H * (1 - v / 10);
            return (
              <g key={v}>
                <line
                  x1={PAD_L}
                  x2={W - PAD_R}
                  y1={y}
                  y2={y}
                  stroke="rgba(255,255,255,0.06)"
                  strokeWidth="1"
                />
                <text x={PAD_L - 8} y={y + 3.5} textAnchor="end" className="fill-[#64748B] text-[10px] font-mono">
                  {v}
                </text>
              </g>
            );
          })}

          {area && <path d={area} fill="url(#hg-day-fill)" />}
          <path
            d={spline}
            fill="none"
            stroke="#38BDF8"
            strokeWidth="2.2"
            strokeLinecap="round"
          />

          {coords.map((pt, idx) => {
            const isSel = selectedIdx === idx;
            return (
              <g
                key={`${pt.recordedAt}-${idx}`}
                className="cursor-pointer"
                onClick={() => setSelectedIdx(isSel ? null : idx)}
              >
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isSel ? 6 : 4.2}
                  fill={pt.tier.color}
                  stroke="#0D111A"
                  strokeWidth="2"
                />
                <text
                  x={pt.x}
                  y={H - 5}
                  textAnchor="middle"
                  className="fill-[#64748B] text-[9px] font-mono"
                >
                  {formatHistoryTime(pt.recordedAt)}
                </text>
              </g>
            );
          })}
        </svg>
      )}

      {!loading && points.length > 0 && (
        <ul className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
          {points.map((pt, idx) => {
            const prev = idx > 0 ? points[idx - 1] : null;
            const delta = prev ? pt.score - prev.score : null;
            const ptTier = tierFor(pt.score);
            return (
              <li
                key={`${pt.recordedAt}-${idx}`}
                onClick={() => setSelectedIdx(idx)}
                className={`flex items-start justify-between gap-3 px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                  selectedIdx === idx ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'
                }`}
              >
                <div className="flex items-start gap-2 min-w-0">
                  <span className="font-mono text-[11px] text-[#64748B] shrink-0 pt-0.5">
                    {formatHistoryTime(pt.recordedAt)}
                  </span>
                  <span className="text-[#CBD5E1] break-words">
                    {pt.reason || <span className="text-[#64748B] italic">Sans commentaire</span>}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0 font-mono tabular-nums">
                  {delta !== null && delta !== 0 && (
                    <span
                      className={`text-[10px] font-semibold ${
                        delta > 0 ? 'text-[#10B981]' : 'text-[#F43F5E]'
                      }`}
                    >
                      {delta > 0 ? '+' : ''}
                      {delta.toFixed(1)}
                    </span>
                  )}
                  <span className="font-bold" style={{ color: ptTier.color }}>
                    {pt.score.toFixed(1)}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/**
 * Read-only modal for inspecting a friend's rated day.
 * Privacy guarantee: never displays private text notes or intra-day history.
 */
export function FriendDayDialog({
  friendName,
  year,
  monthIndex,
  day,
  score,
  onClose,
}: {
  friendName: string;
  year: number;
  monthIndex: number;
  day: number;
  score: number;
  onClose: () => void;
}) {
  const reducedMotion = useReducedMotion();
  const tier = tierFor(score);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <motion.div
        initial={reducedMotion ? false : { opacity: 0, y: 16, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.98 }}
        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
        className="w-full max-w-sm rounded-2xl border border-white/[0.1] bg-[#111520] shadow-[0_24px_70px_rgba(0,0,0,0.65)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.06]">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-[#64748B] font-medium">
              Journal de {friendName}
            </p>
            <h3 className="font-display text-base font-bold text-[#F8FAFC] capitalize">
              {day} {MONTHS_FULL[monthIndex]} {year}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="w-8 h-8 rounded-lg border border-white/[0.08] bg-[#0B0E14] text-[#94A3B8] hover:text-[#F8FAFC] inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 flex flex-col items-center text-center gap-3">
          <MoodFace score={score} size={88} />
          <div className="flex items-baseline gap-1">
            <span className="font-mono tabular-nums text-4xl font-bold text-[#F8FAFC]">
              {score.toFixed(1)}
            </span>
            <span className="font-mono text-sm text-[#64748B]">/ 10</span>
          </div>
          <p className="text-sm font-semibold" style={{ color: tier.color }}>
            {tier.name}
          </p>
          <p className="text-xs text-[#64748B] pt-1">
            Les notes écrites restent strictement privées.
          </p>
        </div>
      </motion.div>
    </motion.div>
  );
}
