export type PosCategoryKey =
  | 'noun'
  | 'verb'
  | 'adjective'
  | 'adverb'
  | 'preposition'
  | 'pronoun'
  | 'conjunction'
  | 'particle'
  | 'article'
  | 'linker'
  | 'numeral'
  | 'interjection'
  | 'determiner'
  | 'contraction'
  | 'prefix'
  | 'other';

export interface PosTag {
  key: PosCategoryKey;
  label: string;
  abbr: string;
}

export interface ParsedSentence {
  ceb: string;
  en: string | null;
  tl: string | null;
  translation: string | null;
  translationLang: 'Tagalog' | 'English' | null;
}

export interface ParsedWordEntry {
  rank: number;
  word: string;
  occurrences: number;
  docFreq: number;
  rootWord: string | null;
  posTags: PosTag[];
  posRaw: string | null;
  enClean: string;
  enSenses: string[];
  tlClean: string;
  tlIsEnglishFallback: boolean;
  frequencyTier: string;
  sentences: ParsedSentence[];
}

const POS_MAP: Record<string, PosTag> = {
  n: { key: 'noun', label: 'Noun', abbr: 'n.' },
  noun: { key: 'noun', label: 'Noun', abbr: 'n.' },
  v: { key: 'verb', label: 'Verb', abbr: 'v.' },
  verb: { key: 'verb', label: 'Verb', abbr: 'v.' },
  a: { key: 'adjective', label: 'Adjective', abbr: 'adj.' },
  adj: { key: 'adjective', label: 'Adjective', abbr: 'adj.' },
  adv: { key: 'adverb', label: 'Adverb', abbr: 'adv.' },
  prep: { key: 'preposition', label: 'Preposition', abbr: 'prep.' },
  pron: { key: 'pronoun', label: 'Pronoun', abbr: 'pron.' },
  conj: { key: 'conjunction', label: 'Conjunction', abbr: 'conj.' },
  part: { key: 'particle', label: 'Particle', abbr: 'part.' },
  particle: { key: 'particle', label: 'Particle', abbr: 'part.' },
  art: { key: 'article', label: 'Article', abbr: 'art.' },
  article: { key: 'article', label: 'Article', abbr: 'art.' },
  linker: { key: 'linker', label: 'Linker', abbr: 'link.' },
  num: { key: 'numeral', label: 'Numeral', abbr: 'num.' },
  intj: { key: 'interjection', label: 'Interjection', abbr: 'intj.' },
  interj: { key: 'interjection', label: 'Interjection', abbr: 'intj.' },
  det: { key: 'determiner', label: 'Determiner', abbr: 'det.' },
  contraction: { key: 'contraction', label: 'Contraction', abbr: 'contr.' },
  prefix: { key: 'prefix', label: 'Prefix', abbr: 'pref.' },
};

export function mapPosToken(rawToken: string): PosTag {
  const norm = rawToken.trim().toLowerCase();
  if (POS_MAP[norm]) return POS_MAP[norm];
  const titled = norm ? norm.charAt(0).toUpperCase() + norm.slice(1) : 'Word';
  return { key: 'other', label: titled, abbr: norm || 'word' };
}

export function getFrequencyTier(rank: number): string {
  if (rank <= 100) return 'Core Top 100';
  if (rank <= 300) return 'Essential Top 300';
  if (rank <= 700) return 'Conversational';
  if (rank <= 1500) return 'Fluent Reading';
  if (rank <= 3000) return 'Intermediate';
  return 'Advanced';
}

export function parseSampleSentence(raw: string | null | undefined): ParsedSentence | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.includes(' || ')) {
    const parts = trimmed.split(' || ').map((p) => p.trim());
    const ceb = parts[0] || '';
    const en = parts[1] || null;
    const tl = parts[2] || null;
    if (!ceb) return null;
    return {
      ceb,
      en,
      tl,
      translation: en || tl || null,
      translationLang: en ? 'English' : tl ? 'Tagalog' : null,
    };
  }

  const tlMatch = trimmed.match(/^(.*?)\s*\(TL:\s*([\s\S]+?)\)\s*$/);
  if (tlMatch) {
    const tl = tlMatch[2].trim();
    return {
      ceb: tlMatch[1].trim(),
      en: null,
      tl: tl || null,
      translation: tl || null,
      translationLang: tl ? 'Tagalog' : null,
    };
  }

  const dashIdx = trimmed.indexOf(' — ');
  if (dashIdx !== -1) {
    const ceb = trimmed.slice(0, dashIdx).trim();
    const en = trimmed.slice(dashIdx + 3).trim();
    return {
      ceb,
      en: en || null,
      tl: null,
      translation: en || null,
      translationLang: en ? 'English' : null,
    };
  }

  return {
    ceb: trimmed,
    en: null,
    tl: null,
    translation: null,
    translationLang: null,
  };
}

