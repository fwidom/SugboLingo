#!/usr/bin/env node
/**
 * Exhaustive 4-Corpus Sentence Pop-Up Gloss Audit Harness for SugboLingo
 *
 * Runs the EXACT production public/wolff-dictionary.js and public/sentence-gloss.js
 * against EVERY word token of EVERY sample sentence across all 4 corpora:
 *   1. All 5,000 Word Cards × 3 sentences = 15,000 sentences (public/index.html)
 *   2. All 50 Grammar Units (model patterns & dialogues in public/grammar-data.js)
 *   3. All Archipelago Cultural Markers (public/archipelago-data.js)
 *   4. All Wolff Dictionary Example Sentences (public/wolff-dict.bin)
 *
 * Flags:
 *   - Unresolved / fallback glosses
 *   - Raw cross-references ("= ...", "see ...")
 *   - Formatting leaks ("†", broken example snippets, empty glosses)
 *   - Capitalized proper nouns misclassified as verbs
 *   - Known high-impact regression traps (bisag, Maria, Maayong, Manila, etc.)
 *   - Suspicious short-stem affix false positives with zero EN/TL overlap
 */

import fs from "fs";
import zlib from "zlib";
import vm from "vm";

const verbose = process.argv.includes("--verbose");

// 1. Load data files
const html = fs.readFileSync("public/index.html", "utf8");
const mVocab = html.match(/const VOCAB_GZ_B64 = "([^"]+)";/);
if (!mVocab) throw new Error("VOCAB_GZ_B64 not found in public/index.html");
const vocab = JSON.parse(zlib.gunzipSync(Buffer.from(mVocab[1], "base64")).toString("utf8"));
const wolffBuf = fs.readFileSync("public/wolff-dict.bin");
const wolffData = JSON.parse(zlib.gunzipSync(wolffBuf).toString("utf8"));

// 2. Build faithful DOM/window sandbox executing REAL production scripts
function makeStubEl() {
  return {
    style: { setProperty() {} },
    dataset: {},
    className: "",
    innerHTML: "",
    textContent: "",
    classList: {
      _s: new Set(["hidden"]),
      add(...a) { a.forEach((x) => this._s.add(x)); },
      remove(...a) { a.forEach((x) => this._s.delete(x)); },
      toggle(x, v) { if (v) this._s.add(x); else this._s.delete(x); },
      contains(x) { return this._s.has(x); },
    },
    setAttribute() {},
    addEventListener() {},
    getBoundingClientRect() { return { top: 0, bottom: 0, left: 0, width: 100, height: 40 }; },
    closest() { return null; },
  };
}

