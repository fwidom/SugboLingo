#!/usr/bin/env node
/**
 * Synchronizes public/wolff-dict.bin with the remediated 5,000-card VOCAB array in public/index.html:
 *   - Preserves all authentic John U. Wolff (1972) entries, per-verb-group g.vc conjugations, and conjRoles.
 *   - Fixes ALL broken cardMap links (36+ audit-reported + ~15 deep-audit false-substring links + swapped Lessons 1-10 cards).
 *   - Maps all 5 Wolff minimal pairs and all replaced/promoted cards to exact verified Wolff entries or clean w-sup-<rank> entries.
 *   - Refreshes ALL retained supplemental (w-sup-<rank>) entries directly from VOCAB (guaranteeing 0 circumflexes & fresh examples).
 *   - Verifies 100% cardMap coverage (5,000 valid indices) and zero broken target links.
 */

import fs from "fs";
import zlib from "zlib";
import { execSync } from "child_process";
import { REPLACEMENTS_PART_1 } from "./data/dedupe-replacements-part1.mjs";
import { REPLACEMENTS_PART_2 } from "./data/dedupe-replacements-part2.mjs";

const INDEX_HTML_PATH = "public/index.html";
const DICT_BIN_PATH = "public/wolff-dict.bin";

function stripD(s) {
  return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}
function foldWolff(s) {
  return stripD(s)
    .toLowerCase()
    .replace(/[₀₁₂₃₄₅₆₇₈₉†*’'`]/g, "")
    .replace(/o/g, "u")
    .replace(/e/g, "i")
    .trim();
}
function cleanHw(hw) {
  return String(hw || "").split(/[,;]/)[0].replace(/[₀₁₂₃₄₅₆₇₈₉†*]/g, "").trim();
}

const html = fs.readFileSync(INDEX_HTML_PATH, "utf8");
const match = html.match(/const VOCAB_GZ_B64 = "([^"]+)";/);
if (!match) throw new Error("VOCAB_GZ_B64 not found");
const vocab = JSON.parse(zlib.gunzipSync(Buffer.from(match[1], "base64")).toString("utf8"));
if (vocab.length !== 5000) throw new Error(`Expected 5000 VOCAB cards, got ${vocab.length}`);

const wb = JSON.parse(zlib.gunzipSync(fs.readFileSync(DICT_BIN_PATH)).toString("utf8"));
if (!Array.isArray(wb.entries) || !Array.isArray(wb.cardMap) || wb.cardMap.length !== 5000) {
  throw new Error("Unexpected wolff-dict.bin structure");
}

// Build swap-safe headword -> previous Wolff entry ID lookup from git HEAD's VOCAB + cardMap
const prevIdByExactHw = new Map();
const prevIdByPlainHw = new Map();
try {
  const headHtml = execSync("git show HEAD:public/index.html", { maxBuffer: 50 * 1024 * 1024 }).toString("utf8");
  const hm = headHtml.match(/const VOCAB_GZ_B64 = "([^"]+)";/);
  if (hm) {
    const headVocab = JSON.parse(zlib.gunzipSync(Buffer.from(hm[1], "base64")).toString("utf8"));
    const headDictBin = execSync("git show HEAD:public/wolff-dict.bin", { maxBuffer: 50 * 1024 * 1024 });
    const headWb = JSON.parse(zlib.gunzipSync(headDictBin).toString("utf8"));
    for (let i = 0; i < headVocab.length && i < headWb.cardMap.length; i++) {
      const idx = headWb.cardMap[i];
      const entry = idx >= 0 ? headWb.entries[idx] : null;
      if (!entry) continue;
      const oldHw = String(headVocab[i][1] || "");
      prevIdByExactHw.set(oldHw.toLowerCase(), entry.id);
      if (!prevIdByPlainHw.has(stripD(oldHw).toLowerCase())) {
        prevIdByPlainHw.set(stripD(oldHw).toLowerCase(), entry.id);
      }
    }
  }
} catch (_) {
  // Fallback to current wb.cardMap if git HEAD unavailable
}

// Track current cardMap targets by stable entry ID
const cardMapIds = wb.cardMap.map((idx) => (idx >= 0 && wb.entries[idx] ? wb.entries[idx].id : null));

const entryById = new Map();
const nativeEntriesByFold = new Map();
for (const e of wb.entries) {
  entryById.set(e.id, e);
  if (e.sup) continue;
  const fk = foldWolff(cleanHw(e.hw));
  if (!fk) continue;
  if (!nativeEntriesByFold.has(fk)) nativeEntriesByFold.set(fk, []);
  nativeEntriesByFold.get(fk).push(e);
}

