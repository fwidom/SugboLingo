import { parseSampleSentence, parseWordEntry, type ParsedWordEntry } from './wordEntryParser';

export type RawVocabTuple = [number, string, number, number, string, string, string?, string?, string?];

export type ExerciseMode =
  | 'ceb_to_en'
  | 'ceb_to_tl'
  | 'en_to_ceb'
  | 'tl_to_ceb'
  | 'fill_blank'
  | 'sentence_context'
  | 'match_pairs';

export type ExerciseFormat = 'choice' | 'typing' | 'match';

export interface BlankSentenceResult {
  blanked: string;
  matchedText: string | null;
  affixPrefix?: string;
  affixSuffix?: string;
  en: string | null;
  tl: string | null;
  translation: string | null;
  translationLang: 'Tagalog' | 'English' | null;
  wasBlanked: boolean;
}

export interface MatchPairEntry {
  rank: number;
  word: string;
  meaning: string;
  lang: 'English' | 'Tagalog';
}

export interface LessonStep {
  id: string;
  stage: 1 | 2 | 3 | 4 | 5;
  stageLabel: string;
  mode: ExerciseMode;
  format: ExerciseFormat;
  item?: RawVocabTuple;
  sentenceIndex?: 0 | 1 | 2;
  pairs?: MatchPairEntry[];
  isFinalWordCheck?: boolean;
  isMistakeRetry?: boolean;
}

export interface TypedAnswerEvaluation {
  isCorrect: boolean;
  isNearMiss: boolean;
  feedbackNote: string | null;
}

