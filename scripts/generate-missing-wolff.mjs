#!/usr/bin/env node
/**
 * Generates authentic John U. Wolff (1972) style dictionary entries for the ~448 SugboLingo
 * word cards not directly matched in Wolff's 1972 dictionary.
 * Uses the 5-model Gemini Flash pool with incremental caching and strict Wolff conventions:
 *  - 3-vowel phonemic spelling (a, i, u) with accurate Wolff diacritics:
 *      acute (á, í, ú) = long stressed vowel
 *      grave (à, ì, ù) = word-/syllable-final glottal stop /ʔ/
 *      hyphen (-)      = post-consonantal glottal stop (e.g., timan-an)
 *      short open penult (stress on ultima) & closed penult (stress on penult) = UNMARKED
 *  - Wolff POS (n, v, a, adv, prep, conj, pron, part, interj)
 *  - Wolff verb conjugation codes [A; a], [A; b], [B12; b4], etc.
 *  - Numbered senses + natural Cebuano example sentences with Wolff accents & English translations
 *  - Root reference (r) & common derived sub-entries when applicable
 */
import fs from 'fs';

const AUDIT_PATH = 'scripts/data/vocab-wolff-audit.json';
const CACHE_PATH = 'scripts/data/wolff-generated-entries.json';

const API_KEY = process.env.GEMINI_API_KEY;
if (!API_KEY) {
  console.error('Missing GEMINI_API_KEY');
  process.exit(1);
}

const MODELS = [
  'gemini-3.1-flash-lite',
  'gemini-3.1-flash-lite-preview',
  'gemini-flash-lite-latest',
  'gemini-flash-latest',
  'gemini-3-flash-preview',
];

const BATCH_SIZE = 20;
const TIMEOUT_MS = 55000;

function foldWolff(str) {
  return (str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/o/g, 'u')
    .replace(/e/g, 'i')
    .replace(/[₀₁₂₃₄₅₆₇₈₉†*]/g, '')
    .trim();
}

function getLetter(hw) {
  const f = foldWolff(hw).replace(/^[^a-z]+/, '');
  const ch = (f[0] || 'a').toUpperCase();
  const valid = 'ABDGHIKLMNPRSTUWY';
  if (valid.includes(ch)) return ch;
  const map = { C: 'K', E: 'I', F: 'P', J: 'D', O: 'U', Q: 'K', V: 'B', X: 'K', Z: 'S' };
  return map[ch] || 'A';
}

