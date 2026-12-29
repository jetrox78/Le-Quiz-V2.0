import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { MOVIE_FRAMES_CATALOG } from './movieFramesCatalog.ts';

export interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  publicUrl: string;
  salt: string;
}

interface R2Manifest {
  version: number;
  keys: Record<string, string>; // "<movieId>:<frameIndex>" -> "frames/<hmac>.webp"
}

const MANIFEST_OBJECT_KEY = 'frames/_manifest.json';
const LOCAL_MANIFEST_PATH = path.resolve(process.cwd(), '.cache', 'movie-frames-r2-manifest.json');
const SYNC_CONCURRENCY = 4;

let cachedConfig: R2Config | null | undefined;
let s3Client: S3Client | null = null;
let syncedKeys = new Map<string, string>();
let syncRunning = false;
let syncStarted = false;

function normalizePublicUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function getR2Config(): R2Config | null {
  if (cachedConfig !== undefined) return cachedConfig;
  const accountId = process.env['R2_ACCOUNT_ID']?.trim() || '';
  const accessKeyId = process.env['R2_ACCESS_KEY_ID']?.trim() || '';
  const secretAccessKey = process.env['R2_SECRET_ACCESS_KEY']?.trim() || '';
  const bucketName = process.env['R2_BUCKET_NAME']?.trim() || '';
  const publicUrl = normalizePublicUrl(
    process.env['R2_PUBLIC_URL'] || process.env['R2_PUBLIC_BASE_URL'] || '',
  );

  if (!accountId || !accessKeyId || !secretAccessKey || !bucketName || !publicUrl) {
    cachedConfig = null;
    return null;
  }

  const salt =
    process.env['R2_FRAME_SALT']?.trim() ||
    crypto.createHash('sha256').update(`lequiz-r2:${secretAccessKey}`).digest('hex');

  cachedConfig = {
    accountId,
    accessKeyId,
    secretAccessKey,
    bucketName,
    publicUrl,
    salt,
  };
  return cachedConfig;
}

