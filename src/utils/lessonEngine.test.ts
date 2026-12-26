import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import {
  blankSentenceDiacriticSafe,
  buildExtendedLessonSteps,
  buildTypingHint,
  evaluateTypedAnswer,
  type RawVocabTuple,
} from './lessonEngine';

function loadEmbeddedVocab(): RawVocabTuple[] {
  const html = fs.readFileSync('public/index.html', 'utf8');
  const match = html.match(/const VOCAB_GZ_B64 = "([^"]+)";/);
  assert.ok(match, 'VOCAB_GZ_B64 must exist in public/index.html');
  const jsonStr = zlib.gunzipSync(Buffer.from(match[1], 'base64')).toString('utf8');
  return JSON.parse(jsonStr) as RawVocabTuple[];
}

describe('lessonEngine multi-stage Duolingo curriculum', () => {
  it('covers all 5 required content tracks, all 3 quiz formats, and both sample sentences in every unified 10-word lesson', () => {
    const vocab = loadEmbeddedVocab();
    const lesson1 = vocab.slice(0, 10);
    const steps = buildExtendedLessonSteps(lesson1);

    // 20 (Stage 1: 10 EN + 10 TL) + 2 (Stage 2: Match Pairs) + 20 (Stage 3: 10 s1 choice + 10 s2 typing) + 20 (Stage 4: 10 EN->CEB + 10 TL->CEB) = 62 steps
    assert.equal(steps.length, 62);

    const modes = new Set(steps.map((s) => s.mode));
    const formats = new Set(steps.map((s) => s.format));

    assert.ok(modes.has('ceb_to_en'), 'Must include Cebuano -> English');
    assert.ok(modes.has('ceb_to_tl'), 'Must include Cebuano -> Tagalog');
    assert.ok(modes.has('en_to_ceb'), 'Must include English -> Cebuano');
    assert.ok(modes.has('tl_to_ceb'), 'Must include Tagalog -> Cebuano');
    assert.ok(modes.has('fill_blank'), 'Must include Fill in the Blank sample sentences');
    assert.ok(modes.has('match_pairs'), 'Must include Match Pairs checkpoint');

    assert.ok(formats.has('choice'), 'Must include Multiple Choice format');
    assert.ok(formats.has('typing'), 'Must include Typing format');
    assert.ok(formats.has('match'), 'Must include Match Pairs format');

    // Every word in Lesson 1 has both s1 (choice) and s2 (typing) in Stage 3
    const stage3Steps = steps.filter((s) => s.stage === 3);
    assert.equal(stage3Steps.length, 20);
    const stage3Ranks = new Set(stage3Steps.filter((s) => s.item).map((s) => s.item![0]));
    assert.equal(stage3Ranks.size, 10);

    // Exactly 10 final word checks (one SM-2 rating prompt per word)
    const finalChecks = steps.filter((s) => s.isFinalWordCheck);
    assert.equal(finalChecks.length, 10);
  });

  it('completes Lesson 470 (10 words) and extends through Lesson 500 (10 words) with full multi-stage curriculum and blankable sentences', () => {
    const vocab = loadEmbeddedVocab();
    assert.equal(vocab.length, 5000);

    const lesson470 = vocab.slice(4690, 4700);
    assert.equal(lesson470.length, 10);
    const steps470 = buildExtendedLessonSteps(lesson470);
    assert.ok(steps470.length >= 40);
    assert.equal(steps470.filter((s) => s.isFinalWordCheck).length, 10);

    const lesson500 = vocab.slice(4990, 5000);
    assert.equal(lesson500.length, 10);
    const steps500 = buildExtendedLessonSteps(lesson500);
    // All 10 words in Lesson 500 have EN + TL + 3 blankable sentences => full 62-step lesson
    assert.equal(steps500.length, 62);
    const stages500 = new Set(steps500.map((s) => s.stage));
    assert.ok(stages500.has(1) && stages500.has(2) && stages500.has(3) && stages500.has(4));
    assert.equal(steps500.filter((s) => s.isFinalWordCheck).length, 10);

    // Every word in Lesson 500 plus promoted daily-life words must blank cleanly in all 3 of its sample sentences
    const byWord = new Map<string, RawVocabTuple>();
    for (const entry of vocab) byWord.set(entry[1].toLowerCase(), entry);
    const sampleDailyWords = ['kompyuter', 'respeto', 'pasensya', 'meryenda', 'kutsara', 'dentista', 'taksi', 'pisara', 'lagi', 'simbako'];
    const entriesToCheck: RawVocabTuple[] = [
      ...lesson500,
      ...sampleDailyWords.map((w) => {
        const found = byWord.get(w);
        assert.ok(found, `Expected word "${w}" in vocab`);
        return found;
      }),
    ];
    for (const entry of entriesToCheck) {
      for (const rawSent of [entry[6], entry[7], entry[8]]) {
        const blankRes = blankSentenceDiacriticSafe(entry[1], rawSent || '');
        assert.equal(blankRes.wasBlanked, true, `Expected blankable sentence for #${entry[0]} ${entry[1]}: ${rawSent}`);
      }
    }

    // Also keep synthetic short-lesson (3 words) fallback test coverage
    const shortLesson = vocab.slice(4690, 4693);
    const shortSteps = buildExtendedLessonSteps(shortLesson);
    assert.ok(shortSteps.length >= 10);
    assert.equal(shortSteps.filter((s) => s.isFinalWordCheck).length, 3);
  });

  it('blanks accented Cebuano words diacritic-insensitively and gracefully falls back for inflected-only sentences', () => {
    const accented = blankSentenceDiacriticSafe(
      'sumbingay',
      'Ang sumbíngay sa magpupúgas — The parable of the sower.'
    );
    assert.equal(accented.wasBlanked, true);
    assert.equal(accented.blanked, 'Ang ______ sa magpupúgas');
    assert.equal(accented.matchedText, 'sumbíngay');
    assert.equal(accented.translationLang, 'English');

    const inflected = blankSentenceDiacriticSafe(
      'paghulip',
      'Akuy muhúlip níya samtang nagbakasiyun siya — I’ll fill in for her.'
    );
    assert.equal(inflected.wasBlanked, false);
    assert.equal(inflected.blanked, 'Akuy muhúlip níya samtang nagbakasiyun siya');
  });

  it('evaluates typed answers with diacritic tolerance, 1-letter near-miss grace, and progressive hints', () => {
    assert.deepEqual(evaluateTypedAnswer('  DILÌ! ', 'dili'), {
      isCorrect: true,
      isNearMiss: false,
      feedbackNote: null,
    });

    const typo = evaluateTypedAnswer('sulot', 'sulat');
    assert.equal(typo.isCorrect, true);
    assert.equal(typo.isNearMiss, true);
    assert.ok(typo.feedbackNote && typo.feedbackNote.includes('sulat'));

    // Short 2-letter words must not get 1-letter typo grace (otherwise "sa" would match "si"!)
    const shortWrong = evaluateTypedAnswer('si', 'sa');
    assert.equal(shortWrong.isCorrect, false);

    assert.equal(buildTypingHint('sulat', 1), 's _ _ _ _');
    assert.equal(buildTypingHint('sulat', 2), 's u _ _ _');
  });
});