// Exact verified Wolff entry ID overrides keyed by VOCAB headword (immune to rank swaps!)
const EXPLICIT_BY_HEADWORD = {
  // 5 Wolff Minimal Pairs + derivatives
  "bása": "w-b-866",
  "basà": "w-b-867",
  "gibása": "w-b-866",
  "nabása": "w-b-866",
  "pagkabása": "w-b-866",
  "mabasà": "w-b-867",
  "walà": "w-walaq",
  "wala": "w-wala",
  "pagkawálà": "w-walaq",
  "tuo": "w-t-2122",
  "túo": "w-t-2123",
  "púnò": "w-puxnuq",
  "punò": "w-p-1929",
  "píso": "w-p-1289",
  "pisò": "w-p-1291",

  // Pronouns, particles & contractions (fixes dyunyur, limpiya, púlung, íning, míng, kay, bísa, bási, káru)
  "íyang": "w-ixya",
  "ákong": "w-aku",
  "nákong": "w-naxkuq",
  "way": "w-walaq",
  "nímong": "w-ixmu",
  "niíning": "w-niixni",
  "kaming": "w-kami",
  "ikaw": "w-ikaw",
  "ikay": "w-ikaw",
  "bísa'g": "w-bisan",
  "básing": "w-baxsin",
  "karoy": "w-karun",
  "tuara": "w-atuxa",
  "óo": "w-uxu",
  "kumusta": "w-kumusta",
  "kon": "w-kun",
  "usa'g": "w-usa",
  "taga": "w-t-113",
  "kanang": "w-kanaq",
  "niánang": "w-niaxnaq",
  "bayà": "w-b-1081",
  "morag": "w-m-774",
  "murag": "w-m-774",

  // Lessons 1-10 promoted / demoted / newly added cards
  "maáyo": "w-m-7",
  "túbig": "w-tuxbig",
  "salámat": "w-s-269",
  "káon": "w-kaxun",
  "kaóna": "w-kaxun",
  "lakaw": "w-l-257",
  "iningles": "w-inglis",
  "kinatsilà": "w-katsixlaq",
  "biktima": "w-b-1224",
  "espéling": "w-i-840",
  "editor": "w-i-50",
  "kapulisan": "w-pulis",
  "núkos": "w-n-259",
  "baróto": "w-baruxtu",
  "kúlon": "w-kuxlun",
  "alingása": "w-a-556",
  "alimpúlos": "w-alimpuxlus",
  "gábon": "w-g-39",

  // Audit-flagged & deep-audit broken links
  "huwébes": "w-h-1259",
  "íbà": "w-i-9",
  "gipangáyò": "w-k-1067",
  "mangáyò": "w-k-1067",
  "pangayóon": "w-k-1067",
  "makapangáyò": "w-k-1067",
  "pagpangáyò": "w-k-1067",
  "manáog": "w-xxnaxug",
  "pagmata": "w-mata",
  "balatían": "w-b-969",
  "magkahiusa": "w-usa",
  "pantawan": "w-pantaw",
  "magámit": "w-g-124",
  "dali-dáli": "w-d-155",
  "panánaw": "w-tan-aw",
  "pagtalikod": "w-t-403",
  "sukad": "w-s-1618",
  "mahalon": "w-m-48",

  // Deep Audit v3 verified homograph cardMap fixes
  "hápit": "w-h-410",
  "hala": "w-hala",
  "tálì": "w-taxliq2",
  "púsò": "w-p-2067",
  "títì": "w-t-1416",
  "sáko": "w-s-227",
  "gángis": "w-g-153",
  "tika": "w-t-1014",
  "túbò": "w-tuxbuq",
  "bagà": "w-bagaq",
  "alágad": "w-alaxgad",
  "kótà": "w-k-2153",
  "abága": "w-abaxga",
  "tígì": "w-t-971",
  "gusò": "w-g-606",
  "tóo": "w-t-2123",
  "táwon": "w-t-860",
  "bátì": "w-b-969",
  "báli": "w-baxli",
  "pastor": "w-p-741",
  "púli": "w-puxli",
  "puyò": "w-p-2145",
  "lúib": "w-l-1279",
  "tínà": "w-t-1203",
  "bangkà": "w-b-659",
  "pásò": "w-p-746",
  "lambò": "w-lambuq",
  "páre": "w-paxri",
  "ólì": "w-uxliq",

  // Deep Audit v3.1 homograph cardMap fixes (caught by audit-wolff-diacritics.mjs)
  "karong": "w-karun",
  "ánà": "w-a-826",
  "tag": "w-t-109",
  "ming": "w-kami",
  "mura": "w-m-774",
  "bukubuko": "w-b-1771",
  "sákong": "w-aku",

  // Deep Audit v4 verified Wolff entries (17 replacements + harmonized homographs)
  "lawod": "w-lawud",
  "kural": "w-kural",
  "katre": "w-k-960",
  "milya": "w-m-543",
  "hulaw": "w-h-1027",
  "binignit": "w-binignit",
  "bagol": "w-bagul",
  "lúok": "w-l-1553",
  "banyera": "w-b-779",
  "kilomkílom": "w-k-1158",
  "kagubkob": "w-k-182",
  "alingugngog": "w-alingugngug",
  "báling": "w-baxling",
  "lampin": "w-l-380",
  "píang": "w-p-898",
  "kúna": "w-k-1828",
  "pungkò": "w-p-1881",
  "latò": "w-latuq",
  "áda": "w-a-129",
  "bág": "w-b-58",
  "kíng": "w-k-1201",
  "márang": "w-maxrang",
  "sálad": "w-s-255",
  "paglabay": "w-l-43",
  "duol": "w-d-1079",
  "tunob": "w-t-2009",
  "kamálig": "w-k-440",
  "mangingisdà": "w-i-697",
  "mananagat": "w-d-33",

  // All-5,000 Wolff counter-check cardMap fixes & standardized headwords
  "labing": "w-labi",
  "kalampósan": "w-l-387",
  "húlaw": "w-h-1027",
  "gangis": "w-g-152",
  "hálin": "w-h-197",
  "batì": "w-b-968",
  "atóa": "w-a-1388",
  "áning": "w-kini",
  "ing": "w-ingun2",
  "habol": "w-habul",
  "lúngag": "w-l-1400",
  "dáot": "w-d-371",
  "eskwelahan": "w-i-783",
  "tuwalya": "w-t-1647",
  "gyud": "w-g-294",
  "gisulat": "w-sulat",
  "násod": "w-n-70",
  "buok": "w-b-2234",
  "banyo": "w-b-780",
  "laki": "w-laki",
  "pulis": "w-pulis",
  "matahom": "w-t-238",
  "negosyo": "w-nigusyu",
  "takos": "w-takus",
  "tígom": "w-t-997",
  "gwápa": "w-g-655",
  "pagláom": "w-l-683",
  "sikwáte": "w-sikwaxti",
  "nakahunàhúnà": "w-hunaqhuxnaq",
  "lángob": "w-l-487",
  "moinom": "w-i-603",
  "hilomon": "w-h-695",
  "lamían": "w-l-355",
};

