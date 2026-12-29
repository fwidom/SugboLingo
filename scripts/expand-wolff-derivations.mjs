import fs from "fs";
import path from "path";
import zlib from "zlib";

const ROOT = process.cwd();
const DICT_PATH = path.join(ROOT, "public", "wolff-dict.bin");
const WORDFORMS_PATH = path.join(ROOT, "scripts", "data", "wolff-wordforms.json");

const VOWELS = "aiueoAIUEOáíúéóàìùèòǎǐǔěǒāīūēō";
const VOWEL_RE = /[aiueoáíúéóàìùèòǎǐǔěǒāīūēō]/i;
const VOWEL_G_RE = /[aiueoáíúéóàìùèòǎǐǔěǒāīūēō]\u0301?/gi;

const ACUTE_MAP = { a: "á", i: "í", u: "ú", e: "é", o: "ó", A: "Á", I: "Í", U: "Ú", E: "É", O: "Ó" };
const GRAVE_MAP = { a: "à", i: "ì", u: "ù", e: "è", o: "ò", A: "À", I: "Ì", U: "Ù", E: "È", O: "Ò" };
const CARON_MAP = { a: "ǎ", i: "ǐ", u: "ǔ", e: "ě", o: "ǒ" };

function stripDiacritics(s) {
  return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function foldPlain(s) {
  return stripDiacritics(s).toLowerCase().replace(/o/g, "u").replace(/e/g, "i");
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

// Split a Cebuano word into vowel nuclei positions: [{ start, end, raw, base, acute, grave, caron }]
function findVowels(word) {
  const out = [];
  const re = /[aiueoáíúéóàìùèòǎǐǔěǒāīūēō]\u0301?/gi;
  let m;
  while ((m = re.exec(word)) !== null) {
    const raw = m[0];
    const base = stripDiacritics(raw);
    out.push({
      start: m.index,
      end: m.index + raw.length,
      raw,
      base,
      acute: hasAcute(raw),
      grave: hasGrave(raw),
      caron: hasCaron(raw),
    });
  }
  return out;
}

// Determine whether syllable at vowel index idx is CLOSED (followed by >= 2 consonants or glottal hyphen before next vowel)
function isSyllableClosed(word, vowels, idx) {
  if (idx >= vowels.length - 1) return false;
  const between = word.slice(vowels[idx].end, vowels[idx + 1].start).toLowerCase();
  if (!between) return false;
  if (between.includes("-")) return true; // glottal stop closes previous syllable (e.g. tan-aw, kan-a)
  // Treat digraph 'ng' as 1 consonant
  const consUnits = between.replace(/ng/g, "ŋ").replace(/[^a-zŋ]/g, "");
  return consUnits.length >= 2;
}

function stripAcuteAndCaron(word) {
  // Keep grave (glottal stop), strip acute/caron/macron
  return word
    .normalize("NFD")
    .replace(/[\u0301\u0304\u030C]/g, "")
    .normalize("NFC");
}

function stripFinalGrave(word) {
  const vowels = findVowels(word);
  if (!vowels.length) return word;
  const last = vowels[vowels.length - 1];
  if (!last.grave) return word;
  // Preserve acute if both existed? In Wolff a vowel only has grave at end (à ì ù)
  return word.slice(0, last.start) + last.base + word.slice(last.end);
}

// Apply leftward shift (←): lengthen penultimate vowel with acute if open penult (closed penults are already penult-stressed in Wolff)
function applyLeftShift(word) {
  const base = stripAcuteAndCaron(word);
  const vowels = findVowels(base);
  if (vowels.length < 2) {
    // Monosyllable: mark acute on sole vowel if not grave
    if (vowels.length === 1 && !vowels[0].grave) {
      const v = vowels[0];
      return base.slice(0, v.start) + (ACUTE_MAP[v.base] || v.base) + base.slice(v.end);
    }
    return base;
  }
  const penIdx = vowels.length - 2;
  if (isSyllableClosed(base, vowels, penIdx)) {
    // Closed penult is already penultimate-stressed in Wolff (unmarked)
    return base;
  }
  const pv = vowels[penIdx];
  const rep = ACUTE_MAP[pv.base] || pv.base;
  return base.slice(0, pv.start) + rep + base.slice(pv.end);
}

// Apply rightward shift (→): shorten penultimate vowel (remove acute); if penult is closed, optionally final caron only if attested
function applyRightShift(word) {
  return stripAcuteAndCaron(word);
}

// Extract clean primary root from entry.hw
function extractPrimaryRoot(hw) {
  let s = String(hw || "").split(/[,;]/)[0].trim();
  s = s.replace(/[₀₁₂₃₄₅₆₇₈₉†*]/g, "").trim();
  // Remove parenthesized optional chars like (a)
  s = s.replace(/\([^)]*\)/g, "").trim();
  return s;
}

// Split initial consonant cluster (handling 'ng' digraph and vowel-initial roots)
function splitInitialConsonant(stem) {
  const lower = stem.toLowerCase();
  if (lower.startsWith("ng")) return { c1: stem.slice(0, 2), rest: stem.slice(2) };
  if (VOWEL_RE.test(stem.charAt(0))) return { c1: "", rest: stem };
  // Handle Spanish clusters like pr, tr, kr, br, dr, gr, pl, kl, bl, kw, sw, dy, ts, sy, py, by, my, ny
  const m = stem.match(/^([^aiueoáíúéóàìùèòǎǐǔěǒāīūēō-]+)/i);
  if (m) return { c1: m[1], rest: stem.slice(m[1].length) };
  return { c1: stem.charAt(0), rest: stem.slice(1) };
}

// Apply nasal assimilation N + stem (Wolff Cebuano morphophonemics)
function applyNasalPrefix(prefixBase, stem) {
  const first = stem.charAt(0).toLowerCase();
  if (first === "p" || first === "b") {
    return prefixBase + "m" + stem.slice(1);
  }
  if (first === "t" || first === "d" || first === "s") {
    return prefixBase + "n" + stem.slice(1);
  }
  if (first === "k") {
    return prefixBase + "ng" + stem.slice(1);
  }
  if (VOWEL_RE.test(first)) {
    return prefixBase + "ng" + stem;
  }
  // g, h, l, m, n, ng, r, w, y
  if (stem.toLowerCase().startsWith("ng")) {
    return prefixBase + stem;
  }
  return prefixBase + "ng" + stem;
}

// CV reduplication r-
function applyRedupR(stem) {
  const { c1, rest } = splitInitialConsonant(stem);
  const vowels = findVowels(rest);
  if (!vowels.length) return stem;
  const v1Plain = vowels[0].base.toLowerCase();
  // For consonant clusters like tr/pr/kw, Cebuano reduplicates only first C or C1+v1
  const c1Simple = c1.toLowerCase() === "ng" ? c1 : c1.slice(0, 1);
  return c1Simple + v1Plain + stem;
}

// -l- infix: C1 + V1 + l + V1 + rest (e.g. bantay -> balantay, abug -> alabug, búhì -> buluhì)
function applyInfixL(stem) {
  const { c1, rest } = splitInitialConsonant(stem);
  const vowels = findVowels(rest);
  if (!vowels.length) return stem;
  const v1Plain = vowels[0].base.toLowerCase();
  const c1Simple = c1.toLowerCase() === "ng" ? c1 : c1;
  return c1Simple + v1Plain + "l" + rest;
}

// -g- plural infix (e.g. dakù -> dagkù, diyut -> digyut)
function applyInfixG(stem) {
  const { c1, rest } = splitInitialConsonant(stem);
  const vowels = findVowels(rest);
  if (!vowels.length) return stem;
  const afterV1 = rest.slice(vowels[0].end);
  return c1 + rest.slice(0, vowels[0].end) + "g" + afterV1;
}

// Culu- prefix: C1 + ulu + stem (or ulu + stem if vowel-initial)
function applyCulu(stem) {
  const { c1 } = splitInitialConsonant(stem);
  if (!c1) return "ulu" + stem;
  const c1Simple = c1.toLowerCase() === "ng" ? c1 : c1.slice(0, 1);
  return c1Simple + "ulu" + stem;
}

// Cu- prefix: C1 + u + stem
function applyCu(stem) {
  const { c1 } = splitInitialConsonant(stem);
  if (!c1) return "u" + stem;
  const c1Simple = c1.toLowerCase() === "ng" ? c1 : c1.slice(0, 1);
  return c1Simple + "u" + stem;
}

// Standard infix (-in-, -um-)
function applyInfix(stem, infix) {
  const { c1, rest } = splitInitialConsonant(stem);
  if (!c1) return infix + stem;
  return c1 + infix + rest;
}

// Regular prefix attachment (handles glottal hyphen for consonant-final prefixes before vowel-initial stems)
function applyPrefix(pref, stem) {
  if (!pref) return stem;
  if (pref.endsWith("N")) {
    return applyNasalPrefix(pref.slice(0, -1), stem);
  }
  const lastChar = pref.charAt(pref.length - 1).toLowerCase();
  const startsVowel = VOWEL_RE.test(stem.charAt(0));
  // Consonant-final prefixes (pag, mag, nag, tag, tig, ig, ting, pang, panag, kig, makig, pakig, nakig, etc.)
  // take a glottal hyphen before vowel-initial stems in Wolff's orthography!
  if (startsVowel && /[bcdfghklmnprstwyz]/.test(lastChar) && !/^(in|um|ma|na|pa|ka|hi|ha|gi|ni|mi|mu|di|ti|si|li|ta|sa|wa|ba|ga|la|ra|da|i|u|a)$/i.test(pref)) {
    // Wait: 'in', 'um', 'pang' when from paN don't use hyphen, whereas 'pang-' explicit DOES (e.g. pang-adlaw)
    if (pref === "in" || pref === "um" || pref === "min") {
      return pref + stem;
    }
    return pref + "-" + stem;
  }
  return pref + stem;
}

const SPANISH_VOWEL_SUFFIXES = new Set(["íru", "íra", "iru", "ira", "ádu", "áda", "adu", "ada", "ista", "ir", "aryu", "arya", "áwu", "íya", "íyu", "ísyu", "ísa", "ísu", "ísmu", "ítu", "íta"]);
const SPANISH_CONS_PENULT_ACUTE_SUFFIXES = new Set(["du", "da", "su", "sa"]);
const SPANISH_CONS_OTHER_SUFFIXES = new Set(["dur", "dura", "nti", "ra", "ru", "s", "syun", "mintu", "míntu", "bilidad"]);
const CEBUANO_VOWEL_SUFFIXES = new Set(["an", "un", "a", "i", "ay", "anan", "ánan", "unun", "únun", "ánun", "anun", "anay", "ánay", "ing", "in", "ung", "ang"]);

function applySuffix(stem, suffix, rootHadPenultStress, arrowDir) {
  if (!suffix) return stem;
  const vowels = findVowels(stem);
  const endsWithVowel = vowels.length > 0 && vowels[vowels.length - 1].end === stem.length;
  const endsWithGrave = endsWithVowel && vowels[vowels.length - 1].grave;
  const suffixPlain = stripDiacritics(suffix).toLowerCase();
  const suffixHasOwnAcute = findVowels(suffix).some((v) => v.acute);

  // Strip root's acute/caron before suffixing; we'll place stress cleanly afterwards
  let base = stripAcuteAndCaron(stem);

  // Case 1: Spanish vowel-initial suffix (-íru, -íra, -ádu, -ista, -ir, -aryu, etc.)
  if (SPANISH_VOWEL_SUFFIXES.has(suffix) || SPANISH_VOWEL_SUFFIXES.has(suffixPlain)) {
    base = stripFinalGrave(base);
    if (endsWithVowel) {
      // Drop final vowel of Spanish root (e.g., baráha + -íru -> barahíru; alkuhul + -íra -> alkuhulíra)
      base = base.slice(0, -1);
    }
    let out = base + suffix;
    if (arrowDir === "left") out = applyLeftShift(out);
    else if (arrowDir === "right") out = applyRightShift(out);
    return out;
  }

  // Case 2: Spanish -du/-da/-su/-sa (penult acute on preceding open vowel unless shifted right)
  if (SPANISH_CONS_PENULT_ACUTE_SUFFIXES.has(suffixPlain)) {
    base = stripFinalGrave(base);
    let out = base + suffix;
    if (arrowDir === "right") {
      out = applyRightShift(out);
    } else {
      out = applyLeftShift(out);
    }
    return out;
  }

  // Case 3: Spanish -dur/-nti/-ra/-s
  if (SPANISH_CONS_OTHER_SUFFIXES.has(suffixPlain)) {
    base = stripFinalGrave(base);
    let out = base + suffix;
    if (arrowDir === "left") out = applyLeftShift(out);
    else if (arrowDir === "right") out = applyRightShift(out);
    return out;
  }

  // Case 4: Cebuano vowel-initial suffixes (-an, -un, -a, -i, -ay, -anan, -ánan, -unun, -anay, etc.)
  if (CEBUANO_VOWEL_SUFFIXES.has(suffix) || CEBUANO_VOWEL_SUFFIXES.has(suffixPlain)) {
    if (endsWithGrave) {
      // Final glottal vowel drops grave (glottal stop is intervocalic between the two vowels)
      base = stripFinalGrave(base);
    } else if (endsWithVowel) {
      // Plain final vowel inserts -h- before Cebuano vowel-initial suffix
      base = base + "h";
    }
    let out = base + suffix;
    if (arrowDir === "left") {
      out = applyLeftShift(out);
    } else if (arrowDir === "right") {
      out = applyRightShift(out);
    } else if (suffixHasOwnAcute) {
      // Keep suffix's own acute
    } else if (rootHadPenultStress) {
      // Regular Cebuano suffixation shifts penult long vowel to the new open penult
      out = applyLeftShift(out);
    }
    return out;
  }

  // Case 5: Cebuano consonant-initial suffixes (-nun, -hun, -han, -nay, etc.)
  base = stripFinalGrave(base);
  let out = base + suffix;
  if (arrowDir === "left") out = applyLeftShift(out);
  else if (arrowDir === "right") out = applyRightShift(out);
  else if (!suffixHasOwnAcute && rootHadPenultStress) out = applyLeftShift(out);
  return out;
}

// Check if root has penultimate stress (acute on penult OR closed penult)
function rootHasPenultStress(root) {
  const vowels = findVowels(root);
  if (vowels.length < 2) return vowels.some((v) => v.acute);
  const penIdx = vowels.length - 2;
  if (vowels[penIdx].acute) return true;
  if (vowels[vowels.length - 1].caron) return false;
  if (isSyllableClosed(root, vowels, penIdx)) return true;
  return false;
}

// Generate candidate variants (syncope, no-h, d->r, ni-) for matching against Wolff's attested corpus!
function generateOracleCandidates(word, rawRoot, suffix) {
  const cands = [word];
  const plain = foldPlain(word);

  // Without -h- before vowel suffix (e.g. adtúhun -> adtúun, sulti-anay)
  if (suffix && /h[aiu]/.test(plain)) {
    const idx = plain.lastIndexOf("h" + foldPlain(suffix).charAt(0));
    if (idx > 0) cands.push(plain.slice(0, idx) + plain.slice(idx + 1));
  }
  // Intervocalic d -> r (e.g. kabukidan -> kabukiran)
  if (suffix && plain.includes("d" + foldPlain(suffix))) {
    cands.push(plain.replace("d" + foldPlain(suffix), "r" + foldPlain(suffix)));
  }
  // Intervocalic l -> d or syncope (e.g. lakatan -> laktan)
  if (suffix && rawRoot) {
    const rPlain = foldPlain(rawRoot);
    const sPlain = foldPlain(suffix);
    if (rPlain.length >= 4 && plain.endsWith(rPlain + sPlain)) {
      // Syncopate last vowel of root
      const rv = findVowels(rPlain);
      if (rv.length >= 2) {
        const lastV = rv[rv.length - 1];
        const syncRoot = rPlain.slice(0, lastV.start) + rPlain.slice(lastV.end);
        cands.push(plain.slice(0, plain.length - (rPlain.length + sPlain.length)) + syncRoot + sPlain);
      }
    }
  }
  // Spanish iy -> y (e.g. apisiyunádu -> apisyunádu, bakasiyunista -> bakasyunista)
  if (plain.includes("iyu")) cands.push(plain.replace(/iyu/g, "yu"));
  if (plain.includes("iya")) cands.push(plain.replace(/iya/g, "ya"));

  return [...new Set(cands.map(foldPlain))];
}

// Expand a SINGLE affix formula token (no commas, no slashes) against a root
function expandSingleFormula(formula, rawRoot, entryExMap, corpusMap) {
  let tok = formula.trim();
  if (!tok) return tok;

  // Normalize `(←)-an` -> `-an(←)` and `(→)suruy` -> `(→) suruy`
  const leadArrowSuf = tok.match(/^\(([←→])\)(-[a-zA-ZÀ-ỹ-]+)$/);
  if (leadArrowSuf) {
    tok = `${leadArrowSuf[2]}(${leadArrowSuf[1]})`;
  }
  const leadArrowWord = tok.match(/^\(([←→])\)([a-zA-ZÀ-ỹ]+)$/);
  if (leadArrowWord) {
    const shiftedRoot = leadArrowWord[1] === "←" ? applyLeftShift(rawRoot) : applyRightShift(rawRoot);
    return shiftedRoot + leadArrowWord[2];
  }
  // Handle `-(←).` stray punctuation/hyphen like `-(←).` under `laki`
  tok = tok.replace(/^-\(([←→])\)\.?$/, "($1)");

  // Preserve trailing homograph subscript like (←)₁ or (→)₂
  let subNum = "";
  const subM = tok.match(/([₀₁₂₃₄₅₆₇₈₉]+)$/);
  if (subM) {
    subNum = subM[1];
    tok = tok.slice(0, -subNum.length).trim();
  }

  // Extract trailing arrow (←) or (→)
  let arrowDir = null;
  const arrowM = tok.match(/\s*\(([←→])\)\s*$/);
  if (arrowM) {
    arrowDir = arrowM[1] === "←" ? "left" : "right";
    tok = tok.slice(0, arrowM.index).trim();
  }

  // Strip stray trailing hyphen after a suffix like `-l-an-` -> `-l-an`
  if (tok.startsWith("-") && tok.endsWith("-") && tok.split("-").filter(Boolean).length >= 2) {
    const innerParts = tok.split("-").filter(Boolean);
    const lastP = innerParts[innerParts.length - 1];
    if (CEBUANO_VOWEL_SUFFIXES.has(lastP) || SPANISH_VOWEL_SUFFIXES.has(lastP)) {
      tok = tok.slice(0, -1);
    }
  }

  // Case A: Bare arrow shift `(←)` or `(→)` alone!
  if (!tok && arrowDir) {
    const shifted = arrowDir === "left" ? applyLeftShift(rawRoot) : applyRightShift(rawRoot);
    return shifted + subNum;
  }

  // Case B: Bare em-dash `—`
  if (tok === "—") {
    let out = rawRoot;
    if (arrowDir === "left") out = applyLeftShift(out);
    else if (arrowDir === "right") out = applyRightShift(out);
    return out + subNum;
  }

  // Case C: Already a full word (no leading/trailing hyphen, no internal affix operators, no arrow)
  const knownPrefixRe = /^(?:ka|ma|pa|na|hi|ha|gi|ni|ti|di|ta|sa|ig|igpa|pag|mag|nag|maka|naka|paka|pina|kina|pala|tala|tali|sali|pahi|paha|pasi|pani|panghi|taga|tagi|ting|tig|tag|panag|paki|maki|naki|manggi|makig|pakig|nakig|pagka|ika|kig|mapa|paga|kahi|pakama|hika|haka|hipa|hapa|mahi|maha|hig|hag|sag|sig|pasig|pasag|maN|paN|hiN|haN|mapaN|pinaN|paniN|panghiN|pahiN|pahaN|mahiN|pakiN|tagiN|siN|pang|mang|hing|um|Culu|Cu|r)$/i;

  const isPureWord =
    !tok.startsWith("-") &&
    !tok.endsWith("-") &&
    !tok.includes("—") &&
    !arrowDir &&
    !/-(?:in|um|l|g|r)-/.test(tok) &&
    !(tok.includes("-") && knownPrefixRe.test(tok.split("-")[0]) && (CEBUANO_VOWEL_SUFFIXES.has(tok.split("-").pop()) || SPANISH_VOWEL_SUFFIXES.has(tok.split("-").pop()) || tok.split("-").pop() === "nun"));

  if (isPureWord) {
    return tok + subNum;
  }

  // Case D: Full word with ONLY an arrow (e.g. `hákut(→)`, `diáwu(←)`)
  if (!tok.includes("-") && !tok.includes("—") && arrowDir) {
    const out = arrowDir === "left" ? applyLeftShift(tok) : applyRightShift(tok);
    return out + subNum;
  }

  // Case E: Parse affix chain!
  const startsHyphen = tok.startsWith("-");
  const endsHyphen = tok.endsWith("-");
  const parts = tok.split("-").filter((p) => p.length > 0);
  if (!parts.length) return rawRoot + subNum;

  const prefixes = [];
  const operators = [];
  let suffix = "";

  const INFIX_OPS = new Set(["in", "um", "l", "g", "r"]);

  if (startsHyphen && endsHyphen) {
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (i === 0 && (p === "ig" || p === "igpa" || p === "mag" || p === "maN" || p === "paN")) {
        prefixes.push(p);
      } else if (INFIX_OPS.has(p)) {
        operators.push(p);
      } else {
        prefixes.push(p);
      }
    }
  } else if (startsHyphen && !endsHyphen) {
    suffix = parts[parts.length - 1];
    for (let i = 0; i < parts.length - 1; i++) {
      const p = parts[i];
      if (INFIX_OPS.has(p)) operators.push(p);
      else prefixes.push(p);
    }
  } else if (!startsHyphen && endsHyphen) {
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (p === "Culu" || p === "Cu") {
        operators.push(p);
      } else if (i === 0 && p === "um") {
        operators.push("um");
      } else if (i === 0 && p === "r") {
        operators.push("r");
      } else if (i > 0 && INFIX_OPS.has(p)) {
        operators.push(p);
      } else {
        prefixes.push(p);
      }
    }
  } else {
    // Circumfix check (e.g. ka-an, ma-un, tala-an, ma-in-un, manggi-un, ka-g-an)
    const firstP = parts[0];
    const lastP = parts[parts.length - 1];
    const knownSuffixes = new Set([...CEBUANO_VOWEL_SUFFIXES, ...SPANISH_VOWEL_SUFFIXES, ...SPANISH_CONS_PENULT_ACUTE_SUFFIXES, ...SPANISH_CONS_OTHER_SUFFIXES, "nun", "hun", "han", "nay"]);
    if (!knownPrefixRe.test(firstP) || (!knownSuffixes.has(lastP) && !knownSuffixes.has(stripDiacritics(lastP).toLowerCase()))) {
      let out = tok;
      if (arrowDir === "left") out = applyLeftShift(out);
      else if (arrowDir === "right") out = applyRightShift(out);
      return out + subNum;
    }
    suffix = lastP;
    for (let i = 0; i < parts.length - 1; i++) {
      const p = parts[i];
      if (p === "Culu" || p === "Cu") operators.push(p);
      else if (i > 0 && INFIX_OPS.has(p)) operators.push(p);
      else if (i === 0 && p === "um") operators.push("um");
      else prefixes.push(p);
    }
  }

  // Build the word step-by-step from root outward!
  const hadPenult = rootHasPenultStress(rawRoot);
  let stem = rawRoot;

  // Special case 1: `igpa-r-` / `igpa-l-` -> reduplication/l applies to `pa + root`!
  const hasIgpa = prefixes.length === 1 && prefixes[0] === "igpa";
  if (hasIgpa && (operators.includes("r") || operators.includes("l"))) {
    stem = "pa" + stem;
    for (let i = operators.length - 1; i >= 0; i--) {
      const op = operators[i];
      if (op === "r") stem = applyRedupR(stem);
      else if (op === "l") stem = applyInfixL(stem);
      else if (op === "g") stem = applyInfixG(stem);
      else if (op === "in" || op === "um") stem = applyInfix(stem, op);
    }
    stem = applyPrefix("ig", stem);
  }
  // Special case 2: `maN-r-` / `paN-r-` / `hiN-r-` / `maN-l-`: nasal assimilation BEFORE `r-` or `-l-`!
  else if (prefixes.length > 0 && prefixes[prefixes.length - 1].endsWith("N") && (operators.includes("r") || operators.includes("l"))) {
    if (operators.includes("g")) stem = applyInfixG(stem);
    const nPref = prefixes.pop();
    const nasalBase = nPref.slice(0, -1);
    const fullNasal = applyNasalPrefix(nasalBase, stem);
    const nasalStem = fullNasal.slice(nasalBase.length);
    let modStem = nasalStem;
    if (operators.includes("r")) {
      if (nasalStem.startsWith("ng") && !VOWEL_RE.test(nasalStem.charAt(2))) {
        modStem = "ng" + applyRedupR(nasalStem.slice(2));
      } else {
        modStem = applyRedupR(nasalStem);
      }
    }
    if (operators.includes("l")) {
      if (nasalStem.startsWith("ng") && !VOWEL_RE.test(nasalStem.charAt(2))) {
        modStem = "ng" + applyInfixL(nasalStem.slice(2));
      } else {
        modStem = applyInfixL(nasalStem);
      }
    }
    stem = nasalBase + modStem;
    for (let i = prefixes.length - 1; i >= 0; i--) {
      stem = applyPrefix(prefixes[i], stem);
    }
  } else {
    const orderedOps = [...operators].sort((a, b) => {
      const rank = { g: 1, r: 2, l: 2, Culu: 2, Cu: 2, in: 3, um: 3 };
      return (rank[a] || 5) - (rank[b] || 5);
    });
    for (const op of orderedOps) {
      if (op === "g") stem = applyInfixG(stem);
      else if (op === "r") stem = applyRedupR(stem);
      else if (op === "l") stem = applyInfixL(stem);
      else if (op === "Culu") stem = applyCulu(stem);
      else if (op === "Cu") stem = applyCu(stem);
      else if (op === "in" || op === "um") stem = applyInfix(stem, op);
    }
    for (let i = prefixes.length - 1; i >= 0; i--) {
      stem = applyPrefix(prefixes[i], stem);
    }
  }

  if (suffix) {
    stem = applySuffix(stem, suffix, hadPenult, arrowDir);
  } else if (arrowDir === "left") {
    stem = applyLeftShift(stem);
  } else if (arrowDir === "right") {
    stem = applyRightShift(stem);
  }

  const expectedDir = arrowDir || (!suffix ? (hadPenult ? "left" : "right") : null);
  const cands = generateOracleCandidates(stem, rawRoot, suffix);
  for (const c of cands) {
    if (entryExMap && entryExMap.has(c)) {
      const attested = entryExMap.get(c);
      if (!expectedDir || isCompatibleWithArrow(attested, expectedDir)) {
        return attested + subNum;
      }
    }
  }
  if (corpusMap) {
    for (const c of cands) {
      if (corpusMap.has(c)) {
        const attested = corpusMap.get(c);
        if (!expectedDir || isCompatibleWithArrow(attested, expectedDir)) {
          return attested + subNum;
        }
      }
    }
  }

  return stem + subNum;
}

