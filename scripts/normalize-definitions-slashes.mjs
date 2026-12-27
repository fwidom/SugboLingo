#!/usr/bin/env node
/**
 * Normalizes multi-translation separators (";" and list ",") to " / " across
 * all 5,000 English (item[4]) and Tagalog (item[5]) definitions in
 * public/index.html (VOCAB_GZ_B64), while preserving parenthetical description
 * notes and genuine prose commas inside single explanatory clauses.
 *
 * Usage:
 *   node scripts/normalize-definitions-slashes.mjs --dry-run
 *   node scripts/normalize-definitions-slashes.mjs
 */

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HTML_PATH = path.resolve(__dirname, "../public/index.html");
const DRY_RUN = process.argv.includes("--dry-run");

// Comma before these multi-word English clause introducers is grammatical prose,
// NOT a separator between alternate translations.
const ALWAYS_PROSE_AFTER_COMMA_RE = /^(?:especially|esp\.?|such as|including|particularly|specifically|namely|e\.g\.|i\.e\.|as opposed|for example|rather than|instead of|other than)\b/i;
const CLAUSE_PROSE_AFTER_COMMA_RE = /^(?:usually|often|typically|mostly|generally|which|who|whom|whose|where|when|while|whereas|although|though|because|unless|until|before|after|since|with|without|having|using|making|letting|giving|causing|resulting|consisting|composed|relating|referring|pertaining|belonging|denoting|indicating|expressing|as in|as if|as though|as well|not just|not only|not going|more than|less than|but not|and not|or not|the smallest|the largest|the first|the last|the act|a proposal|a person|a kind|a type)\b/i;

// Split text outside parentheses on a delimiter regex.
function splitOutsideParens(str, delimRe) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === "(") depth++;
    else if (ch === ")" && depth > 0) depth--;
    else if (depth === 0) {
      const slice = str.slice(i);
      const m = slice.match(delimRe);
      if (m && m.index === 0) {
        parts.push(str.slice(start, i));
        i += m[0].length - 1;
        start = i + 1;
      }
    }
  }
  parts.push(str.slice(start));
  return parts;
}

function normalizeTagalog(raw) {
  if (!raw) return raw;
  const s = String(raw).trim();
  if (s === "(katumbas sa Ingles)") return s;
  const semiParts = splitOutsideParens(s, /\s*;\s*/);
  const items = [];
  const seen = new Set();
  for (const sp of semiParts) {
    const slashParts = splitOutsideParens(sp, /\s+\/\s+/);
    for (const part of slashParts) {
      const cleaned = part.trim();
      if (!cleaned) continue;
      const key = cleaned.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        items.push(cleaned);
      }
    }
  }
  return items.join(" / ");
}

