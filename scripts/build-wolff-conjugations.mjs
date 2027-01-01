import fs from "fs";
import path from "path";
import zlib from "zlib";
import { EN_IRREGULAR, TL_VERB_IRREG, EN_TO_TL_ROOT } from "./data/en-tl-verb-lexicon.mjs";
import { TL_PARADIGM_OVERRIDES, CEB_TO_TL_VERBS } from "./data/ceb-to-tl-verbs.mjs";

const ROOT = process.cwd();
const DICT_PATH = path.join(ROOT, "public", "wolff-dict.bin");
const HTML_PATH = path.join(ROOT, "public", "index.html");
const PARSED_PATH = path.join(ROOT, "scripts", "data", "wolff-parsed.json");
const GENERATED_PATH = path.join(ROOT, "scripts", "data", "wolff-generated-entries.json");
const WORDFORMS_PATH = path.join(ROOT, "scripts", "data", "wolff-wordforms.json");

const VOWEL_RE = /[aiueoáíúéóàìùèòǎǐǔěǒāīūēō]/i;
const ACUTE_MAP = { a: "á", i: "í", u: "ú", e: "é", o: "ó", A: "Á", I: "Í", U: "Ú", E: "É", O: "Ó" };

// Merge linguist-curated Tagalog paradigm overrides on top of legacy table
const MERGED_TL_IRREG = { ...TL_VERB_IRREG, ...TL_PARADIGM_OVERRIDES };

// Kept in dict.conjRoles for sentence-gloss.js grammatical pills & conjugation display
const CONJ_ROLES = [
  /* 0  */ "Simple action (will / did) — subject performs a single, straightforward action",
  /* 1  */ "Ongoing or deliberate (will / is doing) — subject does this continuously, habitually, or on purpose",
  /* 2  */ "Ability or accidental (can / happened to) — subject is able to do this, manages to, or does it unintentionally",
  /* 3  */ "Repeated or thorough action (will / did) — subject does this repeatedly, thoroughly, or toward multiple targets",
  /* 4  */ "Causative (will / did have someone do) — subject causes, asks, or allows someone else to do this",
  /* 5  */ "Causative ability (can cause / caused) — subject is able to cause or unintentionally brings this about",
  /* 6  */ "State or change (will become / became) — subject enters, experiences, or undergoes this condition",
  /* 7  */ "Developing or mutual state (getting / becoming) — condition develops gradually or happens together",
  /* 8  */ "Mutual action (doing together) — two or more people do this together or to each other",
  /* 9  */ "Joining in (do with someone) — subject initiates or joins someone else in doing this together",
  /* 10 */ "Direct target (will be / was acted on) — highlights the specific thing or person directly acted on",
  /* 11 */ "Directly affected (suffers or hit by) — highlights who or what experiences or is hit by this",
  /* 12 */ "Possible or accidental target (can be / was) — highlights what can be acted on or was acted on unintentionally",
  /* 13 */ "Place or recipient (where / to whom) — highlights the location where it happens or who receives it",
  /* 14 */ "Possible place or recipient (can be done at / to) — highlights where or to whom it can or accidentally happens",
  /* 15 */ "Unexpected encounter (happened to be) — highlights who or what is unexpectedly caught or affected by it",
  /* 16 */ "Reason or occasion (why it is done) — highlights the reason, motive, or trigger behind the action",
  /* 17 */ "Affected person (overtaken or impacted) — highlights who is overtaken, caught, or impacted by the event",
  /* 18 */ "Partial target (added to or taken from) — highlights something that a part is added to or removed from",
  /* 19 */ "Thing moved or instrument (will be / was moved or used) — highlights what is moved, given, or used as a tool",
  /* 20 */ "Instrument or means (used for) — highlights the specific tool, material, or means used for the action",
  /* 21 */ "Possible tool or conveyance (can be moved or used) — highlights what can be moved, given, or used for this",
  /* 22 */ "Cause of a state (what causes it) — highlights the thing or event that brings about this feeling or condition",
  /* 23 */ "Ongoing, habitual, or mutual (will / is doing) — continuous/deliberate action or done together with others",
  /* 24 */ "Place, recipient, or reason (where / to whom / why) — highlights the location, recipient, or reason for the action",
  /* 25 */ "Place, recipient, or affected target (where / to whom / affected) — highlights where, to whom, or who is affected by it",
  /* 26 */ "State or possible target (becomes / can be) — subject enters this state, or the object can/accidentally gets acted on",
  /* 27 */ "Durative causative (will / is having someone do) — subject continuously or deliberately causes someone else to do this",
];

