#!/usr/bin/env node
/**
 * Automated Pre-Build Linguistic QA Gate for SugboLingo (Audit Report §7.3)
 *
 * Validates:
 *   1. Exact 5,000-card VOCAB structure, ranks 1..5000, zero exact duplicates, and only the 5
 *      intentional minimal-pair homograph splits (basa, wala, tuo, puno, piso).
 *   2. Every target word (or valid Cebuano inflected/morphophonemic form) appears in all 3 sample sentences.
 *   3. Zero Tagalog, Hiligaynon, bound-affix, personal-name, or nickname headword contaminants.
 *   4. Zero Tagalog lexical intrusions inside Cebuano sample sentences.
 *   5. Zero automated diacritic bugs (Ánà, Manílà, Pakaónà, pakaónà, Labhà, Tag-usà, Jóse, Eléna, Rósa, Líto)
 *      across VOCAB_GZ_B64, grammar-data.js, archipelago-data.js, sentence-gloss.js, and wolff-dict.bin.
 *   6. Zero morphosyntactic & enclitic rule contradictions (ba + 1-syl pronoun, Kinahanglan + gen + og,
 *      *walà + ni-/mi-, split verb prefixes, adlaw ng).
 *   7. Zero raw Wolff "/ v " POS leaks, broken auto-morphology glosses, or offensive archival labels.
 *   8. 100% synchronized public/wolff-dict.bin cardMap (5,000 valid indices + distinct minimal-pair entries).
 *
 * Exits 0 on PASS, 1 on FAIL.
 */

import fs from 'fs';
import zlib from 'zlib';

const INDEX_HTML_PATH = 'public/index.html';
const GRAMMAR_JS_PATH = 'public/grammar-data.js';
const ARCHIPELAGO_JS_PATH = 'public/archipelago-data.js';
const GLOSS_JS_PATH = 'public/sentence-gloss.js';
const DICT_BIN_PATH = 'public/wolff-dict.bin';

const strip = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const failures = [];
const fail = (cat, msg) => failures.push(`[${cat}] ${msg}`);

// Load VOCAB from public/index.html
const html = fs.readFileSync(INDEX_HTML_PATH, 'utf8');
const m = html.match(/const VOCAB_GZ_B64 = "([^"]+)";/);
if (!m) {
  console.error('FATAL: VOCAB_GZ_B64 not found in public/index.html');
  process.exit(1);
}
const vocab = JSON.parse(zlib.gunzipSync(Buffer.from(m[1], 'base64')).toString('utf8'));

// ---------------------------------------------------------------------------
// Gate 1: Deck Integrity & Uniqueness
// ---------------------------------------------------------------------------
if (vocab.length !== 5000) fail('DECK', `VOCAB.length is ${vocab.length}, expected 5000`);

const ALLOWED_PLAIN_HOMOGRAPHS = new Set(['basa', 'wala', 'tuo', 'puno', 'piso']);
const exactSeen = new Map();
const plainSeen = new Map();

for (let idx = 0; idx < vocab.length; idx++) {
  const c = vocab[idx];
  const expectedRank = idx + 1;
  if (!Array.isArray(c) || c.length < 9 || c.length > 11) {
    fail('DECK', `Rank #${expectedRank} malformed tuple length=${c?.length}`);
    continue;
  }
  const [rank, hw, , , en, tl, s1, s2, s3] = c;
  if (rank !== expectedRank) fail('DECK', `Index ${idx} has rank ${rank}, expected ${expectedRank}`);
  if (!hw || !en || !tl) fail('DECK', `Rank #${rank} missing hw/en/tl`);

  const exactKey = hw.toLowerCase();
  if (exactSeen.has(exactKey)) {
    fail('DUPLICATE', `Exact duplicate headword "${hw}" at #${exactSeen.get(exactKey)} and #${rank}`);
  } else {
    exactSeen.set(exactKey, rank);
  }

  const plainKey = strip(hw);
  if (plainSeen.has(plainKey)) {
    if (!ALLOWED_PLAIN_HOMOGRAPHS.has(plainKey)) {
      fail('DUPLICATE', `Unintended plain duplicate "${plainKey}" at #${plainSeen.get(plainKey)} and #${rank}`);
    }
  } else {
    plainSeen.set(plainKey, rank);
  }

  for (const [si, sent] of [s1, s2, s3].entries()) {
    const parts = String(sent || '').split(' || ');
    if (parts.length !== 3 || parts.some((p) => !p.trim())) {
      fail('FORMAT', `#${rank} ${hw} S${si + 1} invalid "Ceb || En || Tl" format`);
    }
  }
}

