import {
  Disc3,
  Film,
  ImageOff,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Volume1,
  Volume2,
  VolumeX,
  ZoomIn,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import React, { useEffect, useRef, useState } from 'react';
import { normalizeMediaUrl } from '../shared/mediaUrl.ts';
import type { MediaType } from '../shared/types.ts';
import { getPersistentMediaAudio } from '../utils/mediaAudioUnlock.ts';
import { isLowPowerDevice } from '../utils/perfMode.ts';
import { ImageZoomLightbox } from './ImageZoomLightbox.tsx';
import { TalkingHeadAvatar } from './TalkingHeadAvatar.tsx';

interface QuestionMediaProps {
  questionId: string;
  mediaType: MediaType;
  mediaUrl?: string;
  streamerMode?: boolean;
  paused?: boolean;
  variant?: 'question' | 'reveal';
  compact?: boolean;
  presentation?: 'default' | 'speech-bubble';
}

const VOLUME_STORAGE_KEY = 'lequiz-audio-volume';
const MUTED_STORAGE_KEY = 'lequiz-audio-muted';
const BAR_COUNT = 52;

function getInitialVolume(): number {
  try {
    const raw = localStorage.getItem(VOLUME_STORAGE_KEY);
    if (raw !== null) {
      const parsed = Number(raw);
      if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 1) return parsed;
    }
  } catch {
    // ignore storage failures
  }
  return 0.85;
}

