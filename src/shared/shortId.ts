export const SHORT_ID_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const SHORT_ID_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const SHORT_ID_REGEX = /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/;

function fnv1a32(input: string, seed = 0x811c9dc5): number {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

export function normalizeShortId(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().toUpperCase();
  return SHORT_ID_REGEX.test(trimmed) ? trimmed : undefined;
}

export function deriveShortIdFromSeed(seed: string, attempt = 0): string {
  const input = `${seed}#${attempt}`;
  const h1 = fnv1a32(input, 0x811c9dc5);
  const h2 = fnv1a32(input, 0x9e3779b1);

  const c0 = SHORT_ID_ALPHABET[h1 & 31];
  const c1 = SHORT_ID_ALPHABET[(h1 >>> 5) & 31];
  const c2 = SHORT_ID_ALPHABET[h2 & 31];
  const c3 = SHORT_ID_ALPHABET[(h2 >>> 5) & 31];

  const candidate = `${c0}${c1}${c2}${c3}`;
  if (/^\d{4}$/.test(candidate)) {
    const letter = SHORT_ID_LETTERS[((h1 >>> 12) ^ (h2 >>> 12)) % SHORT_ID_LETTERS.length];
    return `${letter}${c1}${c2}${c3}`;
  }
  return candidate;
}

export function allocateUniqueShortId(seed: string, seenShortIds: Set<string>): string {
  let attempt = 0;
  while (true) {
    const candidate = deriveShortIdFromSeed(seed, attempt);
    if (!seenShortIds.has(candidate)) {
      seenShortIds.add(candidate);
      return candidate;
    }
    attempt += 1;
  }
}

export function ensureUniqueShortIds<T extends { id: string; shortId?: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  let changed = false;

  const result = items.map((item) => {
    const existing = normalizeShortId(item.shortId);
    if (existing && !seen.has(existing)) {
      seen.add(existing);
      if (item.shortId === existing) {
        return item;
      }
      changed = true;
      return { ...item, shortId: existing };
    }
    changed = true;
    const shortId = allocateUniqueShortId(item.id, seen);
    return { ...item, shortId };
  });

  return changed ? result : items;
}
