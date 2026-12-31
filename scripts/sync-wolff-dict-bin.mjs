#!/usr/bin/env node
/**
 * Synchronizes public/wolff-dict.bin with the remediated 5,000-card VOCAB array in public/index.html:
 *   - Preserves all authentic John U. Wolff (1972) entries, per-verb-group g.vc conjugations, and conjRoles.
 *   - Fixes ALL broken cardMap links (36+ audit-reported + ~15 deep-audit false-substring links + swapped Lessons 1-10 cards).
 *   - Maps all 5 Wolff minimal pairs and all replaced/promoted cards to exact verified Wolff entries or clean w-sup-<rank> entries.
 *   - Refreshes ALL retained supplemental (w-sup-<rank>) entries directly from VOCAB (guaranteeing 0 circumflexes & fresh examples).
 *   - Verifies 100% cardMap coverage (5,000 valid indices) and zero broken target links.
 */

import fs from "fs";
import zlib from "zlib";
import { execSync } from "child_process";
import { REPLACEMENTS_PART_1 } from "./data/dedupe-replacements-part1.mjs";
import { REPLACEMENTS_PART_2 } from "./data/dedupe-replacements-part2.mjs";
import { WOLFF_REPLACEMENTS } from "./audit-v5-replacements.mjs";

const INDEX_HTML_PATH = "public/index.html";
const DICT_BIN_PATH = "public/wolff-dict.bin";

function stripD(s) {
  return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}
function foldWolff(s) {
  return stripD(s)
    .toLowerCase()
    .replace(/[₀₁₂₃₄₅₆₇₈₉†*’'`]/g, "")
    .replace(/o/g, "u")
    .replace(/e/g, "i")
    .trim();
}
function cleanHw(hw) {
  return String(hw || "").split(/[,;]/)[0].replace(/[₀₁₂₃₄₅₆₇₈₉†*]/g, "").trim();
}

const html = fs.readFileSync(INDEX_HTML_PATH, "utf8");
const match = html.match(/const VOCAB_GZ_B64 = "([^"]+)";/);
if (!match) throw new Error("VOCAB_GZ_B64 not found");
const vocab = JSON.parse(zlib.gunzipSync(Buffer.from(match[1], "base64")).toString("utf8"));
if (vocab.length !== 5000) throw new Error(`Expected 5000 VOCAB cards, got ${vocab.length}`);

const wb = JSON.parse(zlib.gunzipSync(fs.readFileSync(DICT_BIN_PATH)).toString("utf8"));
if (!Array.isArray(wb.entries) || !Array.isArray(wb.cardMap) || wb.cardMap.length !== 5000) {
  throw new Error("Unexpected wolff-dict.bin structure");
}

// Build swap-safe headword -> previous Wolff entry ID lookup from git HEAD's VOCAB + cardMap
const prevIdByExactHw = new Map();
const prevIdByPlainHw = new Map();
try {
  const headHtml = execSync("git show HEAD:public/index.html", { maxBuffer: 50 * 1024 * 1024 }).toString("utf8");
  const hm = headHtml.match(/const VOCAB_GZ_B64 = "([^"]+)";/);
  if (hm) {
    const headVocab = JSON.parse(zlib.gunzipSync(Buffer.from(hm[1], "base64")).toString("utf8"));
    const headDictBin = execSync("git show HEAD:public/wolff-dict.bin", { maxBuffer: 50 * 1024 * 1024 });
    const headWb = JSON.parse(zlib.gunzipSync(headDictBin).toString("utf8"));
    for (let i = 0; i < headVocab.length && i < headWb.cardMap.length; i++) {
      const idx = headWb.cardMap[i];
      const entry = idx >= 0 ? headWb.entries[idx] : null;
      if (!entry) continue;
      const oldHw = String(headVocab[i][1] || "");
      prevIdByExactHw.set(oldHw.toLowerCase(), entry.id);
      if (!prevIdByPlainHw.has(stripD(oldHw).toLowerCase())) {
        prevIdByPlainHw.set(stripD(oldHw).toLowerCase(), entry.id);
      }
    }
  }
} catch (_) {
  // Fallback to current wb.cardMap if git HEAD unavailable
}