const CEBUANO_EXAMPLE_MARKER_RE =
  /\b(?:ang|sa|ug|nga|ka|ko|ku|si|ni|kay|man|ba|na|pa|kun|kung|di|dili|wa|wala|siya|sila|niya|niyag|siyag|nako|naku|nimo|nimu|nato|ninyo|ila|iyang|imong|akong|atong|mga|ta|tu|tung|kini|kining|kana|kanag|kanang|kadto|niini|niana|duha|sunda|natural|hilaw|sulayan|ukaya|miawhag|naghilak)\b/i;

export function cleanEnglishDefinition(raw: string): string {
  if (!raw) return '';
  let s = String(raw).trim();

  // Repair Wolff OCR corruption where words ending in "w." became "*with" (e.g., newith -> new., rawith -> raw., windowith -> window.)
  s = s.replace(/\b([a-zA-Z-]*?[aeoAEIOU])with\b/g, (full, prefix) => {
    if (/^(here|there|where|forth|out)$/i.test(prefix)) return full;
    return `${prefix}w.`;
  });

  // Normalize ".; " -> "; "
  s = s.replace(/\.;\s*/g, '; ');

  const rawClauses = s
    .split(/\s*;\s*/)
    .map((c) => c.trim())
    .filter(Boolean);
  const kept: Array<{ text: string; truncated: boolean }> = [];

  for (let clause of rawClauses) {
    // Strip leading Wolff sense number like "1 follow, ..." (not pure numerals like "100")
    clause = clause.replace(/^\d+[a-z]?\s+(?=[a-zA-Z])/, '').trim();

    // Skip Wolff dictionary cross-references and em-dash sub-idioms when a primary meaning already exists
    if (/^see\s+[a-z]+\s+for\s+/i.test(clause)) continue;
    if (kept.length >= 1 && (clause.includes('—') || /^=\s/.test(clause))) continue;

    // Skip standalone inline Wolff example sentences embedded inside the definition
    const isWholeExample =
      /^[A-ZÁÉÍÓÚÀÈÌÒÙ][^\s]*(?:\s+[^\s]+){1,18}[?!]\s+[A-Z]/.test(clause) ||
      (/^[A-ZÁÉÍÓÚÀÈÌÒÙ][a-záéíóúàèìòùñ\-]+(?:,)?\s+[^,?!]{3,120},\s+[A-Z]/.test(clause) &&
        (/[áéíóúàèìòùÁÉÍÓÚÀÈÌÒÙ]/.test(clause) || CEBUANO_EXAMPLE_MARKER_RE.test(clause.split(',')[0]))) ||
      (/^[A-ZÁÉÍÓÚÀÈÌÒÙ]/.test(clause) && /[áéíóúàèìòùÁÉÍÓÚÀÈÌÒÙ]/.test(clause) && /\.{3}$/.test(clause));

    if (isWholeExample) continue;

    // Strip Wolff inline sub-headword notes appended after a period (e.g., "new. -ng Túgun New Testament")
    clause = clause
      .replace(/\.\s+(?:-[a-z]+|paN-|maN-|ka-|v\s|a\s|n\s|mamutì|dakù|Dì\s|Hilaw\s|Dáang\s|Pamintanái\s).*$/i, '')
      .trim();

    // Detect & strip an inline Wolff example sentence appended mid-clause right after the English gloss
    const inlineMatch = clause.match(/^(.*?(?:[a-z\)\.]|\b\d+))\s+([A-ZÁÉÍÓÚÀÈÌÒÙ][^\s]*(?:\s+.*)?)$/);
    if (inlineMatch) {
      const before = inlineMatch[1].trim();
      const after = inlineMatch[2].trim();
      const afterLooksLikeExample =
        /[?!]\s+[A-Z]/.test(after) ||
        (/[,?!]\s+[A-Z]/.test(after) &&
          (/[áéíóúàèìòùÁÉÍÓÚÀÈÌÒÙ]/.test(after) || CEBUANO_EXAMPLE_MARKER_RE.test(after.split(/[,?!]/)[0]))) ||
        (/[áéíóúàèìòùÁÉÍÓÚÀÈÌÒÙ]/.test(after) && /\.{3}$/.test(after)) ||
        (CEBUANO_EXAMPLE_MARKER_RE.test(after) &&
          /[áéíóúàèìòùÁÉÍÓÚÀÈÌÒÙ]/.test(after) &&
          after.split(/\s+/).length >= 4);

      if (before.length >= 2 && afterLooksLikeExample) {
        clause = before;
      }
    }

    // Strip inline secondary POS marker tails like ". v be half-cooked" or trailing ". v"
    clause = clause.replace(/\.\s+[vna](?:\s+.*|$)/, '').trim();

    const truncated = /\.{3}$/.test(clause);
    if (!truncated) {
      clause = clause.replace(/[.,;:\s]+$/, '').trim();
    }
    if (clause) kept.push({ text: clause, truncated });
  }

  // Drop dangling truncated final clause ending with "..." if we already have at least one complete sense
  while (kept.length > 1 && kept[kept.length - 1].truncated) {
    kept.pop();
  }

  const result = kept.map((k) => k.text).join('; ').trim();
  return result || raw.trim();
}

