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
import { SERIES_FRAMES_CATALOG } from './seriesFramesCatalog.ts';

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
  keys: Record<string, string>; // "<frameId>:<frameIndex>" -> "frames/<hmac>.webp" or "series/<hmac>.webp"
}

const MOVIE_MANIFEST_OBJECT_KEY = 'frames/_manifest.json';
const MOVIE_LOCAL_MANIFEST_PATH = path.resolve(
  process.cwd(),
  '.cache',
  'movie-frames-r2-manifest.json',
);

const SERIES_MANIFEST_OBJECT_KEY = 'series/_manifest.json';
const SERIES_LOCAL_MANIFEST_PATH = path.resolve(
  process.cwd(),
  '.cache',
  'series-frames-r2-manifest.json',
);
const SERIES_CROP_VERSION = 'series-crop-v2';

const SYNC_CONCURRENCY = 4;

let cachedConfig: R2Config | null | undefined;
let s3Client: S3Client | null = null;
let syncedMovieKeys = new Map<string, string>();
let syncedSeriesKeys = new Map<string, string>();
let syncRunning = false;
let syncStarted = false;

function isSeriesId(frameId: string): boolean {
  return frameId.startsWith('sf-');
}

function getStore(frameId: string): {
  synced: Map<string, string>;
  localPath: string;
  remoteKey: string;
} {
  if (isSeriesId(frameId)) {
    return {
      synced: syncedSeriesKeys,
      localPath: SERIES_LOCAL_MANIFEST_PATH,
      remoteKey: SERIES_MANIFEST_OBJECT_KEY,
    };
  }
  return {
    synced: syncedMovieKeys,
    localPath: MOVIE_LOCAL_MANIFEST_PATH,
    remoteKey: MOVIE_MANIFEST_OBJECT_KEY,
  };
}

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
  frameId: string,
  frameIndex: number,
): string {
  if (isSeriesId(frameId)) {
    const digest = crypto
      .createHmac('sha256', cfg.salt)
      .update(`${SERIES_CROP_VERSION}:${frameId}:${frameIndex}`)
      .digest('hex')
      .slice(0, 32);
    return `series/${digest}.webp`;
  }
  const digest = crypto
    .createHmac('sha256', cfg.salt)
    .update(`${frameId}:${frameIndex}`)
    .digest('hex')
    .slice(0, 32);
  return `frames/${digest}.webp`;
}

/**
 * Returns the public Cloudflare R2 URL for an already-uploaded frame, or null if R2 is
 * not configured or this frame has not finished uploading yet.
 */
export function getMovieFrameR2Url(frameId: string, frameIndex: number): string | null {
  const cfg = getR2Config();
  if (!cfg) return null;
  const cacheKey = `${frameId}:${frameIndex}`;
  const { synced } = getStore(frameId);
  const objectKey = synced.get(cacheKey);
  if (!objectKey) return null;
  return `${cfg.publicUrl}/${objectKey}`;
}

function loadLocalManifest(localPath: string): Record<string, string> {
  try {
    if (!fs.existsSync(localPath)) return {};
    const parsed = JSON.parse(fs.readFileSync(localPath, 'utf-8')) as Partial<R2Manifest>;
    if (parsed && typeof parsed.keys === 'object' && parsed.keys) {
      return parsed.keys;
    }
  } catch {
    // ignore corrupt local manifest
  }
  return {};
}

function saveLocalManifest(localPath: string, keys: Map<string, string>): void {
  try {
    const dir = path.dirname(localPath);
    fs.mkdirSync(dir, { recursive: true });
    const payload: R2Manifest = {
      version: 1,
      keys: Object.fromEntries(keys.entries()),
    };
    fs.writeFileSync(localPath, JSON.stringify(payload), 'utf-8');
  } catch {
    // ignore write error on read-only fs
  }
}

