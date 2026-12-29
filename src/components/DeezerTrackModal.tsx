import {
  Check,
  Disc3,
  Loader2,
  Music2,
  Pause,
  Play,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AnswerMode,
  DeezerTrackDto,
  QuestionDifficulty,
  QuizQuestion,
} from '../shared/types.ts';

type GuessTarget = 'title' | 'artist' | 'both';

interface DeezerTrackModalProps {
  open: boolean;
  onClose: () => void;
  streamerMode?: boolean;
  onAddQuestion: (
    question: Omit<QuizQuestion, 'id'>,
  ) => Promise<{ ok: boolean; error?: string }>;
  existingMediaUrls?: Set<string>;
}

const PRESET_CHIPS: { id: string; label: string; q?: string; genre?: string }[] = [
  { id: 'chart', label: 'Top du moment', genre: '0' },
  { id: 'pop', label: 'Pop Hits', q: 'pop hits' },
  { id: 'rapfr', label: 'Rap FR', q: 'rap francais' },
  { id: 'rock', label: 'Rock', q: 'rock classics' },
  { id: 'electro', label: 'Électro', q: 'electro dance' },
  { id: '80s', label: 'Années 80/90', q: 'annees 80 hits' },
  { id: 'cinema', label: 'Cinéma / OST', q: 'soundtrack film' },
  { id: 'gaming', label: 'Jeux vidéo', q: 'video game soundtrack' },
];

const FALLBACK_TITLES = [
  'Bohemian Rhapsody',
  'Billie Jean',
  'Shape of You',
  'Blinding Lights',
  'Rolling in the Deep',
  'Smells Like Teen Spirit',
  'Hotel California',
  'Take On Me',
];

const FALLBACK_ARTISTS = [
  'Daft Punk',
  'The Weeknd',
  'Queen',
  'Stromae',
  'Dua Lipa',
  'Coldplay',
  'Indochine',
  'Michael Jackson',
];

