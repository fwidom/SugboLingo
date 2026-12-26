import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_CHECKPOINT_GAME_IDS,
  createLessonCheckpointTracker,
  recordLessonEncounter,
  pickNextCheckpointGame,
  getEligibleCheckpointGames,
} from './lessonCheckpoint';
import { buildExtendedLessonSteps, type RawVocabTuple } from './lessonEngine';

function makeLessonWords(count = 10): RawVocabTuple[] {
  return Array.from({ length: count }, (_, i) => [
    i + 1,
    `pulong${i + 1}`,
    1000 - i * 20,
    1,
    `(n) word meaning ${i + 1}`,
    `salita ${i + 1}`,
    `Kini mao ang pulong${i + 1} karon — This is word ${i + 1} today`,
    `Nindot kaayo ang pulong${i + 1} — Word ${i + 1} is very nice`,
  ]);
}

describe('lessonCheckpoint — 10-word encounter trigger & non-repeating random mini-game selector', () => {
  it('triggers a checkpoint every single time all 10 words are encountered across a full lesson', () => {
    const words = makeLessonWords(10);
    const steps = buildExtendedLessonSteps(words);
    const tracker = createLessonCheckpointTracker(words);
    const eligible = getEligibleCheckpointGames(words);

    const triggeredAtSteps: number[] = [];
    const chosenGames: string[] = [];

    for (let i = 0; i < steps.length; i++) {
      const step = steps[i];
      const ranks =
        step.mode === 'match_pairs' && step.pairs
          ? step.pairs.map((p) => p.rank)
          : step.item
          ? [step.item[0]]
          : [];
      const hasMore = i < steps.length - 1;
      const res = recordLessonEncounter(tracker, ranks, hasMore);
      if (res.triggered) {
        triggeredAtSteps.push(i + 1);
        const game = pickNextCheckpointGame(tracker, eligible);
        assert.ok(game);
        chosenGames.push(game);
      }
    }

    // Stages 1a (10), 1b (10), 2 (5+5=10), 3a (10), 3b (10), 4a (10) -> 6 checkpoints before final Stage 4b completes
    assert.equal(triggeredAtSteps.length, 6);
    assert.deepEqual(triggeredAtSteps, [10, 20, 22, 32, 42, 52]);
    // Every checkpoint game in the session MUST be unique (zero repeats!)
    assert.equal(new Set(chosenGames).size, chosenGames.length);
  });

  it('never repeats any of the 10 games across 10 consecutive checkpoints in a session', () => {
    const words = makeLessonWords(10);
    const tracker = createLessonCheckpointTracker(words);
    const picked = new Set<string>();

    for (let c = 0; c < ALL_CHECKPOINT_GAME_IDS.length; c++) {
      const g = pickNextCheckpointGame(tracker, ALL_CHECKPOINT_GAME_IDS);
      assert.ok(g);
      assert.equal(picked.has(g), false, `Game ${g} repeated on checkpoint #${c + 1}`);
      picked.add(g);
    }

    assert.equal(picked.size, 10);
  });

  it('does not trigger on duplicate encounters of the same word before all 10 distinct words are seen', () => {
    const words = makeLessonWords(10);
    const tracker = createLessonCheckpointTracker(words);

    for (let i = 0; i < 15; i++) {
      const res = recordLessonEncounter(tracker, [1, 2, 3], true);
      assert.equal(res.triggered, false);
      assert.equal(res.encounteredCount, 3);
    }

    // Complete remaining 7 distinct words
    const res = recordLessonEncounter(tracker, [4, 5, 6, 7, 8, 9, 10], true);
    assert.equal(res.triggered, true);
    assert.equal(res.checkpointNumber, 1);
  });

  it('handles final short lesson (3 words) and filters sentence_builder when sample sentences are missing', () => {
    const shortWords: RawVocabTuple[] = [
      [4691, 'abak', 3, 1, '(n) mat', 'banig', '', ''],
      [4692, 'bantay', 3, 1, '(v) guard', 'bantay', '', ''],
      [4693, 'dagan', 3, 1, '(v) run', 'takbo', '', ''],
    ];
    const eligible = getEligibleCheckpointGames(shortWords);
    assert.equal(eligible.includes('sentence_builder'), false);
    assert.equal(eligible.length, 9);

    const tracker = createLessonCheckpointTracker(shortWords);
    assert.equal(recordLessonEncounter(tracker, [4691], true).triggered, false);
    assert.equal(recordLessonEncounter(tracker, [4692], true).triggered, false);
    assert.equal(recordLessonEncounter(tracker, [4693], true).triggered, true);
  });
});
