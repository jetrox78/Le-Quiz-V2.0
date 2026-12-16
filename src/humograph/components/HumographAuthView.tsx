import { ArrowRight, KeyRound, Lock, User } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { login, register } from '../services/humographClient.ts';
import type { HumographUser } from '../services/humographClient.ts';
import { buildSmoothSplinePath, TIERS, tierFor } from '../humographTheme.ts';
import { MoodFace } from './MoodFace.tsx';

interface HumographAuthViewProps {
  onAuthenticated: (user: HumographUser) => void;
}

const DEMO_WAVE = [5.5, 6.5, 7.0, 6.0, 8.0, 8.5, 7.5, 9.0, 8.5, 9.5, 8.0, 8.5];

export function HumographAuthView({ onAuthenticated }: HumographAuthViewProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [previewScore, setPreviewScore] = useState(8.5);

  async function submit() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const result =
        mode === 'login'
          ? await login(username, password)
          : await register(username, password, inviteCode);
      onAuthenticated(result.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Une erreur est survenue.');
    } finally {
      setBusy(false);
    }
  }

  const waveCoords = DEMO_WAVE.map((score, i) => ({
    x: 18 + (i / (DEMO_WAVE.length - 1)) * 324,
    y: 120 - (score / 10) * 96,
    score,
  }));
  const wavePath = buildSmoothSplinePath(waveCoords, 16, 124);
  const previewTier = tierFor(previewScore);

  return (
    <div className="min-h-screen bg-[#0B0E14] text-slate-100 flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
        {/* Left: Editorial Preview Panel */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="lg:col-span-7 flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#111622] p-6 sm:p-8 lg:p-10"
        >
          <div>
            <p className="text-xs font-medium text-slate-400">
              Journal de bord annuel · 0 à 10
            </p>
            <h1 className="mt-3 font-display text-3xl sm:text-4xl font-bold tracking-tight text-white [text-wrap:balance]">
              Regarde ton année prendre forme, un jour à la fois.
            </h1>
            <p className="mt-3 max-w-xl text-sm sm:text-base leading-relaxed text-slate-400">
              Note chaque journée en quelques secondes, suis ta courbe de tendance, découvre tes rythmes de la semaine et partage ta grille avec tes amis.
            </p>
          </div>

          {/* Interactive Mood Playground Preview */}
          <div className="mt-8 border-t border-white/[0.08] pt-6">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <MoodFace score={previewScore} size={64} />
                <div>
                  <div className="flex items-baseline gap-2">
                    <span
                      className="font-mono text-2xl font-bold tabular-nums transition-colors duration-200"
                      style={{ color: previewTier.color }}
                    >
                      {previewScore.toFixed(1)}
                    </span>
                    <span className="text-xs text-slate-500 font-mono">/ 10</span>
                  </div>
                  <p className="text-sm font-medium text-slate-200">{previewTier.name}</p>
                </div>
              </div>
              <span className="hidden sm:inline text-xs text-slate-500">
                Essaie le curseur
              </span>
            </div>

            <div className="mt-4">
              <input
                type="range"
                min={0}
                max={10}
                step={0.5}
                value={previewScore}
                onChange={(e) => setPreviewScore(Number(e.target.value))}
                aria-label="Aperçu d'humeur"
                className="hg-range w-full cursor-pointer"
                style={{ accentColor: previewTier.color }}
              />
            </div>

            {/* Animated Preview Curve */}
            <div className="mt-6">
              <svg viewBox="0 0 360 132" className="w-full h-28 overflow-visible" aria-hidden="true">
                <defs>
                  <linearGradient id="hg-auth-wave-grad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.24" />
                    <stop offset="60%" stopColor="#10B981" stopOpacity="0.06" />
                    <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
                  </linearGradient>
                </defs>
                {[30, 72, 114].map((y) => (
                  <line
                    key={y}
                    x1="14"
                    x2="346"
                    y1={y}
                    y2={y}
                    stroke="rgba(255,255,255,0.06)"
                    strokeDasharray="3 4"
                  />
                ))}
                {/* Trend line */}
                <motion.line
                  x1="18"
                  y1="72"
                  x2="342"
                  y2="34"
                  stroke="rgba(245, 158, 11, 0.55)"
                  strokeWidth="1.5"
                  strokeDasharray="5 5"
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{ duration: 0.9, delay: 0.45, ease: [0.16, 1, 0.3, 1] }}
                />
                {/* Area fill */}
                <path
                  d={`${wavePath} L 342 124 L 18 124 Z`}
                  fill="url(#hg-auth-wave-grad)"
                />
                {/* Main spline */}
                <motion.path
                  d={wavePath}
                  fill="none"
                  stroke="#34D399"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 1.0, ease: [0.16, 1, 0.3, 1] }}
                />
                {waveCoords.map((pt, idx) => (
                  <motion.circle
                    key={idx}
                    cx={pt.x}
                    cy={pt.y}
                    r="3.5"
                    fill={tierFor(pt.score).color}
                    stroke="#111622"
                    strokeWidth="1.8"
                    initial={{ scale: 0, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ delay: 0.15 + idx * 0.04, type: 'spring', stiffness: 360, damping: 24 }}
                  />
                ))}
              </svg>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                {TIERS.slice(0, 5).map((tier) => (
                  <span key={tier.id} className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: tier.color }} />
                    <span>{tier.shortName}</span>
                  </span>
                ))}
              </div>
            </div>
          </div>
        </motion.section>

        {/* Right: Clean Auth Form */}
        <motion.section
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
          className="lg:col-span-5 flex flex-col justify-center rounded-2xl border border-white/[0.08] bg-[#111622] p-6 sm:p-8"
        >
          <div className="mb-6">
            <span className="font-display text-2xl font-bold tracking-tight text-white">
              Humograph
            </span>
            <p className="mt-1 text-sm text-slate-400">
              {mode === 'login'
                ? 'Connecte-toi pour retrouver ton journal.'
                : 'Crée ton espace personnel en quelques secondes.'}
            </p>
          </div>

          {/* Segmented Mode Switcher */}
          <div
            className="relative grid grid-cols-2 gap-1 rounded-lg bg-[#0B0E14] p-1 border border-white/[0.06]"
            role="tablist"
          >
            {(['login', 'register'] as const).map((tab) => {
              const active = mode === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setMode(tab);
                    setError(null);
                  }}
                  className={`relative z-10 min-h-[40px] rounded-md px-3 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    active ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="hg-auth-tab-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 -z-10 rounded-md bg-[#1C2333] border border-white/[0.08]"
                    />
                  )}
                  {tab === 'login' ? 'Connexion' : 'Créer un compte'}
                </button>
              );
            })}
          </div>

          <form
            className="mt-6 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <label className="block">
              <span className="block text-xs font-medium text-slate-300 mb-1.5">Pseudo</span>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                <input
                  value={username}
                  autoComplete="username"
                  placeholder="Ton pseudo"
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full min-h-[44px] rounded-lg border border-white/[0.1] bg-[#0B0E14] pl-9 pr-3.5 text-sm text-white placeholder:text-slate-500 focus:border-emerald-400/70 focus:outline-none transition-colors"
                />
              </div>
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-slate-300 mb-1.5">Mot de passe</span>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                <input
                  type="password"
                  value={password}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  placeholder="••••••••"
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full min-h-[44px] rounded-lg border border-white/[0.1] bg-[#0B0E14] pl-9 pr-3.5 text-sm text-white placeholder:text-slate-500 focus:border-emerald-400/70 focus:outline-none transition-colors"
                />
              </div>
            </label>

            {mode === 'register' && (
              <motion.label
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                className="block"
              >
                <span className="block text-xs font-medium text-slate-300 mb-1.5">
                  Code d'invitation
                </span>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                  <input
                    value={inviteCode}
                    placeholder="Si requis"
                    onChange={(e) => setInviteCode(e.target.value)}
                    className="w-full min-h-[44px] rounded-lg border border-white/[0.1] bg-[#0B0E14] pl-9 pr-3.5 text-sm text-white placeholder:text-slate-500 focus:border-emerald-400/70 focus:outline-none transition-colors"
                  />
                </div>
              </motion.label>
            )}

            {error && (
              <motion.p
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                role="alert"
                className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-300"
              >
                {error}
              </motion.p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="mt-2 w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 active:translate-y-px px-4 py-2.5 text-sm font-semibold text-slate-950 transition-all disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <span>
                {busy
                  ? 'Chargement…'
                  : mode === 'login'
                    ? 'Entrer dans mon journal'
                    : 'Créer mon journal'}
              </span>
              {!busy && <ArrowRight className="h-4 w-4 shrink-0" />}
            </button>
          </form>
        </motion.section>
      </div>
    </div>
  );
}