// Track current cardMap targets by stable entry ID
const cardMapIds = wb.cardMap.map((idx) => (idx >= 0 && wb.entries[idx] ? wb.entries[idx].id : null));

const entryById = new Map();
const nativeEntriesByFold = new Map();
for (const e of wb.entries) {
  entryById.set(e.id, e);
  if (e.sup) continue;
  const fk = foldWolff(cleanHw(e.hw));
  if (!fk) continue;
  if (!nativeEntriesByFold.has(fk)) nativeEntriesByFold.set(fk, []);
  nativeEntriesByFold.get(fk).push(e);
}

// Exact verified Wolff entry ID overrides keyed by VOCAB headword (immune to rank swaps!)
const EXPLICIT_BY_HEADWORD = {
  // 5 Wolff Minimal Pairs + derivatives
  "bása": "w-b-866",
  "basà": "w-b-867",
  "gibása": "w-b-866",
  "nabása": "w-b-866",
  "pagkabása": "w-b-866",
  "mabasà": "w-b-867",
  "walà": "w-walaq",
  "wala": "w-wala",
  "pagkawálà": "w-walaq",
  "tuo": "w-t-2122",
  "túo": "w-t-2123",
  "púnò": "w-puxnuq",
  "punò": "w-p-1929",
  "píso": "w-p-1289",
  "pisò": "w-p-1291",

  // Pronouns, particles & contractions (fixes dyunyur, limpiya, púlung, íning, míng, kay, bísa, bási, káru)
  "íyang": "w-ixya",
  "ákong": "w-aku",
  "nákong": "w-aku",
  "way": "w-walaq",
  "nímong": "w-ikaw",
  "niíning": "w-kini",
  "kaming": "w-kami",
  "ikaw": "w-ikaw",
  "ikay": "w-ikaw",
  "bísa'g": "w-bisan",
  "básing": "w-baxsin",
  "karoy": "w-karun",
  "tuara": "w-atuxa",
  "óo": "w-uxu",
  "kumusta": "w-kumusta",
  "kon": "w-kun",
  "usa'g": "w-usa",
  "taga": "w-t-113",
  "kanang": "w-kanaq",
  "niánang": "w-kanaq",
  "bayà": "w-b-1081",
  "morag": "w-mau",
  "murag": "w-mau",
  "mga": "w-manga",
  "tag-as": "w-taas",

  // Lessons 1-10 promoted / demoted / newly added cards
  "maáyo": "w-axyu",
  "túbig": "w-tuxbig",
  "salámat": "w-s-269",
  "káon": "w-kaxun",
  "kaóna": "w-kaxun",
  "lakaw": "w-l-257",
  "iningles": "w-inglis",
  "kinatsilà": "w-katsixlaq",
  "biktima": "w-b-1224",
  "espéling": "w-i-840",
  "editor": "w-i-50",
  "kapulisan": "w-pulis",
  "núkos": "w-n-259",
  "baróto": "w-baruxtu",
  "kúlon": "w-kuxlun",
  "alingása": "w-a-556",
  "alimpúlos": "w-alimpuxlus",
  "gábon": "w-g-39",

  // Audit-flagged & deep-audit broken links
  "huwébes": "w-h-1259",
  "íbà": "w-i-9",
  "gipangáyò": "w-k-1067",
  "mangáyò": "w-k-1067",
  "pangayóon": "w-k-1067",
  "makapangáyò": "w-k-1067",
  "pagpangáyò": "w-k-1067",
  "manáog": "w-xxnaxug",
  "pagmata": "w-mata",
  "balatían": "w-b-969",
  "magkahiusa": "w-usa",
  "pantawan": "w-pantaw",
  "magámit": "w-g-124",
  "dali-dáli": "w-d-155",
  "panánaw": "w-tan-aw",
  "pagtalikod": "w-t-403",
  "sukad": "w-s-1618",
  "mahalon": "w-m-48",

  // Deep Audit v3 verified homograph cardMap fixes
  "hápit": "w-h-410",
  "hala": "w-hala",
  "tálì": "w-taxliq2",
  "púsò": "w-p-2067",
  "títì": "w-t-1416",
  "sáko": "w-s-227",
  "gángis": "w-g-153",
  "tika": "w-ikaw",
  "túbò": "w-tuxbuq",
  "bagà": "w-bagaq",
  "alágad": "w-alaxgad",
  "kótà": "w-k-2153",
  "abága": "w-abaxga",
  "tígì": "w-t-971",
  "gusò": "w-g-606",
  "tóo": "w-t-2123",
  "táwon": "w-t-860",
  "bátì": "w-b-969",
  "báli": "w-baxli",
  "pastor": "w-p-741",
  "púli": "w-puxli",
  "puyò": "w-p-2145",
  "lúib": "w-l-1279",
  "tínà": "w-t-1203",
  "bangkà": "w-b-659",
  "pásò": "w-p-746",
  "lambò": "w-lambuq",
  "páre": "w-paxri",
  "ólì": "w-uxliq",

  // Deep Audit v3.1 homograph cardMap fixes (caught by audit-wolff-diacritics.mjs)
  "karong": "w-karun",
  "ánà": "w-kanaq",
  "tag": "w-t-109",
  "ming": "w-kami",
  "mura": "w-mau",
  "bukubuko": "w-b-1771",
  "sákong": "w-aku",

  // Deep Audit v4 verified Wolff entries (17 replacements + harmonized homographs)
  "lawod": "w-lawud",
  "kural": "w-kural",
  "katre": "w-k-960",
  "milya": "w-m-543",
  "hulaw": "w-h-1027",
  "binignit": "w-binignit",
  "bagol": "w-bagul",
  "lúok": "w-l-1553",
  "banyera": "w-b-779",
  "kilomkílom": "w-k-1158",
  "kagubkob": "w-k-182",
  "alingugngog": "w-alingugngug",
  "báling": "w-baxling",
  "lampin": "w-l-380",
  "píang": "w-p-898",
  "kúna": "w-k-1828",
  "pungkò": "w-p-1881",
  "latò": "w-latuq",
  "áda": "w-a-129",
  "bág": "w-b-58",
  "kíng": "w-k-1201",
  "márang": "w-maxrang",
  "sálad": "w-s-255",
  "paglabay": "w-l-43",
  "duol": "w-d-1079",
  "tunob": "w-t-2009",
  "kamálig": "w-k-440",
  "mangingisdà": "w-i-697",
  "mananagat": "w-d-33",

  // All-5,000 Wolff counter-check cardMap fixes & standardized headwords
  "labing": "w-labi",
  "kalampósan": "w-l-387",
  "húlaw": "w-h-1027",
  "gangis": "w-g-152",
  "hálin": "w-h-197",
  "batì": "w-b-968",
  "atóa": "w-kita",
  "áning": "w-kini",
  "ing": "w-ingun2",
  "habol": "w-habul",
  "lúngag": "w-l-1400",
  "dáot": "w-d-371",
  "eskwelahan": "w-i-783",
  "tuwalya": "w-t-1647",
  "gyud": "w-g-294",
  "gisulat": "w-sulat",
  "násod": "w-n-70",
  "buok": "w-b-2234",
  "banyo": "w-b-780",
  "laki": "w-laki",
  "pulis": "w-pulis",
  "matahom": "w-t-238",
  "negosyo": "w-nigusyu",
  "takos": "w-takus",
  "tígom": "w-t-997",
  "gwápa": "w-gwaxpu",
  "pagláom": "w-l-683",
  "sikwáte": "w-sikwaxti",
  "nakahunàhúnà": "w-hunaqhuxnaq",
  "lángob": "w-l-487",
  "moinom": "w-i-603",
  "hilomon": "w-h-695",
  "lamían": "w-l-355",

  // Deep Audit v5: Contracted & linked word Wolff dictionary links (all verified native Wolff 1972 entries)
  "murag": "w-mau",
  "mura": "w-mau",
  "kanang": "w-kanaq",
  "niánang": "w-kanaq",
  "ánang": "w-kanaq",
  "áning": "w-kini",
  "áni": "w-kini",
  "kitang": "w-kita",
  "kato": "w-kadtu",
  "tong": "w-kadtu",
  "bang": "w-b-0",
  "dà": "w-daq",
  "bátang": "w-b-942",
  "sámang": "w-saxma",
  "susamang": "w-saxma",
  "tungang": "w-t-1959",
  "layong": "w-layuq",
  "atóa": "w-kita",
  "atóang": "w-kita",
  "dirà": "w-dihaq",
  "tána": "w-tala",
  "gud": "w-ugud",
  "táwon": "w-intaxwun",
  "sad": "w-usab",
  "nasad": "w-usab",
  "pud": "w-upud",
  "napod": "w-upud",
  "gyud": "w-g-294",
  "najud": "w-g-294",
  "dara": "w-adixa",
  "paman": "w-pa",
  "palang": "w-laxmang",
  "gihápoy": "w-g-313",
  "dáyoy": "w-daxyun",
  "mána": "w-h-1073",
  "maypa": "w-axyu",
  "kaáyong": "w-axyu",
  "nímog": "w-ikaw",
  "mog": "w-kamu",
  "silas": "w-sila",
  "ingana": "w-ingun",
  "ingánì": "w-ingun",
  "padung": "w-duxlung",
  "sakto": "w-iksaktu",
  "saktong": "w-iksaktu",
  "batì'g": "w-b-968",
  "karáang": "w-daxan",
  "tanang": "w-t-589",
  "ubang": "w-uban",
  "kan-a": "w-kaxun",
  "lig-ong": "w-l-857",
  "miáging": "w-a-228",
  "nangáging": "w-a-228",
  "pamaaging": "w-a-228",
  "mamahímong": "w-h-729",
  "magkúyog": "w-k-2250",
  "mokúyog": "w-k-2250",
  "mikúyog": "w-k-2250",
  "makigtinabangay": "w-t-24",
  "minugbò": "w-mubuq",
  "buluhaton": "w-buxhat",
  "managsúon": "w-xxsuxun",
  "kamandúan": "w-m-186",
  "mapahiyúmon": "w-hixyum",
  "kabalo": "w-balu",
  "marika": "w-ari",
  "kas-a": "w-kanus-a",
  "tan": "w-t-586",
  "dong": "w-duxdung",
  "day": "w-inday",
  "ma": "w-m-138",
  "sus": "w-hisus",
  // Deep Audit v5: Non-contracted wrong-homograph Wolff cardMap fixes
  "áling": "w-a-484",
  "punóan": "w-puxnuq",
  "punuán": "w-p-1929",
  "úlì": "w-uxliq",
  "okay": "w-u-151",
  "paháyag": "w-h-548",
  "gipaháyag": "w-h-548",
  "paníngog": "w-tixngug",
  "ipaníngog": "w-tixngug",
  "kangitngit": "w-n-154",
  "báse": "w-b-887",
  "basehánan": "w-b-887",
  "nakabáse": "w-b-887",
  "gibaséhan": "w-b-887",
  "ibutang": "w-butang",
  "makakità": "w-kixtaq",
  "pagkakità": "w-kixtaq",
  "kakità": "w-kixtaq",
  "línaw": "w-lixnaw",
  "pinta": "w-p-1137",
  "palamboon": "w-lambuq",
};

