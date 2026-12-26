import { parseWordEntry, type ParsedWordEntry } from './wordEntryParser';
import { stripDiacritics, type RawVocabTuple } from './lessonEngine';

export type GameId =
  | 'falling_words'
  | 'crossword'
  | 'word_search'
  | 'memory_flip'
  | 'scramble'
  | 'speed_blitz'
  | 'true_false'
  | 'hangman'
  | 'sentence_builder'
  | 'type_rush';

export type MeaningLangPreference = 'mixed' | 'english' | 'tagalog';

export interface StudiedPoolResult {
  studiedWords: ParsedWordEntry[];
  playableWords: ParsedWordEntry[];
  studiedCount: number;
  usedStarterFallback: boolean;
}

export interface CrosswordPlacement {
  number: number;
  word: string;
  answerNorm: string;
  clue: string;
  posLabel: string;
  row: number;
  col: number;
  dir: 'across' | 'down';
  rank: number;
}

export interface CrosswordPuzzle {
  rows: number;
  cols: number;
  grid: (string | null)[][];
  cellNumbers: (number | null)[][];
  placements: CrosswordPlacement[];
}

export interface WordSearchPlacement {
  rank: number;
  word: string;
  answerNorm: string;
  clue: string;
  posLabel: string;
  row: number;
  col: number;
  dRow: number;
  dCol: number;
  cells: Array<{ r: number; c: number }>;
}

export interface WordSearchPuzzle {
  size: number;
  grid: string[][];
  placements: WordSearchPlacement[];
}

export interface ScrambleRound {
  rank: number;
  word: string;
  answerNorm: string;
  clue: string;
  altClue: string;
  posLabel: string;
  letters: string[];
}

export interface TrueFalseQuestion {
  rank: number;
  word: string;
  shownMeaning: string;
  actualMeaning: string;
  isTrue: boolean;
  posLabel: string;
}

export interface SentenceBuilderRound {
  rank: number;
  word: string;
  translation: string;
  translationLang: string;
  originalSentence: string;
  tokens: string[];
  shuffledTokens: string[];
}

export function normalizeWordLetters(word: string): string {
  return stripDiacritics(word)
    .toUpperCase()
    .replace(/[^A-Z]/g, '');
}

export function compactMeaning(text: string, maxLen = 52): string {
  const firstSense = (text.split(/\s*;\s*/)[0] || text).trim();
  if (firstSense.length <= maxLen) return firstSense;
  const firstTwo = firstSense.split(/\s*,\s*/).slice(0, 2).join(', ');
  if (firstTwo.length <= maxLen) return firstTwo;
  return firstSense.slice(0, maxLen - 1).trimEnd() + '…';
}

export function pickMeaningForGame(
  entry: ParsedWordEntry,
  langPref: MeaningLangPreference = 'mixed',
  indexSeed = 0
): { text: string; lang: 'English' | 'Tagalog' } {
  const hasRealTl = !entry.tlIsEnglishFallback && entry.tlClean.trim().length > 0;
  if (langPref === 'tagalog' && hasRealTl) {
    return { text: compactMeaning(entry.tlClean), lang: 'Tagalog' };
  }
  if (langPref === 'english' || !hasRealTl) {
    return { text: compactMeaning(entry.enClean), lang: 'English' };
  }
  const useTl = indexSeed % 2 === 1;
  return useTl
    ? { text: compactMeaning(entry.tlClean), lang: 'Tagalog' }
    : { text: compactMeaning(entry.enClean), lang: 'English' };
}

export function deterministicShuffle<T>(arr: readonly T[], rng: () => number = Math.random): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Collects all words studied by the user (from SRS records + completed lessons).
 * If fewer than `minNeeded` words have been studied yet, optionally supplements
 * with starter Lesson 1-2 words so games remain playable while reporting `usedStarterFallback: true`.
 */
