#!/usr/bin/env node
/**
 * Multi-book batched translator for all 415 Cebuano books in public/bloom-books.bin.
 * Packs up to ~65 pages (~8-10 books) per Gemini request so the entire catalog
 * completes cleanly within Free Tier 15 RPM limits (~2-3 minutes total!).
 *
 * - Resumes automatically from scripts/data/bloom-translations-cache.json.
 * - Preserves verbatim Cebuano text, illustrations, audio IDs, and CC attribution.
 * - Generates natural, context-aware English ('en') and Tagalog ('tl') for every
 *   book title and every non-empty story page.
 */
import fs from "fs";
import zlib from "zlib";
import { GoogleGenAI } from "@google/genai";

const BIN_PATH = "public/bloom-books.bin";
const CACHE_PATH = "scripts/data/bloom-translations-cache.json";
const MODELS = ["gemini-3.5-flash-lite", "gemini-3-flash-preview"];
const MAX_PAGES_PER_BATCH = 105;
const MAX_WORDS_PER_BATCH = 2400;
const MAX_BOOKS_PER_BATCH = 16;
const MIN_REQUEST_INTERVAL_MS = 4500;

if (!process.env.GEMINI_API_KEY) {
  console.error("Missing GEMINI_API_KEY");
  process.exit(1);
}

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

function norm(s) {
  return String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanStr(s) {
  return String(s || "").replace(/\s+/g, " ").trim();
}

function pageCebText(p) {
  return (p.s || [])
    .map((x) => String(x && x.t ? x.t : "").trim())
    .filter(Boolean)
    .join(" ");
}

function wordCount(s) {
  return (String(s || "").match(/\S+/g) || []).length;
}

function pageImgHint(p) {
  const parts = [];
  for (const img of p.i || []) {
    if (img && img.a) parts.push(String(img.a).trim());
    else if (img && img.f) {
      const f = String(img.f)
        .replace(/\.[a-z0-9]+$/i, "")
        .replace(/^(?:aor|sil|bloom|img|image|pic|page|cover|thumb|gemini_generated_image)[-_]?/i, "")
        .replace(/[_\-\d]+/g, " ")
        .trim();
      if (f.length >= 3 && !/^[a-z0-9]{12,}$/i.test(f)) parts.push(f);
    }
  }
  return parts.join("; ").slice(0, 90);
}

function hasGenuine(trans, ceb) {
  const t = cleanStr(trans);
  if (!t) return false;
  if (norm(t) === norm(ceb)) return false;
  return true;
}

const SYSTEM_INSTRUCTION = [
  "You are a fluent native Cebuano, Tagalog/Filipino, and English literary translator specializing in children's stories, folk tales, and everyday spoken Bisaya.",
  "You will receive one or more numbered Cebuano books (or book chunks) with exact book IDs (`id`) and page indices (`i`).",
  "Translate EVERY book title and EVERY provided page into:",
  "1) Natural, warm, accurate English ('en')",
  "2) Natural, everyday conversational Tagalog/Filipino ('tl')",
  "Rules:",
  "- Prioritize full story context and illustration hints over literal word-by-word glossing.",
  "- Understand spoken Cebuano l/w & colloquial forms accurately (lawgan = feed animals, kakà = spider, pisò = chick, búwan = moon/month, tigúwang = elder/old person, suwat = write/letter, huwat = wait, dúwà = play, uwan = rain, súwa = viand, bángaw = rainbow).",
  "- Keep proper names and character names intact (e.g., Moymoy, Lolo Pilo, Nanay Lorafe, Tatay, Dodong, Inday).",
  "- Preserve dialogue quotation marks, tone, and sentence flow.",
  "- If a line is already in Tagalog or English (e.g. a sound effect or bilingual poem), still provide clean English in 'en' and clean Tagalog in 'tl'.",
  "- Return EVERY requested book `id` and EVERY requested page index `i` with non-empty `en` and `tl`.",
  "- Return ONLY valid JSON matching the schema.",
].join("\n");

const BATCH_SCHEMA = {
  type: "object",
  properties: {
    books: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          titleEn: { type: "string" },
          titleTl: { type: "string" },
          pages: {
            type: "array",
            items: {
              type: "object",
              properties: {
                i: { type: "integer" },
                en: { type: "string" },
                tl: { type: "string" },
              },
              required: ["i", "en", "tl"],
            },
          },
        },
        required: ["id", "titleEn", "titleTl", "pages"],
      },
    },
  },
  required: ["books"],
};