// Pin all 240 d9aaa82 deduplication replacement entries directly to their verified Wolff IDs
for (const [, hw, wid] of [...REPLACEMENTS_PART_1, ...REPLACEMENTS_PART_2]) {
  EXPLICIT_BY_HEADWORD[hw] = wid;
}
// Pin all Audit v5 replacement entries directly to their verified Wolff IDs
for (const rep of WOLFF_REPLACEMENTS) {
  if (!Object.prototype.hasOwnProperty.call(EXPLICIT_BY_HEADWORD, rep.hw)) {
    EXPLICIT_BY_HEADWORD[rep.hw] = rep.wolffId;
  }
}

// Safe plain-key fallback for non-minimal-pair explicit overrides so accent refinements never break links
const MINIMAL_PAIR_PLAIN = new Set(["basa", "wala", "tuo", "puno", "punuan", "piso", "ani", "bati", "sama", "tunga", "layo", "linaw"]);
const EXPLICIT_BY_PLAIN = new Map();
for (const [k, v] of Object.entries(EXPLICIT_BY_HEADWORD)) {
  const pl = stripD(k).toLowerCase();
  if (!MINIMAL_PAIR_PLAIN.has(pl) && !EXPLICIT_BY_PLAIN.has(pl)) {
    EXPLICIT_BY_PLAIN.set(pl, v);
  }
}

