#!/usr/bin/env node
/**
 * Full 5,000-Card Deduplication & Wolff (1972) / Bunye & Yap (1971) Linguistic Audit
 *
 * 1. Replaces all 240 duplicate/junk card slots (3-vowel/5-vowel doublets like morag/murag,
 *    padung/padong, pirme/permi/pirmi, uy/oy/úe/ói/úi, hyphen/apostrophe/glide duplicates,
 *    and intervocalic L-drop duplicates like búlan/búwan, ulan/uwan, dúlà/dúwà, hulat/huwat)
 *    with 240 brand-new, authentic everyday spoken Cebuano words directly from John U. Wolff (1972).
 * 2. Preserves ALL genuine Wolff minimal pairs (bása/basà, walà/wala, púnò/punò, tuo/túo,
 *    píso/pisò, tábang/tab-ang, túyò/tóyo, luy-a/lúya, púsò/póso, tóno/tunò, dágom/dag-om, etc.).
 * 3. Standardizes surviving lower-rank cards to modern 5-vowel spoken Cebuano and adds helpful
 *    variant notes (e.g., morag -> also spelled 'murag') in their glosses.
 * 4. Fixes Wolff-proven headword diacritic errors (#1672 habol "blanket" vs hábol "dull",
 *    #1514 lúngag "dig a hole", #3792 dáot "destroy").
 * 5. Bumps SW/script cache versions (v134 / ?v=20).
 */

import fs from "fs";
import zlib from "zlib";
import { REPLACEMENTS_PART_1 } from "./data/dedupe-replacements-part1.mjs";
import { REPLACEMENTS_PART_2 } from "./data/dedupe-replacements-part2.mjs";

const INDEX_HTML_PATH = "public/index.html";
const SW_PATH = "public/sugbolingo-sw.js";

const html = fs.readFileSync(INDEX_HTML_PATH, "utf8");
const m = html.match(/const VOCAB_GZ_B64 = "([^"]+)";/);
if (!m) throw new Error("VOCAB_GZ_B64 not found in public/index.html");

const vocab = JSON.parse(zlib.gunzipSync(Buffer.from(m[1], "base64")).toString("utf8"));
if (vocab.length !== 5000) throw new Error(`Expected 5000 cards, got ${vocab.length}`);

// 1. Replace all 240 duplicate/junk slots with verified Wolff entries
const allReplacements = [...REPLACEMENTS_PART_1, ...REPLACEMENTS_PART_2];
if (allReplacements.length !== 240) {
  throw new Error(`Expected 240 replacements, got ${allReplacements.length}`);
}

let replacedCount = 0;
for (const [rank, hw, wid, en, tl, s1, s2, s3] of allReplacements) {
  const row = vocab[rank - 1];
  if (!row || row[0] !== rank) throw new Error(`Rank mismatch at #${rank}`);
  vocab[rank - 1] = [rank, hw, row[2], row[3], en, tl, s1, s2, s3];
  replacedCount++;
}

// Helper to safely replace a token inside a Cebuano sentence (only the CEB part before first ||)
function replaceCebWordInRow(row, oldWord, newWord) {
  const esc = oldWord.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`(?<![\\p{L}\\p{M}])${esc}(?![\\p{L}\\p{M}])`, "giu");
  for (let i = 6; i <= 8; i++) {
    if (typeof row[i] !== "string" || !row[i].includes("||")) continue;
    const parts = row[i].split("||");
    parts[0] = parts[0].replace(re, (match) => {
      if (match[0] === match[0].toUpperCase() && match[0] !== match[0].toLowerCase()) {
        return newWord[0].toUpperCase() + newWord.slice(1);
      }
      return newWord;
    });
    row[i] = parts.join("||");
  }
}