let lastReqAt = 0;
async function callGeminiPaced(prompt, attempt = 0) {
  const now = Date.now();
  const wait = Math.max(0, lastReqAt + MIN_REQUEST_INTERVAL_MS - now);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastReqAt = Date.now();

  const model = MODELS[attempt % MODELS.length];
  try {
    const res = await ai.interactions.create({
      model,
      input: prompt,
      system_instruction: SYSTEM_INSTRUCTION,
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: BATCH_SCHEMA,
      },
    });
    const txt = (res.output_text || "").trim();
    if (!txt) throw new Error("Empty output_text");
    return JSON.parse(txt);
  } catch (err) {
    const msg = String(err && err.message ? err.message : err);
    if (attempt < 5) {
      const matchSec = msg.match(/retry in (\d+)s/i);
      // If first failure is rate-limit on primary, fail over immediately to fallback model!
      const waitMs = attempt === 0
        ? 1500
        : matchSec
          ? Math.min(35000, (Number(matchSec[1]) + 2) * 1000)
          : 5000 * attempt;
      console.warn(`  [${model}] Retry #${attempt + 1} in ${Math.round(waitMs / 1000)}s (${msg.slice(0, 110)})`);
      await new Promise((r) => setTimeout(r, waitMs));
      lastReqAt = Date.now();
      return callGeminiPaced(prompt, attempt + 1);
    }
    throw err;
  }
}

function buildWorkItems(books, cache) {
  // Each work item is { id, title, refEn, sm, tp, pages: [{ i, ceb, hint, origEn, origTl }], words }
  const items = [];
  for (const b of books) {
    const c = cache[b.id];
    const missingPages = [];
    let totalNonEmpty = 0;
    for (let i = 0; i < (b.pg || []).length; i++) {
      const ceb = pageCebText(b.pg[i]);
      if (!ceb) continue;
      totalNonEmpty++;
      const pr = c && c.pages && c.pages[i];
      if (!pr || !cleanStr(pr.en) || !cleanStr(pr.tl)) {
        missingPages.push({
          i,
          ceb,
          hint: pageImgHint(b.pg[i]),
          origEn: hasGenuine(b.pg[i].en, ceb) ? cleanStr(b.pg[i].en) : "",
          origTl: hasGenuine(b.pg[i].tl, ceb) ? cleanStr(b.pg[i].tl) : "",
        });
      }
    }
    const needTitle = !c || !cleanStr(c.titleEn) || !cleanStr(c.titleTl);
    if (!needTitle && missingPages.length === 0) continue;

    if (missingPages.length === 0) {
      items.push({
        id: b.id,
        title: b.t,
        refEn: hasGenuine(b.en, b.t) ? cleanStr(b.en) : "",
        sm: b.sm || "",
        tp: b.tp || [],
        pages: [],
        words: wordCount(b.t),
      });
      continue;
    }

    // Split very long books into chunks so each chunk fits comfortably in one batch
    let cur = [];
    let curWords = 0;
    for (const p of missingPages) {
      const pw = wordCount(p.ceb);
      if (cur.length > 0 && (cur.length >= 25 || curWords + pw > 1100)) {
        items.push({
          id: b.id,
          title: b.t,
          refEn: hasGenuine(b.en, b.t) ? cleanStr(b.en) : "",
          sm: b.sm || "",
          tp: b.tp || [],
          pages: cur,
          words: curWords,
        });
        cur = [];
        curWords = 0;
      }
      cur.push(p);
      curWords += pw;
    }
    if (cur.length > 0) {
      items.push({
        id: b.id,
        title: b.t,
        refEn: hasGenuine(b.en, b.t) ? cleanStr(b.en) : "",
        sm: b.sm || "",
        tp: b.tp || [],
        pages: cur,
        words: curWords,
      });
    }
  }
  return items;
}

function packBatches(items) {
  const batches = [];
  let cur = [];
  let curPages = 0;
  let curWords = 0;
  for (const it of items) {
    const pCount = Math.max(1, it.pages.length);
    const sameBookInCur = cur.some((x) => x.id === it.id);
    if (
      cur.length > 0 &&
      (sameBookInCur ||
        cur.length >= MAX_BOOKS_PER_BATCH ||
        curPages + pCount > MAX_PAGES_PER_BATCH ||
        curWords + it.words > MAX_WORDS_PER_BATCH)
    ) {
      batches.push(cur);
      cur = [];
      curPages = 0;
      curWords = 0;
    }
    cur.push(it);
    curPages += pCount;
    curWords += it.words;
  }
  if (cur.length > 0) batches.push(cur);
  return batches;
}

function buildBatchPrompt(batch) {
  const out = ["Translate each Cebuano book below into English ('en') and Tagalog ('tl')."];
  for (const it of batch) {
    out.push("");
    out.push(`=== BOOK id="${it.id}" ===`);
    out.push(`Title: ${it.title}`);
    if (it.refEn) out.push(`Ref EN Title: ${it.refEn}`);
    if (it.sm) out.push(`Summary: ${it.sm.slice(0, 180)}`);
    if (it.tp && it.tp.length) out.push(`Topics: ${it.tp.join(", ")}`);
    for (const p of it.pages) {
      let line = `[i=${p.i}] ${p.ceb}`;
      if (p.hint) line += ` (img: ${p.hint})`;
      if (p.origEn) line += ` [refEN: ${p.origEn}]`;
      if (p.origTl) line += ` [refTL: ${p.origTl}]`;
      out.push(line);
    }
  }
  return out.join("\n");
}