// Headwords where Wolff has NO authentic matching entry (only unrelated homographs like siklat/sulíut/púnung/tuna/múmu)
const FORCE_SUP_HEADWORDS = new Set([
  "sikat",
  "tig",
  "talagsaon",
  "salíot",
  "tahong",
  "pungan",
  "estandard",
  "súsing",
  "bahasa",
  "kapunóngan",
  "kaponóngan",
  "túna",
  "momò",
  "amboy",
  "Iligan",
]);

function makeSupplementalEntry(card) {
  const [rank, hw, , , enRaw, tlRaw, s1, s2, s3] = card;
  const posMatch = enRaw.match(/^\(([^)]+)\)\s*/);
  const posRaw = posMatch ? posMatch[1] : "n";
  const posShort = posRaw.replace(/\badj\b/g, "a").replace(/\bnoun\b/g, "n").replace(/\bverb\b/g, "v");
  const enClean = enRaw.replace(/^\([^)]+\)\s*/, "").trim();
  const glList = enClean
    .replace(/\s*\([^)]*\)\s*/g, " ")
    .split(/\s*\/\s*/)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 4);

  const examples = [s1, s2, s3]
    .map((s) => {
      const [c, e] = String(s || "").split(" || ");
      return c && e ? { c: c.trim(), e: e.trim() } : null;
    })
    .filter(Boolean);

  const firstLetter = stripD(hw).replace(/[^a-zA-Z]/g, "").charAt(0).toUpperCase() || "A";
  return {
    id: `w-sup-${rank}`,
    hw,
    lt: firstLetter,
    pos: posShort,
    sup: 1,
    gl: glList.length ? glList : [enClean],
    sec: [
      {
        g: [
          {
            p: posShort,
            s: [
              {
                n: "1",
                t: `${enClean}. (Tagalog: ${tlRaw})`,
                ex: examples,
              },
            ],
          },
        ],
      },
    ],
  };
}

