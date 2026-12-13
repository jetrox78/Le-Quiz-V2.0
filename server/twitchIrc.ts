import WebSocket from 'ws';

export interface TwitchChatIncoming {
  twitchUserId: string;
  login: string;
  displayName: string;
  text: string;
}

export interface TwitchIrcClient {
  close: () => void;
}

interface TwitchIrcOptions {
  channelLogin: string;
  botLogin: string;
  accessToken: string;
  onMessage: (msg: TwitchChatIncoming) => void;
  onStatus: (connected: boolean, statusText: string) => void;
}

function parseIrcTags(rawTags: string): Record<string, string> {
  const tags: Record<string, string> = {};
  for (const pair of rawTags.split(';')) {
    const eq = pair.indexOf('=');
    if (eq <= 0) continue;
    const key = pair.slice(0, eq);
    const rawVal = pair.slice(eq + 1);
    tags[key] = rawVal
      .replace(/\\s/g, ' ')
      .replace(/\\:/g, ';')
      .replace(/\\\\/g, '\\')
      .replace(/\\r/g, '')
      .replace(/\\n/g, '');
  }
  return tags;
}

export function createTwitchIrcClient(options: TwitchIrcOptions): TwitchIrcClient {
  const channel = options.channelLogin.toLowerCase().replace(/^#/, '');
  const nick = options.botLogin.toLowerCase();

  let ws: WebSocket | null = null;
  let closedByCaller = false;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  let pongTimeout: ReturnType<typeof setTimeout> | null = null;
  let attempts = 0;

  const clearHeartbeat = () => {
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
    if (pongTimeout) {
      clearTimeout(pongTimeout);
      pongTimeout = null;
    }
  };

  const connect = () => {
    if (closedByCaller) return;
    clearHeartbeat();
    options.onStatus(false, `Connexion au chat #${channel}...`);

    const socket = new WebSocket('wss://irc-ws.chat.twitch.tv:443');
    ws = socket;
    let lineBuffer = '';

    socket.on('open', () => {
      attempts = 0;
      lineBuffer = '';
      socket.send('CAP REQ :twitch.tv/tags twitch.tv/commands');
      socket.send(`PASS oauth:${options.accessToken}`);
      socket.send(`NICK ${nick}`);
      socket.send(`JOIN #${channel}`);

      heartbeatTimer = setInterval(() => {
        if (closedByCaller || socket.readyState !== WebSocket.OPEN) return;
        socket.send('PING :lequiz');
        if (!pongTimeout) {
          pongTimeout = setTimeout(() => {
            if (!closedByCaller && ws === socket) {
              socket.terminate();
            }
          }, 12000);
        }
      }, 60000);
    });

    socket.on('message', (data) => {
      if (pongTimeout) {
        clearTimeout(pongTimeout);
        pongTimeout = null;
      }

      lineBuffer += data.toString('utf8');
      const lines = lineBuffer.split('\r\n');
      lineBuffer = lines.pop() ?? '';

      for (const line of lines) {
        if (!line) continue;

        if (line.startsWith('PING ')) {
          socket.send(`PONG ${line.slice(5)}`);
          continue;
        }

        if (line.includes(' PONG ')) {
          continue;
        }

        if (line === 'RECONNECT' || line.startsWith(':tmi.twitch.tv RECONNECT')) {
          options.onStatus(false, `Reconnexion demandée par Twitch (#${channel})...`);
          socket.close();
          return;
        }

        if (line.includes(' 366 ') || line.includes(` JOIN #${channel}`)) {
          options.onStatus(true, `Connecté en direct à #${channel}`);
          continue;
        }

        if (line.includes(' NOTICE ') && line.toLowerCase().includes('authentication failed')) {
          options.onStatus(false, 'Authentification Twitch expirée — reconnectez votre compte.');
          closedByCaller = true;
          clearHeartbeat();
          socket.close();
          return;
        }

        let rest = line;
        let tags: Record<string, string> = {};
        if (rest.startsWith('@')) {
          const spaceIdx = rest.indexOf(' ');
          if (spaceIdx === -1) continue;
          tags = parseIrcTags(rest.slice(1, spaceIdx));
          rest = rest.slice(spaceIdx + 1);
        }

        const privmsgMarker = ` PRIVMSG #${channel} :`;
        const privIdx = rest.indexOf(privmsgMarker);
        if (privIdx === -1) continue;

        const prefix = rest.slice(0, privIdx);
        const text = rest.slice(privIdx + privmsgMarker.length).trim();
        if (!text) continue;

        const bangIdx = prefix.indexOf('!');
        const login = (
          bangIdx > 1 ? prefix.slice(1, bangIdx) : prefix.replace(/^:/, '')
        ).toLowerCase();
        const displayName = (tags['display-name'] || login || 'Viewer').trim();
        const twitchUserId = (tags['user-id'] || login).trim();
        if (!twitchUserId) continue;

        options.onMessage({
          twitchUserId,
          login,
          displayName,
          text,
        });
      }
    });

    socket.on('error', () => {
      if (!closedByCaller) {
        options.onStatus(false, `Erreur de connexion au chat #${channel}`);
      }
    });

    socket.on('close', () => {
      clearHeartbeat();
      if (closedByCaller) return;
      attempts += 1;
      if (attempts > 30) {
        options.onStatus(false, `Chat #${channel} déconnecté.`);
        return;
      }
      const delayMs = Math.min(10000, 1000 * attempts);
      options.onStatus(false, `Reconnexion au chat #${channel}...`);
      reconnectTimer = setTimeout(connect, delayMs);
    });
  };

  connect();

  return {
    close: () => {
      closedByCaller = true;
      clearHeartbeat();
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
        ws.close();
      }
      ws = null;
    },
  };
}