function isCompatibleWithArrow(word, arrowDir) {
  const vowels = findVowels(word);
  if (vowels.length < 2) return true;
  const penIdx = vowels.length - 2;
  const closed = isSyllableClosed(word, vowels, penIdx);
  if (arrowDir === "left") {
    return closed || vowels[penIdx].acute;
  }
  if (arrowDir === "right") {
    return !vowels[penIdx].acute;
  }
  return true;
}

// Expand a slash-formula token like `mag-r-/l-(→)`, `ig-l/r-(→)`, `hi-/ha-(→)`, `nag-/mag-`
function expandSlashToken(token, rawRoot, entryExMap, corpusMap) {
  const cleanTok = token.replace(/\/\s+/g, "/").trim();

  // Pattern 1: Shared prefix + r/l operator alternation: `mag-r-/l-(→)`, `ig-l/r-(→)`, `-um-r-/l-`, `maN-r-/l-(→)`
  const rlM = cleanTok.match(/^(-?[a-zA-Z]+-)(r-?\/l-|l-?\/r-)(\([←→]\))?$/);
  if (rlM) {
    const basePref = rlM[1];
    const arrow = rlM[3] || "";
    const firstIsR = rlM[2].startsWith("r");
    const forms = firstIsR
      ? [basePref + "r-" + arrow, basePref + "l-" + arrow]
      : [basePref + "l-" + arrow, basePref + "r-" + arrow];
    return [...new Set(forms.map((f) => expandSingleFormula(f, rawRoot, entryExMap, corpusMap)))].join(", ");
  }

  // Pattern 2: Prefix-slash attached to a word like `nag-/magdala`, `mi-/muguwà`, `mag-/nagdáyig`
  const prefWordM = cleanTok.match(/^([a-zA-Z]+-)\/([a-zA-Z]+)([a-zA-ZÀ-ỹ-]+)$/);
  if (prefWordM && !cleanTok.endsWith("-") && !/[←→]/.test(cleanTok)) {
    const p1 = prefWordM[1].slice(0, -1); // e.g. nag
    const w2 = prefWordM[2] + prefWordM[3]; // e.g. magdala
    // Match prefix length of p1 in w2 (e.g. nag / mag -> dala)
    if (w2.length > p1.length) {
      const p2Base = w2.slice(0, p1.length);
      const rest = w2.slice(p1.length);
      if (/^(nag|mag|mi|mu|ni|ma|na|pa|ka|hi|ha)$/i.test(p1) && /^(nag|mag|mi|mu|ni|ma|na|pa|ka|hi|ha)$/i.test(p2Base)) {
        return `${p1}${rest}, ${w2}`;
      }
    }
  }

  // Pattern 3: Pure affix slash alternatives like `hi-/ha-`, `hiN-/haN-(←)`, `pa-/hipa-/hapa-`, `hi-an/ka-an`
  const branches = cleanTok.split("/").map((b) => b.trim()).filter(Boolean);
  const lastBranch = branches[branches.length - 1];
  const sharedArrowM = lastBranch.match(/\(([←→])\)$/);
  const sharedArrow = sharedArrowM ? `(${sharedArrowM[1]})` : "";
  const expanded = branches.map((b, i) => {
    const t = i < branches.length - 1 && sharedArrow && !/[←→]/.test(b) ? b + sharedArrow : b;
    return expandSingleFormula(t, rawRoot, entryExMap, corpusMap);
  });
  return [...new Set(expanded)].join(", ");
}