function applyBatchToCache(batch, result, cache) {
  const byId = new Map();
  for (const rb of (result && result.books) || []) {
    if (rb && rb.id) byId.set(String(rb.id), rb);
  }
  let filled = 0;
  for (const it of batch) {
    const rb = byId.get(it.id);
    if (!rb) continue;
    if (!cache[it.id]) cache[it.id] = { titleEn: "", titleTl: "", pages: {} };
    const entry = cache[it.id];
    if (!entry.titleEn && cleanStr(rb.titleEn)) entry.titleEn = cleanStr(rb.titleEn);
    if (!entry.titleTl && cleanStr(rb.titleTl)) entry.titleTl = cleanStr(rb.titleTl);
    if (!entry.pages) entry.pages = {};
    for (const p of rb.pages || []) {
      if (p && Number.isInteger(p.i)) {
        const en = cleanStr(p.en);
        const tl = cleanStr(p.tl);
        if (en && tl) {
          entry.pages[p.i] = { en, tl };
          filled++;
        }
      }
    }
  }
  return filled;
}

function writeBin(raw, cache) {
  let missingTitles = 0;
  let missingPages = 0;
  let totalTranslatedPages = 0;

  for (const b of raw.books) {
    const c = cache[b.id];
    if (c) {
      if (cleanStr(c.titleEn)) b.en = cleanStr(c.titleEn);
      if (cleanStr(c.titleTl)) b.tl = cleanStr(c.titleTl);
    }
    if (!cleanStr(b.en) || !cleanStr(b.tl)) missingTitles++;

    for (let i = 0; i < (b.pg || []).length; i++) {
      const ceb = pageCebText(b.pg[i]);
      if (!ceb) continue;
      const pr = c && c.pages && c.pages[i];
      if (pr && cleanStr(pr.en)) b.pg[i].en = cleanStr(pr.en);
      if (pr && cleanStr(pr.tl)) b.pg[i].tl = cleanStr(pr.tl);
      if (cleanStr(b.pg[i].en) && cleanStr(b.pg[i].tl)) totalTranslatedPages++;
      else missingPages++;
    }
  }

  raw.generatedAt = new Date().toISOString();
  const gz = zlib.gzipSync(Buffer.from(JSON.stringify(raw), "utf8"), { level: 9 });
  fs.writeFileSync(BIN_PATH, gz);
  return { totalTranslatedPages, missingPages, missingTitles, kb: (gz.length / 1024).toFixed(1) };
}

async function main() {
  const raw = JSON.parse(zlib.gunzipSync(fs.readFileSync(BIN_PATH)).toString("utf8"));
  const books = raw.books;
  fs.mkdirSync("scripts/data", { recursive: true });

  let cache = {};
  if (fs.existsSync(CACHE_PATH)) {
    try {
      cache = JSON.parse(fs.readFileSync(CACHE_PATH, "utf8"));
    } catch (_) {
      cache = {};
    }
  }

  const maxBatchesArg = process.argv.find((a) => a.startsWith("--max-batches="));
  const maxBatches = maxBatchesArg ? Number(maxBatchesArg.split("=")[1]) : Infinity;

  const startTime = Date.now();
  let pass = 0;
  let totalBatchesRun = 0;

  while (pass < 3 && totalBatchesRun < maxBatches) {
    pass++;
    const items = buildWorkItems(books, cache);
    if (!items.length) break;
    const batches = packBatches(items);
    console.log(`\n=== Pass ${pass}: ${items.length} work items packed into ${batches.length} batches ===`);

    for (let bi = 0; bi < batches.length && totalBatchesRun < maxBatches; bi++) {
      const batch = batches[bi];
      totalBatchesRun++;
      const t0 = Date.now();
      try {
        const res = await callGeminiPaced(buildBatchPrompt(batch));
        const filled = applyBatchToCache(batch, res, cache);
        fs.writeFileSync(CACHE_PATH, JSON.stringify(cache));
        const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
        const dt = ((Date.now() - t0) / 1000).toFixed(1);
        const sample = batch[0];
        const sc = cache[sample.id] || {};
        console.log(`Batch ${bi + 1}/${batches.length} (${dt}s, total ${elapsed}s): +${filled} pages (${batch.length} books) | e.g. "${sample.title}" -> EN:"${sc.titleEn || ""}" / TL:"${sc.titleTl || ""}"`);
      } catch (err) {
        console.error(`Batch ${bi + 1} FAILED:`, err && err.message ? err.message : err);
      }
    }
  }

  const stats = writeBin(raw, cache);
  console.log("\n========================================");
  console.log(`Elapsed: ${((Date.now() - startTime) / 1000).toFixed(1)}s | Batches run: ${totalBatchesRun}`);
  console.log(`Translated pages: ${stats.totalTranslatedPages} | Missing pages: ${stats.missingPages} | Missing titles: ${stats.missingTitles}`);
  console.log(`Wrote ${BIN_PATH}: ${stats.kb} KB`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
