import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  RotateCcw,
  X,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import React, { useEffect, useRef, useState } from 'react';
import { COUNTRY_NAMES_FR_BY_ID } from '../../shared/countryNamesFr.ts';
import { normalizeMediaUrl } from '../../shared/mediaUrl.ts';
import { deriveShortIdFromSeed } from '../../shared/shortId.ts';
import type {
  AnswerMode,
  OrderItemKind,
  QuizQuestion,
} from '../../shared/types.ts';
import {
  HISTORY_ORDER_CATEGORY,
  MAP_COUNTRY_CATEGORY,
  MAP_FRANCE_CATEGORY,
  MATH_CATEGORY,
  ORDER_GENERAL_CATEGORY,
} from '../../shared/types.ts';
import type { AdminToast, OrderItemDraft, QuestionFormState } from './types.ts';

export const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

export const SPRING_SNAPPY = {
  type: 'spring' as const,
  stiffness: 480,
  damping: 34,
  mass: 0.72,
};

export const SPRING_POP = {
  type: 'spring' as const,
  stiffness: 560,
  damping: 20,
  mass: 0.6,
};

export const SPRING_PLAYFUL = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 18,
  mass: 0.65,
};

export const SPRING_SETTLE = {
  type: 'spring' as const,
  stiffness: 340,
  damping: 28,
  mass: 0.85,
};

export function isDeezerAutoQuestion(questionId: string): boolean {
  return questionId.startsWith('deezer-btv2-') || questionId.startsWith('deezer-order-');
}

export function getQuestionShortId(q: Pick<QuizQuestion, 'id' | 'shortId'>): string {
  return q.shortId ?? deriveShortIdFromSeed(q.id);
}

const numberFormatter = new Intl.NumberFormat('fr-FR');
export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return '0';
  return numberFormatter.format(Math.round(value));
}

const dateTimeFormatter = new Intl.DateTimeFormat('fr-FR', {
  day: '2-digit',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

export function formatDateTime(ts: number): string {
  if (!Number.isFinite(ts) || ts <= 0) return '—';
  return dateTimeFormatter.format(new Date(ts));
}

const timeFormatter = new Intl.DateTimeFormat('fr-FR', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

export function formatTime(ts: number): string {
  if (!Number.isFinite(ts) || ts <= 0) return '—';
  return timeFormatter.format(new Date(ts));
}

export function formatRelativeTime(ts: number, now = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((now - ts) / 1000));
  if (diffSec < 10) return 'à l’instant';
  if (diffSec < 60) return `il y a ${diffSec} s`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `il y a ${diffMin} min`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `il y a ${diffHr} h`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `il y a ${diffDay} j`;
  return formatDateTime(ts);
}

export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '0 s';
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  if (totalSec < 60) return `${totalSec} s`;
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  if (min < 60) return sec > 0 ? `${min} min ${String(sec).padStart(2, '0')}` : `${min} min`;
  const hr = Math.floor(min / 60);
  const remMin = min % 60;
  return remMin > 0 ? `${hr} h ${String(remMin).padStart(2, '0')}` : `${hr} h`;
}

export function formatUptime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 60) return '< 1 min';
  const days = Math.floor(sec / 86400);
  const hours = Math.floor((sec % 86400) / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  if (days > 0) return `${days} j ${hours} h`;
  if (hours > 0) return `${hours} h ${String(mins).padStart(2, '0')}`;
  return `${mins} min`;
}

export function formatCountdownSec(targetMs: number | null, syncedNowMs: number): string {
  if (!targetMs) return '—';
  const remSec = Math.max(0, Math.ceil((targetMs - syncedNowMs) / 1000));
  if (remSec < 60) return `${remSec} s`;
  const min = Math.floor(remSec / 60);
  const sec = remSec % 60;
  return `${min}:${String(sec).padStart(2, '0')}`;
}