export function stripDiacritics(input: string): string {
  return String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function foldCebuanoOrthography(input: string): string {
  return stripDiacritics(input)
    .toLowerCase()
    .replace(/o/g, 'u')
    .replace(/e/g, 'i')
    .replace(/['’](?=[ygn])/g, '');
}

export function normalizeCebuanoAnswer(input: string): string {
  return stripDiacritics(input)
    .toLowerCase()
    .replace(/^[\s"'.,!?;:()\-—–]+|[\s"'.,!?;:()\-—–]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const prev = new Array<number>(n + 1);
  const curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= n; j++) prev[j] = curr[j];
  }
  return prev[n];
}

export function evaluateTypedAnswer(typed: string, expectedWord: string): TypedAnswerEvaluation {
  const normTyped = normalizeCebuanoAnswer(typed);
  const normExpected = normalizeCebuanoAnswer(expectedWord);

  if (!normTyped || !normExpected) {
    return { isCorrect: false, isNearMiss: false, feedbackNote: null };
  }

  if (normTyped === normExpected) {
    return { isCorrect: true, isNearMiss: false, feedbackNote: null };
  }

  // Accept standard Cebuano o/u, e/i, and apostrophe orthographic variants (e.g., lingkuranan / aduna'y)
  if (
    normExpected.length >= 3 &&
    foldCebuanoOrthography(normTyped) === foldCebuanoOrthography(normExpected)
  ) {
    return {
      isCorrect: true,
      isNearMiss: false,
      feedbackNote: `Accepted Cebuano spelling variant (standard: "${expectedWord}")`,
    };
  }

  // Duolingo-style single-character typo grace for words of length >= 4
  if (normExpected.length >= 4 && levenshteinDistance(normTyped, normExpected) === 1) {
    return {
      isCorrect: true,
      isNearMiss: true,
      feedbackNote: `Almost exact — watch the spelling: "${expectedWord}"`,
    };
  }

  return { isCorrect: false, isNearMiss: false, feedbackNote: null };
}

export function buildBlankUnderscores(expectedWord: string): string {
  const clean = String(expectedWord || '').trim();
  if (!clean) return '_____';
  return Array.from(clean)
    .map((ch) => (ch === ' ' || ch === '-' || ch === "'" || ch === '’' ? ch : '_'))
    .join(' ');
}

export function countBlankLetters(expectedWord: string): number {
  const clean = String(expectedWord || '').trim();
  return Array.from(clean).filter((ch) => !/[\s\-'"’.,!?;:()]/.test(ch)).length;
}

export function scrubFillBlankNotes(
  notes: string[] | null | undefined,
  expectedWord: string,
  rootWord?: string | null
): string[] {
  if (!Array.isArray(notes) || !notes.length) return [];
  const foldForLeak = (s: string) =>
    stripDiacritics(s).toLowerCase().replace(/o/g, 'u').replace(/e/g, 'i').replace(/['’]/g, '');
  const targetClean = stripDiacritics(expectedWord || '').trim().toLowerCase();
  const targetFold = foldForLeak(targetClean);
  const forbidden = new Set<string>();
  if (targetClean.length >= 2) forbidden.add(targetClean);
  if (targetFold.length >= 2) forbidden.add(targetFold);
  for (const part of targetClean.split(/[\s-]+/)) {
    if (part.length >= 3) {
      forbidden.add(part);
      forbidden.add(foldForLeak(part));
    }
  }
  if (rootWord) {
    const rw = stripDiacritics(rootWord).trim().toLowerCase();
    if (rw.length >= 3) {
      forbidden.add(rw);
      forbidden.add(foldForLeak(rw));
    }
  }
  const hasLeak = (text: string): boolean => {
    const plain = stripDiacritics(text).toLowerCase();
    const folded = foldForLeak(plain);
    const toks = plain.match(/[a-z]+(?:[-'][a-z]+)*/g) || [];
    for (const tok of toks) {
      const tf = foldForLeak(tok);
      if (forbidden.has(tok) || forbidden.has(tf)) return true;
      if (
        targetFold.length >= 4 &&
        (tf.includes(targetFold) ||
          (tf.length >= 4 &&
            targetFold.includes(tf) &&
            (targetFold.startsWith(tf) || targetFold.endsWith(tf))))
      ) {
        return true;
      }
    }
    if (targetFold.includes(' ') && folded.includes(targetFold)) return true;
    return false;
  };
  const out: string[] = [];
  for (const raw of notes) {
    let text = String(raw || '').trim();
    if (!text) continue;
    text = text
      .replace(
        /;?\s*\b(?:e\.g\.|hal\.|i\.e\.|for example|such as|as in|distinct from|compare with|contrast with|short form of|short for|colloquial contraction of|contraction of|linked form of|variant(?: spelling)? of|derived from|from root|root:)\b[\s\S]*$/i,
        ''
      )
      .replace(/\bin\s+['"‘’][^'"‘’]+['"‘’]/gi, '')
      .replace(/['"‘’][^'"‘’]+['"‘’]/g, (m) => (hasLeak(m) ? '' : m))
      .replace(/\s{2,}/g, ' ')
      .replace(/^[\s,;:\-–—/]+|[\s,;:\-–—/]+$/g, '')
      .trim();
    if (!text || text.length < 3 || /\b(?:of|from|in|with|for|as|to|or|and|ng|na|sa)$/i.test(text)) {
      continue;
    }
    if (hasLeak(text)) continue;
    out.push(text);
  }
  return out;
}

export function buildTypingHint(expectedWord: string, revealedCount: number): string {
  const chars = Array.from(expectedWord);
  const clamped = Math.max(1, Math.min(revealedCount, Math.max(1, chars.length - 1)));
  return chars
    .map((ch, idx) => {
      if (ch === ' ' || ch === '-') return ch;
      return idx < clamped ? ch : '_';
    })
    .join(' ');
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function mapStrippedRange(orig: string, stripStart: number, stripEnd: number): [number, number] {
  const chars = Array.from(orig);
  let sPos = 0;
  let oStart = -1;
  let oEnd = orig.length;
  let uIdx = 0;
  for (const ch of chars) {
    const sCh = stripDiacritics(ch);
    if (sPos === stripStart && oStart < 0) oStart = uIdx;
    sPos += sCh.length;
    uIdx += ch.length;
    if (sPos === stripEnd) {
      oEnd = uIdx;
      break;
    }
  }
  return [oStart < 0 ? 0 : oStart, oEnd];
}

const CEB_PREFIX_RE =
  /^(?:magka|nagka|pagka|makig|nakig|pakig|makapa|nakapa|maka|naka|paka|magpa|nagpa|pagpa|gipang|ipang|mang|nang|pang|gipa|mapa|napa|mopa|mipa|nipa|mupa|mag|nag|pag|ipa|tig|tag|ka|ma|na|mo|mi|ni|mu|gi|pa|in|i)-?$/;
const CEB_SUFFIX_RE = /^-?(?:hanan|hunun|anan|unun|anay|han|hun|an|un|ha|hi|ng|a|i|g|y)?$/;

export function blankSentenceDiacriticSafe(
  word: string,
  rawSentence: string | null | undefined
): BlankSentenceResult {
  const parsed = parseSampleSentence(rawSentence);
  if (!parsed || !parsed.ceb) {
    return {
      blanked: '',
      matchedText: null,
      affixPrefix: '',
      affixSuffix: '',
      en: null,
      tl: null,
      translation: null,
      translationLang: null,
      wasBlanked: false,
    };
  }

  const targetNorm = stripDiacritics(word).trim().toLowerCase();
  if (!targetNorm) {
    return {
      blanked: parsed.ceb,
      matchedText: null,
      affixPrefix: '',
      affixSuffix: '',
      en: parsed.en,
      tl: parsed.tl,
      translation: parsed.translation,
      translationLang: parsed.translationLang,
      wasBlanked: false,
    };
  }

  // Tokenize preserving delimiters so diacritics on the original Cebuano sentence remain intact
  const tokens = parsed.ceb.split(/([\p{L}\p{M}\p{N}_'’-]+)/u);
  let matchedText: string | null = null;
  let wasBlanked = false;

  const rebuilt = tokens.map((tok) => {
    if (!wasBlanked && stripDiacritics(tok).toLowerCase() === targetNorm) {
      wasBlanked = true;
      matchedText = tok;
      return '______';
    }
    return tok;
  });

  if (wasBlanked) {
    return {
      blanked: rebuilt.join(''),
      matchedText,
      affixPrefix: '',
      affixSuffix: '',
      en: parsed.en,
      tl: parsed.tl,
      translation: parsed.translation,
      translationLang: parsed.translationLang,
      wasBlanked: true,
    };
  }

  // Fallback for multi-word headwords (e.g. "sa mga")
  if (targetNorm.includes(' ')) {
    const re = new RegExp(`(^|[^\\p{L}\\p{N}_])(${escapeRegExp(word.trim())})(?=$|[^\\p{L}\\p{N}_])`, 'iu');
    const m = parsed.ceb.match(re);
    if (m) {
      return {
        blanked: parsed.ceb.replace(re, '$1______'),
        matchedText: m[2],
        affixPrefix: '',
        affixSuffix: '',
        en: parsed.en,
        tl: parsed.tl,
        translation: parsed.translation,
        translationLang: parsed.translationLang,
        wasBlanked: true,
      };
    }
  }

  // Affix-aware Cebuano root fallback (e.g. root "bása" inside "mobása", "tig" inside "tig-lútò")
  const targetFold = foldCebuanoOrthography(targetNorm);
  if (!targetNorm.includes(' ') && targetFold.length >= 3) {
    let affixPrefix = '';
    let affixSuffix = '';
    const affixRebuilt = tokens.map((tok) => {
      if (wasBlanked || !/[\p{L}]/u.test(tok)) return tok;
      const tokFold = foldCebuanoOrthography(tok);
      if (tokFold === targetFold) {
        wasBlanked = true;
        matchedText = tok;
        return '______';
      }
      const idx = tokFold.indexOf(targetFold);
      if (idx >= 0) {
        const pre = tokFold.slice(0, idx);
        const suf = tokFold.slice(idx + targetFold.length);
        const isPrefixCard = targetFold === 'tig' && pre === '' && (suf.startsWith('-') || suf.length >= 3);
        if (isPrefixCard || ((!pre || CEB_PREFIX_RE.test(pre)) && (!suf || CEB_SUFFIX_RE.test(suf)))) {
          const [os, oe] = mapStrippedRange(tok, idx, idx + targetFold.length);
          wasBlanked = true;
          affixPrefix = tok.slice(0, os);
          matchedText = tok.slice(os, oe);
          affixSuffix = tok.slice(oe);
          return '______';
        }
      }
      return tok;
    });
    if (wasBlanked) {
      return {
        blanked: affixRebuilt.join(''),
        matchedText,
        affixPrefix,
        affixSuffix,
        en: parsed.en,
        tl: parsed.tl,
        translation: parsed.translation,
        translationLang: parsed.translationLang,
        wasBlanked: true,
      };
    }
  }

  return {
    blanked: parsed.ceb,
    matchedText: null,
    affixPrefix: '',
    affixSuffix: '',
    en: parsed.en,
    tl: parsed.tl,
    translation: parsed.translation,
    translationLang: parsed.translationLang,
    wasBlanked: false,
  };
}

function makeSentenceStep(
  item: RawVocabTuple,
  parsed: ParsedWordEntry,
  sentenceIndex: 0 | 1 | 2,
  preferredFormat: 'choice' | 'typing',
  stepId: string,
  stage: 3 | 4 = 3
): LessonStep {
  const sents = [item[6], item[7], item[8]];
  const candidates: Array<0 | 1 | 2> =
    sentenceIndex === 0 ? [0, 1, 2] : sentenceIndex === 1 ? [1, 2, 0] : [2, 0, 1];
  for (const idx of candidates) {
    const raw = sents[idx];
    if (raw && blankSentenceDiacriticSafe(parsed.word, raw).wasBlanked) {
      return {
        id: stepId,
        stage,
        stageLabel: 'Sentences',
        mode: 'fill_blank',
        format: preferredFormat,
        item,
        sentenceIndex: idx,
      };
    }
  }

  return {
    id: stepId,
    stage,
    stageLabel: 'Sentences',
    mode: 'sentence_context',
    format: 'choice',
    item,
    sentenceIndex,
  };
}

function compactGloss(text: string, maxLen = 44): string {
  const firstSense = text.split(/\s*;\s*/)[0]?.trim() || text.trim();
  if (firstSense.length <= maxLen) return firstSense;
  const firstComma = firstSense.split(/\s*,\s*/).slice(0, 2).join(', ');
  if (firstComma.length <= maxLen) return firstComma;
  return firstSense.slice(0, maxLen - 1).trimEnd() + '…';
}

export function buildExtendedLessonSteps(lessonWords: RawVocabTuple[]): LessonStep[] {
  if (!lessonWords.length) return [];

  const parsedList = lessonWords.map((item) => ({ item, parsed: parseWordEntry(item) }));
  const steps: LessonStep[] = [];
  let seq = 0;
  const nextId = (prefix: string) => `${prefix}_${++seq}`;

  // STAGE 1: Vocabulary Recognition (Multiple Choice: Cebuano -> English AND Cebuano -> Tagalog for every word)
  parsedList.forEach(({ item }) => {
    steps.push({
      id: nextId('s1_en'),
      stage: 1,
      stageLabel: 'Recognize',
      mode: 'ceb_to_en',
      format: 'choice',
      item,
    });
  });
  parsedList.forEach(({ item, parsed }) => {
    if (!parsed.tlIsEnglishFallback) {
      steps.push({
        id: nextId('s1_tl'),
        stage: 1,
        stageLabel: 'Recognize',
        mode: 'ceb_to_tl',
        format: 'choice',
        item,
      });
    }
  });

  // STAGE 2: Duolingo Tap-to-Match Pairs Checkpoint (complementary Tagalog & English boards)
  if (parsedList.length >= 2) {
    const chunkSize = parsedList.length <= 5 ? parsedList.length : 5;
    for (let start = 0; start < parsedList.length; start += chunkSize) {
      const slice = parsedList.slice(start, start + chunkSize);
      if (slice.length < 2) continue;
      const preferTagalog = start === 0;
      const pairs: MatchPairEntry[] = slice.map(({ parsed }) => {
        const useTl = preferTagalog && !parsed.tlIsEnglishFallback;
        return {
          rank: parsed.rank,
          word: parsed.word,
          meaning: compactGloss(useTl ? parsed.tlClean : parsed.enClean),
          lang: useTl ? 'Tagalog' : 'English',
        };
      });
      steps.push({
        id: nextId('s2_match'),
        stage: 2,
        stageLabel: 'Match Pairs',
        mode: 'match_pairs',
        format: 'match',
        pairs,
      });
    }
  }

  // STAGE 3: All Sample Sentences of Each Word Entry (Sentence 1 Choice Fill + Sentence 2 Typing Fill)
  parsedList.forEach(({ item, parsed }) => {
    steps.push(makeSentenceStep(item, parsed, 0, 'choice', nextId('s3_s1')));
  });
  parsedList.forEach(({ item, parsed }) => {
    if (item[7]) {
      steps.push(makeSentenceStep(item, parsed, 1, 'typing', nextId('s3_s2')));
    }
  });

  // STAGE 4: Active Recall (English -> Cebuano AND Tagalog -> Cebuano, mixing Multiple Choice & Typing)
  parsedList.forEach(({ item, parsed }, idx) => {
    steps.push({
      id: nextId('s4_en_ceb'),
      stage: 4,
      stageLabel: 'Recall & Type',
      mode: 'en_to_ceb',
      format: parsed.tlIsEnglishFallback ? 'typing' : idx % 2 === 0 ? 'choice' : 'typing',
      item,
      isFinalWordCheck: parsed.tlIsEnglishFallback,
    });
  });
  parsedList.forEach(({ item, parsed }, idx) => {
    if (!parsed.tlIsEnglishFallback) {
      steps.push({
        id: nextId('s4_tl_ceb'),
        stage: 4,
        stageLabel: 'Recall & Type',
        mode: 'tl_to_ceb',
        format: idx % 2 === 0 ? 'typing' : 'choice',
        item,
        isFinalWordCheck: true,
      });
    }
  });

  return steps;
}
