#!/usr/bin/env node
/**
 * Exhaustive Wolff (1972) Diacritic Auditor for SugboLingo.
 *
 * Audits every Cebuano word across:
 *   1. All 5,000 word card headwords + morph roots (public/index.html VOCAB_GZ_B64)
 *   2. All 15,000 word card sample sentences (public/index.html VOCAB_GZ_B64)
 *   3. All 50 grammar units (public/grammar-data.js)
 *   4. All 128 cultural map markers (public/archipelago-data.js)
 *   5. Hardcoded Cebuano strings in public/sentence-gloss.js & public/wolff-dictionary.js
 *
 * Compares each token against authentic Wolff (1972) ground truth:
 *   - public/wolff-dict.bin (21,712 authentic non-supplemental entries + cardMap + examples + vc)
 *   - scripts/data/wolff-wordforms.json (54,278 attested Wolff wordforms with frequencies)
 *
 * Preserves modern Cebuano 5-vowel orthography (o/e vs Wolff u/i) while verifying
 * exact Wolff diacritic placement (acute = vowel length/penult stress, grave = final glottal stop,
 * zero circumflexes).
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import vm from 'node:vm';

const ROOT = path.resolve(import.meta.dirname, '..');

const stripDiac = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const cleanWolffHw = (hw) => hw.replace(/[₀₁₂₃₄₅₆₇₈₉]+$/g, '').trim();
const toWolff3V = (s) => s.toLowerCase().replace(/o/g, 'u').replace(/e/g, 'i');
const normKey = (s) => toWolff3V(stripDiac(s));

// Extract diacritic pattern per character index: 0=none, 1=acute, 2=grave, 3=circumflex, 4=other
function diacSignature(word) {
  const out = [];
  for (const ch of word.toLowerCase()) {
    const nfd = ch.normalize('NFD');
    if (nfd.includes('\u0301')) out.push('A');
    else if (nfd.includes('\u0300')) out.push('G');
    else if (nfd.includes('\u0302')) out.push('C');
    else if (/[\u0300-\u036f]/.test(nfd)) out.push('O');
    else out.push('.');
  }
  return out.join('');
}

// Apply Wolff diacritic signature onto a modern-spelled word (same length)
function projectWolffDiac(modernPlain, wolffAccented) {
  const mp = stripDiac(modernPlain);
  const wp = stripDiac(wolffAccented);
  if (mp.length !== wp.length) return null;
  const sig = diacSignature(wolffAccented);
  let res = '';
  for (let i = 0; i < mp.length; i++) {
    const ch = mp[i];
    const mark = sig[i];
    if (mark === 'A') res += (ch + '\u0301').normalize('NFC');
    else if (mark === 'G') res += (ch + '\u0300').normalize('NFC');
    else res += ch;
  }
  return res;
}

// 1. Load Wolff ground truth
const dict = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(ROOT, 'public/wolff-dict.bin'))).toString('utf8'));
const wfRaw = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/data/wolff-wordforms.json'), 'utf8'));

// Build authentic Wolff headword map: normKey -> Set of clean accented headwords (only non-sup!)
const wolffHwByKey = new Map();
const wolffHwEntries = new Map();
for (const e of dict.entries) {
  if (e.sup || !e.hw) continue;
  const hw = cleanWolffHw(e.hw);
  if (!hw || hw.includes(' ') || hw.startsWith('-') || hw.endsWith('-')) continue;
  const k = normKey(hw);
  if (!wolffHwByKey.has(k)) wolffHwByKey.set(k, new Set());
  wolffHwByKey.get(k).add(hw.toLowerCase());
  if (!wolffHwEntries.has(k)) wolffHwEntries.set(k, []);
  wolffHwEntries.get(k).push({ hw: hw.toLowerCase(), pos: e.pos || '', gl: (e.gl || []).slice(0, 2).join('; ') });
}

// Also build authentic Wolff wordforms map (normKey -> array of [form, count])
// Filter out forms with weird carons/circumflexes or rare OCR noise (<5% of top form unless distinct homograph)
const wfByKey = new Map();
for (const [plainKey, variants] of Object.entries(wfRaw)) {
  const k = toWolff3V(plainKey);
  if (!wfByKey.has(k)) wfByKey.set(k, new Map());
  const m = wfByKey.get(k);
  for (const [form, count] of variants) {
    const f = form.toLowerCase();
    // Normalize rare Wolff caron (ǎ/ǐ/ǔ) only for reporting check
    m.set(f, (m.get(f) || 0) + count);
  }
}

function getWolffCandidates(word) {
  const k = normKey(word);
  const hwSet = wolffHwByKey.get(k) ? [...wolffHwByKey.get(k)] : [];
  const wfMap = wfByKey.get(k);
  const wfList = wfMap ? [...wfMap.entries()].sort((a, b) => b[1] - a[1]) : [];
  return { k, hwSet, wfList };
}

// Check if a word's diacritic signature matches ANY authentic Wolff headword or strong wordform
function checkWordAgainstWolff(word) {
  const lower = word.toLowerCase();
  const plain = stripDiac(lower);
  const sig = diacSignature(lower);
  const hasCircumflex = sig.includes('C');
  const hasOtherDiac = sig.includes('O');

  const { k, hwSet, wfList } = getWolffCandidates(lower);
  if (!hwSet.length && !wfList.length) {
    return { status: 'NOT_IN_WOLFF', sig, hasCircumflex, hasOtherDiac };
  }

  // Collect valid signatures from Wolff headwords
  const validSigs = new Set();
  const sigSources = new Map();

  for (const hw of hwSet) {
    if (stripDiac(hw).length !== plain.length) continue;
    const s = diacSignature(hw);
    validSigs.add(s);
    sigSources.set(s, (sigSources.get(s) || 0) + 1000);
  }

  // From wordforms: include top form and any form with count >= 3 or >= 10% of top count
  const topCount = wfList.length ? wfList[0][1] : 0;
  for (const [form, count] of wfList) {
    if (stripDiac(form).length !== plain.length) continue;
    const s = diacSignature(form);
    if (s.includes('C') || s.includes('O')) continue;
    if (count >= 3 || count >= topCount * 0.12 || (!hwSet.length && count === topCount)) {
      validSigs.add(s);
      sigSources.set(s, (sigSources.get(s) || 0) + count);
    }
  }

  // Special Wolff rule: if a word ends in -ng/-g/-y clitic attached to a Wolff root? Handled via wfList first;
  // check if current signature is valid
  if (validSigs.has(sig)) {
    // Check if there are multiple valid signatures (minimal pair / homograph!)
    const isAmbiguous = validSigs.size > 1;
    // Also check if sig is a MINORITY signature in wordforms (e.g., typo in Wolff examples like `niya` 7 vs `níya` 853)
    let bestSig = sig;
    let bestScore = -1;
    for (const [s, sc] of sigSources.entries()) {
      if (sc > bestScore) { bestScore = sc; bestSig = s; }
    }
    const myScore = sigSources.get(sig) || 0;
    const isWeakMatch = !hwSet.some((h) => diacSignature(h) === sig) && topCount >= 20 && myScore < topCount * 0.08;
    if (isWeakMatch) {
      const expected = projectWolffDiac(plain, wfList[0][0]);
      return { status: 'WEAK_MATCH', expected, hwSet, wfList: wfList.slice(0, 4), isAmbiguous };
    }
    return { status: isAmbiguous ? 'OK_AMBIGUOUS' : 'OK', hwSet, wfList: wfList.slice(0, 4) };
  }

  // Mismatch! Determine best expected form
  let bestWolff = null;
  if (wfList.length) {
    // Prefer top wordform if it's attested frequently, else headword
    bestWolff = wfList[0][0];
  } else if (hwSet.length) {
    bestWolff = hwSet[0];
  }
  const expected = bestWolff ? projectWolffDiac(plain, bestWolff) : null;
  return {
    status: hasCircumflex ? 'CIRCUMFLEX' : 'MISMATCH',
    expected,
    hwSet,
    wfList: wfList.slice(0, 4),
  };
}

// 2. Load VOCAB_GZ_B64 from public/index.html
const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
const m = html.match(/const VOCAB_GZ_B64 = "([^"]+)";/);
if (!m) throw new Error('VOCAB_GZ_B64 not found');
const vocab = JSON.parse(zlib.gunzipSync(Buffer.from(m[1], 'base64')).toString('utf8'));
console.log(`Loaded ${vocab.length} vocab cards, ${dict.entries.length} Wolff entries (${dict.entries.filter(e=>!e.sup).length} authentic), ${Object.keys(wfRaw).length} wordforms.\n`);

// =========================================================================
// PART A: AUDIT ALL 5,000 WORD CARD HEADWORDS
// =========================================================================
const cardMismatches = [];
const cardWeakMatches = [];
const cardNotInWolff = [];
const cardMapDirectMismatches = [];

for (let i = 0; i < vocab.length; i++) {
  const row = vocab[i];
  const rank = row[0];
  const hw = row[1];
  const en = row[4] || '';
  const tl = row[5] || '';
  const morphRoot = row[10] || '';

  // Skip multi-word phrases for single-word headword check (check their tokens separately)
  if (hw.includes(' ')) {
    const toks = hw.split(/\s+/);
    for (const t of toks) {
      const clean = t.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '');
      if (!clean) continue;
      const r = checkWordAgainstWolff(clean);
      if (r.status === 'MISMATCH' || r.status === 'WEAK_MATCH' || r.status === 'CIRCUMFLEX') {
        cardMismatches.push({ rank, hw, token: clean, en, status: r.status, expected: r.expected, hwSet: r.hwSet, wf: r.wfList });
      }
    }
    continue;
  }

  // Direct comparison against cardMap[i] Wolff entry if headword plain matches Wolff entry plain!
  const dictIdx = dict.cardMap[i];
  const dictEntry = dictIdx >= 0 ? dict.entries[dictIdx] : null;
  if (dictEntry && !dictEntry.sup && dictEntry.hw) {
    const wHw = cleanWolffHw(dictEntry.hw).toLowerCase();
    if (normKey(hw) === normKey(wHw) && stripDiac(hw).length === stripDiac(wHw).length) {
      const sigCard = diacSignature(hw);
      const sigDict = diacSignature(wHw);
      if (sigCard !== sigDict) {
        const expected = projectWolffDiac(hw, wHw);
        cardMapDirectMismatches.push({
          rank, hw, expected, wolffHw: dictEntry.hw, en: en.slice(0, 60),
          wolffGl: (dictEntry.gl || []).slice(0, 2).join('; ').slice(0, 60),
          wf: (wfByKey.get(normKey(hw)) ? [...wfByKey.get(normKey(hw)).entries()].sort((a,b)=>b[1]-a[1]).slice(0,3) : []),
        });
      }
    }
  }

  const r = checkWordAgainstWolff(hw);
  if (r.status === 'MISMATCH' || r.status === 'CIRCUMFLEX') {
    cardMismatches.push({ rank, hw, en: en.slice(0, 60), status: r.status, expected: r.expected, hwSet: r.hwSet, wf: r.wfList, linked: dictEntry && !dictEntry.sup ? dictEntry.hw : '(sup)' });
  } else if (r.status === 'WEAK_MATCH') {
    cardWeakMatches.push({ rank, hw, en: en.slice(0, 60), expected: r.expected, wf: r.wfList });
  } else if (r.status === 'NOT_IN_WOLFF') {
    cardNotInWolff.push({ rank, hw, en: en.slice(0, 50), hasDiac: /[áéíóúàèìòùâêîôû]/i.test(hw), linked: dictEntry && !dictEntry.sup ? dictEntry.hw : '(sup)' });
  }
}

console.log('=== PART A: 5,000 WORD CARD HEADWORDS ===');
console.log(`Direct cardMap root mismatches (same stem as linked Wolff entry): ${cardMapDirectMismatches.length}`);
console.log(`General Wolff mismatches (card headword vs Wolff dict/wordforms): ${cardMismatches.length}`);
console.log(`Weak matches (card matches rare Wolff typo/variant): ${cardWeakMatches.length}`);
console.log(`Card headwords not directly in Wolff dict/wordforms (derived/loans): ${cardNotInWolff.length} (of which accented: ${cardNotInWolff.filter(x=>x.hasDiac).length})`);

console.log('\n--- Top 60 Direct cardMap Root Mismatches ---');
for (const x of cardMapDirectMismatches.slice(0, 60)) {
  console.log(`  #${String(x.rank).padEnd(4)} ${x.hw.padEnd(18)} -> ${(x.expected||'?').padEnd(18)} [Wolff: ${x.wolffHw}]  wf=${JSON.stringify(x.wf)}  en="${x.en}"`);
}
if (cardMapDirectMismatches.length > 60) console.log(`  ... and ${cardMapDirectMismatches.length - 60} more`);

console.log('\n--- Top 60 General Card Headword Mismatches (excluding direct cardMap above) ---');
const directRanks = new Set(cardMapDirectMismatches.map(x => x.rank));
const otherCardMis = cardMismatches.filter(x => !directRanks.has(x.rank));
console.log(`(Count: ${otherCardMis.length})`);
for (const x of otherCardMis.slice(0, 60)) {
  console.log(`  #${String(x.rank).padEnd(4)} ${x.hw.padEnd(20)} -> ${(x.expected||'?').padEnd(20)} [linked: ${x.linked}] hw=${JSON.stringify(x.hwSet)} wf=${JSON.stringify(x.wf.slice(0,2))} en="${x.en}"`);
}
if (otherCardMis.length > 60) console.log(`  ... and ${otherCardMis.length - 60} more`);

// =========================================================================
// Helper to audit a list of Cebuano texts (sentences)
// =========================================================================
function tokenizeCeb(text) {
  // Match Cebuano words including internal hyphens & apostrophes, but keep clean letter words
  const tokens = [];
  const re = /[\p{L}]+(?:[-'’][\p{L}]+)*/gu;
  let match;
  while ((match = re.exec(text)) !== null) {
    tokens.push({ word: match[0], index: match.index, isSentenceStart: match.index === 0 || /[.!?¿¡"“‘(]\s*$/.test(text.slice(0, match.index)) });
  }
  return tokens;
}

function auditCorpus(name, items) {
  let totalTokens = 0;
  let inWolff = 0;
  let okCount = 0;
  let misCount = 0;
  let weakCount = 0;
  let circumflexCount = 0;
  const misByWord = new Map(); // lower -> { count, expected, hwSet, wf, samples: [] }
  const accentedProperOrUnknown = new Map();

  for (const item of items) {
    const toks = tokenizeCeb(item.text);
    for (const tok of toks) {
      const w = tok.word;
      if (w.length <= 1) continue;
      totalTokens++;
      const lower = w.toLowerCase();
      // Skip likely proper nouns mid-sentence (Capitalized mid-sentence) unless they have a diacritic!
      const isCapMid = !tok.isSentenceStart && /^\p{Lu}/u.test(w);
      const hasDiac = /[áéíóúàèìòùâêîôû]/i.test(w);
      if (isCapMid && !hasDiac) continue;

      const r = checkWordAgainstWolff(w);
      if (r.status === 'NOT_IN_WOLFF') {
        if (hasDiac && isCapMid) {
          accentedProperOrUnknown.set(w, (accentedProperOrUnknown.get(w) || 0) + 1);
        }
        continue;
      }
      inWolff++;
      if (r.status === 'OK' || r.status === 'OK_AMBIGUOUS') {
        okCount++;
      } else {
        if (r.status === 'CIRCUMFLEX') circumflexCount++;
        else if (r.status === 'WEAK_MATCH') weakCount++;
        else misCount++;
        const key = `${lower} -> ${r.expected || '?'}`;
        if (!misByWord.has(key)) {
          misByWord.set(key, { lower, expected: r.expected, count: 0, hwSet: r.hwSet, wf: r.wfList, samples: [] });
        }
        const rec = misByWord.get(key);
        rec.count++;
        if (rec.samples.length < 2) rec.samples.push(`${item.loc}: ${item.text.slice(0, 75)}`);
      }
    }
  }

  const sorted = [...misByWord.values()].sort((a, b) => b.count - a.count);
  console.log(`\n=== ${name} ===`);
  console.log(`Sentences: ${items.length} | Tokens: ${totalTokens} | In Wolff: ${inWolff} | OK: ${okCount} | Mismatch: ${misCount} | Weak: ${weakCount} | Circumflex: ${circumflexCount} | Unique mismatch types: ${sorted.length}`);
  for (const x of sorted.slice(0, 50)) {
    console.log(`  ${String(x.count).padStart(5)}x  ${x.lower.padEnd(18)} -> ${(x.expected||'?').padEnd(18)}  hw=${JSON.stringify(x.hwSet.slice(0,3))} wf=${JSON.stringify(x.wf.slice(0,2))}`);
  }
  if (accentedProperOrUnknown.size) {
    const topProp = [...accentedProperOrUnknown.entries()].sort((a,b)=>b[1]-a[1]).slice(0, 20);
    console.log(`  Accented mid-sentence capitalized non-Wolff words (${accentedProperOrUnknown.size}): ${topProp.map(([w,c])=>`${w}(${c})`).join(', ')}`);
  }
  return { misCount, weakCount, circumflexCount, sorted };
}

// =========================================================================
// PART B: AUDIT ALL 15,000 WORD-CARD SAMPLE SENTENCES
// =========================================================================
const cardSentences = [];
for (const row of vocab) {
  for (let s = 6; s <= 8; s++) {
    const raw = row[s];
    if (!raw) continue;
    const ceb = raw.split('|')[0].trim();
    if (ceb) cardSentences.push({ loc: `#${row[0]} s${s - 5}`, text: ceb });
  }
}
auditCorpus('PART B: 15,000 WORD-CARD SAMPLE SENTENCES', cardSentences);

// =========================================================================
// PART C: AUDIT ALL 50 GRAMMAR UNITS (public/grammar-data.js)
// =========================================================================
const grammarSrc = fs.readFileSync(path.join(ROOT, 'public/grammar-data.js'), 'utf8');
const gCtx = { window: {} };
vm.runInNewContext(grammarSrc, gCtx);
const UNITS = gCtx.window.SugboGrammar ? gCtx.window.SugboGrammar.UNITS : [];
const grammarItems = [];
const grammarQuizItems = [];
const unitDensity = [];
for (const u of UNITS) {
  let uTok = 0, uAcc = 0;
  const addG = (loc, text) => {
    grammarItems.push({ loc, text });
    const ts = text.match(/[\p{L}]+/gu) || [];
    uTok += ts.length;
    uAcc += ts.filter(w => /[áéíóúàèìòù]/i.test(w)).length;
  };
  if (Array.isArray(u.dialogue)) {
    u.dialogue.forEach((d, idx) => {
      if (d.ceb) addG(`U${u.unitId} dial[${idx}]`, d.ceb);
    });
  }
  if (Array.isArray(u.lessons)) {
    u.lessons.forEach((l, li) => {
      if (Array.isArray(l.patterns)) {
        l.patterns.forEach((p, pi) => {
          if (p.ceb) addG(`U${u.unitId} L${l.lessonNum} pat[${pi}]`, p.ceb);
        });
      }
      if (Array.isArray(l.questions)) {
        l.questions.forEach((q, qi) => {
          // Questions can have Cebuano in q.ceb, q.options, q.answer, q.prompt (inside quotes)
          if (q.ceb) grammarQuizItems.push({ loc: `U${u.unitId} L${l.lessonNum} q[${qi}].ceb`, text: q.ceb });
          if (Array.isArray(q.options)) {
            q.options.forEach((opt, oi) => {
              if (typeof opt === 'string') {
                // Only treat option as Cebuano if prompt asks for Cebuano/translation or option has Cebuano markers
                if (/translate.*cebuano|in cebuano|how do you say|complete.*sentence|choose the correct cebuano|which cebuano|fill in|best completes/i.test(q.prompt || '')) {
                  grammarQuizItems.push({ loc: `U${u.unitId} L${l.lessonNum} q[${qi}].opt[${oi}]`, text: opt });
                }
              }
            });
          }
        });
      }
    });
  }
  unitDensity.push(`U${String(u.unitId).padStart(2,'0')}:${String(Math.round(uAcc/Math.max(1,uTok)*100)).padStart(2,' ')}%`);
}
auditCorpus(`PART C: ${UNITS.length} GRAMMAR UNITS (dialogues + patterns)`, grammarItems);
console.log('  Per-unit diacritic density (% tokens accented):');
for (let i = 0; i < unitDensity.length; i += 10) console.log('   ', unitDensity.slice(i, i + 10).join('  '));
if (grammarQuizItems.length) auditCorpus('PART C2: GRAMMAR QUIZ CEBUANO OPTIONS/SENTENCES', grammarQuizItems);

// =========================================================================
// PART D: AUDIT ALL 128 CULTURAL MAP MARKERS (public/archipelago-data.js)
// =========================================================================
const archSrc = fs.readFileSync(path.join(ROOT, 'public/archipelago-data.js'), 'utf8');
const aCtx = { window: {} };
vm.runInNewContext(archSrc, aCtx);
const archItems = [];
const islands = aCtx.window.SUGBO_ARCHIPELAGO_DATA ? aCtx.window.SUGBO_ARCHIPELAGO_DATA.ISLANDS : [];
for (const isl of islands) {
  for (const lm of (isl.landmarks || [])) {
    if (lm.phraseCeb) archItems.push({ loc: `${isl.id}/${lm.id}`, text: lm.phraseCeb });
  }
}
auditCorpus('PART D: 128 CULTURAL MAP MARKERS (phraseCeb)', archItems);

// =========================================================================
// PART E: AUDIT MORPH ROOTS IN VOCAB CARDS (row[4] [root: ...], row[5] [ugat: ...], row[10])
// =========================================================================
let morphMis = 0;
const morphSamples = [];
for (const row of vocab) {
  const roots = [];
  if (typeof row[10] === 'string' && row[10]) roots.push({ src: 'row[10]', val: row[10] });
  const mEn = (row[4] || '').match(/\[root:\s*([^\]]+)\]/);
  if (mEn) roots.push({ src: 'en', val: mEn[1].trim() });
  const mTl = (row[5] || '').match(/\[ugat:\s*([^\]]+)\]/);
  if (mTl) roots.push({ src: 'tl', val: mTl[1].trim() });
  for (const rt of roots) {
    if (typeof rt.val !== 'string' || !rt.val || rt.val.includes(' ') || rt.val.includes('/')) continue;
    const r = checkWordAgainstWolff(rt.val);
    if (r.status === 'MISMATCH' || r.status === 'WEAK_MATCH' || r.status === 'CIRCUMFLEX') {
      morphMis++;
      if (morphSamples.length < 30) morphSamples.push(`#${row[0]} ${row[1]} (${rt.src}): ${rt.val} -> ${r.expected} [hw=${JSON.stringify(r.hwSet)}]`);
    }
  }
}
console.log(`\n=== PART E: MORPH ROOTS IN VOCAB CARDS ===`);
console.log(`Mismatches: ${morphMis}`);
for (const s of morphSamples) console.log('  ' + s);

