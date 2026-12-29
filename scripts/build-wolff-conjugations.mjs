import fs from "fs";
import path from "path";
import zlib from "zlib";
import { EN_IRREGULAR, TL_VERB_IRREG, EN_TO_TL_ROOT } from "./data/en-tl-verb-lexicon.mjs";
import { PART1_TL } from "./data/rooted-tagalog-part1.mjs";
import { PART2_TL } from "./data/rooted-tagalog-part2.mjs";
import { SINGLE_TL } from "./data/rooted-tagalog-single.mjs";

const ROOT = process.cwd();
const DICT_PATH = path.join(ROOT, "public", "wolff-dict.bin");
const HTML_PATH = path.join(ROOT, "public", "index.html");
const PARSED_PATH = path.join(ROOT, "scripts", "data", "wolff-parsed.json");
const GENERATED_PATH = path.join(ROOT, "scripts", "data", "wolff-generated-entries.json");
const WORDFORMS_PATH = path.join(ROOT, "scripts", "data", "wolff-wordforms.json");

const VOWEL_RE = /[aiueoáíúéóàìùèòǎǐǔěǒāīūēō]/i;
const ACUTE_MAP = { a: "á", i: "í", u: "ú", e: "é", o: "ó", A: "Á", I: "Í", U: "Ú", E: "É", O: "Ó" };

// Kept in dict.conjRoles for sentence-gloss.js grammatical pills (NOT shown in the dictionary conjugation box)
const CONJ_ROLES = [
  /* 0  */ "Simple action (will / did) — subject performs a single, straightforward action",
  /* 1  */ "Ongoing or deliberate (will / is doing) — subject does this continuously, habitually, or on purpose",
  /* 2  */ "Ability or accidental (can / happened to) — subject is able to do this, manages to, or does it unintentionally",
  /* 3  */ "Repeated or thorough action (will / did) — subject does this repeatedly, thoroughly, or toward multiple targets",
  /* 4  */ "Causative (make or let someone do) — subject causes, asks, or allows someone else to do this",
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
];

// ---------------------------------------------------------------------------
// Phonology & Morphology Helpers (Cebuano)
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

// Classify a derived sub-section stem to determine how real Cebuano conjugates it!
// Returns:
//   "root"    -> normal root conjugation
//   "p_base"  -> Wolff p- citation base (paN-, panag-, paniN-, pakig-, paki-) -> active uses m-/n- replacement!
//   "pa_caus" -> pa- / paha- / pahi- / paka- causative base -> takes mupa-/magpa-/makapa-/pa-...-un/an/ipa-
//   "skip"    -> already inflected or non-verbal derived heading (pag-, ma-, na-, ig-, in-, -un, -an, clitics)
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
    return { stem: rootStem, isRootLevel: true, mode: "root" };
  }
  if (CLITIC_SKIP.has(fPlain) || fPlain.length < 3) {
    return { stem: firstHead, isRootLevel: false, mode: "skip" };
  }

  const rawH = String(rawSrcHeading || "").trim();

  // Check raw Wolff affix notation first (ultra reliable!)
  if (/^(paN|panag|paniN|pakig|paki|pahiN)/i.test(rawH)) {
    // Reject if already ends in -an / -un nominal/adj suffix (e.g. pangamahan)
    if (/(an|han|un|hun)$/i.test(fPlain) && !/(an|un)$/i.test(rPlain)) {
      return { stem: firstHead, isRootLevel: false, mode: "skip" };
    }
    return { stem: firstHead, isRootLevel: false, mode: "p_base" };
  }
  if (/^(pag-|gi-|gipa-|ma-|na-|mu-|mi-|ni-|mag-|nag-|maka-|naka-|makig-|nakig-|ig-|in-|ka-|-in-|-un|-an|tig-|tag-|taga-)/i.test(rawH)) {
    return { stem: firstHead, isRootLevel: false, mode: "skip" };
  }

  // Fallback check on expanded derived heading itself
  if (/^(pang|pam|panag|paning|panim|panin|pakig|paki)/i.test(fPlain) && !fPlain.startsWith(rPlain)) {
    if (/(an|han|un|hun)$/i.test(fPlain) && !/(an|un)$/i.test(rPlain)) {
      return { stem: firstHead, isRootLevel: false, mode: "skip" };
    }
    return { stem: firstHead, isRootLevel: false, mode: "p_base" };
  }
  if (/^(pag-|gipa|gi|ma|na|mu|mi|mag|nag|maka|naka|ig-|in)/i.test(fPlain) && !fPlain.startsWith(rPlain.slice(0, 3))) {
    // Allow genuine pa- / paha- / pahi- / paka- / hiN- stems, skip already-inflected stems
    return { stem: firstHead, isRootLevel: false, mode: "skip" };
  }
  if ((/(anan|unun|hanan|hunon)$/i.test(fPlain) || ((fPlain.endsWith("un") || fPlain.endsWith("an")) && !rPlain.endsWith("un") && !rPlain.endsWith("an"))) && fPlain.length > rPlain.length + 1) {
    // Derived -un / -an / -anan adjective or locative noun (anayun, sudlunun, kan-anan, pangamahan)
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
  // Hyphenate i- before i-initial stems (e.g. i-inum) to prevent awkward double-i unless oracle overrides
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
    // Intervocalic d -> r before vowel-initial suffixes -un / -an in spoken & written Cebuano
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
  // Real Cebuano: p- citation bases (paN-, panag-, paniN-, pakig-, paki-) replace initial p with m-/n-
  if (mode === "p_base" && /^p/i.test(stem)) {
    const s = shiftRight ? stripAcuteAndCaron(stem) : stem;
    if (pref === "mu" || pref === "mag") {
      return lookupOracle("m" + s.slice(1), stem, "", "", entryExMap, corpusMap);
    }
    if (pref === "mi" || pref === "nag") {
      return lookupOracle("n" + s.slice(1), stem, "", "", entryExMap, corpusMap);
    }
  }
  return lookupOracle(applyPrefix(pref, stem, shiftRight), stem, pref, "", entryExMap, corpusMap);
}