function buildPrompt(batch) {
  const items = batch.map((m) => ({
    rank: m.rank,
    word: m.word,
    en: m.en,
    tl: m.tl,
    sample: (m.ex || '').split('||')[0].trim(),
  }));

  return `You are a Cebuano lexicographer writing supplemental entries strictly in the exact style and phonemic transcription of John U. Wolff's "A Dictionary of Cebuano Visayan" (1972).

WOLFF'S STRICT RULES:
1. THREE VOWELS ONLY (a, i, u) in Cebuano headwords and Cebuano example sentences (no e or o — write i for e/i and u for o/u, e.g. komunidad -> kumunidad, estudyante -> istudiyanti, internet -> intirnit, suspek -> suspik, punglihok -> punglíhuk, eskwelahan -> iskwiláhan, timan-an -> timan-an, kalahian -> kalahían). Exception: proper names may keep standard capitalization but still use Wolff's a/i/u + accents (e.g. Tagbiláran, Bayáwan, Píping).
2. WOLFF'S ACCENT MARKING SYSTEM:
   - Acute accent (á, í, ú) marks ONLY a LONG vowel (almost always a long stressed open penult, e.g. bátà, káun, gámit, iskwiláhan, punglíhuk, katapúsan, maáyu, kumunidad -> kumunidad [closed/short penult] vs kumunidád? NO, Wolff NEVER puts acute on a short ultima! Final stress with open short penult or closed penult is UNMARKED unless long vowel!).
   - Grave accent (à, ì, ù) marks a glottal stop /ʔ/ at the end of a syllable or word (e.g., walà, dílì, bátà, lahì, balità, batadilà, pùng).
   - Hyphen (-) marks post-consonantal glottal stop (e.g., timan-an, pag-abli, mag-uúma).
   - Short open penult (stress on final syllable, e.g. lakat, balay, sulat, padulung, susama) has NO acute accent.
   - Closed penult with penultimate stress (e.g. intirnit, suspik, pungway, parti) has NO acute accent.
   - Respect morphophonemic stress shifts: e.g., gámit -> paggámit, naggámit; hímu -> paghímu; adtu -> miadtu; ági -> miági; lahì -> kalahían.
3. ENTRY STYLE:
   - Imitate Wolff (1972): concise, scholarly yet clear English definitions; verb conjugation codes in brackets like "[A; a]", "[A2; b]", "[B12; b4]" when POS is "v"; natural, everyday Cebuano example sentences (with Wolff a/i/u spelling and Wolff accents) + idiomatic English translations.
   - If the word is a derived/inflected form of a root (e.g. paggamit from gámit, kalahian from lahì, miadto from adtu, iskwilahan from iskwíla), include "r" with the Wolff root word (e.g. "gámit").
   - Include 1–2 useful derived sub-entries when natural (e.g. verbal/nominal derivatives).

Return ONLY a valid JSON array (no markdown fences) with one object per input item in the exact order:
[
  {
    "rank": 123,
    "hw": "Wolff-spelled accented headword (a/i/u only)",
    "r": "Wolff root word if derived, or empty string",
    "pos": "primary POS code like n, v, a, adv, prep, conj, pron, part, or n/v",
    "sec": [
      {
        "h": "",
        "g": [
          {
            "p": "n",
            "i": "[A; a] (only for verbs, else empty string)",
            "s": [
              {
                "n": "1",
                "t": "concise Wolff-style English definition",
                "i": "",
                "ex": [
                  { "c": "Natural Cebuano example in Wolff a/i/u + accents.", "e": "Natural English translation." }
                ]
              }
            ]
          }
        ]
      }
    ]
  }
]

INPUT ITEMS:
${JSON.stringify(items)}`;
}

async function callGemini(model, prompt) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${API_KEY}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: ctrl.signal,
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: 'application/json',
        },
      }),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`HTTP ${res.status}: ${txt.slice(0, 180)}`);
    }
    const data = await res.json();
    const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const cleaned = raw.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
    return JSON.parse(cleaned);
  } finally {
    clearTimeout(timer);
  }
}

function normalizeGenerated(item, orig) {
  const hw = String(item.hw || orig.word).trim().normalize('NFC');
  const pos = String(item.pos || 'n').trim();
  const r = item.r ? String(item.r).trim().normalize('NFC') : undefined;
  const sec = [];
  const glosses = [];

  for (let si = 0; si < (Array.isArray(item.sec) ? item.sec.length : 0); si++) {
    const rawSec = item.sec[si];
    const gList = [];
    for (const rg of rawSec.g || []) {
      const sList = [];
      for (const rs of rg.s || []) {
        const t = String(rs.t || '').trim();
        if (!t) continue;
        if (glosses.length < 4) {
          const shortG = t.split(/[.;]/)[0].trim();
          if (shortG && !glosses.includes(shortG)) glosses.push(shortG);
        }
        const ex = (rs.ex || [])
          .filter((x) => x && x.c && x.e)
          .map((x) => ({ c: String(x.c).trim().normalize('NFC'), e: String(x.e).trim() }));
        sList.push({
          n: String(rs.n || ''),
          t,
          i: rs.i ? String(rs.i).trim() : undefined,
          ex: ex.length ? ex : undefined,
        });
      }
      if (sList.length) {
        gList.push({
          p: rg.p ? String(rg.p).trim() : undefined,
          i: rg.i ? String(rg.i).trim() : undefined,
          s: sList,
        });
      }
    }
    if (gList.length) {
      sec.push({
        h: si === 0 ? undefined : (rawSec.h ? String(rawSec.h).trim().normalize('NFC') : undefined),
        g: gList,
      });
    }
  }

  // Fallback if malformed
  if (!sec.length) {
    const cleanEn = String(orig.en || '').replace(/^\([^)]+\)\s*/, '').trim();
    glosses.push(cleanEn);
    sec.push({
      g: [{ p: pos.split('/')[0] || 'n', s: [{ n: '', t: cleanEn }] }],
    });
  }

  return {
    id: `w-sup-${orig.rank}`,
    hw,
    lt: getLetter(hw),
    pos,
    r,
    sup: 1, // supplemental Wolff-style entry
    gl: glosses.length ? glosses : undefined,
    sec,
    _origWord: orig.word,
    _rank: orig.rank,
  };
}