export function safeMediaUrl(raw: string | undefined | null): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('//')) return null;
  if (trimmed.startsWith('/')) {
    return trimmed.includes('\0') ? null : trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return normalizeMediaUrl(parsed.toString()) ?? parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function formatExpectedAnswer(q: QuizQuestion): string {
  if (q.answerMode === 'map') {
    return (
      q.mapTargetCountryName ||
      (q.mapTargetCountryId ? COUNTRY_NAMES_FR_BY_ID[q.mapTargetCountryId] : undefined) ||
      q.correctAnswerDisplay ||
      '—'
    );
  }
  if (q.answerMode === 'order' && q.orderItems && q.orderItems.length > 0) {
    let ordered = [...q.orderItems];
    if (q.correctOrderIds && q.correctOrderIds.length > 0) {
      const byId = new Map(q.orderItems.map((item) => [item.id, item]));
      const mapped = q.correctOrderIds
        .map((id) => byId.get(id))
        .filter((item): item is NonNullable<typeof item> => Boolean(item));
      if (mapped.length > 0) ordered = mapped;
    } else {
      ordered.sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0));
    }
    return ordered.map((item, idx) => `${idx + 1}. ${item.title}`).join(' › ');
  }
  if (q.answerMode === 'qcm') {
    return q.options?.[q.correctIndex ?? 0] ?? '—';
  }
  return q.correctAnswerDisplay || q.acceptedAnswers?.[0] || '—';
}

export function maskCode(code: string, discreet: boolean): string {
  if (!discreet) return code;
  if (code.length <= 2) return '••';
  return `${code.slice(0, 1)}${'•'.repeat(Math.max(2, code.length - 1))}`;
}

export function defaultOrderKindForCategory(category: string): OrderItemKind {
  if (category === HISTORY_ORDER_CATEGORY) return 'history';
  if (category === MATH_CATEGORY) return 'math';
  if (category === ORDER_GENERAL_CATEGORY) return 'country';
  return 'generic';
}

export function createEmptyOrderItem(index: number, kind: OrderItemKind = 'generic'): OrderItemDraft {
  return {
    id: `item-${Date.now().toString(36)}-${index}`,
    title: '',
    subtitle: '',
    itemKind: kind,
    countryCode: '',
    metricDisplay: '',
  };
}

export function createEmptyForm(defaultCategory = 'Culture générale'): QuestionFormState {
  const inferredMode: AnswerMode =
    defaultCategory === MAP_COUNTRY_CATEGORY || defaultCategory === MAP_FRANCE_CATEGORY
      ? 'map'
      : defaultCategory === HISTORY_ORDER_CATEGORY || defaultCategory === ORDER_GENERAL_CATEGORY
        ? 'order'
        : 'qcm';
  const kind = defaultOrderKindForCategory(defaultCategory);
  return {
    prompt: '',
    category: defaultCategory,
    difficulty: 'moyen',
    answerMode: inferredMode,
    mediaType: 'none',
    mediaUrl: '',
    options: ['', '', '', ''],
    correctIndex: 0,
    acceptedAnswersText: '',
    correctAnswerDisplay: '',
    disableTypoTolerance: false,
    orderItems: [
      createEmptyOrderItem(1, kind),
      createEmptyOrderItem(2, kind),
      createEmptyOrderItem(3, kind),
      createEmptyOrderItem(4, kind),
    ],
    orderGenreLabel: '',
    mapTargetCountryId: '250',
    mapTargetCountryName: COUNTRY_NAMES_FR_BY_ID['250'] ?? 'France',
    explanation: '',
    explanationMediaType: 'none',
    explanationMediaUrl: '',
    author: '',
    isRavus: false,
  };
}