export function buildStudiedWordPool(
  vocab: readonly RawVocabTuple[],
  srs: Record<string, unknown>,
  completedLessons: readonly number[] | Record<string, unknown>,
  wordsPerLesson = 10,
  minNeeded = 8,
  allowStarterFallback = true
): StudiedPoolResult {
  const studiedRankSet = new Set<number>();

  for (const key of Object.keys(srs || {})) {
    const rank = Number(key);
    if (Number.isFinite(rank) && rank >= 1) studiedRankSet.add(rank);
  }

  const lessonNums: number[] = Array.isArray(completedLessons)
    ? completedLessons
    : Object.keys(completedLessons || {}).map(Number);

  for (const lessonNum of lessonNums) {
    if (!Number.isFinite(lessonNum) || lessonNum < 1) continue;
    const startRank = (lessonNum - 1) * wordsPerLesson + 1;
    const endRank = lessonNum * wordsPerLesson;
    for (let r = startRank; r <= endRank; r++) {
      studiedRankSet.add(r);
    }
  }

  const studiedWords: ParsedWordEntry[] = [];
  for (const item of vocab) {
    if (studiedRankSet.has(item[0])) {
      studiedWords.push(parseWordEntry(item));
    }
  }

  if (studiedWords.length >= minNeeded || !allowStarterFallback) {
    return {
      studiedWords,
      playableWords: studiedWords,
      studiedCount: studiedWords.length,
      usedStarterFallback: false,
    };
  }

  const playable = [...studiedWords];
  const seen = new Set(playable.map((w) => w.rank));
  const fallbackTarget = Math.min(vocab.length, Math.max(minNeeded, 20));
  for (let i = 0; i < vocab.length && playable.length < fallbackTarget; i++) {
    const item = vocab[i];
    if (!seen.has(item[0])) {
      seen.add(item[0]);
      playable.push(parseWordEntry(item));
    }
  }

  return {
    studiedWords,
    playableWords: playable,
    studiedCount: studiedWords.length,
    usedStarterFallback: true,
  };
}

/**
 * Generates a compact, guaranteed-valid intersecting Cebuano Crossword puzzle
 * from the provided word pool (using English/Tagalog meanings as clues).
 */
