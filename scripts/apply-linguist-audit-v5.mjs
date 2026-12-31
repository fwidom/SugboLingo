#!/usr/bin/env node
/**
 * Linguistic Audit v5 Remediation Script for SugboLingo
 *
 * 1. Deduplicates ALL u/o, e/i, apostrophe, and hyphen duplicate word cards across VOCAB (5,000 cards),
 *    preserving the canonical Cebuano spelling at the higher-priority (lower) rank (e.g. murag, mura,
 *    gyud, pud, buok, pulis, istorya, negosyo, násod, banyo, matahom, pundo, takos, tígom, kalampúsan,
 *    pagláom, gwápa, lángob, kalúoy, kalabútan, moinom, hilomon, lamían, nakahunàhúnà).
 * 2. Removes duplicate contracted/colloquial variants & corrupted non-Cebuano slots (úe, ói, úi, intawn,
 *    intan, kabawò, guwápa, guwápo, tigúwang, suwat, huwat, niáging, niáni, íning, adtong, katong,
 *    manga, dín-a, básay, lámay, gáyong, ing, níta, Kabisay, sále, hot, príde, héro, ayos).
 * 3. Replaces EVERY removed slot with a verified, authentic John U. Wolff (1972) Cebuano root word
 *    (with Wolff diacritics and 3 Bunye & Yap-compliant natural Cebuano sentences).
 * 4. Standardizes ALL kept contracted/linked cards so their descriptive pills show the exact uncontracted
 *    forms from Wolff's dictionary (e.g. murag = 'mau ra ug', mura = 'mau ra', tána = 'tala na',
 *    gud = 'ugud', táwon = 'intáwun', sad = 'usab', pud = 'upud', gyud/jud = 'gayud', dì = 'dílì', etc.).
 * 5. Fixes corrupted entries (#840 sámang, #3970 layong, #4871 batì'g, #1861 karáang, #3650 tanang,
 *    #4854 ubang, #252 dà S2, #509 gud S2, #1193 paman S1, #2549 dirà S1).
 * 6. Re-separates any intra-lesson synonym/doublet collisions across L1-2..L50-10 and renumbers 1..5000.
 */

import fs from "fs";
import zlib from "zlib";
import { WOLFF_REPLACEMENTS } from "./audit-v5-replacements.mjs";

