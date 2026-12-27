import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { UNITS_01_03 } from "./grammar/units-01-03.mjs";
import { UNITS_04_07 } from "./grammar/units-04-07.mjs";
import { UNITS_08_11 } from "./grammar/units-08-11.mjs";
import { UNITS_12_15 } from "./grammar/units-12-15.mjs";
import { UNITS_16_19 } from "./grammar/units-16-19.mjs";
import { UNITS_20_23 } from "./grammar/units-20-23.mjs";
import { UNITS_24_27 } from "./grammar/units-24-27.mjs";
import { UNITS_28_31 } from "./grammar/units-28-31.mjs";
import { UNITS_32_35 } from "./grammar/units-32-35.mjs";
import { UNITS_36_39 } from "./grammar/units-36-39.mjs";
import { UNITS_40_43 } from "./grammar/units-40-43.mjs";
import { UNITS_44_47 } from "./grammar/units-44-47.mjs";
import { UNITS_48_50 } from "./grammar/units-48-50.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");

const ALL_UNITS = [
  ...UNITS_01_03,
  ...UNITS_04_07,
  ...UNITS_08_11,
  ...UNITS_12_15,
  ...UNITS_16_19,
  ...UNITS_20_23,
  ...UNITS_24_27,
  ...UNITS_28_31,
  ...UNITS_32_35,
  ...UNITS_36_39,
  ...UNITS_40_43,
  ...UNITS_44_47,
  ...UNITS_48_50,
];

function mulberry32(seed) {
  let t = seed >>> 0;
  return function () {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleChoicesDeterministically(choices, correctIdx, seed) {
  const rng = mulberry32(seed);
  const indexed = choices.map((text, idx) => ({ text, isCorrect: idx === correctIdx }));
  for (let i = indexed.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = indexed[i];
    indexed[i] = indexed[j];
    indexed[j] = tmp;
  }
  const newChoices = indexed.map((x) => x.text);
  const newAnswer = indexed.findIndex((x) => x.isCorrect);
  return { choices: newChoices, answer: newAnswer };
}

/**
 * Strip parenthetical meta-glosses from Cebuano pattern strings so they don't
 * give away grammar answers when presented as quiz prompts or choices.
 * Returns { clean, note }.
 */
function cleanCebPattern(raw) {
  let s = String(raw || "").trim();
  const notes = [];
  s = s.replace(/\s*\(([^)]+)\)/g, (match, inner) => {
    notes.push(inner.trim());
    return "";
  });
  s = s.replace(/\[([^\]]+)\]/g, "$1");
  s = s.replace(/\s{2,}/g, " ").replace(/\s+([?.!,;:])/g, "$1").trim();
  return { clean: s, note: notes.join("; ") };
}

function cleanEnPattern(raw) {
  let s = String(raw || "").trim();
  s = s.replace(/\s*\((?:Actor|Goal|Object|Beneficiary|Locative|Instrumental|Factual|Non-Factual|Afactual|Formal|Colloquial|lit\.|literal)[^)]*\)/gi, "");
  s = s.replace(/\s{2,}/g, " ").replace(/\s+([?.!,;:])/g, "$1").trim();
  return s;
}

function isGoodDistractorText(text) {
  const s = String(text || "").trim();
  if (!s || s.length < 3) return false;
  if (
    s.includes("|") ||
    /^(?:Formal|Spoken|Direct|Indirect|Pattern|All |Six |Four |Five |Three |Two |AF:|OF:|GF:|BF:|LF:|IF:)/i.test(s) ||
    /(?:Negations!?|Verb Classes|Aspects\/Voices)$/i.test(s)
  ) {
    return false;
  }
  return true;
}

/**
 * Curated Cebuano grammatical contrast groups for Cloze drills.
 * Every group has explicit mutually exclusive / non-synonymous distractors so
 * there is ALWAYS exactly one grammatically correct answer for the blank.
 */