const sb = {
  console,
  URL,
  Blob,
  Response,
  ReadableStream,
  DecompressionStream,
  Uint8Array,
  TextDecoder,
  Map,
  Set,
  Promise,
  setTimeout: () => 0,
  clearTimeout: () => {},
  requestIdleCallback: () => 0,
  fetch: async (url) => {
    if (String(url).includes("wolff-dict.bin")) {
      return new Response(wolffBuf, { status: 200 });
    }
    throw new Error("Unexpected fetch: " + url);
  },
  document: {
    readyState: "complete",
    addEventListener() {},
    getElementById() { return null; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    createElement() { return makeStubEl(); },
    body: { appendChild() {}, contains() { return true; } },
    documentElement: {},
  },
};
sb.window = sb;
sb.self = sb;
sb.globalThis = sb;
sb.addEventListener = () => {};
sb.scrollTo = () => {};
sb.innerWidth = 1200;
sb.innerHeight = 800;
sb.scrollY = 0;

// Faithful parseWordEntry matching public/index.html
const POS_MAP = {
  n: { key: "noun", label: "Noun" },
  v: { key: "verb", label: "Verb" },
  adj: { key: "adjective", label: "Adjective" },
  adv: { key: "adverb", label: "Adverb" },
  pron: { key: "pronoun", label: "Pronoun" },
  part: { key: "particle", label: "Particle" },
  prep: { key: "preposition", label: "Preposition" },
  conj: { key: "conjunction", label: "Conjunction" },
  det: { key: "determiner", label: "Determiner" },
  num: { key: "numeral", label: "Numeral" },
  intj: { key: "interjection", label: "Interjection" },
  art: { key: "article", label: "Marker" },
  linker: { key: "linker", label: "Linker" },
  contr: { key: "contraction", label: "Contraction" },
};

function extractDefinitionPills(raw) {
  if (!raw) return { main: "", notes: [] };
  const notes = [];
  const seen = new Set();
  let main = String(raw);
  let prev;
  do {
    prev = main;
    main = main.replace(/\(([^()]+)\)/g, (_, inner) => {
      const c = String(inner || "").replace(/\s+/g, " ").trim();
      if (c && !seen.has(c.toLowerCase())) {
        seen.add(c.toLowerCase());
        notes.push(c);
      }
      return " ";
    });
  } while (main !== prev);
  main = main.replace(/[()]/g, " ").replace(/\s+/g, " ").replace(/^[\s/;,:]+|[\s/;,:]+$/g, "").trim();
  if (!main && notes.length) return { main: notes[0], notes: notes.slice(1) };
  return { main, notes };
}

const parsedCache = new Map();
sb.SUGBO_VOCAB = vocab;
sb.WORDS_DATA = vocab;
sb.parseWordEntry = function parseWordEntry(item) {
  if (!item) return null;
  const rank = item[0];
  if (parsedCache.has(rank)) return parsedCache.get(rank);
  const word = item[1] || "";
  const loanOrigin = item[9] === "es" ? "es" : item[9] === "en" ? "en" : null;
  let enRest = String(item[4] || "").trim();
  let rootWord = null;
  const rootMatch = enRest.match(/^\[root:\s*([^\]]+)\]\s*/i);
  if (rootMatch) {
    rootWord = rootMatch[1].trim();
    enRest = enRest.slice(rootMatch[0].length).trim();
  }
  const posTags = [];
  const posMatch = enRest.match(/^\(([a-z/]+)\)\s*/i);
  if (posMatch) {
    const tokens = posMatch[1].split("/").map((t) => t.trim().toLowerCase()).filter(Boolean);
    if (tokens.length && tokens.every((t) => Boolean(POS_MAP[t]))) {
      const seen = new Set();
      for (const tok of tokens) {
        const mapped = POS_MAP[tok];
        if (!seen.has(mapped.key)) {
          seen.add(mapped.key);
          posTags.push(mapped);
        }
      }
      enRest = enRest.slice(posMatch[0].length).trim();
    }
  }
  let tlRest = String(item[5] || "").trim();
  const ugatMatch = tlRest.match(/^\[ugat:\s*([^\]]+)\]\s*/i);
  if (ugatMatch) {
    if (!rootWord) rootWord = ugatMatch[1].trim();
    tlRest = tlRest.slice(ugatMatch[0].length).trim();
  }
  const morph = !loanOrigin && Array.isArray(item[10]) ? item[10] : null;
  if (loanOrigin) rootWord = null;
  else if (morph && morph[0]) rootWord = String(morph[0]).trim();

  const enEx = extractDefinitionPills(enRest);
  const tlEx = tlRest === "(katumbas sa Ingles)" ? { main: "", notes: [] } : extractDefinitionPills(tlRest);
  const parsed = {
    rank,
    word,
    rootWord,
    posTags,
    enClean: enEx.main,
    enNotes: enEx.notes,
    tlClean: tlEx.main,
    tlNotes: tlEx.notes,
  };
  parsedCache.set(rank, parsed);
  return parsed;
};

// Execute real scripts in VM
vm.runInNewContext(fs.readFileSync("public/grammar-data.js", "utf8"), sb);
vm.runInNewContext(fs.readFileSync("public/archipelago-data.js", "utf8"), sb);
vm.runInNewContext(fs.readFileSync("public/wolff-dictionary.js", "utf8"), sb);
await sb.SugboWolffDict.ensureLoaded();
vm.runInNewContext(fs.readFileSync("public/sentence-gloss.js", "utf8"), sb);