// Pin all 240 deduplication replacement entries directly to their verified Wolff IDs
for (const [, hw, wid] of [...REPLACEMENTS_PART_1, ...REPLACEMENTS_PART_2]) {
  EXPLICIT_BY_HEADWORD[hw] = wid;
}

// Headwords where Wolff has NO authentic matching entry (only unrelated homographs like siklat/sulíut/púnung/tuna/múmu)
const FORCE_SUP_HEADWORDS = new Set([
  "sikat",
  "tig",
  "talagsaon",
  "salíot",
  "tahong",
  "pungan",
  "estandard",
  "súsing",
  "bahasa",
  "kapunóngan",
  "kaponóngan",
  "túna",
  "momò",
  "mána",
  "Iligan",
]);

function makeSupplementalEntry(card) {
  const [rank, hw, , , enRaw, tlRaw, s1, s2, s3] = card;
  const posMatch = enRaw.match(/^\(([^)]+)\)\s*/);
  const posRaw = posMatch ? posMatch[1] : "n";
  const posShort = posRaw.replace(/\badj\b/g, "a").replace(/\bnoun\b/g, "n").replace(/\bverb\b/g, "v");
  const enClean = enRaw.replace(/^\([^)]+\)\s*/, "").trim();
  const glList = enClean
    .replace(/\s*\([^)]*\)\s*/g, " ")
    .split(/\s*\/\s*/)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 4);

  const examples = [s1, s2, s3]
    .map((s) => {
      const [c, e] = String(s || "").split(" || ");
      return c && e ? { c: c.trim(), e: e.trim() } : null;
    })
    .filter(Boolean);

  const firstLetter = stripD(hw).replace(/[^a-zA-Z]/g, "").charAt(0).toUpperCase() || "A";
  return {
    id: `w-sup-${rank}`,
    hw,
    lt: firstLetter,
    pos: posShort,
    sup: 1,
    gl: glList.length ? glList : [enClean],
    sec: [
      {
        g: [
          {
            p: posShort,
            s: [
              {
                n: "1",
                t: `${enClean}. (Tagalog: ${tlRaw})`,
                ex: examples,
              },
            ],
          },
        ],
      },
    ],
  };
}