export function generateCrosswordPuzzle(
  pool: readonly ParsedWordEntry[],
  langPref: MeaningLangPreference = 'mixed',
  maxWords = 7,
  rng: () => number = Math.random
): CrosswordPuzzle {
  const candidates = deterministicShuffle(
    pool.filter((entry) => {
      const letters = normalizeWordLetters(entry.word);
      return letters.length >= 2 && letters.length <= 10;
    }),
    rng
  );

  // Deduplicate by normalized letters so two inflections with identical letters don't collide
  const uniqueCandidates: Array<{ entry: ParsedWordEntry; letters: string }> = [];
  const seenLetters = new Set<string>();
  for (const entry of candidates) {
    const letters = normalizeWordLetters(entry.word);
    if (!seenLetters.has(letters)) {
      seenLetters.add(letters);
      uniqueCandidates.push({ entry, letters });
    }
  }

  // Prefer medium-length words (4-8 chars) first for richer intersections
  uniqueCandidates.sort((a, b) => {
    const score = (len: number) => (len >= 4 && len <= 8 ? 0 : len === 3 ? 1 : 2);
    return score(a.letters.length) - score(b.letters.length);
  });

  const BOARD = 15;
  const board: (string | null)[][] = Array.from({ length: BOARD }, () => Array(BOARD).fill(null));
  const rawPlaced: Array<{
    entry: ParsedWordEntry;
    letters: string;
    row: number;
    col: number;
    dir: 'across' | 'down';
  }> = [];

  if (uniqueCandidates.length === 0) {
    return { rows: 0, cols: 0, grid: [], cellNumbers: [], placements: [] };
  }

  const canPlace = (letters: string, row: number, col: number, dir: 'across' | 'down'): number => {
    const dr = dir === 'down' ? 1 : 0;
    const dc = dir === 'across' ? 1 : 0;
    const endR = row + dr * (letters.length - 1);
    const endC = col + dc * (letters.length - 1);
    if (row < 0 || col < 0 || endR >= BOARD || endC >= BOARD) return -1;

    // Cells immediately before start and after end must be empty
    const beforeR = row - dr;
    const beforeC = col - dc;
    if (beforeR >= 0 && beforeC >= 0 && board[beforeR][beforeC] !== null) return -1;
    const afterR = endR + dr;
    const afterC = endC + dc;
    if (afterR < BOARD && afterC < BOARD && board[afterR][afterC] !== null) return -1;

    let intersections = 0;
    for (let i = 0; i < letters.length; i++) {
      const r = row + dr * i;
      const c = col + dc * i;
      const existing = board[r][c];
      if (existing !== null) {
        if (existing !== letters[i]) return -1;
        intersections++;
      } else {
        // Non-intersecting cells cannot touch parallel neighbors orthogonally
        if (dir === 'across') {
          if (r > 0 && board[r - 1][c] !== null) return -1;
          if (r < BOARD - 1 && board[r + 1][c] !== null) return -1;
        } else {
          if (c > 0 && board[r][c - 1] !== null) return -1;
          if (c < BOARD - 1 && board[r][c + 1] !== null) return -1;
        }
      }
    }
    return intersections;
  };

  const commitPlace = (
    cand: { entry: ParsedWordEntry; letters: string },
    row: number,
    col: number,
    dir: 'across' | 'down'
  ) => {
    const dr = dir === 'down' ? 1 : 0;
    const dc = dir === 'across' ? 1 : 0;
    for (let i = 0; i < cand.letters.length; i++) {
      board[row + dr * i][col + dc * i] = cand.letters[i];
    }
    rawPlaced.push({ ...cand, row, col, dir });
  };

  // Place seed word horizontally in the center
  const first = uniqueCandidates[0];
  const seedRow = Math.floor(BOARD / 2);
  const seedCol = Math.max(0, Math.floor((BOARD - first.letters.length) / 2));
  commitPlace(first, seedRow, seedCol, 'across');

  const remaining = uniqueCandidates.slice(1);
  for (let pass = 0; pass < 2 && rawPlaced.length < maxWords; pass++) {
    for (let idx = 0; idx < remaining.length && rawPlaced.length < maxWords; idx++) {
      const cand = remaining[idx];
      if (!cand) continue;

      let best: { row: number; col: number; dir: 'across' | 'down'; hits: number } | null = null;
      for (const existing of rawPlaced) {
        const tryDir: 'across' | 'down' = existing.dir === 'across' ? 'down' : 'across';
        for (let ei = 0; ei < existing.letters.length; ei++) {
          for (let ci = 0; ci < cand.letters.length; ci++) {
            if (existing.letters[ei] !== cand.letters[ci]) continue;
            const hitR = existing.row + (existing.dir === 'down' ? ei : 0);
            const hitC = existing.col + (existing.dir === 'across' ? ei : 0);
            const startR = hitR - (tryDir === 'down' ? ci : 0);
            const startC = hitC - (tryDir === 'across' ? ci : 0);
            const hits = canPlace(cand.letters, startR, startC, tryDir);
            if (hits >= 1 && (!best || hits > best.hits)) {
              best = { row: startR, col: startC, dir: tryDir, hits };
            }
          }
        }
      }

      if (best) {
        commitPlace(cand, best.row, best.col, best.dir);
        remaining[idx] = undefined as unknown as { entry: ParsedWordEntry; letters: string };
      }
    }
  }

  // Crop bounding box to tight grid
  let minR = BOARD, maxR = 0, minC = BOARD, maxC = 0;
  for (let r = 0; r < BOARD; r++) {
    for (let c = 0; c < BOARD; c++) {
      if (board[r][c] !== null) {
        if (r < minR) minR = r;
        if (r > maxR) maxR = r;
        if (c < minC) minC = c;
        if (c > maxC) maxC = c;
      }
    }
  }

  const rows = maxR - minR + 1;
  const cols = maxC - minC + 1;
  const grid: (string | null)[][] = Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => board[minR + r][minC + c])
  );
  const cellNumbers: (number | null)[][] = Array.from({ length: rows }, () => Array(cols).fill(null));

  // Assign standard top-to-bottom, left-to-right crossword clue numbers
  const shifted = rawPlaced
    .map((p) => ({ ...p, row: p.row - minR, col: p.col - minC }))
    .sort((a, b) => (a.row !== b.row ? a.row - b.row : a.col - b.col));

  let nextNum = 1;
  const posNumMap = new Map<string, number>();
  const placements: CrosswordPlacement[] = shifted.map((p, idx) => {
    const key = `${p.row},${p.col}`;
    let num = posNumMap.get(key);
    if (!num) {
      num = nextNum++;
      posNumMap.set(key, num);
      cellNumbers[p.row][p.col] = num;
    }
    const meaning = pickMeaningForGame(p.entry, langPref, idx);
    return {
      number: num,
      word: p.entry.word,
      answerNorm: p.letters,
      clue: `${meaning.text} (${meaning.lang})`,
      posLabel: p.entry.posTags[0]?.label || 'Word',
      row: p.row,
      col: p.col,
      dir: p.dir,
      rank: p.entry.rank,
    };
  });

  return { rows, cols, grid, cellNumbers, placements };
}

