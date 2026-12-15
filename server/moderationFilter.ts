export interface ModerationResult {
  allowed: boolean;
  reason?: string;
}

const INVISIBLE_UNICODE_REGEX =
  /[\u0000-\u001F\u007F-\u009F\u034F\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF\u{E0000}-\u{E007F}]/gu;

/**
 * Strips invisible zero-width/control characters, normalizes whitespace, and caps length.
 */
export function sanitizeUserText(input: unknown, maxLen: number): string {
  const cleaned = String(input ?? '')
    .replace(INVISIBLE_UNICODE_REGEX, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (maxLen <= 0) return '';
  return cleaned.slice(0, maxLen).trim();
}

const HOMOGLYPH_MAP: Record<string, string> = {
  а: 'a',
  à: 'a',
  á: 'a',
  â: 'a',
  ä: 'a',
  ã: 'a',
  å: 'a',
  е: 'e',
  è: 'e',
  é: 'e',
  ê: 'e',
  ë: 'e',
  і: 'i',
  ì: 'i',
  í: 'i',
  î: 'i',
  ï: 'i',
  о: 'o',
  ò: 'o',
  ó: 'o',
  ô: 'o',
  ö: 'o',
  õ: 'o',
  ø: 'o',
  р: 'p',
  с: 'c',
  ç: 'c',
  х: 'x',
  у: 'y',
  ý: 'y',
  ÿ: 'y',
  к: 'k',
  м: 'm',
  т: 't',
  ñ: 'n',
  ß: 'ss',
};

const LEET_MAP: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '8': 'b',
  '@': 'a',
  $: 's',
  '!': 'i',
  '€': 'e',
};

