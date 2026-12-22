import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Crown,
  DoorOpen,
  LogOut,
  Play,
  Radio,
  Users,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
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
  const prefersReducedMotion = Boolean(useReducedMotion());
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
    const inviteInitials = joinNick.trim().slice(0, 2).toUpperCase() || '?';
    const inviteReady = !loading && joinNick.trim().length >= 2;

    return (
      <main className="relative z-10 mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-3.5 py-6 sm:px-4 sm:py-10">
        <motion.div
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 14 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
          className="arcade-surface relative overflow-hidden rounded-2xl"
        >
          {/* Animated top brushed-gold hairline */}
          <motion.div
            aria-hidden="true"
            initial={prefersReducedMotion ? { scaleX: 1 } : { scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
            style={{ transformOrigin: 'left' }}
            className="h-[3px] w-full bg-amber-400"
          />

          <div className="p-5 sm:p-7">
            <div className="text-center">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-widest text-amber-300">
                Invitation au salon
              </p>

              <div className="mt-3.5 flex justify-center gap-2.5 sm:gap-3">
                {initialInviteCode.split('').map((ch, idx) => (
                  <motion.span
                    key={idx}
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 8, scale: 0.85 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{
                      type: 'spring',
                      stiffness: 420,
                      damping: 22,
                      delay: prefersReducedMotion ? 0 : idx * 0.055,
                    }}
                    className="relative flex h-13 w-12 items-center justify-center overflow-hidden rounded-xl border border-amber-400/45 bg-[#070A12] font-mono text-2xl font-extrabold text-[#F6DE9D] sm:h-14 sm:w-13"
                  >
                    <span>{ch}</span>
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-[2px] bg-amber-400/75"
                    />
                  </motion.span>
                ))}
              </div>

              <AnimatePresence mode="wait">
                {preview?.ok && (
                  <motion.p
                    key="invite-preview-ok"
                    initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="mt-4 inline-flex items-center gap-2 text-sm text-slate-300"
                  >
                    <Users className="h-4 w-4 text-emerald-400" />
                    <span>
                      Salon de <strong className="text-white">{preview.hostName}</strong> ·{' '}
                      <span className="font-mono tabular-nums text-emerald-300">
                        {preview.playerCount}
                      </span>{' '}
                      connecté{(preview.playerCount ?? 0) > 1 ? 's' : ''}
                    </span>
                  </motion.p>
                )}
              </AnimatePresence>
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
              <div className="relative flex items-center">
                <motion.span
                  key={inviteInitials}
                  initial={prefersReducedMotion ? false : { scale: 0.85, opacity: 0.7 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 22 }}
                  aria-hidden="true"
                  className={`pointer-events-none absolute left-2.5 flex h-8 w-8 items-center justify-center rounded-lg border font-display text-xs font-extrabold ${
                    joinNick.trim().length >= 2
                      ? 'border-amber-400/45 bg-amber-400/15 text-amber-300'
                      : 'border-white/10 bg-white/[0.04] text-slate-400'
                  }`}
                >
                  {inviteInitials}
                </motion.span>
                <input
                  type="text"
                  autoFocus
                  maxLength={20}
                  value={joinNick}
                  onChange={(e) => setJoinNick(e.target.value)}
                  placeholder="Entrez votre pseudo..."
                  className="w-full rounded-xl border border-white/15 bg-[#070A12] py-3.5 pl-13 pr-4 text-base font-medium text-white placeholder:text-slate-500 transition-colors focus:border-amber-400 focus:outline-none"
                  required
                />
              </div>

              <motion.button
                type="submit"
                disabled={!inviteReady}
                whileHover={inviteReady && !prefersReducedMotion ? { y: -1.5 } : undefined}
                whileTap={inviteReady && !prefersReducedMotion ? { y: 1, scale: 0.985 } : undefined}
                className="launch-btn-amber group relative flex min-h-[50px] w-full items-center justify-center gap-2.5 overflow-hidden rounded-xl px-6 py-3.5 text-base font-extrabold disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
              >
                <DoorOpen className="h-4 w-4" />
                <span>{loading ? 'Connexion...' : 'Entrer dans le salon'}</span>
                <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-1" />
              </motion.button>
            </form>

            <button
              type="button"
              onClick={onClearInvite}
              className="mt-5 flex w-full items-center justify-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Retour à l’accueil</span>
            </button>
          </div>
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
          <motion.span
            initial={prefersReducedMotion ? false : { opacity: 0, y: -14, rotate: -14, scale: 0.72 }}
            animate={{ opacity: 1, y: 0, rotate: 0, scale: 1 }}
            whileHover={prefersReducedMotion ? undefined : { y: -5, rotate: -7, scale: 1.08 }}
            transition={{ type: 'spring', stiffness: 420, damping: 18, delay: prefersReducedMotion ? 0 : 0.02 }}
            className="relative flex h-8 w-8 items-center justify-center rounded-xl bg-amber-400 font-display text-base font-extrabold text-slate-950 shadow-[0_3px_0_#B45309] sm:h-9 sm:w-9 sm:text-lg"
          >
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
          </motion.span>
          <motion.span
            initial={prefersReducedMotion ? false : { opacity: 0, y: -14, rotate: 12, scale: 0.72 }}
            animate={{ opacity: 1, y: 0, rotate: 0, scale: 1 }}
            whileHover={prefersReducedMotion ? undefined : { y: -5, rotate: 7, scale: 1.08 }}
            transition={{ type: 'spring', stiffness: 420, damping: 18, delay: prefersReducedMotion ? 0 : 0.08 }}
            className="relative flex h-8 w-8 items-center justify-center rounded-xl bg-sky-400 font-mono text-xs font-extrabold text-slate-950 shadow-[0_3px_0_#0369A1] sm:h-9 sm:w-9 sm:text-sm"
          >
            <span className="pointer-events-none absolute inset-x-1 -top-0.5 h-1.5 rounded-full bg-white/90" />
            A
          </motion.span>
          <motion.span
            initial={prefersReducedMotion ? false : { opacity: 0, y: -14, rotate: -10, scale: 0.72 }}
            animate={{ opacity: 1, y: 0, rotate: 0, scale: 1 }}
            whileHover={prefersReducedMotion ? undefined : { y: -5, rotate: -7, scale: 1.08 }}
            transition={{ type: 'spring', stiffness: 420, damping: 18, delay: prefersReducedMotion ? 0 : 0.14 }}
            className="relative flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-400 font-mono text-xs font-extrabold text-slate-950 shadow-[0_3px_0_#047857] sm:h-9 sm:w-9 sm:text-sm"
          >
            <span className="pointer-events-none absolute inset-x-1.5 -top-0.5 h-1 rounded-full bg-white/85" />
            B
          </motion.span>
          <motion.span
            initial={prefersReducedMotion ? false : { opacity: 0, y: -14, rotate: 14, scale: 0.72 }}
            animate={{ opacity: 1, y: 0, rotate: 0, scale: 1 }}
            whileHover={prefersReducedMotion ? undefined : { y: -5, rotate: 7, scale: 1.08 }}
            transition={{ type: 'spring', stiffness: 420, damping: 18, delay: prefersReducedMotion ? 0 : 0.2 }}
            className="relative flex h-8 w-8 items-center justify-center rounded-xl bg-rose-400 font-mono text-xs font-extrabold text-slate-950 shadow-[0_3px_0_#BE123C] sm:h-9 sm:w-9 sm:text-sm"
          >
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
          </motion.span>
        </div>

        <h1 className="font-display text-4xl font-extrabold tracking-tight text-white sm:text-6xl [text-wrap:balance]">
          Le Quiz
        </h1>
        <p className="mt-2 text-sm text-zinc-400 sm:mt-2.5 sm:text-base">
          Affrontez vos amis ou votre communauté en direct.
        </p>
      </motion.div>

      {error && (
        <motion.div
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-5 w-full max-w-md rounded-xl border border-rose-500/40 bg-[#25101A] px-4 py-3 text-center text-sm text-rose-200"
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
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col items-center gap-5"
            >
              <div className="flex w-full flex-col items-center justify-center gap-3.5 sm:flex-row sm:gap-4">
                {/* 1. Primary Action: Créer une partie */}
                <motion.button
                  type="button"
                  onClick={() => handleSelectStep('create')}
                  initial="rest"
                  animate="enter"
                  whileHover={prefersReducedMotion ? undefined : 'hover'}
                  whileTap={prefersReducedMotion ? undefined : 'tap'}
                  variants={{
                    rest: { opacity: prefersReducedMotion ? 1 : 0, y: prefersReducedMotion ? 0 : 12 },
                    enter: {
                      opacity: 1,
                      y: 0,
                      transition: { duration: 0.28, delay: 0.04, ease: [0.16, 1, 0.3, 1] },
                    },
                    hover: {
                      y: -2,
                      transition: { type: 'spring', stiffness: 420, damping: 22 },
                    },
                    tap: {
                      y: 1,
                      scale: 0.975,
                      transition: { duration: 0.08 },
                    },
                  }}
                  className="launch-btn-amber group relative inline-flex min-h-[54px] w-full items-center justify-center gap-3 overflow-hidden rounded-xl px-7 py-3.5 text-base font-extrabold whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 sm:w-auto"
                >
                  {!prefersReducedMotion && (
                    <motion.span
                      aria-hidden="true"
                      variants={{
                        rest: { x: '-140%', opacity: 0 },
                        enter: { x: '-140%', opacity: 0 },
                        hover: {
                          x: '210%',
                          opacity: [0, 0.38, 0],
                          transition: { duration: 0.65, ease: [0.16, 1, 0.3, 1] },
                        },
                      }}
                      className="pointer-events-none absolute inset-y-0 left-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/70 to-transparent"
                    />
                  )}
                  <motion.span
                    variants={{
                      rest: { scale: 1, rotate: 0, x: 0 },
                      enter: { scale: 1, rotate: 0, x: 0 },
                      hover: {
                        scale: 1.16,
                        rotate: -8,
                        x: 1,
                        transition: { type: 'spring', stiffness: 460, damping: 16 },
                      },
                    }}
                    className="relative z-10 inline-flex shrink-0 items-center justify-center"
                  >
                    <Play className="h-4 w-4 fill-current" />
                  </motion.span>
                  <span className="relative z-10">Créer une partie</span>
                </motion.button>

                {/* 2. Redesigned Action: Rejoindre un salon (Sans #) */}
                <motion.button
                  type="button"
                  onClick={() => handleSelectStep('join')}
                  initial="rest"
                  animate="enter"
                  whileHover={prefersReducedMotion ? undefined : 'hover'}
                  whileTap={prefersReducedMotion ? undefined : 'tap'}
                  variants={{
                    rest: { opacity: prefersReducedMotion ? 1 : 0, y: prefersReducedMotion ? 0 : 12 },
                    enter: {
                      opacity: 1,
                      y: 0,
                      transition: { duration: 0.28, delay: 0.1, ease: [0.16, 1, 0.3, 1] },
                    },
                    hover: {
                      y: -2,
                      transition: { type: 'spring', stiffness: 420, damping: 22 },
                    },
                    tap: {
                      y: 1,
                      scale: 0.975,
                      transition: { duration: 0.08 },
                    },
                  }}
                  className="group relative inline-flex min-h-[54px] w-full items-center justify-center gap-3 overflow-hidden rounded-xl border border-white/14 bg-[#222226] px-5 py-3 text-base font-bold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_2px_6px_rgba(0,0,0,0.45)] transition-colors duration-150 hover:border-amber-300/45 hover:bg-[#2A2A2F] whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 sm:w-auto sm:px-6"
                >
                  {!prefersReducedMotion && (
                    <motion.span
                      aria-hidden="true"
                      variants={{
                        rest: { x: '-140%', opacity: 0 },
                        enter: { x: '-140%', opacity: 0 },
                        hover: {
                          x: '210%',
                          opacity: [0, 0.22, 0],
                          transition: { duration: 0.68, ease: [0.16, 1, 0.3, 1] },
                        },
                      }}
                      className="pointer-events-none absolute inset-y-0 left-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-amber-200/60 to-transparent"
                    />
                  )}
                  <motion.span
                    variants={{
                      rest: { rotate: 0, scale: 1 },
                      enter: { rotate: 0, scale: 1 },
                      hover: {
                        rotate: -6,
                        scale: 1.08,
                        transition: { type: 'spring', stiffness: 440, damping: 17 },
                      },
                    }}
                    className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#17171A] text-amber-300 transition-colors duration-150 group-hover:border-amber-400/40 group-hover:bg-amber-400/12 group-hover:text-amber-200"
                  >
                    <DoorOpen className="h-4 w-4" />
                  </motion.span>
                  <span className="relative z-10">Rejoindre un salon</span>
                  <motion.span
                    variants={{
                      rest: { x: 0, opacity: 0.6 },
                      enter: { x: 0, opacity: 0.6 },
                      hover: {
                        x: 4,
                        opacity: 1,
                        transition: { type: 'spring', stiffness: 460, damping: 20 },
                      },
                    }}
                    className="relative z-10 inline-flex shrink-0 items-center text-amber-300"
                  >
                    <ArrowRight className="h-4 w-4" />
                  </motion.span>
                </motion.button>
              </div>

              {/* 3. Streamer Mode: Mode Streamer · Chat Twitch */}
              <motion.button
                type="button"
                onClick={() => handleSelectStep('streamer')}
                initial="rest"
                animate="enter"
                whileHover={prefersReducedMotion ? undefined : 'hover'}
                whileTap={prefersReducedMotion ? undefined : 'tap'}
                variants={{
                  rest: { opacity: prefersReducedMotion ? 1 : 0, y: prefersReducedMotion ? 0 : 12 },
                  enter: {
                    opacity: 1,
                    y: 0,
                    transition: { duration: 0.28, delay: 0.16, ease: [0.16, 1, 0.3, 1] },
                  },
                  hover: {
                    y: -2,
                    transition: { type: 'spring', stiffness: 420, damping: 22 },
                  },
                  tap: {
                    y: 1,
                    scale: 0.98,
                    transition: { duration: 0.08 },
                  },
                }}
                className="launch-btn-twitch group relative inline-flex min-h-[50px] w-full max-w-md items-center justify-center gap-3 overflow-hidden rounded-xl px-6 py-3 text-sm font-extrabold whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C49BFF] sm:w-auto"
              >
                {!prefersReducedMotion && (
                  <motion.span
                    aria-hidden="true"
                    variants={{
                      rest: { x: '-140%', opacity: 0 },
                      enter: { x: '-140%', opacity: 0 },
                      hover: {
                        x: '210%',
                        opacity: [0, 0.26, 0],
                        transition: { duration: 0.68, ease: [0.16, 1, 0.3, 1] },
                      },
                    }}
                    className="pointer-events-none absolute inset-y-0 left-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/60 to-transparent"
                  />
                )}
                <motion.span
                  variants={{
                    rest: { scale: 1, rotate: 0 },
                    enter: { scale: 1, rotate: 0 },
                    hover: {
                      scale: 1.15,
                      rotate: -7,
                      transition: { type: 'spring', stiffness: 460, damping: 16 },
                    },
                  }}
                  className="relative z-10 inline-flex shrink-0 items-center"
                >
                  <TwitchGlyph className="h-4 w-4" />
                </motion.span>
                <span className="relative z-10">Mode Streamer · Chat Twitch</span>
                {!prefersReducedMotion && (
                  <span
                    aria-hidden="true"
                    className="hidden sm:flex relative z-10 h-3.5 items-end gap-[2px] opacity-75 transition-opacity group-hover:opacity-100"
                  >
                    <motion.span
                      variants={{
                        rest: { scaleY: 0.45 },
                        enter: { scaleY: 0.45 },
                        hover: {
                          scaleY: [0.45, 1, 0.5],
                          transition: { duration: 0.55, repeat: Infinity, ease: 'easeInOut' },
                        },
                      }}
                      style={{ transformOrigin: 'bottom' }}
                      className="h-full w-[2px] rounded-xs bg-white/90"
                    />
                    <motion.span
                      variants={{
                        rest: { scaleY: 0.85 },
                        enter: { scaleY: 0.85 },
                        hover: {
                          scaleY: [0.85, 0.4, 1],
                          transition: { duration: 0.48, repeat: Infinity, ease: 'easeInOut' },
                        },
                      }}
                      style={{ transformOrigin: 'bottom' }}
                      className="h-full w-[2px] rounded-xs bg-white/90"
                    />
                    <motion.span
                      variants={{
                        rest: { scaleY: 0.6 },
                        enter: { scaleY: 0.6 },
                        hover: {
                          scaleY: [0.6, 0.95, 0.35],
                          transition: { duration: 0.62, repeat: Infinity, ease: 'easeInOut' },
                        },
                      }}
                      style={{ transformOrigin: 'bottom' }}
                      className="h-full w-[2px] rounded-xs bg-white/90"
                    />
                  </span>
                )}
              </motion.button>

              <p className="text-xs text-slate-500">
                QCM · Blindtest · Vidéo · Réponse libre
              </p>
            </motion.div>
          )}

          {step === 'create' && (() => {
            const trimmedHost = hostNick.trim();
            const hostInitials = trimmedHost ? trimmedHost.slice(0, 2).toUpperCase() : '?';
            const createReady = !loading && trimmedHost.length >= 2;
            const readinessRatio = Math.min(1, trimmedHost.length / 2);

            return (
              <motion.div
                key="step-create"
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.965 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -10, scale: 0.97 }}
                transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
                className="arcade-surface relative mx-auto w-full max-w-md overflow-hidden rounded-2xl"
              >
                {/* One-shot diagonal light sheen on card entrance */}
                {!prefersReducedMotion && (
                  <motion.div
                    aria-hidden="true"
                    initial={{ x: '-130%', opacity: 0 }}
                    animate={{ x: '185%', opacity: [0, 0.18, 0] }}
                    transition={{ duration: 0.72, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
                    className="pointer-events-none absolute inset-y-0 left-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-amber-200/40 to-transparent"
                  />
                )}

                {/* Animated brushed-gold top reveal sweep */}
                <motion.div
                  aria-hidden="true"
                  initial={prefersReducedMotion ? { scaleX: 1 } : { scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
                  style={{ transformOrigin: 'left' }}
                  className="h-[3px] w-full bg-amber-400"
                />

                {/* Top Console Bar */}
                <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3 sm:px-6">
                  <button
                    type="button"
                    onClick={() => handleSelectStep('choose')}
                    className="group inline-flex min-h-[44px] items-center gap-1.5 px-1 text-xs font-semibold text-slate-400 hover:text-white transition-colors cursor-pointer sm:min-h-[34px] sm:px-0"
                  >
                    <ArrowLeft className="h-4 w-4 transition-transform duration-150 group-hover:-translate-x-0.5" />
                    <span>Retour</span>
                  </button>
                  <span className="text-xs font-medium text-slate-400">
                    Nouveau salon · Hôte
                  </span>
                </div>

                <div className="relative z-10 p-5 sm:p-6">
                  {/* Live Animated Host Crest + Dynamic Greeting */}
                  <motion.div
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.22, delay: 0.04, ease: [0.16, 1, 0.3, 1] }}
                    className="flex items-center gap-4"
                  >
                    <div className="relative shrink-0">
                      {/* Single-pass unlock ripple when host nickname becomes ready */}
                      {trimmedHost.length >= 2 && !prefersReducedMotion && (
                        <motion.span
                          key="crest-unlock-ring"
                          aria-hidden="true"
                          initial={{ scale: 0.85, opacity: 0.65 }}
                          animate={{ scale: 1.38, opacity: 0 }}
                          transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                          className="pointer-events-none absolute inset-0 rounded-xl border border-amber-400/70"
                        />
                      )}

                      <motion.div
                        key={hostInitials}
                        initial={prefersReducedMotion ? false : { scale: 0.8, rotate: -8 }}
                        animate={{ scale: 1, rotate: 0 }}
                        transition={{ type: 'spring', stiffness: 460, damping: 19 }}
                        className={`flex h-13 w-13 items-center justify-center rounded-xl border font-display text-lg font-extrabold tracking-wider transition-colors sm:h-14 sm:w-14 ${
                          trimmedHost.length >= 2
                            ? 'border-[#ECCE82]/55 bg-amber-400/18 text-[#F6DE9D]'
                            : 'border-white/15 bg-[#070A12] text-slate-400'
                        }`}
                      >
                        {hostInitials}
                      </motion.div>

                      <motion.span
                        aria-hidden="true"
                        animate={
                          trimmedHost.length >= 2 && !prefersReducedMotion
                            ? { scale: 1, rotate: 0, opacity: 1 }
                            : { scale: 0.85, rotate: -10, opacity: 0.55 }
                        }
                        transition={{ type: 'spring', stiffness: 440, damping: 14 }}
                        className="metallic-gold-crest absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-md"
                      >
                        <Crown className="h-3 w-3 fill-current" />
                      </motion.span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <h2 className="font-display text-lg font-extrabold tracking-tight text-white sm:text-xl">
                        Créer une partie
                      </h2>
                      <AnimatePresence mode="wait">
                        {trimmedHost.length >= 2 ? (
                          <motion.p
                            key="host-ready"
                            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -4 }}
                            transition={{ duration: 0.16 }}
                            className="mt-0.5 truncate text-xs font-medium text-amber-300"
                          >
                            Prêt à animer le quiz, {trimmedHost}
                          </motion.p>
                        ) : (
                          <motion.p
                            key="host-idle"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.14 }}
                            className="mt-0.5 text-xs text-slate-400"
                          >
                            Entrez votre pseudo de maître du jeu
                          </motion.p>
                        )}
                      </AnimatePresence>
                    </div>
                  </motion.div>

                  {/* Form with Live Readiness Bar */}
                  <motion.form
                    onSubmit={handleHostSubmit}
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.24, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
                    className="mt-5 space-y-4"
                  >
                    <div className="relative overflow-hidden rounded-xl border border-white/15 bg-[#070A12] transition-colors focus-within:border-amber-400">
                      <input
                        type="text"
                        autoFocus
                        autoComplete="nickname"
                        enterKeyHint="go"
                        maxLength={20}
                        value={hostNick}
                        onChange={(e) => setHostNick(e.target.value)}
                        placeholder="Votre pseudo d’hôte..."
                        className="w-full bg-transparent py-3.5 pl-4 pr-14 text-base font-medium text-white placeholder:text-slate-500 focus:outline-none"
                        required
                      />
                      <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 font-mono text-[11px] tabular-nums text-slate-500">
                        {hostNick.length}/20
                      </span>
                      <div
                        aria-hidden="true"
                        style={{ transform: `scaleX(${readinessRatio})`, transformOrigin: 'left' }}
                        className={`h-[2px] w-full transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                          trimmedHost.length >= 2 ? 'bg-amber-400' : 'bg-amber-400/45'
                        }`}
                      />
                    </div>

                    <motion.button
                      type="submit"
                      disabled={!createReady}
                      initial="rest"
                      whileHover={createReady && !prefersReducedMotion ? 'hover' : undefined}
                      whileTap={createReady && !prefersReducedMotion ? 'tap' : undefined}
                      variants={{
                        rest: { y: 0, scale: 1 },
                        hover: {
                          y: -2,
                          transition: { type: 'spring', stiffness: 420, damping: 20 },
                        },
                        tap: { y: 1, scale: 0.98 },
                      }}
                      className="launch-btn-amber group relative flex min-h-[50px] w-full items-center justify-center gap-2.5 overflow-hidden rounded-xl px-6 py-3.5 text-base font-extrabold disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
                    >
                      {createReady && !prefersReducedMotion && (
                        <motion.span
                          aria-hidden="true"
                          variants={{
                            rest: { x: '-140%', opacity: 0 },
                            hover: {
                              x: '210%',
                              opacity: [0, 0.36, 0],
                              transition: { duration: 0.65, ease: [0.16, 1, 0.3, 1] },
                            },
                          }}
                          className="pointer-events-none absolute inset-y-0 left-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/70 to-transparent"
                        />
                      )}
                      <motion.span
                        variants={{
                          rest: { scale: 1, rotate: 0 },
                          hover: {
                            scale: 1.15,
                            rotate: -8,
                            transition: { type: 'spring', stiffness: 460, damping: 16 },
                          },
                        }}
                        className="relative z-10 inline-flex items-center"
                      >
                        <Play className="h-4 w-4 fill-current" />
                      </motion.span>
                      <span className="relative z-10">
                        {loading ? 'Création...' : 'Lancer le salon'}
                      </span>
                      <motion.span
                        variants={{
                          rest: { x: 0 },
                          hover: {
                            x: 4,
                            transition: { type: 'spring', stiffness: 460, damping: 20 },
                          },
                        }}
                        className="relative z-10 inline-flex items-center"
                      >
                        <ArrowRight className="h-4 w-4" />
                      </motion.span>
                    </motion.button>
                  </motion.form>
                </div>
              </motion.div>
            );
          })()}

          {step === 'join' && (() => {
            const trimmedJoinNick = joinNick.trim();
            const joinInitials = trimmedJoinNick ? trimmedJoinNick.slice(0, 2).toUpperCase() : '?';
            const joinReady = !loading && fullCode.length === 4 && trimmedJoinNick.length >= 2;
            const joinReadinessRatio = Math.min(1, trimmedJoinNick.length / 2);
            const codeInvalid = Boolean(preview && !preview.ok && fullCode.length === 4);

            return (
              <motion.div
                key="step-join"
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.965 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -10, scale: 0.97 }}
                transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
                className="arcade-surface relative mx-auto w-full max-w-md overflow-hidden rounded-2xl"
              >
                {/* One-shot diagonal light sheen on card entrance */}
                {!prefersReducedMotion && (
                  <motion.div
                    aria-hidden="true"
                    initial={{ x: '-130%', opacity: 0 }}
                    animate={{ x: '185%', opacity: [0, 0.18, 0] }}
                    transition={{ duration: 0.72, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
                    className="pointer-events-none absolute inset-y-0 left-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-amber-200/40 to-transparent"
                  />
                )}

                {/* Top animated studio hairline */}
                <motion.div
                  aria-hidden="true"
                  initial={prefersReducedMotion ? { scaleX: 1 } : { scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
                  style={{ transformOrigin: 'left' }}
                  className={`h-[3px] w-full transition-colors duration-200 ${
                    preview?.ok
                      ? 'bg-emerald-400'
                      : codeInvalid
                        ? 'bg-rose-500'
                        : 'bg-amber-400'
                  }`}
                />

                {/* Top Console Bar */}
                <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3 sm:px-6">
                  <button
                    type="button"
                    onClick={() => handleSelectStep('choose')}
                    className="group inline-flex min-h-[44px] items-center gap-1.5 px-1 text-xs font-semibold text-slate-400 hover:text-white transition-colors cursor-pointer sm:min-h-[34px] sm:px-0"
                  >
                    <ArrowLeft className="h-4 w-4 transition-transform duration-150 group-hover:-translate-x-0.5" />
                    <span>Retour</span>
                  </button>
                  <span className="font-mono text-xs tabular-nums text-slate-400">
                    Code {fullCode.length}/4
                  </span>
                </div>

                <div className="relative z-10 p-5 sm:p-6">
                  {/* Header with Studio Door Portal */}
                  <motion.div
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.22, delay: 0.04, ease: [0.16, 1, 0.3, 1] }}
                    className="flex items-center gap-3.5"
                  >
                    <motion.div
                      animate={
                        preview?.ok && !prefersReducedMotion
                          ? { scale: [1, 1.12, 1], rotate: [0, -8, 0] }
                          : { scale: 1, rotate: 0 }
                      }
                      transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                        preview?.ok
                          ? 'border-emerald-400/45 bg-emerald-400/15 text-emerald-300'
                          : 'border-amber-400/35 bg-amber-400/12 text-amber-300'
                      }`}
                    >
                      <DoorOpen className="h-5 w-5" />
                    </motion.div>

                    <div className="min-w-0">
                      <h2 className="font-display text-lg font-extrabold tracking-tight text-white sm:text-xl">
                        Rejoindre un salon
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-400">
                        Entrez le code à 4 caractères puis votre pseudo
                      </p>
                    </div>
                  </motion.div>

                  <motion.form
                    onSubmit={handleJoinSubmit}
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.24, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
                    className="mt-5 space-y-4"
                  >
                    {/* 4-Tile Interactive Quiz Code Keypad */}
                    <div className="rounded-xl border border-white/[0.08] bg-[#070A12]/80 px-3 py-3.5">
                      <div className="flex items-center justify-center gap-2 sm:gap-3">
                        {codeChars.map((ch, idx) => (
                          <React.Fragment key={idx}>
                            {idx === 2 && (
                              <span
                                aria-hidden="true"
                                className="mx-0.5 h-0.5 w-2 rounded-full bg-white/15"
                              />
                            )}
                            <motion.div
                              initial={
                                prefersReducedMotion
                                  ? false
                                  : { opacity: 0, y: 10, scale: 0.85 }
                              }
                              animate={
                                preview?.ok && !prefersReducedMotion
                                  ? { opacity: 1, y: [0, -5, 0], scale: 1 }
                                  : ch && !prefersReducedMotion
                                    ? { opacity: 1, y: 0, scale: [0.88, 1.07, 1] }
                                    : { opacity: 1, y: 0, scale: 1 }
                              }
                              transition={
                                preview?.ok
                                  ? {
                                      duration: 0.36,
                                      delay: prefersReducedMotion ? 0 : idx * 0.045,
                                      ease: [0.16, 1, 0.3, 1],
                                    }
                                  : ch
                                    ? {
                                        duration: 0.24,
                                        ease: [0.16, 1, 0.3, 1],
                                      }
                                    : {
                                        type: 'spring',
                                        stiffness: 460,
                                        damping: 20,
                                        delay: idx * 0.04,
                                      }
                              }
                              className="relative"
                            >
                              <input
                                ref={codeRefs[idx]}
                                type="text"
                                inputMode="text"
                                autoComplete="off"
                                autoCorrect="off"
                                autoCapitalize="characters"
                                spellCheck={false}
                                enterKeyHint={idx === 3 ? 'next' : undefined}
                                autoFocus={idx === 0}
                                maxLength={4}
                                value={ch}
                                onChange={(e) => handleCodeChange(idx, e.target.value)}
                                onKeyDown={(e) => handleCodeKeyDown(idx, e)}
                                aria-label={`Caractère ${idx + 1} du code`}
                                placeholder="·"
                                className={`h-13 w-12 rounded-xl border bg-[#0C101B] text-center font-mono text-2xl font-extrabold uppercase transition-colors placeholder:text-slate-600 focus:outline-none sm:h-14 sm:w-13 ${
                                  codeInvalid
                                    ? 'border-rose-500/60 text-rose-300 focus:border-rose-400'
                                    : ch
                                      ? preview?.ok
                                        ? 'border-emerald-400/65 text-emerald-300 focus:border-emerald-400'
                                        : 'border-amber-400/65 text-[#F6DE9D] focus:border-amber-400'
                                      : 'border-white/12 text-white focus:border-amber-400'
                                }`}
                              />
                              {ch && (
                                <span
                                  aria-hidden="true"
                                  className={`pointer-events-none absolute inset-x-2 bottom-0.5 h-[2px] rounded-full ${
                                    codeInvalid
                                      ? 'bg-rose-400'
                                      : preview?.ok
                                        ? 'bg-emerald-400'
                                        : 'bg-amber-400'
                                  }`}
                                />
                              )}
                            </motion.div>
                          </React.Fragment>
                        ))}
                      </div>

                      {/* Live Room Check Strip */}
                      <AnimatePresence mode="wait">
                        {fullCode.length === 4 && preview?.ok && (
                          <motion.div
                            key="join-preview-ok"
                            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -4 }}
                            transition={{ duration: 0.18 }}
                            className="mt-3 flex items-center justify-center gap-2 text-xs font-medium text-emerald-300"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            <span>
                              Salon de <strong className="text-white">{preview.hostName}</strong> ·{' '}
                              <span className="font-mono tabular-nums">{preview.playerCount}</span>{' '}
                              joueur{(preview.playerCount ?? 0) > 1 ? 's' : ''}
                            </span>
                          </motion.div>
                        )}
                        {codeInvalid && (
                          <motion.p
                            key="join-preview-err"
                            initial={
                              prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: -4 }
                            }
                            animate={
                              prefersReducedMotion
                                ? { opacity: 1 }
                                : { opacity: 1, x: [0, -4, 4, -2, 0] }
                            }
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.28 }}
                            className="mt-3 text-center text-xs font-medium text-rose-400"
                          >
                            Aucune partie active avec ce code
                          </motion.p>
                        )}
                        {fullCode.length === 4 && !preview && (
                          <motion.p
                            key="join-preview-wait"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="mt-3 text-center text-xs text-slate-400"
                          >
                            Recherche du salon...
                          </motion.p>
                        )}
                      </AnimatePresence>
                    </div>

                    {/* Nickname Field with Live Monogram & Readiness Bar */}
                    <div className="relative overflow-hidden rounded-xl border border-white/15 bg-[#070A12] transition-colors focus-within:border-amber-400">
                      <div className="relative flex items-center">
                        <motion.span
                          key={joinInitials}
                          initial={prefersReducedMotion ? false : { scale: 0.82, rotate: -6 }}
                          animate={{ scale: 1, rotate: 0 }}
                          transition={{ type: 'spring', stiffness: 440, damping: 20 }}
                          aria-hidden="true"
                          className={`pointer-events-none absolute left-2.5 flex h-8 w-8 items-center justify-center rounded-lg border font-display text-xs font-extrabold ${
                            trimmedJoinNick.length >= 2
                              ? 'border-amber-400/45 bg-amber-400/15 text-amber-300'
                              : 'border-white/10 bg-white/[0.04] text-slate-400'
                          }`}
                        >
                          {joinInitials}
                        </motion.span>
                        <input
                          ref={joinNickRef}
                          type="text"
                          autoComplete="nickname"
                          enterKeyHint="go"
                          maxLength={20}
                          value={joinNick}
                          onChange={(e) => setJoinNick(e.target.value)}
                          placeholder="Votre pseudo de joueur..."
                          className="w-full bg-transparent py-3.5 pl-13 pr-14 text-base font-medium text-white placeholder:text-slate-500 focus:outline-none"
                          required
                        />
                        <span className="pointer-events-none absolute right-3.5 font-mono text-[11px] tabular-nums text-slate-500">
                          {joinNick.length}/20
                        </span>
                      </div>
                      <div
                        aria-hidden="true"
                        style={{
                          transform: `scaleX(${joinReadinessRatio})`,
                          transformOrigin: 'left',
                        }}
                        className={`h-[2px] w-full transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                          trimmedJoinNick.length >= 2 ? 'bg-amber-400' : 'bg-amber-400/45'
                        }`}
                      />
                    </div>

                    <motion.button
                      type="submit"
                      disabled={!joinReady}
                      initial="rest"
                      whileHover={joinReady && !prefersReducedMotion ? 'hover' : undefined}
                      whileTap={joinReady && !prefersReducedMotion ? 'tap' : undefined}
                      variants={{
                        rest: { y: 0, scale: 1 },
                        hover: {
                          y: -2,
                          transition: { type: 'spring', stiffness: 420, damping: 20 },
                        },
                        tap: { y: 1, scale: 0.98 },
                      }}
                      className="launch-btn-amber group relative flex min-h-[50px] w-full items-center justify-center gap-2.5 overflow-hidden rounded-xl px-6 py-3.5 text-base font-extrabold disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
                    >
                      {joinReady && !prefersReducedMotion && (
                        <motion.span
                          aria-hidden="true"
                          variants={{
                            rest: { x: '-140%', opacity: 0 },
                            hover: {
                              x: '210%',
                              opacity: [0, 0.36, 0],
                              transition: { duration: 0.65, ease: [0.16, 1, 0.3, 1] },
                            },
                          }}
                          className="pointer-events-none absolute inset-y-0 left-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/70 to-transparent"
                        />
                      )}
                      <motion.span
                        variants={{
                          rest: { rotate: 0, scale: 1 },
                          hover: {
                            rotate: -7,
                            scale: 1.1,
                            transition: { type: 'spring', stiffness: 440, damping: 17 },
                          },
                        }}
                        className="relative z-10 inline-flex items-center"
                      >
                        <DoorOpen className="h-4 w-4" />
                      </motion.span>
                      <span className="relative z-10">
                        {loading ? 'Connexion...' : 'Entrer dans le salon'}
                      </span>
                      <motion.span
                        variants={{
                          rest: { x: 0 },
                          hover: {
                            x: 4,
                            transition: { type: 'spring', stiffness: 460, damping: 20 },
                          },
                        }}
                        className="relative z-10 inline-flex items-center"
                      >
                        <ArrowRight className="h-4 w-4" />
                      </motion.span>
                    </motion.button>
                  </motion.form>
                </div>
              </motion.div>
            );
          })()}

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
                className="inline-flex min-h-[44px] items-center gap-1.5 px-1 text-xs font-semibold text-[#ADADB8] hover:text-white transition-colors cursor-pointer sm:min-h-[36px] sm:px-0"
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
                      className="streamer-btn-secondary inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer sm:min-h-[36px] sm:px-2.5"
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