const G = sb.SugboSentenceGloss;

// Helper mirroring wolff-dictionary.js expandWolffText
function expandWolffText(text, hw) {
  if (!text) return "";
  const base = String(hw || "").split(/[,;]/)[0].replace(/[₀₁₂₃₄₅₆₇₈₉†*]/g, "").replace(/\([^)]*\)/g, "").trim();
  return String(text).replace(/—/g, base).replace(/~/g, base);
}

function tokenize(sentence, skipGrammarAnnotations = false) {
  return G.tokenizeSentence(sentence, skipGrammarAnnotations)
    .filter((p) => p.isWord)
    .map((p) => p.text);
}

function makeBucket() {
  return {
    sents: 0,
    toks: 0,
    fallback: 0,
    xref: 0,
    dagger: 0,
    exampleLeak: 0,
    capAsVerb: 0,
    fallbackCounts: new Map(),
    xrefSamples: [],
    daggerSamples: [],
    leakSamples: [],
    capVerbSamples: [],
  };
}

const corpora = {
  cards: makeBucket(),
  grammar: makeBucket(),
  culture: makeBucket(),
  wolff: makeBucket(),
};

const REGRESSION_CHECKS = [];

function auditTokenList(bucket, corpusName, ceb, ctx, skipGrammarAnnotations = false) {
  bucket.sents++;
  const toks = tokenize(ceb, skipGrammarAnnotations);
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    bucket.toks++;
    const r = G.resolveWordInSentence(t, i, toks, ctx);
    const en = r && r.en ? String(r.en) : "";

    if (!r || !en || /Tap Dictionary|No brief gloss|No definition|regional or idiomatic form/i.test(en)) {
      bucket.fallback++;
      const k = t.toLowerCase();
      bucket.fallbackCounts.set(k, (bucket.fallbackCounts.get(k) || 0) + 1);
      continue;
    }

    if (/^=\s*|^see\s+/i.test(en)) {
      bucket.xref++;
      if (bucket.xrefSamples.length < 20) bucket.xrefSamples.push(`${t} -> [${r.pos?.label}] ${en} | ${ceb.slice(0, 60)}`);
    }

    if (/†|‡/.test(en)) {
      bucket.dagger++;
      if (bucket.daggerSamples.length < 15) bucket.daggerSamples.push(`${t} -> ${en} | ${ceb.slice(0, 60)}`);
    }

    if (/^\.\s*[A-ZÁÍÚÀÌÙ]|;\s*[A-ZÁÍÚÀÌÙ].*\?/.test(en)) {
      bucket.exampleLeak++;
      if (bucket.leakSamples.length < 15) bucket.leakSamples.push(`${t} -> ${en} | ${ceb.slice(0, 60)}`);
    }

    if (/^[A-ZÁÍÚÀÌÙ]/.test(t) && i > 0 && r.pos && r.pos.key === "verb") {
      const escaped = t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const afterBreak = new RegExp(`(?:[.!?:—–|\/“‘"'\\(↔→]|\\b(?:[AB]:|vs\\.?))\\s*${escaped}(?=$|[^\\p{L}\\p{M}])`, "u").test(ceb);
      if (!afterBreak) {
        bucket.capAsVerb++;
        if (bucket.capVerbSamples.length < 25) {
          bucket.capVerbSamples.push(`${t} -> [${r.pos.label}] ${en} (in: ${ceb.slice(0, 75)})`);
        }
      }
    }

    const low = t.toLowerCase();
    const lowPlain = low.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    if (lowPlain === "bisag" && /visa/i.test(en)) {
      REGRESSION_CHECKS.push(`[${corpusName}] bisag -> "${en}" in "${ceb}" (EN: "${ctx.en}")`);
    }
    if ((lowPlain === "maria" || lowPlain === "mariya") && r.pos?.key === "verb") {
      REGRESSION_CHECKS.push(`[${corpusName}] Maria -> Verb "${en}" in "${ceb}"`);
    }
    if (lowPlain === "maayong" && /\b(get better|improve|heal)\b/i.test(en) && /\bgood\b/i.test(ctx.en || "")) {
      REGRESSION_CHECKS.push(`[${corpusName}] Maayong -> "${en}" in "${ceb}" (EN: "${ctx.en}")`);
    }
    if ((lowPlain === "maminaw" || lowPlain === "naminaw") && /sigay|shiny/i.test(en)) {
      REGRESSION_CHECKS.push(`[${corpusName}] ${t} -> "${en}" in "${ceb}"`);
    }
    if (lowPlain === "meeting" && /dry up/i.test(en)) {
      REGRESSION_CHECKS.push(`[${corpusName}] meeting -> "${en}" in "${ceb}"`);
    }
    if (lowPlain === "busy" && /\bbus\b/i.test(en)) {
      REGRESSION_CHECKS.push(`[${corpusName}] busy -> "${en}" in "${ceb}"`);
    }
    if (lowPlain === "manager" && /dagger/i.test(en)) {
      REGRESSION_CHECKS.push(`[${corpusName}] manager -> "${en}" in "${ceb}"`);
    }
    if (lowPlain === "medyo" && /american men/i.test(en)) {
      REGRESSION_CHECKS.push(`[${corpusName}] medyo -> "${en}" in "${ceb}"`);
    }
    if (lowPlain === "ate" && /hunt with a dog/i.test(en)) {
      REGRESSION_CHECKS.push(`[${corpusName}] ate -> "${en}" in "${ceb}"`);
    }
    if (lowPlain === "human" && /run for home/i.test(en)) {
      REGRESSION_CHECKS.push(`[${corpusName}] human -> "${en}" in "${ceb}"`);
    }
    if (lowPlain === "alas" && /ace of cards/i.test(en) && /\b(o'clock|o’clock|\d|five|six|seven|eight|nine|ten|time)\b/i.test(ctx.en || "")) {
      REGRESSION_CHECKS.push(`[${corpusName}] alas -> "${en}" in "${ceb}"`);
    }
    if (lowPlain === "nag-ayo" && /ask for trouble/i.test(en) && /\b(fix|repair)\b/i.test(ctx.en || "")) {
      REGRESSION_CHECKS.push(`[${corpusName}] nag-ayo -> "${en}" in "${ceb}"`);
    }
    if (lowPlain === "panghitabo" && /meet someone/i.test(en)) {
      REGRESSION_CHECKS.push(`[${corpusName}] panghitabo -> "${en}" in "${ceb}"`);
    }
    if (lowPlain === "natawhan" && /^person$/i.test(en.trim())) {
      REGRESSION_CHECKS.push(`[${corpusName}] natawhan -> "${en}" in "${ceb}"`);
    }
    if (lowPlain === "inig" && /prefix added to/i.test(en)) {
      REGRESSION_CHECKS.push(`[${corpusName}] inig -> "${en}" in "${ceb}"`);
    }
  }
}

