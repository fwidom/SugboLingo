import fs from "fs";
import path from "path";
import zlib from "zlib";

const INDEX_PATH = "public/index.html";
const CACHE_PATH = "scripts/data/curated-5000-cache.json";
const API_KEY = process.env.GEMINI_API_KEY;
const BATCH_SIZE = 50;
const MODELS = [
  "gemini-3.1-flash-lite",
  "gemini-3.1-flash-lite-preview",
  "gemini-flash-lite-latest",
  "gemini-flash-latest",
  "gemini-3-flash-preview",
];
const CONCURRENCY = MODELS.length;

const args = process.argv.slice(2);
const maxBatchesArg = args.includes("--max-batches")
  ? Number(args[args.indexOf("--max-batches") + 1]) || 999
  : 999;
const shouldApply = args.includes("--apply");
const repairMode = args.includes("--repair");
const relaxBlank = args.includes("--relax-blank");

if (!API_KEY) {
  console.error("GEMINI_API_KEY is required.");
  process.exit(1);
}

const html = fs.readFileSync(INDEX_PATH, "utf8");
const m = html.match(/const VOCAB_GZ_B64 = "([^"]+)"/);
if (!m) {
  console.error("VOCAB_GZ_B64 not found in public/index.html");
  process.exit(1);
}

const data = JSON.parse(zlib.gunzipSync(Buffer.from(m[1], "base64")).toString("utf8"));

fs.mkdirSync(path.dirname(CACHE_PATH), { recursive: true });
let cache = {};
if (fs.existsSync(CACHE_PATH)) {
  try {
    cache = JSON.parse(fs.readFileSync(CACHE_PATH, "utf8"));
  } catch (e) {
    cache = {};
  }
}

function saveCache() {
  fs.writeFileSync(CACHE_PATH, JSON.stringify(cache), "utf8");
}

