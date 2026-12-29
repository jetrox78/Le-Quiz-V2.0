import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { GetObjectCommand, HeadObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { GUESS_LANGUAGE_SPECS_BY_KEY } from '../src/shared/guessLanguageQuestions.ts';
import { getR2Config, getR2S3Client } from './movieFramesR2.ts';
import type { R2Config } from './movieFramesR2.ts';

interface LanguageR2Manifest {
  version: number;
  keys: Record<string, string>; // "<clipKey>" -> "audio/<hmac>.mp3|.wav"
}

const MANIFEST_OBJECT_KEY = 'audio/_manifest.json';
const LOCAL_MANIFEST_PATH = path.resolve(process.cwd(), '.cache', 'language-audio-r2-manifest.json');
const SYNC_CONCURRENCY = 6;

const syncedKeys = new Map<string, string>();
let syncRunning = false;
let syncStarted = false;

function normalizeClipKey(raw: string): string {
  return raw
    .trim()
    .replace(/\.(wav|mp3)$/i, '')
    .toLowerCase();
}

function buildOpaqueAudioObjectKey(
  cfg: R2Config,
  clipKey: string,
  ext: 'mp3' | 'wav',
): string {
  const digest = crypto
    .createHmac('sha256', cfg.salt)
    .update(`lang-audio:${clipKey}`)
    .digest('hex')
    .slice(0, 32);
  return `audio/${digest}.${ext}`;
}

export function getLanguageClipR2Url(rawClipKey: string): string | null {
  const cfg = getR2Config();
  if (!cfg) return null;
  const clipKey = normalizeClipKey(rawClipKey);
  const objectKey = syncedKeys.get(clipKey);
  if (!objectKey) return null;
  return `${cfg.publicUrl}/${objectKey}`;
}

function loadLocalManifest(): Record<string, string> {
  try {
    if (!fs.existsSync(LOCAL_MANIFEST_PATH)) return {};
    const parsed = JSON.parse(
      fs.readFileSync(LOCAL_MANIFEST_PATH, 'utf-8'),
    ) as Partial<LanguageR2Manifest>;
    if (parsed && typeof parsed.keys === 'object' && parsed.keys) {
      return parsed.keys;
    }
  } catch {
    // ignore corrupt manifest
  }
  return {};
}

function saveLocalManifest(): void {
  try {
    fs.mkdirSync(path.dirname(LOCAL_MANIFEST_PATH), { recursive: true });
    const payload: LanguageR2Manifest = {
      version: 1,
      keys: Object.fromEntries(syncedKeys.entries()),
    };
    fs.writeFileSync(LOCAL_MANIFEST_PATH, JSON.stringify(payload), 'utf-8');
  } catch {
    // ignore read-only fs errors
  }
}

async function loadRemoteManifest(bucketName: string, cfg: R2Config): Promise<Record<string, string>> {
  try {
    const client = getR2S3Client(cfg);
    const res = await client.send(
      new GetObjectCommand({ Bucket: bucketName, Key: MANIFEST_OBJECT_KEY }),
    );
    const body = await res.Body?.transformToString('utf-8');
    if (!body) return {};
    const parsed = JSON.parse(body) as Partial<LanguageR2Manifest>;
    if (parsed && typeof parsed.keys === 'object' && parsed.keys) {
      return parsed.keys;
    }
  } catch {
    // manifest does not exist yet
  }
  return {};
}

async function saveRemoteManifest(cfg: R2Config): Promise<void> {
  try {
    const client = getR2S3Client(cfg);
    const payload: LanguageR2Manifest = {
      version: 1,
      keys: Object.fromEntries(syncedKeys.entries()),
    };
    await client.send(
      new PutObjectCommand({
        Bucket: cfg.bucketName,
        Key: MANIFEST_OBJECT_KEY,
        Body: Buffer.from(JSON.stringify(payload), 'utf-8'),
        ContentType: 'application/json',
        CacheControl: 'private, max-age=60',
      }),
    );
  } catch (err) {
    console.warn('[language-audio-r2] failed to save remote manifest:', err);
  }
}

function findLocalAudioFile(clipKey: string): { filePath: string; ext: 'mp3' | 'wav'; mimeType: 'audio/mpeg' | 'audio/wav' } | null {
  const dirs = [
    path.resolve(process.cwd(), 'public', 'media', 'language'),
    path.resolve(process.cwd(), 'dist', 'media', 'language'),
    path.resolve(process.cwd(), '.cache', 'language-audio'),
  ];
  for (const dir of dirs) {
    const mp3Path = path.join(dir, `${clipKey}.mp3`);
    if (fs.existsSync(mp3Path)) {
      return { filePath: mp3Path, ext: 'mp3', mimeType: 'audio/mpeg' };
    }
  }
  for (const dir of dirs) {
    const wavPath = path.join(dir, `${clipKey}.wav`);
    if (fs.existsSync(wavPath)) {
      return { filePath: wavPath, ext: 'wav', mimeType: 'audio/wav' };
    }
  }
  return null;
}

export async function uploadLanguageClipToR2(
  rawClipKey: string,
  buffer: Buffer,
  mimeType: 'audio/mpeg' | 'audio/wav',
): Promise<string | null> {
  const cfg = getR2Config();
  if (!cfg) return null;
  const clipKey = normalizeClipKey(rawClipKey);
  const existing = syncedKeys.get(clipKey);
  if (existing) return `${cfg.publicUrl}/${existing}`;

  const ext = mimeType === 'audio/mpeg' ? 'mp3' : 'wav';
  const objectKey = buildOpaqueAudioObjectKey(cfg, clipKey, ext);
  try {
    const client = getR2S3Client(cfg);
    await client.send(
      new PutObjectCommand({
        Bucket: cfg.bucketName,
        Key: objectKey,
        Body: buffer,
        ContentType: mimeType,
        CacheControl: 'public, max-age=31536000, immutable',
      }),
    );
    syncedKeys.set(clipKey, objectKey);
    return `${cfg.publicUrl}/${objectKey}`;
  } catch (err) {
    console.warn(`[language-audio-r2] upload failed for ${clipKey}:`, err);
    return null;
  }
}

export function initLanguageAudioR2Sync(): void {
  if (syncStarted || syncRunning) return;
  const cfg = getR2Config();
  if (!cfg) return;

  syncStarted = true;
  syncRunning = true;

  void (async () => {
    const client = getR2S3Client(cfg);
    try {
      for (const [k, v] of Object.entries(loadLocalManifest())) {
        syncedKeys.set(k, v);
      }
      for (const [k, v] of Object.entries(await loadRemoteManifest(cfg.bucketName, cfg))) {
        syncedKeys.set(k, v);
      }

      const pending: Array<{
        clipKey: string;
        filePath: string;
        mimeType: 'audio/mpeg' | 'audio/wav';
        objectKey: string;
      }> = [];

      for (const clipKey of GUESS_LANGUAGE_SPECS_BY_KEY.keys()) {
        const local = findLocalAudioFile(clipKey);
        if (!local) continue;
        const expectedKey = buildOpaqueAudioObjectKey(cfg, clipKey, local.ext);
        if (syncedKeys.get(clipKey) === expectedKey) continue;
        pending.push({
          clipKey,
          filePath: local.filePath,
          mimeType: local.mimeType,
          objectKey: expectedKey,
        });
      }

      if (pending.length === 0) {
        saveLocalManifest();
        console.log(`[language-audio-r2] all ${syncedKeys.size} clips already synced on R2.`);
        return;
      }

      console.log(
        `[language-audio-r2] starting background sync of ${pending.length} language audio clips to R2 bucket "${cfg.bucketName}"...`,
      );

      let uploaded = 0;
      let skipped = 0;
      let failed = 0;
      let cursor = 0;

      const worker = async () => {
        while (cursor < pending.length) {
          const idx = cursor;
          cursor += 1;
          const job = pending[idx];

          try {
            await client.send(
              new HeadObjectCommand({ Bucket: cfg.bucketName, Key: job.objectKey }),
            );
            syncedKeys.set(job.clipKey, job.objectKey);
            skipped += 1;
            continue;
          } catch {
            // object not yet on R2
          }

          try {
            const buffer = await fsp.readFile(job.filePath);
            if (buffer.byteLength === 0) {
              failed += 1;
              continue;
            }
            const url = await uploadLanguageClipToR2(job.clipKey, buffer, job.mimeType);
            if (url) uploaded += 1;
            else failed += 1;
          } catch {
            failed += 1;
          }
        }
      };

      await Promise.all(Array.from({ length: SYNC_CONCURRENCY }, () => worker()));
      saveLocalManifest();
      await saveRemoteManifest(cfg);
      console.log(
        `[language-audio-r2] sync complete: ${uploaded} uploaded, ${skipped} already present, ${failed} failed (total synced: ${syncedKeys.size}).`,
      );
    } catch (err) {
      console.warn('[language-audio-r2] background sync error:', err);
    } finally {
      syncRunning = false;
    }
  })();
}