function normalizeEnglishClauseCommas(clause) {
  if (!clause.includes(",")) return clause;
  const parens = [];
  const masked = clause.replace(/\([^)]*\)/g, (m) => {
    const idx = parens.push(m) - 1;
    return `__PAREN_${idx}__`;
  });
  const unmask = (t) => t.replace(/__PAREN_(\d+)__/g, (_, i) => parens[Number(i)]);

  // Don't touch if it contains inline Cebuano accented example text
  if (/[áéíóúàèìòùÁÉÍÓÚÀÈÌÒÙ]/.test(masked)) return clause;

  const segs = masked.split(/\s*,\s*/);
  if (segs.length <= 1) return clause;

  let out = segs[0].trim();
  for (let i = 1; i < segs.length; i++) {
    const next = segs[i].trim();
    if (!next) continue;
    const prevPlain = out.replace(/__PAREN_\d+__/g, "").trim();
    const nextPlain = next.replace(/__PAREN_\d+__/g, "").trim();
    const prevSeg = prevPlain.split(/\s+\/\s+/).pop().trim();

    const oxfordOr = nextPlain.match(/^or\s+([a-zA-Z'\- ]{1,24})$/);
    const prevWordCount = prevSeg.split(/\s+/).filter(Boolean).length;
    const nextWordCount = nextPlain.split(/\s+/).filter(Boolean).length;

    const isShortStandalone = nextWordCount <= 2 && !ALWAYS_PROSE_AFTER_COMMA_RE.test(nextPlain);
    const isProse =
      ALWAYS_PROSE_AFTER_COMMA_RE.test(nextPlain) ||
      (!isShortStandalone && CLAUSE_PROSE_AFTER_COMMA_RE.test(nextPlain)) ||
      (!isShortStandalone && /^(?:and|or|but|yet|nor)\b/i.test(nextPlain) && !oxfordOr) ||
      prevWordCount > 7 ||
      nextWordCount > 7 ||
      (prevWordCount >= 4 && /\b(?:that|which|when|where|because|although|if|while)\b/i.test(prevSeg));

    if (oxfordOr && segs.length >= 3 && prevWordCount <= 3) {
      out += " / " + next.replace(/^or\s+/i, "").trim();
    } else if (isProse) {
      out += ", " + next;
    } else {
      out += " / " + next;
    }
  }
  return unmask(out);
}

function normalizeEnglish(raw) {
  if (!raw) return raw;
  let s = String(raw).trim();

  let prefix = "";
  const rootM = s.match(/^(\[root:\s*[^\]]+\]\s*)/i);
  if (rootM) {
    prefix += rootM[1];
    s = s.slice(rootM[0].length);
  }
  const posM = s.match(/^(\([a-z/]+\)\s*)/i);
  if (posM) {
    prefix += posM[1];
    s = s.slice(posM[0].length);
  }

  const semiParts = splitOutsideParens(s, /\s*;\s*/);
  const normalizedClauses = [];
  const seen = new Set();

  for (const part of semiParts) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const withSlashes = normalizeEnglishClauseCommas(trimmed);
    // Split on spaced slashes only so tight pairs like "him/her" stay intact
    const slashParts = splitOutsideParens(withSlashes, /\s+\/\s+/);
    const dedupedSub = [];
    for (const sp of slashParts) {
      const c = sp.trim();
      if (!c) continue;
      const key = c.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        dedupedSub.push(c);
      }
    }
    if (dedupedSub.length) {
      normalizedClauses.push(dedupedSub.join(" / "));
    }
  }

  return (prefix + normalizedClauses.join(" / ")).trim();
}

const MALFORMED_EN_FIXES = {
  328: "(adv) from / resident of / native of (denoting origin or residency)",
  436: "(pron) which one / where (asking location or choice)",
  692: "(v) how was it done / in what manner (past / completed, object focus)",
  1466: "(noun) facility / amenity",
  2211: "(verb) signed / was signed (past / completed, object focus)",
  3308: "(adv) here / hither (towards speaker and listener)",
  3675: "(noun) shark (predatory marine fish)",
};

function main() {
  const html = fs.readFileSync(HTML_PATH, "utf8");
  const m = html.match(/const VOCAB_GZ_B64 = "([^"]+)";/);
  if (!m) throw new Error("VOCAB_GZ_B64 not found");

  const vocab = JSON.parse(zlib.gunzipSync(Buffer.from(m[1], "base64")).toString("utf8"));
  let enChanged = 0;
  let tlChanged = 0;
  const samples = [];

  for (const entry of vocab) {
    const oldEn = entry[4] || "";
    const oldTl = entry[5] || "";
    const newEn = MALFORMED_EN_FIXES[entry[0]] || normalizeEnglish(oldEn);
    const newTl = normalizeTagalog(oldTl);

    if (newEn !== oldEn) {
      enChanged++;
      if (samples.length < 30) samples.push(`EN #${entry[0]} ${entry[1]}:\n  OLD: ${oldEn}\n  NEW: ${newEn}`);
      entry[4] = newEn;
    }
    if (newTl !== oldTl) {
      tlChanged++;
      samples.push(`TL #${entry[0]} ${entry[1]}: "${oldTl}" -> "${newTl}"`);
      entry[5] = newTl;
    }
  }

  console.log(`Normalized ${vocab.length} entries: EN changed=${enChanged}, TL changed=${tlChanged}`);
  console.log("\nSamples:\n" + samples.slice(0, 35).join("\n"));

  if (DRY_RUN) {
    console.log("\n--dry-run: no files written.");
    return;
  }

  const gzB64 = zlib.gzipSync(Buffer.from(JSON.stringify(vocab), "utf8"), { level: 9 }).toString("base64");
  const updatedHtml = html.replace(
    /const VOCAB_GZ_B64 = "[^"]+";/,
    `const VOCAB_GZ_B64 = "${gzB64}";`
  );
  fs.writeFileSync(HTML_PATH, updatedHtml, "utf8");
  console.log(`\nWrote normalized VOCAB_GZ_B64 (${gzB64.length} chars) to ${HTML_PATH}`);
}

main();