function stripDiacritics(s) {
  return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function canBlankWord(word, ceb) {
  const target = stripDiacritics(word).trim().toLowerCase();
  if (!target) return true;
  const tokens = String(ceb || "").split(/([\p{L}\p{N}_'-]+)/u);
  return tokens.some((tok) => stripDiacritics(tok).toLowerCase() === target);
}

const WEIRD_RE = /\b(Adil|Kazakh|Tom|Mary|COVID|Duterte|Roque|Velasco|Cayetano|Bostrychus|Pilipinas ko|akong Pilipinas|Australoid|penmanship|petitioner|kantot|rape|penis|vagina|hymen|porn|putang|gago|ulol)\b/i;

function isExistingRowClean(row) {
  const rank = row[0];
  const sents = [row[6], row[7], row[8]].filter(Boolean);
  if (sents.length < 2) return false;
  if (rank <= 100 && sents.length < 3) return false;
  for (const s of sents) {
    if (!s.includes(" || ")) return false;
    const parts = s.split(" || ").map((x) => x.trim());
    if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return false;
    if (WEIRD_RE.test(s)) return false;
  }
  return true;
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
  return /tagalog/i.test(enDef || "") || [
    "hindi", "dahil", "naging", "kailangan", "walang", "mayroon",
    "ngunit", "sapagkat", "ito", "iyon", "isang", "bakit", "itong",
    "kanilang", "upang", "habang", "gaya", "parang", "kahit", "maging",
    "atin", "saan", "ng", "nito", "naman", "pero", "kasi", "sila", "nila"
  ].includes(wLower);
}

function validatePair(word, enDef, item, requireBlank = true) {
  if (!item || typeof item !== "object") return "invalid_object";
  const ceb = cleanText(item.ceb);
  const en = cleanText(item.en);
  const tl = cleanText(item.tl);
  if (!ceb || !en || !tl) return "empty_field";
  if (ceb.split(/\s+/).length < 3 || en.split(/\s+/).length < 3 || tl.split(/\s+/).length < 3) return "too_short";
  if (ceb.split(/\s+/).length > 26 || en.split(/\s+/).length > 28 || tl.split(/\s+/).length > 28) return "too_long";
  if (WEIRD_RE.test(ceb) || WEIRD_RE.test(en) || WEIRD_RE.test(tl)) return "weird_artifact";
  if (/[ÕÔÒÓÃÂ]|_/.test(ceb + en + tl)) return "mojibake_or_underscore";
  if (/\bwala\s+(pa\s+)?(ako|siya|kami|tayo|sila|ka|kayo)\s+(?!ng\b|nang\b|sa\b|na\b|pa\b|din\b|rin\b|rito\b|dito\b|roon\b|doon\b|talaga\b)/i.test(tl)) {
    return "tl_wala_verb_bug";
  }
  if (/\b(nalang|parin|kase|sya|nya|diba|meron|nung|lalu na)\b/i.test(tl)) return "tl_textspeak";
  if (/\b(umiyak|sumigaw|tumakbo|nagtrabaho|nagsalita|kumain|natulog|nag-aral|nagamit|maipatupad)\s+ng\s+(malakas|mabuti|maayos|tama|mabilis|dahan-dahan|husto|buong puso)\b/i.test(tl)) {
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
  return null;
}

function validateRowSentences(row, sents, requireBlank = true) {
  const rank = row[0];
  const word = row[1];
  const enDef = row[4] || "";
  const expectedCount = rank <= 100 ? 3 : 2;
  if (!Array.isArray(sents) || sents.length < expectedCount) return "too_few_sentences";
  const seenCeb = new Set();
  for (let i = 0; i < expectedCount; i++) {
    const err = validatePair(word, enDef, sents[i], requireBlank);
    if (err) return `s${i + 1}:${err}`;
    const k = cleanText(sents[i].ceb).toLowerCase();
    if (seenCeb.has(k)) return "duplicate_sentence";
    seenCeb.add(k);
  }
  return null;
}

const SYSTEM_PROMPT = `You are a native Cebuano (Bisaya), Tagalog, and English linguist creating everyday example sentences for a Cebuano language learning app (SugboLingo).

For each vocabulary word provided, write natural, everyday, conversational spoken Cebuano sample sentences with natural idiomatic English AND natural idiomatic Tagalog translations.

STRICT RULES:
1. EVERY sentence must sound like something real Filipino people naturally say in day-to-day life (home, family, market, food, work, school, travel, weather, friends, feelings, daily routines).
2. NEVER write weird, robotic, encyclopedic, biblical, political, news-headline, or awkward sentences (NEVER use "Tom", "Mary", "Adil", "Kazakh", "COVID", "Duterte", or unnatural possessives like "akong Pilipinas" / "Pilipinas ko").
3. CRITICAL — EXACT WORD MATCH: Every Cebuano sentence MUST include the exact target headword (same spelling, case-insensitive) as a standalone word so it works in a fill-in-the-blank exercise! (Exception: if the headword is explicitly a Tagalog loanword or bound affix that cannot stand alone in Cebuano, use the natural Cebuano equivalent or show it naturally in context.)
4. CEBUANO GRAMMAR: Use authentic, grammatical Cebuano (Bisaya) — proper focus/aspect, proper "og" vs "ug", proper "dili"/"wala", NEVER leak Tagalog words like "naging", "dahil", "hindi", "kailangan" into Cebuano.
5. TAGALOG GRAMMAR: Use natural, grammatical everyday Tagalog — proper "hindi" vs "wala" (e.g., "Hindi pa siya dumarating", NEVER "Wala pa siya dumarating"), proper "ng" vs "nang" (e.g., "nang mabuti", "nang malakas", "nang tama"), proper linkers "-ng"/"na", proper aspect/tense matching the Cebuano & English, NO text-speak ("nalang", "parin", "kase", "sya", "nya", "meron", "nung").
6. ENGLISH GRAMMAR: Use natural, idiomatic everyday English matching the exact tense, person, and meaning of the Cebuano and Tagalog.
7. DIVERSITY & LENGTH: Each word's 2 (or 3) sentences must use DIFFERENT everyday contexts and scenarios. Keep sentences concise (5–13 words), properly capitalized, and ending with proper punctuation (. ? !).
8. OUTPUT FORMAT: Return ONLY a compact JSON array matching the input order:
[{"rank": 37, "sentences": [{"ceb": "...", "en": "...", "tl": "..."}, ...]}]`;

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

async function callGeminiBatch(batch, workerIdx, attempt = 1, hint = null) {
  const payloadItems = batch.map((row) => {
    const count = row[0] <= 100 ? 3 : 2;
    const obj = {
      rank: row[0],
      word: row[1],
      enDef: row[4] || "",
      tlDef: row[5] || "",
      count,
    };
    if (hint) obj.note = hint;
    return obj;
  });

  const userPrompt = `Generate natural everyday Cebuano, English, and Tagalog sample sentences for these ${payloadItems.length} words. Return a JSON array of ${payloadItems.length} objects with keys "rank" and "sentences" (exact count per word as specified in "count").\n\n${JSON.stringify(payloadItems)}`;

  const modelName = pickAvailableModel(workerIdx + attempt - 1);
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${API_KEY}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 35000);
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
          temperature: repairMode ? 0.3 : 0.45,
          maxOutputTokens: 16384,
        },
      }),
    });
    clearTimeout(timer);

    if (!res.ok) {
      const txt = await res.text();
      if (res.status === 429) {
        modelCooldownUntil.set(modelName, Date.now() + 30000);
      } else if (res.status >= 500) {
        modelCooldownUntil.set(modelName, Date.now() + 12000);
      }
      if ((res.status === 429 || res.status >= 500) && attempt <= 5) {
        await new Promise((r) => setTimeout(r, 1200 * attempt));
        return callGeminiBatch(batch, workerIdx, attempt + 1, hint);
      }
      throw new Error(`${modelName} HTTP ${res.status}: ${txt.slice(0, 180)}`);
    }

    const json = await res.json();
    const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) throw new Error(`${modelName} empty response`);
    const parsed = JSON.parse(rawText);
    if (!Array.isArray(parsed)) throw new Error(`${modelName} non-array JSON`);
    return { modelName, parsed };
  } catch (err) {
    clearTimeout(timer);
    if (attempt <= 3) {
      await new Promise((r) => setTimeout(r, 1000 * attempt));
      return callGeminiBatch(batch, workerIdx, attempt + 1, hint);
    }
    throw err;
  }
}