export function splitEnglishSenses(enClean: string): string[] {
  if (!enClean) return [];
  const parts = enClean
    .split(/\s*;\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts : [enClean];
}

export function parseWordEntry(
  item: [number, string, number, number, string, string, string?, string?, string?]
): ParsedWordEntry {
  const [rank, word, occurrences, docFreq, rawEn = '', rawTl = '', s1 = '', s2 = '', s3 = ''] = item;

  let enRest = String(rawEn).trim();
  let rootWord: string | null = null;

  const rootMatch = enRest.match(/^\[root:\s*([^\]]+)\]\s*/i);
  if (rootMatch) {
    rootWord = rootMatch[1].trim();
    enRest = enRest.slice(rootMatch[0].length).trim();
  }

  let posRaw: string | null = null;
  let posTags: PosTag[] = [];
  const posMatch = enRest.match(/^\(([a-z/]+)\)\s*/i);
  if (posMatch) {
    const tokens = posMatch[1]
      .split('/')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);
    const allRecognized = tokens.length > 0 && tokens.every((t) => Boolean(POS_MAP[t]));
    if (allRecognized) {
      posRaw = posMatch[1];
      const seen = new Set<string>();
      posTags = [];
      for (const tok of tokens) {
        const mapped = mapPosToken(tok);
        if (!seen.has(mapped.key)) {
          seen.add(mapped.key);
          posTags.push(mapped);
        }
      }
      enRest = enRest.slice(posMatch[0].length).trim();
    }
  }

  let tlRest = String(rawTl).trim();
  const ugatMatch = tlRest.match(/^\[ugat:\s*([^\]]+)\]\s*/i);
  if (ugatMatch) {
    if (!rootWord) rootWord = ugatMatch[1].trim();
    tlRest = tlRest.slice(ugatMatch[0].length).trim();
  }

  const tlIsEnglishFallback = tlRest === '(katumbas sa Ingles)' || tlRest.length === 0;
  const tlClean = tlIsEnglishFallback ? '' : tlRest;

  const rawEnClean = enRest || String(rawEn).trim();
  const enClean = cleanEnglishDefinition(rawEnClean);
  const enSenses = splitEnglishSenses(enClean);

  const sentences: ParsedSentence[] = [];
  for (const rawSent of [s1, s2, s3]) {
    const p = parseSampleSentence(rawSent);
    if (p) sentences.push(p);
  }

  return {
    rank,
    word,
    occurrences,
    docFreq,
    rootWord,
    posTags,
    posRaw,
    enClean,
    enSenses,
    tlClean,
    tlIsEnglishFallback,
    frequencyTier: getFrequencyTier(rank),
    sentences,
  };
}

export function matchesPosFilter(entry: ParsedWordEntry, posFilter: string): boolean {
  if (!posFilter || posFilter === 'all') return true;
  if (posFilter === 'function') {
    return entry.posTags.some((t) =>
      ['preposition', 'conjunction', 'particle', 'article', 'linker', 'determiner', 'contraction'].includes(t.key)
    );
  }
  return entry.posTags.some((t) => t.key === posFilter);
}