function makeSuffForm(pref, stem, suffix, shiftRight, entryExMap, corpusMap) {
  if (stem.includes(" ")) return null; // Never attach Cebuano suffixes to multi-word loan phrases
  const base = pref ? applyPrefix(pref, stem, shiftRight) : stem;
  return lookupOracle(applyCebSuffix(base, suffix, shiftRight), stem, pref, suffix, entryExMap, corpusMap);
}

// Consistent paradigm syncope: if either form in a suffix pair (e.g. sudlan / gisudlan, laktan / gilaktan,
// bayran / gibayran, masudlan / nasudlan) resolves to a syncopated stem, share that exact stem across BOTH!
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

  // If one syncopated (shorter by >= 1 letter), propagate the shorter attested syncopated base to the partner!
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

// Strict spoken/written Cebuano morphological existence check
function isValidCebuanoForm(form, stem) {
  if (!form || typeof form !== "string") return false;
  const f = form.trim();
  if (f.length < 3) return false;
  if (f.includes("--") || f.startsWith("-") || f.endsWith("-")) return false;
  // Reject spaces combined with suffixation
  if (f.includes(" ") && /(un|an)$/i.test(foldPlain(f))) return false;
  const fp = foldPlain(f);
  const sp = foldPlain(stem);
  // Reject impossible stacked inflectional prefixes (e.g. mupag-, nagmag-, gigi-, mumal-, iig-, iin-)
  if (/^(mu|mi|mag|nag|maka|naka|gi)(mu|mi|mag|nag|maka|naka|gi|pag)/i.test(fp)) return false;
  if (/^(mupang|mipang|mupanag|mipanag|mupaning|mipaning|mupakig|mipakig|mupaki|mipaki)/i.test(fp)) return false;
  if (/^(iig|iin)/i.test(fp) && !sp.startsWith("ig") && !sp.startsWith("in")) return false;
  if (/^(iig-|iin)/i.test(fp)) return false;
  // Reject triple identical vowel
  if (/([aiu])\1\1/.test(fp)) return false;
  return true;
}