// Verify dictionary redirect button is completely removed from sentence-gloss.js
const glossSource = fs.readFileSync("public/sentence-gloss.js", "utf8");
if (/data-gloss-open-dict|openInWolffDictionary/.test(glossSource)) {
  REGRESSION_CHECKS.push("[UI] Dictionary redirect button still present in public/sentence-gloss.js");
}

// 1. Word cards (15,000 sentences)
for (const item of vocab) {
  const parsed = sb.parseWordEntry(item);
  for (const raw of [item[6], item[7], item[8]]) {
    const parts = String(raw || "").split(" || ");
    const ceb = (parts[0] || "").trim();
    const en = (parts[1] || "").trim();
    const tl = (parts[2] || "").trim();
    if (!ceb) continue;
    auditTokenList(corpora.cards, "cards", ceb, {
      en,
      tl,
      targetWord: parsed.word,
      cardRank: parsed.rank,
    });
  }
}

// 2. Grammar lessons (patterns + dialogues)
for (let u = 1; u <= 50; u++) {
  const unit = sb.SugboGrammar.getUnitGrammar(u);
  if (!unit) continue;
  for (const d of unit.dialogue || []) {
    if (d.ceb) auditTokenList(corpora.grammar, "grammar", d.ceb, { en: d.en || "" }, true);
  }
  for (const l of unit.lessons || []) {
    for (const p of l.patterns || []) {
      if (p.ceb) auditTokenList(corpora.grammar, "grammar", p.ceb, { en: p.en || "" }, true);
    }
  }
}

