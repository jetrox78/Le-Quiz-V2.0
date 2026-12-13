import { ArrowLeft, ArrowRight, CheckCircle2, Hash, LogOut, Play, Radio, Users } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import React, { useEffect, useRef, useState } from 'react';
import { isTrustedOAuthOrigin } from '../lib/oauthOrigin.ts';
import type { TwitchAuthStatus } from '../shared/types.ts';

interface RoomPreviewInfo {
  ok: boolean;
  code?: string;
  hostName?: string;
  playerCount?: number;
  error?: string;
}

interface LandingViewProps {
  initialInviteCode: string | null;
  twitchAuth: TwitchAuthStatus;
  onRefreshTwitchAuth: () => Promise<TwitchAuthStatus | null>;
  onTwitchLogout: () => Promise<void>;
  onCreateRoom: (nickname: string) => Promise<void>;
  onCreateStreamerRoom: () => Promise<void>;
  onJoinRoom: (code: string, nickname: string) => Promise<void>;
  onPreviewRoom: (code: string) => Promise<RoomPreviewInfo>;
  onClearInvite: () => void;
  error: string | null;
  loading: boolean;
}

type LandingStep = 'choose' | 'create' | 'join' | 'streamer';

function TwitchGlyph({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={`fill-current ${className}`}>
      <path d="M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714Z" />
    </svg>
  );
}

