#!/usr/bin/env node
/**
 * Unifies and corrects Tagalog translations across all Cebuano vocabulary
 * entries that have root words (`entry[10]` morphology metadata) in
 * `public/index.html` (`VOCAB_GZ_B64`), plus their corresponding standalone
 * root entries.
 *
 * Usage:
 *   node scripts/unify-rooted-tagalog.mjs --dry-run
 *   node scripts/unify-rooted-tagalog.mjs
 */

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { PART1_TL } from "./data/rooted-tagalog-part1.mjs";
import { PART2_TL } from "./data/rooted-tagalog-part2.mjs";
import { SINGLE_TL } from "./data/rooted-tagalog-single.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HTML_PATH = path.resolve(__dirname, "../public/index.html");
const DRY_RUN = process.argv.includes("--dry-run");

// Fix clearly misattributed morphology roots (and grossly wrong EN glosses
// caused by the wrong root parse).
const MORPH_FIXES = {
  bahinon: {
    morph: ["bahin", "", "", "on"],
    en: "(v) to be divided; to be shared (future / infinitive, object focus)",
  },
  bahinan: {
    morph: ["bahin", "", "", "an"],
    en: "(v) will be given a share; to share with (future / infinitive, recipient focus)",
  },
  namatay: {
    morph: ["matay", "na", "", ""],
    en: "(v) died; passed away (past / completed)",
  },
  gibulong: {
    morph: ["bulong", "gi", "", ""],
    en: "(v) was treated; was healed with medicine (past / completed, object focus)",
  },
  mahalong: {
    morph: ["mahal", "", "", "ong"],
    en: "(adj) expensive; precious; dear (linked adjective)",
  },
  "kabalak-an": {
    morph: ["balaka", "ka", "", "an"],
    en: "(v/n) to be worried about; concern; worry",
  },
  gakaon: {
    morph: ["kaon", "ga", "", ""],
    en: "(v) is eating; eats (progressive / habitual, actor focus)",
  },
  pangaon: {
    morph: ["kaon", "pang", "", ""],
    en: "(v) eat! (plural imperative / collective eating)",
  },
  kalisang: {
    morph: ["lisang", "ka", "", ""],
    en: "(n) terror; horror; dread; panic (abstract noun)",
  },
  malisang: {
    morph: ["lisang", "ma", "", ""],
    en: "(v/adj) will be terrified; alarmed; panicking (future / stative)",
  },
  mabawi: {
    morph: ["bawi", "ma", "", ""],
    en: "(v) can be recovered; will be reclaimed (potential, object focus)",
  },
  kalami: {
    morph: ["lami", "ka", "", ""],
    en: "(n/adj) deliciousness; how delicious! (abstract / exclamatory form)",
  },
  pahawa: {
    morph: ["hawa", "pa", "", ""],
    en: "(v) leave; get out; drive away (imperative / causative)",
  },
  gibutangan: {
    morph: ["butang", "gi", "", "an"],
    en: "(v) was placed in; was put on (past / completed, location focus)",
  },
  giilang: {
    morph: ["ila", "gi", "", "ng"],
    en: "(adj/v) known as; recognized as (past passive participle with linker -ng)",
  },
  gibuhian: {
    morph: ["buhi", "gi", "", "an"],
    en: "(v) was released; was set free (past / completed, location focus)",
  },
  tagaan: {
    morph: ["hatag", "", "", "an"],
    en: "(v) will be given; to give to (future / infinitive, recipient focus)",
  },
  // Remove bogus morphology on non-derived Tagalog loans / proper nouns
  bahagi: {
    morph: null,
    en: "(n) part; portion; share (Tagalog loanword)",
  },
  umaga: {
    morph: null,
    en: "(n) morning (Tagalog loanword)",
  },
  katangian: {
    morph: null,
    en: "(n) characteristic; trait; quality (Tagalog loanword)",
  },
  hanggang: {
    morph: null,
    en: "(prep/conj) until; up to (Tagalog loanword)",
  },
  kagaya: {
    morph: null,
    en: "(prep/adj) like; similar to (Tagalog loanword)",
  },
  kababayan: {
    morph: null,
    en: "(n) fellow citizen; compatriot (Tagalog loanword)",
  },
  panitikan: {
    morph: null,
    en: "(n) literature (Tagalog loanword)",
  },
  kulay: {
    morph: null,
    en: "(n) color (Tagalog loanword)",
  },
  albay: {
    morph: null,
    en: "(n) Albay (province in the Philippines)",
  },
  iligan: {
    morph: null,
    en: "(n) Iligan (city in Northern Mindanao)",
  },
  bayawan: {
    morph: null,
    en: "(n) Bayawan (city in Negros Oriental)",
  },
  // Fix blatantly wrong EN on demonstrative adtong
  adtong: {
    morph: ["adto", "", "", "ng"],
    en: "(det/pron) that (past/far); during that time (linked demonstrative)",
  },
  namula: {
    morph: ["pula", "nang", "", ""],
    en: "(v) blushed; turned red (past / completed)",
  },
};