async function main() {
  const { missing } = JSON.parse(fs.readFileSync(AUDIT_PATH, 'utf8'));
  let cache = {};
  if (fs.existsSync(CACHE_PATH)) {
    cache = JSON.parse(fs.readFileSync(CACHE_PATH, 'utf8'));
  }

  const todo = missing.filter((m) => !cache[m.rank]);
  console.log(`Total missing: ${missing.length}, cached: ${Object.keys(cache).length}, remaining: ${todo.length}`);
  if (todo.length === 0) {
    console.log('All supplemental Wolff entries already generated!');
    return;
  }

  const batches = [];
  for (let i = 0; i < todo.length; i += BATCH_SIZE) {
    batches.push(todo.slice(i, i + BATCH_SIZE));
  }
  console.log(`Dispatching ${batches.length} batches across ${MODELS.length} Flash models...`);

  let nextIdx = 0;
  let completed = 0;

  async function worker(workerId) {
    let modelIdx = workerId % MODELS.length;
    while (nextIdx < batches.length) {
      const bIdx = nextIdx++;
      const batch = batches[bIdx];
      let success = false;
      for (let attempt = 0; attempt < 3 && !success; attempt++) {
        const model = MODELS[(modelIdx + attempt) % MODELS.length];
        try {
          const arr = await callGemini(model, buildPrompt(batch));
          if (!Array.isArray(arr)) throw new Error('Non-array response');
          const byRank = new Map(arr.map((x) => [Number(x.rank), x]));
          for (const orig of batch) {
            const gen = byRank.get(orig.rank);
            if (gen) cache[orig.rank] = normalizeGenerated(gen, orig);
          }
          fs.writeFileSync(CACHE_PATH, JSON.stringify(cache));
          completed++;
          console.log(`[${completed}/${batches.length}] ${model} OK (total cached: ${Object.keys(cache).length}/${missing.length})`);
          success = true;
        } catch (err) {
          console.warn(`[batch ${bIdx}] ${model} attempt ${attempt + 1} failed: ${err.message}`);
          await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
        }
      }
      modelIdx = (modelIdx + 1) % MODELS.length;
    }
  }

  await Promise.all(MODELS.map((_, i) => worker(i)));

  // Check if any stragglers remain and retry once
  const stillMissing = missing.filter((m) => !cache[m.rank]);
  if (stillMissing.length > 0) {
    console.log(`Retrying ${stillMissing.length} stragglers...`);
    for (let i = 0; i < stillMissing.length; i += 10) {
      const chunk = stillMissing.slice(i, i + 10);
      try {
        const arr = await callGemini(MODELS[0], buildPrompt(chunk));
        const byRank = new Map(arr.map((x) => [Number(x.rank), x]));
        for (const orig of chunk) {
          const gen = byRank.get(orig.rank);
          cache[orig.rank] = normalizeGenerated(gen || {}, orig);
        }
        fs.writeFileSync(CACHE_PATH, JSON.stringify(cache));
      } catch (err) {
        console.error('Straggler retry failed:', err.message);
      }
    }
  }

  console.log(`DONE! Generated ${Object.keys(cache).length} / ${missing.length} supplemental Wolff entries.`);
}

main();