const newSupById = new Map();
let explicitNativeCount = 0;
let forcedSupCount = 0;
let preservedByHwCount = 0;

for (let i = 0; i < vocab.length; i++) {
  const card = vocab[i];
  const [rank, hw] = card;

  if (FORCE_SUP_HEADWORDS.has(hw)) {
    const sup = makeSupplementalEntry(card);
    newSupById.set(sup.id, sup);
    cardMapIds[i] = sup.id;
    forcedSupCount++;
    continue;
  }

  const explicitTarget =
    (Object.prototype.hasOwnProperty.call(EXPLICIT_BY_HEADWORD, hw) && EXPLICIT_BY_HEADWORD[hw]) ||
    EXPLICIT_BY_PLAIN.get(stripD(hw).toLowerCase());
  if (explicitTarget) {
    if (!entryById.has(explicitTarget)) {
      throw new Error(`Explicit Wolff entry ${explicitTarget} for "${hw}" (#${rank}) not found in wolff-dict.bin!`);
    }
    cardMapIds[i] = explicitTarget;
    explicitNativeCount++;
    continue;
  }

  // Resolve swap-safely via git HEAD's headword -> Wolff ID mapping
  const prevId =
    prevIdByExactHw.get(hw.toLowerCase()) ||
    prevIdByPlainHw.get(stripD(hw).toLowerCase()) ||
    cardMapIds[i];

  if (prevId && !prevId.startsWith("w-sup-") && entryById.has(prevId)) {
    cardMapIds[i] = prevId;
    preservedByHwCount++;
    continue;
  }

  // Check if there is an exact native Wolff entry by folded headword before creating supplemental
  const fk = foldWolff(hw);
  const nativeHits = nativeEntriesByFold.get(fk);
  if (nativeHits && nativeHits.length === 1 && !nativeHits[0].xr) {
    cardMapIds[i] = nativeHits[0].id;
    preservedByHwCount++;
    continue;
  }

  // Otherwise generate fresh clean supplemental entry for this rank (with zero synthetic conjugations)
  const sup = makeSupplementalEntry(card);
  newSupById.set(sup.id, sup);
  cardMapIds[i] = sup.id;
}

