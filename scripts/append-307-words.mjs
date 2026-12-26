import fs from 'fs';
import zlib from 'zlib';
import { EXTRA_WORDS_A } from './extra-words-a.mjs';
import { EXTRA_WORDS_B } from './extra-words-b.mjs';
import { EXTRA_WORDS_C } from './extra-words-c.mjs';

const INDEX_PATH = 'public/index.html';
const ALL_EXTRA = [...EXTRA_WORDS_A, ...EXTRA_WORDS_B, ...EXTRA_WORDS_C];

const strip = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const html = fs.readFileSync(INDEX_PATH, 'utf8');
const match = html.match(/const VOCAB_GZ_B64 = "([^"]+)";/);
if (!match) {
  throw new Error('Could not locate VOCAB_GZ_B64 in public/index.html');
}

const vocab = JSON.parse(zlib.gunzipSync(Buffer.from(match[1], 'base64')).toString('utf8'));
// Keep base 4,693 entries idempotent if re-run
const baseVocab = vocab.slice(0, 4693);
if (baseVocab.length !== 4693) {
  throw new Error(`Expected 4693 base entries, got ${baseVocab.length}`);
}

if (ALL_EXTRA.length !== 307) {
  throw new Error(`Expected exactly 307 extra words, got ${ALL_EXTRA.length}`);
}

const existingSet = new Set(baseVocab.map((r) => strip(r[1])));
const addedSet = new Set();
const issues = [];

const newEntries = [];
for (let i = 0; i < ALL_EXTRA.length; i++) {
  const [word, posEn, tl, sents] = ALL_EXTRA[i];
  const rank = 4694 + i;
  const norm = strip(word);

  if (existingSet.has(norm)) {
    issues.push(`DUPLICATE_IN_BASE: #${rank} ${word}`);
  }
  if (addedSet.has(norm)) {
    issues.push(`DUPLICATE_IN_EXTRA: #${rank} ${word}`);
  }
  addedSet.add(norm);

  if (!/^\([a-z/]+\)\s+\S/i.test(posEn)) {
    issues.push(`BAD_POS: #${rank} ${word} -> ${posEn}`);
  }
  if (!tl || !tl.trim()) {
    issues.push(`EMPTY_TL: #${rank} ${word}`);
  }
  if (!Array.isArray(sents) || sents.length !== 3) {
    issues.push(`BAD_SENTS_COUNT: #${rank} ${word}`);
  }

  const esc = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const wordRe = new RegExp(`(^|[^a-zA-ZÀ-ÿ\\u2019'-])${esc}($|[^a-zA-ZÀ-ÿ\\u2019'-])`, 'i');

  const formattedSents = sents.map(([ceb, en, tlSent], idx) => {
    if (!ceb || !en || !tlSent) {
      issues.push(`EMPTY_SENT_PART: #${rank} ${word} s${idx + 1}`);
    }
    if (!wordRe.test(strip(ceb)) && !wordRe.test(ceb)) {
      issues.push(`MISSING_WORD_IN_SENT: #${rank} ${word} s${idx + 1}: ${ceb}`);
    }
    return `${ceb.trim()} || ${en.trim()} || ${tlSent.trim()}`;
  });

  // Frequency metadata reflects everyday curated usage (occ=3, df=3 for Ranks 4694-5000)
  newEntries.push([
    rank,
    word.trim(),
    3,
    3,
    posEn.trim(),
    tl.trim(),
    formattedSents[0],
    formattedSents[1],
    formattedSents[2],
  ]);
}

if (issues.length > 0) {
  console.error('Validation issues found:', issues.length);
  console.error(issues.join('\n'));
  process.exit(1);
}

const fullVocab = [...baseVocab, ...newEntries];
if (fullVocab.length !== 5000) {
  throw new Error(`Expected 5000 entries, got ${fullVocab.length}`);
}

const jsonStr = JSON.stringify(fullVocab);
const gzB64 = zlib.gzipSync(Buffer.from(jsonStr, 'utf8'), { level: 9 }).toString('base64');
const updatedHtml = html.replace(
  /const VOCAB_GZ_B64 = "[^"]+";/,
  `const VOCAB_GZ_B64 = "${gzB64}";`
);

fs.writeFileSync(INDEX_PATH, updatedHtml, 'utf8');

const verifyVocab = JSON.parse(zlib.gunzipSync(Buffer.from(gzB64, 'base64')).toString('utf8'));
console.log({
  totalEntries: verifyVocab.length,
  totalLessons: Math.ceil(verifyVocab.length / 10),
  lesson470Count: verifyVocab.slice(4690, 4700).length,
  lesson500Count: verifyVocab.slice(4990, 5000).length,
  firstAdded: verifyVocab[4693].slice(0, 6),
  lastAdded: verifyVocab[4999].slice(0, 6),
  newBase64KB: Math.round(gzB64.length / 1024),
});
