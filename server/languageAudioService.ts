import { GoogleGenAI } from '@google/genai';
import type { Request, Response } from 'express';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  GUESS_LANGUAGE_SPECS_BY_KEY,
  type GuessLanguageTtsSpec,
} from '../src/shared/guessLanguageQuestions.ts';
import { uploadLanguageClipToR2 } from './languageAudioR2.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const CACHE_DIR = path.resolve(process.cwd(), '.cache', 'language-audio');
export interface CachedLanguageAudio {
  buffer: Buffer;
  mimeType: 'audio/mpeg' | 'audio/wav';
}

const memoryClipCache = new Map<string, CachedLanguageAudio>();
const inFlightClips = new Map<string, Promise<CachedLanguageAudio>>();

let cachedAudioAiKey: string | null = null;
let cachedAudioAiClient: GoogleGenAI | null = null;

function getAudioAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  if (!cachedAudioAiClient || cachedAudioAiKey !== apiKey) {
    cachedAudioAiKey = apiKey;
    cachedAudioAiClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedAudioAiClient;
}

function wrapPcmAsWav(pcm: Buffer, sampleRate = 24000, channels = 1, bitsPerSample = 16): Buffer {
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

function ensureWavBuffer(raw: Buffer, mimeType?: string): Buffer {
  const hasRiffHeader =
    raw.length >= 12 &&
    raw.subarray(0, 4).toString('ascii') === 'RIFF' &&
    raw.subarray(8, 12).toString('ascii') === 'WAVE';
  if (hasRiffHeader) {
    return raw;
  }
  let sampleRate = 24000;
  if (mimeType) {
    const rateMatch = /rate=(\d+)/i.exec(mimeType);
    if (rateMatch) {
      const parsedRate = Number(rateMatch[1]);
      if (Number.isFinite(parsedRate) && parsedRate >= 8000 && parsedRate <= 48000) {
        sampleRate = parsedRate;
      }
    }
  }
  return wrapPcmAsWav(raw, sampleRate, 1, 16);
}

function findPrebuiltStaticClip(
  clipKey: string,
): { filePath: string; mimeType: 'audio/mpeg' | 'audio/wav' } | null {
  const mp3Candidates = [
    path.resolve(ROOT_DIR, 'public', 'media', 'language', `${clipKey}.mp3`),
    path.resolve(ROOT_DIR, 'dist', 'media', 'language', `${clipKey}.mp3`),
    path.resolve(process.cwd(), 'public', 'media', 'language', `${clipKey}.mp3`),
    path.resolve(process.cwd(), 'dist', 'media', 'language', `${clipKey}.mp3`),
    path.join(CACHE_DIR, `${clipKey}.mp3`),
  ];
  for (const candidate of mp3Candidates) {
    if (fs.existsSync(candidate)) {
      return { filePath: candidate, mimeType: 'audio/mpeg' };
    }
  }

  const wavCandidates = [
    path.resolve(ROOT_DIR, 'public', 'media', 'language', `${clipKey}.wav`),
    path.resolve(ROOT_DIR, 'dist', 'media', 'language', `${clipKey}.wav`),
    path.resolve(process.cwd(), 'public', 'media', 'language', `${clipKey}.wav`),
    path.resolve(process.cwd(), 'dist', 'media', 'language', `${clipKey}.wav`),
    path.join(CACHE_DIR, `${clipKey}.wav`),
  ];
  for (const candidate of wavCandidates) {
    if (fs.existsSync(candidate)) {
      return { filePath: candidate, mimeType: 'audio/wav' };
    }
  }
  return null;
}

function extractErrorStatus(err: unknown): number | null {
  if (!err || typeof err !== 'object') return null;
  const rec = err as Record<string, unknown>;
  for (const key of ['status', 'statusCode']) {
    if (typeof rec[key] === 'number') return rec[key] as number;
  }
  if (rec['cause']) {
    const nested = extractErrorStatus(rec['cause']);
    if (nested !== null) return nested;
  }
  return null;
}

async function callGeminiTts(
  audioAi: GoogleGenAI,
  spec: GuessLanguageTtsSpec,
  model: 'gemini-3.8-flash-lite-tts' | 'gemini-3.8-flash-tts',
  includeLanguageCode: boolean,
): Promise<{ data: string; mimeType?: string }> {
  const speechEntry: { voice: string; language?: string } = includeLanguageCode
    ? { language: spec.bcp47, voice: spec.voice }
    : { voice: spec.voice };

  const interaction = await audioAi.interactions.create({
    model,
    input: [
      {
        type: 'text',
        text: spec.spokenText,
        annotations: [
          {
            type: 'speech_metadata',
            style: `${spec.style}. Speak naturally in ${spec.languageLabel} (${spec.bcp47}).`,
          },
        ],
      },
    ],
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: [speechEntry],
    },
    store: false,
  });

  if (interaction.output_audio?.data) {
    return {
      data: interaction.output_audio.data,
      mimeType: interaction.output_audio.mime_type,
    };
  }

  throw new Error(`Gemini TTS returned no audio data for ${spec.clipKey}`);
}