function getInitialMuted(): boolean {
  try {
    return localStorage.getItem(MUTED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function getYouTubeEmbedUrl(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtu.be')) {
      const id = u.pathname.replace('/', '');
      return id ? `https://www.youtube.com/embed/${id}?autoplay=1` : null;
    }
    if (u.hostname.includes('youtube.com')) {
      const id = u.searchParams.get('v');
      return id ? `https://www.youtube.com/embed/${id}?autoplay=1` : null;
    }
  } catch {
    // not a valid URL
  }
  return null;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const QuestionMedia = React.memo(function QuestionMedia({
  questionId,
  mediaType,
  mediaUrl: rawMediaUrl,
  streamerMode = false,
  paused = false,
  variant = 'question',
  compact = false,
  presentation = 'default',
}: QuestionMediaProps) {
  const mediaUrl = normalizeMediaUrl(rawMediaUrl);
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [isMobilePerf] = useState(() => isLowPowerDevice());
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const smoothedBarsRef = useRef<Float32Array>(new Float32Array(BAR_COUNT));
  const peakBarsRef = useRef<Float32Array>(new Float32Array(BAR_COUNT));
  const hoverRatioRef = useRef<number | null>(null);
  const draggingCanvasRef = useRef(false);

  const [imgError, setImgError] = useState(false);
  const [imgZoomOpen, setImgZoomOpen] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [audioError, setAudioError] = useState(false);
  const [audioLoading, setAudioLoading] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [seekingTime, setSeekingTime] = useState<number | null>(null);
  const [hoverInfo, setHoverInfo] = useState<{ pct: number; timeSec: number } | null>(null);
  const [replaySpinTick, setReplaySpinTick] = useState(0);
  const [volume, setVolume] = useState<number>(getInitialVolume);
  const [muted, setMuted] = useState<boolean>(getInitialMuted);

  const volumeRef = useRef(volume);
  volumeRef.current = volume;
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const seekingTimeRef = useRef<number | null>(seekingTime);
  seekingTimeRef.current = seekingTime;
  const currentTimeRef = useRef(currentTime);
  const durationRef = useRef(duration);
  durationRef.current = duration;
  const lastDisplayedSecRef = useRef(-1);
  const canvasSizeRef = useRef<{ width: number; height: number }>({ width: 0, height: 0 });
  const drawFrameOnceRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.volume = muted ? 0 : volume;
    el.muted = muted;
  }, [volume, muted, mediaType]);

  useEffect(() => {
    if (!paused) return;
    if (audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
    }
    if (videoRef.current && !videoRef.current.paused) {
      videoRef.current.pause();
    }
  }, [paused]);

  useEffect(() => {
    setImgError(false);
    setImgZoomOpen(false);
    setVideoError(false);
    setAudioError(false);
    setAudioLoading(mediaType === 'audio');
    setPlaying(false);
    setAudioBlocked(false);
    setCurrentTime(0);
    setDuration(0);
    currentTimeRef.current = 0;
    durationRef.current = 0;
    lastDisplayedSecRef.current = -1;
    setSeekingTime(null);
    setHoverInfo(null);
    hoverRatioRef.current = null;
    smoothedBarsRef.current.fill(0.08);
    peakBarsRef.current.fill(0.1);

    if (mediaType !== 'audio' || !mediaUrl) return;

    const el = getPersistentMediaAudio(variant);
    audioRef.current = el;
    el.dataset.active = '1';

    let disposed = false;
    let activeSrc = mediaUrl;
    let retriedFresh = false;

    const onLoadStart = () => {
      if (!disposed) setAudioLoading(true);
    };
    const onCanPlay = () => {
      if (!disposed) setAudioLoading(false);
    };
    const onWaiting = () => {
      if (!disposed) setAudioLoading(true);
    };
    const onPlaying = () => {
      if (disposed) return;
      el.dataset.unlocked = '1';
      setPlaying(true);
      setAudioBlocked(false);
      setAudioLoading(false);
      setAudioError(false);
    };
    const onPlay = () => {
      if (disposed) return;
      el.dataset.unlocked = '1';
      setPlaying(true);
      setAudioBlocked(false);
      setAudioLoading(false);
    };
    const onTimeUpdate = () => {
      if (!disposed && seekingTimeRef.current === null) {
        currentTimeRef.current = el.currentTime;
        const wholeSec = Math.floor(el.currentTime);
        if (wholeSec !== lastDisplayedSecRef.current) {
          lastDisplayedSecRef.current = wholeSec;
          setCurrentTime(el.currentTime);
        }
      }
    };
    const onLoadedMetadata = () => {
      if (disposed) return;
      if (Number.isFinite(el.duration) && el.duration > 0) {
        durationRef.current = el.duration;
        setDuration(el.duration);
      }
      setAudioLoading(false);
    };
    const onDurationChange = () => {
      if (!disposed && Number.isFinite(el.duration) && el.duration > 0) {
        durationRef.current = el.duration;
        setDuration(el.duration);
      }
    };
    const onPause = () => {
      if (!disposed) setPlaying(false);
    };
    const onEnded = () => {
      if (!disposed) setPlaying(false);
    };
    let languageRetries = 0;

    const onError = () => {
      if (disposed) return;
      if (
        !retriedFresh &&
        activeSrc.startsWith('/api/deezer/preview/') &&
        !activeSrc.includes('fresh=1')
      ) {
        retriedFresh = true;
        activeSrc = `${activeSrc}${activeSrc.includes('?') ? '&' : '?'}fresh=1`;
        setAudioLoading(true);
        el.src = activeSrc;
        el.load();
        if (!pausedRef.current) {
          const retryPlay = el.play();
          if (retryPlay && typeof retryPlay.catch === 'function') {
            retryPlay.catch((err: unknown) => {
              if (disposed) return;
              if (err instanceof DOMException && err.name === 'AbortError') return;
              setPlaying(false);
              setAudioBlocked(true);
              setAudioLoading(false);
            });
          }
        }
        return;
      }
      if (activeSrc.startsWith('/api/media/language/') && languageRetries < 2) {
        languageRetries += 1;
        const delayMs = 600 * languageRetries;
        setAudioLoading(true);
        window.setTimeout(() => {
          if (disposed) return;
          const sep = mediaUrl.includes('?') ? '&' : '?';
          el.src = `${mediaUrl}${sep}retry=${languageRetries}`;
          el.load();
          if (!pausedRef.current) {
            el.play()
              .then(() => {
                if (disposed) return;
                el.dataset.unlocked = '1';
                setPlaying(true);
                setAudioBlocked(false);
                setAudioLoading(false);
                setAudioError(false);
              })
              .catch(() => {
                if (!disposed) {
                  setPlaying(false);
                  setAudioBlocked(true);
                  setAudioLoading(false);
                }
              });
          }
        }, delayMs);
        return;
      }
      setPlaying(false);
      setAudioLoading(false);
      setAudioError(true);
    };

    el.addEventListener('loadstart', onLoadStart);
    el.addEventListener('canplay', onCanPlay);
    el.addEventListener('waiting', onWaiting);
    el.addEventListener('playing', onPlaying);
    el.addEventListener('play', onPlay);
    el.addEventListener('timeupdate', onTimeUpdate);
    el.addEventListener('loadedmetadata', onLoadedMetadata);
    el.addEventListener('durationchange', onDurationChange);
    el.addEventListener('pause', onPause);
    el.addEventListener('ended', onEnded);
    el.addEventListener('error', onError);

    el.pause();
    el.muted = mutedRef.current;
    el.volume = mutedRef.current ? 0 : volumeRef.current;
    el.src = activeSrc;
    el.load();

    if (!pausedRef.current) {
      try {
        const playPromise = el.play();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise
            .then(() => {
              if (disposed) return;
              el.dataset.unlocked = '1';
              setPlaying(true);
              setAudioBlocked(false);
              setAudioLoading(false);
            })
            .catch((err: unknown) => {
              if (disposed) return;
              if (err instanceof DOMException && err.name === 'AbortError') return;
              setPlaying(false);
              setAudioBlocked(true);
              setAudioLoading(false);
            });
        }
      } catch {
        if (!disposed) {
          setPlaying(false);
          setAudioBlocked(true);
          setAudioLoading(false);
        }
      }
    }

    return () => {
      disposed = true;
      el.removeEventListener('loadstart', onLoadStart);
      el.removeEventListener('canplay', onCanPlay);
      el.removeEventListener('waiting', onWaiting);
      el.removeEventListener('playing', onPlaying);
      el.removeEventListener('play', onPlay);
      el.removeEventListener('timeupdate', onTimeUpdate);
      el.removeEventListener('loadedmetadata', onLoadedMetadata);
      el.removeEventListener('durationchange', onDurationChange);
      el.removeEventListener('pause', onPause);
      el.removeEventListener('ended', onEnded);
      el.removeEventListener('error', onError);
      el.pause();
      delete el.dataset.active;
      el.removeAttribute('src');
      el.load();
      if (audioRef.current === el) {
        audioRef.current = null;
      }
    };
  }, [questionId, mediaType, mediaUrl, variant]);

  useEffect(() => {
    if (mediaType !== 'audio' || !audioBlocked || paused || playing || audioError) return;
    const tryResumeOnGesture = () => {
      const el = audioRef.current;
      if (!el || pausedRef.current) return;
      el.muted = mutedRef.current;
      el.volume = mutedRef.current ? 0 : volumeRef.current;
      const playPromise = el.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            el.dataset.unlocked = '1';
            setPlaying(true);
            setAudioBlocked(false);
            setAudioLoading(false);
          })
          .catch(() => {});
      }
    };
    window.addEventListener('touchend', tryResumeOnGesture, { passive: true });
    window.addEventListener('click', tryResumeOnGesture, { passive: true });
    window.addEventListener('keydown', tryResumeOnGesture);
    return () => {
      window.removeEventListener('touchend', tryResumeOnGesture);
      window.removeEventListener('click', tryResumeOnGesture);
      window.removeEventListener('keydown', tryResumeOnGesture);
    };
  }, [mediaType, audioBlocked, paused, playing, audioError]);

  // High-DPI mirrored spectrum + peak caps (runs only while playing/loading; throttled on mobile)
  useEffect(() => {
    if (mediaType !== 'audio') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx2d = canvas.getContext('2d');
    if (!ctx2d) return;

    let rafId = 0;
    let lastDrawTs = 0;
    let settleFramesLeft = !playing && !audioLoading ? 14 : 0;
    const shouldAnimate = (playing || audioLoading) && !prefersReducedMotion;
    const minFrameMs = isMobilePerf ? 42 : 16;

    const measureCanvas = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        canvasSizeRef.current = { width: rect.width, height: rect.height };
      }
    };
    measureCanvas();

    const drawFrame = (ts: number) => {
      if (shouldAnimate && document.hidden) return;
      if (shouldAnimate && lastDrawTs > 0 && ts - lastDrawTs < minFrameMs) {
        rafId = requestAnimationFrame(drawFrame);
        return;
      }
      lastDrawTs = ts;

      if (canvasSizeRef.current.width <= 0 || canvasSizeRef.current.height <= 0) {
        measureCanvas();
      }
      const cachedSize = canvasSizeRef.current;
      const dpr = Math.min(window.devicePixelRatio || 1, isMobilePerf ? 1 : 2);
      const targetW = Math.max(220, Math.round(cachedSize.width * dpr));
      const targetH = Math.max(44, Math.round(cachedSize.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const w = canvas.width;
      const h = canvas.height;
      ctx2d.clearRect(0, 0, w, h);

      const liveDuration = durationRef.current;
      const effectiveDuration = liveDuration > 0 ? liveDuration : 1;
      const liveAudioTime =
        playing && audioRef.current && Number.isFinite(audioRef.current.currentTime)
          ? audioRef.current.currentTime
          : currentTimeRef.current;
      const shownTime = seekingTimeRef.current !== null ? seekingTimeRef.current : liveAudioTime;
      const progress = Math.max(0, Math.min(1, shownTime / effectiveDuration));

      const bars = smoothedBarsRef.current;
      const peaks = peakBarsRef.current;
      const tSec = ts / 1000;
      const liveMuted = mutedRef.current;
      const liveVolume = volumeRef.current;
      const volScale = liveMuted ? 0.25 : 0.35 + liveVolume * 0.65;
      let maxDelta = 0;

      for (let i = 0; i < BAR_COUNT; i++) {
        let targetVal = 0.08;
        if (audioLoading && !playing) {
          const sweep = Math.sin(tSec * 4.5 - i * 0.26) * 0.5 + 0.5;
          targetVal = 0.1 + sweep * 0.32;
        } else if (playing) {
          const waveA = Math.sin(tSec * 5.6 + i * 0.42) * 0.5 + 0.5;
          const waveB = Math.cos(tSec * 3.3 - i * 0.28) * 0.5 + 0.5;
          const centerEnv = 1 - Math.abs(i / (BAR_COUNT - 1) - 0.5) * 0.55;
          targetVal = (0.16 + 0.76 * (waveA * 0.58 + waveB * 0.42) * centerEnv) * volScale;
        } else {
          const idleShape = 0.09 + 0.13 * Math.sin(i * 0.42 + 0.7) ** 2;
          targetVal = idleShape;
        }

        const prev = bars[i] ?? 0.08;
        const speed = !playing && !audioLoading ? 0.42 : targetVal > prev ? 0.38 : 0.15;
        const nextVal = prev + (targetVal - prev) * speed;
        bars[i] = nextVal;
        maxDelta = Math.max(maxDelta, Math.abs(targetVal - nextVal));

        const prevPeak = peaks[i] ?? nextVal;
        if (nextVal >= prevPeak) {
          peaks[i] = nextVal;
        } else {
          peaks[i] = Math.max(nextVal, prevPeak - 0.0095);
        }
      }

      const gap = Math.max(2 * dpr, w / (BAR_COUNT * 3.1));
      const barWidth = Math.max(2 * dpr, (w - gap * (BAR_COUNT - 1)) / BAR_COUNT);
      const baselineY = h * 0.68;
      const maxUpAmp = h * 0.54;
      const maxMirrorAmp = h * 0.22;

      // Subtle horizon line
      ctx2d.fillStyle = streamerMode
        ? 'rgba(169, 112, 255, 0.16)'
        : 'rgba(245, 158, 11, 0.15)';
      ctx2d.fillRect(0, baselineY - 0.5 * dpr, w, 1 * dpr);

      const playedColor = streamerMode ? '#A970FF' : '#F59E0B';
      const unplayedColor = streamerMode
        ? 'rgba(169, 112, 255, 0.22)'
        : 'rgba(148, 163, 184, 0.22)';
      const mirrorPlayedColor = streamerMode
        ? 'rgba(169, 112, 255, 0.24)'
        : 'rgba(245, 158, 11, 0.22)';
      const mirrorUnplayedColor = 'rgba(148, 163, 184, 0.08)';

      const hoverRatio = hoverRatioRef.current;

      for (let i = 0; i < BAR_COUNT; i++) {
        const x = i * (barWidth + gap);
        const normX = (i + 0.5) / BAR_COUNT;
        const isPlayed = normX <= progress;
        const isHovered = hoverRatio !== null && normX <= hoverRatio && normX > progress;
        const amp = Math.max(3 * dpr, bars[i] * maxUpAmp);
        const mirrorAmp = Math.max(2 * dpr, bars[i] * maxMirrorAmp);
        const radius = Math.min(barWidth / 2, 4 * dpr);

        // Upper primary bar
        const topY = baselineY - amp;
        if (isPlayed) {
          ctx2d.fillStyle = playedColor;
        } else if (isHovered) {
          ctx2d.fillStyle = streamerMode
            ? 'rgba(192, 132, 252, 0.45)'
            : 'rgba(251, 191, 36, 0.42)';
        } else {
          ctx2d.fillStyle = unplayedColor;
        }

        ctx2d.beginPath();
        if (typeof ctx2d.roundRect === 'function') {
          ctx2d.roundRect(x, topY, barWidth, amp, [radius, radius, 1 * dpr, 1 * dpr]);
        } else {
          ctx2d.rect(x, topY, barWidth, amp);
        }
        ctx2d.fill();

        // Subtle mirrored reflection below horizon
        ctx2d.fillStyle = isPlayed ? mirrorPlayedColor : mirrorUnplayedColor;
        ctx2d.beginPath();
        if (typeof ctx2d.roundRect === 'function') {
          ctx2d.roundRect(x, baselineY + 1.5 * dpr, barWidth, mirrorAmp, [
            1 * dpr,
            1 * dpr,
            radius,
            radius,
          ]);
        } else {
          ctx2d.rect(x, baselineY + 1.5 * dpr, barWidth, mirrorAmp);
        }
        ctx2d.fill();

        // Floating peak cap when playing
        if (playing && !prefersReducedMotion) {
          const peakAmp = Math.max(4 * dpr, peaks[i] * maxUpAmp);
          const capY = Math.max(2 * dpr, baselineY - peakAmp - 3.5 * dpr);
          ctx2d.fillStyle = isPlayed
            ? '#FFFFFF'
            : streamerMode
              ? 'rgba(216, 180, 254, 0.55)'
              : 'rgba(253, 224, 71, 0.55)';
          ctx2d.fillRect(x, capY, barWidth, 1.8 * dpr);
        }
      }

      // Hover preview vertical guide
      if (hoverRatio !== null && liveDuration > 0) {
        const hoverX = Math.max(1 * dpr, Math.min(w - 1 * dpr, hoverRatio * w));
        ctx2d.fillStyle = 'rgba(255, 255, 255, 0.45)';
        ctx2d.fillRect(hoverX - 0.75 * dpr, 4 * dpr, 1.5 * dpr, h - 8 * dpr);
      }

      // Active playhead marker line
      if (liveDuration > 0) {
        const headX = Math.max(1.5 * dpr, Math.min(w - 1.5 * dpr, progress * w));
        ctx2d.fillStyle = '#FFFFFF';
        ctx2d.fillRect(headX - 1 * dpr, 3 * dpr, 2 * dpr, h - 6 * dpr);
      }

      if (shouldAnimate) {
        rafId = requestAnimationFrame(drawFrame);
      } else if (settleFramesLeft > 0 && maxDelta > 0.01 && !prefersReducedMotion) {
        settleFramesLeft -= 1;
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    drawFrameOnceRef.current = () => {
      if (!shouldAnimate) {
        cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    const handleResize = () => {
      measureCanvas();
      if (!shouldAnimate) {
        cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (entry && entry.contentRect.width > 0 && entry.contentRect.height > 0) {
          canvasSizeRef.current = {
            width: entry.contentRect.width,
            height: entry.contentRect.height,
          };
          if (!shouldAnimate) {
            cancelAnimationFrame(rafId);
            rafId = requestAnimationFrame(drawFrame);
          }
        }
      });
      resizeObserver.observe(canvas);
    } else {
      window.addEventListener('resize', handleResize);
    }

    const handleVisibility = () => {
      if (!shouldAnimate) return;
      cancelAnimationFrame(rafId);
      if (!document.hidden) {
        lastDrawTs = 0;
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    rafId = requestAnimationFrame(drawFrame);
    return () => {
      drawFrameOnceRef.current = null;
      cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [
    mediaType,
    playing,
    audioLoading,
    streamerMode,
    prefersReducedMotion,
    isMobilePerf,
  ]);

  if (mediaType === 'none' || !mediaUrl) return null;

  if (mediaType === 'image') {
    const blockImageAction = (e: React.SyntheticEvent) => {
      e.preventDefault();
    };
    const imgAlt =
      variant === 'reveal' ? 'Média explicatif de la réponse' : 'Illustration de la question';
    const openZoom = () => {
      if (!imgError) setImgZoomOpen(true);
    };
    return (
      <>
        <div
          className="group relative overflow-hidden rounded-xl border border-white/[0.08] bg-[#070A12] select-none [-webkit-touch-callout:none]"
          onContextMenu={blockImageAction}
          onDragStart={blockImageAction}
          onCopy={blockImageAction}
          onCut={blockImageAction}
        >
          {imgError ? (
            <div className={`flex flex-col items-center justify-center gap-2 text-slate-500 ${compact ? 'h-28' : 'h-52'}`}>
              <ImageOff className="h-7 w-7" />
              <span className="text-xs">Image indisponible</span>
            </div>
          ) : (
            <>
              <img
                src={mediaUrl}
                alt={imgAlt}
                referrerPolicy="no-referrer"
                decoding="async"
                draggable={false}
                onError={() => setImgError(true)}
                onContextMenu={blockImageAction}
                onDragStart={blockImageAction}
                className={`pointer-events-none mx-auto w-full select-none object-contain [-webkit-user-drag:none] ${compact ? 'max-h-[155px] sm:max-h-[175px]' : 'max-h-[300px]'}`}
              />
              <button
                type="button"
                onClick={openZoom}
                onContextMenu={blockImageAction}
                onDragStart={blockImageAction}
                aria-label="Agrandir et zoomer l'image"
                title="Cliquer pour zoomer"
                className="absolute inset-0 z-10 cursor-zoom-in bg-transparent focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-amber-400 select-none [-webkit-touch-callout:none]"
              />
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute right-2 bottom-2 z-20 inline-flex items-center gap-1.5 rounded-lg border border-white/[0.14] bg-[#090C15]/88 text-slate-200 shadow-[0_2px_8px_rgba(0,0,0,0.55)] transition-colors group-hover:border-white/25 group-hover:bg-[#131929] group-hover:text-white ${
                  compact ? 'h-7 w-7 justify-center' : 'h-8 px-2.5 text-xs font-medium'
                }`}
              >
                <ZoomIn className="h-3.5 w-3.5 shrink-0" />
                {!compact && <span className="hidden sm:inline">Zoomer</span>}
              </span>
            </>
          )}
        </div>

        <ImageZoomLightbox
          open={imgZoomOpen && !imgError}
          src={mediaUrl}
          alt={imgAlt}
          onClose={() => setImgZoomOpen(false)}
          protectImage={true}
        />
      </>
    );
  }

  if (mediaType === 'audio') {
    const activeTime = seekingTime !== null ? seekingTime : currentTime;
    const progressPct =
      duration > 0 ? Math.min(100, Math.max(0, (activeTime / duration) * 100)) : 0;
    const effectiveVolume = muted ? 0 : volume;
    const volumePct = Math.round(effectiveVolume * 100);
    const isCompact = compact || variant === 'reveal';

    const togglePlay = () => {
      const el = audioRef.current;
      if (!el) return;
      setAudioError(false);
      el.muted = muted;
      el.volume = muted ? 0 : volume;
      if (el.paused) {
        el.play()
          .then(() => {
            el.dataset.unlocked = '1';
            setPlaying(true);
            setAudioBlocked(false);
            setAudioLoading(false);
          })
          .catch(() => {
            setAudioBlocked(true);
          });
      } else {
        el.pause();
        setPlaying(false);
      }
    };

    const replay = () => {
      const el = audioRef.current;
      if (!el) return;
      setReplaySpinTick((n) => n + 1);
      setAudioError(false);
      el.muted = muted;
      el.volume = muted ? 0 : volume;
      if (el.readyState > 0) {
        try {
          el.currentTime = 0;
        } catch {
          // ignore InvalidStateError on unready mobile stream
        }
      }
      currentTimeRef.current = 0;
      lastDisplayedSecRef.current = 0;
      setCurrentTime(0);
      drawFrameOnceRef.current?.();
      el.play()
        .then(() => {
          el.dataset.unlocked = '1';
          setPlaying(true);
          setAudioBlocked(false);
          setAudioLoading(false);
        })
        .catch(() => {
          setAudioBlocked(true);
        });
    };

    const retryLoad = () => {
      const el = audioRef.current;
      if (!el || !mediaUrl) return;
      setAudioError(false);
      setAudioLoading(true);
      const retryUrl =
        mediaUrl.startsWith('/api/deezer/preview/') && !mediaUrl.includes('fresh=1')
          ? `${mediaUrl}${mediaUrl.includes('?') ? '&' : '?'}fresh=1`
          : mediaUrl;
      el.muted = muted;
      el.volume = muted ? 0 : volume;
      el.src = retryUrl;
      el.load();
      el.play()
        .then(() => {
          el.dataset.unlocked = '1';
          setPlaying(true);
          setAudioBlocked(false);
          setAudioLoading(false);
        })
        .catch(() => {
          setAudioLoading(false);
        });
    };

    const seekTo = (nextTime: number) => {
      const el = audioRef.current;
      if (!el || duration <= 0 || el.readyState <= 0) return;
      const clamped = Math.max(0, Math.min(duration, nextTime));
      try {
        el.currentTime = clamped;
        currentTimeRef.current = clamped;
        lastDisplayedSecRef.current = Math.floor(clamped);
        setCurrentTime(clamped);
        drawFrameOnceRef.current?.();
      } catch {
        // ignore seek errors before metadata/media ready
      }
    };

    const seekRelative = (deltaSec: number) => {
      const base = seekingTime !== null ? seekingTime : currentTime;
      seekTo(base + deltaSec);
    };

    const computeCanvasRatio = (clientX: number, target: HTMLCanvasElement) => {
      const rect = target.getBoundingClientRect();
      if (rect.width <= 0) return null;
      return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    };

    const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (duration <= 0) return;
      draggingCanvasRef.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      const ratio = computeCanvasRatio(e.clientX, e.currentTarget);
      if (ratio !== null) {
        const nextSec = ratio * duration;
        seekingTimeRef.current = nextSec;
        setSeekingTime(nextSec);
        seekTo(nextSec);
      }
    };

    const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      const ratio = computeCanvasRatio(e.clientX, e.currentTarget);
      if (ratio === null) return;
      hoverRatioRef.current = ratio;
      if (duration > 0) {
        setHoverInfo({ pct: ratio * 100, timeSec: ratio * duration });
        if (draggingCanvasRef.current) {
          const nextSec = ratio * duration;
          seekingTimeRef.current = nextSec;
          setSeekingTime(nextSec);
          seekTo(nextSec);
        } else {
          drawFrameOnceRef.current?.();
        }
      }
    };

    const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (draggingCanvasRef.current) {
        draggingCanvasRef.current = false;
        seekingTimeRef.current = null;
        setSeekingTime(null);
        drawFrameOnceRef.current?.();
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      }
    };

    const handleCanvasPointerLeave = () => {
      hoverRatioRef.current = null;
      setHoverInfo(null);
      if (draggingCanvasRef.current) {
        draggingCanvasRef.current = false;
        seekingTimeRef.current = null;
        setSeekingTime(null);
      }
      drawFrameOnceRef.current?.();
    };

    const handleVolumeChange = (nextVol: number) => {
      const clamped = Math.max(0, Math.min(1, nextVol));
      setVolume(clamped);
      const nextMuted = clamped === 0;
      setMuted(nextMuted);
      try {
        localStorage.setItem(VOLUME_STORAGE_KEY, String(clamped));
        localStorage.setItem(MUTED_STORAGE_KEY, String(nextMuted));
      } catch {
        // ignore
      }
    };

    const toggleMute = () => {
      const nextMuted = !muted;
      setMuted(nextMuted);
      if (!nextMuted && volume === 0) {
        setVolume(0.6);
        try {
          localStorage.setItem(VOLUME_STORAGE_KEY, '0.6');
        } catch {
          // ignore
        }
      }
      try {
        localStorage.setItem(MUTED_STORAGE_KEY, String(nextMuted));
      } catch {
        // ignore
      }
    };

    const isSpeechBubble = presentation === 'speech-bubble';
    const statusLabel = audioError
      ? isSpeechBubble
        ? 'Extrait vocal indisponible'
        : 'Extrait indisponible'
      : audioBlocked
        ? isSpeechBubble
          ? 'Cliquez pour écouter la voix'
          : 'Cliquez pour lancer la lecture'
        : audioLoading && !playing
          ? isSpeechBubble
            ? 'Préparation de la voix...'
            : 'Chargement de l’extrait...'
          : playing
            ? isSpeechBubble
              ? 'Parole en cours...'
              : 'Lecture en cours'
            : variant === 'reveal'
              ? 'Extrait audio explicatif'
              : isSpeechBubble
                ? 'Extrait vocal prêt'
                : 'Extrait audio prêt';

    if (isSpeechBubble) {
      const bubbleBorderClass = streamerMode
        ? 'border-[#A970FF]/70 bg-[#161229] shadow-[4px_5px_0_rgba(0,0,0,0.65)]'
        : 'border-amber-300/65 bg-[#10182B] shadow-[4px_5px_0_rgba(0,0,0,0.65)]';
      const bubbleTailFill = streamerMode ? '#161229' : '#10182B';
      const bubbleTailStroke = streamerMode ? 'rgba(169, 112, 255, 0.7)' : 'rgba(252, 211, 77, 0.65)';

      return (
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 8, scale: 0.99 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          className={`flex flex-col items-center sm:flex-row sm:items-center ${
            isCompact ? 'gap-3' : 'gap-4 sm:gap-5'
          }`}
        >
          {/* Left: Expressive Talking Head Portrait */}
          <TalkingHeadAvatar
            seed={questionId}
            playing={playing}
            loading={audioLoading && !playing}
            error={audioError}
            compact={isCompact}
            streamerMode={streamerMode}
            onToggle={audioError ? retryLoad : togglePlay}
          />

          {/* Right: Comic-Book Speech Bubble Containing the Audio Clip */}
          <div className="relative min-w-0 w-full flex-1">
            {/* Desktop / Tablet Left Speech Tail pointing toward the speaker's mouth */}
            <svg
              aria-hidden="true"
              viewBox="0 0 18 26"
              className="pointer-events-none absolute -left-[15px] top-1/2 z-20 hidden h-[26px] w-[18px] -translate-y-1/2 sm:block"
            >
              <path
                d="M18 1 L2 12.5 L18 24"
                fill={bubbleTailFill}
                stroke={bubbleTailStroke}
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
              <line x1="17" y1="2" x2="17" y2="23" stroke={bubbleTailFill} strokeWidth="3.5" />
            </svg>

            {/* Mobile Top Speech Tail pointing up toward the speaker's portrait */}
            <svg
              aria-hidden="true"
              viewBox="0 0 26 16"
              className="pointer-events-none absolute -top-[13px] left-1/2 z-20 block h-[16px] w-[26px] -translate-x-1/2 sm:hidden"
            >
              <path
                d="M1 16 L13 2 L25 16"
                fill={bubbleTailFill}
                stroke={bubbleTailStroke}
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
              <line x1="2" y1="15" x2="24" y2="15" stroke={bubbleTailFill} strokeWidth="3.5" />
            </svg>

            <div
              className={`relative overflow-hidden border-2 transition-colors duration-200 ${
                isCompact ? 'rounded-xl p-3' : 'rounded-2xl p-4 sm:p-5'
              } ${bubbleBorderClass}`}
            >
              {/* Subtle comic halftone dot texture accent in corner */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute right-2 top-2 h-14 w-20 opacity-[0.08]"
                style={{
                  backgroundImage:
                    'radial-gradient(circle, currentColor 1.4px, transparent 1.6px)',
                  backgroundSize: '8px 8px',
                }}
              />

              {/* Speech Bubble Header Controls */}
              <div
                className={`relative z-10 flex items-center justify-between ${
                  isCompact ? 'gap-2' : 'flex-wrap gap-3'
                }`}
              >
                <div className={`flex min-w-0 items-center ${isCompact ? 'gap-2.5' : 'gap-3'}`}>
                  <motion.button
                    type="button"
                    onClick={audioError ? retryLoad : togglePlay}
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
                    aria-label={
                      audioError
                        ? 'Réessayer le chargement vocal'
                        : playing
                          ? 'Mettre en pause'
                          : 'Écouter l’extrait vocal'
                    }
                    className={`flex shrink-0 items-center justify-center rounded-full border-2 border-[#090D16]/70 font-bold shadow-sm transition-transform cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 ${
                      isCompact ? 'h-10 w-10' : 'h-11 w-11'
                    } ${
                      streamerMode
                        ? 'bg-[#9146FF] text-white hover:bg-[#A970FF] focus-visible:outline-[#A970FF]'
                        : 'bg-amber-400 text-slate-950 hover:bg-amber-300 focus-visible:outline-amber-400'
                    }`}
                  >
                    {audioError ? (
                      <RotateCcw className={isCompact ? 'h-4 w-4' : 'h-5 w-5'} />
                    ) : playing ? (
                      <Pause className={`${isCompact ? 'h-4 w-4' : 'h-5 w-5'} fill-current`} />
                    ) : (
                      <Play className={`ml-0.5 ${isCompact ? 'h-4 w-4' : 'h-5 w-5'} fill-current`} />
                    )}
                  </motion.button>

                  <div className="min-w-0">
                    <p
                      className={`truncate font-display font-bold text-white ${
                        isCompact ? 'text-xs' : 'text-sm sm:text-base'
                      }`}
                    >
                      {statusLabel}
                    </p>
                    {(!isCompact || audioBlocked) && (
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
                        {!isCompact && (
                          <span className="font-mono font-semibold tabular-nums text-slate-300">
                            {formatTime(activeTime)} / {formatTime(duration)}
                          </span>
                        )}
                        {audioBlocked && (
                          <span className={streamerMode ? 'text-[#C49BFF]' : 'text-amber-300'}>
                            Autoplay bloqué
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Volume & Replay */}
                <div className={`flex shrink-0 items-center ${isCompact ? 'gap-1.5' : 'gap-2'}`}>
                  <div
                    className={`flex items-center rounded-lg border ${
                      isCompact ? 'gap-1.5 px-1.5 py-1 sm:px-2' : 'gap-2 rounded-xl px-1.5 py-1 sm:px-2.5 sm:py-1.5'
                    } ${
                      streamerMode
                        ? 'border-[#9146FF]/30 bg-[#100C1D]'
                        : 'border-white/12 bg-[#080D18]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={toggleMute}
                      aria-label={muted || effectiveVolume === 0 ? 'Réactiver le son' : 'Couper le son'}
                      className={`flex shrink-0 items-center justify-center rounded-md text-slate-300 transition-colors hover:bg-white/10 hover:text-white cursor-pointer ${
                        isCompact ? 'h-8 w-8 sm:h-6 sm:w-6' : 'h-9 w-9 rounded-lg sm:h-7 sm:w-7'
                      }`}
                    >
                      {muted || effectiveVolume === 0 ? (
                        <VolumeX className="h-3.5 w-3.5 text-rose-400" />
                      ) : effectiveVolume < 0.5 ? (
                        <Volume1 className="h-3.5 w-3.5" />
                      ) : (
                        <Volume2 className="h-3.5 w-3.5" />
                      )}
                    </button>

                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={effectiveVolume}
                      onChange={(e) => handleVolumeChange(Number(e.target.value))}
                      aria-label="Volume audio"
                      style={{
                        background: `linear-gradient(to right, ${
                          streamerMode ? '#A970FF' : '#FBBF24'
                        } 0%, ${streamerMode ? '#A970FF' : '#FBBF24'} ${volumePct}%, rgba(255,255,255,0.14) ${volumePct}%, rgba(255,255,255,0.14) 100%)`,
                      }}
                      className={`hidden h-1.5 cursor-pointer appearance-none rounded-full sm:block ${
                        isCompact ? 'w-16' : 'w-20'
                      } ${streamerMode ? 'accent-[#C084FC]' : 'accent-amber-400'}`}
                    />
                  </div>

                  <motion.button
                    type="button"
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.95 }}
                    onClick={audioError ? retryLoad : replay}
                    title={audioError ? 'Réessayer' : 'Réécouter depuis le début'}
                    className={`inline-flex items-center gap-1.5 rounded-lg border font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isCompact
                        ? 'min-h-[38px] px-2.5 py-1 text-xs sm:min-h-[32px]'
                        : 'min-h-[42px] rounded-xl px-3 py-1.5 text-xs sm:min-h-[38px]'
                    } ${
                      streamerMode
                        ? 'border-[#9146FF]/40 bg-[#1B1432] text-[#EFEFF1] hover:border-[#9146FF]/75 hover:bg-[#241B42]'
                        : 'border-white/15 bg-[#080D18] text-slate-200 hover:border-amber-300/60 hover:text-white'
                    }`}
                  >
                    <motion.span
                      key={replaySpinTick}
                      initial={prefersReducedMotion || replaySpinTick === 0 ? false : { rotate: 0 }}
                      animate={{ rotate: -360 }}
                      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                      className="inline-flex"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </motion.span>
                    <span>{audioError ? 'Réessayer' : 'Rejouer'}</span>
                  </motion.button>
                </div>
              </div>

              {/* Mobile Autoplay Recovery */}
              {audioBlocked && !playing && !audioError && (
                <button
                  type="button"
                  onClick={togglePlay}
                  className={`relative z-10 flex w-full items-center justify-center gap-2 rounded-xl border px-3.5 font-bold transition-colors cursor-pointer ${
                    isCompact ? 'mt-2 min-h-[40px] py-2 text-xs' : 'mt-3 min-h-[46px] py-2.5 text-xs sm:text-sm'
                  } ${
                    streamerMode
                      ? 'border-[#C084FC]/50 bg-[#9146FF]/22 text-white hover:bg-[#9146FF]/35'
                      : 'border-amber-400/55 bg-amber-400/18 text-amber-100 hover:bg-amber-400/28'
                  }`}
                >
                  <Play className="h-4 w-4 shrink-0 fill-current" />
                  <span>Son bloqué · Appuyez ici pour écouter la voix</span>
                </button>
              )}

              {/* Voice Waveform Canvas inside the Comic Bubble */}
              <div
                className={`relative z-10 rounded-xl ${
                  isCompact ? 'mt-2.5 bg-black/25 px-2 py-1.5' : 'mt-3.5 bg-black/30 px-3 py-2'
                }`}
              >
                {hoverInfo && duration > 0 && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1.5 z-20 -translate-x-1/2 rounded-md border border-white/15 bg-slate-950/95 px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums text-white shadow"
                    style={{ left: `${Math.min(94, Math.max(6, hoverInfo.pct))}%` }}
                  >
                    {formatTime(hoverInfo.timeSec)}
                  </div>
                )}

                <canvas
                  ref={canvasRef}
                  onPointerDown={handleCanvasPointerDown}
                  onPointerMove={handleCanvasPointerMove}
                  onPointerUp={handleCanvasPointerUp}
                  onPointerLeave={handleCanvasPointerLeave}
                  title="Cliquez ou glissez pour naviguer dans l’extrait vocal"
                  className={`block w-full touch-none cursor-pointer ${
                    isCompact ? 'h-10 sm:h-11' : 'h-16 sm:h-20'
                  }`}
                />
              </div>

              {/* Compact Scrub Bar */}
              <div className={`relative z-10 flex items-center ${isCompact ? 'mt-1.5 gap-2' : 'mt-2.5 gap-3'}`}>
                <span className="w-8 shrink-0 font-mono text-[11px] font-semibold tabular-nums text-slate-300">
                  {formatTime(activeTime)}
                </span>

                <div className="group/scrub relative flex flex-1 items-center py-2.5 sm:py-1">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className={`h-full rounded-full transition-[width] duration-75 ${
                        streamerMode ? 'bg-[#9146FF]' : 'bg-amber-400'
                      }`}
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>

                  <input
                    type="range"
                    min={0}
                    max={duration > 0 ? duration : 1}
                    step={0.05}
                    disabled={duration <= 0}
                    value={duration > 0 ? activeTime : 0}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setSeekingTime(val);
                      seekTo(val);
                    }}
                    onMouseUp={() => setSeekingTime(null)}
                    onTouchEnd={() => setSeekingTime(null)}
                    onBlur={() => setSeekingTime(null)}
                    aria-label="Position dans l’extrait vocal"
                    className="absolute inset-0 h-full w-full touch-none cursor-pointer opacity-0 disabled:cursor-default"
                  />
                </div>

                <span className="w-8 shrink-0 text-right font-mono text-[11px] font-semibold tabular-nums text-slate-400">
                  {formatTime(duration)}
                </span>
              </div>
            </div>
          </div>
        </motion.div>
      );
    }

    return (
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: 8, scale: 0.99 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        className={`relative overflow-hidden border transition-colors duration-200 ${
          isCompact ? 'rounded-xl p-3' : 'rounded-2xl p-4 sm:p-5'
        } ${
          streamerMode
            ? isCompact
              ? 'border-[#9146FF]/28 bg-[#130E22]'
              : 'border-[#9146FF]/30 bg-[#120E1E] shadow-[0_14px_30px_-18px_rgba(0,0,0,0.88)]'
            : isCompact
              ? 'border-white/12 bg-[#0B101C]'
              : 'border-white/12 bg-[#0C111E] shadow-[0_14px_30px_-18px_rgba(0,0,0,0.88)]'
        }`}
      >
        {/* Top Control Deck: Vinyl Turntable + Track State + Actions */}
        <div
          className={`relative z-10 flex items-center justify-between ${
            isCompact ? 'gap-2' : 'flex-wrap gap-3'
          }`}
        >
          <div className={`flex min-w-0 items-center ${isCompact ? 'gap-2.5' : 'gap-3.5'}`}>
            {/* Interactive Vinyl Disc + Pivoting Tonearm */}
            <div className="relative shrink-0">
              <motion.button
                type="button"
                onClick={audioError ? retryLoad : togglePlay}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.93 }}
                whileHover={prefersReducedMotion ? undefined : { scale: 1.04 }}
                aria-label={
                  audioError
                    ? 'Réessayer le chargement audio'
                    : playing
                      ? 'Mettre en pause'
                      : 'Lire l’extrait audio'
                }
                className={`group relative flex items-center justify-center rounded-full p-1 shadow-[0_4px_12px_rgba(0,0,0,0.72)] transition-transform cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 ${
                  isCompact ? 'h-11 w-11' : 'h-14 w-14 sm:h-16 sm:w-16'
                } ${
                  streamerMode
                    ? 'focus-visible:outline-[#A970FF]'
                    : 'focus-visible:outline-amber-400'
                }`}
              >
                {/* Rotating Vinyl Record */}
                <span
                  className="lequiz-vinyl-spin absolute inset-0 rounded-full border border-white/15"
                  style={{
                    animationPlayState: playing ? 'running' : 'paused',
                    background:
                      'radial-gradient(circle at center, rgba(255,255,255,0.12) 0%, rgba(15,23,42,0.96) 24%, rgba(10,13,22,1) 46%, rgba(30,41,59,0.85) 48%, rgba(8,11,19,1) 66%, rgba(30,41,59,0.75) 68%, rgba(8,11,19,1) 100%)',
                  }}
                >
                  {/* Specular sheen arc */}
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full opacity-35"
                    style={{
                      background:
                        'conic-gradient(from 25deg, transparent 0deg, rgba(255,255,255,0.4) 36deg, transparent 82deg, transparent 180deg, rgba(255,255,255,0.22) 216deg, transparent 260deg)',
                    }}
                  />
                </span>

                {/* Center Play/Pause Hub */}
                <span
                  className={`relative z-10 flex items-center justify-center rounded-full transition-colors ${
                    isCompact ? 'h-6 w-6' : 'h-8 w-8 sm:h-9 sm:w-9'
                  } ${
                    streamerMode
                      ? 'bg-[#772CE8] text-white group-hover:bg-[#8945F0]'
                      : 'bg-[#F59E0B] text-[#090D16] group-hover:bg-[#FBBF24]'
                  }`}
                >
                  {audioError ? (
                    <RotateCcw className={isCompact ? 'h-3 w-3' : 'h-4 w-4'} />
                  ) : playing ? (
                    <Pause className={`${isCompact ? 'h-3 w-3' : 'h-4 w-4'} fill-current`} />
                  ) : (
                    <Play className={`ml-0.5 ${isCompact ? 'h-3 w-3' : 'h-4 w-4'} fill-current`} />
                  )}
                </span>
              </motion.button>

              {/* Animated Tonearm Needle */}
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute -right-1 -top-0.5 z-20 origin-[85%_15%] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                  isCompact ? 'scale-75' : ''
                }`}
                style={{
                  transform: playing && !prefersReducedMotion ? 'rotate(16deg)' : 'rotate(-16deg)',
                }}
              >
                <svg width="20" height="24" viewBox="0 0 20 24" fill="none">
                  <circle cx="16" cy="4" r="3" fill="#CBD5E1" fillOpacity="0.9" />
                  <path
                    d="M16 4L9 16L6 19"
                    stroke={streamerMode ? '#C084FC' : '#FBBF24'}
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <circle cx="6" cy="19" r="1.5" fill="#F8FAFC" />
                </svg>
              </span>
            </div>

            <div className="min-w-0">
              <div className={`flex items-center gap-1.5 font-bold text-white ${isCompact ? 'text-xs' : 'text-xs sm:text-sm'}`}>
                {!isCompact && (
                  <Disc3
                    className={`h-4 w-4 shrink-0 ${
                      streamerMode ? 'text-[#C084FC]' : 'text-amber-400'
                    }`}
                  />
                )}
                <span className="truncate">{statusLabel}</span>
              </div>

              {(!isCompact || audioBlocked) && (
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
                  {!isCompact && (
                    <span className="font-mono font-semibold tabular-nums text-slate-300">
                      {formatTime(activeTime)} / {formatTime(duration)}
                    </span>
                  )}
                  {audioBlocked && (
                    <>
                      {!isCompact && <span aria-hidden="true" className="text-slate-600">·</span>}
                      <span className={streamerMode ? 'text-[#C49BFF]' : 'text-amber-300'}>
                        Autoplay bloqué
                      </span>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right Controls: Seek -5/+5 (full) + Volume + Replay */}
          <div className={`flex shrink-0 items-center ${isCompact ? 'gap-1.5' : 'flex-wrap gap-2'}`}>
            {/* -5s / +5s tactile skip (full mode only so compact stays single-row) */}
            {!isCompact && (
              <div
                className={`hidden items-center divide-x divide-white/[0.08] rounded-lg border sm:flex ${
                  streamerMode
                    ? 'border-[#9146FF]/22 bg-[#0D0A16]'
                    : 'border-white/[0.08] bg-[#070A10]'
                }`}
              >
                <button
                  type="button"
                  disabled={duration <= 0}
                  onClick={() => seekRelative(-5)}
                  title="Reculer de 5 secondes"
                  className="inline-flex h-8 items-center gap-1 px-2.5 font-mono text-[11px] font-bold text-slate-300 transition-colors hover:bg-white/[0.06] hover:text-white disabled:opacity-35 cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>5s</span>
                </button>
                <button
                  type="button"
                  disabled={duration <= 0}
                  onClick={() => seekRelative(5)}
                  title="Avancer de 5 secondes"
                  className="inline-flex h-8 items-center gap-1 px-2.5 font-mono text-[11px] font-bold text-slate-300 transition-colors hover:bg-white/[0.06] hover:text-white disabled:opacity-35 cursor-pointer"
                >
                  <span>5s</span>
                  <RotateCw className="h-3 w-3" />
                </button>
              </div>
            )}

            {/* Volume slider */}
            <div
              className={`flex items-center rounded-lg border ${
                isCompact ? 'gap-1.5 px-1.5 py-1 sm:px-2' : 'gap-2 px-1.5 py-1 sm:px-2.5'
              } ${
                streamerMode
                  ? 'border-[#9146FF]/22 bg-[#0D0A16]'
                  : 'border-white/[0.08] bg-[#070A10]'
              }`}
            >
              <button
                type="button"
                onClick={toggleMute}
                aria-label={muted || effectiveVolume === 0 ? 'Réactiver le son' : 'Couper le son'}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-slate-300 transition-colors hover:bg-white/10 hover:text-white cursor-pointer sm:h-6 sm:w-6"
              >
                {muted || effectiveVolume === 0 ? (
                  <VolumeX className="h-3.5 w-3.5 text-rose-400" />
                ) : effectiveVolume < 0.5 ? (
                  <Volume1 className="h-3.5 w-3.5" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5" />
                )}
              </button>

              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={effectiveVolume}
                onChange={(e) => handleVolumeChange(Number(e.target.value))}
                aria-label="Volume audio"
                style={{
                  background: `linear-gradient(to right, ${
                    streamerMode ? '#9146FF' : '#F59E0B'
                  } 0%, ${streamerMode ? '#9146FF' : '#F59E0B'} ${volumePct}%, rgba(255,255,255,0.14) ${volumePct}%, rgba(255,255,255,0.14) 100%)`,
                }}
                className={`hidden h-1.5 cursor-pointer appearance-none rounded-full sm:block ${
                  isCompact ? 'w-16' : 'w-22'
                } ${streamerMode ? 'accent-[#A970FF]' : 'accent-amber-400'}`}
              />

              {!isCompact && (
                <span className="hidden w-8 text-right font-mono text-[11px] font-bold tabular-nums text-slate-300 sm:inline">
                  {volumePct}%
                </span>
              )}
            </div>

            {/* Animated Replay Button */}
            <motion.button
              type="button"
              whileTap={prefersReducedMotion ? undefined : { scale: 0.95 }}
              onClick={audioError ? retryLoad : replay}
              title={audioError ? 'Réessayer' : 'Rejouer depuis le début'}
              className={`inline-flex items-center gap-1.5 rounded-lg border font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isCompact
                  ? 'min-h-[38px] px-2.5 py-1 text-xs sm:min-h-[32px]'
                  : 'min-h-[42px] px-3 py-1.5 text-xs sm:min-h-[34px]'
              } ${
                streamerMode
                  ? 'border-[#9146FF]/30 bg-[#161227] text-[#EFEFF1] hover:border-[#9146FF]/60 hover:bg-[#1F1936]'
                  : 'border-white/12 bg-[#070A10] text-slate-200 hover:border-white/30 hover:text-white'
              }`}
            >
              <motion.span
                key={replaySpinTick}
                initial={prefersReducedMotion || replaySpinTick === 0 ? false : { rotate: 0 }}
                animate={{ rotate: -360 }}
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                className="inline-flex"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </motion.span>
              <span>{audioError ? 'Réessayer' : 'Rejouer'}</span>
            </motion.button>
          </div>
        </div>

        {/* Prominent Mobile Autoplay Recovery Banner */}
        {audioBlocked && !playing && !audioError && (
          <button
            type="button"
            onClick={togglePlay}
            className={`relative z-10 flex w-full items-center justify-center gap-2 rounded-xl border px-3.5 font-bold transition-colors cursor-pointer ${
              isCompact ? 'mt-2 min-h-[40px] py-2 text-xs' : 'mt-3 min-h-[46px] py-2.5 text-xs sm:text-sm'
            } ${
              streamerMode
                ? 'border-[#C084FC]/50 bg-[#9146FF]/22 text-white hover:bg-[#9146FF]/35'
                : 'border-amber-400/55 bg-amber-400/18 text-amber-100 hover:bg-amber-400/28'
            }`}
          >
            <Play className="h-4 w-4 shrink-0 fill-current" />
            <span>Son bloqué · Appuyez ici pour lancer l’extrait</span>
          </button>
        )}

        {/* Recessed Matte Spectrum Canvas */}
        <div
          className={`relative z-10 rounded-lg border ${
            isCompact ? 'mt-2.5 px-2 py-1.5' : 'mt-3.5 px-3 py-2'
          } ${
            streamerMode
              ? 'border-[#9146FF]/18 bg-[#0A0812]'
              : 'border-white/[0.06] bg-[#070A11]'
          }`}
        >
          {hoverInfo && duration > 0 && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-1.5 z-20 -translate-x-1/2 rounded-md border border-white/15 bg-slate-950/95 px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums text-white shadow"
              style={{ left: `${Math.min(94, Math.max(6, hoverInfo.pct))}%` }}
            >
              {formatTime(hoverInfo.timeSec)}
            </div>
          )}

          <canvas
            ref={canvasRef}
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={handleCanvasPointerUp}
            onPointerLeave={handleCanvasPointerLeave}
            title="Cliquez ou glissez sur le spectre pour naviguer dans l’extrait"
            className={`block w-full touch-none cursor-pointer ${
              isCompact ? 'h-11 sm:h-12' : 'h-24 sm:h-28'
            }`}
          />
        </div>

        {/* Interactive Scrub Progress Track */}
        <div className={`relative z-10 flex items-center ${isCompact ? 'mt-1.5 gap-2.5' : 'mt-3 gap-3'}`}>
          <span className="w-9 shrink-0 font-mono text-[11px] font-semibold tabular-nums text-slate-300">
            {formatTime(activeTime)}
          </span>

          <div className={`group/scrub relative flex flex-1 items-center ${isCompact ? 'py-2.5 sm:py-1' : 'py-3 sm:py-1.5'}`}>
            <div className={`w-full overflow-hidden rounded-full bg-white/10 ${isCompact ? 'h-1.5' : 'h-2'}`}>
              <div
                className={`h-full rounded-full transition-[width] duration-75 ${
                  streamerMode ? 'bg-[#9146FF]' : 'bg-amber-400'
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <input
              type="range"
              min={0}
              max={duration > 0 ? duration : 1}
              step={0.05}
              disabled={duration <= 0}
              value={duration > 0 ? activeTime : 0}
              onChange={(e) => {
                const val = Number(e.target.value);
                setSeekingTime(val);
                seekTo(val);
              }}
              onMouseUp={() => setSeekingTime(null)}
              onTouchEnd={() => setSeekingTime(null)}
              onBlur={() => setSeekingTime(null)}
              aria-label="Position dans l’extrait audio"
              className="absolute inset-0 h-full w-full touch-none cursor-pointer opacity-0 disabled:cursor-default"
            />

            {duration > 0 && (
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 shadow-md transition-transform duration-150 group-hover/scrub:scale-125 ${
                  isCompact ? 'h-3 w-3' : 'h-4 w-4'
                } ${
                  streamerMode
                    ? 'border-[#120E20] bg-[#A970FF]'
                    : 'border-[#0B101B] bg-amber-400'
                }`}
                style={{ left: `${progressPct}%` }}
              />
            )}
          </div>

          <span className="w-9 shrink-0 text-right font-mono text-[11px] font-semibold tabular-nums text-slate-400">
            {formatTime(duration)}
          </span>
        </div>
      </motion.div>
    );
  }

  // Video
  const ytEmbed = getYouTubeEmbedUrl(mediaUrl);
  if (ytEmbed) {
    return (
      <div className={`aspect-video w-full overflow-hidden rounded-xl border border-white/[0.08] bg-black ${compact ? 'max-h-[170px]' : ''}`}>
        <iframe
          src={ytEmbed}
          title={variant === 'reveal' ? 'Vidéo explicative de la réponse' : 'Vidéo de la question'}
          className="h-full w-full"
          allow="autoplay; encrypted-media"
          allowFullScreen
        />
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-black">
      {videoError ? (
        <div className={`flex flex-col items-center justify-center gap-2 text-slate-500 ${compact ? 'h-28' : 'h-52'}`}>
          <Film className="h-7 w-7" />
          <span className="text-xs">Vidéo indisponible</span>
        </div>
      ) : (
        <video
          ref={videoRef}
          key={questionId}
          src={mediaUrl}
          controls
          autoPlay={!paused}
          playsInline
          muted={false}
          onError={() => setVideoError(true)}
          className={`mx-auto w-full object-contain ${compact ? 'max-h-[165px] sm:max-h-[180px]' : 'max-h-[310px]'}`}
        />
      )}
    </div>
  );
});
