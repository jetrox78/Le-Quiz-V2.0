export type MediaAudioSlot = 'question' | 'reveal' | 'order';

function buildSilentWavDataUri(): string {
  const sampleRate = 8000;
  const numSamples = 400; // 50ms of 16-bit mono PCM silence (all zeros)
  const dataSize = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // Byte rate
  view.setUint16(32, 2, true); // Block align
  view.setUint16(34, 16, true); // Bits per sample
  writeAscii(36, 'data');
  view.setUint32(40, dataSize, true);

  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `data:audio/wav;base64,${btoa(binary)}`;
}

const SILENT_WAV_DATA_URI = typeof window !== 'undefined' ? buildSilentWavDataUri() : '';

const audioPool = new Map<MediaAudioSlot, HTMLAudioElement>();

export function getPersistentMediaAudio(slot: MediaAudioSlot): HTMLAudioElement {
  const existing = audioPool.get(slot);
  if (existing) return existing;

  const el = document.createElement('audio');
  el.preload = slot === 'order' ? 'none' : 'auto';
  el.setAttribute('playsinline', '');
  el.setAttribute('webkit-playsinline', '');
  audioPool.set(slot, el);
  return el;
}

export function areAllMediaSlotsUnlocked(): boolean {
  const slots: MediaAudioSlot[] = ['question', 'reveal', 'order'];
  return slots.every((slot) => audioPool.get(slot)?.dataset.unlocked === '1');
}

/**
 * Mobile browsers (especially iOS Safari / WKWebView and Android Chrome) bless
 * autoplay permission *per HTMLAudioElement instance* inside a user gesture.
 * Calling this on early user interactions plays a silent 50ms WAV on idle pooled
 * audio elements so subsequent WebSocket-triggered blindtest tracks play smoothly.
 */
export function unlockMediaAudio(): void {
  if (typeof window === 'undefined' || !SILENT_WAV_DATA_URI) return;

  const slots: MediaAudioSlot[] = ['question', 'reveal', 'order'];
  for (const slot of slots) {
    const el = getPersistentMediaAudio(slot);
    if (el.dataset.unlocked === '1' || el.dataset.active === '1') {
      continue;
    }

    const prevMuted = el.muted;
    try {
      el.muted = true;
      el.src = SILENT_WAV_DATA_URI;
      const playPromise = el.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            el.dataset.unlocked = '1';
            if (el.dataset.active !== '1') {
              el.pause();
              el.muted = prevMuted;
              el.removeAttribute('src');
              el.load();
            }
          })
          .catch(() => {
            if (el.dataset.active !== '1') {
              el.muted = prevMuted;
              el.removeAttribute('src');
              el.load();
            }
          });
      }
    } catch {
      if (el.dataset.active !== '1') {
        el.muted = prevMuted;
      }
    }
  }
}
