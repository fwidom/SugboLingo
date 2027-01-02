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
    'nímong': 'w-ikaw',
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
    'tika': 'w-ikaw',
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
    'úlì': 'w-uxliq',
    'karong': 'w-karun',
    'ánà': 'w-kanaq',
    'tag': 'w-t-109',
    'ming': 'w-kami',
    'mura': 'w-mau',
    'murag': 'w-mau',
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
    // Deep Audit v6: Direct full-entry targets (zero cross-ref stubs)
    'mga': 'w-manga',
    'abri': 'w-abli',
    'pag-abri': 'w-abli',
    'tag-as': 'w-taas',
    'ka': 'w-ikaw',
    'maáyo': 'w-axyu',
    'ko': 'w-aku',
    'ta': 'w-kita',
    'babáye': 'w-bayi',
    'kaníya': 'w-siya',
    'sud-an': 'w-sulaq',
    'igsóon': 'w-xxsuxun',
    'paságad': 'w-s-84',
    'umágad': 'w-a-190',
    'tutunlan': 'w-t-1898',
    'amahan': 'w-xxama',
    'palíhog': 'w-l-875',
    'katáwa': 'w-tawa',
    'ma': 'w-m-138',
    'kawhaan': 'w-duha',
    'binisayà': 'w-b-1422',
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

  // Gate 8c: Zero cross-reference stub links across all 5,000 cards, valid cardFocus sub-section pointers,
  // and zero intra-lesson same-Wolff-root collisions across L1-2..L50-10
  for (let i = 0; i < 5000; i++) {
    const e = wb.entries[wb.cardMap[i]];
    if (!e || e.sup) continue;
    let isPureStub = false;
    if (e.xr && (!e.sec || !e.sec.length)) {
      isPureStub = true;
    } else if (e.sec && e.sec.length === 1 && e.sec[0].g?.length === 1 && e.sec[0].g[0].s?.length === 1) {
      const s0 = e.sec[0].g[0].s[0];
      const t0 = String(s0.t || '').trim();
      if (!(s0.ex && s0.ex.length) && /^(?:see\s+[^\s]+|=\s*[^\s]+|short\s+for\s+[^\s]+|fast\s+speech\s+for\s+[^\s]+|contraction\s+of\s+[^\s]+)/i.test(t0) && !/^see\s+(?:a|the|to|someone|something|one)/i.test(t0)) {
        isPureStub = true;
      }
    }
    if (isPureStub) {
      fail('WOLFF_STUB_LINK', `Card #${i + 1} "${vocab[i][1]}" links to cross-ref stub ${e.id} (${e.hw})`);
    }
  }

  if (!wb.cardFocus || typeof wb.cardFocus !== 'object' || Object.keys(wb.cardFocus).length < 500) {
    fail('WOLFF_CARDFOCUS', `Expected >=500 cardFocus sub-section mappings, found ${wb.cardFocus ? Object.keys(wb.cardFocus).length : 0}`);
  } else {
    const REQUIRED_CARDFOCUS = {
      'murag': 'mau ra ug',
      'mura': 'mau ra',
      'tána': 'tala na',
      'maáyo': 'maáyu',
      'marika': 'umari ka, marika',
      'binisayà': 'binisayà',
      'tag-as': 'tagas',
      'palang': 'pa lámang',
      'najud': 'na gayud',
      'nasad': 'na usab',
      'silas': 'sila si, silang [name]',
      'paságad': 'paságad sagdi',
      'kabalo': 'kahibalu',
      'padung': 'padúlung, padulung',
      'way': 'walay',
    };
    for (const [hw, expectedSub] of Object.entries(REQUIRED_CARDFOCUS)) {
      const idx = vocab.findIndex((c) => c[1] === hw);
      const rank = idx + 1;
      const gotSub = idx >= 0 ? (wb.cardFocus[rank] || wb.cardFocus[String(rank)]) : null;
      const entry = idx >= 0 ? wb.entries[wb.cardMap[idx]] : null;
      const existsInEntry = Boolean(entry && (entry.sec || []).some((s) => s && s.h === gotSub));
      if (gotSub !== expectedSub || !existsInEntry) {
        fail('WOLFF_CARDFOCUS', `Card "${hw}" (#${rank}) cardFocus=${JSON.stringify(gotSub)}, expected "${expectedSub}" in ${entry?.id}`);
      }
    }
  }

  for (let les = 1; les < 500; les++) {
    const seenRoot = new Map();
    for (let j = 0; j < 10; j++) {
      const idx = les * 10 + j;
      const wid = wb.entries[wb.cardMap[idx]]?.id;
      if (!wid) continue;
      if (seenRoot.has(wid)) {
        const prev = seenRoot.get(wid);
        fail('LESSON_ROOT_COLLISION', `L${les + 1} shares Wolff root ${wid}: #${prev[0]} ${prev[1]} <-> #${idx + 1} ${vocab[idx][1]}`);
      } else {
        seenRoot.set(wid, [idx + 1, vocab[idx][1]]);
      }
    }
  }

  const alangEntry = wb.entries.find((e) => e.id === 'w-a-439');
  if (!alangEntry || !(alangEntry.gl || []).some((g) => /for the sake of/i.test(g))) {
    fail('WOLFF_GLOSS', `Entry w-a-439 (álang) gloss is missing "for the sake of": ${JSON.stringify(alangEntry?.gl)}`);
  }
  const iyaEntry = wb.entries.find((e) => e.id === 'w-ixya');
  if (iyaEntry && /\bhersed\b/i.test(JSON.stringify(iyaEntry))) {
    fail('WOLFF_CONJ', `Entry w-ixya (íya) still contains "hersed" conjugation typo`);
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
  // Note: ninyo / inyo / inyong / kaninyo are legitimately UNMARKED in Wolff (1972) (closed penult -ny-)
  const GRAMMAR_CORE26 = new Set([
    'dili', 'wala', 'maayo', 'kaayo', 'naa', 'kana', 'bata', 'tawo',
    'nako', 'nimo', 'niya', 'namo', 'nila', 'akong', 'imong',
    'iyang', 'atong', 'ilang', 'aduna', 'adunay', 'oras', 'gikan',
    'salamat', 'palihog', 'isda', 'lapis',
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
const BAD_ARCH_PHRASE_RE = /(?<![\p{L}\p{M}])(Sógod|Bantáyan|Bógò|Baríli|Tingkò|Máti|Dapítan|dè|Óro|T'nalák|Kadayáwan|túnà|tukì|mohábol|dakòng|simbáhan|mangíngisdà|mga gamay|lábing|gasang)(?![\p{L}\p{M}])/u;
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
// Gate 11: Deep Semantic Homograph, Linker-Collision & English-Leak Audit
// ---------------------------------------------------------------------------
const SEMANTIC_BAN_RE = /(?<![\p{L}\p{M}])(lábing|púlang|niádto|lagì|nínyo|kanínyo|ínyo|ínyong|niána|padúng|padóng|eskór|dolyár|minày|panghitabòng|tagdyés|tagtrés|ikák|pag-kák)(?![\p{L}\p{M}])/iu;
const GRAMMAR_EN_LEAK_RE = /(?<![\p{L}\p{M}])(fíne|lésson|fár|hópe|ópen|fúss|léss|itéms|makés|román|agó|móve)(?![\p{L}\p{M}])/iu;

for (const row of vocab) {
  const rank = row[0];
  const hw = row[1];
  if (SEMANTIC_BAN_RE.test(hw)) {
    fail('SEMANTIC_DIACRITIC', `Card #${rank} headword "${hw}" matches banned Wolff diacritic regression`);
  }
  for (let i = 6; i < row.length; i++) {
    if (typeof row[i] !== 'string' || !row[i].includes('||')) continue;
    const ceb = row[i].split('||')[0];
    const m = ceb.match(SEMANTIC_BAN_RE);
    if (m) fail('SEMANTIC_DIACRITIC', `Card #${rank} S${i - 5} contains banned Wolff diacritic token "${m[1]}": ${ceb.slice(0, 80)}`);
  }
}
const expectedSemanticHws = [
  [220, 'labing'], [827, 'ísa'], [1128, 'gangis'], [1164, 'pulang'],
  [1672, 'habol'], [1841, 'padung'], [2328, 'bátong'], [2558, 'hálin'], [2670, 'batì'],
  [4501, 'kupot'], [4629, 'tukò'], [4827, 'eskor'],
];
for (const [rank, exp] of expectedSemanticHws) {
  const got = vocab[rank - 1]?.[1];
  if (got !== exp) fail('SEMANTIC_HW', `Card #${rank} headword is "${got}", expected Wolff-verified "${exp}"`);
}
if (SEMANTIC_BAN_RE.test(grammarSrc)) {
  const m = grammarSrc.match(SEMANTIC_BAN_RE);
  fail('GRAMMAR_SEMANTIC', `public/grammar-data.js contains banned Wolff diacritic token "${m[1]}"`);
}
if (GRAMMAR_EN_LEAK_RE.test(grammarSrc)) {
  const m = grammarSrc.match(GRAMMAR_EN_LEAK_RE);
  fail('GRAMMAR_EN_LEAK', `public/grammar-data.js contains accented English leak "${m[1]}"`);
}
if (SEMANTIC_BAN_RE.test(glossSrc)) {
  const m = glossSrc.match(SEMANTIC_BAN_RE);
  fail('GLOSS_SEMANTIC', `public/sentence-gloss.js contains banned Wolff diacritic token "${m[1]}"`);
}

// ---------------------------------------------------------------------------
// 12. Bunye & Yap (1971) Spoken Grammar + Wolff Diacritic Regression Guard
// ---------------------------------------------------------------------------
const BY_CLITICS = '(?:(?:ko|ka|siya|mi|ta|mo|sila|nákò|nímo|níya|námò|nátò|níla|ninyo|pa|na|gyud|jud|man|pod|pud|sad|lang|ra|gihápon|bítaw|diay|ba)\\s+){0,4}';
const RE_WALA_NIADTO = new RegExp(`(?<![\\p{L}\\p{M}])walà\\s+${BY_CLITICS}(?:niadto|niabot|nikáon|niinom|nilakaw|nisulti|nipalit|miadto|miabot|mikáon|miinom|milakaw|misulti|mipalit)(?![\\p{L}\\p{M}])`, 'iu');
const RE_PASSIVE_KO = /(?<![\p{L}\p{M}])(?:nakítà|gipalit|gibúhat|gihátag|nadungog|nadunggan|nahuman|nakalimtan|gibása|gidala|gisulat|gihímò|gilútò)\s+ko\s+(?:ang|si|kini|kining|kanà|siya|ka|sila)(?![\p{L}\p{M}])/iu;
const RE_GUSTO_GEN_AF = /(?<![\p{L}\p{M}])gusto\s+(?:(?:sad|pod|pud|gyud|jud|kaáyo|pa|na|ra|lang|man|ba|untà|bítaw|diay)\s+){0,2}(?:nákò|nímo|níya|námò|nátò|níla)\s+(?:mo|mag|mang|maka|mabúhì|matúlog|malígò)[\p{L}\p{M}-]{0,}(?![\p{L}\p{M}])/iu;
const RE_NIULI_NO_GRAVE = /(?<![\p{L}\p{M}])(?:ni|mi|mo|naka|maka)úli(?![\p{L}\p{M}])/iu;
const RE_TAGALOG_MAGUTOM = /(?<![\p{L}\p{M}])(?:magútom|magutom|nagútom|nagutom|maúhaw|mauhaw|sariwang)(?![\p{L}\p{M}])/iu;
const RE_GI_NOM_OG = /(?<![\p{L}\p{M}])(?:gipalit|gihátag|gidala|gikáon|gihímò|gibúhat|gilútò)\s+(?:silang\s+\p{L}+|sila|kami|kamo|kita|siya|ko|ka)\s+og(?![\p{L}\p{M}])/iu;
const RE_AYO_GRAVE = /(?<![\p{L}\p{M}])(?:nag-|gi-|gipang-|pag-|mag-)[aá]yò(?![\p{L}\p{M}])/iu;
const RE_PREPOSED_GEN = /\b(?:ang|sa)\s+(?:nátong|námong|nákong|nímong|níyang|nílang)\b/iu;
const RE_UNIT3_CORRUPT = /(?<![\p{L}\p{M}])(?:koigsuon|giurog|lumupyò)(?![\p{L}\p{M}])|\bayaw\s+patay\s+sa\b/iu;
const RE_CEB_ACCENT_LEAK = /(?<![\p{L}\p{M}])(?:bág|kíng|márang|sálad|Bantáyan|kidlatán|lápis|sakyán|Nínong|maíz)(?![\p{L}\p{M}])/u;
const RE_UNIT4_GRAMMAR = /^Kaáyong\s|\bíya\s+sa\s+íla\b|\bmanágan\s+(?:ko|ka|siya)\b|\bgipistihan\b/iu;
const RE_UNIT5_GRAMMAR = /\bunsa\s+(?:man\s+ang|may)\s+moingon\b|\bbayà\s+pa\b|^Ming\s|\bsa\s+kanang\b/iu;
const RE_UNIT5_TL_TYPOS = /\b(?:nukuha|hiningiram|maolsan|dalang kong|pag-weki|m-lalate|nag-simba)\b/iu;
const RE_AUDIT6_GRAMMAR = /(?<![\p{L}\p{M}])(?:gyong|nagkatáwa|abrihi|ablihi)(?![\p{L}\p{M}])|\b(?:Ngáno|Ngánong|Unsa|Unsay|Ása|Kinsa|Kanus-a|Giunsa)\s+(?:[\p{L}\p{M}'’-]+\s+){0,2}man\s+ka(?![\p{L}\p{M}])/iu;
const RE_RAW_WOLFF_GLOSS = /\/\s*-in-\s+/i;

for (const row of vocab) {
  const rank = row[0];
  const hw = row[1];
  if (RE_NIULI_NO_GRAVE.test(hw)) {
    fail('WOLFF_ULI_GRAVE', `Card #${rank} headword "${hw}" missing Wolff final glottal stop (úlì)`);
  }
  if (hw === 'tagà' && /from|resident|native/i.test(row[4] || '')) {
    fail('WOLFF_TAGA_FISHHOOK', `Card #${rank} uses "tagà" (fishhook) instead of Wolff "taga" (from/native of)`);
  }
  if (RE_RAW_WOLFF_GLOSS.test(row[4] || '')) {
    fail('RAW_WOLFF_GLOSS', `Card #${rank}(${hw}) EN gloss contains unparsed Wolff affix notation: ${row[4]}`);
  }
  for (let i = 6; i <= 8; i++) {
    if (typeof row[i] !== 'string' || !row[i].includes('||')) continue;
    const parts = row[i].split('||');
    const ceb = parts[0];
    const enTl = `${parts[1] || ''} ${parts[2] || ''}`;
    const tl = (parts[2] || '').trim();
    if (RE_WALA_NIADTO.test(ceb)) fail('BY_WALA_FACTUAL', `Card #${rank}(${hw}) S${i - 5} uses factual ni-/mi- after walà: ${ceb}`);
    if (RE_PASSIVE_KO.test(ceb)) fail('BY_PASSIVE_KO', `Card #${rank}(${hw}) S${i - 5} uses Tagalog nominative ko with passive verb: ${ceb}`);
    if (RE_GUSTO_GEN_AF.test(ceb)) fail('BY_GUSTO_GEN_AF', `Card #${rank}(${hw}) S${i - 5} uses genitive pronoun with gusto + actor-focus verb: ${ceb}`);
    if (RE_NIULI_NO_GRAVE.test(ceb)) fail('WOLFF_ULI_GRAVE', `Card #${rank}(${hw}) S${i - 5} missing Wolff final glottal stop on úlì: ${ceb}`);
    if (RE_TAGALOG_MAGUTOM.test(ceb)) fail('BY_TAGALOG_LEAK', `Card #${rank}(${hw}) S${i - 5} uses Tagalog lexical calque (magútom/sariwang): ${ceb}`);
    if (RE_GI_NOM_OG.test(ceb)) fail('BY_VOICE_MISMATCH', `Card #${rank}(${hw}) S${i - 5} uses passive gi- with nominative actor + og: ${ceb}`);
    if (RE_AYO_GRAVE.test(ceb)) fail('WOLFF_AYO_GRAVE', `Card #${rank}(${hw}) S${i - 5} uses spurious grave on áyo (ayò = asking for trouble): ${ceb}`);
    if (RE_PREPOSED_GEN.test(ceb)) fail('BY_PREPOSED_GEN', `Card #${rank}(${hw}) S${i - 5} uses postposed genitive in preposed position: ${ceb}`);
    if (RE_UNIT3_CORRUPT.test(ceb)) fail('UNIT3_CORRUPT', `Card #${rank}(${hw}) S${i - 5} contains corrupted Cebuano token/syntax: ${ceb}`);
    if (RE_CEB_ACCENT_LEAK.test(enTl)) fail('EN_TL_ACCENT_LEAK', `Card #${rank}(${hw}) S${i - 5} leaks accented Cebuano token into EN/TL: ${enTl.trim()}`);
    if (RE_UNIT4_GRAMMAR.test(ceb)) fail('UNIT4_GRAMMAR', `Card #${rank}(${hw}) S${i - 5} violates Bunye & Yap grammar: ${ceb}`);
    if (RE_UNIT5_GRAMMAR.test(ceb)) fail('UNIT5_GRAMMAR', `Card #${rank}(${hw}) S${i - 5} violates Bunye & Yap Unit 5 grammar guard: ${ceb}`);
    if (RE_AUDIT6_GRAMMAR.test(ceb)) fail('AUDIT6_GRAMMAR', `Card #${rank}(${hw}) S${i - 5} violates Audit v6 Bunye & Yap / Wolff guard: ${ceb}`);
    if (/^Pala,\s|\bnakaagi\b/iu.test(tl) || RE_UNIT5_TL_TYPOS.test(tl)) fail('TL_LEAK_TYPO', `Card #${rank}(${hw}) S${i - 5} Tagalog leak/typo: ${tl}`);
  }
}
for (const [hw, expectedId] of [
  ['taga', 'w-t-113'], ['kanang', 'w-kanaq'], ['niánang', 'w-kanaq'], ['bayà', 'w-b-1081'],
  ['murag', 'w-mau'], ['mura', 'w-mau'], ['labing', 'w-labi'], ['kalampósan', 'w-l-387'], ['húlaw', 'w-h-1027'],
  ['gangis', 'w-g-152'], ['hálin', 'w-h-197'], ['batì', 'w-b-968'], ['atóa', 'w-kita'], ['atóang', 'w-kita'],
  ['áning', 'w-kini'], ['áni', 'w-kini'], ['ánang', 'w-kanaq'], ['habol', 'w-habul'], ['lúngag', 'w-l-1400'], ['dáot', 'w-d-371'],
  ['kitang', 'w-kita'], ['kato', 'w-kadtu'], ['tong', 'w-kadtu'], ['bang', 'w-b-0'], ['dà', 'w-daq'],
  ['bátang', 'w-b-942'], ['sámang', 'w-saxma'], ['tungang', 'w-t-1959'], ['layong', 'w-layuq'], ['dirà', 'w-dihaq'],
  ['tána', 'w-tala'], ['gud', 'w-ugud'], ['táwon', 'w-intaxwun'], ['sad', 'w-usab'], ['pud', 'w-upud'], ['gyud', 'w-g-294'],
  ['dara', 'w-adixa'], ['maypa', 'w-axyu'], ['mána', 'w-h-1073'], ['palang', 'w-laxmang'], ['paman', 'w-pa'],
  ['sakto', 'w-iksaktu'], ['marika', 'w-ari'], ['kas-a', 'w-kanus-a'], ['tan', 'w-k-673'], ['áling', 'w-a-484'],
  ['punóan', 'w-puxnuq'], ['punuán', 'w-p-1929'], ['okay', 'w-u-151'], ['paháyag', 'w-h-548'], ['gipaháyag', 'w-h-548'],
  ['paníngog', 'w-tixngug'], ['ipaníngog', 'w-tixngug'], ['kangitngit', 'w-n-154'],
  ['báse', 'w-b-887'], ['basehánan', 'w-b-887'], ['nakabáse', 'w-b-887'], ['gibaséhan', 'w-b-887'],
  ['ibutang', 'w-butang'], ['makakità', 'w-kixtaq'], ['línaw', 'w-lixnaw'], ['pinta', 'w-p-1137'], ['palamboon', 'w-lambuq'],
]) {
  const idx = vocab.findIndex((v) => v[1] === hw);
  const gotId = idx >= 0 ? wb.entries[wb.cardMap[idx]]?.id : null;
  if (gotId !== expectedId) {
    fail('WOLFF_CARDMAP_REGRESSION', `Card "${hw}" (#${idx + 1}) maps to ${gotId}, expected ${expectedId}`);
  }
}
for (const [hw, expectedPill] of Object.entries({
  murag: 'mau ra ug',
  mura: 'mau ra',
  tána: 'tala na',
  gud: 'ugud',
  táwon: 'intáwun',
  sad: 'usab',
  pud: 'upud',
  gyud: 'gayud',
  dì: 'dílì',
  sakto: 'iksaktu',
  marika: 'umari ka',
  'kas-a': 'kanus-a',
  maypa: 'maáyu + pa',
  mána: 'human + na',
  palang: 'pa + lámang',
})) {
  const card = vocab.find((v) => v[1] === hw);
  if (!card) {
    fail('WOLFF_PILL', `Contracted card "${hw}" not found in VOCAB`);
  } else if (!String(card[4] || '').includes(expectedPill)) {
    fail('WOLFF_PILL', `Card "${hw}" (#${card[0]}) EN pill missing Wolff uncontracted form "${expectedPill}": ${card[4]}`);
  }
}
if (/tagà/iu.test(grammarSrc)) {
  fail('GRAMMAR_TAGA_FISHHOOK', 'public/grammar-data.js uses "tagà" (fishhook) instead of Wolff origin prefix "taga"');
}

// ---------------------------------------------------------------------------
// 13. Zero-Orthographic-Duplication Guard across all 5,000 VOCAB cards
// ---------------------------------------------------------------------------
const ALLOW_MINIMAL_PAIR_KEYS = new Set([
  'ug', 'basa', 'wala', 'pari', 'basi', 'kana', 'kunu', 'tabang', 'punu', 'punuan',
  'tuu', 'pisu', 'tuyu', 'ahinsya', 'luya', 'pusu', 'atua', 'gilayun',
  'dyus', 'usu', 'panid', 'tunu', 'maguna', 'ligung', 'dagum', 'nigu', 'patu',
]);
const foldDupeKey = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['\u2019\- ]/g, '')
    .replace(/o/g, 'u')
    .replace(/e/g, 'i')
    .replace(/uw/g, 'w')
    .replace(/iy/g, 'y');

const dupeBuckets = new Map();
for (const row of vocab) {
  const fk = foldDupeKey(row[1]);
  if (!dupeBuckets.has(fk)) dupeBuckets.set(fk, []);
  dupeBuckets.get(fk).push([row[0], row[1]]);
}
for (const [fk, arr] of dupeBuckets.entries()) {
  if (arr.length <= 1) continue;
  if (ALLOW_MINIMAL_PAIR_KEYS.has(fk) && arr.length === 2) continue;
  fail('VOCAB_DUPLICATE', `Orthographic duplicate group "${fk}": ${arr.map(([r, w]) => `#${r} ${w}`).join(', ')}`);
}
const BANNED_CONTRACTED_DUPS = new Set([
  'morag', 'mora', 'gyod', 'gayud', 'jud', 'pod', 'okey', 'intawn', 'intan',
  'guwapa', 'guwapo', 'tiguwang', 'suwat', 'huwat', 'kabawo', 'minay', 'din-a', 'katong', 'ining', 'pananaw',
]);
for (const row of vocab) {
  if (BANNED_CONTRACTED_DUPS.has(strip(row[1]))) {
    fail('CONTRACTED_DUPLICATE', `#${row[0]} "${row[1]}" is a removed contracted/spelling duplicate`);
  }
}

// ---------------------------------------------------------------------------
// 14. Zero Cross-Reference Stub Card Links across all 5,000 VOCAB cards
// ---------------------------------------------------------------------------
const isWolffXrefStubSense = (t) => {
  const s = String(t || '').trim();
  if (!s) return true;
  if (/^see\s+[a-z*\-\u00c0-\u024f₀-₉]+(?:\s*\([^)]*\))?(?:,\s*[a-z0-9\-.]+)?\.?$/i.test(s)) return true;
  if (/^=\s*[a-z*\-\u00c0-\u024f₀-₉\s]+(?:\([^)]*\))?(?:,\s*[a-z0-9\-.]+)?\.?$/i.test(s)) return true;
  if (/^(?:short\s+for|abbreviation\s+for|fast\s+speech\s+for|contraction\s+for|var\.?\s+of|variant\s+of|cf\.?\s)\s+/i.test(s) && s.length < 75) return true;
  return false;
};
for (let i = 0; i < vocab.length; i++) {
  const e = wb.entries[wb.cardMap[i]];
  if (!e) continue;
  if (e.xr) {
    fail('CARDMAP_XREF_STUB', `Card #${i + 1} "${vocab[i][1]}" points to cross-ref stub ${e.id} [${e.hw}] (xr=${e.xr.l})`);
    continue;
  }
  const senses = (e.sec || []).flatMap((sec) => (sec.g || []).flatMap((g) => g.s || []));
  const hasRealContent = senses.some((s) => !isWolffXrefStubSense(s.t) || (s.ex && s.ex.length > 0));
  if (!hasRealContent) {
    const preview = senses.map((s) => s.t).join(' | ').slice(0, 80);
    fail('CARDMAP_SEE_STUB', `Card #${i + 1} "${vocab[i][1]}" points to stub entry ${e.id} [${e.hw}]: "${preview}"`);
  }
}

// ---------------------------------------------------------------------------
// 15. Cebuano Books Catalog Legal License, Citation, Sorting & Pairing Gate
// ---------------------------------------------------------------------------
const BLOOM_BIN_PATH = 'public/bloom-books.bin';
let bloomBookCount = 0;
let bloomCcCount = 0;
let pdBookCount = 0;
let bloomAudioCount = 0;
if (!fs.existsSync(BLOOM_BIN_PATH)) {
  fail('BLOOM_BIN', 'public/bloom-books.bin is missing');
} else {
  const bloomData = JSON.parse(zlib.gunzipSync(fs.readFileSync(BLOOM_BIN_PATH)).toString('utf8'));
  const books = Array.isArray(bloomData?.books) ? bloomData.books : [];
  bloomBookCount = books.length;
  if (bloomBookCount !== 704) {
    fail('BLOOM_COUNT', `Expected exactly 704 curated Cebuano books (415 Bloom CC + 289 Public Domain), found ${bloomBookCount}`);
  }
  const ALLOWED_BLOOM_LICENSES = new Set([
    'cc0', 'cc-by', 'cc-by-sa', 'cc-by-nc', 'cc-by-nc-sa', 'cc-by-nd', 'cc-by-nc-nd', 'public-domain',
  ]);
  const ALLOWED_PD_SRC_RE = /^https:\/\/(?:www\.)?(?:wikisource\.org|gutenberg\.org|ccel\.org)\//;
  const seenBookIds = new Set();
  const bloomTitleSet = new Set();
  const pdTitleSet = new Set();
  const normBookTitle = (t) =>
    String(t || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  for (let i = 0; i < books.length; i++) {
    const b = books[i];
    if (!b.id || seenBookIds.has(b.id)) {
      fail('BLOOM_ID', `Missing or duplicate book id: ${b.id}`);
    }
    seenBookIds.add(b.id);
    if (!b.ct || !ALLOWED_BLOOM_LICENSES.has(b.ct.lic)) {
      fail('BLOOM_LICENSE', `Book ${b.id} (${b.t}) has disallowed license: ${b.ct?.lic}`);
    }
    const isPd = b.ct?.lic === 'public-domain';
    if (isPd) {
      pdBookCount++;
      if (i < 415) {
        fail('PD_POSITION', `PD Book ${b.id} (${b.t}) appeared before index 415`);
      }
      if (!b.ct?.licCode || !/^https:\/\/creativecommons\.org\/publicdomain\//.test(b.ct?.licUrl || '')) {
        fail('PD_CIT_LIC', `PD Book ${b.id} (${b.t}) missing Public Domain license code or URL`);
      }
      if (!ALLOWED_PD_SRC_RE.test(b.ct?.src || '')) {
        fail('PD_CIT_SRC', `PD Book ${b.id} (${b.t}) has unverified source URL: ${b.ct?.src}`);
      }
      if ((b.wc || 0) < 1100 || (b.wc || 0) > 2000) {
        fail('PD_WC_RANGE', `PD Book ${b.id} (${b.t}) word count ${b.wc} outside [1100, 2000]`);
      }
      if ((b.im || 0) !== 0 || (b.au || 0) !== 0) {
        fail('PD_TEXT_ONLY', `PD Book ${b.id} (${b.t}) expected text-only (im=0, au=0), got im=${b.im}, au=${b.au}`);
      }
      if (!Array.isArray(b.pg) || b.pg.length !== 1) {
        fail('PD_UNPAGINATED', `PD Book ${b.id} (${b.t}) expected unpaginated pg.length===1, got ${b.pg?.length}`);
      }
      const nt = normBookTitle(b.t);
      if (bloomTitleSet.has(nt) || pdTitleSet.has(nt)) {
        fail('PD_DUP_TITLE', `PD Book ${b.id} (${b.t}) duplicates an existing book title`);
      }
      pdTitleSet.add(nt);
    } else {
      bloomCcCount++;
      if (i > 0 && i < 415 && (books[i - 1].wc || 0) > (b.wc || 0)) {
        fail('BLOOM_SORT', `Bloom books #1..#415 not sorted ascending by word count at #${i + 1}: ${books[i - 1].wc}w > ${b.wc}w`);
      }
      if (!b.ct?.licCode || !/^https:\/\/creativecommons\.org\//.test(b.ct?.licUrl || '')) {
        fail('BLOOM_CIT_LIC', `Book ${b.id} (${b.t}) missing CC license code or URL`);
      }
      if (!/^https:\/\/bloomlibrary\.org\/book\//.test(b.ct?.src || '')) {
        fail('BLOOM_CIT_SRC', `Book ${b.id} (${b.t}) missing Bloom Library source URL`);
      }
      if ((b.im || 0) < 1) {
        fail('BLOOM_ILLUS', `Book ${b.id} (${b.t}) has zero illustrations`);
      }
      bloomTitleSet.add(normBookTitle(b.t));
    }
    if (!String(b.ct?.copy || '').trim() && !String(b.ct?.cred || '').trim()) {
      fail('BLOOM_CIT_CRED', `Book ${b.id} (${b.t}) missing both copyright and author credits`);
    }
    if (!Array.isArray(b.pg) || b.pg.length === 0 || (b.wc || 0) < 3) {
      fail('BLOOM_CONTENT', `Book ${b.id} (${b.t}) has empty story pages or word count`);
    }
    if (b.au) bloomAudioCount++;
  }
  if (bloomCcCount !== 415) {
    fail('BLOOM_CC_COUNT', `Expected 415 Bloom CC books, found ${bloomCcCount}`);
  }
  if (pdBookCount !== 289) {
    fail('PD_COUNT', `Expected 289 Public Domain readings, found ${pdBookCount}`);
  }
  if (bloomAudioCount < 40) {
    fail('BLOOM_AUDIO', `Expected >= 40 Cebuano Talking Books with audio, found ${bloomAudioCount}`);
  }
  // Exact lesson-pairing anchor checks (#1, #2, #408, #409, #415)
  const expectedAnchors = [
    [0, 'Kakà'],
    [1, 'Máma sa Káma'],
    [407, 'Sa Luyo sa Kaláyo'],
    [408, '03 Si Noe ug ang Dakong Lúnop'],
    [414, '54 Ang Únang Pagkabanhaw'],
  ];
  for (const [idx, expectedTitle] of expectedAnchors) {
    const actual = books[idx]?.t || '';
    if (actual !== expectedTitle) {
      fail('BOOK_ANCHOR', `Book #${idx + 1} is "${actual}", expected "${expectedTitle}"`);
    }
  }
  if (books[415]?.ct?.lic !== 'public-domain' || books[703]?.ct?.lic !== 'public-domain') {
    fail('BOOK_ANCHOR', 'Expected books #416..#704 to be Public Domain readings');
  }
  // Verify contiguous book grouping and exact final sequence: Ang Biblia -> Noli Me Tángere -> El Filibusterismo
  const pdSlice = books.slice(415);
  const pdGroupSeq = [];
  const seenGroupKeys = new Set();
  for (const b of pdSlice) {
    const key = String(b.id || '').split('_')[1] || '';
    if (!pdGroupSeq.length || pdGroupSeq[pdGroupSeq.length - 1] !== key) {
      if (seenGroupKeys.has(key)) {
        fail('PD_GROUPING', `PD book group "${key}" is split/interleaved instead of contiguous`);
      }
      seenGroupKeys.add(key);
      pdGroupSeq.push(key);
    }
  }
  const lastThree = pdGroupSeq.slice(-3);
  if (lastThree.join(',') !== 'biblia,noli,fili') {
    fail('PD_SEQUENCE', `Expected last 3 PD groups to be biblia,noli,fili, got ${lastThree.join(',')}`);
  }
  const noliBooks = pdSlice.filter((b) => b.id.startsWith('pd_noli_'));
  const filiBooks = pdSlice.filter((b) => b.id.startsWith('pd_fili_'));
  if (!/^Noli Me Tángere — Kapitulo I:/.test(noliBooks[0]?.t || '') || !/Kasipóngan$/.test(noliBooks[noliBooks.length - 1]?.t || '')) {
    fail('PD_NOLI_COMPLETE', `Noli Me Tángere start/end mismatch: "${noliBooks[0]?.t}" .. "${noliBooks[noliBooks.length - 1]?.t}"`);
  }
  if (!/^El Filibusterismo — Kapitulo I:/.test(filiBooks[0]?.t || '') || !/^El Filibusterismo — Kapitulo XXXIX:/.test(filiBooks[filiBooks.length - 1]?.t || '')) {
    fail('PD_FILI_COMPLETE', `El Filibusterismo start/end mismatch: "${filiBooks[0]?.t}" .. "${filiBooks[filiBooks.length - 1]?.t}"`);
  }

  // Gate 15b: Wolff Diacritic Purity & Contextual Pop-Up Gloss Accuracy Across All 704 Books
  const HAS_WOLFF_BOOK_ACC = /[áéíóúàèìòùÁÉÍÓÚÀÈÌÒÙ]/;
  let bloomAccentedBooks = 0;
  for (const b of books) {
    let bookHasAcc = HAS_WOLFF_BOOK_ACC.test(b.t || '');
    const allSegs = [b.t || '', ...(b.pg || []).flatMap((p) => (p.s || []).map((s) => s.t || ''))];
    for (const segTxt of allSegs) {
      if (HAS_WOLFF_BOOK_ACC.test(segTxt)) bookHasAcc = true;
      if (CIRCUMFLEX_RE.test(segTxt)) {
        fail('BLOOM_DIACRITIC', `Book ${b.id} (${b.t}) contains non-Wolff circumflex: ${segTxt.slice(0, 60)}`);
      }
      if (CARON_RE.test(segTxt)) {
        fail('BLOOM_DIACRITIC', `Book ${b.id} (${b.t}) contains non-Wolff caron: ${segTxt.slice(0, 60)}`);
      }
    }
    if (bookHasAcc) bloomAccentedBooks++;
  }
  if (bloomAccentedBooks < 699) {
    fail('BLOOM_DIACRITIC', `Expected >= 699 books with Wolff diacritics, found ${bloomAccentedBooks}/${bloomBookCount}`);
  }
  const momayBook = books.find((b) => b.id === 'z8PSqamVSR');
  const momayP4 = momayBook?.pg?.[4]?.s?.[0]?.t || '';
  if (momayP4 !== 'Náay kakà sa kamot.') {
    fail('BLOOM_SENTINEL', `Book z8PSqamVSR p4 is "${momayP4}", expected "Náay kakà sa kamot."`);
  }
  const sangirBook = books.find((b) => b.id === 'xOcKQ9CgoG');
  if (sangirBook && (sangirBook.pg || []).some((p) => /\bSu\s+tempong\b/i.test(p.en || ''))) {
    fail('BLOOM_CORRUPT_EN', 'Book xOcKQ9CgoG still contains corrupted Sangir text in page.en');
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

console.log(`✅ LINGUISTIC QA GATE PASSED (0 failures across 5,000 cards, 15,000 sentences, 50 grammar units, ${totalArchLandmarks} archipelago cultural markers, sentence-gloss.js, ${groupVcCount.toLocaleString()} per-verb-group conjugations, wolff-dict.bin, and ${bloomBookCount} books [${bloomCcCount} Bloom CC + ${pdBookCount} Public Domain, ${bloomAudioCount} Talking Books]).`);