// Expand a phrase segment (may contain slashes, em-dashes, or multi-word affix phrases)
function expandSegment(seg, rawRoot, entryExMap, corpusMap) {
  let trimmed = seg.replace(/\/\s+/g, "/").trim();
  if (!trimmed) return "";

  // Special case: `-(←). lakin-un` -> two comma-separated items
  if (/^-\([←→]\)\.\s+/.test(trimmed)) {
    const m = trimmed.match(/^-(\([←→]\))\.\s+(.+)$/);
    if (m) {
      return `${expandSingleFormula(m[1], rawRoot, entryExMap, corpusMap)}, ${expandSegment(m[2], rawRoot, entryExMap, corpusMap)}`;
    }
  }

  // Single token containing `/`
  if (!trimmed.includes(" ") && trimmed.includes("/")) {
    return expandSlashToken(trimmed, rawRoot, entryExMap, corpusMap);
  }

  // Multi-word phrase containing `—` or affix tokens + regular words
  if (trimmed.includes(" ")) {
    // `(→) — babuy` or `(←) — mid` -> apply arrow to root and replace both `(→) —`
    const arrowDashM = trimmed.match(/^\(([←→])\)\s+—(.*)$/);
    if (arrowDashM) {
      const shifted = arrowDashM[1] === "←" ? applyLeftShift(rawRoot) : applyRightShift(rawRoot);
      return (shifted + arrowDashM[2]).replace(/—/g, rawRoot).trim();
    }
    // `-du — ug kabúhì` (affix followed by `—`)
    const affixDashM = trimmed.match(/^(-[a-zA-Záíúàìù]+(?:\([←→]\))?)\s+—(.*)$/);
    if (affixDashM) {
      const head = expandSingleFormula(affixDashM[1], rawRoot, entryExMap, corpusMap);
      return (head + affixDashM[2]).replace(/—/g, rawRoot).trim();
    }
    // `(→) walay —(→)` -> deduplicate leading bare arrow when `—(→)` already follows
    trimmed = trimmed.replace(/^\([←→]\)\s+(?=.*—\([←→]\))/, "");

    const words = trimmed.split(/\s+/);
    const out = words.map((w) => {
      if (w === "—") return rawRoot;
      if (w.startsWith("—(") && /[←→]/.test(w)) {
        return expandSingleFormula(w, rawRoot, entryExMap, corpusMap);
      }
      if (w.includes("—")) return w.replace(/—/g, rawRoot);
      if (w.includes("/") && (/-/.test(w) || /[←→]/.test(w))) {
        return expandSlashToken(w, rawRoot, entryExMap, corpusMap).replace(/, /g, " / ");
      }
      if (/[←→]/.test(w) || /^[a-zA-Z]+N-$/.test(w) || /^-/.test(w) || /-$/.test(w) || /^(?:Culu|Cu|r)-/.test(w)) {
        return expandSingleFormula(w, rawRoot, entryExMap, corpusMap);
      }
      return w;
    });
    return out.join(" ");
  }

  return expandSingleFormula(trimmed, rawRoot, entryExMap, corpusMap);
}