const CLOZE_GROUPS = [
  {
    name: "case markers",
    tokens: {
      ang: ["sa", "si", "ni", "kang"],
      sa: ["ang", "si", "ni", "nga"],
      si: ["ni", "ang", "sa", "kang"],
      ni: ["si", "ang", "kang", "sa"],
      kang: ["si", "ni", "ang", "nga"],
      ug: ["ang", "si", "ni", "nga"],
      og: ["ang", "si", "ni", "nga"],
      nga: ["ang", "sa", "si", "kay"],
      mga: ["ang", "sa", "si", "nga"],
    },
  },
  {
    name: "negators & existentials",
    tokens: {
      dili: ["wala", "ayaw", "may", "duna"],
      wala: ["dili", "ayaw", "may", "duna"],
      walay: ["dili", "ayaw", "dunay", "adunay"],
      ayaw: ["dili", "wala", "may", "duna"],
      may: ["wala", "dili", "ayaw", "walay"],
      duna: ["wala", "dili", "ayaw", "walay"],
      dunay: ["walay", "dili", "ayaw", "wala"],
      adunay: ["walay", "dili", "ayaw", "wala"],
    },
  },
  {
    name: "enclitic particles",
    tokens: {
      man: ["ba", "kono", "unta", "kaha"],
      sab: ["ba", "kono", "unta", "pa"],
      pod: ["ba", "kono", "unta", "pa"],
      usab: ["ba", "kono", "unta", "pa"],
      ba: ["man", "kono", "unta", "lang"],
      lang: ["ba", "kono", "unta", "pa"],
      ra: ["ba", "kono", "unta", "pa"],
      pa: ["na", "ba", "kono", "unta"],
      na: ["pa", "ba", "kono", "unta"],
      diay: ["kono", "unta", "ba", "pa"],
      gyud: ["kono", "unta", "ba", "kaha"],
      jud: ["kono", "unta", "ba", "kaha"],
      kono: ["diay", "unta", "ba", "lang"],
      unta: ["kono", "diay", "ba", "pa"],
      kaha: ["kono", "diay", "unta", "lang"],
      baya: ["kono", "unta", "ba", "kaha"],
      lagi: ["kono", "unta", "ba", "kaha"],
    },
  },
  {
    name: "interrogatives",
    tokens: {
      unsa: ["kinsa", "asa", "kanus-a", "pila"],
      unsay: ["kinsay", "asa", "diin", "pila"],
      kinsa: ["unsa", "asa", "kanus-a", "pila"],
      kinsay: ["unsay", "asa", "diin", "nganong"],
      asa: ["kinsa", "unsa", "kanus-a", "pila"],
      diin: ["kinsa", "unsa", "kanus-a", "pila"],
      "kanus-a": ["kinsa", "unsa", "asa", "pila"],
      ngano: ["kinsa", "unsa", "asa", "pila"],
      nganong: ["kinsay", "unsay", "diin", "pila"],
      pila: ["kinsa", "unsa", "asa", "kanus-a"],
      tagpila: ["kinsa", "unsa", "kanus-a", "ngano"],
      kumusta: ["kinsa", "asa", "kanus-a", "pila"],
    },
  },
  {
    name: "nominative pronouns",
    tokens: {
      ako: ["ikaw", "siya", "kami", "sila"],
      ikaw: ["ako", "siya", "kami", "sila"],
      siya: ["ako", "ikaw", "kami", "sila"],
      kita: ["ako", "ikaw", "siya", "sila"],
      kami: ["ikaw", "siya", "kamo", "sila"],
      kamo: ["ako", "siya", "kami", "sila"],
      sila: ["ako", "ikaw", "siya", "kami"],
      ko: ["ka", "siya", "mi", "sila"],
      ka: ["ko", "siya", "mi", "sila"],
      ta: ["ko", "ka", "siya", "sila"],
      mi: ["ka", "siya", "mo", "sila"],
      mo: ["ko", "siya", "mi", "sila"],
    },
  },
  {
    name: "genitive & oblique pronouns",
    tokens: {
      nako: ["nimo", "niya", "namo", "nila"],
      nimo: ["nako", "niya", "nato", "nila"],
      niya: ["nako", "nimo", "nato", "nila"],
      nato: ["nako", "nimo", "niya", "nila"],
      namo: ["nimo", "niya", "ninyo", "nila"],
      ninyo: ["nako", "niya", "namo", "nila"],
      nila: ["nako", "nimo", "niya", "nato"],
      akong: ["imong", "iyang", "among", "ilang"],
      imong: ["akong", "iyang", "atong", "ilang"],
      iyang: ["akong", "imong", "atong", "ilang"],
      atong: ["akong", "imong", "iyang", "ilang"],
      among: ["imong", "iyang", "inyong", "ilang"],
      inyong: ["akong", "iyang", "among", "ilang"],
      ilang: ["akong", "imong", "iyang", "atong"],
      kanako: ["kanimo", "kaniya", "kanamo", "kanila"],
      kanimo: ["kanako", "kaniya", "kanato", "kanila"],
      kaniya: ["kanako", "kanimo", "kanato", "kanila"],
      kanato: ["kanako", "kanimo", "kaniya", "kanila"],
      kanamo: ["kanimo", "kaniya", "kaninyo", "kanila"],
      kaninyo: ["kanako", "kaniya", "kanamo", "kanila"],
      kanila: ["kanako", "kanimo", "kaniya", "kanato"],
    },
  },
  {
    name: "demonstratives & locatives",
    tokens: {
      kini: ["kana", "kadto", "dinhi", "didto"],
      kining: ["kanang", "kadtong", "niining", "nianang"],
      kana: ["kini", "kadto", "dinhi", "didto"],
      kanang: ["kining", "kadtong", "niining", "niadtong"],
      kadto: ["kini", "kana", "dinhi", "diha"],
      kadtong: ["kining", "kanang", "niining", "nianang"],
      niini: ["niana", "niadto", "kini", "kana"],
      niana: ["niini", "niadto", "kini", "kadto"],
      niadto: ["niini", "niana", "kini", "kana"],
      dinhi: ["diha", "didto", "kini", "kadto"],
      diha: ["dinhi", "didto", "kini", "kadto"],
      didto: ["dinhi", "diha", "kini", "kana"],
      nganhi: ["nganha", "ngadto", "dinhi", "didto"],
      nganha: ["nganhi", "ngadto", "dinhi", "didto"],
      ngadto: ["nganhi", "nganha", "dinhi", "diha"],
      nia: ["naa", "tua", "dinhi", "didto"],
      naa: ["nia", "tua", "dinhi", "didto"],
      tua: ["nia", "naa", "dinhi", "diha"],
    },
  },
  {
    name: "conjunctions & linkers",
    tokens: {
      kay: ["apan", "aron", "busa", "kung"],
      tungod: ["apan", "aron", "busa", "samtang"],
      sanglit: ["apan", "aron", "busa", "samtang"],
      aron: ["apan", "busa", "kay", "samtang"],
      apan: ["kay", "aron", "busa", "kung"],
      pero: ["kay", "aron", "busa", "kung"],
      busa: ["apan", "aron", "kay", "samtang"],
      samtang: ["busa", "aron", "apan", "kay"],
      hangtod: ["apan", "busa", "kay", "aron"],
      kung: ["apan", "busa", "kay", "aron"],
      kon: ["apan", "busa", "kay", "aron"],
      mao: ["dili", "wala", "apan", "aron"],
      gusto: ["dili", "wala", "ayaw", "mao"],
      buot: ["dili", "wala", "ayaw", "mao"],
      mahimo: ["dili", "wala", "ayaw", "mao"],
      kinahanglan: ["dili", "wala", "ayaw", "mao"],
    },
  },
  {
    name: "greetings & time expressions",
    tokens: {
      maayong: ["maayo", "maayog", "maayon", "dili"],
      buntag: ["udto", "hapon", "gabii", "palis"],
      udto: ["buntag", "hapon", "gabii", "palis"],
      hapon: ["buntag", "udto", "gabii", "kagahapon"],
      palis: ["buntag", "udto", "gabii", "kagahapon"],
      gabii: ["buntag", "udto", "hapon", "palis"],
      karon: ["kagahapon", "ugma", "kaniadto", "pirmi"],
      ugma: ["kagahapon", "karon", "kaniadto", "ganiha"],
      kagahapon: ["ugma", "karon", "unya", "puhon"],
      ganiha: ["ugma", "unya", "puhon", "kanunay"],
      unya: ["kagahapon", "ganiha", "kaniadto", "kagabii"],
    },
  },
];