// 2. Standardize surviving lower-rank cards to modern 5-vowel / standard Cebuano
const STANDARDIZE_HW = [
  [117, "gyod", "gyud"],
  [256, "gisuwat", "gisulat"],
  [295, "násud", "násod"],
  [416, "book", "buok"],
  [572, "banyu", "banyo"],
  [631, "lake", "laki"],
  [637, "polis", "pulis"],
  [672, "matahum", "matahom"],
  [1191, "nigosyo", "negosyo"],
  [1533, "takus", "takos"],
  [1552, "tígum", "tígom"],
  [1964, "guwápa", "gwápa"],
  [2010, "pagláum", "pagláom"],
  [2043, "sikwáti", "sikwáte"],
  [2419, "nakahunà-húnà", "nakahunàhúnà"],
  [2640, "lángub", "lángob"],
  [3050, "muinom", "moinom"],
  [3596, "hilumon", "hilomon"],
  [3611, "lamí-an", "lamían"],
  // Wolff-proven headword diacritic corrections:
  [1672, "hábol", "habol"],   // Wolff habul₁ = blanket (hábul₂ = dull/blunt!)
  [1514, "lungag", "lúngag"], // Wolff lúngag (v) = dig/bore a hole
  [3792, "daot", "dáot"],     // Wolff dáut (v) = destroy/make inoperative
];

let stdCount = 0;
for (const [rank, oldHw, newHw] of STANDARDIZE_HW) {
  const row = vocab[rank - 1];
  if (row[1] === oldHw) {
    row[1] = newHw;
    replaceCebWordInRow(row, oldHw, newHw);
    if (rank === 3792) replaceCebWordInRow(row, "pagdaot", "pagdáot");
    stdCount++;
  } else if (row[1] === newHw) {
    // Already standardized (idempotent)
    replaceCebWordInRow(row, oldHw, newHw);
  }
}

// 3. Add helpful variant notes to key surviving cards so learners recognize common alternate spellings
const VARIANT_NOTES = [
  [117, "also spelled 'gyod' or 'jud'"],
  [172, "also spelled 'eskuylahan'"],
  [177, "also spelled 'pud'"],
  [256, "spoken: 'gisuwat'"],
  [286, "spoken: 'búwan'"],
  [454, "spoken: 'suwat'"],
  [458, "spoken: 'búwak'"],
  [467, "also spelled 'oy'"],
  [477, "spoken: 'uwan'"],
  [496, "also spelled 'murag'"],
  [543, "spoken: 'tigúwang'"],
  [724, "spoken: 'iláwom'"],
  [814, "also spelled 'pirmi' or 'permi'"],
  [823, "also spelled 'mura'"],
  [1197, "spoken: 'dúwà'"],
  [1841, "also spelled 'padong'"],
  [1847, "spoken: 'bás'"],
  [2125, "spoken: 'huwat'"],
  [2535, "spoken: 'pahúway'"],
];

let noteCount = 0;
for (const [rank, note] of VARIANT_NOTES) {
  const row = vocab[rank - 1];
  if (!row[4].toLowerCase().includes(note.split("'")[1].toLowerCase())) {
    if (row[4].endsWith(")")) {
      row[4] = row[4].slice(0, -1) + `; ${note})`;
    } else {
      row[4] = `${row[4]} (${note})`;
    }
    noteCount++;
  }
}

// 4. Write updated VOCAB_GZ_B64 back to public/index.html & bump ?v=20
const gz = zlib.gzipSync(Buffer.from(JSON.stringify(vocab), "utf8"), { level: 9 });
const b64 = gz.toString("base64");
let newHtml = html.replace(
  /const VOCAB_GZ_B64 = "[^"]+";/,
  `const VOCAB_GZ_B64 = "${b64}";`
);
newHtml = newHtml.replace(/\?v=19\b/g, "?v=20");
fs.writeFileSync(INDEX_HTML_PATH, newHtml, "utf8");

// 5. Bump service worker cache version to v134 and script query to ?v=20
let sw = fs.readFileSync(SW_PATH, "utf8");
sw = sw.replace(/sugbolingo-shell-v\d+/g, "sugbolingo-shell-v134");
sw = sw.replace(/\?v=19\b/g, "?v=20");
fs.writeFileSync(SW_PATH, sw, "utf8");

console.log(`✅ Deduplication & Wolff Audit applied:`);
console.log(`   - Replaced ${replacedCount} duplicate/junk slots with authentic Wolff Cebuano entries`);
console.log(`   - Standardized ${stdCount} surviving headwords + Wolff diacritic fixes (#1672 habol, #1514 lúngag, #3792 dáot)`);
console.log(`   - Added ${noteCount} spoken/spelling variant notes to surviving cards`);
console.log(`   - Compressed VOCAB_GZ_B64: ${b64.length.toLocaleString()} bytes (5,000 cards)`);
console.log(`   - Bumped cache versions: ?v=20 / sugbolingo-shell-v134`);
