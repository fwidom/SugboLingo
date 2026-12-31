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

// Verify all 5 minimal pairs exist with authentic John U. Wolff (1972) Cebuano diacritics (NO circumflexes!)
const EXPECTED_PAIRS = [
  ['bása', 'basà'],
  ['wala', 'walà'],
  ['tuo', 'túo'],
  ['púnò', 'punò'],
  ['píso', 'pisò'],
];
for (const [w1, w2] of EXPECTED_PAIRS) {
  if (!vocab.some((c) => c[1] === w1)) fail('MINIMAL_PAIR', `Missing minimal pair headword "${w1}"`);
  if (!vocab.some((c) => c[1] === w2)) fail('MINIMAL_PAIR', `Missing minimal pair headword "${w2}"`);
}

// Gate 1b: Intra-Lesson Synonym & Doublet Separation Guardrail (Audit Report §4.2)
const foldCeb = (s) => strip(s).replace(/o/g, 'u').replace(/e/g, 'i').replace(/['’]/g, '');
function primaryGlosses(str) {
  const cleaned = String(str || '').replace(/^\([^)]*\)\s*/g, '').replace(/\([^)]*\)/g, ' ').toLowerCase();
  return new Set(
    cleaned
      .split(/[\/,;]+/)
      .map((s) => s.replace(/^(a|an|the|to|be|was|were|will|will be|to be|act of|state of|ang|ng|sa|mga|na)\s+/g, '').trim())
      .filter((s) => s.length >= 2)
  );
}
for (let les = 1; les < 500; les++) {
  const slice = vocab.slice(les * 10, les * 10 + 10);
  for (let i = 0; i < slice.length; i++) {
    for (let j = i + 1; j < slice.length; j++) {
      const a = slice[i], b = slice[j];
      const pA = strip(a[1]), pB = strip(b[1]);
      if (pA + 'ng' === pB || pB + 'ng' === pA || foldCeb(a[1]).replace(/-/g, '') === foldCeb(b[1]).replace(/-/g, '')) {
        fail('LESSON_REDUNDANCY', `L${les + 1} contains morphological/orthographic doublet: #${a[0]} ${a[1]} <-> #${b[0]} ${b[1]}`);
        continue;
      }
      const enA = primaryGlosses(a[4]), enB = primaryGlosses(b[4]);
      const tlA = primaryGlosses(a[5]), tlB = primaryGlosses(b[5]);
      const sharedEn = [...enA].find((g) => enB.has(g));
      const sharedTl = [...tlA].find((g) => tlB.has(g));
      if (sharedEn || sharedTl) {
        fail('LESSON_REDUNDANCY', `L${les + 1} synonym collision (#${a[0]} ${a[1]} <-> #${b[0]} ${b[1]}): ${sharedEn || sharedTl}`);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Gate 2: Target-Word Presence, Affix-Aware Blankability (100%) & Zero HW-vs-Sentence Contradictions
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

const QA_PRE_RE = /^(?:magka|nagka|pagka|makig|nakig|pakig|makapa|nakapa|maka|naka|paka|magpa|nagpa|pagpa|gipang|ipang|mang|nang|pang|gipa|mapa|napa|mopa|mipa|nipa|mupa|mag|nag|pag|ipa|tig|tag|ka|ma|na|mo|mi|ni|mu|gi|pa|in|i)-?$/;
const QA_SUF_RE = /^-?(?:hanan|hunun|anan|unun|anay|han|hun|an|un|ha|hi|ng|a|i|g|y)?$/;
function sentenceIsBlankable(hw, cebSentence) {
  const targetNorm = strip(hw).trim();
  const toks = cebSentence.split(/([\p{L}\p{M}\p{N}_'’-]+)/u);
  if (toks.some((t) => strip(t) === targetNorm)) return true;
  if (targetNorm.includes(' ') && strip(cebSentence).includes(targetNorm)) return true;
  const tf = foldCeb(targetNorm);
  if (!targetNorm.includes(' ') && tf.length >= 3) {
    for (const t of toks) {
      if (!/[\p{L}]/u.test(t)) continue;
      const tkf = foldCeb(t);
      if (tkf === tf) return true;
      const idx = tkf.indexOf(tf);
      if (idx >= 0) {
        const pre = tkf.slice(0, idx);
        const suf = tkf.slice(idx + tf.length);
        if ((tf === 'tig' && pre === '' && (suf.startsWith('-') || suf.length >= 3)) || ((!pre || QA_PRE_RE.test(pre)) && (!suf || QA_SUF_RE.test(suf)))) {
          return true;
        }
      }
    }
  }
  return false;
}

for (const c of vocab) {
  const [rank, hw, , , , , s1, s2, s3] = c;
  const hwLow = hw.toLowerCase().normalize('NFC');
  const hwPlain = strip(hw);
  let blankableCount = 0;
  for (const [si, sent] of [s1, s2, s3].entries()) {
    const ceb = sent.split(' || ')[0];
    if (!sentenceContainsTarget(hw, ceb)) {
      fail('TARGET_MISSING', `#${rank} ${hw} S${si + 1} missing target word: ${ceb}`);
    }
    if (sentenceIsBlankable(hw, ceb)) blankableCount++;
    if (!hw.includes(' ')) {
      const toks = ceb.match(/[\p{L}\p{M}]+(?:-[\p{L}\p{M}]+)*/gu) || [];
      for (const t of toks) {
        if (strip(t) === hwPlain && t.toLowerCase().normalize('NFC') !== hwLow) {
          fail('HW_SENT_MISMATCH', `#${rank} ${hw} S${si + 1} contradicts headword diacritic with "${t}": ${ceb}`);
        }
      }
    }
  }
  if (blankableCount === 0) {
    fail('UNBLANKABLE', `#${rank} ${hw} has 0 blankable sample sentences`);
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
  'mainit', 'malalim', 'malinis', 'maalat', 'mamahalong', 'ginataan', 'kagapon',
]);

for (const c of vocab) {
  const [rank, hw, , , , , s1, s2, s3] = c;
  const hwPlain = strip(hw);
  for (const [si, sent] of [s1, s2, s3].entries()) {
    const [ceb, en] = sent.split(' || ');
    const plainCeb = strip(ceb);
    const toks = plainCeb.match(/[a-z]+(?:-[a-z]+)*/g) || [];
    for (const t of toks) {
      if (SENTENCE_TL_STOPLIST.has(t)) {
        fail('TL_IN_SENT', `#${rank} ${hw} S${si + 1} contains Tagalog token "${t}": ${ceb}`);
      }
      if (t === 'mangingisda' && hwPlain !== 'mangingisda') {
        fail('TL_IN_SENT', `#${rank} ${hw} S${si + 1} uses Tagalog-leaning "mangingisda" instead of Cebuano "mananagat": ${ceb}`);
      }
      if (t === 'dapat' && hwPlain !== 'dapat') {
        fail('TL_IN_SENT', `#${rank} ${hw} S${si + 1} contains Tagalog modal "dapat": ${ceb}`);
      }
      if (t === 'aling' && hwPlain !== 'aling') {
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

const allVocabText = vocab.map((c) => `${c[1]} ${c[4]} ${c[5]} ${c[6]} ${c[7]} ${c[8]}`).join('\n');
const grammarSrc = fs.readFileSync(GRAMMAR_JS_PATH, 'utf8');
const archSrc = fs.readFileSync(ARCHIPELAGO_JS_PATH, 'utf8');
const glossSrc = fs.readFileSync(GLOSS_JS_PATH, 'utf8');
const dictUiSrc = fs.readFileSync('public/wolff-dictionary.js', 'utf8');

checkDiacriticText('VOCAB_GZ_B64', allVocabText);
checkDiacriticText('public/grammar-data.js', grammarSrc);
checkDiacriticText('public/archipelago-data.js', archSrc);
checkDiacriticText('public/sentence-gloss.js', glossSrc);

// Gate 5b: Enforce Wolff Cebuano diacritics (zero Tagalog circumflexes & zero loanword carons across app files & VOCAB!)
const CIRCUMFLEX_RE = /[âêîôûÂÊÎÔÛ]/;
const CARON_RE = /[ǎěǐǒǔǍĚǏǑǓ]/;
const NON_LATIN_RE = /[\u0980-\u09FF\u3000-\u9FFF\uAC00-\uD7AF\u0400-\u04FF\u0600-\u06FFőűöüÖÜ]/;
for (const [label, text] of [
  ['VOCAB_GZ_B64', allVocabText],
  ['public/grammar-data.js', grammarSrc],
  ['public/archipelago-data.js', archSrc],
  ['public/sentence-gloss.js', glossSrc],
  ['public/wolff-dictionary.js', dictUiSrc],
]) {
  if (CIRCUMFLEX_RE.test(text)) {
    fail('WOLFF_DIACRITIC', `${label} contains non-Wolff circumflex diacritic(s)`);
  }
  if (CARON_RE.test(text)) {
    fail('WOLFF_DIACRITIC', `${label} contains non-standard Wolff caron diacritic(s)`);
  }
}
if (NON_LATIN_RE.test(allVocabText)) {
  fail('UNICODE_LEAK', 'VOCAB_GZ_B64 contains corrupted non-Latin/foreign Unicode characters');
}

// ---------------------------------------------------------------------------
// Gate 6: Morphosyntax & Enclitic Consistency Across All 15,000 Sentences
// ---------------------------------------------------------------------------
const BA_1SYL_RE = /\bba\s+(ko|ka|ta|mi|mo|kong|kang|tang|ming)\b/i;
const NUM_KA_MGA_RE = /\b(usa|duha|tulo|upat|lima|unom|pito|walo|siyam|napulo|onse|katloan|gatos|libo|liboan|mil)\s+ka\s+mga\b/i;
const KIN_GEN_OG_RE = /\b(kinahanglan|gusto|ganahan)(?:\s+(?:ba|pa|na|lang|ra|gyud|jud))?\s+(?:ni\s+[A-Z][a-z]+|nato|namo|nimo|nako|niya|nila)\s+og\b/i;
const WALA_NIMI_RE = /\bwal[aà](?:\s+(?:pa|na|man|gyud|jud|gihapon|ka|ko|siya|sila|kami|kita|kamo|ta|mi|mo|bay|ra|lang|diay|daw|kaha)){0,4}\s+(ni|mi)([a-z]{3,})\b/i;
const WALA_NAKA_RE = /\bwal[aà](?:\s+(?:pa|na|man|gyud|jud|ba|ko|ka|siya|sila|kami|kita|kamo|ta|mi|mo|niya|nako|nimo|nato|namo|nila)){0,3}\s+naka([a-z]{3,})\b/i;
const WALA_NAG_RE = /\bwal[aà](?:\s+(?:pa|na|man|gyud|jud|ba|ko|ka|siya|sila|kami|kita|kamo|ta|mi|mo|niya|nako|nimo|nato|namo|nila|lang|ra)){0,3}\s+nag([a-z-]{3,})\b/i;
const SPLIT_PREF_RE = /\b(mag|nag)\s+(tanom|sayaw|tiaw|bakuna|tigum|luto|matumat|rampa|kaon|basa|degamo|mugna|lungag|tinda)\b/i;
const NON_VERB_NIMI = /^(nindot|nipis|nimo|nila|niya|niana|niini|niadtong|niining|niadto|nito|ninong|ninang|nigo|miting|milyon|minuto|misa|mister|mismo|mikrobyo|militar|minahan|mina|miyembro|midya)$/;
const BAD_ENG_ACCENT_RE = /\b(cáke|pízza|videò|íce|swímming|flát|ríng|cútter|cárrot|jóke|fée|chéf|pancáke|fán|medía|dáte|réd|ápp|pér|papér|lóttò|párty)\b/i;

for (const c of vocab) {
  const [rank, hw, , , , , s1, s2, s3] = c;
  const hwBare = strip(hw);
  for (const [si, sent] of [s1, s2, s3].entries()) {
    const [ceb, en] = sent.split(' || ');
    const pCeb = strip(ceb);
    if (BA_1SYL_RE.test(pCeb)) {
      fail('BA_ORDER', `#${rank} ${hw} S${si + 1} puts [ba] before 1-syllable pronoun: ${ceb}`);
    }
    if (NUM_KA_MGA_RE.test(pCeb)) {
      fail('NUM_KA_MGA', `#${rank} ${hw} S${si + 1} uses ungrammatical [numeral + ka + mga]: ${ceb}`);
    }
    if (KIN_GEN_OG_RE.test(pCeb)) {
      fail('KINAHANGLAN', `#${rank} ${hw} S${si + 1} uses Gusto/Ganahan/Kinahanglan + genitive + og: ${ceb}`);
    }
    const wn = pCeb.match(WALA_NIMI_RE);
    if (wn && !NON_VERB_NIMI.test((wn[1] + wn[2]).toLowerCase())) {
      fail('WALA_NIMI', `#${rank} ${hw} S${si + 1} uses *walà + ${wn[1]}${wn[2]}: ${ceb}`);
    }
    if (!hwBare.startsWith('naka') && WALA_NAKA_RE.test(pCeb)) {
      fail('WALA_NAKA', `#${rank} ${hw} S${si + 1} uses *walà + naka- (use maka-): ${ceb}`);
    }
    if (!hwBare.startsWith('nag') && WALA_NAG_RE.test(pCeb)) {
      fail('WALA_NAG', `#${rank} ${hw} S${si + 1} uses *walà + nag- (use mag-): ${ceb}`);
    }
    if (SPLIT_PREF_RE.test(pCeb)) {
      fail('SPLIT_PREFIX', `#${rank} ${hw} S${si + 1} splits verb prefix: ${ceb}`);
    }
    if (BAD_ENG_ACCENT_RE.test(ceb)) {
      fail('ENG_ACCENT', `#${rank} ${hw} S${si + 1} accents English loanword "${ceb.match(BAD_ENG_ACCENT_RE)[0]}": ${ceb}`);
    }
    if (/\bnaghímo\b/i.test(ceb)) {
      fail('WOLFF_DIACRITIC', `#${rank} ${hw} S${si + 1} drops grave on naghímò: ${ceb}`);
    }
    if (/\btúnà\b/i.test(ceb) && /\btuna\b/i.test(en || '')) {
      fail('HOMOGRAPH', `#${rank} ${hw} S${si + 1} uses túnà (wallow) for tuna fish: ${ceb}`);
    }
    if (/\bsalà\b/i.test(ceb) && /\b(living room|parlor)\b/i.test(en || '')) {
      fail('HOMOGRAPH', `#${rank} ${hw} S${si + 1} uses salà (sin) for living room sála: ${ceb}`);
    }
    if (/\bwalà'y\b/i.test(ceb)) {
      fail('WOLFF_DIACRITIC', `#${rank} ${hw} S${si + 1} keeps grave before 'y in Wala'y: ${ceb}`);
    }
    if (/\bkag\b/i.test(pCeb)) {
      fail('ORTHO', `#${rank} ${hw} S${si + 1} uses unhyphenated "kag" (use "ka’g"): ${ceb}`);
    }
    if (/\bkung\b/i.test(pCeb)) {
      fail('ORTHO', `#${rank} ${hw} S${si + 1} uses "kung" (use standard Cebuano "kon"): ${ceb}`);
    }
    if (/\bpo\b/i.test(pCeb)) {
      fail('TL_IN_SENT', `#${rank} ${hw} S${si + 1} uses Tagalog honorific "po": ${ceb}`);
    }
    if (/\b(pat Reigni|katol nga butiki|gaddang|kadlisit|Ninakod|Namipperpekto|maghininlos|madenyot|Nastruck|saganigan|gisakkdan|kupera|konabot|Nindotlingkod|Walako|mamaigawas|brihante|cyle|cge|cgeg|sgeg)\b/i.test(ceb)) {
      fail('GARBLED_SENT', `#${rank} ${hw} S${si + 1} contains garbled/corrupted token: ${ceb}`);
    }
  }
}

// ---------------------------------------------------------------------------
// Gate 7: Definition Quality & Canonical POS Gate
// ---------------------------------------------------------------------------
const BAD_DEF_RE = / \/ v |\b(happinessed|youngested|buting|downwardses|downwardsing|mutualing|occasionallying|fulling moon|squated|was had |was woken someone|was urged someone|was offered something|was reported something|was performed something|was poisoned ingested|Chinaman|retarded|nubilista n)\b/i;
const BAD_POS_RE = /^\((?:[^)]*\b(?:noun|verb|a|interj)\b[^)]*)\)/i;

for (const c of vocab) {
  if (BAD_DEF_RE.test(c[4])) {
    fail('BAD_DEF', `#${c[0]} ${c[1]} EN def contains defect: ${c[4]}`);
  }
  if (BAD_POS_RE.test(c[4])) {
    fail('POS_NORM', `#${c[0]} ${c[1]} uses non-canonical POS tag: ${c[4].slice(0, 35)}`);
  }
}
const muraCard = vocab.find((c) => c[1] === 'mura');
if (muraCard && /muslim woman/i.test(muraCard[4] || '')) {
  fail('BAD_DEF', `#${muraCard[0]} mura still misdefined as muslim woman: ${muraCard[4]}`);
}
const bukuCard = vocab.find((c) => c[1] === 'bukubuko');
if (bukuCard && /cuttlefish/i.test(bukuCard[4] || '')) {
  fail('BAD_DEF', `#${bukuCard[0]} bukubuko still includes unrelated cuttlefish gloss: ${bukuCard[4]}`);
}

// ---------------------------------------------------------------------------
// Gate 8: Wolff Dictionary Binary, Per-Verb-Group Conjugations & CardMap Integrity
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
  for (const [w1, w2] of EXPECTED_PAIRS) {
    const i1 = vocab.findIndex((c) => c[1] === w1);
    const i2 = vocab.findIndex((c) => c[1] === w2);
    if (i1 >= 0 && i2 >= 0 && wb.cardMap[i1] === wb.cardMap[i2]) {
      fail('WOLFF_BIN', `Minimal pair "${w1}" (#${i1 + 1}) and "${w2}" (#${i2 + 1}) point to same Wolff entry index ${wb.cardMap[i1]}`);
    }
  }
  const REQUIRED_CARDMAP_TARGETS = {
    'íyang': 'w-ixya',
    'ákong': 'w-aku',
    'way': 'w-walaq',
    'huwébes': 'w-h-1259',
    'nímong': 'w-ixmu',
    'lakaw': 'w-l-257',
    'gipangáyò': 'w-k-1067',
    'manáog': 'w-xxnaxug',
    'pagmata': 'w-mata',
    'balatían': 'w-b-969',
    'magkahiusa': 'w-usa',
    'pantawan': 'w-pantaw',
    'tuara': 'w-atuxa',
    'gibása': 'w-b-866',
    'mabasà': 'w-b-867',
    'pagkawálà': 'w-walaq',
    'púnò': 'w-puxnuq',
    'punò': 'w-p-1929',
    // Deep Audit v3 & v3.1 homograph targets
    'tálì': 'w-taxliq2',
    'sáko': 'w-s-227',
    'tika': 'w-t-1014',
    'abága': 'w-abaxga',
    'púli': 'w-puxli',
    'puyò': 'w-p-2145',
    'lúib': 'w-l-1279',
    'tínà': 'w-t-1203',
    'túbò': 'w-tuxbuq',
    'púsò': 'w-p-2067',
    'títì': 'w-t-1416',
    'gusò': 'w-g-606',
    'pásò': 'w-p-746',
    'páre': 'w-paxri',
    'lambò': 'w-lambuq',
    'ólì': 'w-uxliq',
    'karong': 'w-karun',
    'ánà': 'w-a-826',
    'tag': 'w-t-109',
    'ming': 'w-kami',
    'mura': 'w-m-774',
    'bukubuko': 'w-b-1771',
    'sákong': 'w-aku',
    // Deep Audit v4 verified Wolff targets
    'píang': 'w-p-898',
    'lawod': 'w-lawud',
    'binignit': 'w-binignit',
    'latò': 'w-latuq',
    'áda': 'w-a-129',
    'bág': 'w-b-58',
    'kíng': 'w-k-1201',
    'márang': 'w-maxrang',
    'sálad': 'w-s-255',
    'paglabay': 'w-l-43',
  };
  for (const [hw, expectedId] of Object.entries(REQUIRED_CARDMAP_TARGETS)) {
    const idx = vocab.findIndex((c) => c[1] === hw);
    if (idx === -1) {
      fail('CARDMAP', `Required card "${hw}" not found in VOCAB`);
    } else {
      const actualId = wb.entries[wb.cardMap[idx]]?.id;
      if (actualId !== expectedId) {
        fail('CARDMAP', `Card "${hw}" (#${idx + 1}) mapped to ${actualId}, expected ${expectedId}`);
      }
    }
  }
}
if (!Array.isArray(wb.conjRoles) || wb.conjRoles.length < 28) {
  fail('WOLFF_BIN', `conjRoles missing or truncated (${wb.conjRoles?.length})`);
}

const ILLEGAL_TL_RE = /\b(?:maggagawa|naggagawa|magkukuha|nagkukuha|magdadating|nagdadating|magkakak|nagkakak)\b/i;
const BROKEN_EN_RE = /\b(?:will be (?:to|a|an|the|by|in|on|at|for|from|of|with|gotten|said the)|was made [a-z]+(?:ed|en)|make (?:be|become)|will get (?:went|came|became|slept|died|met)|together together|[a-z]eded|at\/for|at\/to)\b/i;

let rootVcCount = 0;
let secVcCount = 0;
let groupVcCount = 0;
let supVcCount = 0;
let asymCount = 0;
let illegalTlCount = 0;
let nonEmptyTlVcCount = 0;
let brokenEnCount = 0;
let truncGlossCount = 0;

for (const e of wb.entries) {
  if (e.sup) {
    const supStr = JSON.stringify(e);
    checkDiacriticText(`wolff-dict.bin(${e.id})`, supStr);
    if (CIRCUMFLEX_RE.test(supStr)) fail('WOLFF_DIACRITIC', `Supplemental entry ${e.id} contains circumflex`);
    if (CARON_RE.test(supStr)) fail('WOLFF_DIACRITIC', `Supplemental entry ${e.id} contains caron`);
  }
  if (e.vc) rootVcCount++;
  for (const gl of e.gl || []) {
    const t = String(gl).trim();
    if (/(?:^|\s)(?:s|k|lit|esp|usu|fig|var|cf|coll)$/.test(t) && !/d,\s*e,\s*and\s*s$/i.test(t)) {
      truncGlossCount++;
    }
  }
  for (const sec of e.sec || []) {
    if (sec.vc) secVcCount++;
    for (const g of sec.g || []) {
      if (g.vc && g.vc.length) {
        if (e.sup) supVcCount++;
        groupVcCount++;
        if (e.hw === '*ala') fail('WOLFF_CONJ', `Cross-ref entry *ala still has verb conjugations!`);
        for (const [f, , en, tl] of g.vc) {
          if (/^mupa\S*\s*·\s*nagpa/i.test(f)) asymCount++;
          if (en && BROKEN_EN_RE.test(en)) brokenEnCount++;
          if (tl) {
            nonEmptyTlVcCount++;
            if (ILLEGAL_TL_RE.test(tl)) illegalTlCount++;
          }
        }
      }
    }
  }
}

if (rootVcCount > 0 || secVcCount > 0) fail('WOLFF_CONJ', `Conjugations must live on g.vc only (found rootVc=${rootVcCount}, secVc=${secVcCount})`);
if (supVcCount > 0) fail('WOLFF_CONJ', `Found ${supVcCount} supplemental entries with synthetic/double-affixed g.vc`);
if (groupVcCount < 10000) fail('WOLFF_CONJ', `Expected >=10,000 per-verb-group g.vc entries, found ${groupVcCount}`);
if (asymCount > 0) fail('WOLFF_CONJ', `Found ${asymCount} asymmetric mupa- · nagpa- pairs`);
if (illegalTlCount > 0) fail('WOLFF_CONJ', `Found ${illegalTlCount} illegal Tagalog conjugation forms`);
if (nonEmptyTlVcCount > 0) fail('WOLFF_CONJ', `Expected English-only verb conjugations (row[3] === ""), found ${nonEmptyTlVcCount} non-empty Tagalog rows`);
if (brokenEnCount > 0) fail('WOLFF_CONJ', `Found ${brokenEnCount} broken English conjugation templates`);
if (truncGlossCount > 0) fail('WOLFF_GLOSS', `Found ${truncGlossCount} truncated Wolff glosses`);

const lakawEntry = wb.entries.find((e) => e.id === 'w-l-257');
if (!lakawEntry || !(lakawEntry.sec || []).some((s) => (s.g || []).some((g) => g.vc && g.vc.length >= 4))) {
  fail('WOLFF_BIN', `Standard Cebuano lakaw (w-l-257) missing enriched verb conjugations`);
}
if (/lakat\s*\(walk\)|lakat\s*→\s*(?:hinglákat|talilákat|lakatlakat)/i.test(dictUiSrc)) {
  fail('AFFIX_GUIDE', `public/wolff-dictionary.js Affix Guide still uses literary lakat instead of standard Cebuano lakaw`);
}

// ---------------------------------------------------------------------------
// Gate 9: Grammar Track (50 Units / 4,000 Questions) Wolff Diacritics & Integrity
// ---------------------------------------------------------------------------
if (/WAIT\s*[—-]\s*NO!/i.test(grammarSrc)) {
  fail('GRAMMAR', 'Draft text "WAIT — NO!" found in public/grammar-data.js');
}
const gLines = grammarSrc.split('\n');
const gUnitsLine = gLines.find((l) => l.trim().startsWith('const UNITS = ['));
if (!gUnitsLine) {
  fail('GRAMMAR', 'Could not parse const UNITS in public/grammar-data.js');
} else {
  const gUnits = JSON.parse(gUnitsLine.slice(gUnitsLine.indexOf('['), gUnitsLine.lastIndexOf(']') + 1));
  const HAS_WOLFF_ACC = /[áéíóúàèìòùÁÉÍÓÚÀÈÌÒÙ]/;
  const GRAMMAR_CORE26 = new Set([
    'dili', 'wala', 'maayo', 'kaayo', 'naa', 'kana', 'bata', 'tawo',
    'nako', 'nimo', 'niya', 'namo', 'ninyo', 'nila', 'akong', 'imong',
    'iyang', 'atong', 'inyong', 'ilang', 'aduna', 'adunay', 'oras', 'gikan',
    'salamat', 'palihog',
  ]);
  let gDlgAcc = 0, gPatAcc = 0, gQAcc = 0, gQTotal = 0;
  let coreTot = 0, coreAcc = 0;
  const tallyCore = (txt) => {
    for (const tok of String(txt || '').match(/(?<![\p{L}\p{M}-])[\p{L}\p{M}]+(?![\p{L}\p{M}-])/gu) || []) {
      const p = strip(tok);
      if (GRAMMAR_CORE26.has(p)) {
        coreTot++;
        if (tok.toLowerCase().normalize('NFC') !== p) coreAcc++;
      }
    }
  };
  for (const u of gUnits) {
    for (const d of u.dialogue || []) {
      if (HAS_WOLFF_ACC.test(d.ceb || '')) gDlgAcc++;
      tallyCore(d.ceb);
    }
    for (const les of u.lessons || []) {
      for (const p of les.patterns || []) {
        if (HAS_WOLFF_ACC.test(p.ceb || '')) gPatAcc++;
        tallyCore(p.ceb);
      }
      for (const q of les.questions || []) {
        gQTotal++;
        if (HAS_WOLFF_ACC.test(q.prompt || '') || (q.choices || []).some((ch) => HAS_WOLFF_ACC.test(ch || ''))) gQAcc++;
        tallyCore(q.prompt);
        tallyCore(q.explanation);
        for (const ch of q.choices || []) tallyCore(ch);
        if (new Set(q.choices || []).size < (q.choices || []).length) {
          fail('GRAMMAR', `Duplicate choice found in question "${q.prompt?.slice(0, 50)}"`);
        }
      }
    }
  }
  const corePct = coreTot ? (coreAcc / coreTot) * 100 : 0;
  if (gUnits.length !== 50) fail('GRAMMAR', `Expected 50 grammar units, found ${gUnits.length}`);
  if (gQTotal !== 4000) fail('GRAMMAR', `Expected 4000 grammar questions, found ${gQTotal}`);
  if (gDlgAcc < 180) fail('GRAMMAR', `Low Wolff diacritic coverage in grammar dialogues: ${gDlgAcc}/200`);
  if (gPatAcc < 900) fail('GRAMMAR', `Low Wolff diacritic coverage in grammar patterns: ${gPatAcc}/1066`);
  if (gQAcc < 3200) fail('GRAMMAR', `Low Wolff diacritic coverage in grammar questions: ${gQAcc}/4000`);
  if (corePct < 99.5) fail('GRAMMAR', `Grammar core-26 diacritic consistency below 99.5%: ${coreAcc}/${coreTot} (${corePct.toFixed(2)}%)`);
}

// ---------------------------------------------------------------------------
// Gate 10: Archipelago Cultural Marker Density, Schema & Linguistic Purity
// ---------------------------------------------------------------------------
const archSandbox = {};
new Function('window', archSrc)(archSandbox);
const archIslands = (archSandbox.SUGBO_ARCHIPELAGO_DATA && archSandbox.SUGBO_ARCHIPELAGO_DATA.ISLANDS) || [];
const ARCH_MIN_PER_SUBREGION = { bohol: 4, leyte: 3, negros: 3, cebu: 2, mindanao: 2 };
const BAD_ARCH_PHRASE_RE = /\b(Sógod|Bantáyan|Bógò|Baríli|Tingkò|Máti|Dapítan|dè|Óro|T'nalák|Kadayáwan|túnà|tukì|mohábol|dakòng|simbáhan|mangíngisdà|mga gamay)\b/;
const seenLandmarkIds = new Set();
let totalArchLandmarks = 0;
for (const isl of archIslands) {
  const lms = isl.landmarks || [];
  totalArchLandmarks += lms.length;
  for (const lm of lms) {
    if (!lm.id || seenLandmarkIds.has(lm.id)) fail('ARCH_LANDMARK', `Duplicate or missing landmark id: ${lm.id}`);
    seenLandmarkIds.add(lm.id);
    if (!lm.name || !lm.icon || !lm.region || !lm.summary || !lm.phraseCeb || !lm.phraseEn || !lm.phraseTl || !lm.unitId) {
      fail('ARCH_LANDMARK', `Incomplete landmark metadata on ${lm.id}`);
    }
    if (/\b(?:kag|kung|po)\b/i.test(strip(lm.phraseCeb || ''))) {
      fail('ARCH_LANDMARK', `Non-standard Cebuano token in landmark ${lm.id}: ${lm.phraseCeb}`);
    }
    if (BAD_ARCH_PHRASE_RE.test(lm.phraseCeb || '')) {
      fail('ARCH_LANDMARK', `Linguistic/proper-noun/diacritic regression in landmark ${lm.id}: ${lm.phraseCeb}`);
    }
  }
  const minReq = ARCH_MIN_PER_SUBREGION[isl.id];
  if (minReq) {
    for (const sr of isl.subregions || []) {
      const cnt = lms.filter((m) => m.unitId === sr.unitId).length;
      if (cnt < minReq) {
        fail('ARCH_LANDMARK', `Island ${isl.id} unit ${sr.unitId} has ${cnt} cultural markers (expected >= ${minReq})`);
      }
    }
  }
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

console.log(`✅ LINGUISTIC QA GATE PASSED (0 failures across 5,000 cards, 15,000 sentences, 50 grammar units, ${totalArchLandmarks} archipelago cultural markers, sentence-gloss.js, ${groupVcCount.toLocaleString()} per-verb-group conjugations, and wolff-dict.bin).`);