const CLOZE_LOOKUP = new Map();
for (const group of CLOZE_GROUPS) {
  for (const [tok, distractors] of Object.entries(group.tokens)) {
    CLOZE_LOOKUP.set(tok.toLowerCase(), {
      groupName: group.name,
      distractors,
    });
  }
}

function matchCase(template, word) {
  if (!template) return word;
  const first = template[0];
  if (first === first.toUpperCase() && first !== first.toLowerCase()) {
    return word[0].toUpperCase() + word.slice(1);
  }
  return word;
}

/**
 * Attempt to build a clean, unambiguous Cebuano grammatical cloze question
 * from a Cebuano/English sentence pair.
 */
function buildClozeQuestion(rawCeb, rawEn, lesson, unit, seed, drillType = "Cloze Drill") {
  const { clean: ceb, note } = cleanCebPattern(rawCeb);
  const en = cleanEnPattern(rawEn);
  if (!ceb || !en) return null;

  // Avoid sentences containing "|" or "/" comparative headers for single-blank cloze
  if (ceb.includes("|") || ceb.includes("Formal:") || ceb.includes("Spoken:")) {
    return null;
  }

  // Tokenize words with spans so we can replace the exact match cleanly
  const matches = [...ceb.matchAll(/[A-Za-zÀ-ÿ]+(?:-[A-Za-zÀ-ÿ]+)*/g)];
  if (matches.length < 2) return null;

  // Score candidate tokens: prefer ones in our curated Cebuano grammatical table,
  // avoiding tokens that appear multiple times in the sentence (ambiguity) and
  // preferring particles/markers/negators/interrogatives/pronouns/conjunctions.
  const counts = new Map();
  for (const m of matches) {
    const k = m[0].toLowerCase();
    counts.set(k, (counts.get(k) || 0) + 1);
  }

  const candidates = [];
  for (const m of matches) {
    const word = m[0];
    const lower = word.toLowerCase();
    const info = CLOZE_LOOKUP.get(lower);
    if (!info) continue;
    // Skip if token occurs more than once unless no other candidates exist
    const freqPenalty = counts.get(lower) > 1 ? 10 : 0;
    // Ensure we have 3 distractors that do NOT appear identically right next to the blank
    const validDists = info.distractors.filter((d) => d.toLowerCase() !== lower);
    if (validDists.length < 3) continue;
    candidates.push({
      word,
      lower,
      index: m.index,
      info,
      validDists,
      priority: freqPenalty,
    });
  }

  if (!candidates.length) return null;

  candidates.sort((a, b) => a.priority - b.priority);
  const rng = mulberry32(seed);
  const topPriority = candidates[0].priority;
  const bestPool = candidates.filter((c) => c.priority === topPriority);
  const chosen = bestPool[Math.floor(rng() * bestPool.length)];

  const blanked =
    ceb.slice(0, chosen.index) +
    "_____" +
    ceb.slice(chosen.index + chosen.word.length);

  // Pick 3 distractors deterministically and match capitalization
  const distPool = chosen.validDists.slice();
  for (let i = distPool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [distPool[i], distPool[j]] = [distPool[j], distPool[i]];
  }
  const distractors = distPool.slice(0, 3).map((d) => matchCase(chosen.word, d));
  const choices = [chosen.word, ...distractors];

  const unitTag = unit.isAdvanced ? `Advanced Unit ${unit.unitId}` : `Unit ${unit.unitId}`;
  const noteHint = (lesson.notes && lesson.notes[0]) ? ` ${lesson.notes[0]}` : "";
  const extraParen = note ? ` (${note})` : "";

  return {
    drillType,
    prompt: `Complete the Cebuano sentence: "${blanked}" (${en})`,
    context: "",
    choices,
    answer: 0,
    ruleTitle: `${unitTag} · ${lesson.topic}`,
    explanation: `The complete sentence is "${ceb}" ("${en}")${extraParen}. "${chosen.word}" supplies the required Cebuano grammar element here.${noteHint}`,
  };
}

