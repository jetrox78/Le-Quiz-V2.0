import crypto from 'node:crypto';

const STATE_TTL_MS = 10 * 60 * 1000;
const MAX_PENDING_STATES = 1000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_SESSIONS = 5000;
const TICKET_TTL_MS = 30 * 1000;
const MAX_TICKETS = 2000;

export interface TwitchUserProfile {
  id: string;
  login: string;
  displayName: string;
  profileImageUrl: string;
}

export type OAuthFlowMode = 'popup' | 'redirect';

interface PendingStateEntry {
  nonceHash: string;
  mode: OAuthFlowMode;
  expiresAt: number;
}

export interface TwitchSessionEntry {
  accessToken: string;
  user: TwitchUserProfile;
  expiresAt: number;
}

interface SocketTicketEntry {
  sessionId: string;
  expiresAt: number;
}

const globalStore = globalThis as typeof globalThis & {
  __oauthPendingStates?: Map<string, PendingStateEntry>;
  __oauthSessions?: Map<string, TwitchSessionEntry>;
  __oauthSocketTickets?: Map<string, SocketTicketEntry>;
};

const pendingStates = (globalStore.__oauthPendingStates ??= new Map());
const sessions = (globalStore.__oauthSessions ??= new Map());
const socketTickets = (globalStore.__oauthSocketTickets ??= new Map());

export const STATE_COOKIE_NAME = 'oauth_state_nonce';
export const SESSION_COOKIE_NAME = 'oauth_session';

function parseOrigin(raw: string | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  try {
    return new URL(trimmed).origin;
  } catch {
    return null;
  }
}

export function getConfiguredOrigins(): string[] {
  const rawCandidates = [
    process.env['APP_URL'],
    process.env['CLIENT_ORIGIN'],
    process.env['RENDER_EXTERNAL_URL'],
    'https://le-quiz.fr',
  ];
  const origins: string[] = [];
  for (const raw of rawCandidates) {
    if (!raw) continue;
    for (const part of raw.split(',')) {
      const origin = parseOrigin(part);
      if (origin && !origins.includes(origin)) {
        origins.push(origin);
      }
    }
  }
  if (origins.length === 0) {
    origins.push('http://localhost:3000');
  }
  return origins;
}

export function getAppUrl(req?: { headers?: Record<string, string | string[] | undefined>; protocol?: string }): string {
  const origins = getConfiguredOrigins();
  if (req?.headers) {
    const rawHost = req.headers['x-forwarded-host'] ?? req.headers['host'];
    const host = Array.isArray(rawHost) ? rawHost[0] : rawHost;
    const rawProto = req.headers['x-forwarded-proto'];
    const proto = (Array.isArray(rawProto) ? rawProto[0] : rawProto)?.split(',')[0]?.trim() || req.protocol || 'https';
    if (host) {
      const requestOrigin = parseOrigin(`${proto}://${host.split(',')[0].trim()}`);
      if (requestOrigin && origins.includes(requestOrigin)) {
        return requestOrigin;
      }
    }
  }
  return origins[0];
}

export function getExpectedOrigin(): string {
  return getConfiguredOrigins()[0];
}

export function isAllowedRequestOrigin(originHeader: string | undefined): boolean {
  if (!originHeader) return false;
  const origin = parseOrigin(originHeader);
  return Boolean(origin && getConfiguredOrigins().includes(origin));
}

export function getRedirectUri(
  callbackPath = '/auth/callback',
  req?: { headers?: Record<string, string | string[] | undefined>; protocol?: string },
): string {
  return `${getAppUrl(req)}${callbackPath}`;
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function createOAuthState(mode: OAuthFlowMode = 'popup'): { state: string; nonce: string } {
  const now = Date.now();
  for (const [key, entry] of pendingStates.entries()) {
    if (entry.expiresAt <= now) pendingStates.delete(key);
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldestKey = pendingStates.keys().next().value;
    if (!oldestKey) break;
    pendingStates.delete(oldestKey);
  }
  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  pendingStates.set(state, {
    nonceHash: sha256Hex(nonce),
    mode,
    expiresAt: now + STATE_TTL_MS,
  });
  return { state, nonce };
}

export function popOAuthStateMode(incomingState: string | undefined): OAuthFlowMode {
  if (!incomingState) return 'popup';
  const entry = pendingStates.get(incomingState);
  if (!entry) return 'popup';
  pendingStates.delete(incomingState);
  return entry.mode;
}

export type OAuthStateCheckResult =
  | { ok: true; mode: OAuthFlowMode }
  | {
      ok: false;
      mode: OAuthFlowMode;
      reason: 'missing_state' | 'missing_cookie' | 'unknown_state' | 'expired' | 'nonce_mismatch';
    };

export function consumeOAuthStateDetailed(
  incomingState: string | undefined,
  cookieNonce: string | undefined,
): OAuthStateCheckResult {
  if (!incomingState) return { ok: false, mode: 'popup', reason: 'missing_state' };
  const entry = pendingStates.get(incomingState);
  if (!entry) return { ok: false, mode: 'popup', reason: 'unknown_state' };
  pendingStates.delete(incomingState);
  if (entry.expiresAt <= Date.now()) {
    return { ok: false, mode: entry.mode, reason: 'expired' };
  }
  if (!cookieNonce) {
    return { ok: false, mode: entry.mode, reason: 'missing_cookie' };
  }

  const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  const matches =
    expectedBuf.length === actualBuf.length &&
    crypto.timingSafeEqual(expectedBuf, actualBuf);
  return matches
    ? { ok: true, mode: entry.mode }
    : { ok: false, mode: entry.mode, reason: 'nonce_mismatch' };
}

export function consumeOAuthState(
  incomingState: string | undefined,
  cookieNonce: string | undefined,
): boolean {
  return consumeOAuthStateDetailed(incomingState, cookieNonce).ok;
}

export function saveTwitchSession(
  sessionId: string,
  accessToken: string,
  user: TwitchUserProfile,
): void {
  const now = Date.now();
  for (const [key, entry] of sessions.entries()) {
    if (entry.expiresAt <= now) sessions.delete(key);
  }
  while (sessions.size >= MAX_SESSIONS) {
    const oldestKey = sessions.keys().next().value;
    if (!oldestKey) break;
    sessions.delete(oldestKey);
  }
  sessions.set(sessionId, {
    accessToken,
    user,
    expiresAt: now + SESSION_TTL_MS,
  });
}

export function getTwitchSession(sessionId: string | undefined): TwitchSessionEntry | null {
  if (!sessionId) return null;
  const entry = sessions.get(sessionId);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    sessions.delete(sessionId);
    return null;
  }
  return entry;
}

