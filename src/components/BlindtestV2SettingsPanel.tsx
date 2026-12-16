import {
  ArrowLeft,
  AudioLines,
  Check,
  Disc3,
  Globe2,
  Headphones,
  Mic2,
  Music2,
  Sliders,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import {
  BLINDTEST_V2_GENRE_GROUPS,
  BLINDTEST_V2_GENRES,
} from '../shared/types.ts';
import type {
  BlindtestV2AnswerMode,
  BlindtestV2GenreGroup,
  BlindtestV2GuessTarget,
} from '../shared/types.ts';

interface BlindtestV2SettingsPanelProps {
  isHost: boolean;
  isStreamerMode: boolean;
  blindtestV2Active: boolean;
  selectedGenres: Set<string>;
  btAnswerMode: BlindtestV2AnswerMode;
  btGuessTarget: BlindtestV2GuessTarget;
  optimisticBlindtestCount: number;
  genreCounts?: Record<string, number>;
  onBack: () => void;
  onToggleCategory: () => void;
  onToggleGenre: (genreId: string) => void;
  onToggleGroup: (group: BlindtestV2GenreGroup) => void;
  onFocusGroup: (group: BlindtestV2GenreGroup) => void;
  onActivateAll: () => void;
  onDeactivateAll: () => void;
  onChangeAnswerMode: (mode: BlindtestV2AnswerMode) => void;
  onChangeGuessTarget: (target: BlindtestV2GuessTarget) => void;
}

const CATALOG_CODES: Record<string, string> = {
  intl_70s: 'LP·70',
  intl_80s: 'LP·80',
  intl_90s: 'LP·90',
  intl_2000s: 'LP·00',
  intl_2010s: 'LP·10',
  intl_classiques: 'CLSC',
  intl_soiree: 'PRTY',
  intl_pop: 'POP',
  intl_rap_us: 'RAP',
  intl_rock: 'ROCK',
  intl_rnb: 'SOUL',
  intl_electro: 'CLUB',
  fr_60s: 'FR·60',
  fr_70s: 'FR·70',
  fr_80s: 'FR·80',
  fr_90s: 'FR·90',
  fr_2000s: 'FR·00',
  fr_2010s: 'FR·10',
  fr_2020s: 'FR·20',
  fr_classiques: 'CL·FR',
  fr_soiree: 'SOIR',
  fr_variete: 'CHAN',
  fr_rap: 'FRAP',
  fr_rap_classiques: 'RP·90',
  fr_rnb: 'RNB·F',
  fr_pop_rock: 'ROCK',
};

function StudioTurntable({
  isSpinning,
  isStreamerMode,
  trackCount,
  prefersReducedMotion,
}: {
  isSpinning: boolean;
  isStreamerMode: boolean;
  trackCount: number;
  prefersReducedMotion: boolean;
}) {
  const accentHex = isStreamerMode ? '#A78BFA' : '#E5B85C';
  const accentDarkHex = isStreamerMode ? '#5B21B6' : '#92671D';

  return (
    <div
      className="relative flex h-32 w-36 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-[#090B10] p-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] sm:h-36 sm:w-40"
      aria-hidden="true"
    >
      {/* Platter strobe rim */}
      <div className="relative flex h-28 w-28 items-center justify-center rounded-full border border-white/12 bg-[#06070B] sm:h-30 sm:w-30">
        <div
          className="absolute inset-0.5 rounded-full border border-dashed border-white/15"
        />

        {/* Rotating LP Vinyl */}
        <div
          className={`h-[90%] w-[90%] rounded-full transition-opacity duration-300 ${
            isSpinning && !prefersReducedMotion ? 'lequiz-vinyl-spin' : ''
          }`}
          style={{ opacity: isSpinning ? 1 : 0.6 }}
        >
          <svg viewBox="0 0 120 120" className="h-full w-full">
            <defs>
              <linearGradient id="vinyl-gloss" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.14" />
                <stop offset="30%" stopColor="#FFFFFF" stopOpacity="0" />
                <stop offset="70%" stopColor="#FFFFFF" stopOpacity="0" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.11" />
              </linearGradient>
              <linearGradient id="vinyl-center" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor={accentHex} />
                <stop offset="100%" stopColor={accentDarkHex} />
              </linearGradient>
            </defs>

            <circle cx="60" cy="60" r="57" fill="#0F1219" stroke="#222836" strokeWidth="1" />
            <circle cx="60" cy="60" r="52" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="0.7" />
            <circle cx="60" cy="60" r="46" fill="none" stroke="rgba(255,255,255,0.04)" strokeWidth="0.7" />
            <circle cx="60" cy="60" r="40" fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="0.7" />
            <circle cx="60" cy="60" r="34" fill="none" stroke="rgba(255,255,255,0.04)" strokeWidth="0.7" />
            <circle cx="60" cy="60" r="28" fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="0.7" />

            <path d="M14,34 A55,55 0 0,1 86,14 L60,60 Z" fill="url(#vinyl-gloss)" />
            <path d="M106,86 A55,55 0 0,1 34,106 L60,60 Z" fill="url(#vinyl-gloss)" />

            <circle cx="60" cy="60" r="19" fill="url(#vinyl-center)" />
            <circle cx="60" cy="60" r="17" fill="none" stroke="rgba(0,0,0,0.28)" strokeWidth="0.7" />
            <text
              x="60"
              y="52"
              textAnchor="middle"
              fill="#0B0D12"
              fontSize="6"
              fontWeight="800"
              fontFamily="var(--font-mono)"
            >
              33 RPM
            </text>
            <text
              x="60"
              y="70"
              textAnchor="middle"
              fill="#0B0D12"
              fontSize="8"
              fontWeight="800"
              fontFamily="var(--font-mono)"
            >
              {trackCount}
            </text>
            <circle cx="60" cy="60" r="3" fill="#090B10" />
          </svg>
        </div>
      </div>

      {/* Sculpted S-Shaped Tonearm */}
      <motion.div
        initial={false}
        animate={{ rotate: isSpinning ? 20 : -5 }}
        transition={
          prefersReducedMotion
            ? { duration: 0 }
            : { type: 'spring', stiffness: 200, damping: 22 }
        }
        style={{ transformOrigin: '86% 17%' }}
        className="pointer-events-none absolute inset-0"
      >
        <svg viewBox="0 0 144 128" className="h-full w-full drop-shadow-[0_3px_6px_rgba(0,0,0,0.85)]">
          {/* Counterweight & Pivot base */}
          <rect x="120" y="9" width="8" height="9" rx="2" fill="#334155" />
          <circle cx="124" cy="22" r="8" fill="#1E2432" stroke="#64748B" strokeWidth="1.2" />
          <circle cx="124" cy="22" r="3" fill="#94A3B8" />
          {/* S-curve tonearm */}
          <path
            d="M123 26 C119 46, 126 60, 114 75 L99 90"
            fill="none"
            stroke="#CBD5E1"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          {/* Cartridge headshell */}
          <rect
            x="92"
            y="86"
            width="8"
            height="13"
            rx="2"
            transform="rotate(42 96 92.5)"
            fill={accentHex}
            stroke="#090B10"
            strokeWidth="0.9"
          />
        </svg>
      </motion.div>
    </div>
  );
}

function AnalogVuMeter({
  ratio,
  active,
  isStreamerMode,
  prefersReducedMotion,
}: {
  ratio: number;
  active: boolean;
  isStreamerMode: boolean;
  prefersReducedMotion: boolean;
}) {
  const clamped = Math.max(0, Math.min(1, ratio));
  // Needle swings from -42 deg (left) to +38 deg (right)
  const targetDeg = active ? -42 + clamped * 80 : -44;
  const accent = isStreamerMode ? '#A78BFA' : '#E5B85C';

  return (
    <div
      className="flex flex-col items-center rounded-xl border border-white/10 bg-[#080A0F] px-3 py-2"
      aria-hidden="true"
    >
      <div className="relative h-12 w-24 overflow-hidden">
        <svg viewBox="0 0 100 54" className="h-full w-full">
          {/* Scale arc */}
          <path
            d="M 14 46 A 40 40 0 0 1 86 46"
            fill="none"
            stroke="rgba(255,255,255,0.14)"
            strokeWidth="2"
            strokeLinecap="round"
          />
          {/* Hot zone arc */}
          <path
            d="M 68 20 A 40 40 0 0 1 86 46"
            fill="none"
            stroke={accent}
            strokeWidth="2.2"
            strokeLinecap="round"
            opacity="0.75"
          />
          {/* Ticks */}
          {[-38, -22, -6, 10, 26, 38].map((deg) => (
            <line
              key={deg}
              x1="50"
              y1="10"
              x2="50"
              y2="14"
              stroke="rgba(255,255,255,0.3)"
              strokeWidth="1"
              transform={`rotate(${deg} 50 52)`}
            />
          ))}
          <text
            x="50"
            y="36"
            textAnchor="middle"
            fill="rgba(255,255,255,0.4)"
            fontSize="7"
            fontWeight="700"
            fontFamily="var(--font-mono)"
          >
            VU
          </text>
        </svg>

        {/* Animated Needle (static target angle on small/mobile screens to save battery) */}
        <motion.div
          initial={false}
          animate={
            active && !prefersReducedMotion
              ? { rotate: targetDeg }
              : { rotate: targetDeg }
          }
          transition={{ type: 'spring', stiffness: 180, damping: 20 }}
          style={{ transformOrigin: '50% 94%' }}
          className="pointer-events-none absolute inset-0"
        >
          <svg viewBox="0 0 100 54" className="h-full w-full">
            <line
              x1="50"
              y1="50"
              x2="50"
              y2="11"
              stroke={active ? accent : '#64748B'}
              strokeWidth="1.7"
              strokeLinecap="round"
            />
            <circle cx="50" cy="50" r="4" fill="#1E2534" stroke="rgba(255,255,255,0.25)" strokeWidth="1" />
          </svg>
        </motion.div>
      </div>
      <span className="mt-0.5 font-mono text-[10px] font-semibold tabular-nums text-slate-400">
        {Math.round(clamped * 100)}% sélection
      </span>
    </div>
  );
}

function StudioCondenserMic({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <rect x="9.5" y="3" width="9" height="13" rx="4.5" stroke="currentColor" strokeWidth="1.7" />
      <path d="M11 7.5h6M11 10.5h6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" opacity="0.6" />
      <path d="M6.5 12.5a7.5 7.5 0 0 0 15 0" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M14 20v4.5M10 24.5h8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

export function BlindtestV2SettingsPanel({
  isHost,
  isStreamerMode,
  blindtestV2Active,
  selectedGenres,
  btAnswerMode,
  btGuessTarget,
  optimisticBlindtestCount,
  genreCounts,
  onBack,
  onToggleCategory,
  onToggleGenre,
  onToggleGroup,
  onFocusGroup,
  onActivateAll,
  onDeactivateAll,
  onChangeAnswerMode,
  onChangeGuessTarget,
}: BlindtestV2SettingsPanelProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const isSpinning = blindtestV2Active && selectedGenres.size > 0;
  const activeRatio = selectedGenres.size / Math.max(1, BLINDTEST_V2_GENRES.length);

  return (
    <motion.div
      key="blindtest-v2-studio"
      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: 18 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-6"
    >
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <motion.button
          type="button"
          whileHover={!prefersReducedMotion ? { x: -2 } : undefined}
          whileTap={!prefersReducedMotion ? { scale: 0.96 } : undefined}
          onClick={onBack}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:border-white/30 hover:text-white whitespace-nowrap shrink-0 cursor-pointer sm:min-h-[38px]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Retour aux catégories</span>
        </motion.button>

        <motion.button
          type="button"
          role="switch"
          aria-checked={blindtestV2Active}
          disabled={!isHost}
          whileTap={isHost && !prefersReducedMotion ? { scale: 0.96 } : undefined}
          onClick={onToggleCategory}
          className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 sm:min-h-[38px] ${
            blindtestV2Active
              ? isStreamerMode
                ? 'border-[#A78BFA]/50 bg-[#9146FF]/15 text-white'
                : 'border-[#E5B85C]/50 bg-[#E5B85C]/12 text-[#F5D68E]'
              : 'border-white/12 bg-white/[0.03] text-slate-400'
          } ${isHost ? 'cursor-pointer hover:border-white/30' : 'cursor-default opacity-75'}`}
        >
          <motion.span
            animate={
              prefersReducedMotion
                ? undefined
                : blindtestV2Active
                  ? { rotate: 180 }
                  : { rotate: 0 }
            }
            transition={{ type: 'spring', stiffness: 260, damping: 20 }}
            className="inline-flex"
          >
            <Disc3 className="h-4 w-4" />
          </motion.span>
          <span>{blindtestV2Active ? 'Blindtest V2 activé' : 'Blindtest V2 coupé'}</span>
        </motion.button>
      </div>

      {/* Turntable & Analog VU Meter Console */}
      <div className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-[#0C0F18] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center min-w-0 flex-1">
          <StudioTurntable
            isSpinning={isSpinning}
            isStreamerMode={isStreamerMode}
            trackCount={optimisticBlindtestCount}
            prefersReducedMotion={prefersReducedMotion}
          />

          <div className="min-w-0 flex-1 space-y-1.5">
            <p className="font-mono text-xs font-medium text-slate-400">
              Cabine Studio · Top Deezer
            </p>
            <h2 className="font-display text-xl font-extrabold tracking-tight text-white sm:text-2xl">
              Blindtest V2
            </h2>
            <p className="max-w-lg text-xs leading-relaxed text-slate-300 sm:text-sm">
              Réglez votre platine, le micro des joueurs et sélectionnez les disques à inclure dans la session.
            </p>
            <div className="pt-1 font-mono text-xs tabular-nums text-slate-300">
              <strong className={isStreamerMode ? 'text-[#C4B5FD]' : 'text-[#E5B85C]'}>
                {selectedGenres.size}
              </strong>
              /{BLINDTEST_V2_GENRES.length} disques actifs
              <span aria-hidden="true" className="mx-2 text-slate-600">·</span>
              <strong className="text-white">{optimisticBlindtestCount}</strong> titres disponibles
            </div>
          </div>
        </div>

        <div className="hidden shrink-0 sm:block">
          <AnalogVuMeter
            ratio={activeRatio}
            active={isSpinning}
            isStreamerMode={isStreamerMode}
            prefersReducedMotion={prefersReducedMotion}
          />
        </div>
      </div>

      {/* Studio Mixing Desk: Format & Target */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* Format Channel */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#0B0E17] p-4">
          <div className="mb-3 flex items-center gap-3">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#131826] ${
                isStreamerMode ? 'text-[#C4B5FD]' : 'text-[#E5B85C]'
              }`}
            >
              <Sliders className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="font-display text-sm font-bold text-white">Format des questions</p>
              <p className="text-xs text-slate-400">
                Choix multiples au casque, saisie au micro ou alternance
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-white/[0.08] bg-[#07090F] p-1">
            {(
              [
                { id: 'mixed', label: 'Mix', icon: AudioLines },
                { id: 'qcm', label: 'QCM', icon: Headphones },
                { id: 'free', label: 'Libre', icon: Mic2 },
              ] as Array<{ id: BlindtestV2AnswerMode; label: string; icon: typeof AudioLines }>
            ).map((opt) => {
              const active = btAnswerMode === opt.id;
              const Icon = opt.icon;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={!isHost}
                  onClick={() => onChangeAnswerMode(opt.id)}
                  className={`relative flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-1.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap sm:min-h-[40px] sm:px-2 ${
                    active
                      ? isStreamerMode
                        ? 'text-white'
                        : 'text-[#120E05]'
                      : 'text-slate-300 hover:text-white'
                  } ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
                >
                  {active && (
                    <motion.span
                      layoutId="bt-studio-format-knob"
                      transition={
                        prefersReducedMotion
                          ? { duration: 0 }
                          : { type: 'spring', stiffness: 450, damping: 32 }
                      }
                      className={`absolute inset-0 rounded-lg ${
                        isStreamerMode ? 'bg-[#7C3AED]' : 'bg-[#E5B85C]'
                      }`}
                    />
                  )}
                  <Icon className="relative z-10 h-3.5 w-3.5 shrink-0" />
                  <span className="relative z-10">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Guess Target Channel */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#0B0E17] p-4">
          <div className="mb-3 flex items-center gap-3">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#131826] ${
                isStreamerMode ? 'text-[#C4B5FD]' : 'text-[#E5B85C]'
              }`}
            >
              <StudioCondenserMic className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="font-display text-sm font-bold text-white">Élément à deviner</p>
              <p className="text-xs text-slate-400">
                Nom de l’artiste (conseillé), titre du morceau ou mélange des deux
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-white/[0.08] bg-[#07090F] p-1">
            {(
              [
                { id: 'mixed', label: 'Mix', icon: Disc3 },
                { id: 'title', label: 'Titre', icon: Music2 },
                { id: 'artist', label: 'Artiste', icon: Mic2, recommended: true },
              ] as Array<{
                id: BlindtestV2GuessTarget;
                label: string;
                icon: typeof Disc3;
                recommended?: boolean;
              }>
            ).map((opt) => {
              const active = btGuessTarget === opt.id;
              const Icon = opt.icon;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={!isHost}
                  onClick={() => onChangeGuessTarget(opt.id)}
                  className={`relative flex min-h-[46px] items-center justify-center gap-1 rounded-lg px-1.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap sm:min-h-[44px] sm:gap-1.5 sm:px-2 ${
                    active
                      ? isStreamerMode
                        ? 'text-white'
                        : 'text-[#120E05]'
                      : 'text-slate-300 hover:text-white'
                  } ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
                >
                  {active && (
                    <motion.span
                      layoutId="bt-studio-target-knob"
                      transition={
                        prefersReducedMotion
                          ? { duration: 0 }
                          : { type: 'spring', stiffness: 450, damping: 32 }
                      }
                      className={`absolute inset-0 rounded-lg ${
                        isStreamerMode ? 'bg-[#7C3AED]' : 'bg-[#E5B85C]'
                      }`}
                    />
                  )}
                  <Icon className="relative z-10 h-3.5 w-3.5 shrink-0" />
                  <span className="relative z-10 flex flex-col items-start leading-none">
                    <span>{opt.label}</span>
                    {opt.recommended && (
                      <span
                        className={`mt-0.5 font-mono text-[9px] font-semibold tracking-normal ${
                          active
                            ? isStreamerMode
                              ? 'text-white/85'
                              : 'text-[#120E05]/75'
                            : 'text-emerald-300/90'
                        }`}
                      >
                        (conseillé)
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Record Shelf Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-5">
        <div>
          <h3 className="font-display text-base font-bold text-white">
            Rayons du disquaire
          </h3>
          {selectedGenres.size === 0 ? (
            <p className="mt-0.5 text-xs font-medium text-[#E5B85C]">
              Sélectionnez au moins un disque pour alimenter la platine.
            </p>
          ) : (
            <p className="mt-0.5 text-xs text-slate-400">
              Cliquez sur une pochette pour placer ou retirer le vinyle de la playlist.
            </p>
          )}
        </div>

        {isHost && (
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <motion.button
              type="button"
              whileTap={!prefersReducedMotion ? { scale: 0.95 } : undefined}
              onClick={onActivateAll}
              className={`min-h-[42px] flex-1 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer sm:min-h-[36px] sm:flex-initial ${
                isStreamerMode
                  ? 'bg-[#7C3AED] text-white hover:bg-[#6D28D9]'
                  : 'bg-[#E5B85C] text-[#120E05] hover:bg-[#F0C76E]'
              }`}
            >
              Tout sélectionner
            </motion.button>
            <motion.button
              type="button"
              whileTap={!prefersReducedMotion ? { scale: 0.95 } : undefined}
              onClick={onDeactivateAll}
              className="min-h-[42px] flex-1 rounded-lg border border-white/15 bg-white/[0.04] px-3.5 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:bg-white/10 whitespace-nowrap cursor-pointer sm:min-h-[36px] sm:flex-initial"
            >
              Tout retirer
            </motion.button>
          </div>
        )}
      </div>

      {/* Calm Monochrome Vinyl Sleeves by Universe */}
      <div className="space-y-6">
        {BLINDTEST_V2_GENRE_GROUPS.map((btGroup, groupIdx) => {
          const groupIds = btGroup.genres.map((g) => g.id);
          const activeInGroup = groupIds.filter((id) => selectedGenres.has(id)).length;
          const allInGroup = activeInGroup === groupIds.length;
          const isExclusive =
            allInGroup && selectedGenres.size === groupIds.length;
          const groupTrackCount = btGroup.genres.reduce(
            (sum, g) => sum + (genreCounts?.[g.id] ?? 50),
            0,
          );

          return (
            <motion.div
              key={btGroup.id}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.2,
                delay: prefersReducedMotion ? 0 : groupIdx * 0.05,
                ease: [0.16, 1, 0.3, 1],
              }}
              className="space-y-3"
            >
              {/* Shelf Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#121622] text-slate-300"
                    aria-hidden="true"
                  >
                    {btGroup.id === 'international' ? (
                      <Globe2 className="h-4 w-4" />
                    ) : (
                      <span className="font-mono text-xs font-bold">FR</span>
                    )}
                  </span>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <h4 className="font-display text-sm font-bold text-white sm:text-base">
                        {btGroup.label}
                      </h4>
                      <span className="font-mono text-xs tabular-nums text-slate-400">
                        {activeInGroup}/{btGroup.genres.length} · {groupTrackCount} titres
                      </span>
                    </div>
                    <p className="truncate text-xs text-slate-400">{btGroup.description}</p>
                  </div>
                </div>

                {isHost && (
                  <div className="flex items-center gap-2">
                    <motion.button
                      type="button"
                      disabled={isExclusive}
                      whileTap={!isExclusive && !prefersReducedMotion ? { scale: 0.95 } : undefined}
                      onClick={() => onFocusGroup(btGroup)}
                      className={`min-h-[38px] rounded-lg border px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap sm:min-h-[32px] sm:px-2.5 ${
                        isExclusive
                          ? isStreamerMode
                            ? 'border-[#A78BFA]/45 bg-[#7C3AED]/20 text-[#DDD6FE] cursor-default'
                            : 'border-[#E5B85C]/45 bg-[#E5B85C]/15 text-[#F5D68E] cursor-default'
                          : 'border-white/12 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white cursor-pointer'
                      }`}
                    >
                      {isExclusive ? 'Solo actif' : 'Solo'}
                    </motion.button>
                    <motion.button
                      type="button"
                      whileTap={!prefersReducedMotion ? { scale: 0.95 } : undefined}
                      onClick={() => onToggleGroup(btGroup)}
                      className="min-h-[38px] rounded-lg border border-white/12 bg-white/[0.03] px-3 py-1 text-xs font-semibold text-slate-300 transition-colors hover:border-white/25 hover:text-white whitespace-nowrap cursor-pointer sm:min-h-[32px] sm:px-2.5"
                    >
                      {allInGroup ? 'Tout retirer' : 'Tout cocher'}
                    </motion.button>
                  </div>
                )}
              </div>

              {/* Clean Vinyl Sleeve Cards (Pure GPU CSS transitions for instant bulk select) */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {btGroup.genres.map((genre) => {
                  const active = selectedGenres.has(genre.id);
                  const genreCount = genreCounts?.[genre.id] ?? 50;
                  const catalogCode = CATALOG_CODES[genre.id] ?? 'LP';

                  return (
                    <button
                      key={genre.id}
                      type="button"
                      disabled={!isHost}
                      onClick={() => onToggleGenre(genre.id)}
                      aria-pressed={active}
                      className={`group relative flex min-h-[60px] items-center justify-between gap-3 overflow-hidden rounded-xl border px-3.5 py-2.5 text-left transition-[transform,background-color,border-color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                        active
                          ? isStreamerMode
                            ? 'border-[#A78BFA]/45 bg-[#171326] hover:border-[#C4B5FD]/65'
                            : 'border-[#E5B85C]/45 bg-[#141824] hover:border-[#F5D68E]/65'
                          : 'border-white/[0.08] bg-[#090B12] hover:border-white/20 hover:bg-[#0D101A]'
                      } ${isHost ? 'cursor-pointer hover:-translate-y-0.5 active:scale-[0.98]' : 'cursor-default'}`}
                    >
                      {/* Emerging Matte Vinyl Disc (Pure GPU CSS transition) */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute -right-4 top-1/2 h-13 w-13 -translate-y-1/2"
                      >
                        <div
                          className={`h-full w-full transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
                            active
                              ? 'translate-x-0 rotate-0 opacity-100 group-hover:-translate-x-0.5 group-hover:rotate-12'
                              : 'translate-x-6 -rotate-45 opacity-0'
                          }`}
                        >
                          <div className="relative h-full w-full rounded-full border border-white/15 bg-[#07090E] shadow-[0_3px_10px_rgba(0,0,0,0.85)]">
                            <div className="absolute inset-1.5 rounded-full border border-white/8" />
                            <div className="absolute inset-3 rounded-full border border-white/6" />
                            <div
                              className={`absolute left-1/2 top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full ${
                                isStreamerMode ? 'bg-[#8B5CF6]' : 'bg-[#D9A94E]'
                              }`}
                            >
                              <span className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#07090E]" />
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Left Sleeve Spine Code + Title */}
                      <div className="relative z-10 flex min-w-0 flex-1 items-center gap-3 pr-7">
                        <span
                          className={`flex h-9 w-11 shrink-0 items-center justify-center rounded-lg border font-mono text-[10px] font-bold tracking-wider transition-colors ${
                            active
                              ? isStreamerMode
                                ? 'border-[#A78BFA]/35 bg-[#231B3B] text-[#DDD6FE]'
                                : 'border-[#E5B85C]/35 bg-[#1D212D] text-[#E5B85C]'
                              : 'border-white/10 bg-[#0D1018] text-slate-400'
                          }`}
                        >
                          {catalogCode}
                        </span>

                        <div className="min-w-0 flex-1">
                          <p
                            className={`truncate text-xs font-bold leading-tight sm:text-sm ${
                              active ? 'text-white' : 'text-slate-300'
                            }`}
                          >
                            {genre.label}
                          </p>
                          <p className="mt-0.5 truncate text-[11px] tabular-nums text-slate-400">
                            {genre.description} · {genreCount}
                          </p>
                        </div>
                      </div>

                      {/* Quiet Check Indicator */}
                      <span
                        aria-hidden="true"
                        className={`relative z-10 mr-3 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-[transform,background-color,border-color] duration-150 ${
                          active
                            ? isStreamerMode
                              ? 'scale-100 border-[#8B5CF6] bg-[#8B5CF6] text-white'
                              : 'scale-100 border-[#E5B85C] bg-[#E5B85C] text-[#120E05]'
                            : 'scale-90 border-white/15 bg-black/30 text-transparent'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5 stroke-[2.75]" />
                      </span>
                    </button>
                  );
                })}
              </div>
            </motion.div>
          );
        })}
      </div>
    </motion.div>
  );
}
