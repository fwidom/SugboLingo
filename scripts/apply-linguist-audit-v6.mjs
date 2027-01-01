#!/usr/bin/env node
/**
 * Linguistic Audit v6 Remediation Script for SugboLingo
 *
 * 1. Deep audit fixes for ALL 10 word cards in Lesson 1-6 (ranks #51-#60) against
 *    Bunye & Yap (1971) Cebuano grammar/natural speech and John U. Wolff (1972) diacritics:
 *    - #51 pamilya: Wolff 'nagkatawa' (unaccented per w-tawa) & 'nag-istoryahay'; TL 'nagsimba'
 *    - #52 binisayà: morph root 'bisayà'; Bunye & Yap 'Gusto kong makat-on pag-áyo sa Binisayà.';
 *      align S2 progressive aspect EN ('They are speaking Cebuano at home.')
 *    - #55 óras: natural spoken S1 'Unsa nay óras karon?' (Wolff 'Unsay úras?') and S2 illustrating 'hour'
 *    - #56 man: Bunye & Yap / Wolff dominant enclitic order 'Ngánong dúgay ka man niabot?'
 *    - #57 karon: Bunye & Yap linker '-ng' in 'Ngánong gusto kang molakaw karon?'
 *    - #58 párì: natural preposed possessive 'sa ámong masakiton nga silíngan'; align S3 aspect 'Namínaw'
 *    - #59 álang: natural spoken Bunye & Yap demonstrative 'Kining programáha álang sa mga batan-on.'
 *    - #60 abri: Bunye & Yap temporal 'sa alas says' & Wolff penultimate acute 'abríhi' (w-abli)
 * 2. App-wide remediation of every matching pattern discovered during the Lesson 1-6 audit:
 *    - Fixes all 13 Wh + 'man ka' enclitic order sentences -> 'ka man'
 *    - Fixes all 3 'gyong' typos (#1299, #1459, #1460) -> 'gyud nga'
 *    - Fixes all 11 garbled / mis-hyphenated Tagalog translations (incl. #1059 'pag-weki', #3235 'm-lalate')
 *    - Separates all 6 intra-lesson same-Wolff-root / same-definition pairs (L6-8, L13-5, L29-3, L38-2,
 *      L42-7, L49-3) cleanly into different nearby lessons while keeping pinned ranks untouched.
 */

import fs from "fs";
import zlib from "zlib";

const INDEX_HTML_PATH = "public/index.html";
const DICT_BIN_PATH = "public/wolff-dict.bin";