const INDEX_HTML_PATH = "public/index.html";
const strip = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
const fold = (s) =>
  strip(s)
    .replace(/o/g, "u")
    .replace(/e/g, "i")
    .replace(/['’\-]/g, "");

const html = fs.readFileSync(INDEX_HTML_PATH, "utf8");
const m = html.match(/const VOCAB_GZ_B64 = "([^"]+)";/);
if (!m) throw new Error("VOCAB_GZ_B64 not found in public/index.html");
const vocab = JSON.parse(zlib.gunzipSync(Buffer.from(m[1], "base64")).toString("utf8"));
if (vocab.length !== 5000) throw new Error(`Expected 5000 cards, got ${vocab.length}`);

// ---------------------------------------------------------------------------
// 1. Identify ALL duplicate & corrupted slots to replace
// ---------------------------------------------------------------------------

// Genuine distinct minimal pairs / glottal-stop pairs that happen to share a fold key
const DISTINCT_FOLD_GROUPS = new Set([
  "ug",      // ug (and) vs og (indefinite object marker)
  "basa",    // bása (read) vs basà (wet)
  "wala",    // walà (none/did not) vs wala (left)
  "pari",    // párì (priest) vs páre (buddy/compadre)
  "basi",    // báse (base) vs bási (maybe / sugarcane wine)
  "kana",    // kanà (that) vs kan-a (eat!)
  "kunu",    // kuno (hearsay) vs kóno (rice mill)
  "tabang",  // tábang (help) vs tab-ang (bland)
  "punu",    // púnò (tree trunk/chief) vs punò (full)
  "tuyu",    // túyò (purpose) vs tóyo (soy sauce)
  "luya",    // luy-a (ginger) vs lúya (weak)
  "pusu",    // púsò (hanging rice/heart) vs póso (artesian well)
  "atua",    // atúa (is over there) vs atóa (ours, inclusive)
  "gilayun", // gilayon (immediately) vs gilay-on (distance)
  "usu",     // óso (bear) vs úso (trendy)
  "tunu",    // tóno (tone) vs tunò (coconut milk)
  "ligung",  // lig-ong (strong) vs ligong (bathe)
  "dagum",   // dágom (needle) vs dag-om (rain cloud)
]);

// Preferred canonical spelling to KEEP in fold groups where a higher-rank card has the better Cebuano spelling
// (we promote the preferred card's content into the lower-rank slot and mark the higher-rank slot for replacement!)
const PREFERRED_IN_GROUP = {
  gyud: "gyud",
  pud: "pud",
  nasud: "násod",
  isturya: "istorya",
  buuk: "buok",
  murag: "murag",
  mura: "mura",
  banyu: "banyo",
  laki: "laki",
  pulis: "pulis",
  matahum: "matahom",
  nigusyu: "negosyo",
  pundu: "pundo",
  takus: "takos",
  tigum: "tígom",
  mulupyu: "molupyò",
  kalampusan: "kalampúsan",
  paglaum: "pagláom",
  nakahunahuna: "nakahunàhúnà",
  langub: "lángob",
  kaluuy: "kalúoy",
  kalabutan: "kalabútan",
  muinum: "moinom",
  hilumun: "hilomon",
  lamian: "lamían",
  katarungan: "katarúngan",
  kalihukan: "kalihúkan",
  hisgutan: "hisgútan",
  gilauman: "gilaúman",
  tugutan: "tugútan",
  gilangkuban: "gilangkuban",
  gimanduan: "gimandúan",
  makatunan: "makat-unan",
  malampusun: "malampúson",
  kamanduan: "kamandúan",
  ayuhun: "ayúhon",
};

// Partial fold groups (3 entries where 2 are distinct words and 1 is a u/o or e/i duplicate, or Tagalog panánaw vs Cebuano panan-aw)
const PARTIAL_REMOVE_EXACT = new Set([
  "tóo",    // dup of túo (believe); keep tuo (right) & túo (believe)
  "péso",   // dup of píso (peso); keep píso (peso) & pisò (chick)
  "punó-an", // dup of punúan (to fill); keep punóan (tree trunk) & punúan (to fill)
  "panánaw", // Tagalog/unhyphenated dup of Cebuano panan-aw
]);

// Non-folded colloquial/contraction duplicates & corrupted non-Cebuano slots to remove
// (For guwápa/gwápa, we first promote gwápa into guwápa's slot and remove the second slot.)
const EXTRA_REMOVE_PLAIN = new Set([
  // All 3 informal spellings of 'uy' (#467 uy already covers this exclamation)
  "ue",
  "oi",
  "ui",
  // Non-folded duplicate contracted/colloquial variants
  "jud",      // palatalized spelling dup of gyud (short for 'gayud')
  "intawn",   // dup of táwon / intáwon
  "intan",    // dup of tan (captain)
  "kabawo",   // L-dropped dup of kabalo
  "guwapo",   // spelling dup of gwápo
  "tiguwang", // L-dropped dup of tigúlang
  "suwat",    // L-dropped dup of sulat
  "huwat",    // L-dropped dup of hulat (was mapped to huwat = whoa!)
  "niaging",  // ni-/mi- dup of miáging
  "niani",    // dup of niíni
  "ining",    // dup of áning (was mapped to baseball inning!)
  "adtong",   // dup of niadtong
  "katong",   // dup of kadtong / tong (was mapped to dog tick!)
  "manga",    // misspelled dup of mangga / mga
  "okey",     // spelling dup of okay (mapped to w-u-151 úki)
  // Corrupted / ungrammatical / English-Tagalog leak slots
  "minay",    // non-Wolff existential artifact (variant of 'may')
  "din-a",    // non-existent spelling artifact for two-word 'dì na'
  "basay",    // ungrammatical hallucination (*Básay ko og libro)
  "lamay",    // broken hallucination (*giinom lámay sa gabíi)
  "gayong",   // ungrammatical typo (*Mao gáyong ang...)
  "ing",      // ungrammatical hallucination (*ang ing sa ímong máma)
  "nita",     // Hiligaynon/Kinaray-a intrusion (*pára níta)
  "kabisay",  // truncated stem (Kabisay-an) mapped to 'bísa' = visa
  "sale",     // English leak mapped to sáli = constantly
  "hot",      // English leak mapped to hut = sic him!
  "pride",    // English leak mapped to prídi = kind of dance
  "hero",     // English leak mapped to híru = money order
  "ayos",     // Tagalog leak mapped to ayus (unrelated vulgar Wolff sense)
]);

// First promote gwápa into guwápa's earlier slot so gwápa keeps the higher frequency rank
{
  const idxGuw = vocab.findIndex((c) => strip(c[1]) === "guwapa");
  const idxGwa = vocab.findIndex((c) => strip(c[1]) === "gwapa");
  if (idxGuw >= 0 && idxGwa >= 0) {
    const [rGuw, , uGuw, lGuw] = vocab[idxGuw];
    const [rGwa, , uGwa, lGwa] = vocab[idxGwa];
    const keep = [...vocab[idxGwa]];
    keep[0] = rGuw;
    keep[2] = uGuw;
    keep[3] = lGuw;
    const drop = [...vocab[idxGuw]];
    drop[0] = rGwa;
    drop[2] = uGwa;
    drop[3] = lGwa;
    vocab[idxGuw] = keep;
    vocab[idxGwa] = drop;
  }
}

const slotsToReplace = new Set();

// Group by fold key
const byFold = new Map();
for (let i = 0; i < vocab.length; i++) {
  const fk = fold(vocab[i][1]);
  if (!byFold.has(fk)) byFold.set(fk, []);
  byFold.get(fk).push(i);
}

for (const [fk, idxs] of byFold.entries()) {
  if (idxs.length <= 1 || DISTINCT_FOLD_GROUPS.has(fk)) continue;
  if (fk === "tuu" || fk === "pisu" || fk === "punuan" || fk === "pananaw") {
    for (const idx of idxs) {
      if (PARTIAL_REMOVE_EXACT.has(vocab[idx][1])) slotsToReplace.add(idx);
    }
    continue;
  }
  if (fk === "ui") {
    // All 3 (úe, ói, úi) are duplicates of #467 uy
    for (const idx of idxs) slotsToReplace.add(idx);
    continue;
  }

  // Pick keeper: either PREFERRED_IN_GROUP[fk] or the earliest-rank card (idxs[0])
  const prefHw = PREFERRED_IN_GROUP[fk];
  let keeperPos = 0;
  if (prefHw) {
    const found = idxs.findIndex((idx) => vocab[idx][1] === prefHw);
    if (found >= 0) keeperPos = found;
  }
  const targetSlot = idxs[0];
  const keeperSlot = idxs[keeperPos];
  if (keeperSlot !== targetSlot) {
    // Promote the preferred spelling into the lower-rank slot while preserving freq/docFreq metadata
    const [rT, , uT, lT] = vocab[targetSlot];
    const promoted = [...vocab[keeperSlot]];
    promoted[0] = rT;
    promoted[2] = uT;
    promoted[3] = lT;
    vocab[targetSlot] = promoted;
  }
  // Mark all secondary slots in this fold group for replacement
  for (let k = 1; k < idxs.length; k++) {
    slotsToReplace.add(idxs[k]);
  }
}

// Add non-folded duplicates & corrupted slots (including guwápa which is now at the later slot)
for (let i = 0; i < vocab.length; i++) {
  const pl = strip(vocab[i][1]);
  if (EXTRA_REMOVE_PLAIN.has(pl) || pl === "guwapa") {
    slotsToReplace.add(i);
  }
}

// Build strict foldDupeKey set (matching Gate 13: u/o, e/i, uw/w, iy/y, apostrophe/hyphen/space) of all KEPT cards
const foldDupeKey = (s) =>
  strip(s)
    .replace(/['’\- ]/g, "")
    .replace(/o/g, "u")
    .replace(/e/g, "i")
    .replace(/uw/g, "w")
    .replace(/iy/g, "y");
const keptFoldKeys = new Set();
for (let i = 0; i < vocab.length; i++) {
  if (!slotsToReplace.has(i)) keptFoldKeys.add(foldDupeKey(vocab[i][1]));
}
const eligibleReplacements = [];
for (const rep of WOLFF_REPLACEMENTS) {
  const fk = foldDupeKey(rep.hw);
  if (!keptFoldKeys.has(fk)) {
    eligibleReplacements.push(rep);
    keptFoldKeys.add(fk);
  }
}

const sortedReplaceIndices = [...slotsToReplace].sort((a, b) => a - b);
console.log(`1. Identified ${sortedReplaceIndices.length} duplicate/corrupted slots to replace (eligible pool size: ${eligibleReplacements.length}).`);
if (sortedReplaceIndices.length > eligibleReplacements.length) {
  throw new Error(`Need ${sortedReplaceIndices.length} replacements, only have ${eligibleReplacements.length}!`);
}

// Replace each removed slot with an authentic Wolff (1972) Cebuano root
let repCursor = 0;
const usedReplacementHws = [];
for (const idx of sortedReplaceIndices) {
  const rep = eligibleReplacements[repCursor++];
  const orig = vocab[idx];
  vocab[idx] = [
    orig[0], // rank
    rep.hw,
    orig[2], // freq
    orig[3], // docFreq
    rep.en,
    rep.tl,
    rep.s1,
    rep.s2,
    rep.s3,
  ];
  usedReplacementHws.push(`${orig[0]}:${orig[1]}->${rep.hw}`);
}
console.log(`2. Replaced all ${repCursor} slots cleanly. Sample: ${usedReplacementHws.slice(0, 8).join(", ")}`);

// Standardize canonical 'morag' -> 'murag', 'mora' -> 'mura', and 'pod' -> 'pud' if d9aaa82 kept the 'o' spelling
{
  const moragCard = vocab.find((c) => c[1] === "morag");
  if (moragCard && !vocab.some((c) => c[1] === "murag")) {
    moragCard[1] = "murag";
    if (Array.isArray(moragCard[10])) moragCard[10] = ["mau ra", "", "", "ug"];
    for (let s = 6; s <= 8; s++) {
      moragCard[s] = moragCard[s].replace(/\bmorag\b/g, "murag").replace(/\bMorag\b/g, "Murag");
    }
  }
  const moraCard = vocab.find((c) => c[1] === "mora");
  if (moraCard && !vocab.some((c) => c[1] === "mura")) {
    moraCard[1] = "mura";
    for (let s = 6; s <= 8; s++) {
      moraCard[s] = moraCard[s].replace(/\bmora\b/g, "mura").replace(/\bMora\b/g, "Mura");
    }
  }
  const podCard = vocab.find((c) => c[1] === "pod");
  if (podCard && !vocab.some((c) => c[1] === "pud")) {
    podCard[1] = "pud";
    for (let s = 6; s <= 8; s++) {
      podCard[s] = podCard[s].replace(/\bpod\b/g, "pud").replace(/\bPod\b/g, "Pud");
    }
  }
}

// ---------------------------------------------------------------------------
// 2. Fix kept contracted / linked / corrupted cards & align uncontracted pills
//    strictly to John U. Wolff's A Dictionary of Cebuano Visayan (1972)
// ---------------------------------------------------------------------------

function findCard(hwExact) {
  return vocab.find((c) => c[1] === hwExact) || vocab.find((c) => strip(c[1]) === strip(hwExact));
}
function editExact(hwExact, fn) {
  const c = vocab.find((x) => x[1] === hwExact);
  if (!c) {
    console.warn(`  [WARN] Card "${hwExact}" not found for edit`);
    return;
  }
  fn(c);
}

// Fix matahom TL (was garbage "dumaong")
editExact("matahom", (c) => {
  c[4] = "(adj) visually attractive / beautiful / lovely";
  c[5] = "maganda / marikit / kaaya-aya";
});

// Fix bogus apostrophe before -ng linker on karáan'g, tanan'g, uban'g (and their morph badges)
editExact("karáan'g", (c) => {
  c[1] = "karáang";
  c[4] = "(adj) ancient / very old (linked form of 'karáan + nga')";
  c[5] = "lumang / sinaunang (anyo ng 'karáan + nga')";
  if (Array.isArray(c[10])) c[10] = ["karáan", "", "", "ng"];
  for (let i = 6; i <= 8; i++) c[i] = c[i].replace(/karáan'g/g, "karáang");
});
editExact("tanan'g", (c) => {
  c[1] = "tanang";
  c[4] = "(pron/adj) all / every (linked form of 'tanan + nga')";
  c[5] = "lahat ng (anyo ng 'tanan + nga')";
  if (Array.isArray(c[10])) c[10] = ["tanan", "", "", "ng"];
  for (let i = 6; i <= 8; i++) c[i] = c[i].replace(/tanan'g/g, "tanang");
});
editExact("uban'g", (c) => {
  c[1] = "ubang";
  c[4] = "(adj/pron) other / some / another (linked form of 'uban + nga')";
  c[5] = "ibang / ilang (anyo ng 'uban + nga')";
  if (Array.isArray(c[10])) c[10] = ["uban", "", "", "ng"];
  for (let i = 6; i <= 8; i++) c[i] = c[i].replace(/uban'g/g, "ubang");
});

// Fix bogus root 'dayo' on dáyoy -> 'dáyun'
editExact("dáyoy", (c) => {
  if (Array.isArray(c[10])) c[10] = ["dáyun", "", "", "y"];
});

// Fix #840 sámang (was corrupted EN "(n) mistake"!)
editExact("sámang", (c) => {
  c[4] = "(adj/prep) same / like / similar (linked form of 'sáma + nga')";
  c[5] = "katulad na / parehong / gayang (anyo ng 'sáma + nga')";
});

// Fix #3970 layong (was conflated with Wolff layu "broil young corn" + TL "malayong mais"!)
editExact("layong", (c) => {
  c[4] = "(adj) far / distant (linked form of 'layù + nga')";
  c[5] = "malayong (anyo ng 'layù + nga')";
  c[6] = "Mibiyáhe siya paingon sa layong probinsya aron motrabáho. || She traveled to a distant province to work. || Nagbiyahe siya patungo sa malayong probinsya upang magtrabaho.";
  c[7] = "Gíkan sila sa layong isla sa habagátan sa Sugbo. || They came from a faraway island south of Cebu. || Galing sila sa malayong isla sa timog ng Cebu.";
  c[8] = "Lisod ang pag-abot sa layong búkid kon kusog ang ulan. || Reaching the distant mountain is difficult when the rain is heavy. || Mahirap marating ang malayong bundok kapag malakas ang ulan.";
});

// Fix #4871 bati'g -> batì'g (Wolff batì = inferior/ugly/bad + ug, natural idiomatic sentences)
editExact("bati'g", (c) => {
  c[1] = "batì'g";
  c[4] = "(adj) bad / unpleasant / ugly + 'ug' (contraction of 'batì + ug', e.g., 'batì'g buot' = bad mood)";
  c[5] = "masamang / pangit na (pinaikling 'batì + ug', hal. 'batì'g buot' = masama ang loob)";
  if (Array.isArray(c[10])) c[10] = ["batì", "", "", "'g"];
  c[6] = "Batì'g památì si Pedro karong adláwa tungod sa sip-on. || Pedro is not feeling well today because of a cold. || Masama ang pakiramdam ni Pedro ngayong araw dahil sa sipon.";
  c[7] = "Ayaw og kasukò kon batì'g buot ang ímong higála; sabta lang siya. || Do not get angry if your friend is in a bad mood; just understand him. || Huwag kang magalit kung masama ang loob ng iyong kaibigan; unawain mo na lang siya.";
  c[8] = "Batì'g batásan ang táwong dílì motahod sa mga tigúlang. || A person who does not respect elders has bad manners. || Masama ang ugali ng taong hindi gumagalang sa mga nakatatanda.";
});

// Fix #355 bátang (clean definition matching Wolff bátà + nga, keep log sense clearly separate or child-focused)
editExact("bátang", (c) => {
  c[4] = "(n) child / young (linked form of 'bátà + nga', distinct from 'bátang' = log)";
  c[5] = "batang (anyo ng 'bátà + nga')";
  c[7] = "Matinahúron kaáyo ang bátang babáye nga mitábang sa íyang lóla. || The young girl who helped her grandmother is very respectful. || Napakagalang ng batang babae na tumulong sa kanyang lola.";
});

// Fix #4994 áyom S2 (ensure 100% blankable wound-healing sense matching EN gloss and Wolff diacritics)
editExact("áyom", (c) => {
  c[7] = "Maáyom ra dáyon ang samad kon limpyóhan og maáyo kada adlaw. || The wound will heal quickly if it is cleaned well every day. || Maghihilom agad ang sugat kung lilinising mabuti araw-araw.";
});

// Fix #252 dà S2 (was backwards "told you not to listen to me") & align Wolff pill
editExact("dà", (c) => {
  c[4] = "(part/intj) oh well / see? / only / just (interjection 'dà', also colloquial variant of 'ra')";
  c[5] = "ayan / kita mo na / lang (bulalas na 'dà', kolokyal ding anyo ng 'ra')";
  c[7] = "Dà, giingnan na tika apan walà ka mamínaw nákò. || See? I already told you, yet you did not listen to me. || Ayan, sinabi ko na sa iyo ngunit hindi ka nakinig sa akin.";
});

// Fix #1193 paman S1 (*walà paman siya niabot -> moabot) & align Wolff pill
editExact("paman", (c) => {
  c[4] = "(part) still / even yet (contraction of 'pa + man')";
  c[5] = "pa man / pa rin (pinaikling 'pa + man')";
  c[6] = "Walà paman siya moabot sa balay. || He has not arrived home yet. || Hindi pa rin siya nakakarating sa bahay.";
});

// Fix #2549 dirà S1 (morag -> murag)
editExact("dirà", (c) => {
  c[4] = "(adv) there / like that (near the listener; Wolff cross-ref 'dirà = niánà', also colloquial for 'dihà')";
  c[5] = "diyan / nandiyan (malapit sa kausap; kolokyal na anyo ng 'dihà'/'niánà')";
  c[6] = c[6].replace(/\bmorag\b/g, "murag");
});

// Standardize ALL contracted / linked word descriptive pills strictly to Wolff (1972) uncontracted forms
const CONTRACTED_PILL_UPDATES = {
  // Core Wolff contractions
  "murag": [
    "(prep/adv) seems like / rather / as if (contraction of 'mau ra ug')",
    "parang / tila (pinaikling 'mau ra ug' para sa paghahambing o hula)",
  ],
  "mura": [
    "(adv/part) seems like / looks like / as if (contraction of 'mau ra')",
    "parang / tila (pinaikling 'mau ra')",
  ],
  "maoy": [
    "(part) is the one who / is what (contraction of 'mau + y')",
    "ang siyang / siyang (pinaikling 'mau + y' na nagbibigay-diin sa paksa)",
  ],
  "maong": [
    "(conj/adj) therefore / so / aforementioned (contraction of 'mau + nga')",
    "kaya / nasabing (pinaikling 'mau + nga')",
  ],
  "tána": [
    "(intj) let's go! / come on! (short for 'tala na')",
    "tara na / tayo na (pinaikling 'tala na' para sa pag-aaya)",
  ],
  "gud": [
    "(part) because / after all / indeed (short for 'ugud', explanatory particle)",
    "kasi / nga / talaga (pinaikling 'ugud' na nagpapaliwanag o nagpapatibay)",
  ],
  "tika": [
    "(pron) I ... you (contraction of 'ta + ikaw', e.g., 'Gihigugma tika')",
    "kita (ako ... sa iyo; pinaikling 'ta + ikaw')",
  ],
  "táwon": [
    "(part/intj) poor thing / please / oh dear (short for 'intáwun')",
    "kawawa naman / pakiusap (pinaikling 'intáwun' para sa awa o pakiusap)",
  ],
  "sad": [
    "(adv) also / too / either (short for 'usab')",
    "din / rin (pinaikling 'usab')",
  ],
  "pud": [
    "(adv) also / too / either (short for 'upud')",
    "din / rin (pinaikling 'upud')",
  ],
  "gyud": [
    "(adv) really / truly / indeed / for sure (short for 'gayud', also spelled 'jud')",
    "talaga / nga (pinaikling 'gayud' bilang pampadiin; binabaybay ring 'jud')",
  ],
  "dì": [
    "(adv) no / not (short for 'dílì')",
    "hindi / di (pinaikling 'dílì')",
  ],
  "ko": [
    "(pron) I / me (short for 'aku', placed after a verb or adjective)",
    "ako / ko (pinaikling 'aku' pagkatapos ng pandiwa o pang-uri)",
  ],
  "ta": [
    "(pron) we / us (inclusive short for 'kita', includes the listener)",
    "tayo (pinaikling 'kita' na kasama ang kausap)",
  ],
  "sakto": [
    "(adj) exact / correct / right / enough (short for 'iksaktu')",
    "tama / eksakto / sapat (pinaikling 'iksaktu')",
  ],
  "saktong": [
    "(adj) exact / correct / right (linked form of 'iksaktu + nga')",
    "tamang / eksaktong (anyo ng 'iksaktu + nga')",
  ],
  "kas-a": [
    "(adv) when? / once (short for 'kanus-a'; also 'kausa' = once)",
    "kailan / minsan (pinaikling 'kanus-a')",
  ],
  "marika": [
    "(intj/v) come here / come over here (contraction of 'umari ka')",
    "halika / lumapit ka (pinaikling 'umari ka')",
  ],
  "dúna": [
    "(v) there is / has / have (short for 'adúna')",
    "may / mayroon (pinaikling 'adúna')",
  ],
  "dúnay": [
    "(v) there is / has / have (contraction of 'adúna + y')",
    "may / mayroon (pinaikling 'adúna + y')",
  ],
  "adúnay": [
    "(v) there is / has / have (contraction of 'adúna + y')",
    "mayroon / may (pinaikling 'adúna + y')",
  ],
  "náa": [
    "(v) there is / is present / has (short for 'anáa')",
    "mayroon / naroon / nasa (pinaikling 'anáa')",
  ],
  "náay": [
    "(v) there is / has / have (contraction of 'anáa + y')",
    "mayroon / may (pinaikling 'anáa + y')",
  ],
  "anáay": [
    "(v) there is / exists (contraction of 'anáa + y')",
    "mayroon / may (pinaikling 'anáa + y')",
  ],
  "nía": [
    "(v/adv) here is / is here (short for 'anía', near speaker)",
    "narito / nandito (pinaikling 'anía')",
  ],
  "níay": [
    "(v/adv) here is / has here (contraction of 'anía + y')",
    "narito ang / mayroon dito (pinaikling 'anía + y')",
  ],
  "aníay": [
    "(v/adv) here is / there is here (contraction of 'anía + y')",
    "narito ang / mayroon dito (pinaikling 'anía + y')",
  ],
  "túa": [
    "(v/adv) is over there (short for 'atúa', far from speaker and listener)",
    "naroon / nandoon (pinaikling 'atúa')",
  ],
  "tuara": [
    "(intj/adv) over there! / look over there! (contraction of 'atúa + ra')",
    "hayun / naroon lang (pinaikling 'atúa + ra')",
  ],
  "dara": [
    "(adv/intj) right here! / here you go! (contraction of 'adía + ra')",
    "heto / narito lang (pinaikling 'adía + ra')",
  ],
  "walay": [
    "(v/prep) has no / without / there is no (contraction of 'walà + y')",
    "walang / wala (pinaikling 'walà + y')",
  ],
  "way": [
    "(v/prep) has no / without / there is no (colloquial contraction of 'walà + y')",
    "walang / wala (kolokyal na pinaikling 'walà + y')",
  ],
  "unsay": [
    "(pron) what is / what (contraction of 'unsa + y')",
    "ano ang / anong (pinaikling 'unsa + y')",
  ],
  "kinsay": [
    "(pron) who is / who (contraction of 'kinsa + y')",
    "sino ang / sinong (pinaikling 'kinsa + y')",
  ],
  "akoy": [
    "(pron) I / I am the one (contraction of 'aku + y')",
    "ako ang / ako (pinaikling 'aku + y')",
  ],
  "ikay": [
    "(pron) you are the one / you (contraction of 'ikaw + y')",
    "ikaw ang / ikaw na (pinaikling 'ikaw + y')",
  ],
  "kitay": [
    "(pron) we / we are the ones (inclusive contraction of 'kita + y')",
    "tayo ang / tayo (pinaikling 'kita + y' na kasama ang kausap)",
  ],
  "siyay": [
    "(pron) he / she (contraction of 'siya + y', e.g., 'náa siyay...' = he/she has...)",
    "siya ang / siyang (pinaikling 'siya + y')",
  ],
  "silay": [
    "(pron) they / they are the ones (contraction of 'sila + y')",
    "sila ang / sila (pinaikling 'sila + y')",
  ],
  "kiniy": [
    "(pron) this / this is what (contraction of 'kini + y')",
    "ito ang / ito (pinaikling 'kini + y')",
  ],
  "dihay": [
    "(adv/v) there was / there is (contraction of 'dihà + y')",
    "mayroon doon / may (pinaikling 'dihà + y')",
  ],
  "kadtoy": [
    "(pron) that / that was what (contraction of 'kadtu + y', far away or past)",
    "iyon ang / iyon (pinaikling 'kadtu + y')",
  ],
  "usay": [
    "(pron/num) one who / one that / only one (contraction of 'usa + y')",
    "isa ang / iisa ang (pinaikling 'usa + y')",
  ],
  "duhay": [
    "(num) two (contraction of 'duha + y')",
    "dalawa ang / dalawang (pinaikling 'duha + y')",
  ],
  "kahay": [
    "(part/adv) perhaps / maybe / I wonder (contraction of 'kayhà + y')",
    "kaya ang / kaya (pinaikling 'kayhà + y')",
  ],
  "karoy": [
    "(adv) now / today + marker (contraction of 'karun + y')",
    "ngayon ang / ngayon may (pinaikling 'karun + y')",
  ],
  "gihápoy": [
    "(adv) still / anyway / as before (contraction of 'gihápun + y')",
    "pa rin ang / pa ring (pinaikling 'gihápun + y')",
  ],
  "dáyoy": [
    "(adv) immediately / right away + marker (contraction of 'dáyun + y')",
    "agad na / agad may (pinaikling 'dáyun + y')",
  ],
  "ánà": [
    "(pron/adv) of that / like that (short for 'niánà', e.g., 'ingon ánà' = like that)",
    "ganyan / niyan (pinaikling 'niánà')",
  ],
  "áni": [
    "(pron/v) of this / like this / harvest (short for 'niíni / niáni'; also 'áni' = harvest)",
    "ganito / nito / ani (pinaikling 'niíni / niáni'; maaari ring 'ani')",
  ],
  "áning": [
    "(pron) of this / in this (contraction of 'niíni / niáni + nga')",
    "nitong (pinaikling 'niíni / niáni + nga')",
  ],
  "ánang": [
    "(pron/adv) of that / like that (contraction of 'niánà + nga')",
    "ganyang / niyang (pinaikling 'niánà + nga')",
  ],
  "kanang": [
    "(pron) that (linked form of 'kanà + nga', near listener)",
    "iyang / iyong (anyo ng 'kanà + nga')",
  ],
  "niánang": [
    "(pron) of that / on that (linked form of 'niánà + nga')",
    "niyang / noong (anyo ng 'niánà + nga')",
  ],
  "niadtong": [
    "(adv/pron) during that time / last / on that (linked form of 'niadtu + nga')",
    "noong (anyo ng 'niadtu + nga')",
  ],
  "kadtong": [
    "(pron) that / those (linked form of 'kadtu + nga', far away or past)",
    "iyong / noong (anyo ng 'kadtu + nga')",
  ],
  "kato": [
    "(pron) that (short for 'kadtu', far from speaker and listener)",
    "iyon (pinaikling 'kadtu')",
  ],
  "tong": [
    "(pron/det) that / those (contraction of 'kadtu + nga', far away or past)",
    "iyong / yung / noong (pinaikling 'kadtu + nga')",
  ],
  "kining": [
    "(pron) this (linked form of 'kini + nga')",
    "itong (anyo ng 'kini + nga')",
  ],
  "niíning": [
    "(pron) of this / in this (linked form of 'niíni + nga')",
    "nitong (anyo ng 'niíni + nga')",
  ],
  "ming": [
    "(pron) we (exclusive contraction of 'kami + nga', excluding the listener)",
    "kaming (pinaikling 'kami + nga' na hindi kasama ang kausap)",
  ],
  "kaming": [
    "(pron) we (exclusive linked form of 'kami + nga', excluding the listener)",
    "kaming (anyo ng 'kami + nga' na hindi kasama ang kausap)",
  ],
  "kitang": [
    "(pron) we (inclusive linked form of 'kita + nga', includes the listener)",
    "tayong (anyo ng 'kita + nga' na kasama ang kausap)",
  ],
  "silang": [
    "(pron) they (linked form of 'sila + nga')",
    "silang (anyo ng 'sila + nga')",
  ],
  "siyang": [
    "(pron) he / she (linked form of 'siya + nga')",
    "siyang (anyo ng 'siya + nga')",
  ],
  "ákong": [
    "(pron) my (linked form of 'áku + nga')",
    "aking / akong (anyo ng 'áku + nga')",
  ],
  "ímong": [
    "(pron) your (singular; linked form of 'ímu + nga')",
    "iyong (anyo ng 'ímu + nga')",
  ],
  "íyang": [
    "(pron) his / her / its (linked form of 'íya + nga')",
    "kanyang / kaniyang (anyo ng 'íya + nga')",
  ],
  "ílang": [
    "(pron) their (linked form of 'íla + nga')",
    "kanilang (anyo ng 'íla + nga')",
  ],
  "átong": [
    "(pron) our (inclusive; linked form of 'átù + nga')",
    "ating (anyo ng 'átù + nga' na kasama ang kausap)",
  ],
  "ámong": [
    "(pron) our (exclusive; linked form of 'ámù + nga')",
    "aming (anyo ng 'ámù + nga' na hindi kasama ang kausap)",
  ],
  "inyong": [
    "(pron) your (plural; linked form of 'inyu + nga')",
    "inyong (anyo ng 'inyu + nga')",
  ],
  "nákong": [
    "(pron) my / by me (linked form of 'nákù + nga')",
    "kong / aking (anyo ng 'nákù + nga')",
  ],
  "nímong": [
    "(pron) your / by you (singular; linked form of 'nímu + nga')",
    "mong / iyong (anyo ng 'nímu + nga')",
  ],
  "níyang": [
    "(pron) his / her / by him/her (linked form of 'níya + nga')",
    "niyang (anyo ng 'níya + nga')",
  ],
  "nátong": [
    "(pron) our / by us (inclusive; linked form of 'nátù + nga')",
    "nating (anyo ng 'nátù + nga' na kasama ang kausap)",
  ],
  "námong": [
    "(pron) our / by us (exclusive; linked form of 'námù + nga')",
    "naming (anyo ng 'námù + nga' na hindi kasama ang kausap)",
  ],
  "nílang": [
    "(pron) their / by them (linked form of 'níla + nga')",
    "nilang (anyo ng 'níla + nga')",
  ],
  "ninyong": [
    "(pron) your / by you (plural; linked form of 'ninyu + nga')",
    "ninyong (anyo ng 'ninyu + nga')",
  ],
  "kanátong": [
    "(pron) to us / our (inclusive; linked form of 'kanátù + nga')",
    "sa ating / ating (anyo ng 'kanátù + nga')",
  ],
  "kaninyong": [
    "(pron) to you / your (plural; linked form of 'kaninyu + nga')",
    "sa inyong / inyong (anyo ng 'kaninyu + nga')",
  ],
  "akóang": [
    "(pron) my / mine (linked form of 'akúa + nga')",
    "aking (anyo ng 'akúa + nga')",
  ],
  "atóang": [
    "(pron) our / ours (inclusive emphatic; linked form of 'átù + nga')",
    "ating (mariing anyo ng 'átù + nga' na kasama ang kausap)",
  ],
  "iyáhang": [
    "(pron) his / her / its (linked form of 'iyáha + nga')",
    "kanyang / kaniyang (anyo ng 'iyáha + nga')",
  ],
  "ilahang": [
    "(pron) their / theirs (linked form of 'iláha + nga')",
    "kanilang (anyo ng 'iláha + nga')",
  ],
  "bang": [
    "(part) question marker + linker (contraction of 'ba + nga', e.g., 'tinúod bang...' = is it true that...)",
    "bang (pinaikling 'ba + nga' sa pagtatanong)",
  ],
  "básing": [
    "(adv) maybe / perhaps / lest (contraction of 'básin + ug / nga')",
    "baka / sakaling (pinaikling 'básin + ug / nga')",
  ],
  "bísa'g": [
    "(conj/adv) even / even if / although (contraction of 'bisan + ug')",
    "kahit / kahit na (pinaikling 'bisan + ug')",
  ],
  "siya'g": [
    "(pron) he / she + indefinite marker (contraction of 'siya + ug')",
    "siya ng / siyang (pinaikling 'siya + ug')",
  ],
  "kita'g": [
    "(pron) we + indefinite marker (inclusive contraction of 'kita + ug')",
    "tayo ng / tayo (pinaikling 'kita + ug' na kasama ang kausap)",
  ],
  "úsa'g": [
    "(num) one / a + linker (contraction of 'usa + ug', e.g., 'úsa'g tungà' = one and a half)",
    "isa't / isang (pinaikling 'usa + ug')",
  ],
  "nímog": [
    "(pron) you + indefinite marker (contraction of 'nímu + ug')",
    "mo ng / mong (pinaikling 'nímu + ug')",
  ],
  "mog": [
    "(pron) you all + indefinite marker (contraction of 'kamu + ug')",
    "kayo ng (pinaikling 'kamu + ug')",
  ],
  "sákong": [
    "(prep/pron) to my / of my / in my (contraction of 'sa + ákung')",
    "sa aking / ng aking (pinaikling 'sa + ákung')",
  ],
  "silas": [
    "(pron) they and / [person] and companions (contraction of 'sila + si')",
    "sina / sila ni (pinaikling 'sila + si')",
  ],
  "maypa": [
    "(adv) it would be better if / might as well (contraction of 'maáyu + pa')",
    "mabuti pa / buti pa (pinaikling 'maáyu + pa')",
  ],
  "mána": [
    "(adv) already done / finished (contraction of 'human + na')",
    "tapos na (pinaikling 'human + na')",
  ],
  "palang": [
    "(adv) only just / still only (contraction of 'pa + lámang')",
    "pa lang / kaka- lang (pinaikling 'pa + lámang')",
  ],
  "nasad": [
    "(adv) again / also now (contraction of 'na + usab')",
    "na naman / na rin (pinaikling 'na + usab')",
  ],
  "napod": [
    "(adv) again / also now (contraction of 'na + upud')",
    "na naman / na rin (pinaikling 'na + upud')",
  ],
  "najud": [
    "(adv) really now / definitely already (contraction of 'na + gayud')",
    "na talaga / talaga na (pinaikling 'na + gayud')",
  ],
  "ingana": [
    "(adv/pron) like that / in that way (contraction of 'ingun + niánà')",
    "ganyan / nang ganyan (pinaikling 'ingun + niánà')",
  ],
  "ingánì": [
    "(adv/pron) like this / in this way (contraction of 'ingun + niíni')",
    "ganito / nang ganito (pinaikling 'ingun + niíni')",
  ],
  "tan": [
    "(n) captain (short for 'kapitan')",
    "kapitan (pinaikling 'kapitan')",
  ],
  "dong": [
    "(n) boy / son / buddy (short for 'dúdung', affectionate address for a male)",
    "dong / totoy (pinaikling 'dúdung', magiliw na tawag sa lalaki)",
  ],
  "day": [
    "(n) girl / miss / dear (short for 'inday', affectionate address for a female)",
    "day / ineng (pinaikling 'inday', magiliw na tawag sa babae)",
  ],
  "ma": [
    "(n) Mom / Ma (short for 'máma')",
    "Ma / Nanay (pinaikling 'máma')",
  ],
  "sus": [
    "(intj) oh my! / goodness! (short for 'Hisus', expressing surprise or disbelief)",
    "sus! / naku! (pinaikling 'Hisus')",
  ],
  "padung": [
    "(prep/adv) heading toward / on the way to (short for 'padúlung')",
    "papunta / patungo (pinaikling 'padúlung')",
  ],
  "kabalo": [
    "(v) knows / is aware (short for 'kahibalu')",
    "alam / marunong (pinaikling 'kahibalu')",
  ],
  "tungang": [
    "(n/adj) middle / center / half (linked form of 'tungà + nga', e.g., 'tungang gabíi' = midnight)",
    "gitnang / kalahating (anyo ng 'tungà + nga')",
  ],
  "diayng": [
    "(part) oh, so / turns out (linked form of 'diay + nga')",
    "pala / palang (anyo ng 'diay + nga')",
  ],
  "kunong": [
    "(part/adv) supposedly / allegedly / they say (linked form of 'kunu + nga')",
    "umano / daw na (anyo ng 'kunu + nga')",
  ],
  "gáning": [
    "(adv/part) even / indeed (linked form of 'gánì + nga')",
    "nga / man (anyo ng 'gánì + nga')",
  ],
  "gihápong": [
    "(adv) still / anyway / as before (linked form of 'gihápun + nga')",
    "pa ring (anyo ng 'gihápun + nga')",
  ],
  "dihang": [
    "(adv/conj) when / upon / there (linked form of 'dihà + nga', e.g., 'sa dihang' = when)",
    "nang / noong (anyo ng 'dihà + nga')",
  ],
  "karong": [
    "(adv) this / present (linked form of 'karun + nga')",
    "ngayong (anyo ng 'karun + nga')",
  ],
  "ngánong": [
    "(adv) why (linked form of 'ngánu + nga')",
    "bakit (anyo ng 'ngánu + nga')",
  ],
  "unsang": [
    "(pron) what / which (linked form of 'unsa + nga')",
    "anong / anumang (anyo ng 'unsa + nga')",
  ],
  "kinsang": [
    "(pron) who / whose (linked form of 'kinsa + nga')",
    "sinong / kaninong (anyo ng 'kinsa + nga')",
  ],
};

let pillUpdates = 0;
for (const [hw, [en, tl]] of Object.entries(CONTRACTED_PILL_UPDATES)) {
  const c = vocab.find((x) => x[1] === hw);
  if (!c) {
    console.warn(`  [WARN] Contracted pill target "${hw}" not found`);
    continue;
  }
  c[4] = en;
  c[5] = tl;
  pillUpdates++;
}

// Fix #509 gud S2 "Mauy" -> "Maoy"
editExact("gud", (c) => {
  c[7] = c[7].replace(/\bMauy\b/g, "Maoy");
});

// Sweep all 15,000 sentences to standardize 'morag' -> 'murag' and 'mora og' -> 'mura og'
let sentNormFixes = 0;
for (const c of vocab) {
  for (let si = 6; si <= 8; si++) {
    const parts = c[si].split(" || ");
    const orig = parts[0];
    let ceb = orig;
    ceb = ceb.replace(/\bmorag\b/g, "murag").replace(/\bMorag\b/g, "Murag");
    ceb = ceb.replace(/\bmora\s+og\b/g, "mura og").replace(/\bMora\s+og\b/g, "Mura og");
    if (ceb !== orig) {
      parts[0] = ceb;
      c[si] = parts.join(" || ");
      sentNormFixes++;
    }
  }
}
console.log(`3. Updated ${pillUpdates} contracted-form cards with Wolff-standard uncontracted pills + ${sentNormFixes} sentence morag->murag fixes.`);

// ---------------------------------------------------------------------------
// 3. Re-separate any intra-lesson synonym/doublet collisions (L1-2..L50-10)
// ---------------------------------------------------------------------------
function primaryGlossSet(str) {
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

function cardsCollide(a, b) {
  const pA = strip(a[1]);
  const pB = strip(b[1]);
  if (pA === pB) return true;
  if (pA + "ng" === pB || pB + "ng" === pA) return true;
  if (pA.endsWith("ng") && pA.slice(0, -2) === pB) return true;
  if (pB.endsWith("ng") && pB.slice(0, -2) === pA) return true;
  if (fold(a[1]) === fold(b[1])) return true;

  const enA = primaryGlossSet(a[4]);
  const enB = primaryGlossSet(b[4]);
  for (const g of enA) if (enB.has(g)) return true;

  const tlA = primaryGlossSet(a[5]);
  const tlB = primaryGlossSet(b[5]);
  for (const g of tlA) if (tlB.has(g)) return true;

  return false;
}

function cardCollidesWithLesson(card, lessonIdx, excludeIdx = -1) {
  const start = lessonIdx * 10;
  for (let i = start; i < start + 10; i++) {
    if (i === excludeIdx) continue;
    if (cardsCollide(card, vocab[i])) return true;
  }
  return false;
}

let swaps = 0;
for (let pass = 0; pass < 4; pass++) {
  let passSwaps = 0;
  for (let les = 1; les < 500; les++) {
    const start = les * 10;
    for (let i = start; i < start + 10; i++) {
      let hasCollision = false;
      for (let j = i + 1; j < start + 10; j++) {
        if (cardsCollide(vocab[i], vocab[j])) {
          hasCollision = true;
          // Try swapping vocab[j] with a nearby non-colliding lesson slot
          let swapped = false;
          for (let delta = 1; delta <= 60 && !swapped; delta++) {
            for (const dir of [1, -1]) {
              const targetLes = les + dir * delta;
              if (targetLes < 1 || targetLes >= 500) continue;
              const tStart = targetLes * 10;
              for (let k = tStart; k < tStart + 10; k++) {
                if (
                  !cardCollidesWithLesson(vocab[j], targetLes, k) &&
                  !cardCollidesWithLesson(vocab[k], les, j)
                ) {
                  const tmp = vocab[j];
                  vocab[j] = vocab[k];
                  vocab[k] = tmp;
                  swaps++;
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
      if (hasCollision) break;
    }
  }
  if (passSwaps === 0) break;
}

// Disambiguate #1395 punúan (verb 'will be filled', Wolff punù + -an -> final stress punuán) from #351 punóan (tree trunk, penultimate stress)
editExact("punúan", (c) => {
  c[1] = "punuán";
  for (let s = 6; s <= 8; s++) {
    c[s] = c[s].replace(/\bPunúan\b/g, "Punuán").replace(/\bpunúan\b/g, "punuán");
  }
});

// Renumber ranks 1..5000 (preserving corpus freq [2] and docFreq [3] untouched!)
for (let i = 0; i < vocab.length; i++) {
  vocab[i][0] = i + 1;
}

let remainingCollisions = 0;
for (let les = 1; les < 500; les++) {
  const start = les * 10;
  for (let i = start; i < start + 10; i++) {
    for (let j = i + 1; j < start + 10; j++) {
      if (cardsCollide(vocab[i], vocab[j])) {
        remainingCollisions++;
        console.warn(`  [COLLISION] L${les + 1}: #${vocab[i][0]} ${vocab[i][1]} <-> #${vocab[j][0]} ${vocab[j][1]}`);
      }
    }
  }
}
console.log(`4. Intra-lesson collision separation: ${swaps} swaps, ${remainingCollisions} remaining collisions across L1-2..L50-10.`);

// Check remaining folded duplicates (including the 3 cleaned minimal-pair groups: tuu, pisu, punuan)
const ALL_DISTINCT_GROUPS = new Set([...DISTINCT_FOLD_GROUPS, "tuu", "pisu", "punuan"]);
const finalFold = new Map();
for (const c of vocab) {
  const fk = fold(c[1]);
  if (!finalFold.has(fk)) finalFold.set(fk, []);
  finalFold.get(fk).push(c);
}
const remainingDupGroups = [...finalFold.entries()].filter(([fk, arr]) => arr.length > 1 && !ALL_DISTINCT_GROUPS.has(fk));
console.log(`5. Remaining non-distinct folded groups: ${remainingDupGroups.length}`);
for (const [fk, arr] of remainingDupGroups) {
  console.log(`   [${fk}]: ${arr.map((c) => `#${c[0]} "${c[1]}"`).join(" | ")}`);
}

// Re-encode VOCAB_GZ_B64 into public/index.html
const gzB64 = zlib.gzipSync(Buffer.from(JSON.stringify(vocab), "utf8"), { level: 9 }).toString("base64");
const newHtml = html.replace(/const VOCAB_GZ_B64 = "[^"]+";/, `const VOCAB_GZ_B64 = "${gzB64}";`);
fs.writeFileSync(INDEX_HTML_PATH, newHtml);
console.log(`6. Wrote updated VOCAB_GZ_B64 (${vocab.length} cards) to ${INDEX_HTML_PATH}.`);