function cleanTrackTitle(raw: string): string {
  return (
    raw
      .replace(
        /\s*\(\s*(?:feat\.?|ft\.?|featuring|with|radio edit|remaster(?:ed)?|single version|album version|live|deluxe|bonus track)(?=$|[\s\),;:\-–—])[^)]*\)/gi,
        '',
      )
      .replace(
        /\s*[-–—]\s*(?:remaster(?:ed)?|radio edit|single version|live)(?=$|[\s,;:\-–—\(\[]).*$/gi,
        '',
      )
      .trim() || raw.trim()
  );
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildQuestionFromDeezerTrack(
  track: DeezerTrackDto,
  allTracks: DeezerTrackDto[],
  guessTarget: GuessTarget,
  answerMode: AnswerMode,
  difficulty: QuestionDifficulty,
): Omit<QuizQuestion, 'id'> {
  const cleanTitle = cleanTrackTitle(track.titleShort || track.title);
  const artist = track.artist.trim();

  const prompt =
    guessTarget === 'artist'
      ? 'Quel artiste ou groupe interprète cet extrait musical ?'
      : guessTarget === 'both'
        ? 'Retrouvez le titre ou l’artiste de cet extrait musical :'
        : 'Quel est le titre de ce morceau ?';

  const explanation = `Extrait Deezer · ${track.title} — ${artist}${track.album ? ` (${track.album})` : ''}`;
  const explanationMediaUrl = track.coverMedium || track.coverBig || track.coverSmall || undefined;

  if (answerMode === 'qcm') {
    const correctLabel =
      guessTarget === 'artist'
        ? artist
        : guessTarget === 'title'
          ? cleanTitle
          : `${artist} — ${cleanTitle}`;

    const candidatePool = allTracks
      .filter((t) => t.id !== track.id)
      .map((t) => {
        const tClean = cleanTrackTitle(t.titleShort || t.title);
        return guessTarget === 'artist'
          ? t.artist.trim()
          : guessTarget === 'title'
            ? tClean
            : `${t.artist.trim()} — ${tClean}`;
      })
      .filter((label) => label && label.toLowerCase() !== correctLabel.toLowerCase());

    const uniqueDistractors: string[] = [];
    const seen = new Set<string>([correctLabel.toLowerCase()]);
    for (const cand of shuffleArray(candidatePool)) {
      const key = cand.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        uniqueDistractors.push(cand);
      }
      if (uniqueDistractors.length >= 3) break;
    }

    const fallbackPool =
      guessTarget === 'artist'
        ? FALLBACK_ARTISTS
        : guessTarget === 'title'
          ? FALLBACK_TITLES
          : FALLBACK_ARTISTS.map((a, idx) => `${a} — ${FALLBACK_TITLES[idx] ?? 'Classic Hit'}`);

    for (const fb of fallbackPool) {
      if (uniqueDistractors.length >= 3) break;
      if (!seen.has(fb.toLowerCase())) {
        seen.add(fb.toLowerCase());
        uniqueDistractors.push(fb);
      }
    }

    const options = shuffleArray([correctLabel, ...uniqueDistractors.slice(0, 3)]);
    const correctIndex = Math.max(0, options.indexOf(correctLabel));

    return {
      theme: 'Divertissement',
      category: 'Blindtest V2 (Bêta)',
      difficulty,
      prompt,
      answerMode: 'qcm',
      mediaType: 'audio',
      mediaUrl: track.previewUrl,
      options,
      correctIndex,
      correctAnswerDisplay: correctLabel,
      explanation,
      explanationMediaType: explanationMediaUrl ? 'image' : 'none',
      explanationMediaUrl,
    };
  }

  // Free answer mode
  const acceptedSet = new Set<string>();
  let correctAnswerDisplay = cleanTitle;

  if (guessTarget === 'artist') {
    correctAnswerDisplay = artist;
    acceptedSet.add(artist);
  } else if (guessTarget === 'title') {
    correctAnswerDisplay = cleanTitle;
    acceptedSet.add(cleanTitle);
    if (track.titleShort && track.titleShort !== cleanTitle) acceptedSet.add(track.titleShort);
    if (track.title && track.title !== cleanTitle) acceptedSet.add(track.title);
  } else {
    correctAnswerDisplay = `${artist} — ${cleanTitle}`;
    acceptedSet.add(cleanTitle);
    acceptedSet.add(artist);
    acceptedSet.add(`${artist} - ${cleanTitle}`);
    acceptedSet.add(`${cleanTitle} ${artist}`);
  }

  return {
    theme: 'Divertissement',
    category: 'Blindtest V2 (Bêta)',
    difficulty,
    prompt,
    answerMode: 'free',
    mediaType: 'audio',
    mediaUrl: track.previewUrl,
    acceptedAnswers: Array.from(acceptedSet),
    correctAnswerDisplay,
    explanation,
    explanationMediaType: explanationMediaUrl ? 'image' : 'none',
    explanationMediaUrl,
  };
}