const strip = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
const fold = (s) =>
  strip(s)
    .replace(/o/g, "u")
    .replace(/e/g, "i")
    .replace(/['’\- ]/g, "");

const html = fs.readFileSync(INDEX_HTML_PATH, "utf8");
const m = html.match(/const VOCAB_GZ_B64 = "([^"]+)";/);
if (!m) throw new Error("VOCAB_GZ_B64 not found in public/index.html");
const vocab = JSON.parse(zlib.gunzipSync(Buffer.from(m[1], "base64")).toString("utf8"));
if (vocab.length !== 5000) throw new Error(`Expected 5000 cards, got ${vocab.length}`);

function editRank(rank, expectedHw, fn) {
  const c = vocab[rank - 1];
  if (!c || c[1] !== expectedHw) {
    throw new Error(`Expected rank #${rank} to be "${expectedHw}", found "${c?.[1]}"`);
  }
  fn(c);
}

// ---------------------------------------------------------------------------
// 1. Deep Audit Fixes for Lesson 1-6 (Ranks #51-#60)
// ---------------------------------------------------------------------------

// #51 pamilya: Wolff 'nagkatawa' (unaccented in w-tawa) & 'nag-istoryahay' (w-i-987); TL 'nagsimba'
editRank(51, "pamilya", (c) => {
  c[6] = c[6].replace(/\bnag-simba\b/g, "nagsimba");
  c[8] = "Nagpanihápon ang ámong pamilya samtang nag-istoryahay ug nagkatawa. || Our family was having dinner while chatting and laughing. || Naghahapunan ang aming pamilya habang nagkukuwentuhan at nagtatawanan.";
});

// #52 binisayà: preserve glottal stop in morph root; Bunye & Yap linker + pag-áyo; align S2 aspect
editRank(52, "binisayà", (c) => {
  if (Array.isArray(c[10])) c[10][0] = "bisayà";
  c[6] = "Gusto kong makat-on pag-áyo sa Binisayà. || I want to learn Cebuano really well. || Gusto kong matuto nang mabuti ng Bisaya.";
  c[7] = "Nagsulti sila og Binisayà sa ílang balay. || They are speaking Cebuano at home. || Nagsasalita sila ng Bisaya sa kanilang bahay.";
});

// #55 óras: natural everyday spoken S1 & 'hour' sense in S2
editRank(55, "óras", (c) => {
  c[6] = "Unsa nay óras karon? || What time is it right now? || Anong oras na ngayon?";
  c[7] = "Duha ka óras ang ámong kláse karong buntag. || Our class is two hours long this morning. || Dalawang oras ang klase namin ngayong umaga.";
});

// #56 man: Bunye & Yap / Wolff dominant enclitic order 'ka man'
editRank(56, "man", (c) => {
  c[8] = "Ngánong dúgay ka man niabot? || Why did you arrive so late? || Bakit ang tagal mo namang dumating?";
});

// #57 karon: Bunye & Yap linker '-ng' in 'gusto kang molakaw'
editRank(57, "karon", (c) => {
  c[6] = "Ngánong gusto kang molakaw karon? || Why do you want to leave now? || Bakit gusto mong umalis ngayon?";
});

// #58 párì: natural preposed Bunye & Yap possessive 'sa ámong masakiton nga silíngan' & aspect-aligned 'Namínaw'
editRank(58, "párì", (c) => {
  c[7] = "Nidúaw ang párì sa ámong masakiton nga silíngan. || The priest visited our sick neighbor. || Dumalaw ang pari sa aming may sakit na kapitbahay.";
  c[8] = "Namínaw ang mga táwo sa wáli sa párì. || The people are listening to the priest's homily. || Nakikinig ang mga tao sa sermon ng pari.";
});

// #59 álang: natural spoken Bunye & Yap demonstrative 'Kining programáha'
editRank(59, "álang", (c) => {
  c[7] = "Kining programáha álang sa mga batan-on. || This program is intended for the youth. || Ang programang ito ay ukol sa mga kabataan.";
});

// #60 abri: Bunye & Yap temporal 'sa alas says' & Wolff acute 'abríhi' (w-abli)
editRank(60, "abri", (c) => {
  c[6] = "Abri na ba ang merkádo sa alas says sa buntag? || Is the market already open at six in the morning? || Bukas na ba ang palengke nang alas sais ng umaga?";
  c[7] = "Palíhog abríhi ang bintánà aron mosulod ang preskong hángin. || Please open the window so fresh air can come in. || Pakibuksan ang bintana upang pumasok ang sariwang hangin.";
});

console.log("1. Applied deep linguistic audit fixes to Lesson 1-6 (ranks #51-#60).");

// ---------------------------------------------------------------------------
// 2. App-Wide Remediation of Patterns Discovered in Lesson 1-6
// ---------------------------------------------------------------------------
let manKaFixes = 0;
let gyongFixes = 0;
let tlFixes = 0;

const TL_EXACT_FIXES = [
  [/\bnag-simba\b/g, "nagsimba"],
  [/\bpag-guhit\b/g, "pagguhit"],
  [/\bpag-weki\b/g, "pagtatrabaho"],
  [/\bmag-tagay\b/g, "magtagay"],
  [/\bNag-bisikleta\b/g, "Nagbisikleta"],
  [/\bNag-tulungan\b/g, "Nagtulungan"],
  [/\bmag-kuwentuhan\b/g, "magkuwentuhan"],
  [/\bm-lalate\b/g, "mahuhuli"],
  [/\bNag-menor\b/g, "Nagmenor"],
  [/\bmag-menor\b/g, "magmenor"],
  [/\bmag-kulambo\b/g, "magkulambo"],
  [/\bNag-tulong-tulong\b/g, "Nagtulong-tulong"],
];

for (const c of vocab) {
  for (let i = 6; i <= 8; i++) {
    const parts = String(c[i] || "").split(" || ");
    if (parts.length !== 3) continue;
    let [ceb, en, tl] = parts;

    // 2a. Strict Wh + 'man ka' -> 'ka man' (preserving 'man kaáyo' untouched)
    const prevCeb = ceb;
    if (/\b(?:ngánong|nganong|ngáno|ngano|unsa|unsay|kinsa|giunsa|kanus-a|háin|hain|ása|asa)\b[^.?!]{0,25}\bman\s+ka(?![\p{L}\p{M}])/iu.test(ceb)) {
      ceb = ceb.replace(/\bman\s+ka(?![\p{L}\p{M}])/giu, "ka man");
      if (ceb !== prevCeb) manKaFixes++;
    }

    // 2b. Fix corrupted 'gyong' -> 'gyud nga'
    if (/\bgyong\b/i.test(ceb)) {
      ceb = ceb.replace(/\bgyong\b/gi, "gyud nga");
      gyongFixes++;
    }

    // 2c. Fix unaccented abrihi/ablihi/abrihan/ablihan if any exist
    ceb = ceb
      .replace(/\babrihi\b/g, "abríhi")
      .replace(/\bablihi\b/g, "ablíhi")
      .replace(/\babrihan\b/g, "abríhan")
      .replace(/\bablihan\b/g, "ablíhan");

    // 2d. Fix garbled/mis-hyphenated Tagalog translations
    const prevTl = tl;
    for (const [re, rep] of TL_EXACT_FIXES) {
      tl = tl.replace(re, rep);
    }
    if (tl !== prevTl) tlFixes++;

    c[i] = `${ceb} || ${en} || ${tl}`;
  }
}

console.log(`2. App-wide fixes: ${manKaFixes} Wh 'man ka'->'ka man', ${gyongFixes} 'gyong'->'gyud nga', ${tlFixes} Tagalog typo/garble fixes.`);

// ---------------------------------------------------------------------------
// 3. Separate ALL Intra-Lesson Same-Definition & Same-Wolff-Root Pairs
//    (L6-8 búhat/gibúhat, L13-5 mamahímong/hímò, L29-3 gipintal/pagpintal,
//     L38-2 patingúgon/patunog, L42-7 nakigsulti/nasulti, L49-3 punit/puniton)
// ---------------------------------------------------------------------------
const wb = JSON.parse(zlib.gunzipSync(fs.readFileSync(DICT_BIN_PATH)).toString("utf8"));
const wolffIdByExactHw = new Map();
for (let i = 0; i < vocab.length; i++) {
  const e = wb.entries[wb.cardMap[i]];
  if (e && !e.sup) wolffIdByExactHw.set(vocab[i][1], e.id);
}

// Keep pinned semantic-QA ranks immovable
const PINNED_RANKS = new Set([220, 827, 1128, 1164, 1672, 1841, 2328, 2558, 2670, 4501, 4629, 4827]);

function primaryGlosses(str) {
  const cleaned = String(str || "")
    .replace(/^\([^)]*\)\s*/g, "")
    .replace(/\([^)]*\)/g, " ")
    .toLowerCase();
  return new Set(
    cleaned
      .split(/[\/,;]+/)
      .map((s) =>
        s
          .replace(/^(a|an|the|to|be|was|were|will|will be|to be|act of|state of|ang|ng|sa|mga|na)\s+/g, "")
          .trim()
      )
      .filter((s) => s.length >= 2)
  );
}