async function main() {
  const requireBlank = !relaxBlank;
  const targetRows = [];
  for (const row of data) {
    if (isExistingRowClean(row)) continue;
    const cached = cache[String(row[0])];
    if (cached && !validateRowSentences(row, cached, requireBlank)) continue;
    targetRows.push(row);
  }

  console.log("Total cached:", Object.keys(cache).length, "| Remaining uncached/invalid:", targetRows.length);

  if (targetRows.length > 0 && !args.includes("--apply-only")) {
    const batchSize = repairMode ? 25 : BATCH_SIZE;
    const allBatches = [];
    for (let i = 0; i < targetRows.length; i += batchSize) {
      allBatches.push(targetRows.slice(i, i + batchSize));
    }
    const batchesToRun = allBatches.slice(0, maxBatchesArg);
    console.log(`Running ${batchesToRun.length}/${allBatches.length} batches (batchSize=${batchSize}, concurrency=${CONCURRENCY}, requireBlank=${requireBlank})...`);

    const hint = repairMode
      ? (requireBlank
          ? "CRITICAL: Every Cebuano sentence MUST include the exact standalone headword spelling, and all 3 languages must be natural everyday speech."
          : "Make sure all 3 fields (ceb, en, tl) are natural everyday sentences matching the meaning, with proper Cebuano and Tagalog grammar.")
      : null;

    let nextIdx = 0;
    let done = 0;
    let saved = 0;
    let rejected = 0;
    const startMs = Date.now();

    async function worker(wIdx) {
      while (true) {
        const idx = nextIdx++;
        if (idx >= batchesToRun.length) break;
        const batch = batchesToRun[idx];
        const byRank = new Map(batch.map((r) => [r[0], r]));
        try {
          const { modelName, parsed } = await callGeminiBatch(batch, wIdx, 1, hint);
          let batchOk = 0;
          let batchRej = 0;
          for (const item of parsed) {
            const rank = Number(item?.rank);
            const row = byRank.get(rank);
            if (!row) continue;
            const sents = Array.isArray(item.sentences) ? item.sentences : [];
            const err = validateRowSentences(row, sents, requireBlank);
            if (!err) {
              const count = rank <= 100 ? 3 : 2;
              cache[String(rank)] = sents.slice(0, count).map((s) => ({
                ceb: cleanText(s.ceb),
                en: cleanText(s.en),
                tl: cleanText(s.tl),
              }));
              saved++;
              batchOk++;
            } else {
              rejected++;
              batchRej++;
            }
          }
          done++;
          if (done % 5 === 0 || done === batchesToRun.length) {
            saveCache();
            const elapsed = ((Date.now() - startMs) / 1000).toFixed(1);
            console.log(`[${done}/${batchesToRun.length}] (${modelName}) +${batchOk} ok, ${batchRej} rej | total saved=${saved} rej=${rejected} | cache=${Object.keys(cache).length} | ${elapsed}s`);
          }
        } catch (err) {
          done++;
          console.error(`Batch ${idx + 1} failed:`, err.message);
        }
      }
    }

    await Promise.all(Array.from({ length: CONCURRENCY }, (_, i) => worker(i)));
    saveCache();
    console.log(`Run finished! Saved=${saved}, Rejected=${rejected}, Total cached=${Object.keys(cache).length}`);
  }

  if (shouldApply || args.includes("--apply-only")) {
    let appliedRows = 0;
    let missingRows = [];
    for (const row of data) {
      if (isExistingRowClean(row)) continue;
      const cached = cache[String(row[0])];
      if (cached && cached.length >= 2) {
        row[6] = `${cached[0].ceb} || ${cached[0].en} || ${cached[0].tl}`;
        row[7] = `${cached[1].ceb} || ${cached[1].en} || ${cached[1].tl}`;
        row[8] = cached[2] ? `${cached[2].ceb} || ${cached[2].en} || ${cached[2].tl}` : "";
        appliedRows++;
      } else {
        missingRows.push([row[0], row[1]]);
      }
    }
    console.log("\n=== APPLY SUMMARY ===");
    console.log("Applied curated rows:", appliedRows, "| Still missing:", missingRows.length);
    if (missingRows.length > 0) console.log("Sample missing:", missingRows.slice(0, 20));

    let totalTriple = 0, totalNonTriple = 0, rowsLessThan2 = 0, blankableRows = 0;
    for (const row of data) {
      const sents = [row[6], row[7], row[8]].filter(Boolean);
      if (sents.length < 2) rowsLessThan2++;
      let anyBlank = false;
      for (const s of sents) {
        if (s.includes(" || ") && s.split(" || ").filter((x) => x.trim()).length === 3) {
          totalTriple++;
          if (canBlankWord(row[1], s.split(" || ")[0])) anyBlank = true;
        } else {
          totalNonTriple++;
        }
      }
      if (anyBlank) blankableRows++;
    }
    console.log("FINAL DB STATS:", { totalRows: data.length, totalTriple, totalNonTriple, rowsLessThan2, blankableRows });

    const gzB64 = zlib.gzipSync(Buffer.from(JSON.stringify(data), "utf8"), { level: 9 }).toString("base64");
    const newHtml = html.replace(/const VOCAB_GZ_B64 = "[^"]+"/, `const VOCAB_GZ_B64 = "${gzB64}"`);
    fs.writeFileSync(INDEX_PATH, newHtml, "utf8");
    console.log("Updated public/index.html VOCAB_GZ_B64! New b64 length:", gzB64.length);
  }
}

main().catch((e) => {
  console.error("FATAL:", e);
  process.exit(1);
});