/**
 * Generates a Word Search grid hiding studied Cebuano words horizontally & vertically.
 * Clues are their meanings so the learner recalls the Cebuano word to locate it.
 */
export function generateWordSearchPuzzle(
  pool: readonly ParsedWordEntry[],
  langPref: MeaningLangPreference = 'mixed',
  maxWords = 7,
  gridSize = 9,
  rng: () => number = Math.random
): WordSearchPuzzle {
  const candidates = deterministicShuffle(
    pool.filter((entry) => {
      const letters = normalizeWordLetters(entry.word);
      return letters.length >= 2 && letters.length <= gridSize;
    }),
    rng
  );

  const unique: Array<{ entry: ParsedWordEntry; letters: string }> = [];
  const seen = new Set<string>();
  for (const entry of candidates) {
    const letters = normalizeWordLetters(entry.word);
    if (!seen.has(letters)) {
      seen.add(letters);
      unique.push({ entry, letters });
    }
  }

  const grid: (string | null)[][] = Array.from({ length: gridSize }, () => Array(gridSize).fill(null));
  const placements: WordSearchPlacement[] = [];
  const dirs = [
    { dRow: 0, dCol: 1 },
    { dRow: 1, dCol: 0 },
  ];

  for (const cand of unique) {
    if (placements.length >= maxWords) break;
    const len = cand.letters.length;
    const dirOrder = deterministicShuffle(dirs, rng);
    let placed = false;

    for (let attempt = 0; attempt < 40 && !placed; attempt++) {
      const d = dirOrder[attempt % dirOrder.length];
      const maxR = d.dRow === 1 ? gridSize - len : gridSize - 1;
      const maxC = d.dCol === 1 ? gridSize - len : gridSize - 1;
      if (maxR < 0 || maxC < 0) continue;
      const r0 = Math.floor(rng() * (maxR + 1));
      const c0 = Math.floor(rng() * (maxC + 1));

      let ok = true;
      for (let i = 0; i < len; i++) {
        const ch = grid[r0 + d.dRow * i][c0 + d.dCol * i];
        if (ch !== null && ch !== cand.letters[i]) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;

      const cells: Array<{ r: number; c: number }> = [];
      for (let i = 0; i < len; i++) {
        const r = r0 + d.dRow * i;
        const c = c0 + d.dCol * i;
        grid[r][c] = cand.letters[i];
        cells.push({ r, c });
      }
      const meaning = pickMeaningForGame(cand.entry, langPref, placements.length);
      placements.push({
        rank: cand.entry.rank,
        word: cand.entry.word,
        answerNorm: cand.letters,
        clue: `${meaning.text} (${meaning.lang})`,
        posLabel: cand.entry.posTags[0]?.label || 'Word',
        row: r0,
        col: c0,
        dRow: d.dRow,
        dCol: d.dCol,
        cells,
      });
      placed = true;
    }
  }

  // Fill empty cells with realistic Cebuano-weighted letters (A, N, G, S, I, K, U, M, T, L, B, P, D, Y, O)
  const CEB_ALPHABET = 'AAAGGGNNNSSIIIKKUUUMMTTLLBBPPDDYYOORHWE';
  const filledGrid: string[][] = grid.map((row) =>
    row.map((cell) => cell ?? CEB_ALPHABET[Math.floor(rng() * CEB_ALPHABET.length)])
  );

  return { size: gridSize, grid: filledGrid, placements };
}

export function buildScrambleRound(
  entry: ParsedWordEntry,
  langPref: MeaningLangPreference = 'mixed',
  seed = 0,
  rng: () => number = Math.random
): ScrambleRound {
  const answerNorm = normalizeWordLetters(entry.word);
  const baseLetters = answerNorm.split('');
  let letters = deterministicShuffle(baseLetters, rng);
  // Ensure scrambled order differs from answer when possible (length >= 3 & >= 2 distinct letters)
  if (new Set(baseLetters).size >= 2 && letters.join('') === answerNorm) {
    letters = [...baseLetters.slice(1), baseLetters[0]];
  }
  const primary = pickMeaningForGame(entry, langPref, seed);
  const alt =
    primary.lang === 'English' && !entry.tlIsEnglishFallback && entry.tlClean
      ? `Tagalog: ${compactMeaning(entry.tlClean)}`
      : `English: ${compactMeaning(entry.enClean)}`;
  return {
    rank: entry.rank,
    word: entry.word,
    answerNorm,
    clue: primary.text,
    altClue: alt,
    posLabel: entry.posTags[0]?.label || 'Word',
    letters,
  };
}

export function buildTrueFalseQuestion(
  entry: ParsedWordEntry,
  pool: readonly ParsedWordEntry[],
  langPref: MeaningLangPreference = 'mixed',
  seed = 0,
  rng: () => number = Math.random
): TrueFalseQuestion {
  const actual = pickMeaningForGame(entry, langPref, seed);
  const others = pool.filter((w) => w.rank !== entry.rank);
  const wantTrue = others.length === 0 || rng() < 0.5;

  if (wantTrue) {
    return {
      rank: entry.rank,
      word: entry.word,
      shownMeaning: actual.text,
      actualMeaning: actual.text,
      isTrue: true,
      posLabel: entry.posTags[0]?.label || 'Word',
    };
  }

  const distractors = deterministicShuffle(others, rng);
  let wrongText = '';
  for (const d of distractors) {
    const cand = pickMeaningForGame(d, actual.lang === 'Tagalog' ? 'tagalog' : 'english', seed);
    if (cand.text.toLowerCase() !== actual.text.toLowerCase()) {
      wrongText = cand.text;
      break;
    }
  }
  if (!wrongText) {
    return {
      rank: entry.rank,
      word: entry.word,
      shownMeaning: actual.text,
      actualMeaning: actual.text,
      isTrue: true,
      posLabel: entry.posTags[0]?.label || 'Word',
    };
  }

  return {
    rank: entry.rank,
    word: entry.word,
    shownMeaning: wrongText,
    actualMeaning: actual.text,
    isTrue: false,
    posLabel: entry.posTags[0]?.label || 'Word',
  };
}

export function buildSentenceBuilderRound(
  entry: ParsedWordEntry,
  rng: () => number = Math.random
): SentenceBuilderRound | null {
  const candidates = entry.sentences.filter(
    (s) => s.ceb && s.translation && s.ceb.trim().split(/\s+/).length >= 3 && s.ceb.trim().split(/\s+/).length <= 12
  );
  if (candidates.length === 0) return null;
  const chosen = candidates[Math.floor(rng() * candidates.length)];
  const tokens = chosen.ceb.trim().split(/\s+/);
  let shuffledTokens = deterministicShuffle(tokens, rng);
  if (tokens.length >= 2 && shuffledTokens.join(' ') === tokens.join(' ')) {
    shuffledTokens = [...tokens.slice(1), tokens[0]];
  }
  return {
    rank: entry.rank,
    word: entry.word,
    translation: chosen.translation!,
    translationLang: chosen.translationLang || 'Translation',
    originalSentence: chosen.ceb.trim(),
    tokens,
    shuffledTokens,
  };
}
