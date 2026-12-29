import fs from "fs";
import path from "path";
import zlib from "zlib";

const ROOT = process.cwd();
const HTML_PATH = path.join(ROOT, "public", "index.html");
const DICT_PATH = path.join(ROOT, "public", "wolff-dict.bin");

function stripDiacritics(s) {
  return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function fold(s) {
  return stripDiacritics(s)
    .toLowerCase()
    .replace(/o/g, "u")
    .replace(/e/g, "i")
    .replace(/[₀₁₂₃₄₅₆₇₈₉†*’'`]/g, "")
    .trim();
}

// ---------------------------------------------------------------------------
// 1. Curated Wolff-prioritized fixes for genuine lesson word card conflicts
//    (where the 5,000-word card's English or Tagalog conflicted with Wolff's
//    Cebuano dictionary, e.g. Tagalog false friends, Wiktionary scrape bugs,
//    or EN/TL homograph mismatches).
// ---------------------------------------------------------------------------
const CARD_CONFLICT_FIXES = {
  // rank -> { en, tl, preferHw? }
  283: {
    // animal: Wolff "vile, brutal person (expletive)"
    en: "(n) vile, brutal person / beast (expletive; animal)",
    tl: "hayop / masamang tao",
  },
  469: {
    // káya: Wolff káya (slang: be able to handle/manage)
    preferHw: "káya",
  },
  598: {
    // líto: Wolff litu, lítu "buy/sell rice or corn for home consumption"
    en: "(v) buy or sell rice or corn for home consumption",
    tl: "bumili o magbenta ng bigas o mais",
  },
  675: {
    // lápis: was Wiktionary "doublespotted queenfish"! Wolff lápis₂ = pencil
    en: "(n) pencil",
    tl: "lapis",
    preferHw: "lápis₂",
  },
  704: {
    // dápat: Wolff "bring into contact / touch / administer medicine"
    en: "(v) touch / bring into contact / apply medicine",
    tl: "ilapat / idampi / maglagay ng gamot",
  },
  802: {
    // tula: Wolff "set food or drinks aside for s.o. / bestow feelings" (Cebuano poem is balak)
    en: "(v) set food or drinks aside for someone / bestow feelings",
    tl: "magtabi ng pagkain o inumin / magkaloob",
  },
  1271: {
    // ábi: Wolff ábi "thought / supposed / assumed" (was "misconstrue")
    en: "(part/v) thought / supposed / assumed (often mistakenly)",
    tl: "akala / inakala",
    preferHw: "ábi",
  },
  1284: {
    // palasyo: was "canal for diverting water"! Wolff palasyu = palace
    en: "(n) palace",
    tl: "palasyo",
  },
  1390: {
    // nagdalì: EN was "is deceiving / deceived" (from dáli!) while TL was "nagmamadali" (from dalì₁!)
    en: "(v) is hurrying / hurried / is rushing (progressive / completed, actor focus)",
    tl: "nagmamadali / nagmadali",
    preferHw: "dalì₁",
  },
  1590: {
    // gása: EN was "kerosene" while TL was "pasalubong"! Wolff gása₁ = give a gift / gift
    en: "(v/n) gift / present / give a gift",
    tl: "regalo / handog / pasalubong",
    preferHw: "gása₁",
  },
  2596: {
    // ánib: Wolff *ánib₂ = join / ally with (was linked to ánib₁ chapter)
    preferHw: "*ánib₂",
  },
  3013: {
    // panay: Wolff panay = shallow earthenware vessel for liquids
    en: "(n) shallow earthenware vessel for liquids",
    tl: "mababaw na palayok o banga",
  },
  3092: {
    // banyágà: Wolff "rascal, scoundrel" (not Tagalog foreigner)
    en: "(n/adj) rascal / scoundrel / rogue",
    tl: "tampalasan / salbahe",
  },
  3373: {
    // támà: Wolff támà₂ = hit squarely / accurate
    en: "(v/adj) hit squarely / right / accurate",
    tl: "tama / tumama / wasto",
    preferHw: "támà₂",
  },
  3388: {
    // áwà: Wolff áwà₂ = envy, be jealous (false friend with Tagalog awa = pity!); áwà₁ = ten-pounder fish
    en: "(v/n) envy / be jealous / ten-pounder fish",
    tl: "inggit / panibugho",
    preferHw: "áwà₂",
  },
  3588: {
    // búhay: Wolff "be permitted to live and thrive" (Cebuano life is kinabúhì)
    en: "(v) be permitted to live and thrive / survive",
    tl: "mabuhay / umunlad",
  },
  3679: {
    // kabog: TL was Spanish "abubilla" (hoopoe)! Wolff kabug₁ = large fruit bat
    en: "(n) large fruit bat / flying fox",
    tl: "malaking paniki / bayakan",
    preferHw: "kabug₁",
  },
  3935: {
    // kas-a: Wolff kas-a₁ = short for kanus-a ("when?")
    en: "(adv) when? (short for 'kanus-a') / once",
    tl: "kailan / minsan",
    preferHw: "kas-a₁",
  },
  4372: {
    // lúya: was Tagalog "ginger / luya"! In Cebuano, lúya = weak (ginger is luy-a)
    en: "(adj/v) weak / lacking in strength / grow weak",
    tl: "mahina / nanghihina",
    preferHw: "lúya",
  },
  4570: {
    // tàhong: was Tagalog "mussel"! Wolff tàhung = put/hang over and around
    en: "(v) put or hang something over and around something else",
    tl: "isaklob / ipatong sa ibabaw",
  },
  4592: {
    // bahay: was Tagalog "house / home"! Wolff bahay₁ = unhusked rice that got wet before threshing
    en: "(n) unhusked rice that got wet before being threshed",
    tl: "palay na nabasa bago giikin",
    preferHw: "bahay₁",
  },
  4607: {
    // dáting: was Tagalog "former / previous"! Wolff dáting = not be shy to speak/recite
    en: "(v) not be shy to speak an unfamiliar language or recite something memorized",
    tl: "hindi mahiyang magsalita o bumigkas",
  },
  4628: {
    // giwagtang: EN was "was lost / was disappeared" while TL was "inalis / pinawi / binura" (transitive object focus)
    en: "(v) was removed / was eliminated / was lost (past / completed, object focus)",
    tl: "inalis / pinawi / binura",
  },
  4744: {
    // nagbásol: EN was "is blaming / blamed" while TL was "nagsisisi / nagsisi"
    en: "(v) is regretting / regretted / is blaming (progressive / completed, actor focus)",
    tl: "nagsisisi / nagsisi / naninisi",
    preferHw: "básul₁",
  },
  4849: {
    // tul-an: Wolff "knee joint of human beings or large animals"
    en: "(n) knee joint of humans or large animals / bone",
    tl: "kasukasuan ng tuhod / buto",
  },
  4866: {
    // bágis: was Wiktionary "whitemargin unicornfish"! Wolff bágis₁ = careless of decorum, bágis₂ = line (= badlis)
    en: "(adj/n) careless of rules of decorum / line or mark",
    tl: "walang pakundangan / guhit",
    preferHw: "bágis₁",
  },
};

// Explicit cardMap overrides for high-frequency homographs/contractions/roots
const CARDMAP_EXACT_HW = {
  26: "íla",       // ílang
  40: "átù",       // átong
  43: "mau",       // maong
  67: "ímu",       // ímong
  85: "walà",      // walay
  128: "kítà",     // nakítà
  141: "bag-u",    // bag-ong
  157: "dakù",     // dakong
  164: "ámù",      // ámong
  178: "dápit",    // dapit (check if dapit exists)
  193: "sila",     // silang
  201: "túud₁",    // tinúod
  219: "átù",      // átò
  221: "búhì₁",    // kinabúhì
  259: "unsa",     // unsáon
  284: "gíkan",    // ginikánan
  373: "lípay",    // kalípay
  382: "íla",      // íla
  408: "walà",     // wala'y
  463: "ninyu₂",   // ninyo
  715: "ingun₂",   // pag-ingon
  725: "táwu",     // táwong
  745: "dakù",     // dakung
  771: "ámù",      // ámò
  823: "mura",     // mora
  864: "kinsa",    // kinsay
  876: "bantay",   // bantáyan
  1040: "lisud",   // kalisod
  3525: "búkal₁",  // pabukálan
  3615: "lígù",    // ligong
  3619: "sabut",   // magkasábut
  3727: "taktak",  // taktakon
  4271: "ísip",    // pangísip
  4689: "híyà",    // mahiyá
};

const html = fs.readFileSync(HTML_PATH, "utf8");
const m = html.match(/(const\s+VOCAB_GZ_B64\s*=\s*")([^"]+)(")/);
if (!m) throw new Error("Could not locate VOCAB_GZ_B64 in public/index.html");

const vocab = JSON.parse(zlib.gunzipSync(Buffer.from(m[2], "base64")).toString("utf8"));
const dict = JSON.parse(zlib.gunzipSync(fs.readFileSync(DICT_PATH)).toString("utf8"));

// Build headword lookup maps
const exactHwIndex = new Map();
const hwMap = new Map();
const anchorMap = new Map();

for (let idx = 0; idx < dict.entries.length; idx++) {
  const e = dict.entries[idx];
  if (!exactHwIndex.has(e.hw)) exactHwIndex.set(e.hw, idx);
  if (e.a) anchorMap.set(e.a.toLowerCase(), idx);
  for (const part of e.hw.split(/[,;]/)) {
    const k = fold(part.replace(/\(.*?\)/g, ""));
    if (!k) continue;
    if (!hwMap.has(k)) hwMap.set(k, []);
    hwMap.get(k).push({ idx, e });
  }
}

function getEffectiveEntry(e, depth = 0) {
  if (!e || depth > 3) return e;
  if (e.xr && e.xr.a && anchorMap.has(e.xr.a.toLowerCase())) {
    return getEffectiveEntry(dict.entries[anchorMap.get(e.xr.a.toLowerCase())], depth + 1);
  }
  const firstDef = (e.sec?.[0]?.g?.[0]?.s?.[0]?.t || (e.gl || [])[0] || "").trim();
  const seeM = firstDef.match(/^see\s+([^,.;]+)/i);
  if (seeM) {
    const t = hwMap.get(fold(seeM[1]));
    if (t && t[0] && t[0].e.id !== e.id) return getEffectiveEntry(t[0].e, depth + 1);
  }
  return e;
}

function getWolffText(e) {
  const eff = getEffectiveEntry(e);
  const parts = [...(eff.gl || []), ...(e.gl || [])];
  for (const sec of eff.sec || []) {
    for (const g of sec.g || []) {
      for (const s of g.s || []) if (s.t) parts.push(s.t);
    }
  }
  return parts.join(" ");
}

const STOP = new Set([
  "a","an","the","to","of","in","on","at","for","with","by","from","as","is","are","was","were","be","been","being",
  "or","and","s","o","t","someone","something","somewhere","kind","do","make","get","have","has","one","it","its",
  "that","this","not","no","into","up","out","off","over","about","very","so","more","most","used","etc","like",
  "will","would","can","could","should","did","does","also","act","action","state","person","thing","place","way","manner"
]);
function stems(s) {
  return new Set(
    String(s || "")
      .toLowerCase()
      .replace(/\([^)]*\)/g, " ")
      .replace(/[^a-z\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !STOP.has(w))
      .map((w) => w.replace(/(ing|ed|es|s)$/, ""))
  );
}

let cardsFixed = 0;
let cardMapsFixed = 0;

// Step 1: Apply curated word-card fixes (prioritizing Wolff definitions)
for (let i = 0; i < vocab.length; i++) {
  const item = vocab[i];
  const rank = item[0];
  const fix = CARD_CONFLICT_FIXES[rank];
  if (fix) {
    if (fix.en && item[4] !== fix.en) {
      item[4] = fix.en;
      cardsFixed++;
    }
    if (fix.tl && item[5] !== fix.tl) {
      item[5] = fix.tl;
    }
    if (fix.preferHw && exactHwIndex.has(fix.preferHw)) {
      const targetIdx = exactHwIndex.get(fix.preferHw);
      if (dict.cardMap[String(i)] !== targetIdx) {
        dict.cardMap[String(i)] = targetIdx;
        cardMapsFixed++;
      }
    }
  }
  if (CARDMAP_EXACT_HW[rank] && exactHwIndex.has(CARDMAP_EXACT_HW[rank])) {
    const targetIdx = exactHwIndex.get(CARDMAP_EXACT_HW[rank]);
    if (dict.cardMap[String(i)] !== targetIdx) {
      dict.cardMap[String(i)] = targetIdx;
      cardMapsFixed++;
    }
  }
}

// Step 2: Automatic homograph/root repair for any remaining broken dict.cardMap links
// (when mapped entry has ZERO English stem overlap with the card, yet another Wolff entry for the same word/root HAS overlap)
for (let i = 0; i < vocab.length; i++) {
  const item = vocab[i];
  const [rank, word, , , enDef, , , , , , morph] = item;
  if (CARDMAP_EXACT_HW[rank] || (CARD_CONFLICT_FIXES[rank] && CARD_CONFLICT_FIXES[rank].preferHw)) continue;

  const rootWord = Array.isArray(morph) && morph[0] ? morph[0] : "";
  const eIdx = dict.cardMap[String(i)];
  const entry = dict.entries[eIdx];
  if (!entry || entry.sup) continue;

  const cStems = stems(enDef);
  const wStems = stems(getWolffText(entry));
  if (!cStems.size || !wStems.size) continue;

  let ov = 0;
  for (const st of cStems) if (wStems.has(st)) ov++;
  if (ov > 0) continue;

  const wFold = fold(word);
  const candKeys = new Set([wFold]);
  if (rootWord) candKeys.add(fold(rootWord));
  if (wFold.endsWith("ng") && wFold.length >= 4) {
    candKeys.add(wFold.slice(0, -2));
    candKeys.add(wFold.slice(0, -1));
  }
  if (wFold.endsWith("y") && wFold.length >= 3) candKeys.add(wFold.slice(0, -1));

  let bestIdx = -1;
  let bestScore = 0;
  for (const ck of candKeys) {
    for (const { idx, e: he } of hwMap.get(ck) || []) {
      if (he.id === entry.id || he.sup) continue;
      const hs = stems(getWolffText(he));
      let hov = 0;
      for (const st of cStems) if (hs.has(st)) hov++;
      if (hov > 0) {
        const sc = hov * 10 + (he.xr ? 0 : 4);
        if (sc > bestScore) {
          bestScore = sc;
          bestIdx = idx;
        }
      }
    }
  }

  if (bestIdx !== -1 && bestIdx !== eIdx) {
    dict.cardMap[String(i)] = bestIdx;
    cardMapsFixed++;
  }
}

console.log({ cardsFixed, cardMapsFixed });

// Write updated VOCAB_GZ_B64 back to public/index.html
const newVocabGz = zlib.gzipSync(Buffer.from(JSON.stringify(vocab), "utf8"), { level: 9 }).toString("base64");
const newHtml = html.replace(/(const\s+VOCAB_GZ_B64\s*=\s*")[^"]+(")/, `$1${newVocabGz}$2`);
fs.writeFileSync(HTML_PATH, newHtml, "utf8");

// Write updated cardMap back to public/wolff-dict.bin
const newDictGz = zlib.gzipSync(Buffer.from(JSON.stringify(dict), "utf8"), { level: 9 });
fs.writeFileSync(DICT_PATH, newDictGz);
console.log("Updated public/index.html VOCAB_GZ_B64 and public/wolff-dict.bin cardMap successfully.");