function stripDiacriticsAndHomoglyphs(input: string): string {
  const stripped = input
    .replace(INVISIBLE_UNICODE_REGEX, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  let out = '';
  for (const ch of stripped) {
    out += HOMOGLYPH_MAP[ch] ?? ch;
  }
  return out;
}

function applyLeet(input: string): string {
  let out = '';
  for (const ch of input) {
    out += LEET_MAP[ch] ?? ch;
  }
  return out;
}

function collapseRuns(input: string, maxRepeat: number): string {
  const pattern = maxRepeat === 1 ? /(.)\1+/g : /(.)\1{2,}/g;
  const repl = maxRepeat === 1 ? '$1' : '$1$1';
  return input.replace(pattern, repl);
}

/**
 * Exact-token banned terms (checked on whole words, CamelCase-split tokens,
 * punctuation-stripped tokens like "p.u.t.e", and spaced single-letter runs like "f d p").
 * Prevents Scunthorpe false positives on normal words (concombre, culture, habite, technique, etc.).
 */
const EXACT_BANNED_WORDS = new Set([
  // French profanity / insults / slang
  'con',
  'cons',
  'conne',
  'connes',
  'conard',
  'connard',
  'connards',
  'connasse',
  'connasses',
  'conasse',
  'cul',
  'culs',
  'pute',
  'putes',
  'ptain',
  'putain',
  'putains',
  'salop',
  'salops',
  'salope',
  'salopes',
  'salopard',
  'salopards',
  'fdp',
  'ntm',
  'ftg',
  'tg',
  'pd',
  'pds',
  'pede',
  'pedes',
  'tapette',
  'tapettes',
  'tafiole',
  'tafioles',
  'tarlouze',
  'tarlouzes',
  'gouine',
  'gouines',
  'encule',
  'encules',
  'enculee',
  'enculees',
  'enculer',
  'enculeur',
  'batard',
  'batards',
  'batarde',
  'bastard',
  'bastards',
  'petasse',
  'petasses',
  'pouffiasse',
  'poufiasse',
  'grognasse',
  'merde',
  'merdes',
  'merdeux',
  'merdeuse',
  'merdique',
  'emmerde',
  'emmerder',
  'emmerdeur',
  'bite',
  'bites',
  'biite',
  'zgeg',
  'zeub',
  'zob',
  'chibre',
  'schnek',
  'suce',
  'suceur',
  'suceuse',
  'branle',
  'branler',
  'branleur',
  'branleuse',
  'branlette',
  'couille',
  'couilles',
  'couillon',
  'couillonne',
  'nique',
  'niquer',
  'niques',
  'nik',
  'nike',
  'trouduc',
  'mongol',
  'mongole',
  'mongols',
  'mongolien',
  'mongolienne',
  'trisomique',
  'viol',
  'violer',
  'violeur',
  'violeuse',
  'porn',
  'porno',
  'pornos',

  // Racial / hate / extremist slurs
  'negro',
  'negros',
  'negre',
  'negres',
  'negresse',
  'nigger',
  'niggers',
  'nigga',
  'niggas',
  'niggaz',
  'bougnoule',
  'bougnoules',
  'bougnoul',
  'bamboula',
  'youpin',
  'youpins',
  'youpine',
  'feuj',
  'feujs',
  'chinetoque',
  'chintok',
  'niakoue',
  'gnakoue',
  'bicot',
  'bicots',
  'nazi',
  'nazis',
  'nazie',
  'hitler',
  'adolfhitler',
  'gestapo',

  // English profanity / slurs
  'fuck',
  'fucks',
  'fucker',
  'fuckers',
  'fucking',
  'fucked',
  'fck',
  'fuk',
  'shit',
  'shits',
  'shitty',
  'bullshit',
  'bitch',
  'bitches',
  'bitching',
  'ass',
  'asses',
  'asshole',
  'assholes',
  'dick',
  'dicks',
  'dickhead',
  'cock',
  'cocks',
  'cocksucker',
  'cunt',
  'cunts',
  'whore',
  'whores',
  'slut',
  'sluts',
  'wanker',
  'twat',
  'fag',
  'fags',
  'faggot',
  'faggots',
  'motherfucker',
  'motherfuckers',
  'kys',
]);

/**
 * Unambiguous severe stems matched even inside compounds / glued strings (e.g., "JeanConnard").
 * Keep strictly free of false-positive substrings in French/English vocabulary.
 */
const SUBSTRING_BANNED_STEMS = [
  'connard',
  'connasse',
  'conasse',
  'encul',
  'salope',
  'salopard',
  'saloperie',
  'putain',
  'filsdepute',
  'tagueule',
  'fermetagueule',
  'niquetamere',
  'niquetesmorts',
  'ntm',
  'fdp',
  'batard',
  'petasse',
  'pouffiasse',
  'poufiasse',
  'grognasse',
  'trouduc',
  'trouducul',
  'branleur',
  'branleuse',
  'branlette',
  'couillon',
  'cassecouille',
  'nigger',
  'nigga',
  'niggaz',
  'bougnoul',
  'bamboula',
  'youpin',
  'chinetoque',
  'chintok',
  'niakoue',
  'gnakoue',
  'tapette',
  'tafiole',
  'tarlouze',
  'pedophil',
  'pedocriminel',
  'zoophil',
  'fuck',
  'bitch',
  'asshole',
  'dickhead',
  'cocksucker',
  'bullshit',
  'faggot',
  'motherfucker',
  'hitler',
  'gestapo',
  'pornhub',
  'xvideos',
];

const MULTI_WORD_BANNED_PHRASES = [
  'fils de pute',
  'nique ta mere',
  'nique tes morts',
  'ta gueule',
  'ferme ta gueule',
  'trou du cul',
  'sale arabe',
  'sale noir',
  'sale juif',
  'sale blanc',
  'sale pd',
  'sale pede',
  'sale pute',
  'sale con',
  'sale race',
  'casse couille',
  'casse couilles',
  'va te faire',
  'suce ma bite',
];

function buildTokenCandidates(rawSegment: string): string[] {
  // Preserve original casing first so we can split CamelCase boundaries before lowercasing
  const camelSplit = rawSegment
    .replace(/([a-zà-öø-ÿ])([A-ZÀ-ÖØ-Þ])/g, '$1 $2')
    .replace(/([a-zA-ZÀ-ÖØ-Þ])([0-9])/g, '$1 $2')
    .replace(/([0-9])([a-zA-ZÀ-ÖØ-Þ])/g, '$1 $2');

  const baseNorm = stripDiacriticsAndHomoglyphs(rawSegment);
  const splitNorm = stripDiacriticsAndHomoglyphs(camelSplit);

  const rawPieces = `${baseNorm} ${splitNorm}`
    .split(/[^a-z0-9@$!€]+/g)
    .filter(Boolean);

  // Also capture punctuation-obfuscated single tokens like "p.u.t.e" or "f.d.p"
  const whitespaceWords = baseNorm.split(/\s+/).filter(Boolean);
  for (const w of whitespaceWords) {
    const joined = w.replace(/[^a-z0-9@$!€]/g, '');
    if (joined.length >= 2) {
      rawPieces.push(joined);
    }
  }

  // Collapse spaced single-character evasion sequences like "f d p", "p u t e", "c o n", "p d"
  const spaceWords = whitespaceWords.map((w) => w.replace(/[^a-z0-9@$!€]/g, '')).filter(Boolean);
  let i = 0;
  while (i < spaceWords.length) {
    if (spaceWords[i].length === 1) {
      let combined = spaceWords[i];
      let j = i + 1;
      while (j < spaceWords.length && spaceWords[j].length === 1) {
        combined += spaceWords[j];
        j++;
      }
      if (combined.length >= 2) {
        rawPieces.push(combined);
      }
      i = j;
    } else {
      i++;
    }
  }

  const expanded = new Set<string>();
  for (const piece of rawPieces) {
    // Skip purely numeric tokens (e.g. "455", "100", "2026") so numbers never turn into "ass" via leetspeak
    const hasAlpha = /[a-z]/.test(piece);
    const cleanedPiece = piece.replace(/[^a-z0-9@$!€]/g, '');
    if (!cleanedPiece) continue;

    const variants = new Set<string>();
    const alphaOnly = cleanedPiece.replace(/[^a-z]/g, '');
    if (alphaOnly) variants.add(alphaOnly);

    if (hasAlpha) {
      const leet = applyLeet(cleanedPiece).replace(/[^a-z]/g, '');
      if (leet) variants.add(leet);
    } else {
      // Allow pure-symbol/number tokens only if they contain explicit symbol leet like @/$ combined? No alpha -> skip
      continue;
    }

    for (const v of variants) {
      expanded.add(v);
      expanded.add(collapseRuns(v, 2));
      expanded.add(collapseRuns(v, 1));
    }
  }

  return Array.from(expanded);
}

const CONTINUOUS_BANNED_STEMS = SUBSTRING_BANNED_STEMS.filter(
  (s) => s.length >= 6 && s !== 'batard',
).concat(['encule', 'enculer', 'enculee', 'encules', 'enculeur']);

export function checkModeration(rawText: string): ModerationResult {
  const clean = sanitizeUserText(rawText, 500);
  if (!clean) return { allowed: true };

  const tokens = buildTokenCandidates(clean);
  for (const tok of tokens) {
    if (EXACT_BANNED_WORDS.has(tok)) {
      return { allowed: false, reason: tok };
    }
    for (const stem of SUBSTRING_BANNED_STEMS) {
      if (tok.includes(stem)) {
        return { allowed: false, reason: stem };
      }
    }
  }

  // Also check multi-word phrases and separator-stripped continuous text (for spaced-out compound phrases)
  const normWords = stripDiacriticsAndHomoglyphs(clean)
    .split(/[^a-z0-9@$!€]+/g)
    .filter(Boolean)
    .map((w) => (/[a-z]/.test(w) ? applyLeet(w).replace(/[^a-z]/g, '') : w));
  const normalizedSentence = collapseRuns(normWords.join(' '), 2);

  for (const phrase of MULTI_WORD_BANNED_PHRASES) {
    if (normalizedSentence.includes(phrase)) {
      return { allowed: false, reason: phrase };
    }
  }

  const continuousAlpha = collapseRuns(
    normWords.filter((w) => /[a-z]/.test(w)).join(''),
    2,
  );
  for (const stem of CONTINUOUS_BANNED_STEMS) {
    if (continuousAlpha.includes(stem)) {
      return { allowed: false, reason: stem };
    }
  }

  return { allowed: true };
}