function stripTwitchInvisibleChars(text: string): string {
  let clean = text;
  // Unwrap IRC /me ACTION messages (\x01ACTION ...\x01)
  if (clean.startsWith('\u0001ACTION ')) {
    clean = clean.slice(8);
    if (clean.endsWith('\u0001')) {
      clean = clean.slice(0, -1);
    }
  }
  return clean
    // Strip Unicode Tag characters (U+E0000-U+E007F, used by 7TV/Chatterino/Twitch anti-duplicate)
    .replace(/[\u{E0000}-\u{E007F}]/gu, '')
    // Strip zero-width & invisible formatting characters
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF\u034F\u061C\u180E]/g, '')
    .replace(/\u00A0/g, ' ')
    .trim();
}

function stripLeadingTwitchMentions(text: string): string {
  return text.replace(/^(?:@[a-zA-Z0-9_]+\s+)+/, '').trim();
}

export function parseTwitchQcmChoice(text: string, optionCount: number): number | null {
  const cleaned = stripLeadingTwitchMentions(stripTwitchInvisibleChars(text))
    .toLowerCase()
    .replace(/^[!/([{"'`\s]+/, '')
    .replace(/[).!?,;:\]}"'`\s]+$/, '')
    .trim();

  const map: Record<string, number> = {
    a: 0,
    '1': 0,
    b: 1,
    '2': 1,
    c: 2,
    '3': 2,
    d: 3,
    '4': 3,
  };

  const idx = map[cleaned];
  if (idx === undefined || idx >= optionCount) return null;
  return idx;
}

export function parseTwitchFreeAnswer(text: string): string | null {
  const trimmed = stripLeadingTwitchMentions(stripTwitchInvisibleChars(text));
  if (!trimmed) return null;

  const repMatch = trimmed.match(/^!(?:r|rep|reponse|réponse)\s+(.+)$/i);
  if (repMatch?.[1]) {
    return repMatch[1].trim().slice(0, 140) || null;
  }

  if (trimmed.startsWith('!') || trimmed.startsWith('/')) {
    return null;
  }

  return trimmed.slice(0, 140);
}

export function parseTwitchOrderChoice(text: string, itemCount: number): number[] | null {
  if (itemCount < 2 || itemCount > 9) return null;

  let cleaned = stripLeadingTwitchMentions(stripTwitchInvisibleChars(text));
  if (!cleaned) return null;

  const cmdMatch = cleaned.match(/^!(?:r|rep|reponse|réponse|ordre|order)\s+(.+)$/i);
  if (cmdMatch?.[1]) {
    cleaned = cmdMatch[1].trim();
  }

  // Strip leading !/# and trailing punctuation like ! or ?
  cleaned = cleaned.replace(/^[!#\s]+/, '').replace(/[!?.\s]+$/, '').trim();
  if (!cleaned) return null;

  // Reject messages containing letters/words so normal chat messages never accidentally match
  const allowedCharsRegex = new RegExp(`^[1-${itemCount}\\s,;:\\-_/|>→.#]+$`);
  if (!allowedCharsRegex.test(cleaned)) {
    return null;
  }

  const digits = cleaned.match(/\d/g);
  if (!digits || digits.length !== itemCount) {
    return null;
  }

  const seen = new Set<number>();
  const zeroBasedIndices: number[] = [];
  for (const d of digits) {
    const num = Number(d);
    if (!Number.isInteger(num) || num < 1 || num > itemCount || seen.has(num)) {
      return null;
    }
    seen.add(num);
    zeroBasedIndices.push(num - 1);
  }

  return zeroBasedIndices;
}