// Verified direct dereferencing for Wolff cross-reference / stub entries ("see <word>.", "= <word>.", "short for ...", "abbreviation for ...", "fast speech for ...")
// Ensures NO word card ever lands on a stub entry when opening its dictionary definition.
const STUB_ENTRY_REDIRECTS = {
  "w-m-477": "w-manga",          // mga -> abbreviation for manga.
  "w-k-0": "w-ikaw",             // ka₁ -> see ikaw.
  "w-m-7": "w-axyu",             // maáyu -> see áyu.
  "w-k-1418": "w-aku",           // ku -> see aku.
  "w-i-229": "w-sila",           // íla -> see sila.
  "w-n-233": "w-siya",           // níya -> see siya.
  "w-niixni": "w-kini",          // niíni -> see kini.
  "w-a-1388": "w-kita",          // átù -> see kita.
  "w-n-209": "w-sila",           // níla -> see sila.
  "w-a-74": "w-abli",            // abri₁ -> = abli.
  "w-ixmu": "w-ikaw",            // ímu -> see ikaw.
  "w-naxtuq": "w-kita",          // nátù -> see kita.
  "w-naxkuq": "w-aku",           // nákù -> see aku.
  "w-t-0": "w-kita",             // ta₁ -> see kita.
  "w-n-212": "w-ikaw",           // nímu -> see ikaw.
  "w-b-17": "w-bayi",            // babáyi -> see bayi.
  "w-axmuq": "w-kami",           // ámù -> see kami.
  "w-k-991": "w-ugaxling",       // kaugalíngun -> see ugáling.
  "w-k-607": "w-siya",           // kaníya -> see síya (pronoun siya, NOT síya chair).
  "w-kanaxkuq": "w-aku",         // kanákù -> see aku.
  "w-b-1079": "w-abay",          // bay -> see abay.
  "w-a-700": "w-xxama",          // amahan -> see *ama.
  "w-h-827": "w-tungud",         // hinungdan -> see tungud.
  "w-naxmuq": "w-kami",          // námù -> see kami.
  "w-m-0": "w-m-138",            // ma -> short for vocative of máma.
  "w-kanixmu": "w-ikaw",         // kanímu -> see ikaw.
  "w-k-215": "w-butang",         // kahimtang -> see butang₁.
  "w-u-532": "w-usa",            // usáhay -> see usa₁.
  "w-kanixla": "w-sila",         // kaníla -> see sila.
  "w-h-621": "w-gayun",          // higayun -> see gayun.
  "w-a-826": "w-kanaq",          // ánà -> niánà -> kanà₁.
  "w-kanaxtuq": "w-kita",        // kanátù -> see kita.
  "w-niaxnaq": "w-kanaq",        // niánà -> see kanà₁.
  "w-i-613": "w-kamu",           // inyu -> see kamu.
  "w-i-104": "w-xxsuxun",        // igsúun -> see *súun (sibling, NOT suun₁ imitate).
  "w-n-217": "w-kamu",           // ninyu₂ -> see kamu.
  "w-s-1572": "w-suxgid",        // sugilánun -> see súgid.
  "w-niadtu": "w-kadtu",         // niadtu -> see kadtu.
  "w-t-996": "w-guxlang",        // tigúlang -> see gúlang.
  "w-t-1411": "w-tixtu",         // títa -> = títu (female).
  "w-d-387": "w-inday",          // day -> see inday.
  "w-ibabaw": "w-babaw",         // ibabaw -> see bábaw.
  "w-p-417": "w-axnud",          // pangánud -> see ánud.
  "w-b-2243": "w-buut",          // buútan₁ -> see buut.
  "w-k-705": "w-daxan",          // karáan -> see dáan.
  "w-t-176": "w-ixya",           // tag-íya -> see íya (which defines tag-íya).
  "w-l-301": "w-lawig",          // lalawígan -> see lawig.
  "w-d-185": "w-dungug",         // dalunggan -> see dungug.
  "w-unlan": "w-ulun",           // unlan -> see ulun.
  "w-g-324": "w-daxyun",         // gilayun -> see dáyun.
  "w-k-930": "w-tawa",           // katáwa -> see tawa.
  "w-kaninyu": "w-kamu",         // kaninyu -> see kamu.
  "w-l-1130": "w-ritraxtu",      // litrátu -> = ritrátu.
  "w-t-1014": "w-ikaw",          // tika -> contraction for ta and ikaw. see ikaw.
  "w-p-687": "w-saylu",          // pasaylu -> see saylu.
  "w-p-104": "w-m-208",          // pahimangnù -> see mangnù.
  "w-talabaxnug": "w-banug",     // talabánug -> see banug.
  "w-p-278": "w-l-875",          // palíhug -> see *líhug.
  "w-k-631": "w-kaxun",          // kan-un -> see káun.
  "w-pahiyum": "w-hixyum",       // pahiyum -> see híyum.
  "w-d-989": "w-duxdung",        // dung -> see dúdung.
  "w-kanaxmuq": "w-kami",        // kanámù -> see kami.
  "w-t-1638": "w-kadtu",         // tu₂ -> see kadtu.
  "w-d-1047": "w-duha",          // duruha -> see duha.
  "w-sud-an": "w-sulaq",         // sud-an -> see sulà₁ (viand, NOT súla plant stem).
  "w-i-73": "w-agaw",            // ig-ágaw -> see agaw.
  "w-t-190": "w-usa",            // tagsa -> see usa.
  "w-g-655": "w-gwaxpu",         // gwápa -> = gwápu (said of women).
  "w-s-1924": "w-hisus",         // sus -> = hisus, n2.
  "w-k-968": "w-kadtu",          // katu₂ -> fast speech for kadtu.
  "w-hamixliq": "w-pixliq",      // hamílì -> see pílì.
  "w-k-1188": "w-kaxham",        // kináham -> see káham.
  "w-d-1003": "w-dungug",        // dunggan -> see dungug.
  "w-m-319": "w-ari",            // marika -> umari ka -> ari.
  "w-l-18": "w-laba",            // labáda -> see laba.
  "w-s-1046": "w-sikritarya",    // sikritaryu -> = sikritarya (male).
  "w-t-1217": "w-tinda",         // tindíra, tindíru -> see tinda.
  "w-k-983": "w-tungug",         // katunggan -> see tungug.
  "w-l-15": "w-laba",            // labábu -> see laba.
  "w-k-851": "w-kanus-a",        // kas-a₁ -> short for kanus-a.
  "w-lagutmun": "w-lagutum",     // lagutmun -> see lagutum.
  "w-talagsa": "w-usa",          // talagsa -> see usa.
  "w-ganixna": "w-ganixha",      // ganína -> = ganíha.
  "w-u-273": "w-a-190",          // umágad -> see ágad₂ (w-a-190 defines umágad).
  "w-k-555": "w-xxnaxug",        // kanáug -> see *náug.
  "w-s-1560": "w-suxgal",        // sugarul -> see súgal.
  "w-h-826": "w-dumdum",         // hinumdum -> see dumdum.
  "w-k-1015": "w-duha",          // kawhaan -> kaluhaan -> duha (subhead kaluhaan, kaluwaan, kawhaan).
  "w-k-1690": "w-kagat",         // kumagat -> see kagat.
  "w-t-2119": "w-t-1898",        // tutunlan -> see túlun.
  "w-p-667": "w-s-84",           // paságad -> see *ságad₂ (w-s-84 defines paságad).
  "w-m-774": "w-mau",            // mura -> mau ra -> mau.
};