// Expand a complete `sec.h` string (comma-separated list of derived forms)
function expandSecHeading(heading, entryHw, entryExMap, corpusMap) {
  const rawRoot = extractPrimaryRoot(entryHw);
  if (!rawRoot) return heading;

  const cleanedHeading = heading
    .replace(/\[verb base \+ \(→\)\]/g, "[verb base with final stress]")
    .replace(/\[verb base \+ \(←\)\]/g, "[verb base with penultimate stress]");

  const segments = cleanedHeading.split(/\s*,\s*/);
  const expanded = [];
  for (const seg of segments) {
    const res = expandSegment(seg, rawRoot, entryExMap, corpusMap);
    if (res) {
      for (const piece of res.split(/\s*,\s*/)) {
        if (piece && !expanded.includes(piece)) expanded.push(piece);
      }
    }
  }
  return expanded.join(", ");
}

// Expand affix/arrow cross-references inside `sense.t` (like `= pa-(→).`, `= -an(←).`, `= MAN-R-(→).`, `= ka-un(→).`)
function expandSenseAffixRefs(text, entryHw, entryExMap, corpusMap) {
  if (!text) return text;
  const rawRoot = extractPrimaryRoot(entryHw);
  if (!rawRoot) return text;

  // Match `= <affix formula>` where formula has hyphens or arrows
  return text.replace(/(=\s*)([A-Za-zÀ-ỹ\-]+\([←→]\)|[A-Za-zÀ-ỹ]*-[A-Za-zÀ-ỹ\-]*(?:\([←→]\))?|\([←→]\))/g, (match, eq, formula) => {
    // Only expand if it looks like a Wolff affix shorthand (not a normal hyphenated word unless it has an arrow)
    const fLower = formula.replace(/([A-Z]+)-R-/, (_, p) => p.toLowerCase() + "-r-").replace(/^MAN-/, "maN-").replace(/^PAN-/, "paN-").replace(/^HIN-/, "hiN-");
    if (!/[←→]/.test(fLower) && !fLower.startsWith("-") && !fLower.endsWith("-") && !/^(?:pa|ma|ka|hi|ha|ig|mag|nag|pag|maN|paN|hiN|tali|sali|Culu|r)-/.test(fLower)) {
      return match;
    }
    const expanded = expandSingleFormula(fLower, rawRoot, entryExMap, corpusMap);
    return eq + expanded;
  });
}