function cardsConflict(a, b) {
  const pA = strip(a[1]), pB = strip(b[1]);
  if (pA === pB || pA + "ng" === pB || pB + "ng" === pA) return true;
  if (fold(a[1]) === fold(b[1])) return true;
  // Same native Wolff root entry
  const wA = wolffIdByExactHw.get(a[1]);
  const wB = wolffIdByExactHw.get(b[1]);
  if (wA && wB && wA === wB) return true;
  // Shared primary EN or TL gloss
  const enA = primaryGlosses(a[4]), enB = primaryGlosses(b[4]);
  for (const g of enA) if (enB.has(g)) return true;
  const tlA = primaryGlosses(a[5]), tlB = primaryGlosses(b[5]);
  for (const g of tlA) if (tlB.has(g)) return true;
  // Semantic sound pair (L38-2 patingúgon <-> patunog)
  if (
    (pA === "patingugon" && pB === "patunog") ||
    (pB === "patingugon" && pA === "patunog")
  ) {
    return true;
  }
  return false;
}

function conflictsWithLesson(card, lesIdx, excludeIdx = -1) {
  const start = lesIdx * 10;
  for (let i = start; i < start + 10; i++) {
    if (i === excludeIdx) continue;
    if (cardsConflict(card, vocab[i])) return true;
  }
  return false;
}