let dereferencedStubCount = 0;
for (let i = 0; i < cardMapIds.length; i++) {
  let id = cardMapIds[i];
  let hops = 0;
  while (id && Object.prototype.hasOwnProperty.call(STUB_ENTRY_REDIRECTS, id) && hops < 5) {
    id = STUB_ENTRY_REDIRECTS[id];
    hops++;
  }
  if (hops > 0) {
    if (!entryById.has(id)) {
      throw new Error(`Dereferenced Wolff entry ${id} for rank #${i + 1} (${vocab[i][1]}) not found!`);
    }
    cardMapIds[i] = id;
    dereferencedStubCount++;
  }
}

const referencedSupIds = new Set(cardMapIds.filter((id) => id && id.startsWith("w-sup-")));
const finalEntries = [];
const seenIds = new Set();
let removedStaleSup = 0;
let refreshedSup = 0;

for (const e of wb.entries) {
  if (e.sup && e.id.startsWith("w-sup-")) {
    if (newSupById.has(e.id)) {
      finalEntries.push(newSupById.get(e.id));
      seenIds.add(e.id);
      refreshedSup++;
    } else if (!referencedSupIds.has(e.id)) {
      removedStaleSup++;
    } else {
      const supRank = Number(e.id.slice(6));
      if (Number.isInteger(supRank) && supRank >= 1 && supRank <= 5000 && vocab[supRank - 1]) {
        finalEntries.push(makeSupplementalEntry(vocab[supRank - 1]));
        seenIds.add(e.id);
        refreshedSup++;
      }
    }
  } else {
    finalEntries.push(e);
    seenIds.add(e.id);
  }
}

for (const [id, sup] of newSupById.entries()) {
  if (!seenIds.has(id)) {
    finalEntries.push(sup);
    seenIds.add(id);
  }
}

const idToIdx = new Map();
for (let i = 0; i < finalEntries.length; i++) {
  idToIdx.set(finalEntries[i].id, i);
}

const finalCardMap = cardMapIds.map((id, i) => {
  if (id && idToIdx.has(id)) return idToIdx.get(id);
  throw new Error(`Missing Wolff entry for rank #${i + 1} (${vocab[i][1]}), id=${id}`);
});

const outObj = {
  v: wb.v,
  entries: finalEntries,
  cardMap: finalCardMap,
  conjRoles: wb.conjRoles,
};

const gz = zlib.gzipSync(Buffer.from(JSON.stringify(outObj), "utf8"), { level: 9 });
fs.writeFileSync(DICT_BIN_PATH, gz);

console.log("Synced public/wolff-dict.bin successfully:");
console.log({
  totalEntries: finalEntries.length,
  cardMapLength: finalCardMap.length,
  conjRoles: wb.conjRoles.length,
  explicitNativeCount,
  dereferencedStubCount,
  forcedSupCount,
  refreshedSup,
  removedStaleSup,
  gzipBytes: gz.length,
});