export function getR2S3Client(cfg: R2Config): S3Client {
  if (s3Client) return s3Client;
  s3Client = new S3Client({
    region: 'auto',
    endpoint: `https://${cfg.accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
    },
  });
  return s3Client;
}
const getS3Client = getR2S3Client;

export function buildOpaqueFrameObjectKey(
  cfg: R2Config,
  movieId: string,
  frameIndex: number,
): string {
  const digest = crypto
    .createHmac('sha256', cfg.salt)
    .update(`${movieId}:${frameIndex}`)
    .digest('hex')
    .slice(0, 32);
  return `frames/${digest}.webp`;
}

/**
 * Returns the public Cloudflare R2 URL for an already-uploaded frame, or null if R2 is
 * not configured or this frame has not finished uploading yet.
 */
export function getMovieFrameR2Url(movieId: string, frameIndex: number): string | null {
  const cfg = getR2Config();
  if (!cfg) return null;
  const cacheKey = `${movieId}:${frameIndex}`;
  const objectKey = syncedKeys.get(cacheKey);
  if (!objectKey) return null;
  return `${cfg.publicUrl}/${objectKey}`;
}

function loadLocalManifest(): Record<string, string> {
  try {
    if (!fs.existsSync(LOCAL_MANIFEST_PATH)) return {};
    const parsed = JSON.parse(fs.readFileSync(LOCAL_MANIFEST_PATH, 'utf-8')) as Partial<R2Manifest>;
    if (parsed && typeof parsed.keys === 'object' && parsed.keys) {
      return parsed.keys;
    }
  } catch {
    // ignore corrupt local manifest
  }
  return {};
}

function saveLocalManifest(keys: Map<string, string>): void {
  try {
    const dir = path.dirname(LOCAL_MANIFEST_PATH);
    fs.mkdirSync(dir, { recursive: true });
    const payload: R2Manifest = {
      version: 1,
      keys: Object.fromEntries(keys.entries()),
    };
    fs.writeFileSync(LOCAL_MANIFEST_PATH, JSON.stringify(payload), 'utf-8');
  } catch {
    // ignore write error on read-only fs
  }
}

async function loadRemoteManifest(client: S3Client, bucketName: string): Promise<Record<string, string>> {
  try {
    const res = await client.send(
      new GetObjectCommand({ Bucket: bucketName, Key: MANIFEST_OBJECT_KEY }),
    );
    const body = await res.Body?.transformToString('utf-8');
    if (!body) return {};
    const parsed = JSON.parse(body) as Partial<R2Manifest>;
    if (parsed && typeof parsed.keys === 'object' && parsed.keys) {
      return parsed.keys;
    }
  } catch {
    // manifest does not exist yet
  }
  return {};
}

async function saveRemoteManifest(
  client: S3Client,
  bucketName: string,
  keys: Map<string, string>,
): Promise<void> {
  try {
    const payload: R2Manifest = {
      version: 1,
      keys: Object.fromEntries(keys.entries()),
    };
    await client.send(
      new PutObjectCommand({
        Bucket: bucketName,
        Key: MANIFEST_OBJECT_KEY,
        Body: Buffer.from(JSON.stringify(payload), 'utf-8'),
        ContentType: 'application/json',
        CacheControl: 'private, max-age=60',
      }),
    );
  } catch (err) {
    console.warn('[movie-frames-r2] failed to save remote manifest:', err);
  }
}

async function objectExistsOnR2(
  client: S3Client,
  bucketName: string,
  key: string,
): Promise<boolean> {
  try {
    await client.send(new HeadObjectCommand({ Bucket: bucketName, Key: key }));
    return true;
  } catch {
    return false;
  }
}

export async function uploadFrameToR2(
  movieId: string,
  frameIndex: number,
  webpBuffer: Buffer,
): Promise<string | null> {
  const cfg = getR2Config();
  if (!cfg) return null;
  const cacheKey = `${movieId}:${frameIndex}`;
  const existing = syncedKeys.get(cacheKey);
  if (existing) return `${cfg.publicUrl}/${existing}`;

  const objectKey = buildOpaqueFrameObjectKey(cfg, movieId, frameIndex);
  try {
    const client = getS3Client(cfg);
    await client.send(
      new PutObjectCommand({
        Bucket: cfg.bucketName,
        Key: objectKey,
        Body: webpBuffer,
        ContentType: 'image/webp',
        CacheControl: 'public, max-age=31536000, immutable',
      }),
    );
    syncedKeys.set(cacheKey, objectKey);
    return `${cfg.publicUrl}/${objectKey}`;
  } catch (err) {
    console.warn(`[movie-frames-r2] upload failed for ${cacheKey}:`, err);
    return null;
  }
}

export function startMovieFramesR2BackgroundSync(
  fetchOptimizedFrame: (
    movieId: string,
    frameIndex: number,
  ) => Promise<{ buffer: Buffer; contentType: string } | null>,
): void {
  if (syncStarted || syncRunning) return;
  const cfg = getR2Config();
  if (!cfg) return;

  syncStarted = true;
  syncRunning = true;

  void (async () => {
    const client = getS3Client(cfg);
    try {
      // Load local manifest immediately for instant URL redirects while verifying remote
      const localEntries = loadLocalManifest();
      for (const [k, v] of Object.entries(localEntries)) {
        syncedKeys.set(k, v);
      }

      const remoteEntries = await loadRemoteManifest(client, cfg.bucketName);
      for (const [k, v] of Object.entries(remoteEntries)) {
        syncedKeys.set(k, v);
      }

      // Build list of missing frames (also re-sync if key salt changed)
      const pending: Array<{ movieId: string; frameIndex: number; objectKey: string }> = [];
      for (const movie of MOVIE_FRAMES_CATALOG) {
        for (let i = 0; i < movie.frames.length; i += 1) {
          const cacheKey = `${movie.id}:${i}`;
          const expectedKey = buildOpaqueFrameObjectKey(cfg, movie.id, i);
          if (syncedKeys.get(cacheKey) === expectedKey) continue;
          pending.push({ movieId: movie.id, frameIndex: i, objectKey: expectedKey });
        }
      }

      if (pending.length === 0) {
        saveLocalManifest(syncedKeys);
        console.log(`[movie-frames-r2] all ${syncedKeys.size} frames already synced on R2.`);
        return;
      }

      console.log(
        `[movie-frames-r2] starting background sync of ${pending.length} movie frames to R2 bucket "${cfg.bucketName}"...`,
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
          const cacheKey = `${job.movieId}:${job.frameIndex}`;

          const alreadyExists = await objectExistsOnR2(client, cfg.bucketName, job.objectKey);
          if (alreadyExists) {
            syncedKeys.set(cacheKey, job.objectKey);
            skipped += 1;
            continue;
          }

          const img = await fetchOptimizedFrame(job.movieId, job.frameIndex);
          if (!img) {
            failed += 1;
            continue;
          }

          const url = await uploadFrameToR2(job.movieId, job.frameIndex, img.buffer);
          if (url) {
            uploaded += 1;
            // Periodically persist manifest so restarts resume smoothly
            if (uploaded % 25 === 0) {
              saveLocalManifest(syncedKeys);
              await saveRemoteManifest(client, cfg.bucketName, syncedKeys);
            }
          } else {
            failed += 1;
          }
        }
      };

      await Promise.all(Array.from({ length: SYNC_CONCURRENCY }, () => worker()));
      saveLocalManifest(syncedKeys);
      await saveRemoteManifest(client, cfg.bucketName, syncedKeys);
      console.log(
        `[movie-frames-r2] sync complete: ${uploaded} uploaded, ${skipped} already present, ${failed} failed (total synced: ${syncedKeys.size}).`,
      );
    } catch (err) {
      console.warn('[movie-frames-r2] background sync error:', err);
    } finally {
      syncRunning = false;
    }
  })();
}
