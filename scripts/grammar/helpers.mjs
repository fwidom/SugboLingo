export function q(drillType, prompt, context, choices, answer, ruleTitle, explanation) {
  return { drillType, prompt, context, choices, answer, ruleTitle, explanation };
}

export function p(ceb, en, note = "") {
  return note ? { ceb, en, note } : { ceb, en };
}

export function l(partNum, topic, summary, notes, patterns, questions) {
  return {
    partNum,
    topic,
    summary,
    notes,
    patterns,
    questions: questions.map((item, idx) => ({
      slot: idx + 1,
      afterGame: idx === 0 ? 1 : idx === 1 ? 3 : 5,
      ...item,
    })),
  };
}

export function u({
  unitId,
  textbookLesson,
  part,
  title,
  shortTitle,
  isAdvanced = false,
  structuralContent,
  overview,
  dialogue,
  lessons,
}) {
  return {
    unitId,
    textbookLesson,
    part,
    title,
    shortTitle,
    isAdvanced,
    structuralContent,
    overview,
    dialogue,
    lessons,
  };
}