/**
 * Collect sibling pattern pools from the same unit (and adjacent units if ever needed)
 * so distractors share topical vocabulary and force genuine grammatical discrimination.
 */
function pickDistractors(correctText, sameUnitPool, fallbackPool, seed) {
  const norm = (s) => String(s || "").trim().toLowerCase();
  const targetNorm = norm(correctText);
  const seen = new Set([targetNorm]);
  const chosen = [];

  const shuffle = (arr, s) => {
    const out = arr.slice();
    const rng = mulberry32(s);
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };

  for (const item of shuffle(sameUnitPool, seed)) {
    const t = String(item || "").trim();
    const k = norm(t);
    if (!t || seen.has(k)) continue;
    seen.add(k);
    chosen.push(t);
    if (chosen.length === 3) return chosen;
  }

  for (const item of shuffle(fallbackPool, seed + 7919)) {
    const t = String(item || "").trim();
    const k = norm(t);
    if (!t || seen.has(k)) continue;
    seen.add(k);
    chosen.push(t);
    if (chosen.length === 3) return chosen;
  }

  return chosen;
}

function buildPatternCebToEnQuestion(pat, lesson, unit, sameUnitEnPool, globalEnPool, seed, drillType = "Pattern Translation") {
  const { clean: ceb, note } = cleanCebPattern(pat.ceb);
  const en = cleanEnPattern(pat.en);
  const distractors = pickDistractors(en, sameUnitEnPool, globalEnPool, seed);
  const unitTag = unit.isAdvanced ? `Advanced Unit ${unit.unitId}` : `Unit ${unit.unitId}`;
  const noteHint = (lesson.notes && lesson.notes[0]) ? ` ${lesson.notes[0]}` : "";
  const extraParen = note ? ` (${note})` : "";

  return {
    drillType,
    prompt: `What is the accurate English meaning of "${ceb}"?`,
    context: "",
    choices: [en, ...distractors],
    answer: 0,
    ruleTitle: `${unitTag} · ${lesson.topic}`,
    explanation: `"${ceb}" means "${en}"${extraParen}. ${lesson.summary}${noteHint}`,
  };
}

function buildPatternEnToCebQuestion(pat, lesson, unit, sameUnitCebPool, globalCebPool, seed, drillType = "Grammar Construction") {
  const { clean: ceb, note } = cleanCebPattern(pat.ceb);
  const en = cleanEnPattern(pat.en);
  const distractors = pickDistractors(ceb, sameUnitCebPool, globalCebPool, seed);
  const unitTag = unit.isAdvanced ? `Advanced Unit ${unit.unitId}` : `Unit ${unit.unitId}`;
  const noteHint = (lesson.notes && (lesson.notes[1] || lesson.notes[0])) ? ` ${lesson.notes[1] || lesson.notes[0]}` : "";
  const extraParen = note ? ` (${note})` : "";

  return {
    drillType,
    prompt: `Which Cebuano sentence accurately expresses: "${en}"?`,
    context: "",
    choices: [ceb, ...distractors],
    answer: 0,
    ruleTitle: `${unitTag} · ${lesson.topic}`,
    explanation: `"${ceb}" expresses "${en}"${extraParen}.${noteHint}`,
  };
}

