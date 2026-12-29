#!/usr/bin/env node
/**
 * Synchronizes public/wolff-dict.bin with the remediated 5,000-card VOCAB array in public/index.html:
 *   - Preserves all authentic John U. Wolff (1972) entries and conjRoles.
 *   - Removes stale supplemental entries (w-sup-<rank>) for replaced/removed cards and updates
 *     supplemental entries for repaired cards.
 *   - Maps every one of the 132 replaced cards + 5 disambiguated minimal pairs + fixed cards to the
 *     exact right Wolff entry (by headword + sense match) or a clean supplemental w-sup-<rank> entry.
 *   - Cleans proper-noun diacritic bugs (Ánà -> Ana, Manílà -> Manila) inside supplemental examples.
 *   - Re-indexes cardMap (length 5000) safely by entry ID with 100% coverage verification.
 */

import fs from 'fs';
import zlib from 'zlib';
import { REPLACEMENTS_PART1 } from './data/linguistic-remediation-part1.mjs';
import { REPLACEMENTS_PART2 } from './data/linguistic-remediation-part2.mjs';

const INDEX_HTML_PATH = 'public/index.html';
const DICT_BIN_PATH = 'public/wolff-dict.bin';

function stripD(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}
function foldWolff(s) {
  return stripD(s)
    .toLowerCase()
    .replace(/[₀₁₂₃₄₅₆₇₈₉†*’'`]/g, '')
    .replace(/o/g, 'u')
    .replace(/e/g, 'i')
    .trim();
}
function cleanHw(hw) {
  return String(hw || '').split(/[,;]/)[0].replace(/[₀₁₂₃₄₅₆₇₈₉†*]/g, '').trim();
}

const html = fs.readFileSync(INDEX_HTML_PATH, 'utf8');
const match = html.match(/const VOCAB_GZ_B64 = "([^"]+)";/);
if (!match) throw new Error('VOCAB_GZ_B64 not found');
const vocab = JSON.parse(zlib.gunzipSync(Buffer.from(match[1], 'base64')).toString('utf8'));
if (vocab.length !== 5000) throw new Error(`Expected 5000 VOCAB cards, got ${vocab.length}`);

const wb = JSON.parse(zlib.gunzipSync(fs.readFileSync(DICT_BIN_PATH)).toString('utf8'));
if (!Array.isArray(wb.entries) || !Array.isArray(wb.cardMap) || wb.cardMap.length !== 5000) {
  throw new Error('Unexpected wolff-dict.bin structure');
}

// Track current cardMap targets by stable entry ID before modifying entries array
const cardMapIds = wb.cardMap.map((idx) => (idx >= 0 && wb.entries[idx] ? wb.entries[idx].id : null));

const replacedRanks = new Set([...REPLACEMENTS_PART1, ...REPLACEMENTS_PART2].map((c) => c[0]));

// Cards whose Wolff entry pointer should be re-resolved (replaced + minimal pairs + sense-corrected)
const REMAP_RANKS = new Set([
  ...replacedRanks,
  21, 660, 664, 1090, 1104, 1426, // minimal pairs + mabasâ
  2422, 1667, 1909, 2368, 2413, 2483, 2723, 2864, 2887, 3388, 3529, 3709, 3781, 4020, 4025, 4331, 4372, 4570, 4860, 4866, 4928,
]);

// Build lookup of authentic (non-supplemental) Wolff entries by folded headword
const nativeEntriesByFold = new Map();
const entryById = new Map();
for (const e of wb.entries) {
  entryById.set(e.id, e);
  if (e.sup) continue;
  const fk = foldWolff(cleanHw(e.hw));
  if (!fk) continue;
  if (!nativeEntriesByFold.has(fk)) nativeEntriesByFold.set(fk, []);
  nativeEntriesByFold.get(fk).push(e);
}

// Explicit authentic Wolff entry ID overrides for key minimal pairs & sense-disambiguated cards
function findNativeByPredicate(foldKey, pred) {
  const list = nativeEntriesByFold.get(foldKey) || [];
  for (const e of list) {
    const blob = `${e.hw} ${e.pos || ''} ${(e.gl || []).join(' ')}`.toLowerCase();
    if (pred(e, blob)) return e.id;
  }
  return null;
}

const EXPLICIT_ENTRY_MAP = {
  18: findNativeByPredicate('basa', (e, b) => /\bread\b/.test(b) && !/\bwet\b/.test(b)),
  660: findNativeByPredicate('basa', (e, b) => /\bwet\b/.test(b)),
  21: findNativeByPredicate('wala', (e, b) => /\b(there isn|not be|none)\b/.test(b)),
  50: findNativeByPredicate('wala', (e, b) => /\bleft\b/.test(b)),
  412: findNativeByPredicate('tuu', (e, b) => /\bright\b/.test(b) && !/\bbeliev/.test(b)),
  1104: findNativeByPredicate('tuu', (e, b) => /\bbeliev|obey|heed/.test(b)),
  500: findNativeByPredicate('punu', (e, b) => /\badd\b/.test(b) && !/\bfull\b/.test(b)),
  664: findNativeByPredicate('punu', (e, b) => /\bfull\b/.test(b)),
  603: findNativeByPredicate('pisu', (e, b) => /\bpeso\b/.test(b)),
  1426: findNativeByPredicate('pisu', (e, b) => /\bchick\b/.test(b)),
  1667: findNativeByPredicate('uyab', (e, b) => /\bsweetheart|lover|boyfriend|girlfriend/.test(b)),
  1909: findNativeByPredicate('sapi', (e, b) => /\bmoney|currency|wealth/.test(b)),
  3388: findNativeByPredicate('awa', (e, b) => /\benvy|jealous/.test(b)),
  3781: findNativeByPredicate('butu', (e, b) => /\bexplod|burst|pop|bang|firecracker/.test(b)),
  4372: findNativeByPredicate('luya', (e, b) => /\bweak\b/.test(b)),
  4866: findNativeByPredicate('bagis', (e, b) => /\bline|mark|decorum|reckless/.test(b)),
  2422: findNativeByPredicate('pulung', (e, b) => /\bword|speak|speech|talk/.test(b)),
};

function makeSupplementalEntry(card) {
  const [rank, hw, , , enRaw, tlRaw, s1, s2, s3] = card;
  const posMatch = enRaw.match(/^\(([^)]+)\)\s*/);
  const posRaw = posMatch ? posMatch[1] : 'n';
  const posShort = posRaw.replace(/\badj\b/g, 'a').replace(/\bnoun\b/g, 'n').replace(/\bverb\b/g, 'v');
  const enClean = enRaw.replace(/^\([^)]+\)\s*/, '').trim();
  const glList = enClean
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .split(/\s*\/\s*/)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 4);

  const examples = [s1, s2, s3]
    .map((s) => {
      const [c, e] = String(s || '').split(' || ');
      return c && e ? { c: c.trim(), e: e.trim() } : null;
    })
    .filter(Boolean);

  const firstLetter = stripD(hw).replace(/[^a-zA-Z]/g, '').charAt(0).toUpperCase() || 'A';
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
                n: '1',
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