export function formFromQuestion(q: QuizQuestion): QuestionFormState {
  const opts = q.options ?? [];
  const kind = defaultOrderKindForCategory(q.category);
  let orderedDrafts: OrderItemDraft[] = [];
  if (q.orderItems && q.orderItems.length > 0) {
    let source = [...q.orderItems];
    if (q.correctOrderIds && q.correctOrderIds.length > 0) {
      const byId = new Map(q.orderItems.map((item) => [item.id, item]));
      const mapped = q.correctOrderIds
        .map((id) => byId.get(id))
        .filter((item): item is NonNullable<typeof item> => Boolean(item));
      if (mapped.length > 0) source = mapped;
    } else {
      source.sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0));
    }
    orderedDrafts = source.slice(0, 6).map((item, idx) => ({
      id: item.id || `item-${idx + 1}`,
      title: item.title || '',
      subtitle: item.subtitle ?? item.artist ?? '',
      itemKind: item.itemKind ?? kind,
      countryCode: item.countryCode ?? '',
      metricDisplay: item.metricDisplay ?? '',
    }));
  }
  while (orderedDrafts.length < 3) {
    orderedDrafts.push(createEmptyOrderItem(orderedDrafts.length + 1, kind));
  }

  const countryId = q.mapTargetCountryId ?? '250';
  const countryName =
    q.mapTargetCountryName ?? COUNTRY_NAMES_FR_BY_ID[countryId] ?? COUNTRY_NAMES_FR_BY_ID['250'] ?? 'France';

  return {
    prompt: q.prompt ?? '',
    category: q.category || 'Culture générale',
    difficulty: q.difficulty === 'facile' || q.difficulty === 'difficile' ? q.difficulty : 'moyen',
    answerMode: q.answerMode ?? 'qcm',
    mediaType: q.mediaType ?? 'none',
    mediaUrl: q.mediaUrl ?? '',
    options: [opts[0] ?? '', opts[1] ?? '', opts[2] ?? '', opts[3] ?? ''],
    correctIndex: typeof q.correctIndex === 'number' ? Math.max(0, Math.min(3, q.correctIndex)) : 0,
    acceptedAnswersText: (q.acceptedAnswers ?? []).join(', '),
    correctAnswerDisplay: q.correctAnswerDisplay ?? '',
    disableTypoTolerance: Boolean(q.disableTypoTolerance),
    orderItems: orderedDrafts,
    orderGenreLabel: q.orderGenreLabel ?? '',
    mapTargetCountryId: countryId,
    mapTargetCountryName: countryName,
    explanation: q.explanation ?? '',
    explanationMediaType: q.explanationMediaType ?? 'none',
    explanationMediaUrl: q.explanationMediaUrl ?? '',
    author: q.author ?? '',
    isRavus: Boolean(q.isRavus),
  };
}

export function buildPayloadFromForm(form: QuestionFormState): Record<string, unknown> {
  const base: Record<string, unknown> = {
    prompt: form.prompt.trim(),
    category: form.category.trim(),
    difficulty: form.difficulty,
    answerMode: form.answerMode,
    explanation: form.explanation.trim() || undefined,
    explanationMediaType: form.explanationMediaType,
    explanationMediaUrl:
      form.explanationMediaType === 'none' ? undefined : form.explanationMediaUrl.trim(),
    author: form.author.trim() || undefined,
    isRavus: form.isRavus,
  };

  if (form.answerMode === 'qcm') {
    return {
      ...base,
      mediaType: form.mediaType,
      mediaUrl: form.mediaType === 'none' ? undefined : form.mediaUrl.trim(),
      options: form.options.map((o) => o.trim()),
      correctIndex: form.correctIndex,
    };
  }

  if (form.answerMode === 'map') {
    const resolvedName =
      COUNTRY_NAMES_FR_BY_ID[form.mapTargetCountryId] ?? form.mapTargetCountryName.trim();
    return {
      ...base,
      mediaType: 'none',
      mapTargetCountryId: form.mapTargetCountryId.trim(),
      mapTargetCountryName: resolvedName || undefined,
      correctAnswerDisplay: resolvedName || form.correctAnswerDisplay.trim() || undefined,
    };
  }

  if (form.answerMode === 'order') {
    const cleaned = form.orderItems
      .filter((item) => item.title.trim().length > 0)
      .slice(0, 6)
      .map((item, idx) => ({
        id: item.id.trim() || `item-${idx + 1}`,
        title: item.title.trim(),
        subtitle: item.subtitle.trim() || undefined,
        artist: item.subtitle.trim(),
        itemKind: item.itemKind,
        countryCode: item.countryCode.trim().toUpperCase() || undefined,
        metricDisplay: item.metricDisplay.trim() || undefined,
      }));
    return {
      ...base,
      mediaType: 'none',
      orderGenreLabel: form.orderGenreLabel.trim() || undefined,
      orderItems: cleaned,
      correctOrderIds: cleaned.map((item) => item.id),
    };
  }

  const acceptedAnswers = form.acceptedAnswersText
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  return {
    ...base,
    mediaType: form.mediaType,
    mediaUrl: form.mediaType === 'none' ? undefined : form.mediaUrl.trim(),
    acceptedAnswers,
    correctAnswerDisplay: form.correctAnswerDisplay.trim() || acceptedAnswers[0] || '',
    disableTypoTolerance: form.disableTypoTolerance,
  };
}