const newSupById = new Map();
let explicitNativeCount = 0;
let forcedSupCount = 0;
let preservedByHwCount = 0;

for (let i = 0; i < vocab.length; i++) {
  const card = vocab[i];
  const [rank, hw] = card;

  if (FORCE_SUP_HEADWORDS.has(hw)) {
    const sup = makeSupplementalEntry(card);
    newSupById.set(sup.id, sup);
    cardMapIds[i] = sup.id;
    forcedSupCount++;
    continue;
  }

  if (Object.prototype.hasOwnProperty.call(EXPLICIT_BY_HEADWORD, hw)) {
    const targetId = EXPLICIT_BY_HEADWORD[hw];
    if (!entryById.has(targetId)) {
      throw new Error(`Explicit Wolff entry ${targetId} for "${hw}" (#${rank}) not found in wolff-dict.bin!`);
    }
    cardMapIds[i] = targetId;
    explicitNativeCount++;
    continue;
  }

  // Resolve swap-safely via git HEAD's headword -> Wolff ID mapping
  const prevId =
    prevIdByExactHw.get(hw.toLowerCase()) ||
    prevIdByPlainHw.get(stripD(hw).toLowerCase()) ||
    cardMapIds[i];

  if (prevId && !prevId.startsWith("w-sup-") && entryById.has(prevId)) {
    cardMapIds[i] = prevId;
    preservedByHwCount++;
    continue;
  }

  // Check if there is an exact native Wolff entry by folded headword before creating supplemental
  const fk = foldWolff(hw);
  const nativeHits = nativeEntriesByFold.get(fk);
  if (nativeHits && nativeHits.length === 1 && !nativeHits[0].xr) {
    cardMapIds[i] = nativeHits[0].id;
    preservedByHwCount++;
    continue;
  }

  // Otherwise generate fresh clean supplemental entry for this rank (with zero synthetic conjugations)
  const sup = makeSupplementalEntry(card);
  newSupById.set(sup.id, sup);
  cardMapIds[i] = sup.id;
}

const referencedSupIds = new Set(cardMapIds.filter((id) => id && id.startsWith("w-sup-")));
const finalEntries = [];
const seenIds = new Set();
let removedStaleSup = 0;
let refreshedSup = 0;

for (const e of wb.entries) {
  if (e.sup && e.id.startsWith("w-sup-")) {
    if (newSupById.has(e.id)) {
      finalEntries.push(newSupById.get(e.id));
      seenIds.add(e.id);
      refreshedSup++;
    } else if (!referencedSupIds.has(e.id)) {
      removedStaleSup++;
    } else {
      const supRank = Number(e.id.slice(6));
      if (Number.isInteger(supRank) && supRank >= 1 && supRank <= 5000 && vocab[supRank - 1]) {
        finalEntries.push(makeSupplementalEntry(vocab[supRank - 1]));
        seenIds.add(e.id);
        refreshedSup++;
      }
    }
  } else {
    finalEntries.push(e);
    seenIds.add(e.id);
  }
}

for (const [id, sup] of newSupById.entries()) {
  if (!seenIds.has(id)) {
    finalEntries.push(sup);
    seenIds.add(id);
  }
}

const idToIdx = new Map();
for (let i = 0; i < finalEntries.length; i++) {
  idToIdx.set(finalEntries[i].id, i);
}

const finalCardMap = cardMapIds.map((id, i) => {
  if (id && idToIdx.has(id)) return idToIdx.get(id);
  throw new Error(`Missing Wolff entry for rank #${i + 1} (${vocab[i][1]}), id=${id}`);
});

const outObj = {
  v: wb.v,
  entries: finalEntries,
  cardMap: finalCardMap,
  conjRoles: wb.conjRoles,
};

const gz = zlib.gzipSync(Buffer.from(JSON.stringify(outObj), "utf8"), { level: 9 });
fs.writeFileSync(DICT_BIN_PATH, gz);

console.log("Synced public/wolff-dict.bin successfully:");
console.log({
  totalEntries: finalEntries.length,
  cardMapLength: finalCardMap.length,
  conjRoles: wb.conjRoles.length,
  explicitNativeCount,
  forcedSupCount,
  refreshedSup,
  removedStaleSup,
  gzipBytes: gz.length,
});