function chooseBestNativeEntry(card) {
  const [rank, hw, , , enRaw] = card;
  if (EXPLICIT_ENTRY_MAP[rank]) return EXPLICIT_ENTRY_MAP[rank];
  const fk = foldWolff(hw);
  const cands = [
    ...(nativeEntriesByFold.get(fk) || []),
    ...(fk.includes('-') ? nativeEntriesByFold.get(fk.replace(/-/g, '')) || [] : []),
  ];
  if (!cands.length) return null;

  const enTokens = new Set(
    enRaw
      .toLowerCase()
      .replace(/\([^)]*\)/g, ' ')
      .match(/[a-z]{4,}/g) || []
  );
  let best = null;
  let bestScore = -1;
  for (const e of cands) {
    if (e.xr) continue;
    const blob = `${(e.gl || []).join(' ')}`.toLowerCase();
    let score = 0;
    for (const t of enTokens) {
      if (blob.includes(t.slice(0, 4))) score += 2;
    }
    if (score > bestScore) {
      bestScore = score;
      best = e;
    }
  }
  // Only link to an authentic Wolff entry when semantic overlap is confirmed (score >= 2),
  // otherwise build a clean supplemental entry so learners never get a mismatched homograph!
  return bestScore >= 2 && best ? best.id : null;
}

