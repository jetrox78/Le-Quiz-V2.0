import { motion, useReducedMotion } from 'motion/react';
import { Calendar, Check, MapPin, Minus, Plus, Send, EyeOff, Trophy } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import type { GuessScoreMatch, GuessScoreReveal } from '../shared/types.ts';

interface GuessScoreStageProps {
  questionId: string;
  match: GuessScoreMatch;
  reveal?: GuessScoreReveal;
  compact?: boolean;
  streamerMode?: boolean;
  hasAnswered?: boolean;
  hideChoiceLive?: boolean;
  submittedScoreText?: string | null;
  isCorrect?: boolean;
  onDraftChange?: (questionId: string, draft: string) => void;
  onSubmitScore?: (formattedScore: string) => void;
}

function TeamCrest({
  name,
  code,
  kind,
  logoUrl,
  color,
  sizeClass,
}: {
  name: string;
  code: string;
  kind: 'club' | 'nation';
  logoUrl?: string;
  color: string;
  sizeClass: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [logoUrl]);

  if (logoUrl && !failed) {
    if (kind === 'nation') {
      return (
        <div
          className={`flex items-center justify-center ${sizeClass} shrink-0 overflow-hidden rounded-[6px] border border-white/15 bg-[#080B14] shadow-[0_6px_14px_rgba(0,0,0,0.45)]`}
        >
          <img
            src={logoUrl}
            alt={name}
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className="h-full w-full object-cover"
          />
        </div>
      );
    }
    return (
      <div className={`flex items-center justify-center ${sizeClass} shrink-0`}>
        <img
          src={logoUrl}
          alt={name}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.5)]"
        />
      </div>
    );
  }

  // Crisp shield monogram fallback (used for non-licensed clubs like AC Milan / Inter Milan)
  return (
    <div className={`flex items-center justify-center ${sizeClass} shrink-0`} aria-label={name}>
      <svg viewBox="0 0 48 54" className="h-full w-full drop-shadow-[0_6px_12px_rgba(0,0,0,0.45)]">
        <path
          d="M24 3 L43 10 V26 C43 38.5 34.8 46.8 24 51 C13.2 46.8 5 38.5 5 26 V10 Z"
          fill={color}
          stroke="#F8FAFC"
          strokeOpacity="0.45"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M24 7 L39 12.5 V25.5 C39 35.8 32.4 42.6 24 46.2 C15.6 42.6 9 35.8 9 25.5 V12.5 Z"
          fill="#090C15"
          fillOpacity="0.42"
        />
        <text
          x="24"
          y="31"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="13.5"
          fontWeight="800"
          letterSpacing="0.5"
          fontFamily="Outfit, ui-sans-serif, system-ui, sans-serif"
        >
          {code}
        </text>
      </svg>
    </div>
  );
}

function sanitizeDigitInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 2);
  if (!digits) return '';
  const num = Number(digits);
  if (!Number.isFinite(num)) return '';
  return String(Math.min(30, num));
}

function parseDisplayPair(raw?: string | null): { home: string; away: string } | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/[–—:/.]/g, '-');
  const m = cleaned.match(/^(\d{1,2})(?:\s*-\s*|\s+)(\d{1,2})$/);
  if (!m) return null;
  return { home: m[1], away: m[2] };
}