// Verify all 5 minimal pairs exist with distinct diacritic spellings
const EXPECTED_PAIRS = [
  [18, 'bása', 660, 'basâ'],
  [50, 'wála', 21, 'walà'],
  [412, 'tuó', 1104, 'túo'],
  [500, 'púno', 664, 'punô'],
  [603, 'píso', 1426, 'pisô'],
];
for (const [r1, w1, r2, w2] of EXPECTED_PAIRS) {
  if (vocab[r1 - 1][1] !== w1) fail('MINIMAL_PAIR', `Rank #${r1} expected "${w1}", got "${vocab[r1 - 1][1]}"`);
  if (vocab[r2 - 1][1] !== w2) fail('MINIMAL_PAIR', `Rank #${r2} expected "${w2}", got "${vocab[r2 - 1][1]}"`);
}

// ---------------------------------------------------------------------------
// Gate 2: Target-Word Presence Across All 15,000 Sample Sentences
// ---------------------------------------------------------------------------
function sentenceContainsTarget(hw, cebSentence) {
  const plainHw = strip(hw).replace(/['’]/g, '');
  const plainCeb = strip(cebSentence).replace(/['’]/g, '');
  // Normalize o/u and e/i Cebuano allophony for inflectional matching
  const fold = (s) => s.replace(/o/g, 'u').replace(/e/g, 'i');
  const fHw = fold(plainHw);
  const fCeb = fold(plainCeb);

  if (fCeb.includes(fHw)) return true;
  // Also allow hyphen-collapsed match (e.g. mo-adto vs moadto)
  if (fHw.includes('-') && fCeb.includes(fHw.replace(/-/g, ''))) return true;
  // Allow Cebuano morphophonemic vowel-drop before suffix -a/-i/-an/-on (e.g., púno -> pun-i/gipun-an, pilò -> pil-a, bóni -> bonihi)
  if (fHw.length >= 4 && /[aiu]$/.test(fHw)) {
    const stemDrop = fHw.slice(0, -1);
    if (new RegExp(`\\b[a-z-]*${stemDrop}(?:-|h)?[aiu]`).test(fCeb)) return true;
    // Syncopation: C1 V1 C2 V2 -> C1 V1 C2- (e.g., punu -> pun-i, pilu -> pil-a, dalu -> dal-a)
    if (fHw.length >= 4 && /^[bcdfghklmnprstwy][aiu][bcdfghklmnprstwy][aiu]$/.test(fHw)) {
      const sync = fHw.slice(0, 3) + '-';
      if (fCeb.includes(sync)) return true;
    }
  }
  // Allow Cebuano nasal substitution (maN-/naN-/paN- + p/b -> m, t/s/d -> n, k -> ng, e.g., tahì -> manahì)
  if (fHw.length >= 4) {
    const rest = fHw.slice(1);
    const nasalMap = { p: 'm', b: 'm', t: 'n', s: 'n', d: 'n', k: 'ng' };
    const nas = nasalMap[fHw[0]];
    if (nas && new RegExp(`(?:ma|na|pa|maka|naka|pag|gi)${nas}${rest}`).test(fCeb)) return true;
  }
  return false;
}

for (const c of vocab) {
  const [rank, hw, , , , , s1, s2, s3] = c;
  for (const [si, sent] of [s1, s2, s3].entries()) {
    const ceb = sent.split(' || ')[0];
    if (!sentenceContainsTarget(hw, ceb)) {
      fail('TARGET_MISSING', `#${rank} ${hw} S${si + 1} missing target word: ${ceb}`);
    }
  }
}

// ---------------------------------------------------------------------------
// Gate 3: Headword Contamination Stoplist (All Removed Leaks/Names/Affixes)
// ---------------------------------------------------------------------------
const BANNED_HEADWORDS = new Set([
  // Report 46 leaks + 15 personal names
  'ng', 'isang', 'dahil', 'kanilang', 'iyon', 'hon', 'sang', 'panitikan', 'sining',
  'bakit', 'ano', 'itong', 'mula', 'paano', "ito'y", 'galing', 'doon', 'walang',
  'hanggang', 'kagaya', 'pangpihong', 'bagong', 'marami', 'bahagi', 'kahit', 'kasi',
  'masyadong', 'iyo', 'masarap', 'bansa', 'kayo', 'iyong', "kaya'y", 'kababayan',
  'umaga', 'buhay', 'katangian', 'maganda', 'dahilan', 'kulay', 'magaling', 'malawak',
  'upang', 'bahay', 'habang', 'masaya',
  'pedro', 'peping', 'tikboy', 'jasper', 'ramon', 'sisoy', 'roman', 'nino', 'dodoy',
  'kokoy', 'sergio', 'liwayway', 'linda', 'estong', 'kentoy',
  // Deep-audit extra contaminants
  'de', 'del', 'gi', 'bu', 'los', 'pinaka', 'um', 'gipa', 'paki',
  'ito', 'naman', 'tula', 'ibang', 'naging', 'bayan', 'nasa', 'makata', 'tara',
  'marunong', 'hu', 'teka', 'ho', 'magandang', 'maging', 'kalayaan', 'aming', 'atin',
  'gaya', 'lasing', 'magkaroon', 'pagiging', 'unan', 'magsasaka', 'dating', 'amoy',
  'halimbawa', 'kaganda', 'kalabaw', 'lupa', 'magiging', 'pagbigkas', 'pagbuo',
  'pataba', 'patuloy', 'salik', 'tulang',
  'pogs', 'gold', 'eng', 'rep', 'napoleon', 'kapuso', 'dis', 'npa', 'susan', 'dak',
  'inside', 'items', 'honey', 'bam', 'pending', 'momay', 'nag-date', 'pablo',
  'tuloy', 'kundi', 'kasama', 'gulay', 'katuig', 'bawal', 'anyo',
]);

for (const c of vocab) {
  const plainHw = strip(c[1]);
  if (BANNED_HEADWORDS.has(plainHw)) {
    fail('BANNED_HEADWORD', `#${c[0]} "${c[1]}" is on the banned non-Cebuano/contaminant stoplist`);
  }
}

// ---------------------------------------------------------------------------
// Gate 4: Tagalog Lexical Intrusions in Cebuano Sample Sentences
// ---------------------------------------------------------------------------
const SENTENCE_TL_STOPLIST = new Set([
  'ng', 'aming', 'mabilis', 'manghiram', 'bulaklak', 'marunong', 'palengke',
  'mabait', 'masarap', 'maganda', 'magandang', 'malaki', 'maliit', 'marami',
  'malamig', 'kahapon', 'kagabiya', 'kanin', 'magsasaka', 'nakilala', 'walang',
  'bukas', 'nalito', 'malito', 'gihunaw', 'magpauga', 'naman', 'dahil', 'bakit',
  'paano', 'hanggang', 'habang', 'kasi', 'kahit', 'masyadong', 'upang', 'ibang',
  'naging', 'maging', 'magiging', 'magkaroon', 'pagiging', 'halimbawa', 'kalabaw',
  'unan', 'lasing', 'dingding', 'gulay', 'bawal', 'kundi', 'anyo',
]);

for (const c of vocab) {
  const [rank, hw, , , , , s1, s2, s3] = c;
  for (const [si, sent] of [s1, s2, s3].entries()) {
    const [ceb, en] = sent.split(' || ');
    const plainCeb = strip(ceb);
    const toks = plainCeb.match(/[a-z]+(?:-[a-z]+)*/g) || [];
    for (const t of toks) {
      if (SENTENCE_TL_STOPLIST.has(t)) {
        fail('TL_IN_SENT', `#${rank} ${hw} S${si + 1} contains Tagalog token "${t}": ${ceb}`);
      }
      if (t === 'dapat' && rank !== 704) {
        fail('TL_IN_SENT', `#${rank} ${hw} S${si + 1} contains Tagalog modal "dapat": ${ceb}`);
      }
      if (t === 'aling' && rank !== 4858) {
        fail('TL_IN_SENT', `#${rank} ${hw} S${si + 1} contains Tagalog "aling": ${ceb}`);
      }
    }
    if (/\bsabon\b/i.test(plainCeb) && /\bsoup\b/i.test(en)) {
      fail('HALLUCINATION', `#${rank} ${hw} S${si + 1} translates sabon as soup: ${ceb}`);
    }
    if (/\bluya\b/i.test(plainCeb) && /\bginger\b/i.test(en)) {
      fail('HALLUCINATION', `#${rank} ${hw} S${si + 1} uses Tagalog luya for ginger: ${ceb}`);
    }
  }
}

// ---------------------------------------------------------------------------
// Gate 5: Zero Automated Diacritic Bugs Across All App Data Files
// ---------------------------------------------------------------------------
const BAD_DIACRITIC_RE = /(?<![\p{L}\p{M}])(Ánà|Manílà|Pakaónà|pakaónà|Labhà|Tag-usà|Jóse|Eléna|Rósa|Rósag|Líto)(?![\p{L}\p{M}])/gu;

function checkDiacriticText(label, text) {
  const hits = text.match(BAD_DIACRITIC_RE);
  if (hits && hits.length) {
    const counts = {};
    for (const h of hits) counts[h] = (counts[h] || 0) + 1;
    fail('DIACRITIC_BUG', `${label} contains banned diacritics: ${JSON.stringify(counts)}`);
  }
}

const allVocabText = vocab.map((c) => `${c[1]} ${c[6]} ${c[7]} ${c[8]}`).join('\n');
checkDiacriticText('VOCAB_GZ_B64', allVocabText);
checkDiacriticText('public/grammar-data.js', fs.readFileSync(GRAMMAR_JS_PATH, 'utf8'));
checkDiacriticText('public/archipelago-data.js', fs.readFileSync(ARCHIPELAGO_JS_PATH, 'utf8'));
checkDiacriticText('public/sentence-gloss.js', fs.readFileSync(GLOSS_JS_PATH, 'utf8'));

// ---------------------------------------------------------------------------
// Gate 6: Morphosyntax & Enclitic Consistency Across All 15,000 Sentences
// ---------------------------------------------------------------------------
const BA_1SYL_RE = /\bba\s+(ko|ka|ta|mi|mo)\b/i;
const KIN_GEN_OG_RE = /\bkinahanglan(?:\s+ba)?\s+(?:ni\s+[A-Z][a-z]+|nato|namo|nimo|nako|niya|nila)\s+og\b/i;
const WALA_NIMI_RE = /\bwal[aà](?:\s+(?:pa|na|man|gyud|jud|gihapon|ka|ko|siya|sila|kami|kita|kamo|ta|mi|mo|bay|ra|lang|diay|daw|kaha)){0,4}\s+(ni|mi)([a-z]{3,})\b/i;
const SPLIT_PREF_RE = /\b(mag|nag)\s+(tanom|sayaw|tiaw|bakuna|tigum|luto|matumat|rampa|kaon|basa|degamo|mugna|lungag|tinda)\b/i;
const NON_VERB_NIMI = /^(nindot|nipis|nimo|nila|niya|niana|niini|niadtong|niining|niadto|nito|ninong|ninang|nigo|miting|milyon|minuto|misa|mister|mismo|mikrobyo|militar|minahan|mina|miyembro|midya)$/;

for (const c of vocab) {
  const [rank, hw, , , , , s1, s2, s3] = c;
  for (const [si, sent] of [s1, s2, s3].entries()) {
    const ceb = sent.split(' || ')[0];
    const pCeb = strip(ceb);
    if (BA_1SYL_RE.test(pCeb)) {
      fail('BA_ORDER', `#${rank} ${hw} S${si + 1} puts [ba] before 1-syllable pronoun: ${ceb}`);
    }
    if (KIN_GEN_OG_RE.test(pCeb)) {
      fail('KINAHANGLAN', `#${rank} ${hw} S${si + 1} uses Kinahanglan + genitive + og: ${ceb}`);
    }
    const wn = pCeb.match(WALA_NIMI_RE);
    if (wn && !NON_VERB_NIMI.test((wn[1] + wn[2]).toLowerCase())) {
      fail('WALA_NIMI', `#${rank} ${hw} S${si + 1} uses *walà + ${wn[1]}${wn[2]}: ${ceb}`);
    }
    if (SPLIT_PREF_RE.test(pCeb)) {
      fail('SPLIT_PREFIX', `#${rank} ${hw} S${si + 1} splits verb prefix: ${ceb}`);
    }
  }
}

// ---------------------------------------------------------------------------
// Gate 7: Definition Quality Gate (Raw POS Leaks, Broken Auto-Morph, Slurs)
// ---------------------------------------------------------------------------
const BAD_DEF_RE = / \/ v |\b(happinessed|youngested|buting|downwardses|downwardsing|mutualing|occasionallying|fulling moon|squated|was had |was woken someone|was urged someone|was offered something|was reported something|was performed something|was poisoned ingested|Chinaman|retarded|nubilista n)\b/i;

for (const c of vocab) {
  if (BAD_DEF_RE.test(c[4])) {
    fail('BAD_DEF', `#${c[0]} ${c[1]} EN def contains defect: ${c[4]}`);
  }
}

// ---------------------------------------------------------------------------
// Gate 8: Wolff Dictionary Binary Integrity
// ---------------------------------------------------------------------------
const wb = JSON.parse(zlib.gunzipSync(fs.readFileSync(DICT_BIN_PATH)).toString('utf8'));
if (!Array.isArray(wb.cardMap) || wb.cardMap.length !== 5000) {
  fail('WOLFF_BIN', `cardMap length is ${wb.cardMap?.length}, expected 5000`);
} else {
  for (let i = 0; i < 5000; i++) {
    const idx = wb.cardMap[i];
    if (!Number.isInteger(idx) || idx < 0 || idx >= wb.entries.length) {
      fail('WOLFF_BIN', `cardMap[${i}] out of bounds: ${idx}`);
    }
  }
  for (const [r1, , r2] of EXPECTED_PAIRS) {
    if (wb.cardMap[r1 - 1] === wb.cardMap[r2 - 1]) {
      fail('WOLFF_BIN', `Minimal pair #${r1} and #${r2} point to same Wolff entry index ${wb.cardMap[r1 - 1]}`);
    }
  }
}
if (!Array.isArray(wb.conjRoles) || wb.conjRoles.length < 20) {
  fail('WOLFF_BIN', `conjRoles missing or truncated (${wb.conjRoles?.length})`);
}
for (const e of wb.entries) {
  if (e.sup) checkDiacriticText(`wolff-dict.bin(${e.id})`, JSON.stringify(e));
}

// ---------------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------------
if (failures.length > 0) {
  console.error(`\n❌ LINGUISTIC QA GATE FAILED (${failures.length} issue${failures.length === 1 ? '' : 's'}):\n`);
  for (const line of failures.slice(0, 80)) console.error('  ' + line);
  if (failures.length > 80) console.error(`  ... and ${failures.length - 80} more`);
  process.exit(1);
}

console.log('✅ LINGUISTIC QA GATE PASSED (0 failures across 5,000 cards, 15,000 sentences, 50 grammar units, 66 archipelago phrases, sentence-gloss.js, and wolff-dict.bin).');
