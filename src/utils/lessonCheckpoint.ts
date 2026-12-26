import { parseWordEntry } from './wordEntryParser';
import type { RawVocabTuple } from './lessonEngine';
import type { GameId } from './gamesEngine';

export const ALL_CHECKPOINT_GAME_IDS: readonly GameId[] = [
  'falling_words',
  'crossword',
  'word_search',
  'memory_flip',
  'scramble',
  'speed_blitz',
  'true_false',
  'hangman',
  'sentence_builder',
  'type_rush',
];

export interface LessonCheckpointTracker {
  targetWordCount: number;
  lessonRankSet: Set<number>;
  encounteredInCycle: Set<number>;
  usedGames: Set<GameId>;
  completedCheckpoints: number;
}

export interface EncounterUpdateResult {
  triggered: boolean;
  encounteredCount: number;
  targetWordCount: number;
  checkpointNumber: number;
}

/**
 * Determines which mini-games can cleanly run on the current lesson's words.
 * Excludes `sentence_builder` only if fewer than 2 words in the lesson have
 * a 3–11 token Cebuano sample sentence with translation.
 */
export function getEligibleCheckpointGames(
  lessonWords: readonly RawVocabTuple[],
  allGameIds: readonly GameId[] = ALL_CHECKPOINT_GAME_IDS
): GameId[] {
  let validSentenceCount = 0;
  for (const tuple of lessonWords) {
    const parsed = parseWordEntry(tuple);
    const hasGoodSentence = parsed.sentences.some((s) => {
      if (!s || !s.ceb || !s.translation) return false;
      const len = s.ceb.trim().split(/\s+/).length;
      return len >= 3 && len <= 11;
    });
    if (hasGoodSentence) validSentenceCount++;
  }

  return allGameIds.filter((id) => {
    if (id === 'sentence_builder' && validSentenceCount < 2) return false;
    return true;
  });
}

export function createLessonCheckpointTracker(
  lessonWords: readonly RawVocabTuple[]
): LessonCheckpointTracker {
  const lessonRankSet = new Set<number>(lessonWords.map((w) => w[0]));
  return {
    targetWordCount: lessonRankSet.size,
    lessonRankSet,
    encounteredInCycle: new Set<number>(),
    usedGames: new Set<GameId>(),
    completedCheckpoints: 0,
  };
}

/**
 * Records word ranks encountered in the just-finished lesson step.
 * Triggers a checkpoint whenever the learner has encountered ALL words in the lesson
 * (e.g., all 10 words) during the current cycle AND there are more steps remaining to continue to.
 */
export function recordLessonEncounter(
  tracker: LessonCheckpointTracker,
  ranks: readonly number[],
  hasMoreLessonSteps: boolean
): EncounterUpdateResult {
  for (const rank of ranks) {
    if (tracker.lessonRankSet.has(rank)) {
      tracker.encounteredInCycle.add(rank);
    }
  }

  const encounteredCount = tracker.encounteredInCycle.size;
  if (
    tracker.targetWordCount > 0 &&
    encounteredCount >= tracker.targetWordCount &&
    hasMoreLessonSteps
  ) {
    tracker.encounteredInCycle.clear();
    tracker.completedCheckpoints += 1;
    return {
      triggered: true,
      encounteredCount: tracker.targetWordCount,
      targetWordCount: tracker.targetWordCount,
      checkpointNumber: tracker.completedCheckpoints,
    };
  }

  return {
    triggered: false,
    encounteredCount,
    targetWordCount: tracker.targetWordCount,
    checkpointNumber: tracker.completedCheckpoints,
  };
}

/**
 * Picks a random mini-game for the checkpoint that has NOT been played yet
 * in this lesson session. Never repeats within a session until all eligible
 * games have been played once.
 */
export function pickNextCheckpointGame(
  tracker: LessonCheckpointTracker,
  eligibleGameIds: readonly GameId[],
  rng: () => number = Math.random
): GameId | null {
  if (!eligibleGameIds.length) return null;

  let remaining = eligibleGameIds.filter((id) => !tracker.usedGames.has(id));
  if (remaining.length === 0) {
    // Only reached if a learner triggers more checkpoints than total distinct games (>10)
    tracker.usedGames.clear();
    remaining = [...eligibleGameIds];
  }

  const idx = Math.floor(rng() * remaining.length);
  const chosen = remaining[Math.max(0, Math.min(remaining.length - 1, idx))];
  tracker.usedGames.add(chosen);
  return chosen;
}