// ---------------------------------------------------------------------------
// Phonology & Morphology Helpers (Cebuano — Wolff 1972 Rules)
// ---------------------------------------------------------------------------
function stripDiacritics(s) {
  return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function foldPlain(s) {
  return stripDiacritics(s)
    .toLowerCase()
    .replace(/o/g, "u")
    .replace(/e/g, "i")
    .replace(/[₀₁₂₃₄₅₆₇₈₉†*’'`]/g, "")
    .trim();
}

function hasAcute(ch) {
  return String(ch || "").normalize("NFD").includes("\u0301");
}

function hasGrave(ch) {
  return String(ch || "").normalize("NFD").includes("\u0300");
}

function hasCaron(ch) {
  return String(ch || "").normalize("NFD").includes("\u030C");
}

function findVowels(word) {
  const out = [];
  const re = /[aiueoáíúéóàìùèòǎǐǔěǒāīūēō]\u0301?/gi;
  let m;
  while ((m = re.exec(word)) !== null) {
    const raw = m[0];
    out.push({
      start: m.index,
      end: m.index + raw.length,
      raw,
      base: stripDiacritics(raw),
      acute: hasAcute(raw),
      grave: hasGrave(raw),
      caron: hasCaron(raw),
    });
  }
  return out;
}

function isSyllableClosed(word, vowels, idx) {
  if (idx >= vowels.length - 1) return false;
  const between = word.slice(vowels[idx].end, vowels[idx + 1].start).toLowerCase();
  if (!between) return false;
  if (between.includes("-")) return true;
  const consUnits = between.replace(/ng/g, "ŋ").replace(/[^a-zŋ]/g, "");
  return consUnits.length >= 2;
}

function stripAcuteAndCaron(word) {
  return word.normalize("NFD").replace(/[\u0301\u0304\u030C]/g, "").normalize("NFC");
}

function stripFinalGrave(word) {
  const vowels = findVowels(word);
  if (!vowels.length) return word;
  const last = vowels[vowels.length - 1];
  if (!last.grave) return word;
  return word.slice(0, last.start) + last.base + word.slice(last.end);
}

// Wolff (1972) rule: polysyllabic words NEVER take a final-syllable acute accent.
// Strip any acute on the last vowel when a monosyllabic or final-acute root is affixed.
function stripFinalSyllableAcute(word) {
  if (!word) return word;
  return word.normalize("NFC").split(/(\s+)/).map((tok) => {
    if (!tok || /^\s+$/.test(tok)) return tok;
    const vowels = findVowels(tok);
    if (vowels.length < 2) return tok;
    const last = vowels[vowels.length - 1];
    if (!last.acute) return tok;
    return (tok.slice(0, last.start) + last.base + tok.slice(last.end)).normalize("NFC");
  }).join("");
}

function applyLeftShift(word) {
  const base = stripAcuteAndCaron(word);
  const vowels = findVowels(base);
  if (vowels.length < 2) {
    if (vowels.length === 1 && !vowels[0].grave) {
      const v = vowels[0];
      return base.slice(0, v.start) + (ACUTE_MAP[v.base] || v.base) + base.slice(v.end);
    }
    return base;
  }
  const penIdx = vowels.length - 2;
  if (isSyllableClosed(base, vowels, penIdx)) return base;
  const pv = vowels[penIdx];
  return base.slice(0, pv.start) + (ACUTE_MAP[pv.base] || pv.base) + base.slice(pv.end);
}

function rootHasPenultStress(root) {
  const vowels = findVowels(root);
  if (vowels.length < 2) return vowels.some((v) => v.acute);
  const penIdx = vowels.length - 2;
  if (vowels[penIdx].acute) return true;
  if (vowels[vowels.length - 1].caron) return false;
  if (isSyllableClosed(root, vowels, penIdx)) return true;
  return false;
}

function cleanHead(str) {
  return String(str || "")
    .split(/[,;]/)[0]
    .replace(/[₀₁₂₃₄₅₆₇₈₉†*]/g, "")
    .replace(/\([^)]*\)/g, "")
    .trim();
}

const CLITIC_SKIP = new Set([
  "mu", "mi", "ni", "na", "pa", "sa", "ka", "ug", "og", "ang", "si", "ku", "ta", "ba", "ra", "man", "nga", "ng", "ay", "uy"
]);

function isCrossRefSense(text) {
  const t = String(text || "").trim();
  if (!t) return true;
  if (/^(?:=|see\s+|cf\.\s+|var\.\s*of\b|short\s+form\s+(?:of|for)\b|short\s+for\b)/i.test(t)) return true;
  if (/^\(not\s+without\s+l\)$/i.test(t)) return true;
  return false;
}

function classifySectionStem(hw, secHeading, rawSrcHeading) {
  const rootStem = cleanHead(hw);
  if (!secHeading) return { stem: rootStem, isRootLevel: true, mode: "root" };
  const trimmed = String(secHeading).trim();
  const firstHead = cleanHead(trimmed);
  if (!firstHead || firstHead.includes(" ") || firstHead.includes("[") || /^\d+$/.test(firstHead)) {
    return { stem: rootStem, isRootLevel: true, mode: "root" };
  }
  const fPlain = foldPlain(firstHead);
  const rPlain = foldPlain(rootStem);
  if (fPlain === rPlain) {
    // Preserve shifted-stress derived stems (e.g. pálit vs palit, tulug vs túlug, lákat vs lakat)!
    if (firstHead.normalize("NFC") !== rootStem.normalize("NFC")) {
      return { stem: firstHead, isRootLevel: false, mode: "root" };
    }
    return { stem: rootStem, isRootLevel: true, mode: "root" };
  }
  if (CLITIC_SKIP.has(fPlain) || fPlain.length < 3) {
    return { stem: firstHead, isRootLevel: false, mode: "skip" };
  }

  const rawH = String(rawSrcHeading || "").trim();

  if (/^(paN|panag|paniN|pakig|paki|pahiN)/i.test(rawH)) {
    if (/(an|han|un|hun)$/i.test(fPlain) && !/(an|un)$/i.test(rPlain)) {
      return { stem: firstHead, isRootLevel: false, mode: "skip" };
    }
    return { stem: firstHead, isRootLevel: false, mode: "p_base" };
  }
  if (/^(pag-|gi-|gipa-|ma-|na-|mu-|mi-|ni-|mag-|nag-|maka-|naka-|makig-|nakig-|ig-|in-|ka-|-in-|-un|-an|tig-|tag-|taga-)/i.test(rawH)) {
    return { stem: firstHead, isRootLevel: false, mode: "skip" };
  }

  if (/^(pang|pam|panag|paning|panim|panin|pakig|paki)/i.test(fPlain) && !fPlain.startsWith(rPlain)) {
    if (/(an|han|un|hun)$/i.test(fPlain) && !/(an|un)$/i.test(rPlain)) {
      return { stem: firstHead, isRootLevel: false, mode: "skip" };
    }
    return { stem: firstHead, isRootLevel: false, mode: "p_base" };
  }
  if (/^(pag-|gipa|gi|ma|na|mu|mi|mag|nag|maka|naka|ig-|in)/i.test(fPlain) && !fPlain.startsWith(rPlain.slice(0, 3))) {
    return { stem: firstHead, isRootLevel: false, mode: "skip" };
  }
  if ((/(anan|unun|hanan|hunon)$/i.test(fPlain) || ((fPlain.endsWith("un") || fPlain.endsWith("an")) && !rPlain.endsWith("un") && !rPlain.endsWith("an"))) && fPlain.length > rPlain.length + 1) {
    return { stem: firstHead, isRootLevel: false, mode: "skip" };
  }

  if (/^pa/i.test(fPlain) && !rPlain.startsWith("pa")) {
    return { stem: firstHead, isRootLevel: false, mode: "pa_caus" };
  }
  return { stem: firstHead, isRootLevel: false, mode: "root" };
}

function applyPrefix(pref, stem, shiftRight = false) {
  const s = shiftRight ? stripAcuteAndCaron(stem) : stem;
  if (pref.endsWith("N")) {
    const base = pref.slice(0, -1);
    const first = s.charAt(0).toLowerCase();
    if (first === "p" || first === "b") return base + "m" + s.slice(1);
    if (first === "t" || first === "d" || first === "s") return base + "n" + s.slice(1);
    if (first === "k") return base + "ng" + s.slice(1);
    if (s.toLowerCase().startsWith("ng")) return base + s;
    return base + "ng" + s;
  }
  const lastChar = pref.charAt(pref.length - 1).toLowerCase();
  const startsVowel = VOWEL_RE.test(s.charAt(0));
  if (startsVowel && /[bcdfghklmnprstwyz]/.test(lastChar)) {
    return pref + "-" + s;
  }
  if (pref === "i" && /^[iíì]/i.test(s)) {
    return "i-" + s;
  }
  return pref + s;
}

function applyCebSuffix(stem, suffix, forceShiftRight = false) {
  const hadPenult = rootHasPenultStress(stem);
  const vowels = findVowels(stem);
  const endsWithVowel = vowels.length > 0 && vowels[vowels.length - 1].end === stem.length;
  const endsWithGrave = endsWithVowel && vowels[vowels.length - 1].grave;
  let base = stripAcuteAndCaron(stem);

  if (endsWithGrave) {
    base = stripFinalGrave(base);
  } else if (endsWithVowel) {
    base = base + "h";
  } else if (/[aiueoáíúéóàìùèò]d$/i.test(base)) {
    base = base.slice(0, -1) + "r";
  }
  let out = base + suffix;
  if (!forceShiftRight && hadPenult) {
    out = applyLeftShift(out);
  }
  return out;
}

function lookupOracle(generated, baseStem, prefix, suffix, entryExMap, corpusMap) {
  const cands = [generated];
  const gPlain = foldPlain(generated);

  if (suffix) {
    const sPlain = foldPlain(suffix);
    const rPlain = foldPlain(baseStem);
    const pPlain = prefix ? foldPlain(prefix).replace(/-$/, "") : "";

    if (gPlain.includes("h" + sPlain)) {
      cands.push(gPlain.replace("h" + sPlain, sPlain));
    }
    if (gPlain.includes("r" + sPlain)) {
      cands.push(gPlain.replace("r" + sPlain, "d" + sPlain));
    }
    if (gPlain.includes("d" + sPlain)) {
      cands.push(gPlain.replace("d" + sPlain, "r" + sPlain));
    }
    const rv = findVowels(rPlain);
    if (rv.length >= 2) {
      const lastV = rv[rv.length - 1];
      const sync = rPlain.slice(0, lastV.start) + rPlain.slice(lastV.end);
      cands.push(pPlain + sync + sPlain);
      if (sync.length >= 2) {
        cands.push(pPlain + sync + "-" + sPlain);
        if (sync.length >= 3) {
          const meta = sync.slice(0, -2) + sync.charAt(sync.length - 1) + sync.charAt(sync.length - 2);
          cands.push(pPlain + meta + sPlain);
          if (sync.endsWith("l") || sync.endsWith("r")) {
            cands.push(pPlain + sync.slice(0, -1) + "d-" + sPlain);
            cands.push(pPlain + sync.slice(0, -1) + "d" + sPlain);
          }
          const kPos = sync.search(/[lr](k|ng)/);
          if (kPos > 0) {
            cands.push(pPlain + sync.slice(0, kPos) + "g" + sync.slice(kPos + 1) + sPlain);
          }
        }
      }
    }
    if (rPlain.endsWith("a") || rPlain.endsWith("i") || rPlain.endsWith("u")) {
      const stemShort = rPlain.slice(0, -1);
      if (stemShort.endsWith("l") || stemShort.endsWith("r")) {
        cands.push(pPlain + stemShort.slice(0, -1) + "d-" + sPlain);
      }
      cands.push(pPlain + stemShort + "-" + sPlain);
    }
  }

  const genHasPenultAcute = findVowels(generated).some((v, idx, arr) => idx === arr.length - 2 && v.acute);
  const matchesStress = (cand) => {
    const vs = findVowels(cand);
    const candHasPenultAcute = vs.some((v, idx, arr) => idx === arr.length - 2 && v.acute);
    return candHasPenultAcute === genHasPenultAcute;
  };

  if (!suffix) {
    const key = foldPlain(generated);
    const keyNoHyph = key.replace(/-/g, "");
    for (const k of [key, keyNoHyph]) {
      if (entryExMap && entryExMap.has(k) && matchesStress(entryExMap.get(k))) {
        return entryExMap.get(k);
      }
    }
    return generated;
  }

  const uniq = [...new Set(cands.map(foldPlain))];
  for (const c of uniq) {
    if (entryExMap && entryExMap.has(c)) {
      const hit = entryExMap.get(c);
      if (c !== gPlain || matchesStress(hit)) return hit;
    }
  }
  for (const c of uniq) {
    if (corpusMap && corpusMap.has(c)) {
      const hit = corpusMap.get(c);
      if (c !== gPlain || matchesStress(hit)) return hit;
    }
  }
  return generated;
}

function makePrefForm(pref, stem, shiftRight, entryExMap, corpusMap, mode = "root") {
  if (mode === "p_base" && /^p/i.test(stem)) {
    const s = shiftRight ? stripAcuteAndCaron(stem) : stem;
    if (pref === "mu" || pref === "mag") {
      return stripFinalSyllableAcute(lookupOracle("m" + s.slice(1), stem, "", "", entryExMap, corpusMap));
    }
    if (pref === "mi" || pref === "nag") {
      return stripFinalSyllableAcute(lookupOracle("n" + s.slice(1), stem, "", "", entryExMap, corpusMap));
    }
  }
  return stripFinalSyllableAcute(lookupOracle(applyPrefix(pref, stem, shiftRight), stem, pref, "", entryExMap, corpusMap));
}

function makeSuffForm(pref, stem, suffix, shiftRight, entryExMap, corpusMap) {
  if (stem.includes(" ")) return null;
  const base = pref ? applyPrefix(pref, stem, shiftRight) : stem;
  return stripFinalSyllableAcute(lookupOracle(applyCebSuffix(base, suffix, shiftRight), stem, pref, suffix, entryExMap, corpusMap));
}

function makeSuffPair(pref1, pref2, stem, suffix, shiftRight, entryExMap, corpusMap) {
  if (stem.includes(" ")) return [];
  const f1 = makeSuffForm(pref1, stem, suffix, shiftRight, entryExMap, corpusMap);
  const f2 = makeSuffForm(pref2, stem, suffix, shiftRight, entryExMap, corpusMap);
  if (!f1 || !f2) return [f1, f2].filter(Boolean);

  const stripP = (f, p) => {
    if (!p) return f;
    const re = new RegExp(`^${p}-?`, "i");
    return f.replace(re, "");
  };
  const b1 = stripP(f1, pref1);
  const b2 = stripP(f2, pref2);
  const len1 = foldPlain(b1).length;
  const len2 = foldPlain(b2).length;

  if (len1 < len2 && len1 >= 3) {
    const synced2 = applyPrefix(pref2, b1, false);
    return [f1, synced2];
  }
  if (len2 < len1 && len2 >= 3) {
    const synced1 = pref1 ? applyPrefix(pref1, b2, false) : b2;
    return [synced1, f2];
  }
  return [f1, f2];
}

function isValidCebuanoForm(form, stem) {
  if (!form || typeof form !== "string") return false;
  const f = form.trim();
  if (f.length < 3) return false;
  if (f.includes("--") || f.startsWith("-") || f.endsWith("-")) return false;
  if (f.includes(" ") && /(un|an)$/i.test(foldPlain(f))) return false;
  const fp = foldPlain(f);
  const sp = foldPlain(stem);
  if (/^(mu|mi|mag|nag|maka|naka|gi)(mu|mi|mag|nag|maka|naka|gi|pag)/i.test(fp)) return false;
  if (/^(mupang|mipang|mupanag|mipanag|mupaning|mipaning|mupakig|mipakig|mupaki|mipaki)/i.test(fp)) return false;
  if (/^(iig|iin)/i.test(fp) && !sp.startsWith("ig") && !sp.startsWith("in")) return false;
  if (/^(iig-|iin)/i.test(fp)) return false;
  if (/([aiu])\1\1/.test(fp)) return false;
  return true;
}

// ---------------------------------------------------------------------------
// Wolff Verb Class Parser (Section 7.1 & 7.2) with Per-Sense Tracking
// ---------------------------------------------------------------------------
function extractCodeItems(rawCode, stem, mode, senseText, senseNum, entryExMap, corpusMap, vocabFormSet) {
  if (mode === "skip") return [];
  let clean = String(rawCode || "").replace(/[\[\]]/g, "").trim();
  if (!clean || !stem) return [];

  clean = clean.replace(/^N(?=\d|;|$)/, "AN").replace(/^P(?=\d|;|$)/, "AP");

  let activePart = "";
  let passivePart = "";
  if (clean.includes(";")) {
    [activePart, passivePart] = clean.split(";").map((s) => s.trim());
  } else if (/^[ABC]/.test(clean)) {
    activePart = clean;
  } else if (/^[abc]/.test(clean)) {
    passivePart = clean;
  } else {
    return [];
  }

  const items = [];
  const push = (roleId, forms, isMutualHint = false) => {
    const cleanForms = [...new Set(forms.filter((f) => isValidCebuanoForm(f, stem)))];
    if (cleanForms.length) {
      items.push({ roleId, forms: cleanForms, senseText: senseText || "", senseNum: senseNum || "", isMutualHint });
    }
  };

  // --- ACTIVE SIDE ---
  const aClauses = activePart.match(/[ABC][^ABC\/]*/g) || [];
  for (const cl of aClauses) {
    const type = cl.charAt(0);
    const rest = cl.slice(1);
    const sDigits = new Set();
    const pDigits = new Set();
    for (const m of rest.matchAll(/(\d)S/g)) sDigits.add(m[1]);
    for (const m of rest.matchAll(/(\d)P/g)) pDigits.add(m[1]);
    const strippedMod = rest.replace(/\d[SP]/g, "").replace(/\([^)]*\)/g, "");
    const lacked = new Set(strippedMod.match(/\d/g) || []);
    const hasN = rest.includes("N");
    const hasBareP = /(?<!\d)P/.test(rest);

    if (type === "A") {
      if (!lacked.has("1") || sDigits.has("1")) {
        const sr = sDigits.has("1");
        push(0, [makePrefForm("mu", stem, sr, entryExMap, corpusMap, mode), makePrefForm("mi", stem, sr, entryExMap, corpusMap, mode)]);
      }
      if (!lacked.has("2") || sDigits.has("2")) {
        const sr = sDigits.has("2");
        if (mode !== "p_base") {
          push(1, [makePrefForm("mag", stem, sr, entryExMap, corpusMap, mode), makePrefForm("nag", stem, sr, entryExMap, corpusMap, mode)]);
        } else if (lacked.has("1")) {
          push(1, [makePrefForm("mag", stem, sr, entryExMap, corpusMap, mode), makePrefForm("nag", stem, sr, entryExMap, corpusMap, mode)]);
        }
      }
      if (!lacked.has("3") || sDigits.has("3") || pDigits.has("3")) {
        const sr = sDigits.has("3");
        push(2, [makePrefForm("maka", stem, sr, entryExMap, corpusMap, mode), makePrefForm("naka", stem, sr, entryExMap, corpusMap, mode)]);
        if (pDigits.has("3") && mode === "root") {
          push(5, [makePrefForm("makapa", stem, sr, entryExMap, corpusMap, mode), makePrefForm("nakapa", stem, sr, entryExMap, corpusMap, mode)]);
        }
      }
      if (hasN && mode === "root") {
        push(3, [makePrefForm("maN", stem, false, entryExMap, corpusMap), makePrefForm("naN", stem, false, entryExMap, corpusMap)]);
      }
      // FIXED P1.1: Symmetric causative aspect pairs! NEVER emit asymmetric mupa- · nagpa-!
      if (hasBareP && mode === "root") {
        push(4, [makePrefForm("mupa", stem, false, entryExMap, corpusMap), makePrefForm("mipa", stem, false, entryExMap, corpusMap)]);
        push(27, [makePrefForm("magpa", stem, false, entryExMap, corpusMap), makePrefForm("nagpa", stem, false, entryExMap, corpusMap)]);
      }
    } else if (type === "B") {
      const hasMu = !lacked.has("1") || sDigits.has("1");
      const hasMag = !lacked.has("2") || sDigits.has("2");
      const hasB3 = rest.includes("3");
      const hasB31 = rest.includes("3(1)");
      const hasMa = !lacked.has("4");
      const hasMaka = !lacked.has("5") || hasB3;
      const hasMagka = !lacked.has("6");

      if (hasMa) {
        push(6, [makePrefForm("ma", stem, false, entryExMap, corpusMap), makePrefForm("na", stem, false, entryExMap, corpusMap)]);
      }
      if (hasMagka) {
        push(7, [makePrefForm("magka", stem, false, entryExMap, corpusMap), makePrefForm("nagka", stem, false, entryExMap, corpusMap)]);
      }
      if (hasMu) {
        const sr = sDigits.has("1");
        push(0, [makePrefForm("mu", stem, sr, entryExMap, corpusMap, mode), makePrefForm("mi", stem, sr, entryExMap, corpusMap, mode)]);
      }
      if (hasMag && (!hasMa || sDigits.has("2")) && mode !== "p_base") {
        const sr = sDigits.has("2");
        push(1, [makePrefForm("mag", stem, sr, entryExMap, corpusMap, mode), makePrefForm("nag", stem, sr, entryExMap, corpusMap, mode)]);
      }
      if (hasMaka && (!hasMa || !hasMagka || hasB3)) {
        push(2, [makePrefForm("maka", stem, false, entryExMap, corpusMap, mode), makePrefForm("naka", stem, false, entryExMap, corpusMap, mode)]);
      }
      if (hasB31 && mode === "root") {
        push(5, [makePrefForm("makapa", stem, false, entryExMap, corpusMap), makePrefForm("nakapa", stem, false, entryExMap, corpusMap)]);
      }
      if (hasN && mode === "root") {
        push(3, [makePrefForm("maN", stem, false, entryExMap, corpusMap), makePrefForm("naN", stem, false, entryExMap, corpusMap)]);
      }
    } else if (type === "C") {
      const hasMag = !lacked.has("1") || sDigits.has("1");
      const hasMagka = !lacked.has("2");
      const hasMakig = !lacked.has("3");
      if (hasMag) {
        const sr = sDigits.has("1");
        push(8, [makePrefForm("mag", stem, sr, entryExMap, corpusMap), makePrefForm("nag", stem, sr, entryExMap, corpusMap)], true);
      }
      if (hasMakig) {
        push(9, [makePrefForm("makig", stem, false, entryExMap, corpusMap), makePrefForm("nakig", stem, false, entryExMap, corpusMap)], true);
      }
      if (hasMagka) {
        push(7, [makePrefForm("magka", stem, false, entryExMap, corpusMap), makePrefForm("nagka", stem, false, entryExMap, corpusMap)], true);
      }
      if (!hasMag && !hasMakig && !hasMagka) {
        push(7, [makePrefForm("magka", stem, false, entryExMap, corpusMap), makePrefForm("nagka", stem, false, entryExMap, corpusMap)], true);
      }
    }
  }

  // --- PASSIVE SIDE ---
  const pClauses = passivePart.match(/[abc][^abc\/]*/g) || [];
  const hasExplicitB = pClauses.some((c) => c.startsWith("b"));

  for (const cl of pClauses) {
    const type = cl.charAt(0);
    const rest = cl.slice(1);

    if (type === "a") {
      if (rest.includes("3")) {
        push(12, [makePrefForm("ma", stem, false, entryExMap, corpusMap), makePrefForm("na", stem, false, entryExMap, corpusMap)]);
      } else if (rest.includes("4")) {
        push(11, [makeSuffForm("", stem, "un", false, entryExMap, corpusMap), makePrefForm("gi", stem, false, entryExMap, corpusMap)]);
      } else {
        push(10, [makeSuffForm("", stem, "un", false, entryExMap, corpusMap), makePrefForm("gi", stem, false, entryExMap, corpusMap)]);
        if (!hasExplicitB) {
          const locPair = makeSuffPair("", "gi", stem, "an", false, entryExMap, corpusMap);
          if (locPair.some((f) => {
            const fp = foldPlain(f);
            return entryExMap.has(fp) || corpusMap.has(fp) || vocabFormSet.has(fp);
          })) {
            push(13, locPair);
          }
        }
      }
    } else if (type === "b") {
      const localBase = () => makeSuffPair("", "gi", stem, "an", false, entryExMap, corpusMap);
      const localPot = () => makeSuffPair("ma", "na", stem, "an", false, entryExMap, corpusMap);
      const hasExplicitC = pClauses.some((c) => c.startsWith("c"));

      if (rest.includes("2")) {
        push(13, localBase());
        const hiPair = makeSuffPair("hi", "nahi", stem, "an", true, entryExMap, corpusMap);
        push(15, hiPair);
      } else if (rest.includes("3(1)")) {
        push(16, localPot());
      } else if (rest.includes("3")) {
        push(16, localBase());
      } else if (rest.includes("4(1)")) {
        push(17, localPot());
      } else if (rest.includes("4")) {
        push(17, localBase());
      } else if (rest.includes("5")) {
        push(10, [makeSuffForm("", stem, "un", false, entryExMap, corpusMap), makePrefForm("gi", stem, false, entryExMap, corpusMap)]);
        push(13, localBase());
      } else if (rest.includes("7")) {
        push(18, localBase());
      } else if (rest.includes("8")) {
        push(14, localPot());
      } else {
        push(13, localBase());
      }

      if (!hasExplicitC && !rest.includes("(1)")) {
        const iForm = makePrefForm("i", stem, false, entryExMap, corpusMap);
        const giForm = makePrefForm("gi", stem, false, entryExMap, corpusMap);
        const iFp = foldPlain(iForm);
        if (entryExMap.has(iFp) || corpusMap.has(iFp) || vocabFormSet.has(iFp)) {
          push(19, [iForm, giForm]);
        }
      }
    } else if (type === "c") {
      const convBase = () => [
        makePrefForm("i", stem, false, entryExMap, corpusMap),
        makePrefForm("gi", stem, false, entryExMap, corpusMap),
      ];
      const convPot = () => [
        makePrefForm("ika", stem, false, entryExMap, corpusMap),
        makePrefForm("gika", stem, false, entryExMap, corpusMap),
      ];

      if (rest.includes("1")) {
        push(19, convBase());
        push(10, [makeSuffForm("", stem, "un", false, entryExMap, corpusMap), makePrefForm("gi", stem, false, entryExMap, corpusMap)]);
      } else if (rest.includes("2")) {
        push(19, convBase());
        push(13, makeSuffPair("", "gi", stem, "an", false, entryExMap, corpusMap));
      } else if (rest.includes("3")) {
        push(21, convPot());
      } else if (rest.includes("4")) {
        push(20, [makePrefForm("ig", stem, false, entryExMap, corpusMap), makePrefForm("gi", stem, false, entryExMap, corpusMap)]);
      } else if (rest.includes("5")) {
        push(22, convPot());
      } else {
        push(19, convBase());
        if (!hasExplicitB && !rest.includes("6")) {
          const locPair = makeSuffPair("", "gi", stem, "an", false, entryExMap, corpusMap);
          if (locPair.some((f) => {
            const fp = foldPlain(f);
            return entryExMap.has(fp) || corpusMap.has(fp) || vocabFormSet.has(fp);
          })) {
            push(13, locPair);
          }
        }
      }
    }
  }

  return items;
}

// ---------------------------------------------------------------------------
// English Sense Extraction & Grammatical Conjugation Engine (Hardened)
// ---------------------------------------------------------------------------
const BAD_START_WORDS = new Set([
  "when", "if", "where", "while", "after", "before", "until", "unless", "because", "although",
  "with", "without", "in", "on", "at", "by", "from", "for", "of", "about", "as", "into", "onto",
  "the", "a", "an", "this", "that", "these", "those", "which", "who", "whom", "whose", "what",
  "how", "why", "not", "no", "never", "only", "just", "also", "very", "too", "so", "than", "then",
  "there", "here", "one", "some", "any", "each", "every", "all", "both", "much", "many", "such",
  "to", "up", "down", "out", "off", "over", "under", "through", "between", "among", "s", "st", "so",
  "usually", "especially", "commonly", "generally", "normally", "often", "always", "sometimes", "rarely", "seldom"
]);

const DANGLING_END_WORDS = new Set([
  "a", "an", "the", "of", "in", "on", "at", "to", "for", "with", "by", "from", "into", "onto",
  "between", "among", "through", "over", "under", "about", "as", "and", "or", "but", "that",
  "this", "his", "her", "its", "their", "one's", "ones", "some", "any", "such", "so", "be", "s"
]);

// Past participles (regular -ed/-en + irregulars) so we NEVER emit "was made [verb]ed" or "be made broken"
const IRREG_PP_SET = new Set([
  "awoken", "beaten", "become", "begun", "bent", "bitten", "bled", "blown", "born", "borne",
  "bought", "bound", "broken", "brought", "built", "burnt", "burst", "caught", "chosen", "clung",
  "come", "cost", "crept", "cut", "dealt", "done", "drawn", "dreamt", "driven", "drunk", "dug",
  "eaten", "fallen", "fed", "felt", "fled", "flown", "forbidden", "forgotten", "forgiven", "fought",
  "found", "frozen", "given", "gone", "got", "gotten", "ground", "grown", "had", "heard", "held",
  "hidden", "hit", "hung", "hurt", "kept", "knelt", "known", "laid", "lain", "led", "left", "lent",
  "let", "lit", "lost", "made", "meant", "met", "paid", "put", "read", "ridden", "risen", "run",
  "rung", "said", "sat", "seen", "sent", "set", "shaken", "shed", "shone", "shook", "shot", "shown",
  "shrunk", "shut", "slept", "slid", "slung", "sold", "sought", "sown", "spent", "spilt", "split",
  "spoken", "spread", "sprung", "spun", "stood", "stolen", "stuck", "stung", "struck", "strung",
  "stuck", "sung", "sunk", "sworn", "swept", "swollen", "swum", "swung", "taken", "taught", "thrown",
  "told", "torn", "understood", "wet", "woken", "won", "worn", "wound", "woven", "written"
]);

function looksLikePastParticiple(word) {
  const w = String(word || "").toLowerCase();
  if (!w) return false;
  if (IRREG_PP_SET.has(w)) return true;
  if (w.length >= 4 && /(?:ed|en)$/.test(w) && !/^(?:red|bed|fed|wed|shed|pen|ten|men|hen|den|open|even|often|green|keen|teen|wooden|golden|woolen|silken|linen|leaden|sudden|sullen|barren|alien|common|human|woman|clean)$/.test(w)) {
    return true;
  }
  return false;
}

// Intransitive / motion / stative verbs that MUST NOT take "will become [pp]" or "will get [pp]"
const INTRANSITIVE_VERBS = new Set([
  "go", "come", "sleep", "walk", "run", "sit", "stand", "live", "stay", "fall", "arrive", "leave",
  "cry", "weep", "laugh", "smile", "talk", "speak", "chat", "work", "play", "swim", "fly", "jump",
  "leap", "hop", "dance", "sing", "wait", "rest", "die", "wake", "awake", "rise", "sink", "flow",
  "blow", "shine", "rain", "spin", "revolve", "congeal", "coagulate", "curdle", "bloom", "blossom",
  "sprout", "grow", "appear", "disappear", "vanish", "happen", "occur", "exist", "belong", "agree",
  "differ", "quarrel", "fight", "argue", "meet", "gather", "assemble", "kneel", "bow", "stoop",
  "crawl", "creep", "breathe", "cough", "sneeze", "vomit", "yawn", "snore", "shiver", "tremble",
  "ache", "hurt", "itch", "bleed", "sweat", "stink", "smell", "taste", "sound", "look", "seem",
  "pause", "stop", "cease", "continue", "last", "endure", "pass", "depart", "return", "enter",
  "exit", "ascend", "descend", "climb", "fall", "slip", "slide", "roll", "float", "drift", "hang",
  "lean", "lie", "recline", "crouch", "squat", "stroll", "wander", "roam", "travel", "hurry",
  "rush", "linger", "hesitate", "flee", "escape", "retreat", "advance", "proceed", "act", "behave",
  "react", "respond", "reply", "answer", "listen", "hear", "see", "watch", "gaze", "stare", "peep",
  "think", "wonder", "dream", "pray", "mourn", "grieve", "rejoice", "suffer", "struggle", "strive",
  "try", "attempt", "succeed", "fail", "win", "lose", "earn", "engage", "participate", "join",
  "compete", "cooperate", "collaborate", "communicate", "converse", "whisper", "shout", "yell",
  "scream", "bark", "howl", "crow", "chirp", "buzz", "ring", "echo", "resound", "drip", "leak",
  "overflow", "boil", "simmer", "smoke", "glow", "flicker", "flash", "fade", "wither", "rot",
  "decay", "rust", "swell", "shrink", "expand", "contract", "stretch", "bend", "twist", "turn",
  "move", "shift", "stir", "shake", "vibrate", "wobble", "sway", "swing", "bounce", "rebound",
  "dwell", "reside", "settle", "camp", "lodge", "board", "ride", "drive", "sail", "row", "paddle",
  "dive", "plunge", "wade", "skate", "ski", "march", "parade", "tiptoe", "stagger", "stumble",
  "trip", "limp", "crawl", "climb", "perch", "nest", "roost", "flock", "swarm", "gather", "part"
]);

const LIKELY_NON_VERB_START = new Set([
  "happy", "glad", "sad", "angry", "afraid", "scared", "ashamed", "shy", "tired", "hungry", "thirsty",
  "full", "sick", "ill", "weak", "strong", "big", "large", "small", "tiny", "long", "short", "tall", "high",
  "low", "wide", "narrow", "deep", "shallow", "thick", "thin", "heavy", "light", "hard", "soft",
  "hot", "warm", "cold", "cool", "wet", "sweet", "salty", "sour", "bitter", "spicy", "good", "bad",
  "beautiful", "pretty", "ugly", "dirty", "old", "young", "new", "fat", "rich", "poor", "difficult",
  "easy", "fast", "quick", "slow", "red", "white", "black", "yellow", "blue", "green", "dark", "bright",
  "quiet", "noisy", "loud", "early", "late", "near", "far", "many", "plentiful", "few", "straight",
  "crooked", "smooth", "rough", "sharp", "dull", "familiar", "aware", "alive", "dead", "ready", "busy",
  "dizzy", "drunk", "sleepy", "awake", "free", "safe", "sure", "true", "false", "wrong", "right",
  "nimble", "agile", "cunning", "sly", "visible", "invisible", "clear", "clean", "dry", "loose", "tight",
  "ripe", "raw", "cooked", "tender", "crazy", "mad", "calm", "gentle", "kind", "cruel", "brave", "proud",
  "humble", "polite", "rude", "lazy", "diligent", "smart", "clever", "wise", "foolish", "stupid",
  "patient", "impatient", "jealous", "envious", "lonely", "bored", "excited", "nervous", "worried",
  "anxious", "confused", "surprised", "shocked", "amazed", "pleased", "satisfied", "content",
  "pregnant", "naked", "bare", "empty", "crowded", "steep", "flat", "round", "square", "pointed",
  "blunt", "slippery", "sticky", "oily", "greasy", "muddy", "dusty", "smoky", "foggy", "cloudy",
  "sunny", "windy", "rainy", "stormy", "calm", "fresh", "stale", "rotten", "spoiled", "fragrant",
  "smelly", "itchy", "sore", "painful", "numb", "blind", "deaf", "mute", "lame", "bald", "hairy",
  "tough", "careless", "moldy", "dusty", "rusty", "cloudy", "murky", "foul", "bitter", "sour",
  "crisp", "crispy", "brittle", "fragile", "sturdy", "solid", "hollow", "dense", "sparse", "scarce",
  "abundant", "excessive", "sudden", "abrupt", "gradual", "steady", "constant", "frequent", "rare",
  "common", "ordinary", "unusual", "strange", "odd", "weird", "funny", "comical", "serious", "grave",
  "severe", "strict", "harsh", "mild", "gentle", "polite", "courteous", "vulgar", "obscene", "coarse",
  "fine", "delicate", "tender", "juicy", "greasy", "oily", "watery", "runny", "gooey", "gummy",
  "chewy", "stringy", "fibrous", "gritty", "sandy", "stony", "rocky", "hilly", "steep", "level",
  "even", "uneven", "slanted", "tilted", "crooked", "twisted", "tangled", "messy", "untidy", "neat",
  "tidy", "orderly", "chaotic", "wild", "tame", "fierce", "ferocious", "timid", "cowardly", "bold",
  "daring", "reckless", "cautious", "careful", "alert", "vigilant", "heedless", "negligent", "sloppy",
  "clumsy", "awkward", "graceful", "elegant", "handsome", "attractive", "charming", "ugly", "homely",
  "pale", "flushed", "rosy", "tanned", "swarthy", "fair", "brunette", "blonde", "gray", "grey",
  "brown", "orange", "purple", "violet", "pink", "gold", "silver", "shiny", "glossy", "dull",
  "faded", "stained", "spotted", "striped", "checkered", "plain", "fancy", "ornate", "lavish",
  "frugal", "thrifty", "stingy", "greedy", "selfish", "generous", "charitable", "helpful", "kind",
  "friendly", "hostile", "jealous", "envious", "spiteful", "malicious", "wicked", "evil", "sinful",
  "holy", "sacred", "pious", "devout", "faithful", "loyal", "honest", "truthful", "sincere", "frank",
  "blunt", "secretive", "sly", "crafty", "tricky", "deceitful", "false", "fake", "phony", "genuine",
  "real", "authentic", "valid", "legal", "illegal", "lawful", "proper", "improper", "fitting",
  "suitable", "appropriate", "apt", "capable", "able", "unable", "competent", "skilled", "skillful",
  "expert", "adept", "clumsy", "inept", "ignorant", "dumb", "silly", "absurd", "ridiculous", "mad",
  "insane", "crazy", "senile", "forgetful", "absent-minded", "attentive", "obedient", "disobedient",
  "stubborn", "obstinate", "headstrong", "willful", "rebellious", "unruly", "naughty", "mischievous",
  "playful", "lively", "energetic", "active", "inactive", "sluggish", "lethargic", "listless", "idle",
  "industrious", "hardworking", "ambitious", "eager", "keen", "enthusiastic", "indifferent", "apathetic",
  "reluctant", "unwilling", "willing", "ready", "prepared", "unprepared", "prone", "liable", "likely",
  "unlikely", "certain", "uncertain", "doubtful", "dubious", "suspicious", "wary", "fearful", "timid",
  "nervous", "tense", "relaxed", "peaceful", "tranquil", "serene", "still", "motionless", "restless",
  "uneasy", "uncomfortable", "comfortable", "cozy", "snug", "spacious", "roomy", "cramped", "crowded",
  "congested", "packed", "jammed", "stuck", "trapped", "stranded", "lost", "missing", "absent",
  "present", "available", "unavailable", "scarce", "abundant", "plentiful", "ample", "sufficient",
  "enough", "insufficient", "short", "lacking", "deficient", "excessive", "extra", "spare", "surplus",
  "leftover", "remaining", "complete", "incomplete", "whole", "entire", "total", "partial", "half",
  "double", "triple", "single", "sole", "alone", "lonely", "solitary", "isolated", "remote", "distant",
  "close", "near", "nearby", "adjacent", "next", "opposite", "contrary", "different", "distinct",
  "separate", "similar", "alike", "identical", "equal", "unequal", "superior", "inferior", "better",
  "worse", "best", "worst", "main", "chief", "primary", "secondary", "minor", "major", "important",
  "trivial", "petty", "worthless", "valuable", "precious", "dear", "expensive", "costly", "cheap",
  "inexpensive", "free", "worth", "due", "overdue", "late", "tardy", "early", "prompt", "punctual",
  "timely", "untimely", "premature", "ripe", "unripe", "overripe", "green", "raw", "undercooked",
  "overcooked", "burnt", "charred", "scorched", "scalded", "frozen", "chilled", "lukewarm", "tepid",
  "boiling", "steaming", "smoking", "blazing", "glowing", "burning", "fiery", "icy", "frosty", "chilly",
  "breezy", "drafty", "stuffy", "humid", "muggy", "damp", "moist", "soggy", "soaked", "drenched",
  "parched", "arid", "barren", "fertile", "lush", "luxuriant", "dense", "overgrown", "weedy", "bare",
  "naked", "nude", "bald", "hairless", "shaggy", "bushy", "furry", "feathery", "scaly", "slimy",
  "sticky", "tacky", "gooey", "slippery", "slick", "greasy", "oily", "soapy", "foamy", "frothy",
  "bubbly", "fizzy", "flat", "stale", "rancid", "putrid", "foul", "fetid", "musty", "moldy", "mildewed",
  "wormy", "maggoty", "infested", "contaminated", "polluted", "tainted", "poisonous", "toxic", "venomous",
  "deadly", "fatal", "lethal", "mortal", "harmful", "harmless", "safe", "dangerous", "risky", "hazardous",
  "treacherous", "perilous", "secure", "insecure", "stable", "unstable", "shaky", "wobbly", "rickety",
  "flimsy", "frail", "delicate", "fragile", "brittle", "weak", "feeble", "infirm", "sickly", "unwell",
  "ill", "ailing", "diseased", "infected", "inflamed", "swollen", "bloated", "puffy", "bruised",
  "scarred", "maimed", "crippled", "lame", "paralyzed", "numb", "stiff", "cramped", "sore", "tender",
  "aching", "painful", "itchy", "ticklish", "dizzy", "giddy", "lightheaded", "nauseous", "queasy",
  "faint", "unconscious", "comatose", "asleep", "awake", "drowsy", "sleepy", "groggy", "weary",
  "exhausted", "fatigued", "worn", "spent", "drained", "breathless", "winded", "panting", "gasping",
  "hoarse", "husky", "raspy", "shrill", "piercing", "deafening", "loud", "noisy", "boisterous", "rowdy",
  "rambunctious", "unruly", "turbulent", "stormy", "rough", "choppy", "calm", "placid", "smooth",
  "gentle", "soft", "faint", "dim", "murky", "hazy", "foggy", "misty", "cloudy", "overcast", "gloomy",
  "dreary", "dismal", "bleak", "somber", "dark", "pitch-dark", "dim", "bright", "brilliant", "dazzling",
  "radiant", "luminous", "vivid", "vibrant", "colorful", "gaudy", "flashy", "loud", "showy", "plain",
  "modest", "simple", "humble", "lowly", "meek", "timid", "shy", "bashful", "coy", "demure", "reserved",
  "aloof", "distant", "cold", "cool", "warm", "affectionate", "loving", "fond", "tender", "gentle",
  "kind", "sweet", "pleasant", "agreeable", "amiable", "cordial", "genial", "cheerful", "jolly",
  "merry", "jovial", "gleeful", "joyful", "joyous", "glad", "happy", "blissful", "ecstatic", "elated",
  "thrilled", "delighted", "pleased", "satisfied", "content", "grateful", "thankful", "appreciative",
  "proud", "arrogant", "haughty", "snobbish", "conceited", "vain", "boastful", "braggart", "cocky",
  "smug", "bossy", "domineering", "overbearing", "strict", "stern", "harsh", "cruel", "mean", "nasty",
  "vicious", "spiteful", "vindictive", "bitter", "resentful", "angry", "furious", "irate", "enraged",
  "livid", "incensed", "indignant", "annoyed", "irritated", "vexed", "exasperated", "frustrated",
  "upset", "distressed", "troubled", "worried", "anxious", "concerned", "uneasy", "apprehensive",
  "frightened", "scared", "terrified", "petrified", "horrified", "aghast", "appalled", "shocked",
  "stunned", "astonished", "amazed", "astounded", "bewildered", "baffled", "perplexed", "puzzled",
  "confused", "muddled", "dazed", "disoriented", "lost", "helpless", "hopeless", "desperate", "despondent",
  "dejected", "depressed", "gloomy", "melancholy", "sorrowful", "mournful", "sad", "unhappy", "miserable",
  "wretched", "pitiful", "pathetic", "sorry", "remorseful", "repentant", "guilty", "ashamed", "embarrassed",
  "humiliated", "mortified", "abashed", "sheepish", "awkward", "self-conscious", "sexual"
]);

const LEADING_ADV_RE = /^(?:usually|often|always|sometimes|frequently|occasionally|generally|commonly|ordinarily|normally|especially|particularly|mainly|mostly|chiefly|nearly|almost|merely|simply|really|actually|literally|figuratively|suddenly|quickly|slowly|gently|loudly|softly|lightly|heavily|closely|tightly|loosely|completely|totally|wholly|partly|partially|slightly|barely|hardly|easily|carefully|repeatedly|continually|constantly|gradually|eventually|finally|accidentally|intentionally|deliberately|secretly|openly|freely|directly|indirectly|forcibly|violently|angrily|happily|sadly|eagerly|quietly|noisily|wildly|deeply|strongly|weakly|very|too|quite|rather|somewhat|extremely|excessively|overly|highly)\s+/i;

const SUBSENSE_LETTER_RE = /^[a-z]\s+(?=(?:be|become|do|make|get|go|come|put|take|give|have|for|use|wear|play|hit|cut|eat|drink|walk|run|say|tell|ask|see|look|feel|hold|keep|set|turn|move|carry|bring|send|throw|pull|push|strike|break|open|close|cover|fill|hang|tie|wrap|cook|boil|fry|wash|clean|dry|wet|grow|fall|rise|sit|stand|sleep|live|stay|work|sing|dance|cry|laugh|shout|call|meet|join|leave|enter|pass|reach|arrive|depart|return|cause|allow|let|try|begin|start|stop|end|finish|act|speak|talk|buy|sell|pay|build|fix|form|gather|pick|catch|grab|hold|press|rub|scratch|pinch|bite|chew|swallow|spit|blow|pour|spill|mix|stir|fold|tear|burn|dig|plant|climb|jump|swim|fly)\b)/i;

function expandWolffAbbrevs(str) {
  return String(str || "")
    .replace(/(^|[^\w])s\.o\.\s*[’']s(?=$|[\s,.;:!?)])/g, "$1someone’s")
    .replace(/(^|[^\w])s\.t\.\s*[’']s(?=$|[\s,.;:!?)])/g, "$1something’s")
    .replace(/(^|[^\w])s\.o\.(?=$|[\s,.;:!?)’'"])/g, "$1someone")
    .replace(/(^|[^\w])s\.t\.?(?=$|[\s,.;:!?)’'"])/g, "$1something")
    .replace(/(^|[^\w])s\.w\.(?=$|[\s,.;:!?)’'"])/g, "$1somewhere")
    .replace(/(^|[^\w])k\.o\.(?=$|[\s,.;:!?)’'"])/g, "$1kind of")
    .replace(/(^|[^\w])esp\.(?=$|[\s,.;:!?)’'"])/g, "$1especially")
    .replace(/(^|[^\w])usu\.(?=$|[\s,.;:!?)’'"])/g, "$1usually")
    .replace(/(^|[^\w])lit\.(?=$|[\s,.;:!?)’'"])/g, "$1literally");
}

function cleanSenseToVerbPhrase(rawSense, preferTransitive = false) {
  let s = String(rawSense || "").trim();
  if (!s || isCrossRefSense(s)) return "";

  s = expandWolffAbbrevs(s)
    .replace(/\([^)]*\)/g, " ")
    .replace(/\([^)]*$/g, " ")
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // Strip leading sense numbers, bare sub-sense letters ("a do s.t."), & register labels
  s = s.replace(/^\d+[a-z]?\s+/i, "");
  s = s.replace(SUBSENSE_LETTER_RE, "");
  s = s.replace(/^(?:in\s+[a-z\s]{2,24}|of\s+[a-z\s]{2,24}|fig\.?|slang|colloq\.?|humorous|literally|lit\.?|naut\.?|arch\.?|rare|dialectal|euphemism):\s*/i, "");
  s = s.replace(/^\d+[a-z]?\s+/i, "");
  s = s.replace(SUBSENSE_LETTER_RE, "");

  // Handle Wolff's "for [subject] to [verb...]" pattern (including comma-lists like "for a time, event to approach")
  const forToM = s.match(/^for\s+[^.;]{2,85}?\s+to\s+(.+)$/i);
  if (forToM) s = forToM[1].trim();

  // Normalize "sexual intercourse" -> "have sexual intercourse"
  if (/^sexual\s+intercourse\b/i.test(s)) {
    s = "have " + s;
  }

  // Normalize leading participles/finite copulas ("having ..." -> "have ...", "was/is/are ..." -> "be ...")
  s = s.replace(/^having\s+/i, "have ");
  s = s.replace(/^(?:is|are|was|were)\s+/i, "be ");

  // Strip leading "to " and modal auxiliaries
  s = s.replace(/^to\s+/i, "");
  if (/^(?:can|could|may|might|must|shall|should|will|would)\b/i.test(s)) return "";

  // Strip leading adverbs/intensifiers ("usually ...", "very ...", "too ...")
  while (LEADING_ADV_RE.test(s)) {
    s = s.replace(LEADING_ADV_RE, "").trim();
  }

  // Only strip perfect auxiliary "have [past participle]" (e.g. "have entered" -> "enter"), NEVER "have a complaint"!
  const havePpM = s.match(/^have\s+([a-z]+)\b(.*)$/i);
  if (havePpM && looksLikePastParticiple(havePpM[1]) && !/^(?:a|an|the|no|some|many|much|one|two|three|his|her|its|their|my|your|our)$/i.test(havePpM[1])) {
    // Keep as is or skip if irregular pp; safest is only strip if clearly "have + V-ed"
    if (/ed$/i.test(havePpM[1])) {
      s = havePpM[1].replace(/ed$/i, "") + havePpM[2];
    }
  }

  // Strip trailing subordinate clauses ("when his stock runs out", "if ...", "because ...")
  s = s.replace(/\s+\b(?:when|while|if|unless|until|because|although|though|before|after|where|which|who|whom|whose|that)\b.*$/i, "").trim();

  // Take first clause before ; or : or . (fall back to second clause if first is bare "do something")
  const semiParts = s.split(/[;:.]/).map((x) => x.trim()).filter(Boolean);
  s = semiParts[0] || "";
  if (/^(?:do\s+something|be\s+a|be\s+an)\b/i.test(s) && semiParts.length > 1) {
    const alt = semiParts[1].replace(LEADING_ADV_RE, "").trim();
    if (alt.length >= 4 && !BAD_START_WORDS.has(alt.split(/\s+/)[0].toLowerCase())) {
      s = alt;
    }
  }

  // Fix common Wolff compound copula / inchoative phrasing BEFORE comma splitting!
  s = s.replace(/^(?:be|get|come|turn out),\s*(?:become|get)\s+/i, "become ");
  s = s.replace(/^be,\s*become\s+/i, "become ");
  s = s.replace(/^become,\s*make\s+/i, preferTransitive ? "make " : "become ");
  s = s.replace(/^(?:get|come|grow|turn out)\s+to\s+be\s+/i, "become ");
  s = s.replace(/^(?:get|become)\s+(?:to\s+)/i, "");

  // Fix Wolff shared-complement comma patterns
  const sharedM = s.match(/^([a-z]+),\s*([a-z]+)\s+((?:to|into|in|on|at|out|up|down|off|away|over|back|through|for|with|from|of|by|together|apart)\b.*)$/i);
  if (sharedM) {
    const [, v1, v2, comp] = sharedM;
    const chosenV = (preferTransitive || /^(?:make|be|get|do)$/.test(v1.toLowerCase())) ? v2 : v1;
    s = `${chosenV} ${comp}`;
  } else {
    const commaParts = s.split(/,\s*/);
    if (commaParts.length > 1) {
      const p0 = commaParts[0].trim();
      const p1 = commaParts[1].trim();
      const p0First = p0.split(/\s+/)[0].toLowerCase();
      const p1First = p1.split(/\s+/)[0].toLowerCase();
      const p1IsGoodVerb = p1.length >= 3 && !BAD_START_WORDS.has(p1First) && !/^(?:etc|esp|usu|lit|fig)$/i.test(p1First);
      if (preferTransitive && (INTRANSITIVE_VERBS.has(p0First) || p0First === "be" || p0First === "become") && p1IsGoodVerb && !INTRANSITIVE_VERBS.has(p1First)) {
        s = p1;
      } else if (/^(?:do\s+something|be\s+(?:a|an)\s+\w+|be\s+sudden)\b/i.test(p0) && p1IsGoodVerb) {
        s = p1;
      } else if (/^(?:go|come|put|get|make|do|be)$/i.test(p0) && p1.split(/\s+/).length >= 2 && p1IsGoodVerb) {
        s = p1;
      } else {
        s = p0;
      }
    }
  }

  // Strip generic placeholder pronouns cleanly (preserving complements like "make [someone] happy" -> "make happy")
  s = s
    .replace(/\b(?:someone|something|somewhere)[’']s\b/gi, "")
    .replace(/\b(?:someone|something|somewhere)\s+or\s+(?:someone|something|somewhere)\b/gi, "")
    .replace(/\b(?:someone|something|somewhere|one[’']s|oneself)\b/gi, "")
    .replace(/\s+/g, " ")
    .replace(/[.,;:!?"]+$/, "")
    .trim();

  // Strip leading adverbs again if revealed after comma-split
  while (LEADING_ADV_RE.test(s)) {
    s = s.replace(LEADING_ADV_RE, "").trim();
  }

  // Keep words cleanly (fold rare inline accented Cebuano loan nouns like "áda" -> "ada" instead of aborting)
  const rawWords = s.split(/\s+/).filter(Boolean);
  let words = [];
  for (const w of rawWords) {
    const foldedW = /[àáìíùúâîûÀÁÌÍÙÚǎǐǔ]/.test(w) ? stripDiacritics(w) : w;
    const cleanW = foldedW.replace(/^[^a-zA-Z]+|[^a-zA-Z'-]+$/g, "");
    if (!cleanW) continue;
    words.push(cleanW);
  }
  if (!words.length || BAD_START_WORDS.has(words[0].toLowerCase()) || /^\d/.test(words[0])) {
    return "";
  }
  if (words[0].length < 2) return "";
  // Avoid chopping idiomatic "now and then" -> "every now"
  if (words.length > 4) {
    if (words.slice(0, 5).join(" ").toLowerCase().endsWith("now and then")) {
      words = words.slice(0, 5);
    } else {
      words = words.slice(0, 4);
    }
  }
  while (words.length > 1 && DANGLING_END_WORDS.has(words[words.length - 1].toLowerCase())) {
    words.pop();
  }
  const out = words.join(" ").toLowerCase().trim();
  if (!out || BAD_START_WORDS.has(out.split(/\s+/)[0])) return "";
  return out;
}

function inflectEnWord(v, form) {
  const w = String(v || "").toLowerCase();
  if (!w) return "";
  if (EN_IRREGULAR[w]) {
    if (form === "past") return EN_IRREGULAR[w][0];
    if (form === "pp") return EN_IRREGULAR[w][1];
    if (form === "ing") return EN_IRREGULAR[w][2];
    return w;
  }
  if (form === "base") return w;
  if (form === "past" || form === "pp") {
    if (w.length >= 4 && w.endsWith("ed")) return w;
    if (w.endsWith("e")) return w + "d";
    if (/[bcdfghjklmnpqrstvwxz]y$/.test(w)) return w.slice(0, -1) + "ied";
    if (w.length <= 5 && /^[bcdfghjklmnpqrstvwxz]*[aeiou][bcdfgklmnprstz]$/.test(w) && !/[wxy]$/.test(w)) {
      return w + w.slice(-1) + "ed";
    }
    return w + "ed";
  }
  if (form === "ing") {
    if (w.endsWith("ie")) return w.slice(0, -2) + "ying";
    if (w.endsWith("e") && !w.endsWith("ee")) return w.slice(0, -1) + "ing";
    if (w.length <= 5 && /^[bcdfghjklmnpqrstvwxz]*[aeiou][bcdfgklmnprstz]$/.test(w) && !/[wxy]$/.test(w)) {
      return w + w.slice(-1) + "ing";
    }
    return w + "ing";
  }
  return w;
}

function normalizeVerbBase(phrase) {
  if (!phrase) return { head: "", rest: "", isAdj: false, isBe: false, isBePP: false, isIntrans: false };
  const parts = phrase.split(/\s+/).filter(Boolean);
  if (!parts.length) return { head: "", rest: "", isAdj: false, isBe: false, isBePP: false, isIntrans: false };
  const first = parts[0].toLowerCase();
  const restParts = parts.slice(1);
  const rest = restParts.join(" ");

  if (first === "be" || first === "become") {
    if (!rest) return { head: "", rest: "", isAdj: false, isBe: false, isBePP: false, isIntrans: false };
    const r0 = restParts[0].toLowerCase();
    if (/^(?:to|by|from|for|of|with|at|in|on|into|onto)$/.test(r0)) {
      if (r0 === "to" && restParts.length >= 2) {
        return normalizeVerbBase(restParts.slice(1).join(" "));
      }
      return { head: "", rest: "", isAdj: false, isBe: false, isBePP: false, isIntrans: false };
    }
    const isBePP = looksLikePastParticiple(r0);
    return { head: first, rest, isAdj: !isBePP, isBe: true, isBePP, isIntrans: true };
  }
  if (first === "get" && restParts.length >= 1) {
    const r0 = restParts[0].toLowerCase();
    if (LIKELY_NON_VERB_START.has(r0) || looksLikePastParticiple(r0)) {
      const isBePP = looksLikePastParticiple(r0);
      return { head: "become", rest, isAdj: !isBePP, isBe: true, isBePP, isIntrans: true };
    }
  }
  if (LIKELY_NON_VERB_START.has(first)) {
    return { head: "be", rest: phrase, isAdj: true, isBe: true, isBePP: false, isIntrans: true };
  }
  return {
    head: first,
    rest,
    isAdj: false,
    isBe: false,
    isBePP: false,
    isIntrans: INTRANSITIVE_VERBS.has(first),
  };
}

// Strict post-validation gate blocking EVERY known ungrammatical English template!
const BROKEN_EN_PATTERNS = [
  /\b(?:will|can|was|were)\s+be\s+(?:to|a|an|the|by|in|on|at|for|from|of|with|into|onto)\b/i,
  /\b(?:be|was|were)\s+made\s+[a-z]+(?:ed|en)\b/i,
  /\b(?:be|was|were)\s+made\s+(?:a|an|the|to|in|on|at|by|for|of|with)\b/i,
  /\b(?:will|can|to)\s+make\s+(?:be|become|get|make|to)\b/i,
  /\bmade\s+(?:be|become|get|make)\b/i,
  /\b(?:will|can)\s+get\s+(?:went|came|became|was|were|had|did|slept|ran|sat|stood|fell|flew|grew|knew|saw|spoke|wrote|ate|drank|died|lived|worked|walked|met|arrived|left|stayed|cried|laughed)\b/i,
  /\b(?:be|was|were)\s+(?:been|became|went|came|slept|died|lived|ran|sat|stood|cried|laughed|arrived|departed|canned|had)\b/i,
  /\bwill\s+become\s+(?:gone|come|slept|died|walked|run|sat|stood|cried|laughed|arrived|met|been)\b/i,
  /\btogether\s+together\b/i,
  /[a-z]eded\b/i,
  /\b(?:wassed|havinged|beinged|been?ed)\b/i,
  /(?:^|\s)s(?:\s|$|[·.,;])/,
];

function isCleanEnglishGloss(en) {
  if (!en || typeof en !== "string") return false;
  const t = en.trim();
  if (t.length < 3) return false;
  for (const re of BROKEN_EN_PATTERNS) {
    if (re.test(t)) return false;
  }
  return true;
}

const SHORT_ROLE_FALLBACK_EN = {
  0: "will do · did",
  1: "will do · is/was doing",
  2: "can do · managed to do",
  3: "will do (repeatedly) · did (repeatedly)",
  4: "will have someone do · had someone do",
  5: "can cause to do · caused to do",
  6: "will become so · became so",
  7: "will gradually become so · became so",
  8: "will do together · did together",
  9: "will do with someone · did with someone",
  10: "will be done · was done",
  11: "will be affected · was affected",
  12: "can be done · was done",
  13: "will be done for · was done for",
  14: "can be done at · was done at",
  15: "happened to be affected · was affected",
  16: "will be done because of · was done because of",
  17: "will be overtaken/affected · was overtaken/affected",
  18: "will be partly affected · was partly affected",
  19: "will be moved/used · was moved/used",
  20: "will be used for · was used for",
  21: "can be moved/used · was moved/used",
  22: "will cause this state · caused this state",
  23: "will do · is/was doing",
  24: "will be done for · was done for",
  25: "will be done for · was done for",
  26: "will become / can be · became / was",
  27: "will have someone do · is/was having someone do",
};

const TRAILING_PREP_RE =
  /\b(?:at|for|to|on|in|into|onto|of|off|out|up|down|away|over|about|with|by|from|through|around|along|back|under|after|against|across|upon|toward|towards|one|someone|something)$/i;

const DIRECT_RECIPIENT_VERBS = new Set([
  "give", "tell", "help", "teach", "ask", "feed", "serve", "lend", "hand", "offer",
  "thank", "forgive", "blame", "praise", "call", "name", "hit", "strike", "kiss",
  "hug", "hold", "touch", "notify", "inform", "remind", "warn", "advise", "invite",
  "welcome", "greet", "visit", "meet", "pay", "grant", "award", "bless", "punish",
  "scold", "slap", "kick", "bite", "scratch", "tickle", "treat", "cure", "heal",
  "save", "rescue", "protect", "guard", "watch", "follow", "obey", "trust", "believe",
  "love", "hate", "respect", "honor", "support", "assist", "accompany", "join",
  "replace", "succeed", "pass", "cover", "wrap", "fill", "paint", "spray", "sprinkle",
  "wipe", "brush", "comb", "shave", "wash", "clean", "rinse", "dress", "clothe",
  "water", "fertilize", "oil", "grease", "season", "salt", "sweeten", "spice",
]);

const TO_PREP_VERBS = new Set([
  "read", "write", "speak", "talk", "listen", "add", "reply", "respond", "answer",
  "send", "show", "explain", "describe", "report", "confess", "whisper", "sing",
  "recite", "announce", "introduce", "present", "deliver", "return", "bring", "carry",
  "submit", "surrender", "yield", "cling", "stick", "attach", "connect", "tie",
  "bind", "fasten", "nail", "glue", "pin", "sew", "point", "wave", "nod", "bow",
]);

const AT_PREP_VERBS = new Set([
  "look", "stare", "gaze", "glance", "peek", "peep", "laugh", "smile", "grin",
  "frown", "shout", "yell", "scream", "bark", "growl", "aim", "shoot", "throw",
  "toss", "hurl", "sit", "stand", "lie", "sleep", "live", "stay", "dwell", "reside",
  "eat", "drink", "dine", "play", "work", "study", "rest", "stop", "pause", "park",
  "land", "dock", "anchor", "swim", "bathe", "hide", "gather", "assemble", "wait",
  "arrive", "enter", "exit", "drop", "fall", "step", "tread", "kneel", "squat",
]);

const FROM_PREP_VERBS = new Set([
  "take", "remove", "steal", "rob", "borrow", "buy", "hide", "conceal", "escape",
  "flee", "withdraw", "deduct", "subtract", "cut", "trim", "clip", "peel", "strip",
  "pluck", "pick", "harvest", "collect", "gather", "get", "obtain", "receive",
  "earn", "learn", "hear", "inquire", "demand", "require", "exact", "separate",
]);

const ABSTRACT_MAKE_NOUNS_RE =
  /^(?:a|an|the)\s+(?:mistake|error|noise|sound|living|face|fuss|effort|mess|joke|deal|move|point|promise|choice|decision|fan|trouble|fun|sense|use|room|way|time|peace|war|speech|remark|comment|statement|request|complaint|offer|suggestion|attempt|try|start|stop|turn|visit|call|trip|journey|living|profit|loss|difference|change|habit|rule|law|plan|guess|bet|wish|vow|oath|pact|treaty|scene|show|display|spectacle|example|mockery|fool|laughingstock)\b/i;

const IDIOMATIC_TAKE_NOUNS_RE =
  /^(?:financial|care|part|place|turns|charge|pride|effect|root|shape|flight|refuge|revenge|pity|offense|note|stock|hold|shelter|counsel|aim|heart|notice|advantage|control|command|office|power|over|up|in|out|off|away|down|back|one's|a\s+(?:stab|bath|walk|look|nap|rest|seat|trip|break|breath|bite|sip|step|chance|risk|turn|peek|glance|shot|swing|crack|whack|hand|side|stand|leave|holiday|vacation|shortcut|detour|ride|cab|bus|train|boat|photo|picture)|the\s+(?:lead|blame|credit|initiative|floor|stage|helm|wheel|reins|trouble|time))\b/i;

function appendLocativePrep(basePhrase, head, roleId) {
  if (!basePhrase) return basePhrase;
  if (TRAILING_PREP_RE.test(basePhrase)) return basePhrase;
  if (DIRECT_RECIPIENT_VERBS.has(head)) return basePhrase;
  if (TO_PREP_VERBS.has(head)) return `${basePhrase} to`;
  if (FROM_PREP_VERBS.has(head)) return `${basePhrase} from`;
  if (AT_PREP_VERBS.has(head) || roleId === 14) return `${basePhrase} at`;
  return `${basePhrase} for`;
}

function buildEnglishForRow(rawSense, fallbackGloss, roleId, forms, isMutualHint = false) {
  const isPassiveRow = roleId >= 10 && roleId !== 23 && roleId !== 26 && roleId !== 27;
  const phrase =
    cleanSenseToVerbPhrase(rawSense, isPassiveRow) ||
    cleanSenseToVerbPhrase(fallbackGloss, isPassiveRow) ||
    "";
  const singleForm = forms.length === 1;

  if (!phrase) {
    const fb = SHORT_ROLE_FALLBACK_EN[roleId] || "will do · did";
    return singleForm ? fb.split(" · ")[0] : fb;
  }

  const { head, rest, isAdj, isBe, isBePP, isIntrans } = normalizeVerbBase(phrase);
  if (!head) {
    const fb = SHORT_ROLE_FALLBACK_EN[roleId] || "will do · did";
    return singleForm ? fb.split(" · ")[0] : fb;
  }

  const join = (h, r) => (r ? `${h} ${r}` : h);
  const baseP = join(head, rest);
  const pastP = join(inflectEnWord(head, "past"), rest);
  const ppP = join(inflectEnWord(head, "pp"), rest);
  const ingP = join(inflectEnWord(head, "ing"), rest);

  // Clean passive phrase:
  const isBePrep = isBe && !!rest && /^(?:in|on|at|of|with|by|for|from|into|onto|to|where|under|over|between|near|beside|behind|above|below)\b/i.test(rest);
  let passiveBase = `be ${ppP}`;
  let passivePast = `was ${ppP}`;
  let isCustomPassive = false;
  if (isBePP) {
    passiveBase = `be ${rest}`;
    passivePast = `was ${rest}`;
  } else if (isBe) {
    if (isBePrep) {
      passiveBase = `be kept ${rest}`;
      passivePast = `was kept ${rest}`;
      isCustomPassive = true;
    } else if (rest && !/^(?:a|an|the|to)\b/.test(rest)) {
      passiveBase = `be made ${rest}`;
      passivePast = `was made ${rest}`;
    } else if (rest) {
      passiveBase = `serve as ${rest}`;
      passivePast = `served as ${rest}`;
      isCustomPassive = true;
    } else {
      passiveBase = "be done";
      passivePast = "was done";
    }
  } else if (head === "get") {
    if (!rest) {
      passiveBase = "be obtained";
      passivePast = "was obtained";
      isCustomPassive = true;
    } else if (/^(?:a|an|the)\s+(?:rash|cold|fever|cough|headache|disease|infection|bruise|cut|burn|scar|blister|cramp|sprain|chill|shock|scare|fright)\b|\bmosaic disease\b|\bdisease\b|\brash\b/i.test(rest)) {
      passiveBase = `be affected with ${rest}`;
      passivePast = `was affected with ${rest}`;
      isCustomPassive = true;
    } else if (/^(?:rid|out|in|up|down|off|over|away|back|on|to|into|through|along|around)\b/i.test(rest)) {
      passiveBase = `be made to get ${rest}`;
      passivePast = `was made to get ${rest}`;
      isCustomPassive = true;
    } else {
      passiveBase = `receive ${rest}`;
      passivePast = `received ${rest}`;
      isCustomPassive = true;
    }
  } else if (head === "take" && rest && IDIOMATIC_TAKE_NOUNS_RE.test(rest)) {
    passiveBase = `have ${rest} taken`;
    passivePast = `had ${rest} taken`;
    isCustomPassive = true;
  } else if (head === "try" && rest && (/^[a-z]+ing\b/i.test(rest) || /^(?:luck|one's|hard|again|out)\b/i.test(rest))) {
    passiveBase = `have someone try ${rest}`;
    passivePast = `had someone try ${rest}`;
    isCustomPassive = true;
  } else if (head === "say" && rest && /^(?:the|a|an|one's)\b/i.test(rest)) {
    passiveBase = `have ${rest} said`;
    passivePast = `had ${rest} said`;
    isCustomPassive = true;
  } else if (head === "make" && rest && /^(?:a|an|the)\b/i.test(rest)) {
    if (ABSTRACT_MAKE_NOUNS_RE.test(rest)) {
      passiveBase = `have ${rest} made`;
      passivePast = `had ${rest} made`;
    } else {
      passiveBase = `be made into ${rest}`;
      passivePast = `was made into ${rest}`;
    }
    isCustomPassive = true;
  } else if (isIntrans) {
    if (/^(?:go|come|sleep|die|live|stay|arrive|depart|sit|stand|cry|laugh|appear|disappear|happen|occur|exist|fall|congeal|spin|flow|rain|walk|run)$/.test(head)) {
      if (roleId === 13 || roleId === 14 || roleId === 15 || roleId === 18 || roleId === 24 || roleId === 25) {
        passiveBase = `have someone ${baseP}`;
        passivePast = `had someone ${baseP}`;
        isCustomPassive = true;
      } else {
        passiveBase = `be caused to ${baseP}`;
        passivePast = `was caused to ${baseP}`;
        isCustomPassive = true;
      }
    }
  } else if (head === "have" && rest) {
    passiveBase = `be given ${rest}`;
    passivePast = `was given ${rest}`;
    isCustomPassive = true;
  }

  let out = "";
  switch (roleId) {
    case 0: // mu- · mi-
      if (isBePrep) {
        out = singleForm ? `will stay ${rest}` : `will stay ${rest} · stayed ${rest}`;
      } else if (isBe && rest) {
        out = singleForm ? `will become ${rest}` : `will become ${rest} · became ${rest}`;
      } else {
        out = singleForm ? `will ${baseP}` : `will ${baseP} · ${pastP}`;
      }
      break;
    case 1: // mag- · nag-
      if (isBePrep) {
        out = singleForm ? `will remain ${rest}` : `will remain ${rest} · is/was remaining ${rest}`;
      } else if (isBe && rest) {
        if (/^(?:a|an|the)\b/i.test(rest)) {
          out = singleForm ? `will act as ${rest}` : `will act as ${rest} · is/was acting as ${rest}`;
        } else {
          out = singleForm ? `will be ${rest}` : `will be ${rest} · is/was ${rest}`;
        }
      } else {
        out = singleForm ? `will ${baseP}` : `will ${baseP} · is/was ${ingP}`;
      }
      break;
    case 23: // mag-/nag- ongoing or mutual
      if (isBePrep) {
        out = singleForm ? `will remain ${rest}` : `will remain ${rest} · is/was remaining ${rest}`;
      } else if (isBe && rest) {
        if (/^(?:a|an|the)\b/i.test(rest)) {
          out = singleForm ? `will act as ${rest}` : `will act as ${rest} · is/was acting as ${rest}`;
        } else {
          out = singleForm ? `will be ${rest}` : `will be ${rest} · is/was ${rest}`;
        }
      } else {
        out = singleForm ? `will ${baseP} (together)` : `will ${baseP} · is/was ${ingP}`;
      }
      break;
    case 2: // maka- · naka-
      if (isBe && rest) {
        out = singleForm ? `can become ${rest}` : `can become ${rest} · managed to become ${rest}`;
      } else {
        out = singleForm ? `can ${baseP}` : `can ${baseP} · managed to ${baseP}`;
      }
      break;
    case 3: // maN- · naN-
      if (isBe && rest) {
        out = singleForm ? `will become ${rest} (often)` : `will become ${rest} · became ${rest} (often)`;
      } else {
        out = singleForm ? `will ${baseP} (often/many)` : `will ${baseP} · ${pastP} (often/many)`;
      }
      break;
    case 4: // mupa- · mipa- (punctual causative)
      if (isBe && rest && !isBePP && !/^(?:a|an|the|to)\b/.test(rest)) {
        out = singleForm ? `will make ${rest}` : `will make ${rest} · made ${rest}`;
      } else if (isBe && rest) {
        out = singleForm ? `will cause to be ${rest}` : `will cause to be ${rest} · caused to be ${rest}`;
      } else if (head === "make" || head === "cause" || head === "let" || head === "have") {
        out = singleForm ? `will ${baseP}` : `will ${baseP} · ${pastP}`;
      } else {
        out = singleForm ? `will have someone ${baseP}` : `will have someone ${baseP} · had someone ${baseP}`;
      }
      break;
    case 27: // magpa- · nagpa- (durative causative)
      if (isBe && rest && !isBePP && !/^(?:a|an|the|to)\b/.test(rest)) {
        out = singleForm ? `will make ${rest}` : `will make ${rest} · is/was making ${rest}`;
      } else if (isBe && rest) {
        out = singleForm ? `will cause to be ${rest}` : `will cause to be ${rest} · is/was causing to be ${rest}`;
      } else if (head === "make" || head === "cause" || head === "let" || head === "have") {
        out = singleForm ? `will ${baseP}` : `will ${baseP} · is/was ${ingP}`;
      } else {
        out = singleForm ? `will have someone ${baseP}` : `will have someone ${baseP} · is/was having someone ${baseP}`;
      }
      break;
    case 5: // makapa- · nakapa-
      if (isBe && rest && !isBePP && !/^(?:a|an|the|to)\b/.test(rest)) {
        out = singleForm ? `can make ${rest}` : `can make ${rest} · made ${rest}`;
      } else if (isBe && rest) {
        out = singleForm ? `can cause to be ${rest}` : `can cause to be ${rest} · caused to be ${rest}`;
      } else if (head === "make" || head === "cause" || head === "let") {
        out = singleForm ? `can ${baseP}` : `can ${baseP} · managed to ${baseP}`;
      } else {
        out = singleForm ? `can cause to ${baseP}` : `can cause to ${baseP} · caused to ${baseP}`;
      }
      break;
    case 6: // ma- · na- (state / inchoative)
      if (isBe && rest) {
        out = singleForm ? `will become ${rest}` : `will become ${rest} · became ${rest}`;
      } else if (isIntrans) {
        out = singleForm ? `will ${baseP}` : `will ${baseP} · ${pastP}`;
      } else if (head === "get" && rest) {
        out = singleForm ? `will ${baseP}` : `will ${baseP} · ${pastP}`;
      } else {
        out = singleForm ? `will become ${ppP}` : `will become ${ppP} · became ${ppP}`;
      }
      break;
    case 26: // ma- · na- (state or possible target)
      if (isBe && rest) {
        out = singleForm ? `will become ${rest}` : `will become ${rest} · became ${rest}`;
      } else if (isIntrans) {
        out = singleForm ? `will ${baseP}` : `will ${baseP} · ${pastP}`;
      } else {
        out = singleForm ? `can ${passiveBase}` : `can ${passiveBase} · ${passivePast}`;
      }
      break;
    case 7: // magka- · nagka- (developing OR mutual!)
      if (isMutualHint || /^(?:meet|see|agree|quarrel|fight|argue|unite|separate|reconcile|talk|chat|speak)$/.test(head)) {
        out = singleForm ? `will ${baseP} together` : `will ${baseP} together · ${pastP} together`;
      } else if (isBe && rest) {
        out = singleForm ? `will gradually become ${rest}` : `will gradually become ${rest} · became ${rest}`;
      } else if (isIntrans) {
        out = singleForm ? `will gradually ${baseP}` : `will gradually ${baseP} · began to ${baseP}`;
      } else if (head === "get" && rest) {
        out = singleForm ? `will gradually ${baseP}` : `will gradually ${baseP} · began to ${baseP}`;
      } else {
        out = singleForm ? `will gradually become ${ppP}` : `will gradually become ${ppP} · became ${ppP}`;
      }
      break;
    case 8: // mag- · nag- mutual
      if (isBe && rest) {
        out = singleForm ? `will be ${rest} together` : `will be ${rest} together · were ${rest} together`;
      } else {
        out = singleForm ? `will ${baseP} together` : `will ${baseP} together · ${pastP} together`;
      }
      break;
    case 9: // makig- · nakig-
      if (isBe && rest) {
        out = singleForm ? `will join in being ${rest}` : `will join in being ${rest} · joined in being ${rest}`;
      } else {
        out = singleForm ? `will ${baseP} with someone` : `will ${baseP} with someone · ${pastP} with someone`;
      }
      break;
    case 10: // -un · gi- (direct target)
    case 11: // -un · gi- (directly affected)
      out = singleForm ? `will ${passiveBase}` : `will ${passiveBase} · ${passivePast}`;
      break;
    case 12: // ma- · na- (potential target)
      out = singleForm ? `can ${passiveBase}` : `can ${passiveBase} · ${passivePast}`;
      break;
    case 13: // -an · gi-...-an (place / recipient)
    case 24:
    case 25:
    case 18: {
      const locBase = isCustomPassive ? passiveBase : appendLocativePrep(passiveBase, head, roleId);
      const locPast = isCustomPassive ? passivePast : appendLocativePrep(passivePast, head, roleId);
      out = singleForm ? `will ${locBase}` : `will ${locBase} · ${locPast}`;
      break;
    }
    case 14: { // ma-...-an · na-...-an
      const potBase = isCustomPassive ? passiveBase : appendLocativePrep(passiveBase, head, roleId);
      const potPast = isCustomPassive ? passivePast : appendLocativePrep(passivePast, head, roleId);
      out = singleForm ? `can ${potBase}` : `can ${potBase} · ${potPast}`;
      break;
    }
    case 15: // hi-...-an · nahi-...-an
      out = singleForm ? `happened to ${passiveBase}` : `happened to ${passiveBase} · unexpectedly ${passivePast}`;
      break;
    case 16: // reason
      if (isBePrep) {
        out = singleForm ? `will remain ${rest} because of` : `will remain ${rest} because of · remained ${rest} because of`;
      } else if (isBe && rest) {
        out = singleForm ? `will be ${rest} because of` : `will be ${rest} because of · was ${rest} because of`;
      } else {
        out = singleForm ? `will ${baseP} because of` : `will ${baseP} because of · ${pastP} because of`;
      }
      break;
    case 17: // affected person (b4 / b4(1)) — root-specific English!
      if (/\bmiscarriage\b/i.test(rawSense || "")) {
        out = singleForm ? "will have a miscarriage" : "will have a miscarriage · had a miscarriage";
      } else if (/\boutsmart\b/i.test(rawSense || "")) {
        out = singleForm ? "will be outsmarted" : "will be outsmarted · was outsmarted";
      } else if (isBePP && rest) {
        out = singleForm ? `will be ${rest}` : `will be ${rest} · was ${rest}`;
      } else if (isBe && rest) {
        out = singleForm ? `will become ${rest}` : `will become ${rest} · became ${rest}`;
      } else if (isIntrans) {
        out = singleForm ? `will be caught in ${ingP}` : `will be caught in ${ingP} · was caught in ${ingP}`;
      } else if (head === "have" && rest) {
        out = singleForm ? `will suffer ${rest}` : `will suffer ${rest} · suffered ${rest}`;
      } else {
        out = singleForm ? `will ${passiveBase}` : `will ${passiveBase} · ${passivePast}`;
      }
      break;
    case 19: // i- · gi- (conveyance / instrument)
      out = singleForm ? `will ${passiveBase}` : `will ${passiveBase} · ${passivePast}`;
      break;
    case 20: // ig- · gi- (instrument)
      if (isBe && rest) {
        out = singleForm ? `will be used to make ${rest}` : `will be used to make ${rest} · was used to make ${rest}`;
      } else {
        out = singleForm ? `will be used to ${baseP}` : `will be used to ${baseP} · was used to ${baseP}`;
      }
      break;
    case 21: // ika- · gika- (potential conveyance)
      out = singleForm ? `can ${passiveBase}` : `can ${passiveBase} · was able to ${passiveBase}`;
      break;
    case 22: // ika- · gika- (cause of state)
      if (isBe && rest) {
        out = singleForm ? `will be ${rest} about` : `will be ${rest} about · was ${rest} about`;
      } else {
        out = singleForm ? `will cause to ${baseP}` : `will cause to ${baseP} · caused to ${baseP}`;
      }
      break;
    default:
      out = singleForm ? `will ${baseP}` : `will ${baseP} · ${pastP}`;
  }

  out = out.replace(/\btogether\s+together\b/gi, "together");

  // Final hard validation gate: never emit broken English templates!
  if (!isCleanEnglishGloss(out)) {
    const fb = SHORT_ROLE_FALLBACK_EN[roleId] || "will do · did";
    return singleForm ? fb.split(" · ")[0] : fb;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Tagalog Morphological Verb Conjugator (Hardened, Zero Illegal Forms!)
// ---------------------------------------------------------------------------
function tlFirstSyllableRedup(root) {
  const r = String(root || "").toLowerCase().trim();
  if (!r) return "";
  if (r.startsWith("ng")) {
    const m = r.match(/^ng([aeiou])/);
    if (m) return "ng" + m[1];
  }
  const m = r.match(/^([bcdfghjklmnpqrstvwxyz]?[aeiou])/);
  if (m) return m[1];
  return r.slice(0, 2);
}

function tlJoinPrefix(pref, root) {
  const r = String(root || "").toLowerCase().trim();
  if (!r) return "";
  if (/[bcdfghjklmnpqrstvwxyz]$/.test(pref) && /^[aeiou]/.test(r)) {
    return pref + "-" + r;
  }
  return pref + r;
}

function tlApplyUm(root) {
  const r = String(root || "").toLowerCase().trim();
  if (/^[aeiou]/.test(r)) return "um" + r;
  if (r.startsWith("ng")) return "ngum" + r.slice(2);
  const m = r.match(/^([bcdfghjklmnpqrstvwxyz]+)(.+)$/);
  if (!m) return "um" + r;
  return m[1] + "um" + m[2];
}

function tlApplyInfixIn(root) {
  const r = String(root || "").toLowerCase().trim();
  if (/^[aeiou]/.test(r)) return "in" + r;
  if (/^[lrwy]/.test(r)) return "ni" + r;
  if (r.startsWith("ng")) return "ngin" + r.slice(2);
  const m = r.match(/^([bcdfghjklmnpqrstvwxyz]+)(.+)$/);
  if (!m) return "in" + r;
  return m[1] + "in" + m[2];
}

function tlApplySuffix(root, suf) {
  let r = String(root || "").toLowerCase().trim();
  if (!r) return "";
  if (r.endsWith("o")) {
    return r.slice(0, -1) + "u" + suf;
  }
  if (/([^o])o([bcdfghjklmnpqrstvwxyz]{1,2})$/.test(r)) {
    r = r.replace(/([^o])o([bcdfghjklmnpqrstvwxyz]{1,2})$/, "$1u$2");
  }
  if (/[aeiou]d$/.test(r)) {
    r = r.slice(0, -1) + "r";
  }
  if (/[aei]$/.test(r)) {
    return r + "h" + suf;
  }
  if (r.endsWith("u")) {
    return r + suf;
  }
  return r + suf;
}

function tlApplyMaN(pref, root) {
  const r = String(root || "").toLowerCase().trim();
  const c = r.charAt(0);
  if (c === "p" || c === "b") return pref + "m" + r.slice(1);
  if (c === "t" || c === "d" || c === "s") return pref + "n" + r.slice(1);
  if (c === "k") return pref + "ng" + r.slice(1);
  if (/^[aeiou]/.test(r)) return pref + "ng-" + r;
  return pref + "ng" + r;
}

// Hard Tagalog morphological validator: blocks EVERY illegal -um-/mag- hybrid & reduplication bug!
// (Note: mutual Tagalog magkikita / nagkita is 100% grammatical and explicitly allowed!)
const ILLEGAL_TL_RE = new RegExp(
  "\\b(?:" +
    "(?:mag|nag)(?:gagawa|gawa|kukuha|kuha|dadating|dating|kakain|kain|iin[ou]m|inom|tutulog|tulog|lalakad|lakad|bibili|bili|tatakbo|takbo|uupo|upo|tatayo|tayo|pupunta|punta|susulat|sulat|babasa|basa|sisigaw|sigaw|iiyak|iyak|tatawa|tawa|hihingi|hingi|hihiram|hiram|lilipad|lipad|lalangoy|langoy|tatalon|talon|lalabas|labas|papasok|pasok|babalik|balik|uuwi|uwi|aalis|alis)" +
    "|(?:mag|nag|mak|nak)akak" +
    "|magkakak|nagkakak" +
  ")\\b",
  "i"
);

function isValidTagalogGloss(tl) {
  if (!tl || typeof tl !== "string") return false;
  const t = tl.trim();
  if (t.length < 3) return false;
  if (ILLEGAL_TL_RE.test(t)) return false;
  if (/([aeiou])\1\1/i.test(t)) return false;
  return true;
}

function conjugateTagalogRoot(tlSpec, roleId, forms, phraseHint = "", isMutualHint = false) {
  if (!tlSpec || !tlSpec.tl) return "";
  const r = String(tlSpec.tl).toLowerCase().replace(/[^a-z-_]/g, "");
  if (!r || r.length < 2) return "";
  const irr = MERGED_TL_IRREG[r] || {};
  const cleanR = irr.root || r.replace(/_[a-z]+$/, "");
  const af = irr.af || (cleanR.length >= 6 ? "mag" : "um");
  const redup = tlFirstSyllableRedup(cleanR);
  const singleForm = forms.length === 1;
  const pLow = String(phraseHint || "").toLowerCase();
  const isCausativePhrase =
    Boolean(tlSpec.forceCaus) ||
    /^(make|cause|induce|put to sleep|scare|frighten|annoy|irritate|surprise|shock|startle|anger|embarrass|tire|exhaust)\b/.test(pLow);

  const futActSimple = () => {
    if (isCausativePhrase && af === "ma") {
      return irr.futCaus || ("magpapa" + cleanR);
    }
    if (irr.futAct) return irr.futAct;
    if (af === "mag") return tlJoinPrefix("mag", redup + cleanR);
    if (af === "ma") return "ma" + redup + cleanR;
    if (af === "maka") return "makaka" + cleanR;
    if (af === "mang") return tlApplyMaN("ma", redup + cleanR);
    return redup + cleanR;
  };
  const pastActSimple = () => {
    if (isCausativePhrase && af === "ma") {
      return irr.pastCaus || ("nagpa" + cleanR);
    }
    if (irr.pastAct) return irr.pastAct;
    if (af === "mag") return tlJoinPrefix("nag", cleanR);
    if (af === "ma") return "na" + cleanR;
    if (af === "maka") return "naka" + cleanR;
    if (af === "mang") return tlApplyMaN("na", cleanR);
    return tlApplyUm(cleanR);
  };
  const futActDur = () => {
    if (isCausativePhrase && af === "ma") {
      return irr.futCaus || ("magpapa" + cleanR);
    }
    if (irr.durFut) return irr.durFut;
    if (af === "um") return irr.futAct || (redup + cleanR);
    if (af === "ma") return irr.futAct || ("ma" + redup + cleanR);
    if (af === "maka") return irr.futAct || ("makaka" + cleanR);
    if (af === "mang") return irr.futAct || tlApplyMaN("ma", redup + cleanR);
    return irr.futAct || tlJoinPrefix("mag", redup + cleanR);
  };
  const pastActDur = () => {
    if (isCausativePhrase && af === "ma") {
      return irr.durCaus || irr.pastCaus || ("nagpapa" + cleanR);
    }
    if (irr.durAct) return irr.durAct;
    if (af === "um") return tlApplyUm(redup + cleanR);
    if (af === "ma") return "na" + redup + cleanR;
    if (af === "maka") return "nakaka" + cleanR;
    if (af === "mang") return tlApplyMaN("na", redup + cleanR);
    return tlJoinPrefix("nag", redup + cleanR);
  };
  const futObj = () => {
    if (irr.futOf) return irr.futOf;
    if (irr.of === "i") return "i" + redup + cleanR;
    if (irr.of === "an") return redup + tlApplySuffix(cleanR, "an");
    if (irr.of === "ma") return "ma" + redup + cleanR;
    return redup + tlApplySuffix(cleanR, "in");
  };
  const pastObj = () => {
    if (irr.pastOf) return irr.pastOf;
    if (irr.of === "i") return /^[aeiou]/.test(cleanR) ? ("ini" + cleanR) : ("i" + tlApplyInfixIn(cleanR));
    if (irr.of === "an") return tlApplyInfixIn(tlApplySuffix(cleanR, "an"));
    if (irr.of === "ma") return "na" + cleanR;
    return tlApplyInfixIn(cleanR);
  };
  const futLoc = () => {
    if (irr.futLf) return irr.futLf;
    return redup + tlApplySuffix(cleanR, "an");
  };
  const pastLoc = () => {
    if (irr.pastLf) return irr.pastLf;
    return tlApplyInfixIn(tlApplySuffix(cleanR, "an"));
  };
  const futPotObj = () => {
    if (irr.futPotOf) return irr.futPotOf;
    return "ma" + redup + cleanR;
  };
  const pastPotObj = () => {
    if (irr.pastPotOf) return irr.pastPotOf;
    return "na" + cleanR;
  };
  const futPotLoc = () => {
    if (irr.futPotLf) return irr.futPotLf;
    return "ma" + redup + tlApplySuffix(cleanR, "an");
  };
  const pastPotLoc = () => {
    if (irr.pastPotLf) return irr.pastPotLf;
    return "na" + tlApplySuffix(cleanR, "an");
  };
  const futConv = () => {
    if (tlSpec.forceCaus) return "ipapa" + cleanR;
    if (irr.futConv) return irr.futConv;
    if (irr.of === "i" && irr.futOf) return irr.futOf;
    return "i" + redup + cleanR;
  };
  const pastConv = () => {
    if (tlSpec.forceCaus) return "ipinapa" + cleanR;
    if (irr.pastConv) return irr.pastConv;
    if (irr.of === "i" && irr.pastOf) return irr.pastOf;
    if (/^[aeiou]/.test(cleanR)) return "ini" + cleanR;
    return "i" + tlApplyInfixIn(cleanR);
  };

  let a = "", b = "";
  switch (roleId) {
    case 0: // mu- · mi-
      a = futActSimple();
      b = pastActSimple();
      break;
    case 1: // mag- · nag-
    case 23:
      a = futActDur();
      b = pastActDur();
      break;
    case 2: // maka- · naka-
      if (tlSpec.forceCaus) {
        a = "makapagpapa" + cleanR;
        b = "nakapagpa" + cleanR;
      } else if (irr.futMaka && irr.pastMaka) {
        a = irr.futMaka;
        b = irr.pastMaka;
      } else if (cleanR.startsWith("ka")) {
        a = "makaka" + cleanR.slice(2);
        if (a.length < 7) a = "maka" + cleanR;
        b = "naka" + cleanR;
      } else {
        a = (af === "maka" && irr.futAct) ? irr.futAct : ("makaka" + cleanR);
        b = (af === "maka" && irr.pastAct) ? irr.pastAct : ("naka" + cleanR);
      }
      break;
    case 3: // maN- · naN-
      a = (af === "mang" && irr.futAct) ? irr.futAct : tlApplyMaN("ma", redup + cleanR);
      b = (af === "mang" && irr.pastAct) ? irr.pastAct : tlApplyMaN("na", cleanR);
      break;
    case 4: // mupa- · mipa- (punctual causative)
      a = irr.futCaus || ("magpapa" + cleanR);
      b = irr.pastCaus || ("nagpa" + cleanR);
      break;
    case 27: // magpa- · nagpa- (durative causative)
      a = irr.futCaus || ("magpapa" + cleanR);
      b = irr.durCaus || ("nagpapa" + cleanR);
      break;
    case 5: // makapa- · nakapa-
      a = "makapagpapa" + cleanR;
      b = "nakapagpa" + cleanR;
      break;
    case 6: // ma- · na- (state)
    case 26:
      a = irr.futState || irr.futPotOf || (af === "ma" && irr.futAct) || ("ma" + redup + cleanR);
      b = irr.pastState || irr.pastPotOf || (af === "ma" && irr.pastAct) || ("na" + cleanR);
      break;
    case 7: // magka- · nagka- (gradual or mutual)
      if (isMutualHint && irr.futMut && irr.pastMut) {
        a = irr.futMut;
        b = irr.pastMut;
      } else if (irr.futGrad && irr.pastGrad) {
        a = irr.futGrad;
        b = irr.pastGrad;
      } else if (irr.futState && irr.pastState) {
        a = irr.futState;
        b = irr.pastState;
      } else if (cleanR.startsWith("k")) {
        a = tlJoinPrefix("mag", redup + tlApplySuffix(cleanR, "an"));
        b = tlJoinPrefix("nag", tlApplySuffix(cleanR, "an"));
      } else {
        a = "magkaka" + cleanR;
        b = "nagka" + cleanR;
      }
      break;
    case 8: // mag- · nag- mutual
      a = irr.futMut || tlJoinPrefix("mag", redup + tlApplySuffix(cleanR, "an"));
      b = irr.pastMut || tlJoinPrefix("nag", tlApplySuffix(cleanR, "an"));
      break;
    case 9: // makig- · nakig-
      a = tlJoinPrefix("makikipag", cleanR);
      b = tlJoinPrefix("nakipag", cleanR);
      break;
    case 10: // -un · gi-
    case 11:
      a = futObj();
      b = pastObj();
      break;
    case 12: // ma- · na- (potential target)
      a = futPotObj();
      b = pastPotObj();
      break;
    case 13: // -an · gi-...-an
    case 24:
    case 25:
    case 16:
    case 18:
      a = futLoc();
      b = pastLoc();
      break;
    case 17: // affected person (b4 = -an/gi-...-an; b4(1) = ma-...-an/na-...-an!)
      if (forms[0] && /^ma/i.test(foldPlain(forms[0]))) {
        a = futPotLoc();
        b = pastPotLoc();
      } else {
        a = futLoc();
        b = pastLoc();
      }
      break;
    case 14: // ma-...-an · na-...-an
    case 15: // hi-...-an · nahi-...-an
      a = futPotLoc();
      b = pastPotLoc();
      break;
    case 19: // i- · gi- (conveyance / instrument)
      a = futConv();
      b = pastConv();
      break;
    case 20: // ig- · gi- (instrument)
      a = irr.futConv || tlApplyMaN("ipa", cleanR);
      b = irr.pastConv || tlApplyMaN("ipina", cleanR);
      break;
    case 21: // ika- · gika- (potential conveyance)
      a = "maii" + cleanR;
      b = "nai" + cleanR;
      break;
    case 22: // ika- · gika- (cause of state)
      a = "ika" + redup + cleanR;
      b = "ikina" + cleanR;
      break;
    default:
      a = futActSimple();
      b = pastActSimple();
  }
  const out = singleForm ? a : (a === b ? a : `${a} · ${b}`);
  return isValidTagalogGloss(out) ? out : "";
}

// ---------------------------------------------------------------------------
// Load Harmonized 5,000 Word Cards for Strict Verified Fallback Only
// ---------------------------------------------------------------------------
function loadVocabLexicon() {
  const html = fs.readFileSync(HTML_PATH, "utf8");
  const m = html.match(/const\s+VOCAB_GZ_B64\s*=\s*"([^"]+)"/);
  const vocab = m ? JSON.parse(zlib.gunzipSync(Buffer.from(m[1], "base64")).toString("utf8")) : [];

  const vocabFormSet = new Set();
  const bareVerbCardByExact = new Map();

  const stripPosAndParens = (s) =>
    String(s || "")
      .replace(/^\([^)]*\)\s*/, "")
      .replace(/\([^)]*\)/g, "")
      .replace(/\s+/g, " ")
      .trim();

  for (const item of vocab) {
    const word = item[1];
    const enRaw = item[4] || "";
    const tlRaw = item[5] || "";
    const morph = Array.isArray(item[10]) ? item[10] : null;
    const wf = foldPlain(word);
    vocabFormSet.add(wf);

    const isVerbOrAdj = /^\((?:[^)]*\b)?(?:v|adj)\b/i.test(enRaw);
    const isBare = !morph || (!morph[1] && !morph[2] && !morph[3]);
    if (!isVerbOrAdj || !isBare) continue;

    const tlCandidates = stripPosAndParens(tlRaw).split(/\s*\/\s*/).map((x) => x.trim().toLowerCase()).filter(Boolean);
    let verifiedTl = "";
    for (const tlFirst of tlCandidates) {
      if (!tlFirst || tlFirst.includes(" ") || tlFirst.length < 3 || !/^[a-z-]+$/.test(tlFirst)) continue;
      if (MERGED_TL_IRREG[tlFirst]) {
        verifiedTl = tlFirst;
        break;
      }
      const stripped = tlFirst
        .replace(/^(?:makipag|nakipag|magpapa|nagpapa|magka|nagka|magpa|nagpa|mag|nag|maka|naka|ma|na)-?/, "")
        .replace(/^([bcdfghjklmnpqrstvwxyz])(?:um|in)/, "$1")
        .replace(/^(?:um|in|ni)/, "")
        .replace(/(hin|han|in|an)$/, "");
      if (MERGED_TL_IRREG[stripped]) {
        verifiedTl = stripped;
        break;
      }
      if (!verifiedTl && stripped.length >= 3 && /^[a-z]+$/.test(stripped) && !/^(?:ang|mga|sa|ng|na|ay|at|o|ni|si|ko|mo|ka|niya|sila|kami|tayo|kayo|ito|iyan|iyon)$/.test(stripped)) {
        verifiedTl = stripped;
      }
    }
    if (!verifiedTl) continue;

    const wolffAccKey = word
      .normalize("NFC")
      .toLowerCase()
      .replace(/o/g, "u").replace(/ó/g, "ú").replace(/ò/g, "ù")
      .replace(/e/g, "i").replace(/é/g, "í").replace(/è/g, "ì");
    const enToks = (stripPosAndParens(enRaw).toLowerCase().match(/[a-z]{4,}/g) || []);
    if (!bareVerbCardByExact.has(wolffAccKey)) {
      bareVerbCardByExact.set(wolffAccKey, { enToks, tl: verifiedTl });
    }
  }

  return { vocabFormSet, bareVerbCardByExact };
}

// Ambiguous English light verbs that MUST NOT blindly map to a single Tagalog root
// unless matched as an exact phrasal verb or bare sense!
const AMBIGUOUS_EN_LIGHT_VERBS = new Set([
  "do", "make", "get", "have", "be", "become", "go", "come", "put", "set", "take",
  "give", "keep", "let", "turn", "hold", "run", "bring", "move", "use", "act", "work"
]);

function resolveTlFromEnglishPhrase(rawSense, fallbackGloss) {
  const tryPhrase = (txt) => {
    const phrase = cleanSenseToVerbPhrase(txt, false);
    if (!phrase) return null;
    const parts = phrase.split(/\s+/).filter(Boolean);
    if (!parts.length) return null;

    // 1. Exact full phrase match (e.g. "have sexual intercourse", "go home", "give birth")
    if (EN_TO_TL_ROOT[phrase]) return { tl: EN_TO_TL_ROOT[phrase] };

    // 2. Two-word phrasal verb match (e.g. "put on", "take off", "cut down", "go out")
    if (parts.length >= 2) {
      const two = `${parts[0]} ${parts[1]}`;
      if (EN_TO_TL_ROOT[two]) return { tl: EN_TO_TL_ROOT[two] };
    }

    // 3. Copula / inchoative / causative + adjective ("be angry", "become dry", "get tired", "make clean")
    if ((parts[0] === "be" || parts[0] === "become" || parts[0] === "get" || parts[0] === "make") && parts.length >= 2) {
      const adj = parts[1];
      if (EN_TO_TL_ROOT[adj] && !AMBIGUOUS_EN_LIGHT_VERBS.has(adj)) {
        return { tl: EN_TO_TL_ROOT[adj], forceCaus: parts[0] === "make" };
      }
      // Also check "be made [adj]"
      if (parts[0] === "be" && parts[1] === "made" && parts[2] && EN_TO_TL_ROOT[parts[2]]) {
        return { tl: EN_TO_TL_ROOT[parts[2]] };
      }
    }

    // 4. Unambiguous single-word head verb/adjective in EN_TO_TL_ROOT
    const h = parts[0];
    if (!AMBIGUOUS_EN_LIGHT_VERBS.has(h) && EN_TO_TL_ROOT[h]) {
      return { tl: EN_TO_TL_ROOT[h] };
    }

    // 5. Carefully guarded core meanings of select light verbs when NOT idiomatic
    if (h === "use") return { tl: "gamit" };
    if (h === "give") return { tl: "bigay" };
    if (h === "put") return { tl: "lagay" };
    if (h === "set" && (parts.length <= 2 || /^(?:a|an|the|up|in|on|out)$/.test(parts[1]))) return { tl: "lagay" };
    if (h === "go" && (parts.length === 1 || /^(?:to|toward|towards|into|in|out|up|down|away|back|on|through|around|along)$/.test(parts[1]))) return { tl: "punta" };
    if (h === "come" && (parts.length === 1 || /^(?:to|toward|towards|here|in|out|up|down|back|near)$/.test(parts[1]))) return { tl: "dating" };
    if (h === "hold") return { tl: "hawak" };
    if (h === "move") return { tl: "galaw" };
    if (h === "run" && (parts.length === 1 || /^(?:fast|away|after|to|into|around|along|out|through)$/.test(parts[1]))) return { tl: "takbo" };
    if (h === "work") return { tl: "trabaho" };
    if (h === "take" && (parts.length === 1 || /^(?:a|an|the|in|out|away|up|down|off|over|back)$/.test(parts[1]))) return { tl: "kuha" };
    if (h === "make" && (parts.length === 1 || /^(?:a|an|the|into|of|out)$/.test(parts[1]))) return { tl: "gawa" };
    if (h === "bring") return { tl: "dala" };
    if (h === "turn") return { tl: "liko" };
    if (h === "keep") return { tl: "tago" };
    if (h === "have" && parts.length >= 2 && /^(?:a|an|the|no|some|many|much)$/.test(parts[1])) return { tl: "karoon" };

    return null;
  };

  const direct = tryPhrase(rawSense);
  if (direct) return direct;

  // Try secondary clauses separated by comma/semicolon in rawSense (e.g. "be sudden, plunge...")
  if (rawSense) {
    const clauses = expandWolffAbbrevs(rawSense).split(/[;,]/).slice(1, 3);
    for (const cl of clauses) {
      const hit = tryPhrase(cl);
      if (hit) return hit;
    }
  }
  return tryPhrase(fallbackGloss);
}

// ---------------------------------------------------------------------------
// Multi-Tier Cebuano -> Verified Tagalog Resolver
//   Tier 1: Curated exact Cebuano-root lexicon (CEB_TO_TL_VERBS)
//   Tier 2: Verified 5,000 trilingual VOCAB cards (semantic-overlap gated)
//   Tier 3: Precision-guarded EN_TO_TL_ROOT (phrasal + unambiguous verbs/adj)
// ---------------------------------------------------------------------------
function resolveTlSpec(entryHw, stem, isRootLevel, senseText, fallbackGloss, lex) {
  const sText = expandWolffAbbrevs(senseText || fallbackGloss || "");
  const cleanHwNoSub = cleanHead(entryHw).normalize("NFC");
  const rawHwFirst = String(entryHw || "").split(/[,;]/)[0].trim().normalize("NFC");
  const stemNorm = String(stem || "").trim().normalize("NFC");

  const evalSpec = (spec) => {
    if (!spec) return null;
    if (typeof spec === "string") return { tl: spec };
    if (Array.isArray(spec.senseOverrides)) {
      for (const ov of spec.senseOverrides) {
        if (ov.re && ov.re.test(sText)) {
          return { tl: ov.tl, forceCaus: Boolean(ov.forceCaus) };
        }
      }
    }
    if (spec.senseRe) {
      if (spec.senseRe.test(sText)) {
        return { tl: spec.tl, forceCaus: Boolean(spec.forceCaus) };
      }
      return { rejected: true };
    }
    return { tl: spec.tl, forceCaus: Boolean(spec.forceCaus) };
  };

  // Tier 1: Exact linguist-curated Cebuano root
  if (Object.prototype.hasOwnProperty.call(CEB_TO_TL_VERBS, stemNorm)) {
    const res = evalSpec(CEB_TO_TL_VERBS[stemNorm]);
    if (res && !res.rejected) return res;
  }

  if (isRootLevel) {
    for (const key of [rawHwFirst, cleanHwNoSub]) {
      if (Object.prototype.hasOwnProperty.call(CEB_TO_TL_VERBS, key)) {
        const res = evalSpec(CEB_TO_TL_VERBS[key]);
        if (res && !res.rejected) return res;
      }
    }
  }

  // Tier 2: Verified 5,000 trilingual VOCAB card with semantic overlap
  const cardHit = lex.bareVerbCardByExact.get(stemNorm.toLowerCase());
  if (cardHit) {
    const sLow = sText.toLowerCase();
    const hasSemanticOverlap = cardHit.enToks.some((tok) => sLow.includes(tok.slice(0, 4)));
    if (hasSemanticOverlap) {
      return { tl: cardHit.tl };
    }
  }

  // Tier 3: Precision-guarded English verb/adjective -> Tagalog root
  const enHit = resolveTlFromEnglishPhrase(senseText, fallbackGloss);
  if (enHit) return enHit;

  return null;
}

// ---------------------------------------------------------------------------
// Per-Verb-Group Consolidation & Deduplication
// ---------------------------------------------------------------------------
function consolidateGroupItems(rawItems, stem, entryHw, isRootLevel, fallbackGloss, lex) {
  if (!rawItems.length) return null;

  const byRole = new Map();
  for (const it of rawItems) {
    if (!byRole.has(it.roleId)) {
      byRole.set(it.roleId, { forms: [], senseText: "", senseNum: "", isMutualHint: false });
    }
    const rec = byRole.get(it.roleId);
    // Prefer C-mutual sense over B-stative sense on role 7 (e.g. magkakítà = "meet together" over "become visible")
    if (it.roleId === 7 && it.isMutualHint && !rec.isMutualHint && it.senseText) {
      rec.senseText = it.senseText;
      rec.senseNum = it.senseNum || "";
      rec.isMutualHint = true;
    } else if (!rec.senseText && it.senseText) {
      rec.senseText = it.senseText;
      rec.senseNum = it.senseNum || "";
      if (it.isMutualHint) rec.isMutualHint = true;
    }
    for (const f of it.forms) {
      if (!rec.forms.includes(f)) rec.forms.push(f);
    }
  }

  // Step 2: Merge form-identical roles cleanly
  const mergeRoles = (rA, rB, targetR) => {
    if (byRole.has(rA) && byRole.has(rB)) {
      const a = byRole.get(rA), b = byRole.get(rB);
      const mergedForms = [...new Set([...a.forms, ...b.forms])];
      byRole.delete(rA);
      byRole.delete(rB);
      byRole.set(targetR, {
        forms: mergedForms,
        senseText: a.senseText || b.senseText,
        senseNum: a.senseNum || b.senseNum,
        isMutualHint: a.isMutualHint || b.isMutualHint,
      });
    }
  };

  mergeRoles(1, 8, 23);
  mergeRoles(6, 12, 26);
  mergeRoles(10, 11, 10);
  mergeRoles(21, 22, 22);

  const localRoles = [13, 16, 17, 18].filter((r) => byRole.has(r));
  if (localRoles.length >= 2) {
    const baseLoc = localRoles.filter((r) => !byRole.get(r).forms[0].startsWith("ma"));
    const potLoc = localRoles.filter((r) => byRole.get(r).forms[0].startsWith("ma"));

    if (baseLoc.length >= 2) {
      const mergedForms = [...new Set(baseLoc.flatMap((r) => byRole.get(r).forms))];
      const firstRec = baseLoc.map((r) => byRole.get(r)).find((x) => x.senseText) || byRole.get(baseLoc[0]);
      const hasReason = baseLoc.includes(16);
      const hasAffected = baseLoc.includes(17) || baseLoc.includes(18);
      for (const r of baseLoc) byRole.delete(r);
      byRole.set(hasReason && !hasAffected ? 24 : 25, {
        forms: mergedForms,
        senseText: firstRec.senseText,
        senseNum: firstRec.senseNum,
        isMutualHint: false,
      });
    }
    if (potLoc.length >= 2) {
      const mergedForms = [...new Set(potLoc.flatMap((r) => byRole.get(r).forms))];
      const firstRec = potLoc.map((r) => byRole.get(r)).find((x) => x.senseText) || byRole.get(potLoc[0]);
      for (const r of potLoc) byRole.delete(r);
      byRole.set(14, {
        forms: mergedForms,
        senseText: firstRec.senseText,
        senseNum: firstRec.senseNum,
        isMutualHint: false,
      });
    }
  }

  // Step 3: Sort into pedagogical order & build accurate EN per row
  // Note: The developer has decided to remove Tagalog translations of verb conjugations for simplicity.
  const ORDER = [0, 1, 23, 2, 3, 4, 27, 5, 6, 26, 7, 8, 9, 10, 11, 12, 13, 24, 25, 14, 15, 16, 17, 18, 19, 20, 21, 22];
  const rows = [];
  const seenFormSigs = new Set();

  for (const r of ORDER) {
    if (!byRole.has(r)) continue;
    const { forms, senseText, senseNum, isMutualHint } = byRole.get(r);
    if (!forms.length) continue;
    const cleanPair = forms.length > 2 ? forms.slice(0, 2) : forms;
    const sig = cleanPair.map(foldPlain).join("|");
    if (seenFormSigs.has(sig)) continue;
    seenFormSigs.add(sig);

    const en = buildEnglishForRow(senseText, fallbackGloss, r, cleanPair, isMutualHint);
    // Tagalog translations intentionally omitted per developer decision for simplicity.
    const tl = "";

    rows.push({ formsStr: cleanPair.join(" · "), roleId: r, en, tl, senseNum });
  }

  if (!rows.length) return null;

  // Include optional 5th senseNum badge ONLY when a verb group has 2+ distinct conjugated senses!
  const distinctSenses = new Set(rows.map((x) => x.senseNum).filter(Boolean));
  const includeSenseBadge = distinctSenses.size >= 2;
  return rows.map((x) =>
    includeSenseBadge && x.senseNum
      ? [x.formsStr, x.roleId, x.en, x.tl, x.senseNum]
      : [x.formsStr, x.roleId, x.en, x.tl]
  );
}

function buildEntryExMap(entry) {
  const map = new Map();
  for (const sec of entry.sec || []) {
    for (const g of sec.g || []) {
      for (const s of g.s || []) {
        for (const ex of s.ex || []) {
          if (!ex.c) continue;
          const toks = ex.c.match(/[A-Za-zÀ-ỹ\u0301\u0300\u0304\u030C-]+/g) || [];
          for (const t of toks) {
            const clean = t.replace(/^-+|-+$/g, "");
            if (clean.length < 2) continue;
            const key = foldPlain(clean);
            const lower = clean.toLowerCase();
            if (!map.has(key) || (stripDiacritics(lower) !== lower && stripDiacritics(map.get(key)) === map.get(key))) {
              map.set(key, lower);
            }
          }
        }
      }
    }
  }
  return map;
}

// ---------------------------------------------------------------------------
// Enrich lakaw (w-l-257) & Clean walà (w-walaq)
// ---------------------------------------------------------------------------
function enrichStandardCebuanoEntries(dict) {
  // 1. Enrich lakaw (w-l-257) — standard modern Cebuano everyday verb (vs. older/literary lakat)
  const lakawEntry = dict.entries.find((e) => e.id === "w-l-257");
  if (lakawEntry) {
    lakawEntry.pos = "v";
    lakawEntry.gl = ["walk", "go away, depart, leave", "go on foot", "trip, errand, journey"];
    delete lakawEntry.xr;
    lakawEntry.sec = [
      {
        g: [
          {
            p: "v",
            s: [
              {
                n: "1",
                t: "walk, go on foot. (Everyday modern Cebuano; see also literary/older lakat.)",
                ex: [
                  { c: "Molakaw lang ko paingon sa merkado.", e: "I will just walk toward the market." },
                  { c: "Naglakaw sila sa baybayon karong buntag.", e: "They are walking along the shore this morning." },
                ],
              },
              {
                n: "2",
                t: "go away, depart, leave.",
                ex: [
                  { c: "Milakaw na si Tatay sayo sa buntag.", e: "Father already left early in the morning." },
                  { c: "Unsang orasa ka molakaw padulong sa trabaho?", e: "What time will you leave for work?" },
                ],
              },
            ],
            // Note: The developer has decided to remove Tagalog translations of verb conjugations for simplicity.
            vc: [
              ["molakaw · milakaw", 0, "will walk / leave · walked / left", "", "1"],
              ["maglakaw · naglakaw", 1, "will walk · is/was walking", "", "1"],
              ["makalakaw · nakalakaw", 2, "can walk / leave · managed to walk / leave", "", "1"],
              ["lakáwon / laktun · gilakaw", 10, "will be walked · was walked", "", "1"],
              ["lakáwan / laktan · gilakáwan", 13, "will be walked on/to · was walked on/to", "", "2"],
              ["ilakaw · gilakaw", 19, "will be taken along / walked with · was walked with", "", "2"],
            ],
          },
          {
            p: "n",
            s: [
              {
                n: "1",
                t: "trip, errand, outing, business to attend to.",
                ex: [
                  { c: "Naa koy importanteng lakaw unyang hapon.", e: "I have an important errand this afternoon." },
                ],
              },
            ],
          },
        ],
      },
      {
        h: "palakaw, palákaw",
        g: [
          {
            p: "v",
            s: [
              {
                n: "1",
                t: "make someone walk or depart; run or operate an organization or enterprise.",
                ex: [
                  { c: "Siya ang nagpalakaw sa gamayng tindahan.", e: "She is the one running the small store." },
                ],
              },
            ],
            // Note: The developer has decided to remove Tagalog translations of verb conjugations for simplicity.
            vc: [
              ["mopalakaw · mipalakaw", 4, "will make walk / run · made walk / ran", ""],
              ["magpalakaw · nagpalakaw", 27, "will run / operate · is/was running / operating", ""],
              ["ipalakaw · gipalakaw", 19, "will be run / put into motion · was run / put into motion", ""],
            ],
          },
          {
            p: "n",
            s: [
              {
                n: "1",
                t: "system, policy, procedure, way of running something.",
                ex: [
                  { c: "Maayo ang palakaw sa ilang komunidad.", e: "The system in their community is good." },
                ],
              },
            ],
          },
        ],
      },
    ];
  }

  // 2. Clean walà (w-walaq) stray empty leading section & leading ". "
  const walaq = dict.entries.find((e) => e.id === "w-walaq");
  if (walaq && Array.isArray(walaq.sec)) {
    if (walaq.sec[0] && !walaq.sec[0].h && walaq.sec[0].g?.length === 1 && walaq.sec[0].g[0].s?.length === 1 && !walaq.sec[0].g[0].s[0].t) {
      walaq.sec.shift();
    }
    for (const sec of walaq.sec) {
      for (const g of sec.g || []) {
        for (const s of g.s || []) {
          if (typeof s.t === "string" && s.t.startsWith(". ")) {
            s.t = s.t.slice(2).trim();
          }
        }
      }
    }
  }

  // 3. Repair ALL 26 completely empty gl entries where parse-wolff put the definition inside s.ex[0]
  const EMPTY_GL_POS = {
    "w-a-693": "interj", "w-b-1162": "interj", "w-b-1177": "a", "w-d-1091": "n",
    "w-g-2": "n", "w-g-3": "affix", "w-g-6": "n", "w-hut": "interj",
    "w-h-1246": "interj", "w-i-874": "expr", "w-l-442": "n", "w-l-798": "expr",
    "w-m-812": "expr", "w-n-274": "a", "w-p-103": "expr", "w-p-1955": "prep",
    "w-s-226": "a", "w-s-536": "expr", "w-s-1305": "n", "w-s-1487": "n",
    "w-t-857": "affix", "w-t-860": "expr", "w-t-894": "expr", "w-u-474": "expr",
    "w-w-80": "interj", "w-addenda-456": "interj",
  };
  for (const e of dict.entries) {
    if (Array.isArray(e.gl) && e.gl.length > 0) continue;
    const s0 = e.sec?.[0]?.g?.[0]?.s?.[0];
    if (s0 && Array.isArray(s0.ex) && s0.ex.length > 0) {
      let defText = "";
      if (e.id === "w-g-6" && s0.ex.length >= 2) {
        defText = `${s0.ex[0].c} ${s0.ex[0].e} ${s0.ex[1].c} ${s0.ex[1].e}`;
        s0.ex = s0.ex.slice(2);
      } else {
        defText = `${s0.ex[0].c} ${s0.ex[0].e}`;
        s0.ex = s0.ex.slice(1);
      }
      defText = expandWolffAbbrevs(defText).replace(/\s+/g, " ").trim();
      if (!s0.t) s0.t = defText;
      if (s0.ex.length === 0) delete s0.ex;
      const cleanGl = defText.replace(/[.;:\s]+$/, "").trim();
      if (cleanGl) e.gl = [cleanGl];
      if (!e.pos && EMPTY_GL_POS[e.id]) {
        e.pos = EMPTY_GL_POS[e.id];
        if (e.sec?.[0]?.g?.[0] && !e.sec[0].g[0].p) {
          e.sec[0].g[0].p = EMPTY_GL_POS[e.id];
        }
      }
    }
  }

  // 4. Repair ALL malformed, unbalanced, stray-paren, or dangling-truncated gl strings across the entire dictionary
  const WOLFF_GLOSS_DOT_ABBR = /\b(lit|esp|fig|coll|colloq|usu|var|cf|etc|pl|sg|abbr|arch|obs|hum|naut|dial|sl|approx|prob|orig|trans|intrans|fem|masc|sing|vs|vol|no|pp|ft|in|lb|sq|ca|gen|dat|nom|spp|sp|al|Mr|Mrs|Ms|Dr|St|Sr|Jr|Prof|Rev|Gov|Pres|Gen|Capt|Sgt|Lt|Col|Hon|Fr|Mt|Ave|Blvd|Rd|Co|Inc|Ltd|Dept|Univ|Est|Jan|Feb|Mar|Apr|Aug|Sept|Sep|Oct|Nov|Dec|Mon|Tue|Wed|Thu|Fri|Sat|Sun|U\.S|U\.S\.A|Ph\.D|A\.D|B\.C|A\.M|P\.M|a\.m|p\.m|n|v|a)\./gi;
  const DANGLING_TAIL_RE = /(?:^|\s)(?:a|an|the|of|to|in|on|at|for|with|by|from|or|and|as|into|onto|that|which|who|whose|his|her|its|their|one’s|one's|be|than|above|below|between|during|under|over|about|without|within|through|around|across|behind|beside|near|upon|esp\.|lit\.|usu\.|fig\.|cf\.|var\.|coll\.|etc\.|s|k|lit|esp|usu|fig|var|cf|coll)$/i;

  function balanceAndCleanGloss(rawText) {
    let s = String(rawText || "").trim();
    if (!s) return "";
    if (/^(?:short forms?:|\(from\b)/i.test(s)) return "";
    // Strip Wolff's "(not without l)" phonological prefix while keeping the actual definition!
    s = s.replace(/^\(not without [^)]*\)\s*/i, "").trim();
    if (!s) return "";
    // Strip stray leading closing brackets/punctuation (e.g. w-x-an ".) Not all verbs...")
    s = s.replace(/^[)\].,;:\s]+/, "").trim();
    if (!s) return "";
    // Skip bare quoted etymology fragments like "‘fat walleted’)"
    if (/^[‘'"]/.test(s) && /[’'"]\)?$/.test(s) && s.length < 30) return "";
    // Expand Wolff multi-dot abbreviations cleanly
    s = s
      .replace(/(^|[^\w])s\.o\.\s*[’']s(?=$|[\s,.;:!?)”"])/g, "$1someone’s")
      .replace(/(^|[^\w])s\.t\.\s*[’']s(?=$|[\s,.;:!?)”"])/g, "$1something’s")
      .replace(/(^|[^\w])s\.o\.?(?=$|[\s,.;:!?)’'”"])/g, "$1someone")
      .replace(/(^|[^\w])s\.t\.?(?=$|[\s,.;:!?)’'”"])/g, "$1something")
      .replace(/(^|[^\w])s\.w\.?(?=$|[\s,.;:!?)’'”"])/g, "$1somewhere")
      .replace(/(^|[^\w])k\.o\.?(?=$|[\s,.;:!?)’'”"])/g, "$1kind of")
      .replace(/(^|[^\w])e\.g\.?(?=$|[\s,.;:!?)’'”"])/g, "$1for example")
      .replace(/(^|[^\w])i\.e\.?(?=$|[\s,.;:!?)’'”"])/g, "$1that is")
      .replace(/(^|[^\w])et al\.(?=$|[\s,.;:!?)’'”"])/g, "$1and others")
      .replace(/(^|[^\w])f\.e\.?(?=$|[\s,.;:!?)’'”"])/g, "$1for example")
      .replace(/(^|[^\w])q\.v\.?(?=$|[\s,.;:!?)’'”"])/g, "$1which see")
      .replace(/\[gen\.\]/gi, "[genitive]")
      .replace(/\[dat\.\]/gi, "[dative]")
      .replace(/\[nom\.\]/gi, "[nominative]")
      .replace(/\bI\.U\.D\./g, "IUD");

    // Protect abbreviation dots and decimals before splitting on first sentence
    const PH = "\uE000";
    let masked = s
      .replace(/\b([A-Za-z])\.([A-Za-z])\.([A-Za-z])\./g, `$1${PH}$2${PH}$3${PH}`)
      .replace(/\b([A-Za-z])\.([A-Za-z])\./g, `$1${PH}$2${PH}`)
      .replace(WOLFF_GLOSS_DOT_ABBR, (m) => m.replace(/\./g, PH))
      .replace(/\b([A-Za-z])\.(?=\s+[A-Za-z])/g, `$1${PH}`)
      .replace(/(\d)\.(\d)/g, `$1${PH}$2`);

    let depthP = 0, depthB = 0, splitIdx = -1;
    for (let i = 0; i < masked.length; i++) {
      const ch = masked[i];
      if (ch === "(") depthP++;
      else if (ch === ")" && depthP > 0) depthP--;
      else if (ch === "[") depthB++;
      else if (ch === "]" && depthB > 0) depthB--;
      else if (depthP === 0 && depthB === 0 && (ch === "." || ch === ";")) {
        splitIdx = i;
        break;
      }
    }
    let out = (splitIdx === -1 ? masked : masked.slice(0, splitIdx))
      .replace(new RegExp(PH, "g"), ".")
      .replace(/\s+/g, " ")
      .replace(/[,:\s]+$/, "")
      .trim();

    // Strip any unclosed trailing parenthetical/bracket fragment
    const stripUnbalanced = (str) => {
      let t = str.trim();
      // Remove unmatched trailing open "(" or "["
      let pDepth = 0, bDepth = 0, firstUnclosedP = -1, firstUnclosedB = -1;
      for (let i = 0; i < t.length; i++) {
        if (t[i] === "(") { if (pDepth === 0) firstUnclosedP = i; pDepth++; }
        else if (t[i] === ")") { if (pDepth > 0) pDepth--; }
        else if (t[i] === "[") { if (bDepth === 0) firstUnclosedB = i; bDepth++; }
        else if (t[i] === "]") { if (bDepth > 0) bDepth--; }
      }
      if (pDepth > 0 && firstUnclosedP >= 0) {
        const before = t.slice(0, firstUnclosedP).trim();
        t = before.length >= 6 ? before : t.replace(/[()]/g, "").trim();
      }
      if (bDepth > 0 && firstUnclosedB >= 0) {
        const before = t.slice(0, firstUnclosedB).trim();
        t = before.length >= 6 ? before : t.replace(/[\[\]]/g, "").trim();
      }
      // Remove any stray unmatched closing ")" or "]"
      let openP = (t.match(/\(/g) || []).length;
      let closeP = (t.match(/\)/g) || []).length;
      if (closeP > openP) {
        while (closeP > openP && t.endsWith(")")) { t = t.slice(0, -1).trim(); closeP--; }
        if (closeP !== openP) t = t.replace(/[()]/g, "").trim();
      }
      let openB = (t.match(/\[/g) || []).length;
      let closeB = (t.match(/\]/g) || []).length;
      if (closeB > openB) {
        while (closeB > openB && t.endsWith("]")) { t = t.slice(0, -1).trim(); closeB--; }
        if (closeB !== openB) t = t.replace(/[\[\]]/g, "").trim();
      }
      return t.replace(/^[)\].,;:\s]+/, "").replace(/[,;:\s]+$/, "").trim();
    };

    out = stripUnbalanced(out);
    if (!out) return "";

    // If still very long (> 135 chars), first drop optional parenthetical asides cleanly, then trim at a clean clause boundary
    if (out.length > 135) {
      const noParen = out.replace(/\s*\([^)]{8,}\)/g, "").replace(/\s+/g, " ").trim();
      if (noParen.length >= 20 && noParen.length <= 135) {
        out = noParen;
      }
    }
    if (out.length > 135) {
      let cut = out.slice(0, 128);
      // Prefer cutting at last comma/colon after char 55, else last space
      const lastComma = cut.lastIndexOf(",");
      if (lastComma >= 55) {
        cut = cut.slice(0, lastComma);
      } else {
        const lastSpace = cut.lastIndexOf(" ");
        if (lastSpace >= 55) cut = cut.slice(0, lastSpace);
      }
      cut = stripUnbalanced(cut);
      // Peel off any dangling function words so we never end in "of…", "the…", "in…"
      while (DANGLING_TAIL_RE.test(cut) && cut.includes(" ")) {
        cut = cut.replace(/\s+\S+$/, "").replace(/[,;:\s]+$/, "").trim();
      }
      cut = stripUnbalanced(cut);
      out = cut ? cut + "…" : out.slice(0, 120).trim();
    }
    return out;
  }

  function glossNeedsRepair(g) {
    const t = String(g || "").trim();
    if (!t) return true;
    const openP = (t.match(/\(/g) || []).length;
    const closeP = (t.match(/\)/g) || []).length;
    const openB = (t.match(/\[/g) || []).length;
    const closeB = (t.match(/\]/g) || []).length;
    if (openP !== closeP || openB !== closeB) return true;
    if (/^[)\]]/.test(t)) return true;
    if (/…$/.test(t)) return true;
    if (/(?:^|\s)(?:s|k|lit|esp|usu|fig|var|cf|coll)$/.test(t) && !/d,\s*e,\s*and\s*s$/i.test(t)) return true;
    return false;
  }

  for (const e of dict.entries) {
    if (!Array.isArray(e.gl) || !e.gl.length) continue;
    if (!e.gl.some(glossNeedsRepair)) continue;
    const rebuilt = [];
    for (const sec of e.sec || []) {
      for (const g of sec.g || []) {
        for (const s of g.s || []) {
          if (!s.t) continue;
          const clean = balanceAndCleanGloss(s.t);
          if (clean && !rebuilt.includes(clean)) rebuilt.push(clean);
          if (rebuilt.length >= 4) break;
        }
        if (rebuilt.length >= 4) break;
      }
      if (rebuilt.length >= 4) break;
    }
    if (rebuilt.length) {
      e.gl = rebuilt;
    } else {
      e.gl = e.gl
        .map((g) => balanceAndCleanGloss(String(g).replace(/\b(said to|shouted at|for)\s+s$/i, "$1 someone")))
        .filter(Boolean);
    }
  }

  // 5. Fix the 2 supplemental final-acute headwords (w-sup-1841 padúng -> padung, w-sup-3006 padóng -> padong)
  //    and polish w-a-439 (álang) truncated "for the sake" -> "for the sake of" + w-ixya "hersed" typo
  for (const e of dict.entries) {
    if (e.id === "w-a-439") {
      e.gl = ["(not without l) for the sake of"];
    }
    if (e.id === "w-ixya") {
      for (const sec of e.sec || []) {
        for (const g of sec.g || []) {
          if (Array.isArray(g.vc)) {
            for (const row of g.vc) {
              if (typeof row[2] === "string" && row[2].includes("hersed")) {
                row[2] = row[2].replace(/\bcan be hersed\b/g, "can become his/hers").replace(/\bwas hersed\b/g, "became his/hers");
              }
            }
          }
        }
      }
    }
    if (e.id === "w-sup-1841") {
      e.hw = "padung";
      e.hwPlain = "padung";
      for (const sec of e.sec || []) {
        for (const g of sec.g || []) {
          for (const s of g.s || []) {
            for (const ex of s.ex || []) {
              if (ex.c) ex.c = ex.c.replace(/Padúng/g, "Padung").replace(/padúng/g, "padung");
            }
          }
        }
      }
    } else if (e.id === "w-sup-3006") {
      e.hw = "padong";
      e.hwPlain = "padong";
      for (const sec of e.sec || []) {
        for (const g of sec.g || []) {
          for (const s of g.s || []) {
            for (const ex of s.ex || []) {
              if (ex.c) ex.c = ex.c.replace(/Padóng/g, "Padong").replace(/padóng/g, "padong");
            }
          }
        }
      }
    }
  }

  // 6. Safety sweep: guarantee zero Tagalog translations remain on any vc row
  // (Per user instruction: only English translations are used in the verb conjugator.)
  for (const e of dict.entries) {
    for (const sec of e.sec || []) {
      for (const g of sec.g || []) {
        for (const row of g.vc || []) {
          if (row.length >= 4 && row[3]) row[3] = "";
        }
      }
    }
  }
}

function cleanWolffSensePreview(rawText) {
  let s = String(rawText || "").replace(/\s+/g, " ").trim();
  if (!s) return "";
  // Expand Wolff abbreviations cleanly so preview strings never truncate mid-abbreviation (e.g., "put s")
  s = s
    .replace(/\bs\.t\./g, "something")
    .replace(/\bs\.o\./g, "someone")
    .replace(/\bk\.o\./g, "kind of")
    .replace(/\b(v|n|a|adj|adv|part|pron|prep|conj|intj),\s*$/i, "")
    .replace(/,\s*(v|n|a)\.?$/i, " ($1.)")
    .replace(/[,;:\-–—]+$/g, "")
    .replace(/\.+$/g, "")
    .trim();
  if (s.length > 135) {
    // Cut at a clean sentence or clause boundary (never mid-word or on a dangling preposition/article)
    const slice = s.slice(0, 135);
    const sentBreak = Math.max(slice.lastIndexOf(". "), slice.lastIndexOf("; "), slice.lastIndexOf(": "));
    if (sentBreak >= 35) {
      s = slice.slice(0, sentBreak).trim();
    } else {
      const commaBreak = slice.lastIndexOf(", ");
      s = (commaBreak >= 40 ? slice.slice(0, commaBreak) : slice.replace(/\s+\S*$/, "")).trim();
    }
    s = s.replace(/[,;:\-–—]+$/g, "").trim();
  }
  // Remove dangling trailing articles/prepositions/conjunctions only if they ended up orphaned after shortening
  s = s.replace(/\s+(?:a|an|the|of|to|in|on|at|for|with|by|from|or|and|as|into|onto|similar to)$/i, "").trim();
  s = s.replace(/[,;:\-–—]+$/g, "").trim();
  return s;
}

function buildCleanWolffGl(entry, src) {
  const out = [];
  const seen = new Set();
  const push = (raw) => {
    const c = cleanWolffSensePreview(raw);
    if (!c || c.length < 2) return;
    const key = c.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(c);
  };
  const secs = (src && Array.isArray(src.sec) && src.sec.length ? src.sec : entry.sec) || [];
  for (const sec of secs) {
    for (const g of sec.g || []) {
      for (const s of g.s || []) {
        if (s.t) push(s.t);
        if (out.length >= 4) return out;
      }
    }
  }
  if (!out.length && entry.xr) {
    const xrTxt = typeof entry.xr === "string" ? entry.xr : (entry.xr.t || (entry.xr.a ? `= ${entry.xr.a}` : ""));
    if (xrTxt) push(xrTxt);
  }
  if (!out.length && Array.isArray(entry.gl)) {
    for (const g of entry.gl) {
      push(g);
      if (out.length >= 4) break;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Main Build Execution
// ---------------------------------------------------------------------------
const dryRun = process.argv.includes("--dry-run");
const dict = JSON.parse(zlib.gunzipSync(fs.readFileSync(DICT_PATH)).toString("utf8"));
const parsedArr = JSON.parse(fs.readFileSync(PARSED_PATH, "utf8"));
const genObj = JSON.parse(fs.readFileSync(GENERATED_PATH, "utf8"));
const lex = loadVocabLexicon();

const sourceById = new Map();
for (const e of parsedArr) sourceById.set(e.id, e);
for (const e of Object.values(genObj)) sourceById.set(e.id, e);

const corpusMap = new Map();
if (fs.existsSync(WORDFORMS_PATH)) {
  const wf = JSON.parse(fs.readFileSync(WORDFORMS_PATH, "utf8"));
  for (const [plainKey, variants] of Object.entries(wf)) {
    if (variants && typeof variants === "object" && !Array.isArray(variants)) {
      let bestForm = null;
      let bestCount = -1;
      for (const [form, count] of Object.entries(variants)) {
        if (count > bestCount) {
          bestCount = count;
          bestForm = form;
        }
      }
      if (bestForm) corpusMap.set(foldPlain(plainKey), bestForm.toLowerCase());
    }
  }
}

let syncedGlossEntries = 0;
let entriesWithGroupVc = 0;
let verbGroupsWithVc = 0;
let totalCodesProcessed = 0;
let skippedCrossRefCodes = 0;
let skippedInvalidDerived = 0;
let skippedSupplementalVc = 0;
let splitIdiomVerbGroups = 0;
let totalRows = 0;
let rowsWithEn = 0;
let rowsWithTl = 0;

for (const e of dict.entries) {
  const src = sourceById.get(e.id);
  delete e.vc;

  // Never synthesize/double-affix conjugations onto supplemental card entries (w-sup-*),
  // which lack authentic Wolff [A; b/c] codes and are frequently already-inflected forms.
  if (e.sup) {
    for (const sec of e.sec || []) {
      delete sec.vc;
      for (const g of sec.g || []) {
        if (g.vc) skippedSupplementalVc++;
        delete g.vc;
        delete g.c;
        delete g.i;
      }
    }
    continue;
  }

  // Rebuild clean non-truncated gl preview array directly from full Wolff sense text
  const cleanGl = buildCleanWolffGl(e, src);
  if (cleanGl.length) {
    e.gl = cleanGl;
    syncedGlossEntries++;
  }

  if (e.id === "w-l-257") continue; // Handled cleanly by enrichStandardCebuanoEntries

  const entryExMap = buildEntryExMap(e);
  const fallbackGloss = (e.gl && e.gl[0]) || e.sec?.[0]?.g?.[0]?.s?.[0]?.t || "";
  let entryHasAnyVc = false;

  for (let sIdx = 0; sIdx < (e.sec || []).length; sIdx++) {
    const sec = e.sec[sIdx];
    const srcSec = src && src.sec && e.sec.length === src.sec.length ? src.sec[sIdx] : null;
    delete sec.vc;

    // Make repeated runs 100% idempotent by rebuilding sec.g cleanly from srcSec.g when available
    if (srcSec && Array.isArray(srcSec.g)) {
      sec.g = srcSec.g.map((sg) => {
        const clone = {};
        if (sg.p) clone.p = sg.p;
        clone.s = (sg.s || []).map((ss) => {
          const sc = { n: ss.n || "", t: ss.t || "" };
          if (ss.ex && ss.ex.length) sc.ex = ss.ex;
          return sc;
        });
        return clone;
      });
    }

    const { stem, isRootLevel, mode } = classifySectionStem(e.hw, sec.h, srcSec && srcSec.h);
    if (mode === "skip") {
      skippedInvalidDerived++;
      for (const g of sec.g || []) {
        delete g.vc;
        delete g.c;
        delete g.i;
        for (const s of g.s || []) {
          delete s.c;
          delete s.i;
        }
      }
      continue;
    }

    const secFallbackGloss = sec.g?.[0]?.s?.[0]?.t || fallbackGloss;
    const newGroups = [];

    for (let gIdx = 0; gIdx < (sec.g || []).length; gIdx++) {
      const g = sec.g[gIdx];
      const srcG = srcSec && srcSec.g ? srcSec.g[gIdx] : null;
      delete g.vc;
      delete g.c;
      delete g.i;
      for (const s of g.s || []) {
        delete s.c;
        delete s.i;
      }

      // Skip explicitly non-verb POS groups (Noun, Adjective, Adverb, Particle, etc.)
      if (g.p && !/^v\b/i.test(String(g.p).trim())) {
        newGroups.push(g);
        continue;
      }

      // Handle mixed idiom + numbered verb-sense groups (like kítà sec[1]: idiom "see stars" + 1b..3 verb senses!)
      const hasMixedIdiomAndVerbs =
        !g.p &&
        Array.isArray(g.s) &&
        g.s.length >= 2 &&
        !g.s[0].n &&
        !(srcG && srcG.i) &&
        !(srcG && srcG.s && srcG.s[0] && srcG.s[0].i) &&
        Boolean(srcG && srcG.s && srcG.s.slice(1).some((x) => x && x.i && !isCrossRefSense(x.t)));

      if (hasMixedIdiomAndVerbs) {
        const idiomGroup = { s: [g.s[0]] };
        const verbSenses = g.s.slice(1);
        const verbSrcSenses = (srcG && srcG.s) ? srcG.s.slice(1) : [];
        const verbGroup = { p: "v", s: verbSenses };

        const grpItems = [];
        for (let i = 0; i < verbSenses.length; i++) {
          const s = verbSenses[i];
          const srcS = verbSrcSenses[i];
          if (srcS && srcS.i) {
            if (isCrossRefSense(s.t)) {
              skippedCrossRefCodes++;
              continue;
            }
            const items = extractCodeItems(srcS.i, stem, mode, s.t, s.n || "", entryExMap, corpusMap, lex.vocabFormSet);
            if (items.length) {
              totalCodesProcessed++;
              grpItems.push(...items);
            }
          }
        }
        if (grpItems.length) {
          const consolidated = consolidateGroupItems(grpItems, stem, e.hw, isRootLevel, verbSenses[0]?.t || secFallbackGloss, lex);
          if (consolidated) {
            verbGroup.vc = consolidated;
            verbGroupsWithVc++;
            entryHasAnyVc = true;
            for (const row of consolidated) {
              totalRows++;
              if (row[2]) rowsWithEn++;
              if (row[3]) rowsWithTl++;
            }
          }
        }
        newGroups.push(idiomGroup, verbGroup);
        splitIdiomVerbGroups++;
        continue;
      }

      // Standard verb group (g.p === "v" or unmarked group with verb affix codes)
      const grpItems = [];
      const firstRealSense = (g.s || []).find((x) => !isCrossRefSense(x.t));
      const grpSenseText = firstRealSense ? firstRealSense.t : "";

      if (srcG && srcG.i) {
        if (!firstRealSense) {
          skippedCrossRefCodes++;
        } else {
          const items = extractCodeItems(srcG.i, stem, mode, grpSenseText, firstRealSense.n || "", entryExMap, corpusMap, lex.vocabFormSet);
          if (items.length) {
            totalCodesProcessed++;
            grpItems.push(...items);
          }
        }
      }

      for (let snIdx = 0; snIdx < (g.s || []).length; snIdx++) {
        const s = g.s[snIdx];
        const srcS = srcG && srcG.s ? srcG.s[snIdx] : null;
        if (srcS && srcS.i) {
          if (isCrossRefSense(s.t)) {
            skippedCrossRefCodes++;
            continue;
          }
          const items = extractCodeItems(srcS.i, stem, mode, s.t || grpSenseText, s.n || "", entryExMap, corpusMap, lex.vocabFormSet);
          if (items.length) {
            totalCodesProcessed++;
            grpItems.push(...items);
          }
        }
      }

      if (grpItems.length) {
        const consolidated = consolidateGroupItems(grpItems, stem, e.hw, isRootLevel, grpSenseText || secFallbackGloss, lex);
        if (consolidated) {
          if (!g.p) g.p = "v";
          g.vc = consolidated;
          verbGroupsWithVc++;
          entryHasAnyVc = true;
          for (const row of consolidated) {
            totalRows++;
            if (row[2]) rowsWithEn++;
            if (row[3]) rowsWithTl++;
          }
        }
      }

      newGroups.push(g);
    }

    sec.g = newGroups;
  }

  if (entryHasAnyVc) entriesWithGroupVc++;
}

enrichStandardCebuanoEntries(dict);
dict.conjRoles = CONJ_ROLES;

// ---------------------------------------------------------------------------
// Comprehensive Post-Build Audit & Diagnostics
// ---------------------------------------------------------------------------
let residualRootVc = 0;
let residualSecVc = 0;
let asymmetricMupaNagpa = 0;
let brokenEnCount = 0;
let illegalTlCount = 0;
let truncGlossCount = 0;
const brokenEnSamples = [];
const illegalTlSamples = [];

for (const e of dict.entries) {
  if (e.vc) residualRootVc++;
  for (const g of e.gl || []) {
    if (/(?:^|\s)(?:s|k|lit|esp|usu|fig|e|i|var|cf|coll)$/.test(String(g).trim())) truncGlossCount++;
  }
  for (const sec of e.sec || []) {
    if (sec.vc) residualSecVc++;
    for (const g of sec.g || []) {
      for (const row of g.vc || []) {
        const [f, , en, tl] = row;
        if (/^mupa\S*\s*·\s*nagpa/i.test(f)) asymmetricMupaNagpa++;
        if (!isCleanEnglishGloss(en)) {
          brokenEnCount++;
          if (brokenEnSamples.length < 15) brokenEnSamples.push(`${e.hw}: ${f} -> ${en}`);
        }
        if (tl && !isValidTagalogGloss(tl)) {
          illegalTlCount++;
          if (illegalTlSamples.length < 15) illegalTlSamples.push(`${e.hw}: ${f} -> ${tl}`);
        }
      }
    }
  }
}

console.log({
  dryRun,
  syncedGlossEntries,
  totalCodesProcessed,
  skippedCrossRefCodes,
  skippedInvalidDerived,
  splitIdiomVerbGroups,
  entriesWithGroupVc,
  verbGroupsWithVc,
  totalRows,
  rowsWithEn,
  rowsWithTl,
  tlVerifiedPct: totalRows ? ((rowsWithTl / totalRows) * 100).toFixed(1) + "%" : "0%",
  residualRootVc,
  residualSecVc,
  asymmetricMupaNagpa,
  brokenEnCount,
  illegalTlCount,
  truncGlossCount,
});
if (brokenEnSamples.length) console.log("Broken EN samples:", brokenEnSamples);
if (illegalTlSamples.length) console.log("Illegal TL samples:", illegalTlSamples);

// Spot-check ALL report-cited & core Cebuano verbs!
for (const target of [
  "palit", "túlug", "kítà", "lútu", "lútù", "kúhà", "abtik", "*ala", "lakaw",
  "káun", "bása", "basà", "hátag", "inum", "báyad", "abli", "sulud", "hadluk", "abut"
]) {
  const e = dict.entries.find((x) => x.hw === target);
  if (!e) continue;
  console.log(`\n=== ${e.hw} (${e.id}) gl=${JSON.stringify(e.gl?.slice(0, 3))} ===`);
  let foundAny = false;
  for (const sec of e.sec || []) {
    for (const g of sec.g || []) {
      if (!g.vc || !g.vc.length) continue;
      foundAny = true;
      console.log(`  [${sec.h || "(root)"} | ${g.p}] (${(g.s || []).map((x) => `${x.n ? x.n + " " : ""}${(x.t || "").slice(0, 30)}`).slice(0, 2).join("; ")}):`);
      for (const row of g.vc) {
        const [f, , en, tl, sn] = row;
        console.log(`    ${(sn ? `[${sn}] ` : "").padEnd(6)}${f.padEnd(28)} | EN: ${en}  |  TL: ${tl || "—"}`);
      }
    }
  }
  if (!foundAny) console.log("  (no verb conjugations — clean!)");
}

if (!dryRun) {
  const gz = zlib.gzipSync(Buffer.from(JSON.stringify(dict), "utf8"), { level: 9 });
  fs.writeFileSync(DICT_PATH, gz);
  console.log(`\nWrote ${DICT_PATH} (${(gz.length / 1024 / 1024).toFixed(2)} MB gzipped).`);
}