export function LandingView({
  initialInviteCode,
  twitchAuth,
  onRefreshTwitchAuth,
  onTwitchLogout,
  onCreateRoom,
  onCreateStreamerRoom,
  onJoinRoom,
  onPreviewRoom,
  onClearInvite,
  error,
  loading,
}: LandingViewProps) {
  const [step, setStep] = useState<LandingStep>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.has('twitch') || params.has('twitch_error')) {
        return 'streamer';
      }
    } catch {
      // ignore
    }
    return 'choose';
  });
  const [hostNick, setHostNick] = useState('');
  const [codeChars, setCodeChars] = useState<string[]>(['', '', '', '']);
  const [joinNick, setJoinNick] = useState('');
  const [preview, setPreview] = useState<RoomPreviewInfo | null>(null);
  const [oauthConnecting, setOauthConnecting] = useState(false);
  const [oauthError, setOauthError] = useState<string | null>(() => {
    try {
      const errParam = new URLSearchParams(window.location.search).get('twitch_error');
      return errParam ? errParam.slice(0, 260) : null;
    } catch {
      return null;
    }
  });

  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const popupOpenedAtRef = useRef<number>(0);

  const codeRefs = [
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
  ];
  const joinNickRef = useRef<HTMLInputElement>(null);

  // Handle return from direct top-level Twitch OAuth redirect (?twitch=connected / ?twitch_error=...)
  useEffect(() => {
    let params: URLSearchParams;
    try {
      params = new URLSearchParams(window.location.search);
    } catch {
      return;
    }
    const twitchStatusParam = params.get('twitch');
    const twitchErrorParam = params.get('twitch_error');
    if (!twitchStatusParam && !twitchErrorParam) return;

    params.delete('twitch');
    params.delete('twitch_error');
    const nextSearch = params.toString();
    const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
    window.history.replaceState({}, '', cleanUrl);

    if (twitchStatusParam === 'connected') {
      void (async () => {
        const status = await onRefreshTwitchAuth();
        if (status && !status.connected) {
          setOauthError(
            'Connexion Twitch validée, mais votre navigateur a bloqué le cookie de session. Vérifiez que les cookies sont autorisés sur ce site puis réessayez.',
          );
        }
      })();
    }
  }, [onRefreshTwitchAuth]);

  const stopPolling = () => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!isTrustedOAuthOrigin(event.origin)) return;
      if (!popupRef.current || event.source !== popupRef.current) return;
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopPolling();
        popupRef.current = null;
        void (async () => {
          const status = await onRefreshTwitchAuth();
          setOauthConnecting(false);
          if (status && !status.connected) {
            setOauthError(
              'Connexion Twitch validée, mais le navigateur a bloqué le cookie de session. Autorisez les cookies (ou désactivez Brave Shields / la navigation privée) puis réessayez.',
            );
          } else {
            setOauthError(null);
          }
        })();
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopPolling();
        popupRef.current = null;
        setOauthConnecting(false);
        setOauthError(event.data.error || 'Connexion Twitch annulée ou échouée.');
      }
    };
    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopPolling();
    };
  }, [onRefreshTwitchAuth]);

  const handleConnectTwitch = async () => {
    setOauthError(null);
    setOauthConnecting(true);

    let isEmbeddedIframe = false;
    try {
      isEmbeddedIframe = window.self !== window.top;
    } catch {
      isEmbeddedIframe = true;
    }

    // Standalone site (e.g. https://le-quiz.fr): use direct same-tab OAuth redirect so
    // popup blockers, mobile browsers, Opera GX, Brave, and Safari never kill the window.
    if (!isEmbeddedIframe) {
      try {
        const response = await fetch('/api/auth/url?mode=redirect', {
          credentials: 'include',
          cache: 'no-store',
        });
        const data = (await response.json()) as {
          url?: string;
          expectedOrigin?: string;
          error?: string;
        };
        if (!response.ok || !data.url) {
          throw new Error(data.error || 'Impossible de lancer la connexion Twitch.');
        }
        if (data.expectedOrigin && data.expectedOrigin !== window.location.origin) {
          setOauthConnecting(false);
          setOauthError(
            `La connexion Twitch doit être lancée depuis l’adresse officielle : ${data.expectedOrigin}`,
          );
          return;
        }
        window.location.assign(data.url);
        return;
      } catch (err) {
        setOauthConnecting(false);
        setOauthError(err instanceof Error ? err.message : 'Erreur Twitch OAuth');
        return;
      }
    }

    // Embedded iframe context (e.g. AI Studio preview): Twitch blocks framing via X-Frame-Options,
    // so open the popup synchronously inside the click gesture and navigate directly to Twitch.
    const popup = window.open('', 'lequiz_twitch_oauth', 'width=600,height=720');
    if (!popup) {
      setOauthConnecting(false);
      setOauthError('Autorisez les popups dans votre navigateur pour connecter votre compte Twitch.');
      return;
    }

    try {
      popup.document.title = 'Connexion Twitch — Le Quiz';
      popup.document.body.style.cssText =
        'margin:0;min-height:100vh;display:grid;place-items:center;background:#090C15;color:#E2E8F0;font-family:system-ui,sans-serif;';
      popup.document.body.textContent = 'Redirection vers Twitch...';
    } catch {
      // ignore if popup already navigated
    }

    try {
      const response = await fetch('/api/auth/url?mode=popup', {
        credentials: 'include',
        cache: 'no-store',
      });
      const data = (await response.json()) as {
        url?: string;
        expectedOrigin?: string;
        error?: string;
      };
      if (!response.ok || !data.url) {
        try {
          popup.close();
        } catch {
          // ignore
        }
        throw new Error(data.error || 'Impossible de lancer la connexion Twitch.');
      }

      if (data.expectedOrigin && data.expectedOrigin !== window.location.origin) {
        try {
          popup.close();
        } catch {
          // ignore
        }
        setOauthConnecting(false);
        setOauthError(
          `La connexion Twitch doit être lancée depuis l’adresse officielle : ${data.expectedOrigin}`,
        );
        return;
      }

      popupRef.current = popup;
      popupOpenedAtRef.current = Date.now();
      popup.location.replace(data.url);

      stopPolling();
      pollTimerRef.current = window.setInterval(() => {
        if (!popup.closed) return;
        stopPolling();
        popupRef.current = null;
        const elapsedMs = Date.now() - popupOpenedAtRef.current;
        void (async () => {
          const status = await onRefreshTwitchAuth();
          setOauthConnecting(false);
          if (status && !status.connected && elapsedMs < 3000) {
            setOauthError(
              'La fenêtre Twitch s’est fermée immédiatement sans établir la session. Vérifiez que les cookies et popups ne sont pas bloqués (Brave Shields, Safari, bloqueur de pub ou navigation privée).',
            );
          }
        })();
      }, 450);
    } catch (err) {
      try {
        if (!popup.closed) popup.close();
      } catch {
        // ignore
      }
      setOauthConnecting(false);
      setOauthError(err instanceof Error ? err.message : 'Erreur Twitch OAuth');
    }
  };

  const fullCode = codeChars.join('');

  useEffect(() => {
    if (!initialInviteCode) {
      setPreview(null);
      return;
    }
    onPreviewRoom(initialInviteCode).then((res) => setPreview(res));
  }, [initialInviteCode, onPreviewRoom]);

  useEffect(() => {
    if (step !== 'join') return;
    if (fullCode.length === 4) {
      onPreviewRoom(fullCode).then((res) => setPreview(res));
    } else {
      setPreview(null);
    }
  }, [step, fullCode, onPreviewRoom]);

  const handleSelectStep = (next: LandingStep) => {
    setStep(next);
    setPreview(null);
  };

  const handleCodeChange = (index: number, rawVal: string) => {
    const cleaned = rawVal.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!cleaned) {
      const next = [...codeChars];
      next[index] = '';
      setCodeChars(next);
      return;
    }

    if (cleaned.length > 1) {
      const next = [...codeChars];
      for (let i = 0; i < 4 - index && i < cleaned.length; i++) {
        next[index + i] = cleaned[i];
      }
      setCodeChars(next);
      const nextEmpty = next.findIndex((c) => !c);
      if (nextEmpty >= 0) {
        codeRefs[nextEmpty].current?.focus();
      } else {
        joinNickRef.current?.focus();
      }
      return;
    }

    const next = [...codeChars];
    next[index] = cleaned[0];
    setCodeChars(next);
    if (index < 3) {
      codeRefs[index + 1].current?.focus();
    } else {
      joinNickRef.current?.focus();
    }
  };

  const handleCodeKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !codeChars[index] && index > 0) {
      codeRefs[index - 1].current?.focus();
    }
  };

  const handleHostSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hostNick.trim() || loading) return;
    onCreateRoom(hostNick.trim());
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = initialInviteCode || fullCode;
    if (code.length < 4 || !joinNick.trim() || loading) return;
    onJoinRoom(code, joinNick.trim());
  };

  // Direct Invite Link (?code=XXXX)
  if (initialInviteCode) {
    return (
      <main className="relative z-10 mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-3.5 py-6 sm:px-4 sm:py-10">
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          className="arcade-surface rounded-2xl p-5 sm:rounded-3xl sm:p-8"
        >
          <div className="text-center">
            <p className="text-xs font-semibold uppercase tracking-widest text-sky-400">
              Invitation directe
            </p>
            <div className="mt-3 flex justify-center gap-2 sm:gap-2.5">
              {initialInviteCode.split('').map((ch, idx) => (
                <span
                  key={idx}
                  className="flex h-12 w-11 items-center justify-center rounded-xl border border-amber-400/50 bg-[#070A10]/90 font-mono text-2xl font-extrabold text-amber-400 sm:h-13 sm:w-12"
                >
                  {ch}
                </span>
              ))}
            </div>

            {preview?.ok && (
              <p className="mt-4 inline-flex items-center gap-2 text-sm text-slate-300">
                <Users className="h-4 w-4 text-sky-400" />
                <span>
                  Salon de <strong className="text-white">{preview.hostName}</strong> ·{' '}
                  <span className="tabular-nums">{preview.playerCount}</span> connecté
                  {(preview.playerCount ?? 0) > 1 ? 's' : ''}
                </span>
              </p>
            )}
          </div>

          {preview && !preview.ok && (
            <div className="mt-5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-center text-sm text-rose-300">
              {preview.error || 'Salon introuvable.'}
            </div>
          )}

          {error && (
            <div className="mt-5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-center text-sm text-rose-300">
              {error}
            </div>
          )}

          <form onSubmit={handleJoinSubmit} className="mt-6 space-y-4">
            <input
              type="text"
              autoFocus
              maxLength={20}
              value={joinNick}
              onChange={(e) => setJoinNick(e.target.value)}
              placeholder="Entrez votre pseudo..."
              className="w-full rounded-xl border border-white/15 bg-[#070A10]/85 px-4 py-3.5 text-center text-base font-medium text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
              required
            />

            <button
              type="submit"
              disabled={loading || joinNick.trim().length < 2}
              className="arcade-btn-sky flex w-full items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-base font-extrabold disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
            >
              <span>{loading ? 'Connexion...' : 'Entrer dans le salon'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <button
            type="button"
            onClick={onClearInvite}
            className="mt-5 block w-full text-center text-xs text-slate-400 hover:text-white transition-colors cursor-pointer"
          >
            Retour à l’accueil
          </button>
        </motion.div>
      </main>
    );
  }

  return (
    <main className="relative z-10 mx-auto flex w-full min-w-0 max-w-2xl flex-1 flex-col items-center justify-center px-3.5 py-6 sm:px-6 sm:py-12">
      {/* Compact Brand & Festive Christmas Quiz Emblem */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        className="mb-6 text-center sm:mb-8"
      >
        {/* 4-color arcade quiz geometric mark in Christmas mode */}
        <div className="relative mx-auto mb-4 flex w-fit items-center justify-center gap-2 pt-5 sm:mb-5 sm:pt-6" aria-hidden="true">
          <span className="relative flex h-8 w-8 items-center justify-center rounded-xl bg-amber-400 font-display text-base font-extrabold text-slate-950 shadow-[0_3px_0_#B45309] sm:h-9 sm:w-9 sm:text-lg">
            <svg
              viewBox="0 0 38 30"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="pointer-events-none absolute -left-[9px] -top-[21px] h-[28px] w-[36px] drop-shadow-[0_3px_5px_rgba(0,0,0,0.45)] sm:-left-[9px] sm:-top-[22px] sm:h-[30px] sm:w-[38px]"
            >
              {/* Red hat cone curving up and slightly left so the pompom hangs off the top-left corner */}
              <path
                d="M11 22C11.5 11.5 16.5 4.2 22.5 5C27.5 5.6 31 11 32 21.5L11 22Z"
                fill="#EF4444"
              />
              <path
                d="M22.5 5C26.5 5.8 30 10.8 31.4 20.8L25.5 21.2C25.2 14.5 24.4 9.2 22.5 5Z"
                fill="#DC2626"
              />
              {/* Draped tail to top-left pompom */}
              <path
                d="M20.5 5.2C14 5.5 9.5 8.5 7 13.5C10.5 12.2 13.5 13.2 15 16.2L20.5 5.2Z"
                fill="#EF4444"
              />
              {/* White fluffy brim hugging the top of the ? tile */}
              <rect x="9.5" y="19.5" width="24" height="6.8" rx="3.4" fill="#F8FAFC" />
              {/* Pompom */}
              <circle cx="6.5" cy="13.8" r="3.8" fill="#FFFFFF" />
            </svg>
            ?
          </span>
          <span className="relative flex h-8 w-8 items-center justify-center rounded-xl bg-sky-400 font-mono text-xs font-extrabold text-slate-950 shadow-[0_3px_0_#0369A1] sm:h-9 sm:w-9 sm:text-sm">
            <span className="pointer-events-none absolute inset-x-1 -top-0.5 h-1.5 rounded-full bg-white/90" />
            A
          </span>
          <span className="relative flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-400 font-mono text-xs font-extrabold text-slate-950 shadow-[0_3px_0_#047857] sm:h-9 sm:w-9 sm:text-sm">
            <span className="pointer-events-none absolute inset-x-1.5 -top-0.5 h-1 rounded-full bg-white/85" />
            B
          </span>
          <span className="relative flex h-8 w-8 items-center justify-center rounded-xl bg-rose-400 font-mono text-xs font-extrabold text-slate-950 shadow-[0_3px_0_#BE123C] sm:h-9 sm:w-9 sm:text-sm">
            {/* Small festive holly berry accent on top-right corner */}
            <svg
              viewBox="0 0 20 20"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="pointer-events-none absolute -right-2 -top-2 h-4 w-4 drop-shadow"
            >
              <path d="M9 10C7 6 3 6 2 8C4 10 6 11 9 10Z" fill="#10B981" />
              <path d="M10 9C11 5 15 3 17 5C16 7 14 9 10 9Z" fill="#059669" />
              <circle cx="9.5" cy="10.5" r="2.1" fill="#EF4444" />
              <circle cx="12.2" cy="11.6" r="1.8" fill="#DC2626" />
            </svg>
            C
          </span>
        </div>

        <h1 className="font-display text-4xl font-extrabold tracking-tight text-white sm:text-6xl [text-wrap:balance]">
          Le Quiz
        </h1>
        <p className="mt-2 text-sm text-slate-400 sm:mt-2.5 sm:text-base">
          Affrontez vos amis ou votre communauté en direct.
        </p>
      </motion.div>

      {error && (
        <motion.div
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-5 w-full max-w-md rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-3 text-center text-sm text-rose-200 backdrop-blur-md"
        >
          {error}
        </motion.div>
      )}

      {/* Stage */}
      <div className="w-full min-w-0">
        <AnimatePresence mode="wait">
          {step === 'choose' && (
            <motion.div
              key="step-choose"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col items-center gap-6"
            >
              <div className="flex w-full flex-col items-center justify-center gap-3.5 sm:flex-row sm:gap-4">
                <button
                  type="button"
                  onClick={() => handleSelectStep('create')}
                  className="arcade-btn-amber inline-flex min-h-[50px] w-full sm:w-auto items-center justify-center gap-2.5 rounded-xl px-7 py-3.5 text-base font-extrabold whitespace-nowrap cursor-pointer"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>Créer une partie</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectStep('join')}
                  className="arcade-btn-secondary inline-flex min-h-[50px] w-full sm:w-auto items-center justify-center gap-2.5 rounded-xl px-7 py-3.5 text-base font-bold whitespace-nowrap cursor-pointer"
                >
                  <Hash className="h-4 w-4 text-sky-400" />
                  <span>Rejoindre un salon</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => handleSelectStep('streamer')}
                className="arcade-btn-twitch inline-flex min-h-[48px] w-full max-w-md items-center justify-center gap-2.5 rounded-xl px-6 py-3 text-sm font-extrabold cursor-pointer sm:w-auto"
              >
                <TwitchGlyph className="h-4 w-4 shrink-0" />
                <span>Mode Streamer · Chat Twitch</span>
              </button>

              <p className="text-xs text-slate-500">
                QCM · Blindtest · Vidéo · Réponse libre
              </p>
            </motion.div>
          )}

          {step === 'create' && (
            <motion.div
              key="step-create"
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.98 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="arcade-surface mx-auto w-full max-w-md rounded-2xl p-5 sm:p-7"
            >
              <button
                type="button"
                onClick={() => handleSelectStep('choose')}
                className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Retour</span>
              </button>

              <div className="mt-3 flex items-center gap-3.5 sm:mt-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-400/15 font-display text-lg font-extrabold text-amber-300 sm:h-12 sm:w-12">
                  {hostNick.trim() ? hostNick.trim().slice(0, 2).toUpperCase() : '?'}
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-lg font-bold text-white sm:text-xl">
                    Créer une partie
                  </h2>
                  <p className="text-xs text-slate-400">Entrez votre pseudo d’hôte</p>
                </div>
              </div>

              <form onSubmit={handleHostSubmit} className="mt-5 space-y-4">
                <input
                  type="text"
                  autoFocus
                  maxLength={20}
                  value={hostNick}
                  onChange={(e) => setHostNick(e.target.value)}
                  placeholder="Pseudo d’hôte..."
                  className="w-full rounded-xl border border-white/15 bg-[#070A10]/85 px-4 py-3 text-base font-medium text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                  required
                />

                <button
                  type="submit"
                  disabled={loading || hostNick.trim().length < 2}
                  className="arcade-btn-amber flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-base font-extrabold disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
                >
                  <span>{loading ? 'Création...' : 'Lancer le salon'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            </motion.div>
          )}

          {step === 'join' && (
            <motion.div
              key="step-join"
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.98 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="arcade-surface mx-auto w-full max-w-md rounded-2xl p-5 sm:p-7"
            >
              <button
                type="button"
                onClick={() => handleSelectStep('choose')}
                className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Retour</span>
              </button>

              <div className="mt-3 sm:mt-4">
                <h2 className="font-display text-lg font-bold text-white sm:text-xl">
                  Rejoindre un salon
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  Saisissez le code à 4 caractères puis votre pseudo
                </p>
              </div>

              <form onSubmit={handleJoinSubmit} className="mt-5 space-y-4">
                <div className="flex justify-center gap-2.5 sm:gap-3">
                  {codeChars.map((ch, idx) => (
                    <input
                      key={idx}
                      ref={codeRefs[idx]}
                      type="text"
                      inputMode="text"
                      autoFocus={idx === 0}
                      maxLength={4}
                      value={ch}
                      onChange={(e) => handleCodeChange(idx, e.target.value)}
                      onKeyDown={(e) => handleCodeKeyDown(idx, e)}
                      aria-label={`Caractère ${idx + 1} du code`}
                      className={`h-13 w-12 rounded-xl border bg-[#070A10]/90 text-center font-mono text-2xl font-extrabold uppercase transition-all focus:outline-none sm:h-14 sm:w-13 ${
                        ch
                          ? 'border-amber-400 text-amber-400'
                          : 'border-white/15 text-white focus:border-sky-400'
                      }`}
                    />
                  ))}
                </div>

                {preview && preview.ok && (
                  <p className="text-center text-xs font-medium text-emerald-300">
                    Salon de <strong>{preview.hostName}</strong> · {preview.playerCount} joueur
                    {(preview.playerCount ?? 0) > 1 ? 's' : ''}
                  </p>
                )}
                {preview && !preview.ok && (
                  <p className="text-center text-xs font-medium text-rose-400">
                    Aucune partie active avec ce code
                  </p>
                )}

                <input
                  ref={joinNickRef}
                  type="text"
                  maxLength={20}
                  value={joinNick}
                  onChange={(e) => setJoinNick(e.target.value)}
                  placeholder="Votre pseudo..."
                  className="w-full rounded-xl border border-white/15 bg-[#070A10]/85 px-4 py-3 text-center text-base font-medium text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                  required
                />

                <button
                  type="submit"
                  disabled={loading || fullCode.length < 4 || joinNick.trim().length < 2}
                  className="arcade-btn-sky flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-base font-extrabold disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
                >
                  <span>{loading ? 'Connexion...' : 'Entrer dans le salon'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            </motion.div>
          )}

          {step === 'streamer' && (
            <motion.div
              key="step-streamer"
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.98 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="streamer-surface mx-auto w-full max-w-md rounded-2xl p-5 sm:p-7"
            >
              <button
                type="button"
                onClick={() => {
                  setOauthError(null);
                  handleSelectStep('choose');
                }}
                className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-semibold text-[#ADADB8] hover:text-white transition-colors cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Retour</span>
              </button>

              <div className="mt-3 flex items-center gap-3.5 sm:mt-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#9146FF]/35 bg-[#9146FF]/15 text-[#C49BFF] sm:h-12 sm:w-12">
                  <Radio className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-lg font-bold text-[#EFEFF1] sm:text-xl">
                    Mode Streamer Twitch
                  </h2>
                  <p className="text-xs text-[#ADADB8]">
                    Vous jouez ici, vos viewers répondent dans votre chat Twitch.
                  </p>
                </div>
              </div>

              {oauthError && (
                <div className="mt-4 rounded-xl border border-rose-500/35 bg-rose-500/12 px-3.5 py-2.5 text-xs text-rose-200">
                  {oauthError}
                </div>
              )}

              {twitchAuth.connected && twitchAuth.user ? (
                <div className="mt-5 space-y-4">
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-[#9146FF]/28 bg-[#0F0D18] p-3.5">
                    <div className="flex min-w-0 items-center gap-3">
                      {twitchAuth.user.profileImageUrl ? (
                        <img
                          src={twitchAuth.user.profileImageUrl}
                          alt={twitchAuth.user.displayName}
                          referrerPolicy="no-referrer"
                          className="h-10 w-10 shrink-0 rounded-full border border-white/15 object-cover"
                        />
                      ) : (
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#9146FF]/20 text-[#A970FF]">
                          <TwitchGlyph className="h-5 w-5" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[#EFEFF1]">
                          {twitchAuth.user.displayName}
                        </p>
                        <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">@{twitchAuth.user.login} connecté</span>
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => void onTwitchLogout()}
                      title="Déconnecter Twitch"
                      className="streamer-btn-secondary inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium cursor-pointer"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Déconnexion</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void onCreateStreamerRoom()}
                    className="arcade-btn-twitch flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-base font-bold disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                  >
                    <TwitchGlyph className="h-4 w-4" />
                    <span>{loading ? 'Ouverture du studio...' : 'Ouvrir le Studio Streamer'}</span>
                  </button>
                </div>
              ) : (
                <div className="mt-5 space-y-4">
                  <div className="rounded-xl border border-[#9146FF]/28 bg-[#0F0D18] p-3.5 text-xs leading-relaxed text-[#B7B5C8]">
                    <p>
                      Connectez votre chaîne Twitch via OAuth pour relier automatiquement votre chat en direct au classement et aux questions.
                    </p>
                    {!twitchAuth.configured && (
                      <p className="mt-2 font-mono text-[11px] text-amber-300 break-all">
                        URL de callback : {`${window.location.origin}/auth/callback`}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={oauthConnecting}
                    onClick={() => void handleConnectTwitch()}
                    className="arcade-btn-twitch flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-xl px-6 py-3.5 text-base font-bold disabled:cursor-not-allowed disabled:opacity-55 cursor-pointer"
                  >
                    <TwitchGlyph className="h-4 w-4" />
                    <span>{oauthConnecting ? 'Connexion en cours...' : 'Se connecter avec Twitch'}</span>
                  </button>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </main>
  );
}