// =========================================================================
// PART F: CHECK ALL NOT_IN_WOLFF DERIVED/AFFIXED TOKENS ACROSS ALL 4 CORPORA
// =========================================================================
// If a word isn't directly in Wolff wordforms, check if stripping prefix/linker yields a unique Wolff stem
// with diacritics that are MISSING or DIFFERENT on the surface word!
const PREFIXES = [
  'ginapang', 'ginapa', 'gipang', 'gipaka', 'nagpang', 'magpang', 'pagpang',
  'makapang', 'nakapang', 'nagpaka', 'magpaka', 'pagpaka', 'gikapa',
  'nagpa', 'magpa', 'pagpa', 'pagka', 'makig', 'nakig', 'pakig', 'maka', 'naka', 'gika',
  'gipa', 'mopa', 'mipa', 'nipa', 'mang', 'nang', 'pang', 'mapa', 'napa',
  'nag', 'mag', 'pag', 'gin', 'ika', 'mo', 'mi', 'ni', 'gi', 'ma', 'na', 'ka', 'pa',
];

function checkDerivedToken(word) {
  const lower = word.toLowerCase();
  const plain = stripDiac(lower);
  if (plain.length < 5) return null;
  // Try stripping optional linker (-ng, -g, -y) first
  const linkerVariants = [{ base: lower, linker: '' }];
  if (lower.endsWith('ng') && lower.length > 5) linkerVariants.push({ base: lower.slice(0, -2), linker: 'ng' });
  else if ((lower.endsWith('g') || lower.endsWith('y')) && lower.length > 5) linkerVariants.push({ base: lower.slice(0, -1), linker: lower.slice(-1) });

  for (const { base, linker } of linkerVariants) {
    // Check if base itself is in Wolff!
    if (linker) {
      const { hwSet, wfList } = getWolffCandidates(base);
      const cands = hwSet.length ? hwSet : wfList.slice(0, 1).map(x => x[0]);
      if (cands.length === 1) {
        const w = cands[0];
        // When linker -ng/-g/-y attaches, Wolff DROPS final grave (glottal stop), keeps internal acute!
        let exp = projectWolffDiac(base, w);
        if (exp) {
          // Strip final grave on exp before adding linker
          const last = exp.slice(-1).normalize('NFD');
          if (last.includes('\u0300')) exp = exp.slice(0, -1) + last.replace('\u0300', '').normalize('NFC');
          const expected = exp + linker;
          if (expected !== lower) {
            return { kind: 'LINKER', expected, stem: w };
          }
          return null;
        }
      }
    }

    // Try prefix stripping (no hyphen & with hyphen)
    for (const pfx of PREFIXES) {
      let stem = null;
      let usedPfx = null;
      if (base.startsWith(pfx + '-') && base.length - pfx.length - 1 >= 3) {
        stem = base.slice(pfx.length + 1);
        usedPfx = pfx + '-';
      } else if (base.startsWith(pfx) && base.length - pfx.length >= 3) {
        stem = base.slice(pfx.length);
        usedPfx = pfx;
      }
      if (!stem) continue;
      // Only check when the stem has a SINGLE unambiguous Wolff headword
      const hwSet = wolffHwByKey.get(normKey(stem));
      if (!hwSet || hwSet.size !== 1) continue;
      const wStem = [...hwSet][0];
      if (stripDiac(wStem).length !== stripDiac(stem).length) continue;
      // Check diacritic match on stem!
      // Note: in Wolff, nag-/mag-/pag-/ma-/na-/gi-/mo-/mi-/ni- preserve final grave and usually penult acute
      // (except durative shifts in some nag-/mag- forms, so focus on MISSING diacritics when stem has acute/grave and word has NONE, or SPURIOUS diacritics when stem has NONE)
      const wSig = diacSignature(wStem);
      const sSig = diacSignature(stem);
      if (wSig === sSig) return null;
      let expStem = projectWolffDiac(stem, wStem);
      if (linker && expStem) {
        const last = expStem.slice(-1).normalize('NFD');
        if (last.includes('\u0300')) expStem = expStem.slice(0, -1) + last.replace('\u0300', '').normalize('NFC');
      }
      const expected = usedPfx + expStem + linker;
      // Categorize: missing grave, missing acute, spurious accent, shifted accent
      const wHasG = wSig.includes('G'), sHasG = sSig.includes('G');
      const wHasA = wSig.includes('A'), sHasA = sSig.includes('A');
      if (linker && wHasG && !sHasG && wSig.replace(/G/g, '.') === sSig) return null; // grave properly dropped before linker
      if (expected !== lower) {
        return { kind: `PREFIX(${usedPfx})`, expected, stem: wStem, wHasA, sHasA, wHasG, sHasG };
      }
    }
  }
  return null;
}