// ---------------------------------------------------------------------------
// Wolff Verb Class Parser (Section 7.1 & 7.2) with Sense Tracking
// ---------------------------------------------------------------------------
function extractCodeItems(rawCode, stem, mode, senseText, entryExMap, corpusMap, vocabFormSet) {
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
  const push = (roleId, forms) => {
    const cleanForms = [...new Set(forms.filter((f) => isValidCebuanoForm(f, stem)))];
    if (cleanForms.length) items.push({ roleId, forms: cleanForms, senseText: senseText || "" });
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
          // p_base lacking mu- still takes m-/n-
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
      if (hasBareP && mode === "root") {
        push(4, [makePrefForm("mupa", stem, false, entryExMap, corpusMap), makePrefForm("nagpa", stem, false, entryExMap, corpusMap)]);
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
        push(8, [makePrefForm("mag", stem, sr, entryExMap, corpusMap), makePrefForm("nag", stem, sr, entryExMap, corpusMap)]);
      }
      if (hasMakig) {
        push(9, [makePrefForm("makig", stem, false, entryExMap, corpusMap), makePrefForm("nakig", stem, false, entryExMap, corpusMap)]);
      }
      if (hasMagka) {
        push(7, [makePrefForm("magka", stem, false, entryExMap, corpusMap), makePrefForm("nagka", stem, false, entryExMap, corpusMap)]);
      }
      if (!hasMag && !hasMakig && !hasMagka) {
        push(7, [makePrefForm("magka", stem, false, entryExMap, corpusMap), makePrefForm("nagka", stem, false, entryExMap, corpusMap)]);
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
        // Wolff Sec 7.21: Class a verbs also occur with local -an! Include whenever attested in Wolff or vocab
        // so primary senses (like inum -> inuman, lútù -> lutúan, sulud -> sudlan) claim their local passive cleanly!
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

      // Wolff Sec 7.221: Class b verbs (unless b(1)) also occur with instrumental/conveyance i- (e.g. báyad -> ibáyad · gibáyad)!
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
        // Wolff Sec 7.23: Class c verbs (unless c6) also take local -an (e.g. hátag -> hatágan · gihatágan)!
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
// English Sense Extraction & Conjugation Engine
// ---------------------------------------------------------------------------
const BAD_START_WORDS = new Set([
  "when", "if", "where", "while", "after", "before", "until", "unless", "because", "although",
  "with", "without", "in", "on", "at", "by", "from", "for", "of", "about", "as", "into", "onto",
  "the", "this", "that", "these", "those", "which", "who", "whom", "whose", "what", "how", "why",
  "not", "no", "never", "only", "just", "also", "very", "too", "so", "than", "then", "there", "here"
]);

const DANGLING_END_WORDS = new Set([
  "a", "an", "the", "of", "in", "on", "at", "to", "for", "with", "by", "from", "into", "onto",
  "between", "among", "through", "over", "under", "about", "as", "and", "or", "but", "that",
  "this", "his", "her", "its", "their", "one's", "ones", "some", "any", "such", "so"
]);

function cleanSenseToVerbPhrase(rawSense) {
  let s = String(rawSense || "").trim();
  if (!s) return "";
  // Expand Wolff abbreviations
  s = s
    .replace(/(^|[^\w])s\.o\.(?=$|[\s,.;:!?)])/g, "$1someone")
    .replace(/(^|[^\w])s\.t\.(?=$|[\s,.;:!?)])/g, "$1something")
    .replace(/(^|[^\w])s\.w\.(?=$|[\s,.;:!?)])/g, "$1somewhere")
    .replace(/(^|[^\w])k\.o\.(?=$|[\s,.;:!?)])/g, "$1kind of")
    .replace(/(^|[^\w])esp\.(?=$|[\s,.;:!?)])/g, "$1especially")
    .replace(/\([^)]*\)/g, " ")
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // Strip leading sense numbers (e.g. "1 live together", "2a walk") & labels ("in weaving:", "fig.:")
  s = s.replace(/^\d+[a-z]?\s+/i, "");
  s = s.replace(/^(?:in\s+[a-z\s]{2,20}|of\s+[a-z\s]{2,20}|fig\.?|slang|colloq\.?|humorous|lit\.?|naut\.?|arch\.?|rare):\s*/i, "");
  s = s.replace(/^\d+[a-z]?\s+/i, "");

  // Handle Wolff's "for [subject] to [verb...]" pattern -> extract "[verb...]"
  const forToM = s.match(/^for\s+[^,.;]{2,45}?\s+to\s+(.+)$/i);
  if (forToM) s = forToM[1].trim();

  // Strip leading "to "
  s = s.replace(/^to\s+/i, "");

  // Take first clause before ; or : or .
  s = s.split(/[;:.]/)[0].trim();

  // Handle "be, become X" -> "be X"
  s = s.replace(/^be,\s*become\s+/i, "be ");
  s = s.replace(/^become,\s*make\s+/i, "become ");

  // Keep first comma-separated alternative
  const commaParts = s.split(/,\s*/);
  if (commaParts.length > 1) {
    s = commaParts[0].trim();
  }

  // Remove generic object placeholders WITHOUT erasing the complement that follows (so "make someone happy" -> "make happy"!)
  s = s
    .replace(/\b(?:someone|something|somewhere)\s+or\s+(?:someone|something|somewhere)\b/gi, "")
    .replace(/\b(?:someone|something|somewhere|one's|oneself)\b/gi, "")
    .replace(/\s+/g, " ")
    .replace(/[.,;:]+$/, "")
    .trim();

  // Strip Cebuano words with diacritics (e.g. "dílì") that sometimes appear in Wolff English glosses
  const rawWords = s.split(/\s+/).filter(Boolean);
  let words = [];
  for (const w of rawWords) {
    if (/[àáìíùúâîûÀÁÌÍÙÚ]/.test(w)) break;
    words.push(w);
  }
  if (!words.length || BAD_START_WORDS.has(words[0].toLowerCase()) || /^\d/.test(words[0])) {
    return "";
  }

  // Keep up to 3-4 words cleanly, trimming any dangling trailing prepositions/articles/conjunctions
  if (words.length > 4) {
    words = words.slice(0, 4);
  }
  while (words.length > 1 && DANGLING_END_WORDS.has(words[words.length - 1].toLowerCase())) {
    words.pop();
  }
  return words.join(" ").toLowerCase();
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

// Check if phrase starts with an adjective/noun rather than a verb (e.g. "happy", "red", "doctor")
const LIKELY_NON_VERB_START = new Set([
  "happy", "glad", "sad", "angry", "afraid", "scared", "ashamed", "shy", "tired", "hungry", "thirsty",
  "full", "sick", "weak", "strong", "big", "large", "small", "tiny", "long", "short", "tall", "high",
  "low", "wide", "narrow", "deep", "shallow", "thick", "thin", "heavy", "light", "hard", "soft",
  "hot", "warm", "cold", "cool", "wet", "sweet", "salty", "sour", "bitter", "spicy", "good", "bad",
  "beautiful", "pretty", "ugly", "dirty", "old", "young", "new", "fat", "rich", "poor", "difficult",
  "easy", "fast", "quick", "slow", "red", "white", "black", "yellow", "blue", "green", "dark", "bright",
  "quiet", "noisy", "loud", "early", "late", "near", "far", "many", "plentiful", "few", "straight",
  "crooked", "smooth", "rough", "sharp", "dull", "familiar", "aware", "alive", "dead", "ready", "busy",
  "dizzy", "drunk", "sleepy", "awake", "free", "safe", "sure", "true", "false", "wrong", "right",
  "a", "an", "the", "one", "some"
]);

function normalizeVerbBase(phrase) {
  if (!phrase) return { head: "do", rest: "", isAdj: false, isBe: false };
  const parts = phrase.split(/\s+/).filter(Boolean);
  if (!parts.length) return { head: "do", rest: "", isAdj: false, isBe: false };
  const first = parts[0].toLowerCase();
  if (first === "be" || first === "become" || first === "get") {
    return { head: first, rest: parts.slice(1).join(" "), isAdj: parts.length > 1, isBe: true };
  }
  if (LIKELY_NON_VERB_START.has(first)) {
    return { head: "be", rest: phrase, isAdj: true, isBe: true };
  }
  return { head: first, rest: parts.slice(1).join(" "), isAdj: false, isBe: false };
}

function buildEnglishForRow(phrase, roleId, forms) {
  const { head, rest, isAdj, isBe } = normalizeVerbBase(phrase);
  const join = (h, r) => (r ? `${h} ${r}` : h);
  const baseP = join(head, rest);
  const pastP = join(inflectEnWord(head, "past"), rest);
  const ppP = join(inflectEnWord(head, "pp"), rest);
  const ingP = join(inflectEnWord(head, "ing"), rest);

  // Clean passive phrase: avoid "be been happy" -> "be made happy"
  const passiveBase = isBe ? (rest ? `be made ${rest}` : "be done") : `be ${ppP}`;
  const passivePast = isBe ? (rest ? `was made ${rest}` : "was done") : `was ${ppP}`;

  const singleForm = forms.length === 1;

  switch (roleId) {
    case 0: // mu- · mi-
      if (isAdj && head === "be") {
        return singleForm ? `will become ${rest}` : `will become ${rest} · became ${rest}`;
      }
      return singleForm ? `will ${baseP}` : `will ${baseP} · ${pastP}`;
    case 1: // mag- · nag-
      if (isAdj && head === "be") {
        return singleForm ? `will be ${rest}` : `will be ${rest} · is/was ${rest}`;
      }
      return singleForm ? `will ${baseP}` : `will ${baseP} · is/was ${ingP}`;
    case 23: // mag-/nag- ongoing or mutual
      return singleForm ? `will ${baseP} (together)` : `will ${baseP} · is/was ${ingP}`;
    case 2: // maka- · naka-
      return singleForm ? `can ${baseP}` : `can ${baseP} · managed to ${baseP}`;
    case 3: // maN- · naN-
      return singleForm ? `will ${baseP} (often/many)` : `will ${baseP} · ${pastP} (often/many)`;
    case 4: // mupa- · nagpa-
      if (head === "make" || head === "cause" || head === "let") {
        return singleForm ? `will ${baseP}` : `will ${baseP} · ${pastP}`;
      }
      return singleForm ? `will have ${ppP}` : `will make ${baseP} · made ${baseP}`;
    case 5: // makapa- · nakapa-
      if (head === "make" || head === "cause" || head === "let") {
        return singleForm ? `can ${baseP}` : `can ${baseP} · managed to ${baseP}`;
      }
      return singleForm ? `can make ${baseP}` : `can make ${baseP} · made ${baseP}`;
    case 6: // ma- · na- (state)
      if (isBe) {
        return singleForm ? `will be ${rest}` : `will be ${rest} · became ${rest}`;
      }
      return singleForm ? `will become ${ppP}` : `will become ${ppP} · became ${ppP}`;
    case 26: // ma- · na- (state or possible target)
      if (isBe) {
        return singleForm ? `will be ${rest}` : `will be ${rest} · became ${rest}`;
      }
      return singleForm ? `can ${passiveBase}` : `can ${passiveBase} · ${passivePast}`;
    case 7: // magka- · nagka-
      if (isBe) {
        return singleForm ? `will get ${rest}` : `will get ${rest} · got ${rest}`;
      }
      return singleForm ? `will get ${ppP}` : `will get ${ppP} · got ${ppP}`;
    case 8: // mag- · nag- mutual
      return singleForm ? `will ${baseP} together` : `will ${baseP} together · ${pastP} together`;
    case 9: // makig- · nakig-
      return singleForm ? `will ${baseP} with someone` : `will ${baseP} with someone · ${pastP} with someone`;
    case 10: // -un · gi- (direct target)
    case 11: // -un · gi- (directly affected)
      return singleForm ? `will ${passiveBase}` : `will ${passiveBase} · ${passivePast}`;
    case 12: // ma- · na- (potential target)
      return singleForm ? `can ${passiveBase}` : `can ${passiveBase} · ${passivePast}`;
    case 13: // -an · gi-...-an (place / recipient)
    case 24:
    case 25:
    case 18:
      return singleForm ? `will ${passiveBase} at/for` : `will ${passiveBase} at/for · ${passivePast} at/for`;
    case 14: // ma-...-an · na-...-an
      return singleForm ? `can ${passiveBase} at/to` : `can ${passiveBase} at/to · ${passivePast} at/to`;
    case 15: // hi-...-an · nahi-...-an
      return singleForm ? `happened to ${passiveBase}` : `happened to ${passiveBase} · was unexpectedly ${ppP}`;
    case 16: // reason
      return singleForm ? `will ${passiveBase} for` : `will ${baseP} because of · ${pastP} because of`;
    case 17: // affected person
      return singleForm ? `will be affected by ${ingP}` : `will be caught/affected · was caught/affected`;
    case 19: // i- · gi- (conveyance / instrument)
      return singleForm ? `will ${passiveBase}` : `will ${passiveBase} · ${passivePast}`;
    case 20: // ig- · gi- (instrument)
      return singleForm ? `will be used to ${baseP}` : `will be used to ${baseP} · was used to ${baseP}`;
    case 21: // ika- · gika- (potential conveyance)
      return singleForm ? `can ${passiveBase}` : `can ${passiveBase} · was able to ${passiveBase}`;
    case 22: // ika- · gika- (cause of state)
      if (isBe && rest) {
        return singleForm ? `will be ${rest} about` : `will be ${rest} about · was ${rest} about`;
      }
      return singleForm ? `will cause to ${baseP}` : `will cause to ${baseP} · caused to ${baseP}`;
    default:
      return singleForm ? `will ${baseP}` : `will ${baseP} · ${pastP}`;
  }
}

// ---------------------------------------------------------------------------
// Tagalog Morphological Verb Conjugator
// ---------------------------------------------------------------------------
function tlFirstSyllableRedup(root) {
  const r = String(root || "").toLowerCase().trim();
  if (!r) return "";
  // Handle ng- digraph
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
  if (/^[lrwy]/.test(r)) return "ni" + r; // Tagalog l/r/w/y -> ni- (nilakad, niluto, niyakap)
  if (r.startsWith("ng")) return "ngin" + r.slice(2);
  const m = r.match(/^([bcdfghjklmnpqrstvwxyz]+)(.+)$/);
  if (!m) return "in" + r;
  return m[1] + "in" + m[2];
}

function tlApplySuffix(root, suf) {
  let r = String(root || "").toLowerCase().trim();
  if (!r) return "";
  // Final o -> u before suffix (luto -> lutuin, tulog -> tulugan)
  if (r.endsWith("o")) {
    return r.slice(0, -1) + "u" + suf;
  }
  if (/([^o])o([bcdfghjklmnpqrstvwxyz]{1,2})$/.test(r)) {
    r = r.replace(/([^o])o([bcdfghjklmnpqrstvwxyz]{1,2})$/, "$1u$2");
  }
  // Intervocalic d -> r (bayad -> bayaran, lakad -> lakarin)
  if (/[aeiou]d$/.test(r)) {
    r = r.slice(0, -1) + "r";
  }
  // Final vowel a/e/i/u -> usually -hin / -han (basa -> basahin, hila -> hilahin)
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

function conjugateTagalogRoot(tlRoot, roleId, forms, phraseHint = "") {
  if (!tlRoot) return "";
  const r = tlRoot.toLowerCase().replace(/[^a-z-_]/g, "");
  if (!r || r.length < 2) return "";
  const irr = TL_VERB_IRREG[r] || {};
  const cleanR = r.replace(/_[a-z]+$/, ""); // e.g. basa_wet -> basa
  const af = irr.af || (cleanR.length >= 6 ? "mag" : "um");
  const redup = tlFirstSyllableRedup(cleanR);
  const singleForm = forms.length === 1;
  const pLow = String(phraseHint || "").toLowerCase();
  const isCausativePhrase = /^(make|cause|scare|frighten|annoy|irritate|surprise|shock|startle|anger|embarrass|tire|exhaust)\b/.test(pLow);

  const futActSimple = () => {
    if (isCausativePhrase && af === "ma") {
      return irr.futCaus || ("magpapa" + cleanR);
    }
    if (irr.futAct) return irr.futAct;
    if (af === "mag") return tlJoinPrefix("mag", redup + cleanR);
    if (af === "ma") return "ma" + redup + cleanR;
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
    if (af === "mang") return tlApplyMaN("na", cleanR);
    return tlApplyUm(cleanR);
  };
  const futActDur = () => {
    if (isCausativePhrase && af === "ma") {
      return irr.futCaus || ("magpapa" + cleanR);
    }
    if ((af === "um" || af === "mang") && irr.durAct) return irr.futAct || (redup + cleanR);
    if (irr.futAct && (af === "ma" || af === "mang")) return irr.futAct;
    return tlJoinPrefix("mag", redup + cleanR);
  };
  const pastActDur = () => {
    if (isCausativePhrase && af === "ma") {
      return irr.pastCaus || ("nagpapa" + cleanR);
    }
    if (irr.durAct) return irr.durAct;
    if ((af === "ma" || af === "mang") && irr.pastAct) return irr.pastAct;
    return tlJoinPrefix("nag", redup + cleanR);
  };
  const futObj = () => {
    if (irr.futOf) return irr.futOf;
    if (irr.of === "i") return "i" + redup + cleanR;
    if (irr.of === "an") return redup + tlApplySuffix(cleanR, "an");
    return redup + tlApplySuffix(cleanR, "in");
  };
  const pastObj = () => {
    if (irr.pastOf) return irr.pastOf;
    if (irr.of === "i") return /^[aeiou]/.test(cleanR) ? ("ini" + cleanR) : ("i" + tlApplyInfixIn(cleanR));
    if (irr.of === "an") return tlApplyInfixIn(tlApplySuffix(cleanR, "an"));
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
  const futConv = () => {
    if (irr.of === "i" && irr.futOf) return irr.futOf;
    return "i" + redup + cleanR;
  };
  const pastConv = () => {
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
      a = "makaka" + cleanR;
      b = "naka" + cleanR;
      break;
    case 3: // maN- · naN-
      a = (af === "mang" && irr.futAct) ? irr.futAct : tlApplyMaN("ma", redup + cleanR);
      b = (af === "mang" && irr.pastAct) ? irr.pastAct : tlApplyMaN("na", cleanR);
      break;
    case 4: // mupa- · nagpa-
      a = irr.futCaus || ("magpapa" + cleanR);
      b = irr.pastCaus || ("nagpa" + cleanR);
      break;
    case 5: // makapa- · nakapa-
      a = "makapagpapa" + cleanR;
      b = "nakapagpa" + cleanR;
      break;
    case 6: // ma- · na- (state)
    case 26:
      a = irr.futPotOf || (af === "ma" && irr.futAct) || ("ma" + redup + cleanR);
      b = irr.pastPotOf || (af === "ma" && irr.pastAct) || ("na" + cleanR);
      break;
    case 7: // magka- · nagka-
      a = "magkaka" + cleanR;
      b = "nagka" + cleanR;
      break;
    case 8: // mag- · nag- mutual
      a = tlJoinPrefix("mag", redup + tlApplySuffix(cleanR, "an"));
      b = tlJoinPrefix("nag", tlApplySuffix(cleanR, "an"));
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
    case 17:
    case 18:
      a = futLoc();
      b = pastLoc();
      break;
    case 14: // ma-...-an · na-...-an
    case 15: // hi-...-an · nahi-...-an
      a = "ma" + redup + tlApplySuffix(cleanR, "an");
      b = "na" + tlApplySuffix(cleanR, "an");
      break;
    case 19: // i- · gi-
      a = futConv();
      b = pastConv();
      break;
    case 20: // ig- · gi- (instrument)
      a = tlApplyMaN("ipa", cleanR);
      b = tlApplyMaN("ipina", cleanR);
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
  return singleForm ? a : `${a} · ${b}`;
}

// ---------------------------------------------------------------------------
// Load Harmonized 5,000 Word Cards & Curated Tagalog Families for 100% Coherence
// ---------------------------------------------------------------------------
function loadVocabAndTagalogLexicons() {
  const html = fs.readFileSync(HTML_PATH, "utf8");
  const m = html.match(/const\s+VOCAB_GZ_B64\s*=\s*"([^"]+)"/);
  const vocab = m ? JSON.parse(zlib.gunzipSync(Buffer.from(m[1], "base64")).toString("utf8")) : [];

  const vocabFormSet = new Set();
  const cardByForm = new Map(); // fold(word) -> [{ word, rootFold, enClean, tlClean }]
  const cebRootToTlRoot = new Map(); // fold(cebRoot) -> best bare Tagalog root

  const stripPosAndParens = (s) =>
    String(s || "")
      .replace(/^\([^)]*\)\s*/, "")
      .replace(/\([^)]*\)/g, "")
      .replace(/\s+/g, " ")
      .trim();

  const extractBareTlRoot = (tlRaw) => {
    const first = stripPosAndParens(tlRaw).split(/[;/,]/)[0].trim().toLowerCase();
    if (!first || first.includes(" ")) return "";
    // If already in TL_VERB_IRREG directly, keep!
    if (TL_VERB_IRREG[first]) return first;
    // Strip common Tagalog verb affixes to recover root if clean
    const stripped = first
      .replace(/^(?:makipag|nakipag|magpapa|nagpapa|makaka|nakaka|magka|nagka|magpa|nagpa|pagpa|ipag|ipinag|mag|nag|pag|maka|naka|ma|na|ika|ikina)-?/, "")
      .replace(/^([bcdfghjklmnpqrstvwxyz])(?:um|in)/, "$1")
      .replace(/^(?:um|in|ni)/, "")
      .replace(/(hin|han|in|an)$/, "");
    if (TL_VERB_IRREG[stripped]) return stripped;
    if (first.length >= 3 && first.length <= 12 && /^[a-z]+$/.test(first)) return first;
    return "";
  };

  for (const item of vocab) {
    const word = item[1];
    const enRaw = item[4] || "";
    const tlRaw = item[5] || "";
    const morph = Array.isArray(item[10]) ? item[10] : null;
    const wf = foldPlain(word);
    vocabFormSet.add(wf);

    const rootFold = morph && morph[0] ? foldPlain(morph[0]) : wf;
    const enClean = stripPosAndParens(enRaw).split(/\s*\/\s*/)[0].trim();
    const tlClean = stripPosAndParens(tlRaw).split(/\s*\/\s*/)[0].trim();

    if (!cardByForm.has(wf)) cardByForm.set(wf, []);
    cardByForm.get(wf).push({ word, rootFold, enClean, tlClean, isVerb: /^\((?:[^)]*\b)?v\b/i.test(enRaw) });

    // Capture bare root Cebuano -> Tagalog mapping (prefer root cards, i.e., no morph prefix/suffix)
    const isBare = !morph || (!morph[1] && !morph[2] && !morph[3]);
    if (isBare && tlClean && !tlClean.includes(" ") && !cebRootToTlRoot.has(wf)) {
      const bareTl = extractBareTlRoot(tlClean);
      if (bareTl) cebRootToTlRoot.set(wf, bareTl);
    }
  }

  // Merge curated rooted-tagalog files (~3,580 lines!)
  const curatedFormTl = new Map();
  for (const obj of [PART1_TL, PART2_TL, SINGLE_TL]) {
    for (const [k, v] of Object.entries(obj)) {
      const fk = foldPlain(k);
      const firstTl = String(v || "").split(/\s*\/\s*/)[0].trim();
      if (fk && firstTl) {
        if (!curatedFormTl.has(fk)) curatedFormTl.set(fk, firstTl);
        if (!cebRootToTlRoot.has(fk)) {
          const bareTl = extractBareTlRoot(firstTl);
          if (bareTl) cebRootToTlRoot.set(fk, bareTl);
        }
      }
    }
  }

  return { vocabFormSet, cardByForm, curatedFormTl, cebRootToTlRoot };
}

function resolveTlRootForEntry(stem, phrase, cebRootToTlRoot) {
  // 1. Check multi-word English phrase directly in EN_TO_TL_ROOT (e.g. "go home" -> "uwi", "give birth" -> "panganak")
  const pLow = String(phrase || "").toLowerCase().trim();
  if (pLow && EN_TO_TL_ROOT[pLow]) return EN_TO_TL_ROOT[pLow];

  // 2. Check English head verb / adjective in EN_TO_TL_ROOT
  const tokens = pLow.replace(/[^a-z\s]/g, " ").split(/\s+/).filter(Boolean);
  for (let i = 0; i < Math.min(tokens.length, 3); i++) {
    const t = tokens[i];
    if (t === "be" || t === "become" || t === "get" || t === "make" || t === "cause" || t === "do" || t === "have" || t === "had") continue;
    if (EN_TO_TL_ROOT[t]) return EN_TO_TL_ROOT[t];
  }
  if (tokens[0] && EN_TO_TL_ROOT[tokens[0]]) return EN_TO_TL_ROOT[tokens[0]];

  // 3. Check exact Cebuano root in harmonized 5,000 word cards + rooted-tagalog lexicons
  const sf = foldPlain(stem);
  if (cebRootToTlRoot.has(sf)) return cebRootToTlRoot.get(sf);

  // 4. Shared Spanish/Filipino cognate root (e.g. bisita, trabaho, pinta, kanta, plano, desisyon, etc.)
  if (sf.length >= 4 && sf.length <= 12 && /^[a-z]+$/.test(sf) && TL_VERB_IRREG[sf]) {
    return sf;
  }
  return "";
}

function hasGraveAccent(s) {
  return String(s || "").normalize("NFD").includes("\u0300");
}

function looksLikeConjugatedTlVerb(s) {
  const w = String(s || "").toLowerCase().trim();
  if (!w || w.includes(" ")) return false;
  if (/^(mag|nag|maka|naka|makipag|nakipag|mang|nang|mam|nam|man|nan|ipa|ipina|ika|ikina|um|in|ni)/.test(w)) return true;
  if (/^[bcdfghjklmnpqrstvwxyz](um|in)/.test(w)) return true;
  if (/^(ma|na)[a-z]{4,}/.test(w) && !/^(mabuti|masaya|malaki|maliit|maganda|masama|mahirap|madali|malayo|malapit)$/.test(w)) return true;
  if (/(in|an|hin|han)$/.test(w) && w.length >= 6) return true;
  return false;
}

function translateConjugationRow(forms, roleId, stem, senseText, fallbackGloss, lex) {
  const stemFold = foldPlain(stem);
  const stemHasGrave = hasGraveAccent(stem);
  const phrase = cleanSenseToVerbPhrase(senseText) || cleanSenseToVerbPhrase(fallbackGloss) || "";
  const isPassiveRow = roleId >= 10 && roleId !== 23 && roleId !== 26;

  // Check per-form exact matches in harmonized 5,000 lesson word cards & curated Tagalog map!
  const cardEnMatches = [];
  const cardTlMatches = [];
  let matchedAnyCardEn = false;
  let matchedAnyCardTl = false;

  for (let idx = 0; idx < forms.length; idx++) {
    const f = forms[idx];
    const ff = foldPlain(f);
    const fHasGrave = hasGraveAccent(f);
    let enHit = "";
    let tlHit = "";

    const hits = lex.cardByForm.get(ff) || [];
    const sameRootCard = hits.find((h) => {
      if (!h.isVerb) return false;
      if (h.rootFold !== stemFold && !ff.includes(stemFold)) return false;
      // Prevent homograph collisions like nabása (read) vs nabasâ (got wet) via grave-accent compatibility!
      const hHasGrave = hasGraveAccent(h.word);
      if (hHasGrave !== fHasGrave && hHasGrave !== stemHasGrave) return false;
      // For ma-/na- forms, ensure we don't accidentally grab a bare adjective card (like maáyu = good)
      if (/^(ma|na)/.test(ff) && /^(good|nice|well|fine|joyful|happy|bad)\b/i.test(h.enClean)) return false;
      // For passive past forms (idx === 1, e.g. giablíhan), reject bare imperative glosses like "open something"
      if (isPassiveRow && idx === 1 && !/^(was|were|got|became|been|had|\w+ed\b|bought|given|eaten|drunk|read|paid|cooked|gotten|taken|opened|entered|helped|scared|made|done|seen|heard|said|told|written|sent|kept|found|left|lost|built|broken|chosen|drawn|driven|fallen|felt|forgotten|forgiven|frozen|grown|hidden|held|hurt|known|laid|led|lent|lit|met|put|ridden|rung|risen|run|set|shaken|shown|shut|sung|sunk|sat|slept|spoken|spent|stood|stolen|stuck|struck|sworn|swept|swum|taught|torn|thought|thrown|understood|woken|worn|woven|won)/i.test(h.enClean)) {
        return false;
      }
      return true;
    });
    if (sameRootCard) {
      enHit = sameRootCard.enClean;
      if (looksLikeConjugatedTlVerb(sameRootCard.tlClean)) {
        tlHit = sameRootCard.tlClean;
      }
    }
    if (!tlHit && lex.curatedFormTl.has(ff)) {
      const cTl = lex.curatedFormTl.get(ff);
      // Only adopt curated TL when it's an actual conjugated verb form (not a bare noun like "araw" or adj "mabuti")
      if (looksLikeConjugatedTlVerb(cTl) && stemFold.length >= 3 && !stemHasGrave && (ff.includes(stemFold.slice(0, 3)) || lex.cebRootToTlRoot.has(stemFold))) {
        tlHit = cTl;
      }
    }
    if (enHit) matchedAnyCardEn = true;
    if (tlHit) matchedAnyCardTl = true;
    cardEnMatches.push(enHit);
    cardTlMatches.push(tlHit);
  }

  // Generate algorithmic EN & TL for the whole row
  const genEn = buildEnglishForRow(phrase, roleId, forms);
  const genEnParts = genEn.split(" · ");

  const tlRoot = resolveTlRootForEntry(stem, phrase, lex.cebRootToTlRoot);
  const genTl = tlRoot ? conjugateTagalogRoot(tlRoot, roleId, forms, phrase) : "";
  const genTlParts = genTl ? genTl.split(" · ") : [];

  // Blend cleanly: if a form is in our harmonized 5,000 word cards, prefer its exact coherent translation!
  const finalEnParts = forms.map((_, idx) => {
    if (matchedAnyCardEn && cardEnMatches[idx]) return cardEnMatches[idx];
    return genEnParts[Math.min(idx, genEnParts.length - 1)] || genEnParts[0] || "";
  });

  let finalTl = "";
  if (matchedAnyCardTl || genTlParts.length) {
    const tlParts = forms.map((_, idx) => {
      if (cardTlMatches[idx]) return cardTlMatches[idx];
      return genTlParts[Math.min(idx, genTlParts.length - 1)] || "";
    });
    if (tlParts.every(Boolean)) {
      finalTl = [...new Set(tlParts)].join(" · ");
    } else if (genTl) {
      finalTl = genTl;
    } else {
      finalTl = tlParts.filter(Boolean).join(" · ");
    }
  }

  const finalEn = [...new Set(finalEnParts.filter(Boolean))].join(" · ");
  return { en: finalEn, tl: finalTl };
}

// ---------------------------------------------------------------------------
// Consolidation & Deduplication
// ---------------------------------------------------------------------------
function consolidateItems(rawItems, stem, fallbackGloss, lex) {
  if (!rawItems.length) return null;

  // Step 1: Merge items by exact roleId, keeping forms AND the first non-empty senseText for that role!
  const byRole = new Map(); // roleId -> { forms: [], senseText: "" }
  for (const it of rawItems) {
    if (!byRole.has(it.roleId)) byRole.set(it.roleId, { forms: [], senseText: "" });
    const rec = byRole.get(it.roleId);
    if (!rec.senseText && it.senseText) rec.senseText = it.senseText;
    for (const f of it.forms) {
      if (!rec.forms.includes(f)) rec.forms.push(f);
    }
  }

  // Step 2: Merge overlapping form-identical roles so the same forms never appear twice
  const mergeRoles = (rA, rB, targetR) => {
    if (byRole.has(rA) && byRole.has(rB)) {
      const a = byRole.get(rA), b = byRole.get(rB);
      const mergedForms = [...new Set([...a.forms, ...b.forms])];
      const sense = a.senseText || b.senseText;
      byRole.delete(rA);
      byRole.delete(rB);
      byRole.set(targetR, { forms: mergedForms, senseText: sense });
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
      const sense = baseLoc.map((r) => byRole.get(r).senseText).find(Boolean) || "";
      const hasReason = baseLoc.includes(16);
      const hasAffected = baseLoc.includes(17) || baseLoc.includes(18);
      for (const r of baseLoc) byRole.delete(r);
      byRole.set(hasReason && !hasAffected ? 24 : 25, { forms: mergedForms, senseText: sense });
    }
    if (potLoc.length >= 2) {
      const mergedForms = [...new Set(potLoc.flatMap((r) => byRole.get(r).forms))];
      const sense = potLoc.map((r) => byRole.get(r).senseText).find(Boolean) || "";
      for (const r of potLoc) byRole.delete(r);
      byRole.set(14, { forms: mergedForms, senseText: sense });
    }
  }

  // Step 3: Sort into natural pedagogical order & attach crisp EN + TL translations!
  const ORDER = [0, 1, 23, 2, 3, 4, 5, 6, 26, 7, 8, 9, 10, 11, 12, 13, 24, 25, 14, 15, 16, 17, 18, 19, 20, 21, 22];
  const out = [];
  const seenFormSigs = new Set();

  for (const r of ORDER) {
    if (!byRole.has(r)) continue;
    const { forms, senseText } = byRole.get(r);
    if (!forms.length) continue;
    // Cap duplicate stress variants cleanly to first 2 distinct forms (e.g. magkaun · nagkaun instead of 4)
    const cleanPair = forms.length > 2 ? forms.slice(0, 2) : forms;
    const sig = cleanPair.map(foldPlain).join("|");
    if (seenFormSigs.has(sig)) continue;
    seenFormSigs.add(sig);

    const { en, tl } = translateConjugationRow(cleanPair, r, stem, senseText, fallbackGloss, lex);
    // Tuple format: [formsStr, roleId, enStr, tlStr]
    out.push([cleanPair.join(" · "), r, en, tl]);
  }
  return out.length ? out : null;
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
// Main Build Execution
// ---------------------------------------------------------------------------
const dryRun = process.argv.includes("--dry-run");
const dict = JSON.parse(zlib.gunzipSync(fs.readFileSync(DICT_PATH)).toString("utf8"));
const parsedArr = JSON.parse(fs.readFileSync(PARSED_PATH, "utf8"));
const genObj = JSON.parse(fs.readFileSync(GENERATED_PATH, "utf8"));
const lex = loadVocabAndTagalogLexicons();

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

let entriesWithRootVc = 0;
let derivedSecsWithVc = 0;
let totalCodesProcessed = 0;
let totalRows = 0;
let rowsWithEn = 0;
let rowsWithTl = 0;
let skippedInvalidDerived = 0;

for (const e of dict.entries) {
  const src = sourceById.get(e.id);
  const entryExMap = buildEntryExMap(e);
  const rootStem = cleanHead(e.hw);
  const fallbackGloss = (e.gl && e.gl[0]) || e.sec?.[0]?.g?.[0]?.s?.[0]?.t || "";

  delete e.vc;
  const rootItems = [];

  for (let sIdx = 0; sIdx < (e.sec || []).length; sIdx++) {
    const sec = e.sec[sIdx];
    const srcSec = src && src.sec ? src.sec[sIdx] : null;
    delete sec.vc;

    const { stem, isRootLevel, mode } = classifySectionStem(e.hw, sec.h, srcSec && srcSec.h);
    if (mode === "skip") {
      skippedInvalidDerived++;
      // Still clean any legacy g.c/g.i/s.c/s.i
      for (const g of sec.g || []) {
        delete g.c;
        delete g.i;
        for (const s of g.s || []) {
          delete s.c;
          delete s.i;
        }
      }
      continue;
    }

    const secItems = [];
    const secFallbackGloss = sec.g?.[0]?.s?.[0]?.t || fallbackGloss;

    for (let gIdx = 0; gIdx < (sec.g || []).length; gIdx++) {
      const g = sec.g[gIdx];
      const srcG = srcSec && srcSec.g ? srcSec.g[gIdx] : null;
      delete g.c;
      delete g.i;

      const grpSense = g.s?.[0]?.t || secFallbackGloss;
      if (srcG && srcG.i) {
        const items = extractCodeItems(srcG.i, stem, mode, grpSense, entryExMap, corpusMap, lex.vocabFormSet);
        if (items.length) {
          totalCodesProcessed++;
          if (isRootLevel) rootItems.push(...items);
          else secItems.push(...items);
        }
      }

      for (let snIdx = 0; snIdx < (g.s || []).length; snIdx++) {
        const s = g.s[snIdx];
        const srcS = srcG && srcG.s ? srcG.s[snIdx] : null;
        delete s.c;
        delete s.i;

        if (srcS && srcS.i) {
          const items = extractCodeItems(srcS.i, stem, mode, s.t || grpSense, entryExMap, corpusMap, lex.vocabFormSet);
          if (items.length) {
            totalCodesProcessed++;
            if (isRootLevel) rootItems.push(...items);
            else secItems.push(...items);
          }
        }
      }
    }

    if (!isRootLevel && secItems.length) {
      const consolidated = consolidateItems(secItems, stem, secFallbackGloss, lex);
      if (consolidated) {
        sec.vc = consolidated;
        derivedSecsWithVc++;
        for (const row of consolidated) {
          totalRows++;
          if (row[2]) rowsWithEn++;
          if (row[3]) rowsWithTl++;
        }
      }
    }
  }

  if (rootItems.length) {
    const consolidatedRoot = consolidateItems(rootItems, rootStem, fallbackGloss, lex);
    if (consolidatedRoot) {
      e.vc = consolidatedRoot;
      entriesWithRootVc++;
      for (const row of consolidatedRoot) {
        totalRows++;
        if (row[2]) rowsWithEn++;
        if (row[3]) rowsWithTl++;
      }
      const rootSig = JSON.stringify(consolidatedRoot.map((x) => x[0]));
      for (const sec of e.sec || []) {
        if (sec.vc && JSON.stringify(sec.vc.map((x) => x[0])) === rootSig) {
          delete sec.vc;
          derivedSecsWithVc--;
        }
      }
    }
  }
}

dict.conjRoles = CONJ_ROLES;

console.log({
  dryRun,
  totalCodesProcessed,
  entriesWithRootVc,
  derivedSecsWithVc,
  skippedInvalidDerived,
  totalRows,
  rowsWithEn,
  rowsWithTl,
  tlCoveragePct: totalRows ? ((rowsWithTl / totalRows) * 100).toFixed(1) + "%" : "0%",
});

// Detailed spot-checks across common & tricky Cebuano verbs
for (const target of [
  "lakat", "káun", "bása", "palit", "hátag", "hadluk", "lípay",
  "abli", "sulud", "inum", "báyad", "lútù", "kúhà", "tábang",
  "puyù", "áyu", "anak", "*ama", "adlaw", "anay₁"
]) {
  const e = dict.entries.find((x) => x.hw === target);
  if (!e) continue;
  console.log(`\n=== ${e.hw} ===`);
  if (e.vc) {
    for (const [f, , en, tl] of e.vc) {
      console.log(`  ${f.padEnd(28)} | EN: ${en}  |  TL: ${tl || "—"}`);
    }
  }
  for (const sec of e.sec || []) {
    if (sec.vc) {
      console.log(`  [${sec.h}]:`);
      for (const [f, , en, tl] of sec.vc) {
        console.log(`    ${f.padEnd(26)} | EN: ${en}  |  TL: ${tl || "—"}`);
      }
    }
  }
}

if (!dryRun) {
  const gz = zlib.gzipSync(Buffer.from(JSON.stringify(dict), "utf8"), { level: 9 });
  fs.writeFileSync(DICT_PATH, gz);
  console.log(`\nWrote ${DICT_PATH} (${(gz.length / 1024 / 1024).toFixed(2)} MB)`);
}
