import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import {
  blankSentenceDiacriticSafe,
  buildBlankUnderscores,
  buildExtendedLessonSteps,
  buildTypingHint,
  countBlankLetters,
  evaluateTypedAnswer,
  scrubFillBlankNotes,
  stripDiacritics,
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

  it('achieves 100% (5,000/5,000) blankable card coverage across the entire deck including daily-life and affixed roots', () => {
    const vocab = loadEmbeddedVocab();
    assert.equal(vocab.length, 5000);

    let unblankable = 0;
    for (const entry of vocab) {
      const ok = [entry[6], entry[7], entry[8]].some(
        (raw) => raw && blankSentenceDiacriticSafe(entry[1], raw).wasBlanked
      );
      if (!ok) unblankable++;
    }
    assert.equal(unblankable, 0, 'Every single card out of 5,000 must have at least one blankable sentence');

    const lesson470 = vocab.slice(4690, 4700);
    assert.equal(lesson470.length, 10);
    const steps470 = buildExtendedLessonSteps(lesson470);
    assert.ok(steps470.length >= 40);
    assert.equal(steps470.filter((s) => s.isFinalWordCheck).length, 10);

    const lesson500 = vocab.slice(4990, 5000);
    assert.equal(lesson500.length, 10);
    const steps500 = buildExtendedLessonSteps(lesson500);
    assert.equal(steps500.length, 62);
    const stages500 = new Set(steps500.map((s) => s.stage));
    assert.ok(stages500.has(1) && stages500.has(2) && stages500.has(3) && stages500.has(4));
    assert.equal(steps500.filter((s) => s.isFinalWordCheck).length, 10);

    // Every word in Lesson 500 plus promoted daily-life words must blank cleanly in all 3 of its sample sentences
    const byPlainWord = new Map<string, RawVocabTuple>();
    for (const entry of vocab) byPlainWord.set(stripDiacritics(entry[1]).toLowerCase(), entry);
    const sampleDailyWords = ['kompyuter', 'respeto', 'pasensya', 'meryenda', 'kutsara', 'dentista', 'taksi', 'pisara', 'lagi', 'simbako'];
    const entriesToCheck: RawVocabTuple[] = [
      ...lesson500,
      ...sampleDailyWords.map((w) => {
        const found = byPlainWord.get(w);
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

    // Synthetic short-lesson (3 words) fallback test coverage
    const shortLesson = vocab.slice(4690, 4693);
    const shortSteps = buildExtendedLessonSteps(shortLesson);
    assert.ok(shortSteps.length >= 10);
    assert.equal(shortSteps.filter((s) => s.isFinalWordCheck).length, 3);
  });

  it('blanks accented Cebuano words diacritic-insensitively, handles affixed roots, and falls back when stem is absent', () => {
    const accented = blankSentenceDiacriticSafe(
      'sumbingay',
      'Ang sumbíngay sa magpupúgas — The parable of the sower.'
    );
    assert.equal(accented.wasBlanked, true);
    assert.equal(accented.blanked, 'Ang ______ sa magpupúgas');
    assert.equal(accented.matchedText, 'sumbíngay');
    assert.equal(accented.translationLang, 'English');

    // Affix-aware root blanking (e.g. root "bása" inside "mobása")
    const affixed = blankSentenceDiacriticSafe(
      'bása',
      'Ganáhan ko mobása og libro. || I like to read books. || Gusto kong magbasa ng libro.'
    );
    assert.equal(affixed.wasBlanked, true);
    assert.equal(affixed.affixPrefix, 'mo');
    assert.equal(affixed.matchedText, 'bása');
    assert.equal(affixed.affixSuffix, '');
    assert.equal(affixed.blanked, 'Ganáhan ko ______ og libro.');

    const inflected = blankSentenceDiacriticSafe(
      'paghulip',
      'Akuy muhúlip níya samtang nagbakasiyun siya — I’ll fill in for her.'
    );
    assert.equal(inflected.wasBlanked, false);
    assert.equal(inflected.blanked, 'Akuy muhúlip níya samtang nagbakasiyun siya');
  });

  it('builds exact letter-count underscore hints and scrubs answer leaks from descriptive pills', () => {
    assert.equal(buildBlankUnderscores('adúnay'), '_ _ _ _ _ _');
    assert.equal(buildBlankUnderscores('kanus-a'), '_ _ _ _ _ - _');
    assert.equal(buildBlankUnderscores("bisa'g"), "_ _ _ _ ' _");
    assert.equal(countBlankLetters('adúnay'), 6);
    assert.equal(countBlankLetters('kanus-a'), 6);
    assert.equal(countBlankLetters('sa mga'), 5);

    // Leak-prevention scrubber must keep semantic metadata while stripping answer/stem leaks
    const scrubbedExistential = scrubFillBlankNotes(
      ["formal existential 'aduna' contracted with -y"],
      'adúnay',
      'aduna'
    );
    assert.equal(scrubbedExistential.length, 1);
    assert.ok(!scrubbedExistential[0].toLowerCase().includes('aduna'));
    assert.ok(scrubbedExistential[0].toLowerCase().includes('formal existential'));

    const scrubbedHomograph = scrubFillBlankNotes(
      ["final stress, no glottal stop; distinct from 'walà' = none / did not"],
      'wala'
    );
    assert.deepEqual(scrubbedHomograph, ['final stress, no glottal stop']);

    const scrubbedSafe = scrubFillBlankNotes(
      ['exclusive: excludes the listener', 'locative / instrumental noun'],
      'ámong'
    );
    assert.deepEqual(scrubbedSafe, ['exclusive: excludes the listener', 'locative / instrumental noun']);
  });

  it('evaluates typed answers with diacritic tolerance, o/u/e/i variant acceptance, 1-letter near-miss grace, and progressive hints', () => {
    assert.deepEqual(evaluateTypedAnswer('  DILÌ! ', 'dili'), {
      isCorrect: true,
      isNearMiss: false,
      feedbackNote: null,
    });

    // Standard Cebuano orthographic variants (o/u, e/i, apostrophe) are accepted cleanly
    const variant = evaluateTypedAnswer('lingkuranan', 'lingkoránan');
    assert.equal(variant.isCorrect, true);
    assert.equal(variant.isNearMiss, false);
    assert.ok(variant.feedbackNote && variant.feedbackNote.includes('lingkoránan'));

    const apostropheVar = evaluateTypedAnswer("aduna'y", 'adúnay');
    assert.equal(apostropheVar.isCorrect, true);
    assert.equal(apostropheVar.isNearMiss, false);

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