export function DeezerTrackModal({
  open,
  onClose,
  streamerMode = false,
  onAddQuestion,
  existingMediaUrls,
}: DeezerTrackModalProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  const [query, setQuery] = useState('');
  const [activePreset, setActivePreset] = useState<string>('chart');
  const [tracks, setTracks] = useState<DeezerTrackDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [guessTarget, setGuessTarget] = useState<GuessTarget>('title');
  const [answerMode, setAnswerMode] = useState<AnswerMode>('free');
  const [difficulty, setDifficulty] = useState<QuestionDifficulty>('moyen');

  const [playingTrackId, setPlayingTrackId] = useState<number | null>(null);
  const [addingIds, setAddingIds] = useState<Record<number, boolean>>({});
  const [addedIds, setAddedIds] = useState<Record<number, boolean>>({});
  const [actionError, setActionError] = useState<string | null>(null);
  const [addedTotal, setAddedTotal] = useState(0);

  const stopPreview = useCallback(() => {
    const el = previewAudioRef.current;
    if (el) {
      el.pause();
      el.currentTime = 0;
    }
    setPlayingTrackId(null);
  }, []);

  const fetchTracks = useCallback(async (opts: { q?: string; genre?: string }) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set('limit', '24');
      if (opts.q?.trim()) params.set('q', opts.q.trim());
      else if (opts.genre) params.set('genre', opts.genre);

      const res = await fetch(`/api/deezer/search?${params.toString()}`);
      const data = (await res.json()) as { tracks?: DeezerTrackDto[]; error?: string };
      if (!res.ok) {
        setError(data.error || 'Erreur lors de la recherche Deezer.');
        setTracks([]);
        return;
      }
      setTracks(Array.isArray(data.tracks) ? data.tracks : []);
    } catch {
      setError('Impossible de joindre le serveur Deezer.');
      setTracks([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) {
      stopPreview();
      return;
    }
    setAddedTotal(0);
    setActionError(null);
    void fetchTracks({ genre: '0' });
  }, [open, fetchTracks, stopPreview]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    return () => {
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current = null;
      }
    };
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    stopPreview();
    setActivePreset('');
    void fetchTracks({ q: query });
  };

  const handlePresetClick = (chip: (typeof PRESET_CHIPS)[number]) => {
    stopPreview();
    setActivePreset(chip.id);
    setQuery(chip.q ?? '');
    void fetchTracks({ q: chip.q, genre: chip.genre });
  };

  const togglePreviewTrack = (track: DeezerTrackDto) => {
    let el = previewAudioRef.current;
    if (!el) {
      el = new Audio();
      el.volume = 0.7;
      el.addEventListener('ended', () => setPlayingTrackId(null));
      el.addEventListener('pause', () => {
        if (el && el.ended) setPlayingTrackId(null);
      });
      previewAudioRef.current = el;
    }

    if (playingTrackId === track.id && !el.paused) {
      el.pause();
      setPlayingTrackId(null);
      return;
    }

    el.src = track.previewUrl;
    el.currentTime = 0;
    setPlayingTrackId(track.id);
    el.play().catch(() => {
      setPlayingTrackId(null);
    });
  };

  const handleAddTrack = async (track: DeezerTrackDto) => {
    if (addingIds[track.id]) return;
    setActionError(null);
    setAddingIds((prev) => ({ ...prev, [track.id]: true }));
    try {
      const payload = buildQuestionFromDeezerTrack(
        track,
        tracks,
        guessTarget,
        answerMode,
        difficulty,
      );
      const res = await onAddQuestion(payload);
      if (!res.ok) {
        setActionError(res.error || 'Impossible d’ajouter cet extrait.');
        return;
      }
      setAddedIds((prev) => ({ ...prev, [track.id]: true }));
      setAddedTotal((n) => n + 1);
    } finally {
      setAddingIds((prev) => ({ ...prev, [track.id]: false }));
    }
  };

  if (!open) return null;

  return (
    <AnimatePresence>
      <motion.div
        key="deezer-modal-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18 }}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-3 sm:bg-black/75 sm:backdrop-blur-sm sm:p-5"
        onClick={onClose}
      >
        <motion.div
          key="deezer-modal-panel"
          initial={prefersReducedMotion ? false : { opacity: 0, y: 14, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0, y: 10, scale: 0.98 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          onClick={(e) => e.stopPropagation()}
          className={`relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border shadow-2xl ${
            streamerMode
              ? 'border-[#9146FF]/40 bg-[#120E1E]'
              : 'border-white/12 bg-[#0B101B]'
          }`}
        >
          {/* Modal Header */}
          <div className="flex items-start justify-between gap-3 border-b border-white/10 px-4 py-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                  streamerMode
                    ? 'border-[#9146FF]/45 bg-[#9146FF]/18 text-[#C49BFF]'
                    : 'border-sky-400/35 bg-sky-400/12 text-sky-300'
                }`}
              >
                <Disc3 className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-base font-extrabold text-white sm:text-lg">
                    Studio Deezer · Blindtest V2
                  </h2>
                  <span className="rounded-md border border-sky-400/40 bg-sky-400/15 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-sky-300">
                    Bêta
                  </span>
                  {addedTotal > 0 && (
                    <span className="rounded-md border border-emerald-400/40 bg-emerald-400/15 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-300">
                      +{addedTotal} ajoutée{addedTotal > 1 ? 's' : ''}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-slate-400">
                  Recherchez n’importe quel morceau sur Deezer, écoutez l’extrait et ajoutez-le en 1 clic.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-slate-300 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Search & Config Controls */}
          <div className="space-y-3 border-b border-white/10 bg-white/[0.02] px-4 py-3.5 sm:px-6">
            <form onSubmit={handleSearchSubmit} className="flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Titre, artiste, film, animé... (ex : Daft Punk, Indochine, Naruto)"
                  className="min-h-[44px] w-full rounded-xl border border-white/12 bg-[#070A12] pl-10 pr-3.5 py-2 text-base text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none sm:min-h-[42px] sm:text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  streamerMode
                    ? 'bg-[#9146FF] text-white hover:bg-[#772CE8]'
                    : 'bg-sky-400 text-slate-950 hover:bg-sky-300'
                }`}
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                <span>Rechercher</span>
              </button>
            </form>

            {/* Quick Presets */}
            <div className="flex flex-wrap gap-1.5">
              {PRESET_CHIPS.map((chip) => {
                const active = activePreset === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => handlePresetClick(chip)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? streamerMode
                          ? 'border-[#9146FF]/60 bg-[#9146FF]/20 text-[#E9D5FF]'
                          : 'border-sky-400/50 bg-sky-400/15 text-sky-200'
                        : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>

            {/* Question Generation Options */}
            <div className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-3">
              <div>
                <span className="block text-[11px] font-semibold text-slate-400">
                  Ce qu’il faut deviner
                </span>
                <div className="mt-1 grid grid-cols-3 gap-1 rounded-lg border border-white/10 bg-[#070A12] p-0.5">
                  {(
                    [
                      { id: 'title', label: 'Titre' },
                      { id: 'artist', label: 'Artiste' },
                      { id: 'both', label: 'Les 2' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setGuessTarget(item.id)}
                      className={`rounded-md py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                        guessTarget === item.id
                          ? 'bg-amber-400 text-slate-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-[11px] font-semibold text-slate-400">
                  Mode de réponse
                </span>
                <div className="mt-1 grid grid-cols-2 gap-1 rounded-lg border border-white/10 bg-[#070A12] p-0.5">
                  {(
                    [
                      { id: 'free', label: 'Réponse libre' },
                      { id: 'qcm', label: 'QCM (4 choix)' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setAnswerMode(item.id)}
                      className={`rounded-md py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                        answerMode === item.id
                          ? 'bg-sky-400 text-slate-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-[11px] font-semibold text-slate-400">
                  Difficulté
                </span>
                <div className="mt-1 grid grid-cols-3 gap-1 rounded-lg border border-white/10 bg-[#070A12] p-0.5">
                  {(
                    [
                      { id: 'facile', label: 'Facile' },
                      { id: 'moyen', label: 'Moyen' },
                      { id: 'difficile', label: 'Difficile' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setDifficulty(item.id)}
                      className={`rounded-md py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                        difficulty === item.id
                          ? 'bg-white/20 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {actionError && (
              <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                {actionError}
              </div>
            )}
          </div>

          {/* Tracks Results List */}
          <div className="flex-1 overflow-y-auto px-4 py-3 sm:px-6">
            {loading ? (
              <div className="flex flex-col items-center justify-center gap-2 py-14 text-slate-400">
                <Loader2 className="h-6 w-6 animate-spin text-sky-400" />
                <span className="text-xs font-medium">Recherche sur Deezer...</span>
              </div>
            ) : error ? (
              <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-6 text-center text-sm text-rose-300">
                {error}
              </div>
            ) : tracks.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 py-14 text-center text-slate-400">
                <Music2 className="h-7 w-7 text-slate-500" />
                <p className="text-sm font-semibold text-slate-200">Aucun extrait trouvé</p>
                <p className="text-xs text-slate-400">
                  Essayez un autre mot-clé (artiste, titre de chanson, bande originale).
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-white/[0.06]">
                {tracks.map((track) => {
                  const isPlaying = playingTrackId === track.id;
                  const isAdding = Boolean(addingIds[track.id]);
                  const isAlreadyInRoom = Boolean(
                    addedIds[track.id] || existingMediaUrls?.has(track.previewUrl),
                  );

                  return (
                    <li
                      key={track.id}
                      className="flex items-center justify-between gap-3 py-2.5 first:pt-1 last:pb-1"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        {/* Cover + Play Preview Toggle */}
                        <button
                          type="button"
                          onClick={() => togglePreviewTrack(track)}
                          aria-label={
                            isPlaying
                              ? `Mettre en pause ${track.title}`
                              : `Écouter un extrait de ${track.title}`
                          }
                          className="group relative h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-white/12 bg-slate-900 cursor-pointer"
                        >
                          {track.coverSmall || track.coverMedium ? (
                            <img
                              src={track.coverSmall || track.coverMedium}
                              alt={track.album}
                              referrerPolicy="no-referrer"
                              className={`h-full w-full object-cover transition-transform duration-300 ${
                                isPlaying ? 'scale-105 brightness-75' : 'group-hover:scale-105 group-hover:brightness-75'
                              }`}
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-slate-500">
                              <Disc3 className="h-5 w-5" />
                            </div>
                          )}

                          <span
                            className={`absolute inset-0 flex items-center justify-center transition-opacity ${
                              isPlaying
                                ? 'bg-black/35 opacity-100'
                                : 'bg-black/45 opacity-0 group-hover:opacity-100'
                            }`}
                          >
                            {isPlaying ? (
                              <Pause className="h-4 w-4 fill-white text-white" />
                            ) : (
                              <Play className="ml-0.5 h-4 w-4 fill-white text-white" />
                            )}
                          </span>
                        </button>

                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-white">
                            {track.titleShort || track.title}
                          </p>
                          <p className="truncate text-xs text-slate-400">
                            <span className="font-medium text-slate-300">{track.artist}</span>
                            {track.album && (
                              <>
                                <span aria-hidden="true" className="mx-1.5 text-slate-600">·</span>
                                <span>{track.album}</span>
                              </>
                            )}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <span className="hidden font-mono text-[11px] tabular-nums text-slate-500 sm:inline">
                          0:30
                        </span>
                        <button
                          type="button"
                          disabled={isAdding || isAlreadyInRoom}
                          onClick={() => void handleAddTrack(track)}
                          className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                            isAlreadyInRoom
                              ? 'border border-emerald-400/35 bg-emerald-500/15 text-emerald-300 cursor-default'
                              : streamerMode
                                ? 'bg-[#9146FF] text-white hover:bg-[#772CE8] cursor-pointer'
                                : 'bg-amber-400 text-slate-950 hover:bg-amber-300 cursor-pointer'
                          } disabled:opacity-75`}
                        >
                          {isAdding ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : isAlreadyInRoom ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : (
                            <Plus className="h-3.5 w-3.5" />
                          )}
                          <span>{isAlreadyInRoom ? 'Ajouté' : 'Ajouter'}</span>
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Modal Footer */}
          <div className="flex items-center justify-between gap-3 border-t border-white/10 bg-[#070A12]/60 px-4 py-3 sm:px-6">
            <p className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
              <Sparkles className="h-3.5 w-3.5 text-sky-400" />
              <span>Extraits audio 30s fournis via l’API publique Deezer</span>
            </p>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              Terminer
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