async function loadRemoteManifest(
  client: S3Client,
  bucketName: string,
  remoteKey: string,
): Promise<Record<string, string>> {
  try {
    const res = await client.send(
      new GetObjectCommand({ Bucket: bucketName, Key: remoteKey }),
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
  remoteKey: string,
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
        Key: remoteKey,
        Body: Buffer.from(JSON.stringify(payload), 'utf-8'),
        ContentType: 'application/json',
        CacheControl: 'private, max-age=60',
      }),
    );
  } catch (err) {
    console.warn(`[movie-frames-r2] failed to save remote manifest ${remoteKey}:`, err);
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
  frameId: string,
  frameIndex: number,
  webpBuffer: Buffer,
): Promise<string | null> {
  const cfg = getR2Config();
  if (!cfg) return null;
  const cacheKey = `${frameId}:${frameIndex}`;
  const { synced } = getStore(frameId);
  const existing = synced.get(cacheKey);
  const expectedKey = buildOpaqueFrameObjectKey(cfg, frameId, frameIndex);
  if (existing === expectedKey) return `${cfg.publicUrl}/${existing}`;

  try {
    const client = getS3Client(cfg);
    await client.send(
      new PutObjectCommand({
        Bucket: cfg.bucketName,
        Key: expectedKey,
        Body: webpBuffer,
        ContentType: 'image/webp',
        CacheControl: 'public, max-age=31536000, immutable',
      }),
    );
    synced.set(cacheKey, expectedKey);
    return `${cfg.publicUrl}/${expectedKey}`;
  } catch (err) {
    console.warn(`[movie-frames-r2] upload failed for ${cacheKey}:`, err);
    return null;
  }
}

async function syncCatalogGroup(
  client: S3Client,
  cfg: R2Config,
  label: string,
  entries: Array<{ id: string; frames: string[] }>,
  synced: Map<string, string>,
  localPath: string,
  remoteKey: string,
  fetchOptimizedFrame: (
    frameId: string,
    frameIndex: number,
  ) => Promise<{ buffer: Buffer; contentType: string } | null>,
): Promise<void> {
  const localEntries = loadLocalManifest(localPath);
  for (const [k, v] of Object.entries(localEntries)) {
    synced.set(k, v);
  }

  const remoteEntries = await loadRemoteManifest(client, cfg.bucketName, remoteKey);
  for (const [k, v] of Object.entries(remoteEntries)) {
    synced.set(k, v);
  }

  const pending: Array<{ frameId: string; frameIndex: number; objectKey: string }> = [];
  for (const item of entries) {
    for (let i = 0; i < item.frames.length; i += 1) {
      const cacheKey = `${item.id}:${i}`;
      const expectedKey = buildOpaqueFrameObjectKey(cfg, item.id, i);
      if (synced.get(cacheKey) === expectedKey) continue;
      pending.push({ frameId: item.id, frameIndex: i, objectKey: expectedKey });
    }
  }

  if (pending.length === 0) {
    saveLocalManifest(localPath, synced);
    console.log(`[${label}-r2] all ${synced.size} frames already synced on R2.`);
    return;
  }

  console.log(
    `[${label}-r2] starting background sync of ${pending.length} frames to R2 bucket "${cfg.bucketName}"...`,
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
      const cacheKey = `${job.frameId}:${job.frameIndex}`;

      const alreadyExists = await objectExistsOnR2(client, cfg.bucketName, job.objectKey);
      if (alreadyExists) {
        synced.set(cacheKey, job.objectKey);
        skipped += 1;
        continue;
      }

      const img = await fetchOptimizedFrame(job.frameId, job.frameIndex);
      if (!img) {
        failed += 1;
        continue;
      }

      const url = await uploadFrameToR2(job.frameId, job.frameIndex, img.buffer);
      if (url) {
        uploaded += 1;
        if (uploaded % 25 === 0) {
          saveLocalManifest(localPath, synced);
          await saveRemoteManifest(client, cfg.bucketName, remoteKey, synced);
        }
      } else {
        failed += 1;
      }
    }
  };

  await Promise.all(Array.from({ length: SYNC_CONCURRENCY }, () => worker()));
  saveLocalManifest(localPath, synced);
  await saveRemoteManifest(client, cfg.bucketName, remoteKey, synced);
  console.log(
    `[${label}-r2] sync complete: ${uploaded} uploaded, ${skipped} already present, ${failed} failed (total synced: ${synced.size}).`,
  );
}

export function startMovieFramesR2BackgroundSync(
  fetchOptimizedFrame: (
    frameId: string,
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
      await syncCatalogGroup(
        client,
        cfg,
        'movie-frames',
        MOVIE_FRAMES_CATALOG,
        syncedMovieKeys,
        MOVIE_LOCAL_MANIFEST_PATH,
        MOVIE_MANIFEST_OBJECT_KEY,
        fetchOptimizedFrame,
      );
      await syncCatalogGroup(
        client,
        cfg,
        'series-frames',
        SERIES_FRAMES_CATALOG,
        syncedSeriesKeys,
        SERIES_LOCAL_MANIFEST_PATH,
        SERIES_MANIFEST_OBJECT_KEY,
        fetchOptimizedFrame,
      );
    } catch (err) {
      console.warn('[movie-frames-r2] background sync error:', err);
    } finally {
      syncRunning = false;
    }
  })();
}
