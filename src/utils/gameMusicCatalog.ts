import type { GameId } from './gamesEngine';

export type SynthWave = 'sine' | 'triangle' | 'square' | 'sawtooth';
export type PercHit = '' | 'K' | 'S' | 'H' | 'R';

export interface GameMusicTrack {
  id: GameId;
  title: string;
  mood: string;
  bpm: number;
  stepsPerBeat: number;
  filterHz: number;
  leadWave: SynthWave;
  bassWave: SynthWave;
  chordWave: SynthWave;
  leadGain: number;
  bassGain: number;
  chordGain: number;
  lead: Array<number | null>;
  bass: Array<number | null>;
  chords: Array<number[] | null>;
  perc: PercHit[];
}

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * 10 unique procedural Web Audio soundtracks — one distinct musical composition
 * per mini-game (unique tempo, key, scale, melody motif, bassline, chords & groove).
 */
export const GAME_MUSIC_TRACKS: Record<GameId, GameMusicTrack> = {
  falling_words: {
    id: 'falling_words',
    title: 'Neon Cloud Drop',
    mood: 'Arcade Synthwave',
    bpm: 132,
    stepsPerBeat: 2,
    filterHz: 1850,
    leadWave: 'square',
    bassWave: 'triangle',
    chordWave: 'sine',
    leadGain: 0.048,
    bassGain: 0.085,
    chordGain: 0.035,
    // C minor pentatonic driving arpeggio (16 eighth-note steps)
    lead: [72, 75, 79, 75, 82, 79, 75, 72, 74, 77, 82, 77, 79, 75, 74, 72],
    bass: [48, null, 48, 48, 46, null, 46, 46, 44, null, 44, 44, 43, null, 46, 43],
    chords: [[60, 63, 67], null, null, null, [58, 62, 65], null, null, null, [56, 60, 63], null, null, null, [55, 58, 62], null, null, null],
    perc: ['K', 'H', 'S', 'H', 'K', 'H', 'S', 'H', 'K', 'H', 'S', 'H', 'K', 'K', 'S', 'H'],
  },
  crossword: {
    id: 'crossword',
    title: 'Cebuano Café Lo-Fi',
    mood: 'Cozy Puzzle Rhodes',
    bpm: 86,
    stepsPerBeat: 2,
    filterHz: 1200,
    leadWave: 'sine',
    bassWave: 'triangle',
    chordWave: 'triangle',
    leadGain: 0.065,
    bassGain: 0.075,
    chordGain: 0.042,
    // Fmaj7 -> Dm9 -> Gm7 -> C9 mellow café progression
    lead: [72, null, 74, 76, null, 72, 69, null, 70, null, 72, 74, null, 69, 67, null],
    bass: [53, null, null, 57, 50, null, null, 53, 43, null, null, 50, 48, null, 55, null],
    chords: [[65, 69, 72, 76], null, null, null, [62, 65, 69, 72], null, null, null, [62, 65, 67, 70], null, null, null, [60, 64, 67, 70], null, null, null],
    perc: ['K', '', 'R', '', '', 'K', 'R', 'H', 'K', '', 'R', '', '', 'K', 'R', ''],
  },
  word_search: {
    id: 'word_search',
    title: 'Secret Garden Kalimba',
    mood: 'Curious Marimba',
    bpm: 96,
    stepsPerBeat: 2,
    filterHz: 1500,
    leadWave: 'triangle',
    bassWave: 'sine',
    chordWave: 'sine',
    leadGain: 0.072,
    bassGain: 0.075,
    chordGain: 0.032,
    // D Dorian discovery plucks
    lead: [74, 77, 81, null, 79, 77, 74, null, 76, 79, 83, null, 81, 79, 76, 74],
    bass: [50, null, 57, null, 50, null, 55, null, 48, null, 55, null, 50, null, 57, null],
    chords: [[62, 65, 69], null, null, null, [62, 67, 71], null, null, null, [60, 64, 67], null, null, null, [62, 65, 69], null, null, null],
    perc: ['R', '', 'H', 'R', '', '', 'H', '', 'R', '', 'H', 'R', '', 'R', 'H', ''],
  },
  memory_flip: {
    id: 'memory_flip',
    title: 'Carillon Music Box',
    mood: 'Playful Waltz',
    bpm: 104,
    stepsPerBeat: 2,
    filterHz: 2100,
    leadWave: 'sine',
    bassWave: 'triangle',
    chordWave: 'sine',
    leadGain: 0.068,
    bassGain: 0.072,
    chordGain: 0.036,
    // G Major 12-step 3/4 music-box waltz
    lead: [79, 83, 86, 83, 81, 79, 76, 79, 83, 81, 78, 74],
    bass: [55, null, 62, 55, null, 62, 52, null, 59, 50, null, 57],
    chords: [[67, 71, 74], null, [67, 71], null, [67, 71], null, [64, 67, 71], null, [64, 67], [62, 66, 69], null, [62, 66]],
    perc: ['K', '', 'H', '', 'H', '', 'K', '', 'H', '', 'R', ''],
  },
  scramble: {
    id: 'scramble',
    title: 'Bouncy Toy-Box Groove',
    mood: 'Upbeat Wordplay',
    bpm: 118,
    stepsPerBeat: 2,
    filterHz: 1750,
    leadWave: 'triangle',
    bassWave: 'square',
    chordWave: 'triangle',
    leadGain: 0.072,
    bassGain: 0.042,
    chordGain: 0.034,
    // Bb Major playful syncopation
    lead: [70, 74, null, 77, 79, 77, 74, null, 75, 79, null, 82, 81, 77, 74, 70],
    bass: [46, 58, 46, null, 53, 46, 50, 53, 51, 63, 51, null, 53, 48, 53, 46],
    chords: [[58, 62, 65], null, null, null, [58, 62, 65], null, null, null, [63, 67, 70], null, null, null, [60, 65, 69], null, null, null],
    perc: ['K', 'H', 'S', 'H', 'K', 'R', 'S', 'H', 'K', 'H', 'S', 'H', 'K', 'S', 'R', 'H'],
  },
  speed_blitz: {
    id: 'speed_blitz',
    title: 'Turbo Chiptune Rush',
    mood: 'High-Energy 8-Bit',
    bpm: 152,
    stepsPerBeat: 2,
    filterHz: 2200,
    leadWave: 'square',
    bassWave: 'square',
    chordWave: 'triangle',
    leadGain: 0.046,
    bassGain: 0.044,
    chordGain: 0.032,
    // A Minor adrenaline chiptune riff
    lead: [69, 72, 76, 81, 79, 76, 72, 76, 74, 77, 81, 84, 83, 79, 76, 74],
    bass: [45, 45, 57, 45, 43, 43, 55, 43, 41, 41, 53, 41, 40, 40, 52, 43],
    chords: [[69, 72, 76], null, null, null, [67, 71, 74], null, null, null, [65, 69, 72], null, null, null, [64, 68, 71], null, null, null],
    perc: ['K', 'H', 'S', 'H', 'K', 'K', 'S', 'H', 'K', 'H', 'S', 'H', 'K', 'S', 'S', 'H'],
  },
  true_false: {
    id: 'true_false',
    title: 'Quiz Show Funk',
    mood: 'Snappy Reflex Funk',
    bpm: 124,
    stepsPerBeat: 2,
    filterHz: 1650,
    leadWave: 'sawtooth',
    bassWave: 'triangle',
    chordWave: 'square',
    leadGain: 0.042,
    bassGain: 0.09,
    chordGain: 0.028,
    // E Dorian funky game-show stabs
    lead: [76, null, 79, 76, null, 74, 71, null, 76, 78, 79, null, 81, 79, 74, null],
    bass: [40, null, 40, 43, 45, null, 47, 45, 40, null, 40, 43, 47, 45, 43, 42],
    chords: [[64, 67, 71], null, null, [64, 67, 71], null, null, [62, 66, 69], null, [64, 67, 71], null, null, [64, 67, 71], null, [66, 69, 73], null, null],
    perc: ['K', 'H', 'S', 'H', 'K', 'H', 'S', 'K', 'K', 'H', 'S', 'H', 'K', 'R', 'S', 'H'],
  },
  hangman: {
    id: 'hangman',
    title: 'Lantern Night Serenade',
    mood: 'Nocturnal Parol Harp',
    bpm: 92,
    stepsPerBeat: 2,
    filterHz: 1350,
    leadWave: 'sine',
    bassWave: 'sine',
    chordWave: 'triangle',
    leadGain: 0.068,
    bassGain: 0.075,
    chordGain: 0.038,
    // A Aeolian atmospheric lantern harp
    lead: [81, 76, 72, 76, 79, 76, 71, 76, 77, 72, 69, 72, 76, 71, 68, 71],
    bass: [45, null, null, null, 43, null, null, null, 41, null, null, null, 40, null, 47, null],
    chords: [[57, 60, 64], null, null, null, [55, 59, 62], null, null, null, [53, 57, 60], null, null, null, [52, 56, 59], null, null, null],
    perc: ['R', '', '', 'H', '', '', 'R', '', 'R', '', '', 'H', '', '', 'R', ''],
  },
  sentence_builder: {
    id: 'sentence_builder',
    title: 'Island Guitar Breeze',
    mood: 'Sunny Acoustic Flow',
    bpm: 108,
    stepsPerBeat: 2,
    filterHz: 1600,
    leadWave: 'triangle',
    bassWave: 'triangle',
    chordWave: 'sine',
    leadGain: 0.068,
    bassGain: 0.078,
    chordGain: 0.038,
    // C -> G -> Am -> F sunny Visayan acoustic progression
    lead: [72, 76, 79, null, 74, 79, 83, null, 72, 76, 81, null, 77, 76, 74, 72],
    bass: [48, null, 55, null, 43, null, 50, null, 45, null, 52, null, 41, null, 48, 43],
    chords: [[60, 64, 67], null, [60, 64], null, [59, 62, 67], null, [59, 62], null, [57, 60, 64], null, [57, 60], null, [53, 57, 60], null, [55, 59, 62], null],
    perc: ['K', 'H', 'R', 'H', 'K', 'H', 'R', 'H', 'K', 'H', 'R', 'H', 'K', 'H', 'R', 'H'],
  },
  type_rush: {
    id: 'type_rush',
    title: 'Synthwave Keystroke Drive',
    mood: 'Pulsing Cyber Rhythm',
    bpm: 140,
    stepsPerBeat: 2,
    filterHz: 1950,
    leadWave: 'sawtooth',
    bassWave: 'sawtooth',
    chordWave: 'triangle',
    leadGain: 0.044,
    bassGain: 0.048,
    chordGain: 0.032,
    // D Minor driving synthwave pulse
    lead: [74, null, 77, 74, 81, null, 79, 77, 70, null, 74, 77, 76, 74, 72, 74],
    bass: [38, 38, 50, 38, 38, 38, 50, 38, 46, 46, 58, 46, 48, 48, 55, 52],
    chords: [[62, 65, 69], null, null, null, [62, 65, 69], null, null, null, [58, 62, 65], null, null, null, [60, 64, 67], null, null, null],
    perc: ['K', 'H', 'S', 'H', 'K', 'H', 'S', 'H', 'K', 'H', 'S', 'H', 'K', 'K', 'S', 'H'],
  },
};

export function getTrackFingerprint(track: GameMusicTrack): string {
  return JSON.stringify({
    bpm: track.bpm,
    leadWave: track.leadWave,
    bassWave: track.bassWave,
    lead: track.lead,
    bass: track.bass,
  });
}
