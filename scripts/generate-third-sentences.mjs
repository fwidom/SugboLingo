import fs from "fs";
import path from "path";
import zlib from "zlib";

const INDEX_PATH = "public/index.html";
const CACHE_PATH = "scripts/data/third-sentence-cache.json";
const API_KEY = process.env.GEMINI_API_KEY;

const MODELS = [
  "gemini-flash-lite-latest",
  "gemini-3.1-flash-lite",
  "gemini-3.1-flash-lite-preview",
];

const args = process.argv.slice(2);
const shouldApply = args.includes("--apply");
const relaxBlank = args.includes("--relax-blank");
const batchSizeArg = args.includes("--batch") ? Number(args[args.indexOf("--batch") + 1]) || 60 : 60;
const concurrencyArg = args.includes("--concurrency") ? Number(args[args.indexOf("--concurrency") + 1]) || 6 : 6;
const maxBatchesArg = args.includes("--max-batches") ? Number(args[args.indexOf("--max-batches") + 1]) || 9999 : 9999;

if (!API_KEY && !shouldApply) {
  console.error("GEMINI_API_KEY is required.");
  process.exit(1);
}

const html = fs.readFileSync(INDEX_PATH, "utf8");
const m = html.match(/const VOCAB_GZ_B64 = "([^"]+)"/);
if (!m) {
  console.error("VOCAB_GZ_B64 not found in public/index.html");
  process.exit(1);
}
const vocab = JSON.parse(zlib.gunzipSync(Buffer.from(m[1], "base64")).toString("utf8"));

fs.mkdirSync(path.dirname(CACHE_PATH), { recursive: true });
let cache = {};
if (fs.existsSync(CACHE_PATH)) {
  try {
    cache = JSON.parse(fs.readFileSync(CACHE_PATH, "utf8"));
  } catch {
    cache = {};
  }
}

function saveCache() {
  fs.writeFileSync(CACHE_PATH, JSON.stringify(cache), "utf8");
}

