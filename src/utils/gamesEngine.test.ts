import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import {
  buildStudiedWordPool,
  buildScrambleRound,
  buildSentenceBuilderRound,
  buildTrueFalseQuestion,
  generateCrosswordPuzzle,
  generateWordSearchPuzzle,
  normalizeWordLetters,
} from './gamesEngine';
import type { RawVocabTuple } from './lessonEngine';

function loadVocab(): RawVocabTuple[] {
  const html = fs.readFileSync('public/index.html', 'utf8');
  const m = html.match(/const VOCAB_GZ_B64 = "([^"]+)";/);
  assert.ok(m, 'VOCAB_GZ_B64 must exist');
  return JSON.parse(zlib.gunzipSync(Buffer.from(m[1], 'base64')).toString('utf8')) as RawVocabTuple[];
}

function makeSeededRng(seed = 42): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

describe('gamesEngine mini-game generators & studied word pool', () => {
  it('draws strictly from studied words (SRS + completed lessons) when enough words are studied', () => {
    const vocab = loadVocab();
    const srs: Record<string, unknown> = { '1': { reps: 1 }, '15': { reps: 2 } };
    const res = buildStudiedWordPool(vocab, srs, [1, 2], 10, 8, true);

    assert.equal(res.usedStarterFallback, false);
    assert.equal(res.studiedCount, 20);
    assert.equal(res.playableWords.length, 20);
    assert.ok(res.playableWords.every((w) => w.rank >= 1 && w.rank <= 20));
  });

  it('gracefully flags starter fallback when user has studied 0 words yet', () => {
    const vocab = loadVocab();
    const res = buildStudiedWordPool(vocab, {}, [], 10, 8, true);

    assert.equal(res.studiedCount, 0);
    assert.equal(res.usedStarterFallback, true);
    assert.equal(res.playableWords.length, 20);
  });

  it('generates a valid intersecting Cebuano crossword with consistent grid letters and clue numbers', () => {
    const vocab = loadVocab();
    const { playableWords } = buildStudiedWordPool(vocab, {}, [1, 2, 3], 10, 8, false);
    const cw = generateCrosswordPuzzle(playableWords, 'mixed', 7, makeSeededRng(101));

    assert.ok(cw.placements.length >= 4, `Expected >=4 placed words, got ${cw.placements.length}`);
    assert.ok(cw.rows > 0 && cw.cols > 0);

    for (const p of cw.placements) {
      assert.ok(p.clue.length > 0);
      assert.equal(cw.cellNumbers[p.row][p.col], p.number);
      for (let i = 0; i < p.answerNorm.length; i++) {
        const r = p.row + (p.dir === 'down' ? i : 0);
        const c = p.col + (p.dir === 'across' ? i : 0);
        assert.equal(cw.grid[r][c], p.answerNorm[i]);
      }
    }
  });

  it('generates a valid Word Search grid where every placed word matches its cells exactly', () => {
    const vocab = loadVocab();
    const { playableWords } = buildStudiedWordPool(vocab, {}, [1, 2, 3], 10, 8, false);
    const ws = generateWordSearchPuzzle(playableWords, 'mixed', 6, 9, makeSeededRng(77));

    assert.equal(ws.size, 9);
    assert.ok(ws.placements.length >= 5);
    for (const p of ws.placements) {
      const read = p.cells.map(({ r, c }) => ws.grid[r][c]).join('');
      assert.equal(read, p.answerNorm);
    }
  });

  it('builds valid Scramble, True/False Flash, and Sentence Builder rounds from studied words', () => {
    const vocab = loadVocab();
    const { playableWords } = buildStudiedWordPool(vocab, {}, [1, 2], 10, 8, false);
    const rng = makeSeededRng(19);

    const target = playableWords.find((w) => normalizeWordLetters(w.word).length >= 4)!;
    const scram = buildScrambleRound(target, 'english', 0, rng);
    assert.equal(scram.letters.length, scram.answerNorm.length);
    assert.notEqual(scram.letters.join(''), scram.answerNorm);

    const tfTrueAndFalse = Array.from({ length: 20 }, (_, i) =>
      buildTrueFalseQuestion(playableWords[i % playableWords.length], playableWords, 'mixed', i, rng)
    );
    assert.ok(tfTrueAndFalse.some((q) => q.isTrue));
    assert.ok(tfTrueAndFalse.some((q) => !q.isTrue && q.shownMeaning !== q.actualMeaning));

    const sentRound = playableWords.map((w) => buildSentenceBuilderRound(w, rng)).find(Boolean);
    assert.ok(sentRound, 'Must build at least one Sentence Builder round from studied words');
    assert.equal(sentRound!.shuffledTokens.length, sentRound!.tokens.length);
  });
});
