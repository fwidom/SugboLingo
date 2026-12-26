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

export function blankSentenceDiacriticSafe(
  word: string,
  rawSentence: string | null | undefined
): BlankSentenceResult {
  const parsed = parseSampleSentence(rawSentence);
  if (!parsed || !parsed.ceb) {
    return {
      blanked: '',
      matchedText: null,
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
      en: parsed.en,
      tl: parsed.tl,
      translation: parsed.translation,
      translationLang: parsed.translationLang,
      wasBlanked: false,
    };
  }

  // Tokenize preserving delimiters so diacritics on the original Cebuano sentence remain intact
  const tokens = parsed.ceb.split(/([\p{L}\p{N}_'-]+)/u);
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
