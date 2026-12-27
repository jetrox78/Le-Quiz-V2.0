import { Lock, Megaphone, Send } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { ChatMessage } from '../shared/types.ts';

interface LobbyChatProps {
  messages: ChatMessage[];
  currentPlayerId: string;
  onSendMessage: (text: string) => void;
  streamerMode?: boolean;
  streamerChannel?: string;
  chatLocked?: boolean;
}

interface LobbyChatMessagesProps {
  messages: ChatMessage[];
  currentPlayerId: string;
  skipItemAnimation: boolean;
  streamerMode: boolean;
}

const LobbyChatMessages = React.memo(function LobbyChatMessages({
  messages,
  currentPlayerId,
  skipItemAnimation,
  streamerMode,
}: LobbyChatMessagesProps) {
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = listRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages.length, messages[messages.length - 1]?.id]);

  return (
    <div ref={listRef} className="flex-1 space-y-2.5 overflow-y-auto px-4 py-3.5 text-sm sm:px-5">
      {messages.length === 0 && (
        <p className="py-10 text-center text-xs text-slate-500">
          {streamerMode
            ? 'Les messages de votre chat Twitch apparaîtront ici en direct.'
            : 'Dites bonjour en attendant le lancement !'}
        </p>
      )}

      {messages.map((msg) => {
        if (msg.isAdmin) {
          return (
            <motion.div
              key={msg.id}
              initial={skipItemAnimation ? false : { opacity: 0, y: 8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ type: 'spring', stiffness: 420, damping: 28 }}
              className="relative overflow-hidden rounded-xl border border-amber-400/50 bg-[#1B1710] px-3 py-2.5 shadow-[0_8px_24px_rgba(245,158,11,0.12)]"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 w-1 bg-amber-400"
              />
              <div className="flex items-start gap-2 pl-1">
                <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-amber-400 text-[#090D16]">
                  <Megaphone className="h-3 w-3" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="mb-0.5 flex items-center gap-1.5">
                    <span className="font-mono text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                      Système
                    </span>
                    <span className="text-[10px] text-amber-200/60">· Annonce</span>
                  </div>
                  <p className="break-words text-[13px] font-semibold leading-snug text-white">
                    {msg.text}
                  </p>
                </div>
              </div>
            </motion.div>
          );
        }

        if (msg.system) {
          if (skipItemAnimation) {
            return (
              <div key={msg.id} className="text-xs italic text-[#ADADB8]/80">
                {msg.text}
              </div>
            );
          }
          return (
            <motion.div
              key={msg.id}
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="text-xs italic text-[#ADADB8]/80"
            >
              {msg.text}
            </motion.div>
          );
        }

        const isMe = msg.playerId === currentPlayerId;
        const content = (
          <>
            {msg.fromTwitch && (
              <span className="mr-1.5 inline-block rounded bg-[#9146FF]/20 px-1.5 py-0.5 align-middle font-mono text-[9px] font-bold uppercase tracking-wider text-[#C4B5FD]">
                Twitch
              </span>
            )}
            <span
              className={`font-semibold ${
                msg.isHost
                  ? 'text-amber-400'
                  : msg.fromTwitch
                    ? 'text-[#A970FF]'
                    : isMe
                      ? 'text-sky-400'
                      : 'text-[#EFEFF1]'
              }`}
            >
              {msg.nickname}
              {msg.isHost ? ' (Hôte)' : ''}
            </span>
            <span className="text-slate-500"> : </span>
            <span className="text-[#DADAE2]">{msg.text}</span>
          </>
        );

        if (skipItemAnimation) {
          return (
            <div key={msg.id} className="leading-snug break-words">
              {content}
            </div>
          );
        }

        return (
          <motion.div
            key={msg.id}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="leading-snug break-words"
          >
            {content}
          </motion.div>
        );
      })}
    </div>
  );
});

export const LobbyChat = React.memo(function LobbyChat({
  messages,
  currentPlayerId,
  onSendMessage,
  streamerMode = false,
  streamerChannel,
  chatLocked = false,
}: LobbyChatProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [draft, setDraft] = useState('');

  const nonSystemCount = useMemo(
    () => messages.reduce((acc, m) => (m.system ? acc : acc + 1), 0),
    [messages],
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    onSendMessage(trimmed);
    setDraft('');
  };

  const skipItemAnimation = prefersReducedMotion || streamerMode || messages.length > 25;

  return (
    <div
      className={`${
        streamerMode ? 'streamer-surface h-[min(420px,54vh)] min-h-[310px] lg:h-[420px]' : 'arcade-surface h-[min(440px,54vh)] min-h-[320px] lg:h-[440px]'
      } flex flex-col overflow-hidden rounded-2xl`}
    >
      <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-4 py-3.5 sm:px-5 sm:py-4">
        <div className="min-w-0">
          <h3 className="truncate font-display text-base font-bold text-[#EFEFF1]">
            {streamerMode
              ? `Chat Twitch${streamerChannel ? ` · #${streamerChannel}` : ''}`
              : 'Chat du salon'}
          </h3>
        </div>
        <span className="shrink-0 font-mono text-xs font-medium tabular-nums text-[#ADADB8]">
          {nonSystemCount} msg
        </span>
      </div>

      <LobbyChatMessages
        messages={messages}
        currentPlayerId={currentPlayerId}
        skipItemAnimation={skipItemAnimation}
        streamerMode={streamerMode}
      />

      {chatLocked && (
        <div className="flex items-center gap-2 border-t border-amber-400/25 bg-amber-400/10 px-4 py-2 text-xs font-medium text-amber-200">
          <Lock className="h-3.5 w-3.5 shrink-0 text-amber-400" />
          <span>Chat temporairement verrouillé par un administrateur.</span>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className={`flex items-center gap-2 border-t px-3.5 py-3 sm:px-4 ${
          streamerMode ? 'border-[#9146FF]/22 bg-[#0F0D18]/45' : 'border-white/[0.08] bg-[#0B0F1A]/65'
        }`}
      >
        <input
          type="text"
          enterKeyHint="send"
          maxLength={280}
          disabled={chatLocked}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={
            chatLocked
              ? 'Chat verrouillé…'
              : streamerMode
                ? 'Note locale dans le salon...'
                : 'Écrire un message...'
          }
          className={`min-w-0 flex-1 rounded-lg border px-3 py-2 text-base text-white placeholder:text-slate-500 transition-colors focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm ${
            streamerMode
              ? 'border-[#9146FF]/28 bg-[#0F0D18] focus:border-[#A970FF]'
              : 'border-white/10 bg-[#090D16] focus:border-amber-400/70'
          }`}
        />
        <motion.button
          type="submit"
          disabled={chatLocked || !draft.trim()}
          whileHover={draft.trim() && !chatLocked && !prefersReducedMotion ? { scale: 1.04 } : undefined}
          whileTap={draft.trim() && !chatLocked && !prefersReducedMotion ? { scale: 0.92 } : undefined}
          transition={{ duration: 0.12 }}
          aria-label="Envoyer le message"
          className={`group inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg transition-colors disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer sm:h-9 sm:w-9 ${
            streamerMode
              ? 'bg-[#9146FF] text-white hover:bg-[#772CE8]'
              : 'bg-amber-400 text-[#090D16] hover:bg-amber-300'
          }`}
        >
          <Send className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </motion.button>
      </form>
    </div>
  );
});
