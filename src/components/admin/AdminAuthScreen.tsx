import { ArrowLeft, Eye, EyeOff, KeyRound, Loader2, Lock, ShieldCheck } from 'lucide-react';
import { motion } from 'motion/react';
import React, { useEffect, useState } from 'react';
import { AdminStudioWordmark, EASE_OUT_EXPO } from './utils.tsx';

interface AdminAuthScreenProps {
  needsSetup: boolean;
  error: string | null;
  submitting: boolean;
  onSubmit: (password: string) => void;
}

export function AdminAuthScreen({
  needsSetup,
  error,
  submitting,
  onSubmit,
}: AdminAuthScreenProps) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);

  useEffect(() => {
    if (error) setShakeKey((k) => k + 1);
  }, [error]);

  const strength =
    password.length === 0
      ? 0
      : password.length < 8
        ? 1
        : password.length < 12
          ? 2
          : 3;

  const strengthLabel =
    strength === 0
      ? ''
      : strength === 1
        ? 'Trop court (8 caractères min.)'
        : strength === 2
          ? 'Correct'
          : 'Solide';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (!password) {
      setLocalError('Saisissez un mot de passe.');
      setShakeKey((k) => k + 1);
      return;
    }
    if (needsSetup) {
      if (password.length < 8) {
        setLocalError('Le mot de passe doit contenir au moins 8 caractères.');
        setShakeKey((k) => k + 1);
        return;
      }
      if (password !== confirm) {
        setLocalError('Les deux mots de passe ne correspondent pas.');
        setShakeKey((k) => k + 1);
        return;
      }
    }
    onSubmit(password);
  };

  const displayError = localError || error;

  return (
    <div className="relative flex min-h-screen flex-col bg-[#090C15] text-slate-100">
      <header className="flex h-16 items-center justify-between px-5 sm:px-8">
        <AdminStudioWordmark />
        <a
          href="/"
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#0F1422] px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-white/[0.16] hover:text-white whitespace-nowrap"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Retour au jeu
        </a>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 pb-16 pt-6">
        <motion.div
          key={shakeKey}
          initial={{ opacity: shakeKey === 0 ? 0 : 1, y: shakeKey === 0 ? 16 : 0, x: 0 }}
          animate={
            shakeKey > 0
              ? { opacity: 1, y: 0, x: [0, -7, 7, -5, 4, 0] }
              : { opacity: 1, y: 0, x: 0 }
          }
          transition={
            shakeKey > 0
              ? { duration: 0.36, ease: 'easeOut' }
              : { duration: 0.42, ease: EASE_OUT_EXPO }
          }
          className="w-full max-w-md rounded-2xl border border-white/[0.08] bg-[#0F1422] p-6 shadow-[0_24px_60px_rgba(0,0,0,0.5)] sm:p-8"
        >
          <div className="mb-6 flex items-start justify-between gap-4">
            <div>
              <motion.div
                initial={{ rotate: -10, scale: 0.85 }}
                animate={{ rotate: 0, scale: 1 }}
                transition={{ type: 'spring', stiffness: 420, damping: 18 }}
                whileHover={{ rotate: 8, scale: 1.06 }}
                className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-xl border border-amber-400/25 bg-amber-400/10 text-amber-400"
              >
                {needsSetup ? <ShieldCheck className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
              </motion.div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-white">
                {needsSetup ? 'Configurer l’atelier' : 'Espace administrateur'}
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
                {needsSetup
                  ? 'Définissez le premier mot de passe pour verrouiller la console de gestion.'
                  : 'Connectez-vous pour piloter les parties en direct, les signalements et la banque de questions.'}
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="admin-password"
                className="mb-1.5 block text-xs font-medium text-slate-300"
              >
                {needsSetup ? 'Nouveau mot de passe' : 'Mot de passe'}
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={needsSetup ? 'new-password' : 'current-password'}
                  autoFocus
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (localError) setLocalError(null);
                  }}
                  placeholder={needsSetup ? 'Minimum 8 caractères' : '••••••••••••'}
                  className="w-full rounded-lg border border-white/[0.10] bg-[#0B0F1A] py-2.5 pl-9 pr-10 text-sm text-white placeholder:text-slate-600 transition-colors focus:border-amber-400/60 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-500 transition-colors hover:text-slate-200 cursor-pointer"
                  aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>

              {needsSetup && password.length > 0 && (
                <div className="mt-2">
                  <div className="flex gap-1">
                    {[1, 2, 3].map((step) => (
                      <span
                        key={step}
                        className={`h-1 flex-1 rounded-sm transition-colors ${
                          strength >= step
                            ? strength === 1
                              ? 'bg-rose-400'
                              : strength === 2
                                ? 'bg-amber-400'
                                : 'bg-emerald-400'
                            : 'bg-white/[0.08]'
                        }`}
                      />
                    ))}
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400">{strengthLabel}</p>
                </div>
              )}
            </div>

            {needsSetup && (
              <div>
                <label
                  htmlFor="admin-password-confirm"
                  className="mb-1.5 block text-xs font-medium text-slate-300"
                >
                  Confirmer le mot de passe
                </label>
                <input
                  id="admin-password-confirm"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => {
                    setConfirm(e.target.value);
                    if (localError) setLocalError(null);
                  }}
                  placeholder="Répétez le mot de passe"
                  className="w-full rounded-lg border border-white/[0.10] bg-[#0B0F1A] px-3 py-2.5 text-sm text-white placeholder:text-slate-600 transition-colors focus:border-amber-400/60 focus:outline-none"
                />
              </div>
            )}

            {displayError && (
              <div
                role="alert"
                className="rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
              >
                {displayError}
              </div>
            )}

            <motion.button
              type="submit"
              disabled={submitting}
              whileTap={{ scale: 0.985 }}
              className="launch-btn-amber inline-flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-[#090D16] disabled:opacity-60 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Vérification…
                </>
              ) : needsSetup ? (
                'Activer et ouvrir l’atelier'
              ) : (
                'Ouvrir l’atelier'
              )}
            </motion.button>
          </form>

          <p className="mt-5 text-center text-[11px] leading-relaxed text-slate-500">
            Session sécurisée par cookie HttpOnly — expire automatiquement après déconnexion ou inactivité.
          </p>
        </motion.div>
      </main>
    </div>
  );
}