function stripDiacritics(s) {
  return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function cleanText(t) {
  return String(t || "")
    .replace(/\s*\|\|\s*/g, " ")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s+([.,!?;:])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function isTagalogHeadword(word, enDef) {
  const wLower = stripDiacritics(word).toLowerCase();
  return (
    /tagalog/i.test(enDef || "") ||
    [
      "hindi", "dahil", "naging", "kailangan", "walang", "mayroon",
      "ngunit", "sapagkat", "ito", "iyon", "isang", "bakit", "itong",
      "kanilang", "upang", "habang", "gaya", "parang", "kahit", "maging",
      "atin", "saan", "ng", "nito", "naman", "pero", "kasi", "sila", "nila",
    ].includes(wLower)
  );
}

function canBlankWord(word, ceb) {
  const target = stripDiacritics(word).trim().toLowerCase();
  if (!target) return true;
  if (target.includes(" ")) {
    const plain = stripDiacritics(ceb).toLowerCase();
    return plain.includes(target);
  }
  const tokens = String(ceb || "").split(/([\p{L}\p{N}_'-]+)/u);
  return tokens.some((tok) => stripDiacritics(tok).toLowerCase() === target);
}

function preserveHeadwordDiacritics(word, ceb) {
  const targetPlain = stripDiacritics(word).trim().toLowerCase();
  if (!targetPlain || targetPlain.includes(" ") || stripDiacritics(word) === word) return ceb;
  const tokens = String(ceb || "").split(/([\p{L}\p{N}_'-]+)/u);
  let replaced = false;
  const out = tokens.map((tok) => {
    if (!replaced && stripDiacritics(tok).toLowerCase() === targetPlain) {
      replaced = true;
      const isCap = tok[0] && tok[0] === tok[0].toUpperCase() && tok[0] !== tok[0].toLowerCase();
      if (isCap) {
        return word[0].toUpperCase() + word.slice(1);
      }
      return word.toLowerCase();
    }
    return tok;
  });
  return out.join("");
}

function tokenizePlain(s) {
  return new Set(
    stripDiacritics(s)
      .toLowerCase()
      .replace(/[^a-z0-9\s'-]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 2)
  );
}

function isTooSimilarToExisting(cebNew, existingSents) {
  const newLower = stripDiacritics(cleanText(cebNew)).toLowerCase();
  const newSet = tokenizePlain(cebNew);
  for (const raw of existingSents) {
    if (!raw) continue;
    const exCeb = String(raw).split(" || ")[0] || "";
    const exLower = stripDiacritics(cleanText(exCeb)).toLowerCase();
    if (!exLower) continue;
    if (newLower === exLower) return true;
    const exSet = tokenizePlain(exCeb);
    if (newSet.size >= 4 && exSet.size >= 4) {
      let inter = 0;
      for (const w of newSet) if (exSet.has(w)) inter++;
      const union = newSet.size + exSet.size - inter;
      if (union > 0 && inter / union >= 0.78) return true;
    }
  }
  return false;
}

const WEIRD_RE = /\b(Adil|Kazakh|Tom|Mary|COVID|Duterte|Roque|Velasco|Cayetano|Bostrychus|Pilipinas ko|akong Pilipinas|Australoid|penmanship|petitioner|kantot|rape|penis|vagina|hymen|porn|putang|gago|ulol)\b/i;

function validateSentence(row, item, requireBlank = true) {
  if (!item || typeof item !== "object") return "invalid_object";
  const word = row[1];
  const enDef = row[4] || "";
  const ceb = cleanText(item.ceb);
  const en = cleanText(item.en);
  const tl = cleanText(item.tl);
  if (!ceb || !en || !tl) return "empty_field";
  const cebW = ceb.split(/\s+/).length;
  const enW = en.split(/\s+/).length;
  const tlW = tl.split(/\s+/).length;
  if (cebW < 3 || enW < 3 || tlW < 3) return "too_short";
  if (cebW > 24 || enW > 28 || tlW > 28) return "too_long";
  if (WEIRD_RE.test(ceb) || WEIRD_RE.test(en) || WEIRD_RE.test(tl)) return "weird_artifact";
  if (/[ÕÔÒÓÃÂ]|_/.test(ceb + en + tl)) return "mojibake_or_underscore";
  if (!/[.!?]$/.test(ceb)) return "missing_punct";
  if (
    /\bwala\s+(pa\s+)?(ako|siya|kami|tayo|sila|ka|kayo)\s+(?!ng\b|nang\b|sa\b|na\b|pa\b|din\b|rin\b|rito\b|dito\b|roon\b|doon\b|talaga\b)/i.test(
      tl
    )
  ) {
    return "tl_wala_verb_bug";
  }
  if (/\b(nalang|parin|kase|sya|nya|diba|meron|nung|lalu na)\b/i.test(tl)) return "tl_textspeak";
  if (
    /\b(umiyak|sumigaw|tumakbo|nagtrabaho|nagsalita|kumain|natulog|nag-aral|nagamit|maipatupad)\s+ng\s+(malakas|mabuti|maayos|tama|mabilis|dahan-dahan|husto|buong puso)\b/i.test(
      tl
    )
  ) {
    return "tl_ng_adverb";
  }
  const tagHead = isTagalogHeadword(word, enDef);
  if (!tagHead && /\b(hindi|dahil|naging|kailangan|mayroon|ngunit|sapagkat|datapuwat)\b/i.test(ceb)) {
    return "tagalog_leak_in_ceb";
  }
  if (/\b(dili|kaayo|gihapon|aron|ganahan|karon|ugma|nindot|maayo|kanimo|kanako)\b/i.test(tl)) {
    return "ceb_leak_in_tl";
  }
  if (requireBlank && !tagHead && !canBlankWord(word, ceb)) {
    return "missing_headword";
  }
  if (isTooSimilarToExisting(ceb, [row[6], row[7]])) {
    return "too_similar_to_existing";
  }
  return null;
}

const SYSTEM_PROMPT = `You are a native Cebuano (Bisaya), Tagalog, and English linguist creating a 3rd everyday sample sentence for vocabulary cards in a Cebuano language learning app (SugboLingo).

For each vocabulary word provided, you are given its exact headword, its English and Tagalog definitions, and its 2 existing Cebuano sentences (s1, s2). Write ONE brand-new 3rd sample sentence in natural spoken Cebuano with natural idiomatic English AND Tagalog translations.

STRICT RULES:
1. EVERY sentence must sound like something real Filipino people naturally say in everyday life (home, family, market, food, work, school, travel, weather, friends, feelings, daily routines).
2. DIFFERENT CONTEXT: Your new 3rd sentence MUST use a clearly different everyday situation, subject, and wording from s1 and s2 (for example, if s1 and s2 are statements, try a natural question, polite request, or a fresh scenario).
3. EXACT HEADWORD MATCH: The Cebuano sentence MUST contain the exact target headword (same spelling, case-insensitive) as a standalone word so it works in a fill-in-the-blank quiz! Use the headword with the exact meaning given in enDef. (Only exception: if enDef explicitly marks a bound particle/Tagalog loanword that cannot stand alone.)
4. AUTHENTIC CEBUANO: Use natural, grammatical Cebuano (Bisaya) — proper focus/aspect, proper "og" vs "ug", proper "dílì"/"walà", NEVER leak Tagalog words like "hindi", "dahil", "naging", "kailangan", "mayroon", "ngunit", "sapagkat" into Cebuano.
5. AUTHENTIC TAGALOG: Use natural, grammatical everyday Tagalog — proper "hindi" vs "wala" (e.g. "Hindi pa siya dumarating", NEVER "Wala pa siya dumarating"), proper "ng" vs "nang" ("nang mabuti", "nang malakas"), NO text-speak ("nalang", "parin", "kase", "sya", "nya", "meron", "nung"), and NO Cebuano words ("dili", "kaayo", "gihapon", "aron", "ganahan", "karon", "ugma", "nindot", "maayo").
6. NATURAL ENGLISH: Natural everyday English matching the exact tense, person, and nuance of the Cebuano and Tagalog.
7. LENGTH & FORMAT: 5 to 14 words, properly capitalized, ending with . ? or !.
8. OUTPUT ONLY a compact JSON array matching the input order:
[{"rank": 102, "ceb": "...", "en": "...", "tl": "..."}]`;

const modelCooldownUntil = new Map();

function pickAvailableModel(preferredIdx) {
  const now = Date.now();
  for (let offset = 0; offset < MODELS.length; offset++) {
    const mName = MODELS[(preferredIdx + offset) % MODELS.length];
    const until = modelCooldownUntil.get(mName) || 0;
    if (now >= until) return mName;
  }
  return MODELS[preferredIdx % MODELS.length];
}

async function callGeminiBatch(batch, workerIdx, attempt = 1, errHints = null) {
  const payloadItems = batch.map((row) => {
    const s1 = String(row[6] || "").split(" || ")[0].trim();
    const s2 = String(row[7] || "").split(" || ")[0].trim();
    const obj = {
      rank: row[0],
      word: row[1],
      enDef: row[4] || "",
      tlDef: row[5] || "",
      s1,
      s2,
    };
    if (errHints && errHints.has(row[0])) {
      obj.fix = errHints.get(row[0]);
    }
    return obj;
  });

  const userPrompt = `Write 1 fresh, distinct everyday Cebuano sample sentence (with English and Tagalog translations) for each of these ${payloadItems.length} words. Return a JSON array of ${payloadItems.length} objects with keys "rank", "ceb", "en", "tl".\n\n${JSON.stringify(payloadItems)}`;

  const modelName = pickAvailableModel(workerIdx + attempt - 1);
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${API_KEY}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  try {
    const res = await fetch(url, {
      method: "POST",
      signal: controller.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [{ parts: [{ text: userPrompt }] }],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: errHints ? 0.3 : 0.45,
          maxOutputTokens: 16384,
        },
      }),
    });
    clearTimeout(timer);

    if (!res.ok) {
      const txt = await res.text();
      if (res.status === 429) {
        modelCooldownUntil.set(modelName, Date.now() + 25000);
      } else if (res.status >= 500) {
        modelCooldownUntil.set(modelName, Date.now() + 10000);
      }
      if ((res.status === 429 || res.status >= 500) && attempt <= 6) {
        await new Promise((r) => setTimeout(r, 1500 * attempt));
        return callGeminiBatch(batch, workerIdx, attempt + 1, errHints);
      }
      throw new Error(`${modelName} HTTP ${res.status}: ${txt.slice(0, 160)}`);
    }

    const json = await res.json();
    const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) throw new Error(`${modelName} empty response`);
    const parsed = JSON.parse(rawText);
    if (!Array.isArray(parsed)) throw new Error(`${modelName} non-array JSON`);
    return { modelName, parsed };
  } catch (err) {
    clearTimeout(timer);
    if (attempt <= 4) {
      await new Promise((r) => setTimeout(r, 1200 * attempt));
      return callGeminiBatch(batch, workerIdx, attempt + 1, errHints);
    }
    throw err;
  }
}

function getPendingRows(requireBlank = true) {
  const pending = [];
  for (const row of vocab) {
    if (row[8] && String(row[8]).trim().length > 0) continue;
    const cached = cache[String(row[0])];
    if (cached && !validateSentence(row, cached, requireBlank)) continue;
    pending.push(row);
  }
  return pending;
}

async function runGenerationPass(rows, batchSize, concurrency, requireBlank, errHints = null) {
  const batches = [];
  for (let i = 0; i < rows.length; i += batchSize) {
    batches.push(rows.slice(i, i + batchSize));
  }
  const toRun = batches.slice(0, maxBatchesArg);
  let nextIdx = 0;
  let accepted = 0;
  let rejected = 0;
  let doneBatches = 0;
  const rejectReasons = {};
  const failedHints = new Map();

  async function worker(wId) {
    while (true) {
      const idx = nextIdx++;
      if (idx >= toRun.length) break;
      const batch = toRun[idx];
      const byRank = new Map(batch.map((r) => [r[0], r]));
      try {
        const { modelName, parsed } = await callGeminiBatch(batch, wId, 1, errHints);
        let batchOk = 0;
        let batchBad = 0;
        for (const item of parsed) {
          const rank = Number(item.rank);
          const row = byRank.get(rank);
          if (!row) continue;
          const fixedCeb = preserveHeadwordDiacritics(row[1], cleanText(item.ceb));
          const cleaned = {
            ceb: fixedCeb,
            en: cleanText(item.en),
            tl: cleanText(item.tl),
          };
          const err = validateSentence(row, cleaned, requireBlank);
          if (!err) {
            cache[String(rank)] = cleaned;
            batchOk++;
            accepted++;
          } else {
            batchBad++;
            rejected++;
            rejectReasons[err] = (rejectReasons[err] || 0) + 1;
            failedHints.set(rank, `Previous attempt failed check: ${err}. Ensure exact headword "${row[1]}" is included cleanly and sentence differs from s1/s2.`);
          }
        }
        saveCache();
        doneBatches++;
        console.log(
          `[${doneBatches}/${toRun.length}] (${modelName}) +${batchOk} ok, ${batchBad} rejected | total cached: ${Object.keys(cache).length}`
        );
      } catch (err) {
        doneBatches++;
        console.error(`[${doneBatches}/${toRun.length}] BATCH ERR: ${err.message}`);
      }
    }
  }

  const workers = [];
  for (let w = 0; w < Math.min(concurrency, toRun.length); w++) {
    workers.push(worker(w));
  }
  await Promise.all(workers);
  return { accepted, rejected, rejectReasons, failedHints };
}

function applyToIndexHtml() {
  // Build high-confidence sentence accent lookup from existing S1/S2 sentences so S3 matches their Wolff diacritics
  const accentFreq = new Map();
  for (const c of vocab) {
    for (const s of [c[6], c[7], c[8]]) {
      if (!s) continue;
      const ceb = String(s).split(" || ")[0] || "";
      for (const rawTok of ceb.split(/\s+/)) {
        const clean = rawTok.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "");
        if (clean.length < 2) continue;
        const low = clean.toLowerCase();
        const plain = stripDiacritics(low);
        if (!accentFreq.has(plain)) accentFreq.set(plain, new Map());
        const fm = accentFreq.get(plain);
        fm.set(low, (fm.get(low) || 0) + 1);
      }
    }
  }
  const safeAccentMap = new Map();
  for (const [plain, fm] of accentFreq.entries()) {
    let total = 0, bestForm = "", bestCnt = 0;
    for (const [f, cnt] of fm.entries()) {
      total += cnt;
      if (cnt > bestCnt) { bestCnt = cnt; bestForm = f; }
    }
    if (bestForm !== plain && bestCnt >= 5 && bestCnt / total >= 0.85) {
      safeAccentMap.set(plain, bestForm);
    }
  }

  let applied = 0;
  let already3 = 0;
  let stillMissing = 0;
  let capFixed = 0;
  let accApplied = 0;

  for (const row of vocab) {
    if (row[8] && String(row[8]).trim().length > 0) {
      already3++;
      continue;
    }
    const cached = cache[String(row[0])];
    if (cached && cached.ceb && cached.en && cached.tl) {
      const hwPlain = stripDiacritics(row[1]).toLowerCase();
      const isProperInExisting = [row[6], row[7]].some((raw) => {
        const ceb = String(raw || "").split(" || ")[0] || "";
        const toks = ceb.split(/\s+/).slice(1);
        return toks.some((t) => {
          const cl = t.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "");
          return stripDiacritics(cl).toLowerCase() === hwPlain && cl[0] && cl[0] === cl[0].toUpperCase() && cl[0] !== cl[0].toLowerCase();
        });
      });

      const parts = cached.ceb.split(/([\p{L}\p{N}_'-]+)/u);
      for (let i = 0; i < parts.length; i++) {
        const tok = parts[i];
        if (!/[\p{L}]/u.test(tok)) continue;
        const plain = stripDiacritics(tok).toLowerCase();
        const isCap = tok[0] === tok[0].toUpperCase() && tok[0] !== tok[0].toLowerCase();
        if (plain === hwPlain && isProperInExisting && !isCap) {
          parts[i] = tok[0].toUpperCase() + tok.slice(1);
          capFixed++;
        } else if (plain !== hwPlain && stripDiacritics(tok) === tok && safeAccentMap.has(plain)) {
          const acc = safeAccentMap.get(plain);
          parts[i] = isCap ? (acc[0].toUpperCase() + acc.slice(1)) : acc;
          accApplied++;
        }
      }
      const polishedCeb = parts.join("");
      row[8] = `${polishedCeb} || ${cached.en} || ${cached.tl}`;
      applied++;
    } else {
      stillMissing++;
    }
  }
  const gz = zlib.gzipSync(Buffer.from(JSON.stringify(vocab), "utf8"), { level: 9 }).toString("base64");
  const updatedHtml = html.replace(/const VOCAB_GZ_B64 = "[^"]+"/, `const VOCAB_GZ_B64 = "${gz}"`);
  fs.writeFileSync(INDEX_PATH, updatedHtml, "utf8");
  console.log(`\nAPPLIED to ${INDEX_PATH}: already3=${already3}, newlyApplied=${applied}, stillMissing=${stillMissing}`);
  console.log(`Polished: capFixed=${capFixed}, accApplied=${accApplied}, safeAccentVocab=${safeAccentMap.size}`);
  console.log(`New VOCAB_GZ_B64 length: ${gz.length.toLocaleString()} chars`);
}

async function main() {
  const requireBlank = !relaxBlank;
  if (shouldApply) {
    applyToIndexHtml();
    return;
  }

  const pending = getPendingRows(requireBlank);
  console.log(`Total vocab: ${vocab.length} | Already cached: ${Object.keys(cache).length} | Pending: ${pending.length}`);
  if (!pending.length) {
    console.log("All 5,000 word cards already have 3 validated sentences in cache! Run with --apply to write.");
    return;
  }

  const res1 = await runGenerationPass(pending, batchSizeArg, concurrencyArg, requireBlank);
  console.log("\nPass 1 summary:", { accepted: res1.accepted, rejected: res1.rejected, rejectReasons: res1.rejectReasons });

  // Automatic focused repair pass for any words still pending
  const pending2 = getPendingRows(requireBlank);
  if (pending2.length > 0 && pending2.length <= 600 && maxBatchesArg > 10) {
    console.log(`\nStarting Repair Pass for ${pending2.length} remaining words (batch=25)...`);
    const res2 = await runGenerationPass(pending2, 25, Math.min(concurrencyArg, 4), requireBlank, res1.failedHints);
    console.log("Repair Pass summary:", { accepted: res2.accepted, rejected: res2.rejected, rejectReasons: res2.rejectReasons });
  }

  const stillLeft = getPendingRows(requireBlank);
  console.log(`\nDone. Remaining pending (strict): ${stillLeft.length}`);
  if (stillLeft.length > 0 && stillLeft.length <= 40) {
    console.log("Remaining words:", stillLeft.map((r) => `#${r[0]} ${r[1]}`).join(", "));
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