function validateAndBuild() {
  const errors = [];
  if (ALL_UNITS.length !== 50) {
    errors.push(`Expected 50 units, found ${ALL_UNITS.length}`);
  }

  // Build global pools for safe fallback distractors
  const globalCebPool = [];
  const globalEnPool = [];
  for (const unit of ALL_UNITS) {
    for (const d of unit.dialogue || []) {
      const c = cleanCebPattern(d.ceb).clean;
      const e = cleanEnPattern(d.en);
      if (isGoodDistractorText(c)) globalCebPool.push(c);
      if (isGoodDistractorText(e)) globalEnPool.push(e);
    }
    for (const l of unit.lessons || []) {
      for (const p of l.patterns || []) {
        const c = cleanCebPattern(p.ceb).clean;
        const e = cleanEnPattern(p.en);
        if (isGoodDistractorText(c)) globalCebPool.push(c);
        if (isGoodDistractorText(e)) globalEnPool.push(e);
      }
    }
  }

  let totalLessons = 0;
  let totalQuestions = 0;
  const answerDistribution = [0, 0, 0, 0];

  const processedUnits = ALL_UNITS.map((unit, uIdx) => {
    const expectedUnitId = uIdx + 1;
    if (unit.unitId !== expectedUnitId) {
      errors.push(`Unit index ${uIdx}: expected unitId ${expectedUnitId}, got ${unit.unitId}`);
    }
    if (!unit.title || !unit.shortTitle || !unit.overview || !unit.textbookLesson) {
      errors.push(`Unit ${unit.unitId}: missing required metadata`);
    }
    if (!Array.isArray(unit.structuralContent) || unit.structuralContent.length === 0) {
      errors.push(`Unit ${unit.unitId}: missing structuralContent`);
    }
    if (!Array.isArray(unit.dialogue) || unit.dialogue.length === 0) {
      errors.push(`Unit ${unit.unitId}: missing dialogue`);
    }
    if (!Array.isArray(unit.lessons) || unit.lessons.length !== 10) {
      errors.push(`Unit ${unit.unitId}: expected 10 lessons, found ${unit.lessons?.length}`);
      return unit;
    }

    const startLesson = (unit.unitId - 1) * 10 + 1;
    const endLesson = unit.unitId * 10;

    // Collect unit-wide Cebuano and English pattern/dialogue pools
    const unitCebEntries = [];
    const unitEnEntries = [];
    for (const l of unit.lessons) {
      for (const p of l.patterns || []) {
        const c = cleanCebPattern(p.ceb).clean;
        const e = cleanEnPattern(p.en);
        if (isGoodDistractorText(c)) unitCebEntries.push({ partNum: l.partNum, text: c });
        if (isGoodDistractorText(e)) unitEnEntries.push({ partNum: l.partNum, text: e });
      }
    }
    for (const d of unit.dialogue || []) {
      const c = cleanCebPattern(d.ceb).clean;
      const e = cleanEnPattern(d.en);
      if (isGoodDistractorText(c)) unitCebEntries.push({ partNum: -1, text: c });
      if (isGoodDistractorText(e)) unitEnEntries.push({ partNum: -1, text: e });
    }

    const processedLessons = unit.lessons.map((lesson, lIdx) => {
      totalLessons++;
      const expectedPart = lIdx + 1;
      const lessonNum = startLesson + lIdx;
      if (lesson.partNum !== expectedPart) {
        errors.push(`Unit ${unit.unitId} Lesson idx ${lIdx}: expected partNum ${expectedPart}, got ${lesson.partNum}`);
      }
      if (!lesson.topic || !lesson.summary) {
        errors.push(`Lesson ${lessonNum}: missing topic or summary`);
      }
      if (!Array.isArray(lesson.notes) || lesson.notes.length === 0) {
        errors.push(`Lesson ${lessonNum}: missing notes`);
      }
      if (!Array.isArray(lesson.patterns) || lesson.patterns.length === 0) {
        errors.push(`Lesson ${lessonNum}: missing patterns`);
      }
      if (!Array.isArray(lesson.questions) || lesson.questions.length !== 3) {
        errors.push(`Lesson ${lessonNum}: expected 3 base questions, found ${lesson.questions?.length}`);
        return lesson;
      }

      // Distractor pools from OTHER lessons in the same unit first, then same unit dialogue
      const otherLessonCeb = unitCebEntries
        .filter((x) => x.partNum !== lesson.partNum)
        .map((x) => x.text);
      const otherLessonEn = unitEnEntries
        .filter((x) => x.partNum !== lesson.partNum)
        .map((x) => x.text);

      const pats = lesson.patterns;
      const dlg = unit.dialogue;
      const usedPromptSet = new Set();
      const markPrompt = (item) => {
        if (item && item.prompt) usedPromptSet.add(item.prompt.trim().toLowerCase());
        return item;
      };
      const isFreshPrompt = (item) =>
        Boolean(item && item.prompt && !usedPromptSet.has(item.prompt.trim().toLowerCase()));

      // Slot 1 (afterGame: 0 — Opening Grammar Check at lesson start) — Curated base Q1
      const q1 = markPrompt(lesson.questions[0]);

      // Slot 2 (afterGame: 1 — After Mini-Game #1) — Pattern 1 Cebuano -> English
      const patForQ2 = pats[0];
      const q2 = markPrompt(buildPatternCebToEnQuestion(
        patForQ2,
        lesson,
        unit,
        otherLessonEn,
        globalEnPool,
        lessonNum * 1009 + 2,
        "Pattern Translation"
      ));

      // Slot 3 (afterGame: 2 — After Mini-Game #2) — Curated base Q2
      const q3 = markPrompt(lesson.questions[1]);

      // Slot 4 (afterGame: 3 — After Mini-Game #3) — Pattern 2 English -> Cebuano (fallback to dialogue[3] if lesson has only 1 pattern)
      const patForQ4 = pats.length >= 2 ? pats[1] : dlg[dlg.length - 1];
      const q4 = markPrompt(buildPatternEnToCebQuestion(
        patForQ4,
        lesson,
        unit,
        otherLessonCeb,
        globalCebPool,
        lessonNum * 1009 + 4,
        "Grammar Construction"
      ));

      // Slot 5 (afterGame: 4 — After Mini-Game #4) — Contextual Grammar Cloze #1
      const clozeCandidates1 = [
        pats[0],
        pats[2],
        pats[1],
        dlg[(lesson.partNum + 1) % dlg.length],
        dlg[(lesson.partNum + 2) % dlg.length],
      ].filter(Boolean);
      let q5 = null;
      for (let ci = 0; ci < clozeCandidates1.length && !q5; ci++) {
        const cand = buildClozeQuestion(
          clozeCandidates1[ci].ceb,
          clozeCandidates1[ci].en,
          lesson,
          unit,
          lessonNum * 1009 + 5 + ci * 31,
          "Cloze Drill"
        );
        if (isFreshPrompt(cand)) q5 = cand;
      }
      if (!q5) {
        const fbList = [pats[2], pats[1], ...dlg].filter(Boolean);
        for (let fi = 0; fi < fbList.length && !q5; fi++) {
          const cand = buildPatternCebToEnQuestion(
            fbList[fi],
            lesson,
            unit,
            otherLessonEn,
            globalEnPool,
            lessonNum * 1009 + 51 + fi * 17,
            "Pattern Translation"
          );
          if (isFreshPrompt(cand)) q5 = cand;
        }
      }
      markPrompt(q5);

      // Slot 6 (afterGame: 5 — After Mini-Game #5) — Curated base Q3
      const q6 = markPrompt(lesson.questions[2]);

      // Slot 7 (afterGame: 6 — After Mini-Game #6) — Contextual Grammar Cloze #2 or Secondary Pattern Check
      const clozeCandidates2 = [
        pats[2],
        pats[1],
        pats[0],
        dlg[(lesson.partNum + 2) % dlg.length],
        dlg[(lesson.partNum + 3) % dlg.length],
        dlg[lesson.partNum % dlg.length],
      ].filter(Boolean);
      let q7 = null;
      for (let ci = 0; ci < clozeCandidates2.length && !q7; ci++) {
        const cand = buildClozeQuestion(
          clozeCandidates2[ci].ceb,
          clozeCandidates2[ci].en,
          lesson,
          unit,
          lessonNum * 1009 + 7 + ci * 43,
          "Cloze Drill"
        );
        if (isFreshPrompt(cand)) q7 = cand;
      }
      if (!q7) {
        const fbList = [
          pats[2],
          pats[0],
          ...dlg.map((_, idx) => dlg[(lesson.partNum + idx) % dlg.length]),
        ].filter(Boolean);
        for (let fi = 0; fi < fbList.length && !q7; fi++) {
          const cand = fi % 2 === 0
            ? buildPatternEnToCebQuestion(
                fbList[fi],
                lesson,
                unit,
                otherLessonCeb,
                globalCebPool,
                lessonNum * 1009 + 71 + fi * 19,
                "Grammar Construction"
              )
            : buildPatternCebToEnQuestion(
                fbList[fi],
                lesson,
                unit,
                otherLessonEn,
                globalEnPool,
                lessonNum * 1009 + 71 + fi * 19,
                "Dialogue Comprehension"
              );
          if (isFreshPrompt(cand)) q7 = cand;
        }
      }
      markPrompt(q7);

      // Slot 8 (afterGame: 7 — Final Grammar Check after Final Mini-Game #7) — Unique Model Dialogue Mastery
      const dlgIdx = (lesson.partNum - 1) % dlg.length;
      const finalCandidates = [];
      if (lesson.partNum <= 4) {
        // Parts 1–4: prefer Dialogue Cloze on D0..D3, then EN->CEB, then CEB->EN
        for (let k = 0; k < dlg.length; k++) {
          const d = dlg[(dlgIdx + k) % dlg.length];
          finalCandidates.push(() => buildClozeQuestion(d.ceb, d.en, lesson, unit, lessonNum * 1009 + 8 + k * 29, "Final Grammar Check"));
        }
        for (let k = 0; k < dlg.length; k++) {
          const d = dlg[(dlgIdx + k) % dlg.length];
          finalCandidates.push(() => buildPatternEnToCebQuestion(d, lesson, unit, otherLessonCeb, globalCebPool, lessonNum * 1009 + 83 + k * 29, "Final Grammar Check"));
        }
      } else if (lesson.partNum <= 8) {
        // Parts 5–8: prefer English -> Cebuano recall of D0..D3, then CEB->EN, then Cloze
        for (let k = 0; k < dlg.length; k++) {
          const d = dlg[(dlgIdx + k) % dlg.length];
          finalCandidates.push(() => buildPatternEnToCebQuestion(d, lesson, unit, otherLessonCeb, globalCebPool, lessonNum * 1009 + 8 + k * 29, "Final Grammar Check"));
        }
        for (let k = 0; k < dlg.length; k++) {
          const d = dlg[(dlgIdx + k) % dlg.length];
          finalCandidates.push(() => buildPatternCebToEnQuestion(d, lesson, unit, otherLessonEn, globalEnPool, lessonNum * 1009 + 89 + k * 29, "Final Grammar Check"));
        }
      } else {
        // Parts 9–10: prefer Cebuano -> English comprehension of D0/D1 (or D2/D3), then EN->CEB
        const startIdx = lesson.partNum === 9 ? 0 : 1;
        for (let k = 0; k < dlg.length; k++) {
          const d = dlg[(startIdx + k) % dlg.length];
          finalCandidates.push(() => buildPatternCebToEnQuestion(d, lesson, unit, otherLessonEn, globalEnPool, lessonNum * 1009 + 8 + k * 29, "Final Grammar Check"));
        }
        for (let k = 0; k < dlg.length; k++) {
          const d = dlg[(startIdx + k) % dlg.length];
          finalCandidates.push(() => buildPatternEnToCebQuestion(d, lesson, unit, otherLessonCeb, globalCebPool, lessonNum * 1009 + 97 + k * 29, "Final Grammar Check"));
        }
      }
      // Also allow sibling pattern fallback if all dialogue turns were already used
      if (pats[0]) {
        finalCandidates.push(() => buildPatternEnToCebQuestion(pats[0], lesson, unit, otherLessonCeb, globalCebPool, lessonNum * 1009 + 131, "Final Grammar Check"));
      }
      if (pats[1]) {
        finalCandidates.push(() => buildPatternCebToEnQuestion(pats[1], lesson, unit, otherLessonEn, globalEnPool, lessonNum * 1009 + 137, "Final Grammar Check"));
      }

      let q8 = null;
      for (const makeCand of finalCandidates) {
        const cand = makeCand();
        if (isFreshPrompt(cand)) {
          q8 = cand;
          break;
        }
      }
      markPrompt(q8);

      const eightQuestions = [q1, q2, q3, q4, q5, q6, q7, q8];
      const expectedAfterGames = [0, 1, 2, 3, 4, 5, 6, 7];
      const seenPrompts = new Set();

      const processedQuestions = eightQuestions.map((item, qIdx) => {
        totalQuestions++;
        if (!item || !item.prompt || !item.ruleTitle || !item.explanation) {
          errors.push(`Lesson ${lessonNum} Q${qIdx + 1}: missing prompt, ruleTitle, or explanation`);
          return item;
        }
        const promptKey = item.prompt.trim().toLowerCase();
        if (seenPrompts.has(promptKey)) {
          errors.push(`Lesson ${lessonNum} Q${qIdx + 1}: duplicate prompt within lesson -> ${item.prompt}`);
        }
        seenPrompts.add(promptKey);

        if (!Array.isArray(item.choices) || item.choices.length !== 4) {
          errors.push(`Lesson ${lessonNum} Q${qIdx + 1}: expected 4 choices, got ${item.choices?.length}`);
          return item;
        }
        const trimmedChoices = item.choices.map((c) => String(c || "").trim());
        const uniqueSet = new Set(trimmedChoices.map((c) => c.toLowerCase()));
        if (uniqueSet.size !== 4) {
          errors.push(`Lesson ${lessonNum} Q${qIdx + 1}: duplicate choices found -> ${JSON.stringify(trimmedChoices)}`);
        }
        if (typeof item.answer !== "number" || item.answer < 0 || item.answer > 3) {
          errors.push(`Lesson ${lessonNum} Q${qIdx + 1}: invalid answer index ${item.answer}`);
        }
        const joined = [item.prompt, item.context, item.ruleTitle, item.explanation, ...trimmedChoices].join(" ");
        if (/\bWAIT:|\bTODO\b|\bFIXME\b/i.test(joined)) {
          errors.push(`Lesson ${lessonNum} Q${qIdx + 1}: draft marker found`);
        }

        const seed = lessonNum * 2654435761 + (qIdx + 1) * 97 + unit.unitId * 13;
        const shuffled = shuffleChoicesDeterministically(trimmedChoices, item.answer, seed);
        answerDistribution[shuffled.answer]++;

        return {
          slot: qIdx + 1,
          afterGame: expectedAfterGames[qIdx],
          drillType: item.drillType || "Grammar Check",
          prompt: item.prompt.trim(),
          context: (item.context || "").trim(),
          choices: shuffled.choices,
          answer: shuffled.answer,
          ruleTitle: item.ruleTitle.trim(),
          explanation: item.explanation.trim(),
        };
      });

      return {
        lessonNum,
        partNum: lesson.partNum,
        topic: lesson.topic.trim(),
        summary: lesson.summary.trim(),
        notes: lesson.notes.map((n) => n.trim()),
        patterns: lesson.patterns,
        questions: processedQuestions,
      };
    });

    return {
      unitId: unit.unitId,
      startLesson,
      endLesson,
      textbookLesson: unit.textbookLesson,
      part: unit.part,
      title: unit.title,
      shortTitle: unit.shortTitle,
      isAdvanced: Boolean(unit.isAdvanced),
      structuralContent: unit.structuralContent,
      overview: unit.overview,
      dialogue: unit.dialogue,
      lessons: processedLessons,
    };
  });

  if (errors.length > 0) {
    console.error(`Validation FAILED with ${errors.length} error(s):`);
    errors.slice(0, 30).forEach((e) => console.error("  -", e));
    process.exit(1);
  }

  const outPath = path.join(ROOT, "public", "grammar-data.js");
  const banner = `/* Auto-generated by scripts/build-grammar-data.mjs — Bunye & Yap (1971) Cebuano for Beginners (Units 1–45) + Advanced Grammar Mastery (Units 46–50) — 8 grammar checks per lesson */\n`;
  const body = `(function () {
  "use strict";

  const UNITS = ${JSON.stringify(processedUnits)};

  const UNITS_BY_ID = Object.create(null);
  const LESSONS_BY_NUM = Object.create(null);

  for (let i = 0; i < UNITS.length; i++) {
    const unit = UNITS[i];
    UNITS_BY_ID[unit.unitId] = unit;
    for (let j = 0; j < unit.lessons.length; j++) {
      const lesson = unit.lessons[j];
      LESSONS_BY_NUM[lesson.lessonNum] = {
        unitId: unit.unitId,
        textbookLesson: unit.textbookLesson,
        part: unit.part,
        unitTitle: unit.title,
        unitShortTitle: unit.shortTitle,
        isAdvanced: unit.isAdvanced,
        lessonNum: lesson.lessonNum,
        partNum: lesson.partNum,
        topic: lesson.topic,
        summary: lesson.summary,
        notes: lesson.notes,
        patterns: lesson.patterns,
        questions: lesson.questions,
      };
    }
  }

  function getUnitGrammar(unitId) {
    return UNITS_BY_ID[Number(unitId)] || null;
  }

  function getUnitForLesson(lessonNum) {
    const n = Number(lessonNum);
    if (!Number.isFinite(n) || n < 1) return null;
    const unitId = Math.floor((n - 1) / 10) + 1;
    return UNITS_BY_ID[unitId] || null;
  }

  function getLessonGrammar(lessonNum) {
    return LESSONS_BY_NUM[Number(lessonNum)] || null;
  }

  function getLessonGrammarQuestions(lessonNum) {
    const entry = LESSONS_BY_NUM[Number(lessonNum)];
    if (!entry || !Array.isArray(entry.questions)) return [];
    return entry.questions.map(function (q) {
      return {
        lessonNum: entry.lessonNum,
        partNum: entry.partNum,
        unitId: entry.unitId,
        textbookLesson: entry.textbookLesson,
        unitTitle: entry.unitTitle,
        unitShortTitle: entry.unitShortTitle,
        isAdvanced: entry.isAdvanced,
        topic: entry.topic,
        slot: q.slot,
        afterGame: q.afterGame,
        drillType: q.drillType,
        prompt: q.prompt,
        context: q.context,
        choices: q.choices.slice(),
        answer: q.answer,
        ruleTitle: q.ruleTitle,
        explanation: q.explanation,
      };
    });
  }

  window.SugboGrammar = {
    UNITS: UNITS,
    getUnitGrammar: getUnitGrammar,
    getUnitForLesson: getUnitForLesson,
    getLessonGrammar: getLessonGrammar,
    getLessonGrammarQuestions: getLessonGrammarQuestions,
  };
})();
`;

  fs.writeFileSync(outPath, banner + body, "utf8");
  const sizeKb = (fs.statSync(outPath).size / 1024).toFixed(1);
  console.log(`SUCCESS: Built ${outPath} (${sizeKb} KB)`);
  console.log(`  Units: ${processedUnits.length} | Lessons: ${totalLessons} | Questions: ${totalQuestions}`);
  console.log(`  Answer index distribution (A/B/C/D): ${answerDistribution.join(" / ")}`);
}

validateAndBuild();
