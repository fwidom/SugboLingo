import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { GAME_MUSIC_TRACKS, getTrackFingerprint, midiToFreq } from './gameMusicCatalog';
import type { GameId } from './gamesEngine';

const ALL_GAME_IDS: GameId[] = [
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

describe('gameMusicCatalog — 10 unique procedural game soundtracks', () => {
  it('defines a complete, valid soundtrack for every one of the 10 mini-games', () => {
    for (const id of ALL_GAME_IDS) {
      const track = GAME_MUSIC_TRACKS[id];
      assert.ok(track, `Missing soundtrack for ${id}`);
      assert.equal(track.id, id);
      assert.ok(track.title.length >= 4);
      assert.ok(track.bpm >= 75 && track.bpm <= 170, `BPM out of range for ${id}: ${track.bpm}`);
      assert.ok(track.lead.length >= 12);
      assert.equal(track.bass.length, track.lead.length);
      assert.equal(track.chords.length, track.lead.length);
      assert.equal(track.perc.length, track.lead.length);
    }
  });

  it('guarantees every game has a unique track title, unique BPM, and unique musical fingerprint', () => {
    const titles = new Set<string>();
    const fingerprints = new Set<string>();
    const bpms = new Set<number>();

    for (const id of ALL_GAME_IDS) {
      const t = GAME_MUSIC_TRACKS[id];
      assert.equal(titles.has(t.title), false, `Duplicate title: ${t.title}`);
      titles.add(t.title);

      const fp = getTrackFingerprint(t);
      assert.equal(fingerprints.has(fp), false, `Duplicate music pattern for ${id}`);
      fingerprints.add(fp);

      bpms.add(t.bpm);
    }

    assert.equal(titles.size, 10);
    assert.equal(fingerprints.size, 10);
    assert.equal(bpms.size, 10, 'Each game soundtrack should have its own distinct tempo');
  });

  it('converts MIDI note numbers to accurate standard concert pitch frequencies', () => {
    assert.equal(Math.round(midiToFreq(69)), 440);
    assert.ok(Math.abs(midiToFreq(60) - 261.6256) < 0.01);
  });
});
