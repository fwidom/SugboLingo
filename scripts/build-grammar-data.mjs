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

function validateAndBuild() {
  const errors = [];
  if (ALL_UNITS.length !== 50) {
    errors.push(`Expected 50 units, found ${ALL_UNITS.length}`);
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
        errors.push(`Lesson ${lessonNum}: expected 3 questions, found ${lesson.questions?.length}`);
        return lesson;
      }

      const expectedAfterGames = [1, 3, 5];
      const processedQuestions = lesson.questions.map((item, qIdx) => {
        totalQuestions++;
        if (item.afterGame !== expectedAfterGames[qIdx]) {
          errors.push(`Lesson ${lessonNum} Q${qIdx + 1}: expected afterGame ${expectedAfterGames[qIdx]}, got ${item.afterGame}`);
        }
        if (!item.prompt || !item.ruleTitle || !item.explanation) {
          errors.push(`Lesson ${lessonNum} Q${qIdx + 1}: missing prompt, ruleTitle, or explanation`);
        }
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
        // Check for stray draft markers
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
  const banner = `/* Auto-generated by scripts/build-grammar-data.mjs — Bunye & Yap (1971) Cebuano for Beginners (Units 1–45) + Advanced Grammar Mastery (Units 46–50) */\n`;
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