export function deleteTwitchSession(sessionId: string | undefined): void {
  if (sessionId) sessions.delete(sessionId);
}

export function createSocketAuthTicket(sessionId: string): string {
  const now = Date.now();
  for (const [key, entry] of socketTickets.entries()) {
    if (entry.expiresAt <= now) socketTickets.delete(key);
  }
  while (socketTickets.size >= MAX_TICKETS) {
    const oldestKey = socketTickets.keys().next().value;
    if (!oldestKey) break;
    socketTickets.delete(oldestKey);
  }
  const ticket = crypto.randomBytes(24).toString('hex');
  socketTickets.set(ticket, {
    sessionId,
    expiresAt: now + TICKET_TTL_MS,
  });
  return ticket;
}

export function consumeSocketAuthTicket(ticket: string | undefined): string | null {
  if (!ticket) return null;
  const entry = socketTickets.get(ticket);
  if (!entry) return null;
  socketTickets.delete(ticket);
  if (entry.expiresAt <= Date.now()) return null;
  return entry.sessionId;
}

export function parseCookieHeader(
  cookieHeader: string | undefined,
): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderOAuthCallbackHtml(
  success: boolean,
  errorMessage?: string,
): string {
  const safeError = errorMessage || 'Connexion Twitch annulée ou échouée.';
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS' }
    : { type: 'OAUTH_AUTH_ERROR', error: safeError };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const titleText = success ? 'Connexion Twitch réussie' : 'Connexion Twitch impossible';
  const statusText = success
    ? 'Cette fenêtre va se fermer automatiquement.'
    : escapeHtml(safeError);

  return `<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Connexion Twitch — Le Quiz</title>
    <style>
      body { font-family: system-ui, -apple-system, sans-serif; background: #090C15; color: #F8FAFC; display: grid; place-items: center; min-height: 100vh; margin: 0; padding: 24px; text-align: center; }
      .card { max-width: 420px; background: #121524; border: 1px solid rgba(145, 70, 255, 0.35); border-radius: 16px; padding: 24px; }
      h1 { font-size: 18px; margin: 0 0 10px; color: ${success ? '#34D399' : '#FDA4AF'}; }
      p { margin: 0 0 16px; line-height: 1.5; font-size: 14px; color: #CBD5E1; }
      .actions { display: flex; justify-content: center; gap: 10px; flex-wrap: wrap; }
      button, a { display: inline-flex; align-items: center; justify-content: center; padding: 10px 16px; border-radius: 10px; font-weight: 700; font-size: 13px; text-decoration: none; cursor: pointer; border: 1px solid rgba(255,255,255,0.16); background: #9146FF; color: #fff; }
      .secondary { background: rgba(255,255,255,0.06); color: #E2E8F0; }
    </style>
  </head>
  <body>
    <div class="card">
      <h1>${titleText}</h1>
      <p id="status-msg">${statusText}</p>
      <div class="actions">
        ${success ? '<a href="/" class="secondary">Ouvrir Le Quiz ici</a>' : ''}
        <button type="button" onclick="window.close()">Fermer la fenêtre</button>
      </div>
    </div>
    <script>
      (function () {
        var msg = ${safeJson};
        var isSuccess = ${success ? 'true' : 'false'};
        var canMessageSameOriginOpener = false;
        try {
          canMessageSameOriginOpener = Boolean(
            window.opener &&
            !window.opener.closed &&
            window.opener.location.origin === window.location.origin
          );
        } catch (e) {
          canMessageSameOriginOpener = false;
        }

        if (canMessageSameOriginOpener) {
          try {
            window.opener.postMessage(msg, window.location.origin);
            window.close();
            return;
          } catch (e) {}
        }

        if (isSuccess && !window.opener) {
          window.location.href = '/';
          return;
        }

        if (isSuccess && window.opener) {
          var el = document.getElementById('status-msg');
          if (el) {
            el.textContent = "Connexion réussie, mais l’onglet principal utilise une autre adresse. Cliquez sur « Ouvrir Le Quiz ici » pour continuer connecté.";
          }
        }
      })();
    </script>
  </body>
</html>`;
}