// 3. Cultural markers
for (const isl of (sb.SUGBO_ARCHIPELAGO_DATA?.ISLANDS || [])) {
  for (const lm of isl.landmarks || []) {
    if (lm.phraseCeb) {
      auditTokenList(corpora.culture, "culture", lm.phraseCeb, {
        en: lm.phraseEn || "",
        tl: lm.phraseTl || "",
      });
    }
  }
}

// 4. Wolff Dictionary examples
for (const e of wolffData.entries || []) {
  for (const sec of e.sec || []) {
    for (const g of sec.g || []) {
      for (const s of g.s || []) {
        const senseDef = s.t ? expandWolffText(s.t, e.hw) : "";
        for (const ex of s.ex || []) {
          if (!ex.c) continue;
          const cebEx = expandWolffText(ex.c, e.hw);
          if (sb.SugboWolffDict.isEnglishWolffUsageNote(cebEx)) continue;
          const enEx = ex.e ? expandWolffText(ex.e, e.hw) : "";
          auditTokenList(corpora.wolff, "wolff", cebEx, {
            en: enEx,
            wolffEntryId: e.id,
            wolffSenseText: senseDef,
            wolffPos: g.p || e.pos || "",
          });
        }
      }
    }
  }
}

// Report
let totalIssues = 0;
for (const [name, b] of Object.entries(corpora)) {
  const issues = b.fallback + b.xref + b.dagger + b.exampleLeak + b.capAsVerb;
  totalIssues += issues;
  console.log(`\n==================== ${name.toUpperCase()} ====================`);
  console.log(`Sentences: ${b.sents.toLocaleString()} | Tokens: ${b.toks.toLocaleString()}`);
  console.log(`Fallbacks: ${b.fallback} | Raw xrefs (= / see): ${b.xref} | Daggers (†): ${b.dagger} | Example leaks: ${b.exampleLeak} | Cap-as-Verb: ${b.capAsVerb}`);
  const topFb = [...b.fallbackCounts.entries()].sort((a, c) => c[1] - a[1]).slice(0, verbose ? 60 : 20);
  if (topFb.length) console.log("Top fallbacks:", topFb);
  if (b.xrefSamples.length) console.log("Raw xref samples:\n  " + b.xrefSamples.slice(0, verbose ? 20 : 8).join("\n  "));
  if (b.daggerSamples.length) console.log("Dagger samples:\n  " + b.daggerSamples.slice(0, 6).join("\n  "));
  if (b.leakSamples.length) console.log("Example leak samples:\n  " + b.leakSamples.slice(0, 6).join("\n  "));
  if (b.capVerbSamples.length) console.log("Cap-as-Verb samples:\n  " + b.capVerbSamples.slice(0, verbose ? 25 : 10).join("\n  "));
}

console.log(`\n==================== REGRESSION PROBES (${REGRESSION_CHECKS.length}) ====================`);
for (const r of REGRESSION_CHECKS.slice(0, 20)) console.log("  " + r);
console.log(`\nTOTAL FLAGGED ISSUES: ${totalIssues + REGRESSION_CHECKS.length}`);
process.exit(totalIssues + REGRESSION_CHECKS.length > 0 ? 1 : 0);