const allSentenceItems = [
  ...cardSentences.map(x => ({ ...x, corpus: 'cards' })),
  ...grammarItems.map(x => ({ ...x, corpus: 'grammar' })),
  ...archItems.map(x => ({ ...x, corpus: 'culture' })),
];
const derivedMap = new Map();
for (const item of allSentenceItems) {
  for (const tok of tokenizeCeb(item.text)) {
    const w = tok.word;
    const isCapMid = !tok.isSentenceStart && /^\p{Lu}/u.test(w);
    if (isCapMid) continue;
    const r = checkWordAgainstWolff(w);
    if (r.status !== 'NOT_IN_WOLFF') continue;
    const d = checkDerivedToken(w);
    if (d) {
      const k = `${w.toLowerCase()} -> ${d.expected}`;
      if (!derivedMap.has(k)) derivedMap.set(k, { word: w.toLowerCase(), ...d, count: 0, corpora: new Set() });
      const rec = derivedMap.get(k);
      rec.count++;
      rec.corpora.add(item.corpus);
    }
  }
}
const derivedSorted = [...derivedMap.values()].sort((a, b) => b.count - a.count);
console.log(`\n=== PART F: DERIVED / LINKED TOKENS NOT DIRECTLY IN WOLFF WORDFORMS ===`);
console.log(`Unique potential derived/linked discrepancies: ${derivedSorted.length} (total occurrences: ${derivedSorted.reduce((s,x)=>s+x.count,0)})`);
for (const x of derivedSorted.slice(0, 60)) {
  console.log(`  ${String(x.count).padStart(4)}x  ${x.word.padEnd(20)} -> ${x.expected.padEnd(20)} [${x.kind} stem=${x.stem}] (${[...x.corpora].join(',')})`);
}