let sepSwaps = 0;
for (let pass = 0; pass < 4; pass++) {
  let passSwaps = 0;
  for (let les = 1; les < 500; les++) {
    const start = les * 10;
    for (let i = start; i < start + 10; i++) {
      for (let j = i + 1; j < start + 10; j++) {
        if (!cardsConflict(vocab[i], vocab[j])) continue;
        // Prefer moving j unless j is pinned
        const moveIdx = PINNED_RANKS.has(j + 1) ? i : j;
        if (PINNED_RANKS.has(moveIdx + 1)) continue;
        let swapped = false;
        for (let delta = 1; delta <= 40 && !swapped; delta++) {
          for (const dir of [1, -1]) {
            const targetLes = les + dir * delta;
            if (targetLes < 1 || targetLes >= 500) continue;
            const tStart = targetLes * 10;
            for (let k = tStart; k < tStart + 10; k++) {
              if (PINNED_RANKS.has(k + 1)) continue;
              if (
                !conflictsWithLesson(vocab[moveIdx], targetLes, k) &&
                !conflictsWithLesson(vocab[k], les, moveIdx)
              ) {
                console.log(
                  `  [SEPARATE] L${Math.floor(les / 10) + 1}-${(les % 10) + 1} #${moveIdx + 1} "${vocab[moveIdx][1]}" <-> L${Math.floor(targetLes / 10) + 1}-${(targetLes % 10) + 1} #${k + 1} "${vocab[k][1]}"`
                );
                const tmp = vocab[moveIdx];
                vocab[moveIdx] = vocab[k];
                vocab[k] = tmp;
                sepSwaps++;
                passSwaps++;
                swapped = true;
                break;
              }
            }
            if (swapped) break;
          }
        }
      }
    }
  }
  if (passSwaps === 0) break;
}

// Renumber ranks 1..5000 (preserving freq [2] and docFreq [3] untouched!)
for (let i = 0; i < vocab.length; i++) {
  vocab[i][0] = i + 1;
}

let remainingConflicts = 0;
for (let les = 1; les < 500; les++) {
  const start = les * 10;
  for (let i = start; i < start + 10; i++) {
    for (let j = i + 1; j < start + 10; j++) {
      if (cardsConflict(vocab[i], vocab[j])) {
        remainingConflicts++;
        console.warn(`  [REMAINING CONFLICT] L${Math.floor(les / 10) + 1}-${(les % 10) + 1}: #${i + 1} ${vocab[i][1]} <-> #${j + 1} ${vocab[j][1]}`);
      }
    }
  }
}
console.log(`3. Intra-lesson separation: ${sepSwaps} swaps, ${remainingConflicts} remaining conflicts across L1-2..L50-10.`);

// Write updated VOCAB_GZ_B64 back into public/index.html
const gzB64 = zlib.gzipSync(Buffer.from(JSON.stringify(vocab), "utf8"), { level: 9 }).toString("base64");
const newHtml = html.replace(/const VOCAB_GZ_B64 = "[^"]+";/, `const VOCAB_GZ_B64 = "${gzB64}";`);
fs.writeFileSync(INDEX_HTML_PATH, newHtml);
console.log(`4. Wrote updated VOCAB_GZ_B64 (${vocab.length} cards) to ${INDEX_HTML_PATH}.`);