async function generateWithFallback(
  audioAi: GoogleGenAI,
  spec: GuessLanguageTtsSpec,
): Promise<{ data: string; mimeType?: string }> {
  const models: Array<'gemini-3.8-flash-lite-tts' | 'gemini-3.8-flash-tts'> = [
    'gemini-3.8-flash-lite-tts',
    'gemini-3.8-flash-tts',
  ];

  let lastErr: unknown;
  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    try {
      return await callGeminiTts(audioAi, spec, model, true);
    } catch (err) {
      lastErr = err;
      const status = extractErrorStatus(err);
      const message = err instanceof Error ? err.message : String(err);
      if (status === 400 && /language|bcp|speech_config/i.test(message)) {
        try {
          return await callGeminiTts(audioAi, spec, model, false);
        } catch (retryErr) {
          lastErr = retryErr;
          if (extractErrorStatus(retryErr) === 429 && i < models.length - 1) {
            continue;
          }
          throw retryErr;
        }
      }
      if ((status === 429 || status === 404) && i < models.length - 1) {
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

async function generateAndCacheClip(spec: GuessLanguageTtsSpec): Promise<CachedLanguageAudio> {
  const existingMem = memoryClipCache.get(spec.clipKey);
  if (existingMem) return existingMem;

  const diskHit = findPrebuiltStaticClip(spec.clipKey);
  if (diskHit) {
    const fileBuf = await fsp.readFile(diskHit.filePath);
    if (diskHit.mimeType === 'audio/mpeg' && fileBuf.length > 128) {
      const entry: CachedLanguageAudio = { buffer: fileBuf, mimeType: 'audio/mpeg' };
      memoryClipCache.set(spec.clipKey, entry);
      return entry;
    }
    if (diskHit.mimeType === 'audio/wav' && fileBuf.length > 44) {
      const wavBuf = ensureWavBuffer(fileBuf, 'audio/wav');
      const entry: CachedLanguageAudio = { buffer: wavBuf, mimeType: 'audio/wav' };
      memoryClipCache.set(spec.clipKey, entry);
      return entry;
    }
  }

  const audioAi = getAudioAiClient();
  if (!audioAi) {
    const err = new Error('GEMINI_API_KEY is not configured for language audio synthesis.');
    (err as Error & { httpStatus?: number }).httpStatus = 503;
    throw err;
  }

  const audioResult = await generateWithFallback(audioAi, spec);

  const rawBuf = Buffer.from(audioResult.data, 'base64');
  const wavBuf = ensureWavBuffer(rawBuf, audioResult.mimeType);
  const entry: CachedLanguageAudio = { buffer: wavBuf, mimeType: 'audio/wav' };

  memoryClipCache.set(spec.clipKey, entry);
  void uploadLanguageClipToR2(spec.clipKey, wavBuf, 'audio/wav');
  try {
    await fsp.mkdir(CACHE_DIR, { recursive: true });
    const targetPath = path.join(CACHE_DIR, `${spec.clipKey}.wav`);
    const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
    await fsp.writeFile(tmpPath, wavBuf);
    await fsp.rename(tmpPath, targetPath);
  } catch (writeErr) {
    console.warn(`[language-audio] Could not persist cache file for ${spec.clipKey}:`, writeErr);
  }

  return entry;
}

export function normalizeLanguageClipKey(rawParam: string): string {
  return rawParam
    .trim()
    .replace(/\.(wav|mp3)$/i, '')
    .toLowerCase();
}

export function getLanguageClipErrorStatus(err: unknown): number {
  const upstreamStatus = extractErrorStatus(err);
  if (upstreamStatus === 429) return 429;
  if (err && typeof err === 'object' && typeof (err as { httpStatus?: unknown }).httpStatus === 'number') {
    return (err as { httpStatus: number }).httpStatus;
  }
  return 503;
}

export async function getOrGenerateLanguageClip(
  rawClipKey: string,
): Promise<CachedLanguageAudio | null> {
  const clipKey = normalizeLanguageClipKey(rawClipKey);
  const spec = GUESS_LANGUAGE_SPECS_BY_KEY.get(clipKey);
  if (!spec) return null;

  const mem = memoryClipCache.get(clipKey);
  if (mem) return mem;

  const pending = inFlightClips.get(clipKey);
  if (pending) return pending;

  const task = generateAndCacheClip(spec).finally(() => {
    inFlightClips.delete(clipKey);
  });
  inFlightClips.set(clipKey, task);
  return task;
}

export async function getOrGenerateLanguageClipWav(rawClipKey: string): Promise<Buffer | null> {
  const clip = await getOrGenerateLanguageClip(rawClipKey);
  return clip ? clip.buffer : null;
}

export function sendAudioWithRangeSupport(
  req: Request,
  res: Response,
  audioBuffer: Buffer,
  mimeType: 'audio/mpeg' | 'audio/wav' = 'audio/mpeg',
): void {
  const total = audioBuffer.length;
  res.setHeader('Content-Type', mimeType);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'public, max-age=604800');

  const rangeHeader = typeof req.headers.range === 'string' ? req.headers.range.trim() : '';
  if (rangeHeader) {
    const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader);
    if (match) {
      const start = match[1] ? Number(match[1]) : 0;
      const end = match[2] ? Math.min(total - 1, Number(match[2])) : total - 1;
      if (
        Number.isInteger(start) &&
        Number.isInteger(end) &&
        start >= 0 &&
        end >= start &&
        start < total
      ) {
        const chunk = audioBuffer.subarray(start, end + 1);
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
        res.setHeader('Content-Length', chunk.length);
        res.send(chunk);
        return;
      }
      res.status(416);
      res.setHeader('Content-Range', `bytes */${total}`);
      res.end();
      return;
    }
  }

  res.status(200);
  res.setHeader('Content-Length', total);
  res.send(audioBuffer);
}

export function sendWavWithRangeSupport(req: Request, res: Response, wavBuffer: Buffer): void {
  sendAudioWithRangeSupport(req, res, wavBuffer, 'audio/wav');
}

const prewarmQueue: string[] = [];
const prewarmQueuedSet = new Set<string>();
let prewarmActive = false;

async function drainPrewarmQueue(): Promise<void> {
  if (prewarmActive) return;
  prewarmActive = true;
  try {
    while (prewarmQueue.length > 0) {
      const nextKey = prewarmQueue.shift();
      if (!nextKey) continue;
      prewarmQueuedSet.delete(nextKey);
      if (memoryClipCache.has(nextKey)) continue;
      try {
        await getOrGenerateLanguageClip(nextKey);
      } catch (err) {
        console.warn(`[language-audio] Prewarm skipped for ${nextKey}:`, err instanceof Error ? err.message : err);
      }
    }
  } finally {
    prewarmActive = false;
  }
}

export function prewarmLanguageClips(clipKeys: string[]): void {
  if (!getAudioAiClient()) return;
  for (const rawKey of clipKeys) {
    const clipKey = normalizeLanguageClipKey(rawKey);
    if (!GUESS_LANGUAGE_SPECS_BY_KEY.has(clipKey)) continue;
    if (memoryClipCache.has(clipKey) || prewarmQueuedSet.has(clipKey)) continue;
    prewarmQueuedSet.add(clipKey);
    prewarmQueue.push(clipKey);
  }
  if (prewarmQueue.length > 0) {
    void drainPrewarmQueue();
  }
}