export const AnimatedCounter = React.memo(function AnimatedCounter({
  value,
  className = '',
}: {
  value: number;
  className?: string;
}) {
  const prefersReduced = useReducedMotion();
  const [display, setDisplay] = useState(value);
  const fromRef = useRef(value);

  useEffect(() => {
    const target = Number.isFinite(value) ? value : 0;
    if (prefersReduced) {
      fromRef.current = target;
      setDisplay(target);
      return;
    }
    const startVal = fromRef.current;
    if (startVal === target) return;
    const duration = 380;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = Math.round(startVal + (target - startVal) * eased);
      setDisplay(next);
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        fromRef.current = target;
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      fromRef.current = target;
    };
  }, [value, prefersReduced]);

  return <span className={`font-mono tabular-nums ${className}`}>{formatNumber(display)}</span>;
});

export function AdminStudioWordmark({ compact = false }: { compact?: boolean }) {
  return (
    <motion.div
      className="group inline-flex items-center gap-2.5 select-none"
      whileHover="hover"
    >
      <motion.span
        variants={{
          hover: { rotate: -8, scale: 1.08 },
        }}
        transition={SPRING_PLAYFUL}
        className={`relative flex shrink-0 items-center justify-center rounded-lg border border-amber-400/35 bg-amber-400 text-[#090D16] ${
          compact ? 'h-7 w-7' : 'h-8 w-8'
        }`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className={compact ? 'h-4 w-4' : 'h-[18px] w-[18px]'} fill="currentColor">
          <path d="M12 2L14.9 8.6L22 9.3L16.6 14L18.2 21L12 17.3L5.8 21L7.4 14L2 9.3L9.1 8.6L12 2Z" />
        </svg>
      </motion.span>
      <div className="inline-flex items-baseline gap-2">
        <span
          className={`font-display font-extrabold tracking-tight text-white whitespace-nowrap ${
            compact ? 'text-[17px]' : 'text-xl'
          }`}
        >
          Le <span className="text-amber-400">Quiz</span>
        </span>
        <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400 whitespace-nowrap">
          Atelier
        </span>
      </div>
    </motion.div>
  );
}

export function AnimatedBadgeCount({
  value,
  className = '',
}: {
  value: number;
  className?: string;
}) {
  return (
    <motion.span
      key={value}
      initial={{ scale: 0.72, opacity: 0.6 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={SPRING_PLAYFUL}
      className={`inline-block font-mono text-xs font-semibold tabular-nums ${className}`}
    >
      {formatNumber(value)}
    </motion.span>
  );
}

interface AdminTabErrorBoundaryProps {
  resetKey: string;
  onGoOverview: () => void;
  children: React.ReactNode;
}

interface AdminTabErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

export class AdminTabErrorBoundary extends React.Component<
  AdminTabErrorBoundaryProps,
  AdminTabErrorBoundaryState
> {
  constructor(props: AdminTabErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: null };
  }

  static getDerivedStateFromError(error: unknown): AdminTabErrorBoundaryState {
    const msg = error instanceof Error ? error.message : 'Erreur d’affichage inattendue.';
    return { hasError: true, errorMessage: msg };
  }

  override componentDidUpdate(prevProps: AdminTabErrorBoundaryProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, errorMessage: null });
    }
  }

  override componentDidCatch(error: unknown) {
    console.error('[admin] Tab render error:', error);
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-rose-500/25 bg-[#0F1422] px-6 py-16 text-center">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-300">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <h2 className="font-display text-base font-semibold text-white">
            Impossible d’afficher cette section
          </h2>
          <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-400">
            {this.state.errorMessage || 'Un problème passager est survenu lors du changement d’onglet.'}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, errorMessage: null })}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3.5 py-2 text-xs font-semibold text-[#090D16] transition-colors hover:bg-amber-300 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Réessayer
            </button>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, errorMessage: null });
                this.props.onGoOverview();
              }}
              className="rounded-lg border border-white/[0.10] bg-[#0B0F1A] px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-white/[0.18] hover:text-white cursor-pointer"
            >
              Vue d’ensemble
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function AudioEqualizer({ className = '' }: { className?: string }) {
  return (
    <span
      className={`inline-flex h-3.5 items-end gap-[2px] ${className}`}
      aria-hidden="true"
    >
      <span className="lequiz-admin-eq-bar h-full w-[2.5px] rounded-[1px] bg-amber-400" />
      <span className="lequiz-admin-eq-bar h-full w-[2.5px] rounded-[1px] bg-amber-400" />
      <span className="lequiz-admin-eq-bar h-full w-[2.5px] rounded-[1px] bg-amber-400" />
    </span>
  );
}

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  count?: number;
}