const ALL_TL = {
  ...PART1_TL,
  ...PART2_TL,
  ...SINGLE_TL,
};

function main() {
  const html = fs.readFileSync(HTML_PATH, "utf8");
  const match = html.match(/const VOCAB_GZ_B64 = "([^"]+)";/);
  if (!match) {
    throw new Error("Could not find VOCAB_GZ_B64 in public/index.html");
  }

  const vocab = JSON.parse(
    zlib.gunzipSync(Buffer.from(match[1], "base64")).toString("utf8")
  );
  console.log(`Loaded ${vocab.length} vocabulary entries.`);

  let morphFixed = 0;
  let enFixed = 0;
  let tlUpdated = 0;
  const changes = [];

  for (const entry of vocab) {
    const word = entry[1];
    const mFix = MORPH_FIXES[word];
    if (mFix) {
      if (mFix.morph === null) {
        if (entry.length > 10 && entry[10]) {
          entry.splice(10, 1);
          morphFixed++;
        }
      } else {
        const prev = JSON.stringify(entry[10]);
        const next = JSON.stringify(mFix.morph);
        if (prev !== next) {
          entry[10] = mFix.morph;
          morphFixed++;
        }
      }
      if (mFix.en && entry[4] !== mFix.en) {
        entry[4] = mFix.en;
        enFixed++;
      }
    }

    if (Object.prototype.hasOwnProperty.call(ALL_TL, word)) {
      const nextTl = ALL_TL[word];
      if (entry[5] !== nextTl) {
        changes.push({ rank: entry[0], word, root: entry[10]?.[0] || "(root)", oldTl: entry[5], newTl: nextTl });
        entry[5] = nextTl;
        tlUpdated++;
      }
    }
  }

  // === AUDIT ===
  const byWord = new Map(vocab.map((e) => [e[1], e]));
  const families = new Map();
  for (const e of vocab) {
    const morph = e[10];
    if (morph && morph[0] && e[9] !== "es" && e[9] !== "en") {
      const r = morph[0];
      if (!families.has(r)) families.set(r, []);
      families.get(r).push(e);
    }
  }

  const uncoveredMulti = [];
  for (const [root, items] of families.entries()) {
    if (items.length >= 2) {
      for (const e of items) {
        if (!Object.prototype.hasOwnProperty.call(ALL_TL, e[1])) {
          uncoveredMulti.push(`${root} -> #${e[0]} ${e[1]} (TL="${e[5]}")`);
        }
      }
    }
  }

  // Check for archaic or known garbage Tagalog anywhere in rooted entries or their roots
  const BAD_TL_RE = /\b(yaon|yaong|yumaon|nagsiyaon|naparoon|nagsiparoon|pumarini|naparito|mahahayag|nagsiupong|nangakakarinig|nangagkasala|brunhild|senso|attainder|kafagway|hokage|kesame|putang|nellie|fred|pcg|venus|tosilog|aswang|puwet|batuta|dyus|salsa|teteng|kamatis|bayawak|pektoral|motorbanca|testing|abolition|tracing|genus|n'on|junakis|huwang|kasa|sawil|dyahe|yamutmot|kusi|magkusi|kulata|buyaya|tinip)\b/i;

  const badHits = [];
  const bareVerbCopies = [];

  for (const [root, items] of families.entries()) {
    const rootEntry = byWord.get(root);
    const allInFamily = rootEntry ? [rootEntry, ...items] : items;
    for (const e of allInFamily) {
      if (BAD_TL_RE.test(e[5] || "")) {
        badHits.push(`#${e[0]} ${e[1]} [root=${root}] TL="${e[5]}"`);
      }
    }
    if (rootEntry) {
      for (const e of items) {
        const pref = e[10]?.[1] || "";
        if (
          /^(gi|ni|mi|mo|mu|nag|mag|maka|naka|gipa|pag)$/.test(pref) &&
          e[5].toLowerCase() === rootEntry[5].toLowerCase() &&
          !Object.prototype.hasOwnProperty.call(ALL_TL, e[1])
        ) {
          bareVerbCopies.push(`#${e[0]} ${e[1]} [${pref}+${root}] TL="${e[5]}" === rootTL`);
        }
      }
    }
  }

  console.log(`\nSummary:`);
  console.log(`  Morphology fixes:       ${morphFixed}`);
  console.log(`  Broken EN gloss fixes:  ${enFixed}`);
  console.log(`  Tagalog entries updated:${tlUpdated}`);
  console.log(`  Total rooted families:  ${families.size}`);
  console.log(`  Uncovered multi-entry:  ${uncoveredMulti.length}`);
  console.log(`  Bad/archaic TL hits:    ${badHits.length}`);
  console.log(`  Bare verb-copy hits:    ${bareVerbCopies.length}`);

  if (uncoveredMulti.length) {
    console.log("\nUNCOVERED MULTI-ENTRY ITEMS:");
    for (const line of uncoveredMulti) console.log("  " + line);
  }
  if (badHits.length) {
    console.log("\nBAD/ARCHAIC TL HITS:");
    for (const line of badHits) console.log("  " + line);
  }
  if (bareVerbCopies.length) {
    console.log("\nBARE VERB-COPY HITS (single-entry roots):");
    for (const line of bareVerbCopies) console.log("  " + line);
  }

  // Spot-check key families
  const spotRoots = ["lakaw", "adto", "tan-aw", "tubag", "sulti", "sulat", "kuha", "gamit", "ila", "hibalo", "abot", "hunong", "bahin"];
  console.log("\nSpot-check unified families:");
  for (const r of spotRoots) {
    const items = families.get(r) || [];
    const rootE = byWord.get(r);
    console.log(`  [${r}] root=${rootE ? rootE[5] : "(none)"} -> ${items.map((e) => `${e[1]}="${e[5]}"`).join(" | ")}`);
  }

  if (DRY_RUN) {
    console.log("\n--dry-run enabled: no files modified.");
    return;
  }

  const gzB64 = zlib.gzipSync(Buffer.from(JSON.stringify(vocab), "utf8"), { level: 9 }).toString("base64");
  const updatedHtml = html.replace(
    /const VOCAB_GZ_B64 = "[^"]+";/,
    `const VOCAB_GZ_B64 = "${gzB64}";`
  );
  if (updatedHtml === html) {
    console.log("\nNo HTML change needed.");
    return;
  }
  fs.writeFileSync(HTML_PATH, updatedHtml, "utf8");
  console.log(`\nWrote updated VOCAB_GZ_B64 (${gzB64.length} chars) to ${HTML_PATH}`);
}

main();