function MinimalFootballIcon({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.6" />
      <polygon
        points="12,7.2 16.2,10.2 14.6,15.1 9.4,15.1 7.8,10.2"
        fill="currentColor"
      />
      <path
        d="M12 7.2V2.6M16.2 10.2L20.9 8.7M14.6 15.1L17.5 19.3M9.4 15.1L6.5 19.3M7.8 10.2L3.1 8.7"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export const GuessScoreStage = React.memo(function GuessScoreStage({
  questionId,
  match,
  reveal,
  compact = false,
  streamerMode = false,
  hasAnswered = false,
  hideChoiceLive = false,
  submittedScoreText,
  isCorrect,
  onDraftChange,
  onSubmitScore,
}: GuessScoreStageProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const isRevealed = Boolean(reveal);
  const data = reveal ?? match;

  const homeInputRef = useRef<HTMLInputElement | null>(null);
  const awayInputRef = useRef<HTMLInputElement | null>(null);
  const desktopAwayInputRef = useRef<HTMLInputElement | null>(null);

  const [homeDraft, setHomeDraft] = useState('');
  const [awayDraft, setAwayDraft] = useState('');

  useEffect(() => {
    setHomeDraft('');
    setAwayDraft('');
  }, [questionId]);

  const hasAnyFilled = homeDraft !== '' || awayDraft !== '';

  // Blank team score defaults to 0 on draft (when at least one side was entered) and on submit.
  const pushDraft = (nextHome: string, nextAway: string) => {
    if (!onDraftChange || isRevealed || hasAnswered) return;
    if (nextHome !== '' || nextAway !== '') {
      onDraftChange(questionId, `${nextHome || '0'}-${nextAway || '0'}`);
    } else {
      onDraftChange(questionId, '');
    }
  };

  const handleHomeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = sanitizeDigitInput(e.target.value);
    setHomeDraft(val);
    pushDraft(val, awayDraft);
  };

  const handleAwayChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = sanitizeDigitInput(e.target.value);
    setAwayDraft(val);
    pushDraft(homeDraft, val);
  };

  const stepSide = (side: 'home' | 'away', delta: number) => {
    if (isRevealed || hasAnswered) return;
    const current = side === 'home' ? homeDraft : awayDraft;
    const base = current === '' ? 0 : Number(current);
    const next = Math.max(0, Math.min(30, base + delta));
    const nextStr = String(next);
    if (side === 'home') {
      setHomeDraft(nextStr);
      pushDraft(nextStr, awayDraft);
    } else {
      setAwayDraft(nextStr);
      pushDraft(homeDraft, nextStr);
    }
  };

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isRevealed || hasAnswered || !onSubmitScore) return;
    const finalHome = homeDraft || '0';
    const finalAway = awayDraft || '0';
    onSubmitScore(`${finalHome} - ${finalAway}`);
  };

  const submittedPair = parseDisplayPair(submittedScoreText);
  const homeWon = isRevealed && reveal ? reveal.homeScore > reveal.awayScore : false;
  const awayWon = isRevealed && reveal ? reveal.awayScore > reveal.homeScore : false;
  const homeScorers = reveal?.homeScorers ?? [];
  const awayScorers = reveal?.awayScorers ?? [];
  const hasAnyScorers = homeScorers.length > 0 || awayScorers.length > 0;

  const accentBorder = streamerMode ? 'border-[#9146FF]/40' : 'border-amber-400/45';
  const focusRing = streamerMode ? 'focus:border-[#A970FF]' : 'focus:border-amber-400';
  const crestSize = compact
    ? data.homeKind === 'nation'
      ? 'h-9 w-13 sm:h-10 sm:w-14'
      : 'h-12 w-12 sm:h-13 sm:w-13'
    : data.homeKind === 'nation'
      ? 'h-11 w-16 sm:h-14 sm:w-20'
      : 'h-14 w-14 sm:h-18 sm:w-18';

  const awayCrestSize = compact
    ? data.awayKind === 'nation'
      ? 'h-9 w-13 sm:h-10 sm:w-14'
      : 'h-12 w-12 sm:h-13 sm:w-13'
    : data.awayKind === 'nation'
      ? 'h-11 w-16 sm:h-14 sm:w-20'
      : 'h-14 w-14 sm:h-18 sm:w-18';

  const scoreBoxSize = compact
    ? 'h-12 w-12 text-2xl sm:h-14 sm:w-14 sm:text-3xl'
    : 'h-12 w-12 text-2xl sm:h-[68px] sm:w-[68px] sm:text-4xl';

  const renderScoreForm = () => {
    if (isRevealed && reveal) {
      return (
        <div className="flex flex-col items-center gap-1 text-center">
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0.35, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
            className="flex items-center gap-2 font-mono text-3xl font-extrabold leading-none tracking-tight tabular-nums sm:gap-2.5 sm:text-[38px]"
          >
            <span className={homeWon ? 'text-white' : awayWon ? 'text-slate-400' : 'text-white'}>
              {reveal.homeScore}
            </span>
            <span className="text-xl font-bold text-slate-500 sm:text-2xl">-</span>
            <span className={awayWon ? 'text-white' : homeWon ? 'text-slate-400' : 'text-white'}>
              {reveal.awayScore}
            </span>
          </motion.div>

          <span className="text-[11px] font-medium text-slate-400 sm:text-xs">
            Fin du match
          </span>
        </div>
      );
    }

    if (hasAnswered) {
      if (hideChoiceLive) {
        return (
          <div className="flex items-center gap-2 rounded-lg border border-[#9146FF]/35 bg-[#100E1B] px-3 py-2 text-xs text-[#D4D2E4]">
            <EyeOff className="h-3.5 w-3.5 shrink-0 text-[#A970FF]" />
            <span>Score masqué</span>
          </div>
        );
      }
      return (
        <div className="flex flex-col items-center gap-1.5">
          <div className="flex items-center gap-2 sm:gap-2.5">
            <div
              className={`flex items-center justify-center rounded-lg border bg-[#080B14] font-mono font-extrabold tabular-nums text-amber-200 ${accentBorder} ${scoreBoxSize}`}
            >
              {submittedPair ? submittedPair.home : '?'}
            </div>
            <span className="font-mono text-xl font-bold text-slate-500 sm:text-2xl">–</span>
            <div
              className={`flex items-center justify-center rounded-lg border bg-[#080B14] font-mono font-extrabold tabular-nums text-amber-200 ${accentBorder} ${scoreBoxSize}`}
            >
              {submittedPair ? submittedPair.away : '?'}
            </div>
          </div>
          <span className="flex items-center gap-1 text-[11px] font-medium text-amber-200/90">
            <Check className="h-3 w-3" />
            Enregistré
          </span>
        </div>
      );
    }

    return (
      <div className="flex flex-col items-center gap-1.5">
        {/* Mobile: horizontal inline [−] [0] [+] – [−] [0] [+] with generous thumb hitboxes */}
        <div className="flex items-center justify-center gap-1.5 sm:hidden">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => stepSide('home', -1)}
              aria-label={`Retirer un but à ${data.homeName}`}
              className="flex h-10 w-9 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] text-slate-200 transition active:scale-95 active:bg-white/15"
            >
              <Minus className="h-4 w-4" />
            </button>
            <input
              ref={homeInputRef}
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={2}
              autoComplete="off"
              autoFocus={false}
              aria-label={`Score de ${data.homeName}`}
              placeholder="0"
              value={homeDraft}
              onChange={handleHomeChange}
              onKeyDown={(e) => {
                if (e.key === '-' || e.key === ':' || e.key === ' ') {
                  e.preventDefault();
                  awayInputRef.current?.focus();
                } else if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              className={`rounded-lg border border-white/20 bg-[#080B14] text-center font-mono font-extrabold tabular-nums text-white placeholder:text-slate-600 focus:outline-none ${scoreBoxSize} ${focusRing}`}
            />
            <button
              type="button"
              onClick={() => stepSide('home', 1)}
              aria-label={`Ajouter un but à ${data.homeName}`}
              className="flex h-10 w-9 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] text-slate-200 transition active:scale-95 active:bg-white/15"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>

          <span className="px-0.5 font-mono text-lg font-bold text-slate-500">–</span>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => stepSide('away', -1)}
              aria-label={`Retirer un but à ${data.awayName}`}
              className="flex h-10 w-9 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] text-slate-200 transition active:scale-95 active:bg-white/15"
            >
              <Minus className="h-4 w-4" />
            </button>
            <input
              ref={awayInputRef}
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={2}
              autoComplete="off"
              aria-label={`Score de ${data.awayName}`}
              placeholder="0"
              value={awayDraft}
              onChange={handleAwayChange}
              onKeyDown={(e) => {
                if (e.key === 'Backspace' && awayDraft === '') {
                  homeInputRef.current?.focus();
                } else if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              className={`rounded-lg border border-white/20 bg-[#080B14] text-center font-mono font-extrabold tabular-nums text-white placeholder:text-slate-600 focus:outline-none ${scoreBoxSize} ${focusRing}`}
            />
            <button
              type="button"
              onClick={() => stepSide('away', 1)}
              aria-label={`Ajouter un but à ${data.awayName}`}
              className="flex h-10 w-9 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] text-slate-200 transition active:scale-95 active:bg-white/15"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Tablet/Desktop: compact stacked input over steppers */}
        <div className="hidden items-center gap-2.5 sm:flex">
          {/* Home score input + steppers */}
          <div className="flex flex-col items-center gap-1">
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={2}
              autoComplete="off"
              autoFocus={false}
              aria-label={`Score de ${data.homeName}`}
              placeholder="0"
              value={homeDraft}
              onChange={handleHomeChange}
              onKeyDown={(e) => {
                if (e.key === '-' || e.key === ':' || e.key === ' ') {
                  e.preventDefault();
                  desktopAwayInputRef.current?.focus();
                } else if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              className={`rounded-lg border border-white/20 bg-[#080B14] text-center font-mono font-extrabold tabular-nums text-white placeholder:text-slate-600 focus:outline-none ${scoreBoxSize} ${focusRing}`}
            />
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => stepSide('home', -1)}
                aria-label={`Retirer un but à ${data.homeName}`}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-[5px] border border-white/10 bg-white/[0.04] text-slate-300 transition hover:bg-white/10 hover:text-white active:translate-y-px"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => stepSide('home', 1)}
                aria-label={`Ajouter un but à ${data.homeName}`}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-[5px] border border-white/10 bg-white/[0.04] text-slate-300 transition hover:bg-white/10 hover:text-white active:translate-y-px"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <span className="mb-7 font-mono text-2xl font-bold text-slate-500">–</span>

          {/* Away score input + steppers */}
          <div className="flex flex-col items-center gap-1">
            <input
              ref={desktopAwayInputRef}
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={2}
              autoComplete="off"
              aria-label={`Score de ${data.awayName}`}
              placeholder="0"
              value={awayDraft}
              onChange={handleAwayChange}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              className={`rounded-lg border border-white/20 bg-[#080B14] text-center font-mono font-extrabold tabular-nums text-white placeholder:text-slate-600 focus:outline-none ${scoreBoxSize} ${focusRing}`}
            />
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => stepSide('away', -1)}
                aria-label={`Retirer un but à ${data.awayName}`}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-[5px] border border-white/10 bg-white/[0.04] text-slate-300 transition hover:bg-white/10 hover:text-white active:translate-y-px"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => stepSide('away', 1)}
                aria-label={`Ajouter un but à ${data.awayName}`}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-[5px] border border-white/10 bg-white/[0.04] text-slate-300 transition hover:bg-white/10 hover:text-white active:translate-y-px"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <motion.div
      key={isRevealed ? `gscore-rev-${questionId}` : `gscore-${questionId}`}
      initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
      className={compact ? 'mt-2' : 'mt-4 sm:mt-5'}
    >
      {/* Broadcast scoreboard plate (matte, single elevation, crisp 1px borders) */}
      <form
        onSubmit={handleSubmit}
        className={`relative mx-auto w-full max-w-[640px] overflow-hidden rounded-xl border border-white/[0.1] shadow-[0_12px_28px_rgba(0,0,0,0.45)] ${
          streamerMode ? 'bg-[#120E1F]' : 'bg-[#0C111E]'
        }`}
      >
        {/* Subtle split team-color top hairline (2px) */}
        <div className="flex h-[3px] w-full" aria-hidden="true">
          <div className="flex-1" style={{ backgroundColor: data.homeColor, opacity: 0.85 }} />
          <div className="flex-1" style={{ backgroundColor: data.awayColor, opacity: 0.85 }} />
        </div>

        {/* Competition & stage header */}
        <div className="flex flex-col items-center gap-0.5 border-b border-white/[0.08] px-4 py-2.5 text-center sm:py-3">
          <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-xs font-semibold tracking-wide text-slate-200 sm:text-[13px]">
            <Trophy
              className={`h-3.5 w-3.5 shrink-0 ${
                streamerMode ? 'text-[#B794FF]' : 'text-amber-400'
              }`}
              aria-hidden="true"
            />
            <span>{data.competition}</span>
            <span aria-hidden="true" className="text-white/25">
              ·
            </span>
            <span className="text-slate-300">{data.stage}</span>
          </div>
          {data.contextLabel && (
            <p className="text-[11.5px] font-medium text-slate-400 sm:text-xs">
              {data.contextLabel}
            </p>
          )}
        </div>

        {/* Main scoreboard row: Home · Score · Away (broadcast horizontal layout on reveal) */}
        {isRevealed && reveal ? (
          <div className="px-3.5 py-5 sm:px-6 sm:py-6">
            <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2.5 sm:gap-4 md:gap-5">
              {/* Home team (Name + Crest side-by-side on desktop like broadcast card) */}
              <div className="flex min-w-0 flex-col-reverse items-center justify-end gap-1.5 text-center sm:flex-row sm:gap-2.5 sm:text-right md:gap-3">
                <span className="min-w-0 font-display text-xs font-bold leading-tight text-white break-words sm:text-[15px] md:text-[17px]">
                  {data.homeName}
                </span>
                <TeamCrest
                  name={data.homeName}
                  code={data.homeCode}
                  kind={data.homeKind}
                  logoUrl={data.homeLogoUrl}
                  color={data.homeColor}
                  sizeClass={crestSize}
                />
              </div>

              {/* Center Score + "Fin du match" */}
              <div className="min-w-[74px] shrink-0 sm:min-w-[92px]">{renderScoreForm()}</div>

              {/* Away team (Crest + Name side-by-side on desktop) */}
              <div className="flex min-w-0 flex-col items-center justify-start gap-1.5 text-center sm:flex-row sm:gap-2.5 sm:text-left md:gap-3">
                <TeamCrest
                  name={data.awayName}
                  code={data.awayCode}
                  kind={data.awayKind}
                  logoUrl={data.awayLogoUrl}
                  color={data.awayColor}
                  sizeClass={awayCrestSize}
                />
                <span className="min-w-0 font-display text-xs font-bold leading-tight text-white break-words sm:text-[15px] md:text-[17px]">
                  {data.awayName}
                </span>
              </div>
            </div>

            {reveal.penaltiesNote && (
              <p className="mt-2 text-center text-[11px] font-semibold text-amber-300 sm:text-xs">
                {reveal.penaltiesNote}
              </p>
            )}

            {/* Goalscorers timeline under the score (exact layout from reference screenshot) */}
            {hasAnyScorers && (
              <motion.div
                initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
                className="mt-4 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-2 border-t border-white/[0.06] pt-3.5 sm:gap-5"
              >
                <div className="min-w-0 space-y-1 text-right text-[11px] leading-snug text-slate-300 sm:text-xs">
                  {homeScorers.map((line, i) => (
                    <p key={i} className="font-medium tabular-nums break-words">
                      {line}
                    </p>
                  ))}
                </div>

                <div className="flex min-w-[20px] justify-center pt-0.5 text-slate-400 sm:min-w-[28px]">
                  <MinimalFootballIcon className="h-3.5 w-3.5" />
                </div>

                <div className="min-w-0 space-y-1 text-left text-[11px] leading-snug text-slate-300 sm:text-xs">
                  {awayScorers.map((line, i) => (
                    <p key={i} className="font-medium tabular-nums break-words">
                      {line}
                    </p>
                  ))}
                </div>
              </motion.div>
            )}
          </div>
        ) : (
          <div
            className={`grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-center sm:gap-5 ${
              compact ? 'px-3 py-4 sm:px-6 sm:py-5' : 'px-3.5 py-4 sm:px-6 sm:py-7'
            }`}
          >
            {/* Mobile Row 1: Both teams cleanly side-by-side with full name room */}
            <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:hidden">
              <div className="flex min-w-0 flex-col items-center gap-1.5 text-center">
                <TeamCrest
                  name={data.homeName}
                  code={data.homeCode}
                  kind={data.homeKind}
                  logoUrl={data.homeLogoUrl}
                  color={data.homeColor}
                  sizeClass={crestSize}
                />
                <span className="max-w-full font-display text-[13px] font-bold leading-tight text-white break-words">
                  {data.homeName}
                </span>
              </div>
              <span className="font-mono text-xs font-bold uppercase text-slate-500">vs</span>
              <div className="flex min-w-0 flex-col items-center gap-1.5 text-center">
                <TeamCrest
                  name={data.awayName}
                  code={data.awayCode}
                  kind={data.awayKind}
                  logoUrl={data.awayLogoUrl}
                  color={data.awayColor}
                  sizeClass={awayCrestSize}
                />
                <span className="max-w-full font-display text-[13px] font-bold leading-tight text-white break-words">
                  {data.awayName}
                </span>
              </div>
            </div>

            {/* Desktop Home Team */}
            <div className="hidden min-w-0 flex-col items-center gap-2 text-center sm:flex">
              <TeamCrest
                name={data.homeName}
                code={data.homeCode}
                kind={data.homeKind}
                logoUrl={data.homeLogoUrl}
                color={data.homeColor}
                sizeClass={crestSize}
              />
              <span
                className={`max-w-full font-display font-bold leading-tight text-white break-words ${
                  compact ? 'text-sm' : 'text-lg'
                }`}
              >
                {data.homeName}
              </span>
            </div>

            {/* Center Score Inputs / Locked */}
            <div className="shrink-0">{renderScoreForm()}</div>

            {/* Desktop Away Team */}
            <div className="hidden min-w-0 flex-col items-center gap-2 text-center sm:flex">
              <TeamCrest
                name={data.awayName}
                code={data.awayCode}
                kind={data.awayKind}
                logoUrl={data.awayLogoUrl}
                color={data.awayColor}
                sizeClass={awayCrestSize}
              />
              <span
                className={`max-w-full font-display font-bold leading-tight text-white break-words ${
                  compact ? 'text-sm' : 'text-lg'
                }`}
              >
                {data.awayName}
              </span>
            </div>
          </div>
        )}

        {/* Match metadata footer (Date · Venue · Extra-time rule clarity) */}
        <div className="flex flex-col items-center gap-1 border-t border-white/[0.08] bg-black/20 px-4 py-2.5 text-center">
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] text-slate-400 sm:text-xs">
            <span className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-300">
              <Calendar className="h-3 w-3 text-slate-500" aria-hidden="true" />
              {data.dateLabel}
            </span>
            <span aria-hidden="true" className="hidden text-white/20 sm:inline">
              ·
            </span>
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3 w-3 text-slate-500" aria-hidden="true" />
              {data.venue}
            </span>
          </div>

          {!isRevealed && data.scoreRuleNote && (
            <p className="text-[11px] font-semibold text-amber-300 sm:text-xs">
              {data.scoreRuleNote}
            </p>
          )}
        </div>

        {/* Action bar during QUESTION (before answering) */}
        {!isRevealed && !hasAnswered && (
          <div className="flex flex-col items-center justify-between gap-2.5 border-t border-white/[0.08] px-4 py-3 sm:flex-row">
            <p className="text-center text-[11.5px] text-slate-400 sm:text-left sm:text-xs">
              Score <strong className="font-semibold text-slate-200">exact uniquement</strong> · case
              vide = <span className="font-mono font-bold text-slate-200">0</span>
            </p>
            <button
              type="submit"
              className={`${
                streamerMode ? 'launch-btn-twitch' : 'launch-btn-amber'
              } inline-flex min-h-[48px] w-full shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg px-5 py-2 text-sm font-extrabold sm:min-h-[42px] sm:w-auto`}
            >
              <Send className="h-3.5 w-3.5" />
              <span>
                {hasAnyFilled
                  ? `Valider ${homeDraft || '0'} – ${awayDraft || '0'}`
                  : 'Valider 0 – 0'}
              </span>
            </button>
          </div>
        )}

        {/* Reveal verdict line if player answered */}
        {isRevealed && reveal && typeof isCorrect === 'boolean' && (
          <div
            className={`flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 border-t border-white/[0.08] px-4 py-2 text-xs ${
              isCorrect ? 'bg-emerald-500/10 text-emerald-300' : 'bg-white/[0.02] text-slate-400'
            }`}
          >
            {isCorrect ? (
              <span className="font-semibold">Score exact trouvé !</span>
            ) : submittedPair ? (
              <span>
                Ta réponse :{' '}
                <span className="font-mono font-bold tabular-nums text-slate-200">
                  {submittedPair.home} – {submittedPair.away}
                </span>
              </span>
            ) : (
              <span>Score exact requis pour marquer les points.</span>
            )}
          </div>
        )}
      </form>
    </motion.div>
  );
});
