const ORDER_SFX_URLS = {
  step: '/media/sfx/order-step.mp3',
  valid: '/media/sfx/order-valid.mp3',
  wrong: '/media/sfx/order-wrong.mp3',
  perfect: '/media/sfx/order-perfect.mp3',
} as const;

const PODIUM_SFX_URLS = {
  step: '/media/sfx/podium-step.mp3',
  victory: '/media/sfx/podium-victory.mp3',
} as const;

const COUNTDOWN_SFX_URLS = {
  tick: '/media/sfx/countdown-tick.mp3?v=2',
  go: '/media/sfx/countdown-go.mp3',
} as const;

const ANSWER_SFX_URLS = {
  correct: '/media/sfx/answer-correct.mp3?v=2',
  wrong: '/media/sfx/answer-wrong.mp3',
} as const;

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private correctAudio: HTMLAudioElement | null = null;
  private wrongAudio: HTMLAudioElement | null = null;
  private sfxBuffers = new Map<string, AudioBuffer>();
  private sfxLoading = new Set<string>();
  private sfxFallbackEls = new Map<string, HTMLAudioElement>();
  private activeOrderVoice: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
  private activePodiumVoice: { source: AudioBufferSourceNode; gain: GainNode } | null = null;

  constructor() {
    try {
      const saved = localStorage.getItem('lequiz_muted');
      if (saved === 'true') this.muted = true;
    } catch {
      // ignore storage errors
    }

    if (typeof window !== 'undefined') {
      this.correctAudio = new Audio(ANSWER_SFX_URLS.correct);
      this.correctAudio.preload = 'none';
      this.correctAudio.volume = 0.68;

      this.wrongAudio = new Audio(ANSWER_SFX_URLS.wrong);
      this.wrongAudio.preload = 'none';
      this.wrongAudio.volume = 0.55;
    }
  }

  private getCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private preloadSfxBuffer(url: string): void {
    if (typeof window === 'undefined' || this.muted) return;
    if (this.sfxBuffers.has(url) || this.sfxLoading.has(url)) return;
    const ctx = this.getCtx();
    if (!ctx) return;

    this.sfxLoading.add(url);
    fetch(url)
      .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error('fetch failed'))))
      .then((buf) => ctx.decodeAudioData(buf))
      .then((decoded) => {
        this.sfxBuffers.set(url, decoded);
      })
      .catch(() => {
        // fallback audio/synth remains available
      })
      .finally(() => {
        this.sfxLoading.delete(url);
      });
  }

  public preloadOrderRevealSfx(): void {
    if (this.muted) return;
    this.preloadSfxBuffer(ORDER_SFX_URLS.step);
    this.preloadSfxBuffer(ORDER_SFX_URLS.valid);
    this.preloadSfxBuffer(ORDER_SFX_URLS.wrong);
    this.preloadSfxBuffer(ORDER_SFX_URLS.perfect);
  }

  public preloadPodiumSfx(): void {
    if (this.muted) return;
    this.preloadSfxBuffer(PODIUM_SFX_URLS.step);
    this.preloadSfxBuffer(PODIUM_SFX_URLS.victory);
  }

  public preloadCountdownSfx(): void {
    if (this.muted) return;
    this.preloadSfxBuffer(COUNTDOWN_SFX_URLS.tick);
    this.preloadSfxBuffer(COUNTDOWN_SFX_URLS.go);
  }

  public preloadAnswerSfx(): void {
    if (this.muted) return;
    this.preloadSfxBuffer(ANSWER_SFX_URLS.correct);
    this.preloadSfxBuffer(ANSWER_SFX_URLS.wrong);
  }

  public stopOrderSfx(): void {
    const active = this.activeOrderVoice;
    this.activeOrderVoice = null;
    if (active && this.ctx) {
      try {
        const now = this.ctx.currentTime;
        active.gain.gain.cancelScheduledValues(now);
        active.gain.gain.setValueAtTime(Math.max(0.0001, active.gain.gain.value), now);
        active.gain.gain.linearRampToValueAtTime(0.0001, now + 0.028);
        active.source.stop(now + 0.032);
      } catch {
        // ignore stopped source
      }
    }
    for (const el of this.sfxFallbackEls.values()) {
      el.pause();
      el.currentTime = 0;
    }
  }

  public stopPodiumSfx(): void {
    const active = this.activePodiumVoice;
    this.activePodiumVoice = null;
    if (active && this.ctx) {
      try {
        const now = this.ctx.currentTime;
        active.gain.gain.cancelScheduledValues(now);
        active.gain.gain.setValueAtTime(Math.max(0.0001, active.gain.gain.value), now);
        active.gain.gain.linearRampToValueAtTime(0.0001, now + 0.04);
        active.source.stop(now + 0.045);
      } catch {
        // ignore stopped source
      }
    }
    for (const url of Object.values(PODIUM_SFX_URLS)) {
      const el = this.sfxFallbackEls.get(url);
      if (el) {
        el.pause();
        el.currentTime = 0;
      }
    }
  }

  private playSfxBuffer(
    url: string,
    opts: { volume?: number; playbackRate?: number; fallback: () => void },
  ): void {
    if (this.muted || typeof window === 'undefined') return;
    const volume = opts.volume ?? 0.25;
    const playbackRate = opts.playbackRate ?? 1;
    const ctx = this.getCtx();
    const cachedBuffer = ctx ? this.sfxBuffers.get(url) : undefined;

    if (ctx && cachedBuffer) {
      try {
        if (ctx.state === 'suspended') {
          void ctx.resume();
        }
        // Fade out any previous order voice so steps never stack or muddle
        if (this.activeOrderVoice) {
          const prev = this.activeOrderVoice;
          const t = ctx.currentTime;
          try {
            prev.gain.gain.cancelScheduledValues(t);
            prev.gain.gain.setValueAtTime(Math.max(0.0001, prev.gain.gain.value), t);
            prev.gain.gain.linearRampToValueAtTime(0.0001, t + 0.024);
            prev.source.stop(t + 0.028);
          } catch {
            // ignore
          }
          this.activeOrderVoice = null;
        }

        const source = ctx.createBufferSource();
        const gain = ctx.createGain();
        source.buffer = cachedBuffer;
        source.playbackRate.value = playbackRate;
        gain.gain.setValueAtTime(volume, ctx.currentTime);
        source.connect(gain);
        gain.connect(ctx.destination);
        this.activeOrderVoice = { source, gain };
        source.onended = () => {
          if (this.activeOrderVoice?.source === source) {
            this.activeOrderVoice = null;
          }
        };
        source.start(0);
        return;
      } catch {
        // fall through to HTMLAudio / synth fallback
      }
    }

    this.preloadSfxBuffer(url);

    try {
      for (const other of this.sfxFallbackEls.values()) {
        if (!other.paused) {
          other.pause();
          other.currentTime = 0;
        }
      }
      let el = this.sfxFallbackEls.get(url);
      if (!el) {
        el = new Audio(url);
        el.preload = 'auto';
        this.sfxFallbackEls.set(url, el);
      }
      el.volume = volume;
      el.playbackRate = playbackRate;
      el.currentTime = 0;
      const p = el.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => opts.fallback());
      }
    } catch {
      opts.fallback();
    }
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.muted) {
      this.getCtx();
      this.preloadCountdownSfx();
      this.preloadAnswerSfx();
    }
    this.correctAudio?.load();
    this.wrongAudio?.load();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(val: boolean): void {
    this.muted = val;
    if (val) {
      if (this.correctAudio) {
        this.correctAudio.pause();
        this.correctAudio.currentTime = 0;
      }
      if (this.wrongAudio) {
        this.wrongAudio.pause();
        this.wrongAudio.currentTime = 0;
      }
      this.stopOrderSfx();
      this.stopPodiumSfx();
    }
    try {
      localStorage.setItem('lequiz_muted', String(val));
    } catch {
      // ignore
    }
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainVal = 0.12,
    delay = 0,
    endFreq?: number,
  ) {
    const ctx = this.getCtx();
    if (!ctx) return;

    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), start + duration);
    }

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(gainVal, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  private playOneShotBuffer(
    url: string,
    opts: { volume: number; playbackRate?: number; fallback: () => void },
  ): void {
    if (this.muted || typeof window === 'undefined') return;
    const playbackRate = opts.playbackRate ?? 1;
    const ctx = this.getCtx();
    const cachedBuffer = ctx ? this.sfxBuffers.get(url) : undefined;

    if (ctx && cachedBuffer) {
      try {
        if (ctx.state === 'suspended') {
          void ctx.resume();
        }
        const source = ctx.createBufferSource();
        const gain = ctx.createGain();
        source.buffer = cachedBuffer;
        source.playbackRate.value = playbackRate;
        gain.gain.setValueAtTime(opts.volume, ctx.currentTime);
        source.connect(gain);
        gain.connect(ctx.destination);
        source.start(0);
        return;
      } catch {
        // fall through to HTMLAudio / synth fallback
      }
    }

    this.preloadSfxBuffer(url);
    try {
      const el = new Audio(url);
      el.preload = 'auto';
      el.volume = opts.volume;
      el.playbackRate = playbackRate;
      const p = el.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => opts.fallback());
      }
    } catch {
      opts.fallback();
    }
  }

  public playCountdownTick(step: number) {
    const rate = step === 3 ? 0.88 : step === 2 ? 1.03 : 1.18;
    const volume = step === 1 ? 0.44 : 0.36;
    this.playOneShotBuffer(COUNTDOWN_SFX_URLS.tick, {
      volume,
      playbackRate: rate,
      fallback: () => {
        const baseFreq = step === 3 ? 523.25 : step === 2 ? 659.25 : 783.99;
        this.tone(baseFreq, 0.16, 'triangle', 0.15, 0);
        this.tone(baseFreq * 2, 0.12, 'sine', 0.06, 0.01);
      },
    });
  }

  public playQuestionStart() {
    this.playOneShotBuffer(COUNTDOWN_SFX_URLS.go, {
      volume: 0.34,
      playbackRate: 1,
      fallback: () => {
        this.tone(392, 0.09, 'triangle', 0.11, 0);
        this.tone(523.25, 0.09, 'triangle', 0.11, 0.08);
        this.tone(659.25, 0.16, 'triangle', 0.12, 0.16);
      },
    });
  }

  public playTick(urgent = false) {
    if (urgent) {
      this.tone(880, 0.055, 'square', 0.05, 0, 740);
    } else {
      this.tone(420, 0.035, 'sine', 0.03, 0);
    }
  }

  public playOrderStepFocus(stepIndex = 0) {
    const rate = Math.min(1.12, 0.96 + stepIndex * 0.025);
    this.playSfxBuffer(ORDER_SFX_URLS.step, {
      volume: 0.22,
      playbackRate: rate,
      fallback: () => this.tone(440 + stepIndex * 28, 0.055, 'sine', 0.045, 0, 500 + stepIndex * 28),
    });
  }

  public playOrderStepValid(stepIndex = 0) {
    const rate = Math.min(1.14, 0.97 + stepIndex * 0.03);
    this.playSfxBuffer(ORDER_SFX_URLS.valid, {
      volume: 0.28,
      playbackRate: rate,
      fallback: () => {
        const root = 523.25 * Math.pow(1.045, stepIndex);
        this.tone(root, 0.08, 'sine', 0.07, 0);
        this.tone(root * 1.25, 0.12, 'sine', 0.06, 0.06);
      },
    });
  }

  public playOrderStepWrong(wrongStreak = 0) {
    const vol = Math.max(0.14, 0.23 - wrongStreak * 0.02);
    const rate = Math.max(0.88, 1 - wrongStreak * 0.025);
    this.playSfxBuffer(ORDER_SFX_URLS.wrong, {
      volume: vol,
      playbackRate: rate,
      fallback: () => {
        this.tone(240, 0.09, 'sine', 0.055, 0, 190);
      },
    });
  }

  public playOrderPerfect() {
    this.playSfxBuffer(ORDER_SFX_URLS.perfect, {
      volume: 0.36,
      playbackRate: 1,
      fallback: () => this.playCorrectFallback(),
    });
  }

  public playCorrect() {
    if (this.muted) return;
    if (this.wrongAudio) {
      this.wrongAudio.pause();
      this.wrongAudio.currentTime = 0;
    }
    this.playOneShotBuffer(ANSWER_SFX_URLS.correct, {
      volume: 0.55,
      playbackRate: 1,
      fallback: () => {
        if (this.correctAudio) {
          this.correctAudio.currentTime = 0;
          this.correctAudio.play().catch(() => {
            this.playCorrectFallback();
          });
          return;
        }
        this.playCorrectFallback();
      },
    });
  }

  private playCorrectFallback() {
    this.tone(523.25, 0.11, 'triangle', 0.12, 0);
    this.tone(659.25, 0.11, 'triangle', 0.12, 0.09);
    this.tone(783.99, 0.14, 'triangle', 0.13, 0.18);
    this.tone(1046.5, 0.28, 'triangle', 0.14, 0.27);
  }

  public playPartial() {
    if (this.muted) return;
    if (this.correctAudio) {
      this.correctAudio.pause();
      this.correctAudio.currentTime = 0;
    }
    if (this.wrongAudio) {
      this.wrongAudio.pause();
      this.wrongAudio.currentTime = 0;
    }
    // Warm, balanced two-note chime (D4 -> G4 with soft fifth overtone) — clearly
    // neither the celebratory correct fanfare nor the descending wrong buzzer.
    this.tone(392, 0.16, 'triangle', 0.13, 0);
    this.tone(587.33, 0.14, 'sine', 0.06, 0.01);
    this.tone(493.88, 0.28, 'triangle', 0.13, 0.13);
    this.tone(739.99, 0.24, 'sine', 0.05, 0.14);
  }

  public playWrong() {
    if (this.muted) return;
    if (this.correctAudio) {
      this.correctAudio.pause();
      this.correctAudio.currentTime = 0;
    }
    this.playOneShotBuffer(ANSWER_SFX_URLS.wrong, {
      volume: 0.38,
      playbackRate: 1,
      fallback: () => {
        if (this.wrongAudio) {
          this.wrongAudio.currentTime = 0;
          this.wrongAudio.play().catch(() => {
            this.playWrongFallback();
          });
          return;
        }
        this.playWrongFallback();
      },
    });
  }

  private playWrongFallback() {
    this.tone(240, 0.14, 'sawtooth', 0.06, 0, 190);
    this.tone(180, 0.22, 'sawtooth', 0.06, 0.13, 140);
  }

  private playPodiumBuffer(
    url: string,
    opts: { volume: number; playbackRate?: number; fallback: () => void },
  ): void {
    if (this.muted || typeof window === 'undefined') return;
    const playbackRate = opts.playbackRate ?? 1;
    const ctx = this.getCtx();
    const cachedBuffer = ctx ? this.sfxBuffers.get(url) : undefined;

    if (ctx && cachedBuffer) {
      try {
        if (ctx.state === 'suspended') {
          void ctx.resume();
        }
        if (this.activePodiumVoice) {
          const prev = this.activePodiumVoice;
          const t = ctx.currentTime;
          try {
            prev.gain.gain.cancelScheduledValues(t);
            prev.gain.gain.setValueAtTime(Math.max(0.0001, prev.gain.gain.value), t);
            prev.gain.gain.linearRampToValueAtTime(0.0001, t + 0.04);
            prev.source.stop(t + 0.045);
          } catch {
            // ignore
          }
          this.activePodiumVoice = null;
        }

        const source = ctx.createBufferSource();
        const gain = ctx.createGain();
        source.buffer = cachedBuffer;
        source.playbackRate.value = playbackRate;
        gain.gain.setValueAtTime(opts.volume, ctx.currentTime);
        source.connect(gain);
        gain.connect(ctx.destination);
        this.activePodiumVoice = { source, gain };
        source.onended = () => {
          if (this.activePodiumVoice?.source === source) {
            this.activePodiumVoice = null;
          }
        };
        source.start(0);
        return;
      } catch {
        // fall through to HTMLAudio / synth fallback
      }
    }

    this.preloadSfxBuffer(url);
    try {
      for (const otherUrl of Object.values(PODIUM_SFX_URLS)) {
        const other = this.sfxFallbackEls.get(otherUrl);
        if (other && !other.paused) {
          other.pause();
          other.currentTime = 0;
        }
      }
      let el = this.sfxFallbackEls.get(url);
      if (!el) {
        el = new Audio(url);
        el.preload = 'auto';
        this.sfxFallbackEls.set(url, el);
      }
      el.volume = opts.volume;
      el.playbackRate = playbackRate;
      el.currentTime = 0;
      const p = el.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => opts.fallback());
      }
    } catch {
      opts.fallback();
    }
  }

  public playDrumrollPulse(step: number) {
    const freq = 140 + Math.min(8, Math.max(0, step)) * 14;
    this.tone(freq, 0.05, 'sine', 0.04, 0, freq * 0.88);
  }

  public playPodiumReveal(place: 1 | 2 | 3) {
    if (place === 3) {
      this.playPodiumBuffer(PODIUM_SFX_URLS.step, {
        volume: 0.16,
        playbackRate: 0.94,
        fallback: () => {
          this.tone(392, 0.1, 'sine', 0.06, 0);
          this.tone(523.25, 0.18, 'sine', 0.06, 0.08);
        },
      });
      return;
    }
    if (place === 2) {
      this.playPodiumBuffer(PODIUM_SFX_URLS.step, {
        volume: 0.19,
        playbackRate: 1.04,
        fallback: () => {
          this.tone(493.88, 0.1, 'sine', 0.06, 0);
          this.tone(659.25, 0.2, 'sine', 0.07, 0.08);
        },
      });
      return;
    }
    this.playVictory();
  }

  public playVictory() {
    this.playPodiumBuffer(PODIUM_SFX_URLS.victory, {
      volume: 0.24,
      playbackRate: 1,
      fallback: () => {
        const notes = [523.25, 659.25, 783.99, 1046.5];
        const delays = [0, 0.09, 0.18, 0.28];
        notes.forEach((f, i) => {
          this.tone(f, i === 3 ? 0.34 : 0.11, 'sine', 0.07, delays[i]);
        });
      },
    });
  }
}

export const soundFx = new SoundEngine();
