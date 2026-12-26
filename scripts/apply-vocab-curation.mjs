import fs from 'fs';
import zlib from 'zlib';
import { CURATED_PART_A } from './curated-unit1-a.mjs';
import { CURATED_PART_B } from './curated-unit1-b.mjs';

const INDEX_PATH = 'public/index.html';
const CURATED = { ...CURATED_PART_A, ...CURATED_PART_B };

const strip = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

function cleanRawSentence(raw) {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .replace(/Ê/g, ' ')
    .replace(/\b(w)ala\?y\b/gi, "$1ala'y")
    .replace(/&quot;/gi, '"')
    .replace(/\s+\bquot\b\s*/gi, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function formatBilingual(ceb, en, tl) {
  return `${ceb.trim()} || ${en.trim()} || ${tl.trim()}`;
}

function extractWolffEmbeddedSentence(rawEn) {
  // Some Wolff dictionary definitions contain authentic Cebuano + English example sentences
  // e.g. "Kanus-a ka man mubálik? When will you come back?"
  const m = String(rawEn || '').match(
    /([A-ZÁÉÍÓÚÀÈÌÒÙ][a-záéíóúàèìòùñ\-]+(?:\s+[^\s?!.,]+){2,12}[?!])\s+([A-Z][a-zA-Z'’\-]+(?:\s+[^\s?!.,;]+){2,14}[?!.])/
  );
  if (!m) return null;
  const ceb = m[1].trim();
  const en = m[2].trim();
  if (ceb.length < 12 || ceb.length > 110 || en.length < 10 || en.length > 120) return null;
  return `${ceb} — ${en}`;
}

const html = fs.readFileSync(INDEX_PATH, 'utf8');
const match = html.match(/const VOCAB_GZ_B64 = "([^"]+)";/);
if (!match) {
  throw new Error('Could not locate VOCAB_GZ_B64 in public/index.html');
}

const vocab = JSON.parse(zlib.gunzipSync(Buffer.from(match[1], 'base64')).toString('utf8'));
console.log(`Loaded ${vocab.length} entries from VOCAB_GZ_B64`);

// Step 1: Apply curated definitions + 3 bilingual (CEB || EN || TL) sentences first
let curatedApplied = 0;
let cleanedTextCount = 0;
let swappedFixed = 0;

for (const entry of vocab) {
  const rank = entry[0];
  if (CURATED[rank]) {
    const c = CURATED[rank];
    if (c.en) entry[4] = c.en;
    if (c.tl) entry[5] = c.tl;
    entry[6] = formatBilingual(c.s[0][0], c.s[0][1], c.s[0][2]);
    entry[7] = formatBilingual(c.s[1][0], c.s[1][1], c.s[1][2]);
    entry[8] = formatBilingual(c.s[2][0], c.s[2][1], c.s[2][2]);
    curatedApplied++;
    continue;
  }

  // Clean encoding/HTML glitches on existing sentences
  for (const idx of [6, 7, 8]) {
    if (!entry[idx]) continue;
    const before = entry[idx] || '';
    let cleaned = cleanRawSentence(before);

    // Un-swap any reversed CEB/TL sentence pairs
    const tlMatch = cleaned.match(/^(.*?)\s*\(TL:\s*([\s\S]+?)\)\s*$/);
    if (tlMatch) {
      const left = tlMatch[1].trim();
      const right = tlMatch[2].trim();
      if (
        /\bay\b/i.test(left) &&
        !/\bay\b/i.test(right) &&
        /\b(kini|usa ka|dili|nga|kaayo|busa|ingon|nahimong|gisugyot)\b/i.test(right)
      ) {
        cleaned = `${right} (TL: ${left})`;
        swappedFixed++;
      }
    }

    if (cleaned !== before) {
      entry[idx] = cleaned;
      cleanedTextCount++;
    }
  }
}

// Step 2: Build inverted index of all clean, human-translated sentences across the entire corpus
// (including our brand-new 300+ curated bilingual sentences!) so Ranks 101-4693 can receive
// an authentic, non-duplicate 3rd sample sentence whenever available!
const sentPool = new Map(); // normalized ceb -> { formatted, ceb, hasBoth }
const addToPool = (formatted) => {
  if (!formatted) return;
  const bi = formatted.split(' || ');
  let ceb = '';
  let hasBoth = false;
  if (bi.length === 3) {
    ceb = bi[0].trim();
    hasBoth = true;
  } else {
    const tlMatch = formatted.match(/^(.*?)\s*\(TL:\s*([\s\S]+?)\)\s*$/);
    const dashIdx = formatted.indexOf(' — ');
    if (tlMatch) ceb = tlMatch[1].trim();
    else if (dashIdx !== -1) ceb = formatted.slice(0, dashIdx).trim();
    else return; // skip untranslated bare corpus snippets
  }
  if (ceb.length < 12 || ceb.length > 135) return;
  if (/\b(tae|piste|yawa|iyot|salamin unsay|Thomas siyensiya)\b/i.test(formatted)) return;
  const key = strip(ceb);
  const existing = sentPool.get(key);
  if (!existing || (hasBoth && !existing.hasBoth)) {
    sentPool.set(key, { formatted, ceb, hasBoth });
  }
};

for (const entry of vocab) {
  for (const idx of [6, 7, 8]) {
    if (entry[idx]) addToPool(entry[idx]);
  }
}

const wordToSents = new Map();
for (const item of sentPool.values()) {
  const toks = new Set(strip(item.ceb).match(/[a-z]+/g) || []);
  for (const tok of toks) {
    if (!wordToSents.has(tok)) wordToSents.set(tok, []);
    wordToSents.get(tok).push(item);
  }
}
// Prioritize curated bilingual sentences (both EN + TL) first!
for (const arr of wordToSents.values()) {
  arr.sort((a, b) => Number(b.hasBoth) - Number(a.hasBoth) || a.ceb.length - b.ceb.length);
}

const getCebKey = (s) => {
  if (!s) return '';
  if (s.includes(' || ')) return strip(s.split(' || ')[0]);
  return strip(s.split(' (TL:')[0].split(' — ')[0]);
};

let addedThirdFromPool = 0;
let addedThirdFromWolff = 0;
let dedupedSecond = 0;

for (const entry of vocab) {
  const rank = entry[0];
  if (CURATED[rank]) continue;

  const wNorm = strip(entry[1]);
  const s1Key = getCebKey(entry[6]);
  let s2Key = getCebKey(entry[7]);
  const cands = wordToSents.get(wNorm) || [];

  // Deduplicate if S1 and S2 are identical
  if (s1Key && s2Key && s1Key === s2Key) {
    const repl = cands.find((c) => strip(c.ceb) !== s1Key);
    if (repl) {
      entry[7] = repl.formatted;
      s2Key = strip(repl.ceb);
      dedupedSecond++;
    }
  }

  // Add authentic 3rd sentence if not yet present
  if (!entry[8]) {
    const used = new Set([s1Key, s2Key].filter(Boolean));
    const third = cands.find((c) => !used.has(strip(c.ceb)));
    if (third) {
      entry[8] = third.formatted;
      addedThirdFromPool++;
    } else {
      const wolff = extractWolffEmbeddedSentence(entry[4]);
      if (wolff && !used.has(getCebKey(wolff))) {
        entry[8] = wolff;
        addedThirdFromWolff++;
      }
    }
  }
}

// Re-encode VOCAB_GZ_B64
const jsonStr = JSON.stringify(vocab);
const gzB64 = zlib.gzipSync(Buffer.from(jsonStr, 'utf8'), { level: 9 }).toString('base64');
const updatedHtml = html.replace(
  /const VOCAB_GZ_B64 = "[^"]+";/,
  `const VOCAB_GZ_B64 = "${gzB64}";`
);

fs.writeFileSync(INDEX_PATH, updatedHtml, 'utf8');

const verifyVocab = JSON.parse(zlib.gunzipSync(Buffer.from(gzB64, 'base64')).toString('utf8'));
const totalWith3 = verifyVocab.filter((v) => v[8] && v[8].trim()).length;
const totalBilingualSents = verifyVocab.reduce(
  (acc, v) => acc + [v[6], v[7], v[8]].filter((s) => s && s.includes(' || ')).length,
  0
);

console.log({
  entriesVerified: verifyVocab.length,
  curatedApplied,
  cleanedTextCount,
  swappedFixed,
  dedupedSecond,
  addedThirdFromPool,
  addedThirdFromWolff,
  totalEntriesWith3Sentences: totalWith3,
  totalBilingualEnTlSentences: totalBilingualSents,
  newBase64KB: Math.round(gzB64.length / 1024),
});