// Build attested word map from an entry's own example sentences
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
            // Prefer accented over unaccented if same key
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

// Main execution
const dryRun = process.argv.includes("--dry-run");
const dict = JSON.parse(zlib.gunzipSync(fs.readFileSync(DICT_PATH)).toString("utf8"));

// Load Wolff's 54,282 attested wordforms as secondary oracle
const corpusMap = new Map();
if (fs.existsSync(WORDFORMS_PATH)) {
  const wf = JSON.parse(fs.readFileSync(WORDFORMS_PATH, "utf8"));
  for (const [plainKey, variants] of Object.entries(wf)) {
    // variants is object { accentedForm: count } or array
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

let secExpandedCount = 0;
let senseRefExpandedCount = 0;
let hwFixedCount = 0;
let leftoverArrowsInSec = 0;
let leftoverAffixOnlyInSec = 0;
const samples = [];
const leftoverSamples = [];

// Fix the 5 non-affix-entry headwords that accidentally included affix/arrow shorthand
const HW_FIXES = {
  "*singit pa-, pa-(←)": "pasingit, pasíngit",
  "apiktǎr -du(←)": "apiktádu",
  "dakdak -an(→)": "dakdakan",
  "hákut(→)₂": "hakut₂",
  "hiyá(←)": "híya",
};

for (const e of dict.entries) {
  if (HW_FIXES[e.hw]) {
    e.hw = HW_FIXES[e.hw];
    hwFixedCount++;
  }

  // Skip expanding derivations for entries that are themselves affix definitions (hw starts/ends with `-` or contains `(←)`/`(→)`)
  const firstHw = e.hw.split(/[,;]/)[0].trim();
  const isAffixEntry = /^[-*]?[a-zA-Z]+-[₀₁₂₃₄₅₆₇₈₉\d]*$|^-|^[^,]+-\(/.test(firstHw) || /[←→]/.test(e.hw);
  if (isAffixEntry) continue;

  const entryExMap = buildEntryExMap(e);

  for (const sec of e.sec || []) {
    if (sec.h) {
      const before = sec.h;
      const after = expandSecHeading(before, e.hw, entryExMap, corpusMap);
      if (after !== before) {
        secExpandedCount++;
        if (samples.length < 60 && (/lakat|búhat|káun|bása|dakù|abut|bantay|agwanta|alsa|bisyu|gámit|hátag|húlay|balintung|walà/.test(e.hw) || samples.length < 25)) {
          samples.push(`${e.hw.padEnd(18)} | ${before.padEnd(28)} -> ${after}`);
        }
        sec.h = after;
      }
      if (/[←→]/.test(sec.h)) {
        leftoverArrowsInSec++;
        if (leftoverSamples.length < 20) leftoverSamples.push(`ARROW: ${e.hw} | ${sec.h}`);
      }
      if (/(?:^|[,\s])(?:-[a-zA-Z]|[a-zA-Z]+-(?=$|[,\s]))/.test(sec.h)) {
        leftoverAffixOnlyInSec++;
        if (leftoverSamples.length < 20) leftoverSamples.push(`EDGE-HYPHEN: ${e.hw} | ${sec.h}`);
      }
    }

    for (const g of sec.g || []) {
      for (const s of g.s || []) {
        if (s.t && (/[←→]/.test(s.t) || /=\s*(?:-[a-z]|[a-z]+-)/i.test(s.t))) {
          const beforeT = s.t;
          const afterT = expandSenseAffixRefs(beforeT, e.hw, entryExMap, corpusMap);
          if (afterT !== beforeT) {
            senseRefExpandedCount++;
            s.t = afterT;
          }
        }
      }
    }
  }
}

console.log({
  dryRun,
  hwFixedCount,
  secExpandedCount,
  senseRefExpandedCount,
  leftoverArrowsInSec,
  leftoverAffixOnlyInSec,
});
console.log("\n=== SAMPLE EXPANSIONS ===");
samples.forEach((s) => console.log(" ", s));

if (leftoverSamples.length) {
  console.log("\n=== LEFTOVERS ===");
  leftoverSamples.forEach((s) => console.log(" ", s));
}

if (!dryRun) {
  const gzBuf = zlib.gzipSync(Buffer.from(JSON.stringify(dict), "utf8"), { level: 9 });
  fs.writeFileSync(DICT_PATH, gzBuf);
  console.log(`\nWrote updated ${DICT_PATH} (${(gzBuf.length / 1024 / 1024).toFixed(2)} MB)`);
}