const newSupById = new Map();
let mappedToNative = 0;
let mappedToSup = 0;

for (const rank of REMAP_RANKS) {
  const card = vocab[rank - 1];
  const nativeId = chooseBestNativeEntry(card);
  if (nativeId) {
    cardMapIds[rank - 1] = nativeId;
    mappedToNative++;
  } else {
    const sup = makeSupplementalEntry(card);
    newSupById.set(sup.id, sup);
    cardMapIds[rank - 1] = sup.id;
    mappedToSup++;
  }
}

// Keep all authentic Wolff entries + still-referenced supplemental entries + newly generated supplemental entries
const referencedSupIds = new Set(cardMapIds.filter((id) => id && id.startsWith('w-sup-')));
const finalEntries = [];
let removedStaleSup = 0;
let updatedSup = 0;
let cleanedSupDiacritics = 0;

function scrubDiacriticsInSup(obj) {
  const json = JSON.stringify(obj);
  const fixed = json
    .replace(/(?<![\p{L}\p{M}])Ánà(?![\p{L}\p{M}])/gu, 'Ana')
    .replace(/(?<![\p{L}\p{M}])Manílà(?![\p{L}\p{M}])/gu, 'Manila')
    .replace(/(?<![\p{L}\p{M}])Pakaónà(?![\p{L}\p{M}])/gu, 'Pakaóna')
    .replace(/(?<![\p{L}\p{M}])pakaónà(?![\p{L}\p{M}])/gu, 'pakaóna')
    .replace(/(?<![\p{L}\p{M}])Jóse(?![\p{L}\p{M}])/gu, 'Jose')
    .replace(/(?<![\p{L}\p{M}])Eléna(?![\p{L}\p{M}])/gu, 'Elena')
    .replace(/(?<![\p{L}\p{M}])Rósa(?![\p{L}\p{M}])/gu, 'Rosa')
    .replace(/(?<![\p{L}\p{M}])Rósag(?![\p{L}\p{M}])/gu, 'Rosag')
    .replace(/(?<![\p{L}\p{M}])Líto(?![\p{L}\p{M}])/gu, 'Lito');
  if (fixed !== json) {
    cleanedSupDiacritics++;
    return JSON.parse(fixed);
  }
  return obj;
}

const seenIds = new Set();
for (const e of wb.entries) {
  if (e.sup && e.id.startsWith('w-sup-')) {
    if (newSupById.has(e.id)) {
      finalEntries.push(newSupById.get(e.id));
      seenIds.add(e.id);
      updatedSup++;
    } else if (!referencedSupIds.has(e.id)) {
      removedStaleSup++;
    } else {
      // If card was patched in VOCAB and still uses its supplemental entry, refresh it cleanly from VOCAB
      const supRank = Number(e.id.slice(6));
      if (Number.isInteger(supRank) && supRank >= 1 && supRank <= 5000 && vocab[supRank - 1]) {
        const cleaned = scrubDiacriticsInSup(e);
        // Ensure headword matches updated VOCAB card
        cleaned.hw = vocab[supRank - 1][1];
        finalEntries.push(cleaned);
        seenIds.add(e.id);
      } else {
        finalEntries.push(scrubDiacriticsInSup(e));
        seenIds.add(e.id);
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

// Rebuild cardMap numeric indices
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

const gz = zlib.gzipSync(Buffer.from(JSON.stringify(outObj), 'utf8'), { level: 9 });
fs.writeFileSync(DICT_BIN_PATH, gz);

console.log('Synced public/wolff-dict.bin successfully:');
console.log({
  totalEntries: finalEntries.length,
  cardMapLength: finalCardMap.length,
  conjRoles: wb.conjRoles.length,
  remappedCards: REMAP_RANKS.size,
  mappedToNative,
  mappedToSup,
  removedStaleSup,
  updatedSup,
  cleanedSupDiacritics,
  gzipBytes: gz.length,
});