export function SegmentedControl<T extends string>({
  name,
  value,
  options,
  onChange,
  size = 'sm',
  accent = 'amber',
}: {
  name: string;
  value: T;
  options: SegmentedOption<T>[];
  onChange: (next: T) => void;
  size?: 'xs' | 'sm';
  accent?: 'amber' | 'violet';
}) {
  const activeBg = accent === 'violet' ? 'bg-[#772CE8]/25 border-[#A970FF]/35' : 'bg-white/[0.10] border-white/[0.12]';
  const activeText = accent === 'violet' ? 'text-[#D6BCFA]' : 'text-white';
  const pad = size === 'xs' ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-xs';

  return (
    <div
      role="tablist"
      aria-label={name}
      className="inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-lg border border-white/[0.08] bg-[#0B0F1A] p-0.5"
    >
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(opt.value)}
            className={`relative inline-flex items-center gap-1.5 rounded-md font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${pad} ${
              selected ? activeText : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {selected && (
              <motion.span
                layoutId={`seg-${name}`}
                transition={SPRING_SNAPPY}
                className={`absolute inset-0 rounded-md border ${activeBg}`}
              />
            )}
            <span className="relative z-10">{opt.label}</span>
            {typeof opt.count === 'number' && opt.count > 0 && (
              <span
                className={`relative z-10 font-mono text-[11px] tabular-nums ${
                  selected ? 'text-slate-200' : 'text-slate-500'
                }`}
              >
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function AdminToastStack({
  toasts,
  onDismiss,
}: {
  toasts: AdminToast[];
  onDismiss: (id: string) => void;
}) {
  return (
    <div
      className="pointer-events-none fixed bottom-4 right-4 z-[80] flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2"
      aria-live="polite"
      aria-atomic="false"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => {
          const icon =
            toast.kind === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            ) : toast.kind === 'error' ? (
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
            ) : toast.kind === 'ravus' ? (
              <Zap className="h-4 w-4 shrink-0 text-[#A970FF]" />
            ) : (
              <Info className="h-4 w-4 shrink-0 text-sky-400" />
            );
          const barColor =
            toast.kind === 'success'
              ? 'bg-emerald-400/70'
              : toast.kind === 'error'
                ? 'bg-rose-400/70'
                : toast.kind === 'ravus'
                  ? 'bg-[#A970FF]/80'
                  : 'bg-sky-400/70';

          return (
            <motion.div
              key={toast.id}
              layout
              initial={{ opacity: 0, y: 14, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 24, scale: 0.96 }}
              transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
              className="pointer-events-auto relative overflow-hidden rounded-xl border border-white/[0.10] bg-[#121829] px-3.5 py-2.5 text-sm text-slate-100 shadow-[0_14px_34px_rgba(0,0,0,0.45)]"
            >
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5">{icon}</span>
                <p className="min-w-0 flex-1 text-[13px] leading-snug text-slate-100">
                  {toast.message}
                </p>
                <button
                  type="button"
                  onClick={() => onDismiss(toast.id)}
                  className="shrink-0 rounded-md p-0.5 text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-white cursor-pointer"
                  aria-label="Fermer la notification"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <motion.div
                initial={{ scaleX: 1 }}
                animate={{ scaleX: 0 }}
                transition={{ duration: toast.durationMs / 1000, ease: 'linear' }}
                className={`absolute bottom-0 left-0 right-0 h-[2px] origin-left ${barColor}`}
              />
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
