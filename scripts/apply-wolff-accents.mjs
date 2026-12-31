#!/usr/bin/env node
/**
 * Applies authentic John U. Wolff (1972) Cebuano accent markings across EVERY Cebuano word
 * throughout SugboLingo:
 *   1. All 5,000 word cards + all 10,434 sample sentences in public/index.html (VOCAB_GZ_B64)
 *   2. All 50 Grammar Units in public/grammar-data.js (dialogues, patterns, choices, Cebuano quotes)
 *   3. All Cultural Discovery phrases in public/archipelago-data.js
 *   4. Hardcoded Cebuano UI strings in public/index.html
 *   5. Normalizes generated supplemental Wolff entries & builds public/wolff-dict.gz (22,160 entries + 5,000-card map)
 */
import fs from 'fs';
import zlib from 'zlib';

const WOLFF_PARSED_PATH = 'scripts/data/wolff-parsed.json';
const WOLFF_WF_PATH = 'scripts/data/wolff-wordforms.json';
const GEN_ENTRIES_PATH = 'scripts/data/wolff-generated-entries.json';
const AUDIT_PATH = 'scripts/data/vocab-wolff-audit.json';

const INDEX_HTML_PATH = 'public/index.html';
const GRAMMAR_JS_PATH = 'public/grammar-data.js';
const ARCHIPELAGO_JS_PATH = 'public/archipelago-data.js';
const OUT_DICT_GZ = 'public/wolff-dict.gz';

const VOWEL_RE = /[aeiouAEIOU]/;
// Pure John U. Wolff (1972) Cebuano diacritics ONLY: acute (long penult/contracted) + grave (glottal stop).
// ZERO Tagalog circumflexes (âêîôû), ZERO loanword carons (ǎěǐǒǔ), ZERO stacked macrons.
const ACCENT_MAP = {
  a: { acute: 'á', grave: 'à' },
  e: { acute: 'é', grave: 'è' },
  i: { acute: 'í', grave: 'ì' },
  o: { acute: 'ó', grave: 'ò' },
  u: { acute: 'ú', grave: 'ù' },
  A: { acute: 'Á', grave: 'À' },
  E: { acute: 'É', grave: 'È' },
  I: { acute: 'Í', grave: 'Ì' },
  O: { acute: 'Ó', grave: 'Ò' },
  U: { acute: 'Ú', grave: 'Ù' },
};

function stripDiacritics(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function foldWolff(str) {
  return stripDiacritics(str)
    .toLowerCase()
    .replace(/o/g, 'u')
    .replace(/e/g, 'i')
    .replace(/[₀₁₂₃₄₅₆₇₈₉†*’'`]/g, '')
    .trim();
}

function classifyDiacritic(ch, nextCh = '') {
  const nfd = (ch + (nextCh && /[\u0300-\u036f]/.test(nextCh) ? nextCh : '')).normalize('NFD');
  const marks = nfd.slice(1);
  if (!marks) return null;
  // Normalize Wolff combining macron+acute (e.g. mahū́g -> mahúg) to single NFC acute
  if (marks.includes('\u0304') && marks.includes('\u0301')) return 'acute';
  if (marks.includes('\u0301')) return 'acute';
  if (marks.includes('\u0300')) return 'grave';
  // Normalize any stray circumflex OCR artifact (e.g. makasâ -> makasà) to pure Wolff grave
  if (marks.includes('\u0302')) return 'grave';
  // Strip Wolff loanword carons (ǎ ě ǐ ǒ ǔ)
  if (marks.includes('\u030c')) return null;
  return null;
}

function extractVowelMarks(wolffWord) {
  const marks = [];
  const chars = Array.from(wolffWord.normalize('NFC'));
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const base = stripDiacritics(ch);
    if (base.length === 1 && VOWEL_RE.test(base)) {
      const next = chars[i + 1] || '';
      const kind = classifyDiacritic(ch, next);
      marks.push(kind);
      if (next && /[\u0300-\u036f]/.test(next)) i++;
    }
  }
  return marks;
}

function applyVowelMarks(origWord, marks) {
  const cleanOrig = stripDiacritics(origWord);
  const vowelIndices = [];
  const chars = Array.from(cleanOrig);
  for (let i = 0; i < chars.length; i++) {
    if (VOWEL_RE.test(chars[i])) vowelIndices.push(i);
  }
  if (vowelIndices.length === 0 || marks.length === 0) return cleanOrig;

  // Align from the right if syllable counts differ by 1 (e.g. Ciy vs Cy: estudyante vs istudiyanti)
  if (vowelIndices.length === marks.length) {
    for (let k = 0; k < vowelIndices.length; k++) {
      const m = marks[k];
      if (m && ACCENT_MAP[chars[vowelIndices[k]]]?.[m]) {
        chars[vowelIndices[k]] = ACCENT_MAP[chars[vowelIndices[k]]][m];
      }
    }
  } else {
    // Align from the right for final/penult accents (since Wolff diacritics are almost always on final/penult)
    const diff = vowelIndices.length - marks.length;
    for (let k = marks.length - 1; k >= 0; k--) {
      const m = marks[k];
      const oi = k + diff;
      if (m && oi >= 0 && oi < vowelIndices.length && ACCENT_MAP[chars[vowelIndices[oi]]]?.[m]) {
        chars[vowelIndices[oi]] = ACCENT_MAP[chars[vowelIndices[oi]]][m];
      }
    }
  }
  return chars.join('').normalize('NFC');
}

function loadResources() {
  const wolffEntries = JSON.parse(fs.readFileSync(WOLFF_PARSED_PATH, 'utf8'));
  const wordforms = JSON.parse(fs.readFileSync(WOLFF_WF_PATH, 'utf8'));
  const genEntries = JSON.parse(fs.readFileSync(GEN_ENTRIES_PATH, 'utf8'));
  const audit = JSON.parse(fs.readFileSync(AUDIT_PATH, 'utf8'));

  // Build root shift-rule metadata from Wolff entries
  // shiftRightDurative: roots with [A2S] / (→) on nag- (like káun -> nagkaun)
  // shiftLeftPa: roots with pa-(←) (like lakat -> palákat)
  const shiftRightDurative = new Set();
  const shiftLeftPa = new Set();
  const headwordCanonical = new Map(); // folded -> primary accented headword

  for (const e of wolffEntries) {
    if (e.xr) continue;
    const baseHw = e.hw.split(/[,;]/)[0].replace(/[₀₁₂₃₄₅₆₇₈₉†*]/g, '').trim();
    const fk = foldWolff(baseHw);
    if (fk && !headwordCanonical.has(fk) && !baseHw.includes(' ')) {
      headwordCanonical.set(fk, baseHw.toLowerCase());
    }
    if (e.sec) {
      for (const sec of e.sec) {
        if (sec.h && /\bpa-\(←\)|pa-,\s*pa-\(←\)/.test(sec.h)) shiftLeftPa.add(fk);
        for (const g of sec.g) {
          if (g.i && /A1*23*S/.test(g.i)) shiftRightDurative.add(fk);
          for (const s of g.s) {
            if (s.i && /A1*23*S/.test(s.i)) shiftRightDurative.add(fk);
          }
        }
      }
    }
  }

  return { wolffEntries, wordforms, genEntries, audit, shiftRightDurative, shiftLeftPa, headwordCanonical };
}

// High-precision context-aware homograph resolver for Cebuano's key Wolff (1972) minimal pairs
function resolveHomograph(folded, origLower, ctx) {
  const prev = (ctx.prev || '').toLowerCase();
  const next = (ctx.next || '').toLowerCase();
  const rawEn = (ctx.en || '').toLowerCase();
  const isCardHead = !!ctx.isCardHead;
  // On card headwords, ignore parenthetical contrast notes (e.g., "distinct from 'basà' = wet")
  const en = isCardHead ? rawEn.replace(/\([^)]*\)/g, ' ') : rawEn;

  switch (folded) {
    // --- Core pronouns, particles & negators ---
    case 'aku': {
      // aku (I, subject) vs ákù (my/mine, possessive)
      if (isCardHead) return /\b(mine|my|possess)\b/.test(en) && !/\b(i\b|me\b)/.test(en) ? 'ákù' : 'aku';
      if (/^(ang|sa|ni|para|alang|kang|siya|kini|kana|kadto|mao|kadtong|kining|kanang|dili|wala)$/.test(prev) && !/^(ang|sa|si)$/.test(next)) {
        if (prev === 'sa' || prev === 'alang' || prev === 'para' || prev === 'ang') return 'ákù';
      }
      if (/\bmine\b/.test(en) && /^(ang|sa)$/.test(prev)) return 'ákù';
      return 'aku';
    }
    case 'kita': {
      // kita (we inclusive) vs kítà (see / visible / earnings / income)
      if (isCardHead) return /\b(see|seen|visible|find|meet|earn|income|profit|vision)\b/.test(en) ? 'kítà' : 'kita';
      if (/^(og|ug|sa|ang|iyang|akong|imong|among|atong|ilang|dako|dakong|gamay|walay|may|adunay|nag|mag|pag)$/.test(prev)) return 'kítà';
      if (!prev && next === 'ang' && /\b(see|seen|visible|view)\b/.test(en)) return 'kítà';
      if (/\b(income|earn|profit|salary|revenue|saw|seen|visible)\b/.test(en) && (!prev || /^(ang|sa|og|ug|walay)$/.test(prev))) return 'kítà';
      return 'kita';
    }
    case 'nakigkita':
    case 'makigkita':
    case 'pakigkita':
    case 'gikita':
    case 'nagkita':
    case 'magkita':
    case 'nakita':
    case 'makita':
    case 'ikita': {
      return folded.slice(0, -4) + 'kítà';
    }
    case 'siya': {
      // siya (he/she) vs síya (chair)
      if (isCardHead) return /\bchair\b/.test(en) ? 'síya' : 'siya';
      if (/\bchair\b/.test(en) && /^(sa|ang|og|ug|usa|kining|kanang|mga)$/.test(prev)) return 'síya';
      return 'siya';
    }
    case 'tika': {
      // tika (ta + ikaw contraction) vs tíka (sticky) vs tíkà (cough)
      if (/\bsticky\b/.test(en)) return 'tíka';
      if (/\bcough\b/.test(en)) return 'tíkà';
      return 'tika';
    }
    case 'usa': {
      // usa (one) vs úsà (first / for a moment / before / deer)
      if (isCardHead) return /\b(first|moment|before|deer|wait)\b/.test(en) && !/\bone\b/.test(en) ? 'úsà' : 'usa';
      if (next === 'ka') return 'usa';
      if (/^(lingkod|lingkud|kaon|kaun|inom|inum|hulat|huwat|pahuway|tan-aw|paminaw|hunong|undang|pa|lang|ra|ko|ku|ta|mi|mo|mu|siya|sila|kami|kita|kamo|ayaw|palihog|palihug|puyo|puyu|largo)$/.test(prev)) return 'úsà';
      if (/^(ta|ko|ku|mi|mo|mu|ka|siya|sila|ba|man|bay|day|dong|noy|inday|manang|manong)$/.test(next)) return 'úsà';
      if (/\b(first|for a moment|for a while|before|deer)\b/.test(en) && next !== 'ka' && !/\b(one|a single|1)\b/.test(en)) return 'úsà';
      return 'usa';
    }
    case 'wala': {
      // walà (none / not / lost) vs wala (left side/direction — final stress, no glottal per Wolff)
      if (isCardHead) return /\bleft\b/.test(en) && !/\b(no|not|none|without|nothing|did not|didn't)\b/.test(en) ? 'wala' : 'walà';
      if (/^(sa|ang|to|liko|liso|kamot|kilid|bahin|dapit|banda|iyang|akong|imong|atong|among|ilang|nga)$/.test(prev) && /\bleft\b/.test(en)) return 'wala';
      if (/^(nga)$/.test(next) && /\bleft\b/.test(en)) return 'wala';
      return 'walà';
    }
    case 'usay': return 'usay';
    case 'mawa': return 'mawà';
    case 'nawa': return 'nawà';
    case 'pagkawa': return 'pagkawà';
    case 'taliwa': return 'taliwà';
    case 'kundili': return 'kundílì';
    case 'bag': {
      // Wolff bág (noun: bag/pocketbook) vs bag (ba + ug particle contraction)
      if (isCardHead) return 'bág';
      if (/\b(bags?|pocketbooks?|backpacks?|handbags?|sacks?|pouch|luggage)\b/.test(en)
        || /^(ang|sa|og|ug|mga|akong|imong|iyang|among|atong|ilang|usa|bag-ong|dakong|gamayng|kining|kanang|kadtong)$/.test(prev)) {
        return 'bág';
      }
      return 'bag';
    }
    case 'king': {
      // Wolff kíng (noun: king / playing card) vs king (kini nga contraction)
      if (isCardHead) return 'kíng';
      if (/\b(kings?|cards?|chess|royal|monarch|game|play)\b/.test(en) || /^(ang|sa|og|ug|mga|siyang|usa)$/.test(prev)) return 'kíng';
      return 'king';
    }

    // --- Pure Wolff acute/grave minimal pairs (NO circumflexes, NO false final acutes!) ---
    case 'basa': {
      // bása (read — penultimate stress, no glottal) vs basà (wet — final stress + glottal stop)
      if (isCardHead) return /\b(wet|damp|moist|soak)\b/.test(en) ? 'basà' : 'bása';
      if (/^(ang|kaayo|kaayu|na|pa|man|gyud|jud|pero|piru|ug)$/.test(next) && /\b(wet|damp|moist|rain|soak|drenched)\b/.test(en)) return 'basà';
      if (/\b(get wet|got wet|is wet|are wet|was wet|were wet|wet|damp|moist|soak|drenched)\b/.test(en) && !/\b(read|reading)\b/.test(en)) return 'basà';
      return 'bása';
    }
    case 'nagbasa':
    case 'magbasa':
    case 'mubasa':
    case 'mibasa':
    case 'nibasa':
    case 'pagbasa':
    case 'gibasa':
    case 'mabasa':
    case 'nabasa':
    case 'nakabasa':
    case 'makabasa':
    case 'pagkabasa': {
      const pre = folded.slice(0, -4);
      if (/\b(get wet|got wet|will wet|wetting|damp|soak|drenched|wouldn't get wet|won't get wet)\b/.test(en)) return pre + 'basà';
      if (/\b(wet|rain)\b/.test(en) && !/\b(read|reading|writ)\b/.test(en)) return pre + 'basà';
      return pre + 'bása';
    }
    case 'butu': {
      // butu (explode / burst / pop — final stress unmarked in Wolff) vs bútu (vote — penult acute)
      if (/\b(explod|burst|pop|bang|firecracker|blast|tire|balloon)\b/.test(en)) return 'butu';
      if (/\b(vote|ballot|election)\b/.test(en)) return 'bútu';
      return 'butu';
    }
    case 'tuu': {
      // túu (believe / heed) vs tuu (right side/direction — final stress unmarked in Wolff)
      if (isCardHead) return /\bright\b/.test(en) && !/\b(believ|faith|obey|trust|heed)\b/.test(en) ? 'tuu' : 'túu';
      if (/\bright\b/.test(en) && /^(sa|ang|liko|liso|kamot|kilid|dapit|bahin|iyang|akong|imong|atong|among|ilang)$/.test(prev)) return 'tuu';
      if (/\bright\b/.test(en) && /^(nga)$/.test(next)) return 'tuu';
      return 'túu';
    }
    case 'punu': {
      // punù (full / filled / add to) vs púnù (tree trunk / chief / leader) vs púnu (phonograph)
      if (isCardHead) return /\b(trunk|tree|stem|chief|leader|head|president|officer)\b/.test(en) && !/\b(full|filled)\b/.test(en) ? 'púnù' : 'punù';
      if (/\b(trunk|tree|stem|chief|leader|head|president|officer)\b/.test(en) && !/\b(full|filled)\b/.test(en)) return 'púnù';
      return 'punù';
    }
    case 'pisu': {
      // pisù (chick — final stress + glottal) vs písu (peso currency — penult acute, no glottal)
      if (isCardHead) return /\b(peso|currency|centavo|coin)\b/.test(en) && !/\b(chick|chicken)\b/.test(en) ? 'písu' : 'pisù';
      if (/\b(peso|currency|centavo|coin|cost|price|buy|candy|kendi)\b/.test(en) && !/\b(chick|chicken|hen|bird)\b/.test(en)) return 'písu';
      if (/^(ka|tag|singko|diyes|bente|baynte|gatos)$/.test(prev) && !/\b(chick|chicken)\b/.test(en)) return 'písu';
      return 'pisù';
    }
    case 'sala': {
      // sála (living room / parlor / strain / filter) vs salà (sin / fault)
      if (isCardHead) return /\b(living room|lounge|parlor|strain|filter|sieve)\b/.test(en) ? 'sála' : 'salà';
      if (/\b(living room|lounge|parlor|sitting room|strain|filter|sieve)\b/.test(en)) return 'sála';
      if (/^(sa|ang|ilang|among|atong|akong|imong|iyang)$/.test(prev) && /\b(sofa|couch|visitor|guest|light|lamp|bright|box|chair|clean|sweep|floor|tv)\b/.test(en) && !/\b(sin|fault|guilt|forgive|mistake)\b/.test(en)) return 'sála';
      return 'salà';
    }
    case 'tuna': {
      // túna (tuna fish) vs túnà (wallow in mud / thumbmark)
      if (/\b(wallow|mud|carabao|buffalo|thumbmark)\b/.test(en)) return 'túnà';
      return 'túna';
    }
    case 'tuki': {
      // tuki (whale shark) vs tukì (investigate / examine)
      if (/\b(whale shark|shark)\b/.test(en)) return 'tuki';
      return 'tukì';
    }
    case 'bahu': {
      // bahù (foul smell / odor) vs báhu (bass / no wonder)
      if (/\b(bass|no wonder)\b/.test(en)) return 'báhu';
      return 'bahù';
    }
    case 'habul': {
      // habul (blanket / weave with loom) vs hábul (dull / blunt)
      if (/\b(dull|blunt|knife|blade|scissors|bolo)\b/.test(en)) return 'hábul';
      return 'habul';
    }
    case 'muhabul':
    case 'mihabul':
    case 'nihabul':
    case 'naghabul':
    case 'maghabul':
    case 'gihabul':
    case 'hinabul':
    case 'paghabul':
    case 'pagkahabul': {
      const pre = folded.slice(0, -5);
      if (/\b(dull|blunt|knife|blade)\b/.test(en)) return pre + 'hábul';
      return pre + 'habul';
    }
    case 'hilu': {
      // hilu (poison) vs hílu (thread) vs hilú (hello)
      if (/\b(thread|spool|sew|needle|yarn|cotton|string)\b/.test(en)) return 'hílu';
      if (/\bhello\b/.test(en)) return 'hilú';
      return 'hilu';
    }
    case 'pulu': {
      // pulù (island) vs púlu (polo shirt / handle) vs púlù (ten)
      if (/\b(polo|shirt|handle|blade|knife|pistol)\b/.test(en)) return 'púlu';
      if (/\bten\b/.test(en) && !/\bisland\b/.test(en)) return 'púlù';
      return 'pulù';
    }
    case 'tunu': {
      // tunù (coconut milk) vs túnu (tune / tone / pitch)
      if (/\b(tune|tone|pitch|melody|music|song|voice|accent|intonation)\b/.test(en)) return 'túnu';
      return 'tunù';
    }
    case 'tuyu': {
      // túyu (soy sauce) vs túyù (purpose / intention)
      if (/\b(soy sauce|dipping|sawsawan|adobo|calamansi|vinegar|salty)\b/.test(en)) return 'túyu';
      return 'túyù';
    }
    case 'nana': {
      // nána (aunt / auntie / older woman) vs nánà (pus)
      if (/\b(pus|wound|infect|boil|sore|abscess)\b/.test(en)) return 'nánà';
      return 'nána';
    }
    case 'pusu': {
      // púsù (hanging rice / heart / banana blossom) vs púsu (artesian well / water pump)
      if (/\b(well|pump|artesian|faucet|fetch water)\b/.test(en) && !/\b(heart|hanging rice|banana|blossom|corn)\b/.test(en)) return 'púsu';
      return 'púsù';
    }
    case 'tubu': {
      // túbù (grow / profit / interest) vs túbu (pipe / tube) vs tubu (sugarcane)
      if (/\b(pipes?|tubes?|plumb\w*|drains?)\b/.test(en)) return 'túbu';
      if (/\b(sugar ?cane|cane)\b/.test(en)) return 'tubu';
      return 'túbù';
    }
    case 'laban': {
      // lában (defend / take sides) vs laban (greater in number / most)
      if (/\b(most|greater|majority|exceed)\b/.test(en) && !/\b(side|defend|fight|protect|support|against)\b/.test(en)) return 'laban';
      return 'lában';
    }
    case 'labay': {
      // labay (pass by) vs lábay (throw away)
      if (isCardHead) return /\b(throw|thrown|threw|toss|tossed|discard|discarded)\b/.test(en) && !/\b(pass by|go past)\b/.test(en) ? 'lábay' : 'labay';
      if (/\b(throw|thrown|threw|toss|tossed|discard|discarded|trash|garbage|bin|waste|dump)\b/.test(en)) return 'lábay';
      return 'labay';
    }
    case 'mulabay':
    case 'milabay':
    case 'nilabay':
    case 'naglabay':
    case 'maglabay':
    case 'gilabay':
    case 'ilabay':
    case 'paglabay': {
      const pre = folded.slice(0, -5);
      if (/\b(throw|thrown|threw|toss|tossed|discard|discarded|trash|garbage|bin|waste|dump)\b/.test(en)) return pre + 'lábay';
      return pre + 'labay';
    }
    case 'buung':
    case 'mabuung':
    case 'nabuung':
    case 'gibuung': {
      const pre = folded.slice(0, -5);
      if (/\bsuicide\b/.test(en)) return pre + 'buung';
      return pre + 'búung';
    }
    case 'lubug': {
      // lúbug (murky / muddy / cloudy) vs lubug (sit slumped / sun setting)
      if (/\b(slump|rump|sunset)\b/.test(en) && !/\b(murky|muddy|cloudy|turbid|water|river|stream)\b/.test(en)) return 'lubug';
      return 'lúbug';
    }
    case 'luib':
    case 'magluib':
    case 'nagluib':
    case 'pagluib':
    case 'miluib':
    case 'muluib': {
      const pre = folded.slice(0, -4);
      if (/\b(burnt|crust)\b/.test(en)) return pre + 'luib';
      return pre + 'lúib';
    }
    case 'bangun':
    case 'mubangun':
    case 'mibangun':
    case 'nibangun':
    case 'pagbangun': {
      const pre = folded.slice(0, -6);
      if (/\b(beam|joist|yam|ubi)\b/.test(en)) return pre + 'bangun';
      return pre + 'bángun';
    }
    case 'tampi': {
      if (/\b(tuck|fold)\b/.test(en)) return 'tampì';
      return 'tampi';
    }
    case 'palu': {
      if (/\bmast\b/.test(en)) return 'pálu';
      if (/\bdisappoint\b/.test(en)) return 'palu';
      return 'palù';
    }
    case 'lambu':
    case 'mulambu':
    case 'milambu':
    case 'nilambu':
    case 'naglambu':
    case 'maglambu':
    case 'paglambu': {
      const pre = folded.slice(0, -5);
      if (/\b(cord|string|fishing line)\b/.test(en)) return pre + 'lambu';
      return pre + 'lambù';
    }
    case 'paku': {
      if (/\b(fern|salad|plaster)\b/.test(en)) return 'paku';
      return 'pakù';
    }
    case 'laya': {
      if (/\b(wither|dried|wilted)\b/.test(en)) return 'láyà';
      if (/\bfreshwater fish\b/.test(en)) return 'layà';
      return 'láya';
    }
    case 'luna': {
      if (/\b(lot|land|vacant|site|property|plot)\b/.test(en)) return 'lunà';
      return 'lúna';
    }
    case 'kunu': {
      // kunu (hearsay particle) vs kúnu (rice mill)
      if (/\b(rice mill|mill|milled|milling|warehouse)\b/.test(en)) return 'kúnu';
      return 'kunu';
    }
    case 'una': {
      if (/\b(salted fish|ooz)\b/.test(en)) return 'unà';
      return 'úna';
    }
    case 'saku': {
      if (/\b(busy|hectic|occupied|buttock)\b/.test(en)) return 'sakù';
      return 'sáku';
    }
    case 'abaga': {
      if (/\bsweet potato\b/.test(en)) return 'abaga';
      return 'abága';
    }
    case 'puli':
    case 'magpuli':
    case 'nagpuli':
    case 'mupuli':
    case 'mipuli':
    case 'nipuli': {
      const pre = folded.slice(0, -4);
      if (/\b(husk|coconut)\b/.test(en)) return pre + 'puli';
      return pre + 'púli';
    }
    case 'tina': {
      if (/\b(rot|rice plant)\b/.test(en)) return 'tinà';
      return 'tínà';
    }
    case 'sahi': {
      if (/\b(similar|same as)\b/.test(en)) return 'sáhì';
      return 'sahì';
    }
    case 'kaka': {
      if (/\b(stammer|stutter|tobacco|tar)\b/.test(en)) return 'kàkà';
      return 'kakà';
    }
    case 'tata': {
      if (/\b(worn out|bruis|empty a container|pour out)\b/.test(en)) return 'tàtà';
      return 'táta';
    }
    case 'titi': {
      if (/\b(breast|milk|nurse|suck)\b/.test(en)) return 'títi';
      if (/\b(drain|last drop)\b/.test(en)) return 'tìtì';
      return 'títì';
    }
    case 'patad': {
      if (/\b(scatter|pair off|matched)\b/.test(en)) return 'pátad';
      return 'patad';
    }
    case 'agay':
    case 'muagay':
    case 'miagay':
    case 'niagay': {
      const pre = folded.slice(0, -4);
      if (!pre && /\b(ouch|ow|pain|hurt)\b/.test(en) && !/\b(flow|faucet|water|tear|stream|drip)\b/.test(en)) return 'agay';
      return pre + 'ágay';
    }
    case 'abat': {
      if (/\b(hold on|railing|feel with)\b/.test(en)) return 'ábat';
      return 'abat';
    }
    case 'gusu': return 'gusù';
    case 'bali': {
      // bálì (broken) vs bali (reversed/ballet) vs báli (never mind / worth it)
      if (isCardHead) return 'báli';
      if (/\b(break|broken|fractur|snap)\b/.test(en) && !/\b(never mind|worth)\b/.test(en)) return 'bálì';
      if (/\b(revers|backward|flip|upside down|ballet|inside out)\b/.test(en) && !/\b(never mind|worth)\b/.test(en)) return 'bali';
      return 'báli';
    }
    case 'sulud': {
      if (/\b(comb|lice|nit|fine-toothed)\b/.test(en)) return 'súlud';
      return 'sulud';
    }
    case 'pii': {
      if (/\b(physical education|p\.e\.)\b/.test(en)) return 'píi';
      return 'pii';
    }
    case 'sibu': {
      if (/\b(exact|fit|precis|match|align)\b/.test(en)) return 'síbù';
      return 'síbu';
    }
    case 'tali': {
      if (/\b(wean|chick|fowl)\b/.test(en)) return 'tali';
      return 'tálì';
    }
    case 'laki': return 'laki';
    case 'bukal': {
      if (/\b(boil|bubbl|pot|soup|agitat)\b/.test(en)) return 'búkal';
      return 'bukal';
    }
    case 'yaya': {
      if (/\b(nanny|nursemaid|babysit|caregiver|maid|aunt)\b/.test(en)) return 'yáya';
      return 'yàyà';
    }
    case 'litu':
    case 'mulitu':
    case 'militu':
    case 'nilitu':
    case 'maglitu':
    case 'naglitu':
    case 'gilitu':
    case 'paglitu': {
      const pre = folded.slice(0, -4);
      if (/\b(crack|joint|knuckle)\b/.test(en)) return pre + 'litù';
      return pre + 'litu';
    }
    case 'latu': {
      // Wolff latù (sea grapes / edible seaweed) vs látu (lose pleasure from excess)
      if (/\b(sea ?grapes?|seaweed|caulerpa|cordova|vinegar|pearls?|harvest|edible)\b/.test(en)) return 'latù';
      return 'látu';
    }
    case 'ada': {
      // Wolff áda (fairy / enchanted forest maiden) vs ada (particle)
      if (/\b(fairy|enchanted|maiden|forest|mytholog|diwata|story|tale|protagonist)\b/.test(en)) return 'áda';
      return 'ada';
    }
    case 'marang': return 'márang';
    case 'salad': return 'sálad';
    case 'piang': return 'píang';
    case 'banyira': return 'banyira';
    case 'tunub': return 'tunub';
    case 'tuk': {
      if (/\b(stick|marker|poke)\b/.test(en)) return 'túk';
      return 'tuk';
    }
    case 'bayung': {
      if (/\b(hardwood|wood|timber|tree)\b/.test(en)) return 'báyung';
      return 'bayung';
    }
    case 'bat': {
      if (/\b(rifle|gun|butt)\b/.test(en)) return 'bát';
      return 'bat';
    }
    case 'tutal': {
      if (/\b(total|sum|add up)\b/.test(en)) return 'tútal';
      return 'tutal';
    }
    case 'pasu': {
      // pásù (burn / scald) vs pásu (walk slowly / flower pot / step / expired)
      if (/\b(burn|scald|oil|hot|blister)\b/.test(en)) return 'pásù';
      return 'pásu';
    }
    case 'pari': {
      // párì (priest) vs pári (buddy / male friend / co-godparent / kumpadre)
      if (/\b(buddy|pal|friend|kumpadre|godparent|dude|bro)\b/.test(en) && !/\bpriest\b/.test(en)) return 'pári';
      return 'párì';
    }

    // --- Wolff OCR grave-drop overrides & exact canonical forms ---
    case 'simbahan': return 'simbahan';
    case 'atiman': return 'atiman';
    case 'giatiman': return 'giatiman';
    case 'mangingisda': return 'mangingisdà';
    case 'balita': {
      if (/\bignorant\b/.test(en)) return 'balítà';
      return 'balità';
    }
    case 'duul': {
      // duul (near/close adj/prep, Wolff 36x) vs dúul (approach/come closer verb)
      if (!isCardHead && /\b(approach|come near|come close|move closer)\b/.test(en) && !/^(sa|nga|ang|kaayo)$/.test(prev)) return 'dúul';
      return 'duul';
    }
    case 'himu':
    case 'naghimu':
    case 'maghimu':
    case 'gihimu':
    case 'nahimu':
    case 'mahimu':
    case 'paghimu':
    case 'muhimu':
    case 'mihimu':
    case 'nihimu':
    case 'makahimu':
    case 'nakahimu': {
      return folded.slice(0, -4) + 'hímù';
    }
    case 'madali':
    case 'nadali':
    case 'nagdali':
    case 'magdali':
    case 'pagdali':
    case 'mudali':
    case 'midali':
    case 'nidali': {
      return folded.slice(0, -4) + 'dalì';
    }
    case 'lutu':
    case 'naglutu':
    case 'maglutu':
    case 'gilutu':
    case 'milutu':
    case 'nilutu':
    case 'mulutu':
    case 'paglutu': {
      const pre = folded.slice(0, -4);
      if (/\bmourn/.test(en)) return pre + 'lútu';
      return pre + 'lútù';
    }

    // --- Existing verified minimal pairs ---
    case 'tahung': {
      if (/\bmussels?\b/.test(en)) return 'tahung';
      return null;
    }
    case 'hapun': {
      if (isCardHead) return /\b(japan|japanese)\b/.test(en) && !/\bafternoon\b/.test(en) ? 'hapun' : 'hápun';
      if (/\b(japan|japanese)\b/.test(en) && !/\bafternoon\b/.test(en)) return 'hapun';
      return 'hápun';
    }
    case 'tulu': {
      if (isCardHead) return /\b(drop|drip|leak|trickle)\b/.test(en) ? 'túlù' : 'tulu';
      if (next === 'ka') return 'tulu';
      if (/\b(drip|drop|leak|trickle)\b/.test(en) && !/\b(three|3)\b/.test(en)) return 'túlù';
      return 'tulu';
    }
    case 'pitu': {
      if (isCardHead) return /\bwhistl/.test(en) ? 'pítu' : 'pitu';
      if (next === 'ka') return 'pitu';
      if (/\bwhistl/.test(en) && !/\b(seven|7)\b/.test(en)) return 'pítu';
      return 'pitu';
    }
    case 'lakat': {
      if (isCardHead) return /\bon foot\b/.test(en) && !/\b(walk|go|leave|depart|errand)\b/.test(en) ? 'lákat' : 'lakat';
      if (next === 'na' && /\bon foot\b/.test(en) && !prev) return 'lákat';
      return 'lakat';
    }
    case 'pakauna': return 'pakaúna';
    case 'labha': {
      if (!/\b(welt|whip|bruise|stripe)\b/.test(en)) return 'labha';
      return 'labhà';
    }
    case 'tag-usa': return 'tag-usa';
    case 'puyu': {
      if (isCardHead) return /\b(pouch|purse|sack|bag)\b/.test(en) ? 'púyù' : 'puyù';
      if (/\b(pouch|purse|sack)\b/.test(en)) return 'púyù';
      return 'puyù';
    }
    case 'bana': {
      if (isCardHead) return /\b(estimate|guess|reckon)\b/.test(en) ? 'banà' : 'bána';
      return 'bána';
    }
    case 'sakit': {
      if (isCardHead) return /\b(hardship|agony|suffer)\b/.test(en) && !/\b(pain|sick|ill|disease|ache|hurt)\b/.test(en) ? 'sákit' : 'sakit';
      return 'sakit';
    }
    case 'buhi': return 'búhì';
    case 'inum': {
      if (isCardHead) return /\b(heavy|session|booze|binge)\b/.test(en) ? 'ínum' : 'inum';
      if (/\b(drinking session|heavy drinking|spree)\b/.test(en)) return 'ínum';
      return 'inum';
    }
    case 'tulug': return 'túlug';
    case 'sulti': return 'sulti';
    case 'basahun': return 'basáhun';
    case 'basahuna': return 'basahúna';
    case 'panahun': return 'panahun';
    case 'lulu': return 'lúlu';
    case 'tiyu': return 'tiyù';
    case 'tiya': return 'tiyà';
    case 'matarung': return 'matárung';
    case 'silag': return 'sílag';
    case 'intan': return 'intan';
    case 'kabisay': return 'kabisay';
    case 'ari': {
      // ari (come/go here — Wolff ari, unaccented) vs ári₂ (= niíri)
      if (/\b(come|go here|over here|to the office)\b/.test(en) || isCardHead) return 'ari';
      return null;
    }
    case 'tunub': {
      if (/\b(step|tread|foot)\b/.test(en) || isCardHead) return 'tunub';
      return null;
    }
    case 'hubu': {
      // húbù (take off clothing) vs hubù (naked)
      if (/\b(naked|nude|bare|unclothed)\b/.test(en)) return 'hubù';
      return 'húbù';
    }
    case 'sabut': {
      // sabut (understand) vs sábut (agreement / arrangement / meeting plan)
      if (/\b(agree|agreement|arrangement|plan|meeting time|keep your agreement)\b/.test(en)) return 'sábut';
      return 'sabut';
    }
    case 'pasabut':
    case 'gipasabut':
    case 'nagpasabut':
    case 'pagpasabut':
    case 'magpasabut': {
      return folded;
    }
    case 'katung': return 'katung';
    case 'gisang': return 'gisang';
    case 'makapangus': return 'makapángus';
    // --- Semantic homograph & linker-collision guards (Wolff 1972) ---
    case 'labing': {
      // labi ('more/most') + -ng = labing (unmarked); lábing = 'sweetheart/darling'
      if (/\b(sweetheart|darling|beloved|loving)\b/.test(en)) return 'lábing';
      return 'labing';
    }
    case 'pulang': {
      // pula ('red') + -ng = pulang (unmarked); púlang = baby bouncing / die of cold
      if (/\b(bounce|jump|cold)\b/.test(en) && !/\bred\b/.test(en)) return 'púlang';
      return 'pulang';
    }
    case 'niadtu': return 'niadtu';     // closed penult -dt- (unmarked in Wolff)
    case 'niana': return 'niánà';       // final glottal stop in Wolff
    case 'lagi': return 'lagi';         // unmarked in Wolff (no final glottal)
    case 'ninyu': return 'ninyu';       // closed penult -ny- (unmarked in Wolff)
    case 'inyu': return 'inyu';         // closed penult -ny- (unmarked in Wolff)
    case 'inyung': return 'inyung';     // closed penult -ny- (unmarked in Wolff)
    case 'kaninyu': return 'kaninyu';   // closed penult -ny- (unmarked in Wolff)
    case 'habul': {
      // hábul (blanket/sheet, dull) vs habul (weave)
      if (/\b(weave|loom|woven|abaca|sinamay|cloth)\b/.test(en) && !/\b(blanket|sheet)\b/.test(en)) return 'habul';
      return 'hábul';
    }
    case 'halin': {
      // hálin (sales/sell) vs halin (move away permanently / pass away)
      if (/\b(sales|revenue|sell|sold|store|business|vendor|quota)\b/.test(en)) return 'hálin';
      return 'halin';
    }
    case 'amu': {
      // ámù (ours excl.) vs ámu (boss/master/owner) vs amù (monkey)
      if (/\b(boss|master|employer|owner|management)\b/.test(en)) return 'ámu';
      if (/\b(monkey|ape)\b/.test(en)) return 'amù';
      return 'ámù';
    }
    case 'bangku': {
      // bangkù (bench/stool) vs bangku (bank)
      if (/\b(bench|stool)\b/.test(en) && !/\bbank\b/.test(en)) return 'bangkù';
      return 'bangku';
    }
    case 'baga': {
      // bágà (lungs) vs bága (embers) vs bagà (thick/dense)
      if (/\blungs?\b/.test(en)) return 'bágà';
      if (/\b(ember|embers|charcoal)\b/.test(en)) return 'bága';
      return 'bagà';
    }
    case 'laya': {
      // láyà (dried/withered) vs láya (cast net)
      if (/\b(dry|dried|wither|withered|leaf|leaves)\b/.test(en)) return 'láyà';
      return 'láya';
    }
    case 'bati': {
      // batì (ugly/bad/inferior) vs bátì (feel/sense)
      if (/\b(ugly|bad|inferior|unwell|unpleasant)\b/.test(en) && !/\b(feel|sense|hear)\b/.test(en)) return 'batì';
      return 'bátì';
    }
    case 'hapit': {
      // hapit (drop by / stop by) vs hápit (almost / nearly)
      if (/\b(drop by|stop by|stop in|visit briefly)\b/.test(en) && !/\b(almost|nearly|about to)\b/.test(en)) return 'hapit';
      return 'hápit';
    }
    case 'tabi': {
      // tábì (excuse me) vs tabì (gossip/chat)
      if (/\b(excuse me|passing by)\b/.test(en)) return 'tábì';
      return 'tabì';
    }
    case 'gasang': {
      // gásang (coral) vs gasang (salt film on skin)
      if (/\b(coral|reef)\b/.test(en)) return 'gásang';
      return 'gasang';
    }
    case 'batung': {
      // bátung (string beans) vs batung (stone + -ng / net trap)
      if (/\b(string bean|yardlong|sitaw|saut[eé])\b/.test(en)) return 'bátung';
      return 'batung';
    }
    case 'tuku': {
      // tukù (tokay gecko) vs tuku (prop stick/post)
      if (/\b(gecko|lizard)\b/.test(en)) return 'tukù';
      return 'tuku';
    }
    case 'gangis': {
      // gangis (cicada) vs gángis (political boss/toughest)
      if (/\b(boss|toughest)\b/.test(en)) return 'gángis';
      return 'gangis';
    }
    case 'kuput': {
      // kuput (hold on/grip) vs kúput (intense activity)
      if (/\b(hold|grip|grasp|handrail)\b/.test(en)) return 'kuput';
      return 'kupot';
    }
    case 'pila': {
      // píla (queue/line) vs pila (how many/much)
      if (/\b(queue|in line|line up)\b/.test(en) && !/\bhow (?:many|much)\b/.test(en)) return 'píla';
      return 'pila';
    }
    case 'balun': {
      // balun (balloon) vs bálun (allowance/packed lunch)
      if (/\bballoon\b/.test(en)) return 'balun';
      return 'bálun';
    }
    case 'lisu': {
      // lísù (turn/rotate) vs lísu (seed/bean)
      if (/\b(turn|rotate|corner)\b/.test(en) && !/\b(seed|bean|plant)\b/.test(en)) return 'lísù';
      return 'lísu';
    }
    case 'kuta': {
      // kúta (quota) vs kútà (fortress/fort)
      if (/\bquota\b/.test(en)) return 'kúta';
      return 'kútà';
    }
    case 'padung': return 'padung';
    case 'iskur': return 'iskur';
    case 'dulyar': return 'dulyar';
    case 'minay': return 'minay';
    // Deep Audit v5 Wolff homograph disambiguations (19 roots + punuan)
    case 'biya': return 'bíyà';
    case 'tagak': return /\b(abaca|strand|fiber)\b/.test(en) ? 'tagak' : 'tágak';
    case 'hagu': return /\b(disgust|ugh|yuck)\b/.test(en) ? 'hagu' : 'hágù';
    case 'tapul': return /\b(purple|violet|ube|rice|root crop|sticky)\b/.test(en) ? 'tapul' : 'tápul';
    case 'ulus': return 'ulus';
    case 'lubag': return /\b(change the topic|change topic)\b/.test(en) ? 'lubag' : 'lúbag';
    case 'palid': return /\b(sheet|page|leaf|paper|metal sheet)\b/.test(en) && !/\b(blow|wind|breeze|gust|scatter)\b/.test(en) ? 'palid' : 'pálid';
    case 'layaw': return 'láyaw';
    case 'bunut': return /\b(husk|coconut husk|shell|scrub)\b/.test(en) && !/\b(pull|uproot|pluck|draw|weed|tooth)\b/.test(en) ? 'bunut' : 'búnut';
    case 'lukun': return /\b(shrimp|prawn)\b/.test(en) && !/\b(coil|curl|roll|rope|snake)\b/.test(en) ? 'lukun' : 'lúkun';
    case 'agum': return 'águm';
    case 'apud': return /\b(astringent|tart|unripe)\b/.test(en) ? 'apud' : 'ápud';
    case 'bubu': return /\b(stupid|idiotic|dumb|foolish)\b/.test(en) && !/\b(pour|water|plant|spill|empty|bucket)\b/.test(en) ? 'búbu' : 'bùbù';
    case 'halu': {
      if (/\b(monitor lizard|lizard|reptile)\b/.test(en)) return 'halu';
      if (/\b(loose|loosely|wobbly)\b/.test(en)) return 'halù';
      return 'hálù';
    }
    case 'pasa': return /\b(binder|infant|iron|press clothes)\b/.test(en) ? 'pasa' : 'pása';
    case 'puga': return /\b(escape|flee|prison|jail|fugitive)\b/.test(en) && !/\b(squeeze|wring|juice|calamansi|lemon|coconut)\b/.test(en) ? 'púga' : 'pugà';
    case 'tala': {
      if (/\b(let's go|come on)\b/.test(en)) return 'tala';
      if (/\b(depression|dimple|dent)\b/.test(en)) return 'talà';
      return 'tálà';
    }
    case 'kuraw': return /\b(starv|famine|fence|corral)\b/.test(en) && !/\b(stir|mix|agitate|spoon|ladle|soup|porridge)\b/.test(en) ? 'kuraw' : 'kúraw';
    case 'sipit': return /\b(earwig|insect|bug)\b/.test(en) && !/\b(carry|arm|pinch|clip|clamp|tongs|clothespin)\b/.test(en) ? 'sipit' : 'sípit';
    case 'punuan': {
      if (/\b(fill|filled|add|bottle|pot|container|water|flower)\b/.test(en) && !/\b(trunk|tree|base|chief|shade|mango)\b/.test(en)) return 'punuán';
      return 'punúan';
    }
    default:
      return null;
  }
}

const PREFIXES = [
  'nakigpan', 'makigpan', 'pakigpan', 'nakigpa', 'makigpa', 'pakigpa',
  'nakig', 'makig', 'pakig', 'nagka', 'magka', 'pagka', 'nagpa', 'magpa', 'pagpa',
  'nakapang', 'makapang', 'pagpang', 'nakapan', 'makapan', 'pagpan', 'nakapam', 'makapam', 'pagpam',
  'nakapa', 'makapa', 'gipang', 'gipan', 'gipam', 'gipa', 'gika', 'gina',
  'ipang', 'ipan', 'ipam', 'ipa', 'ika',
  'nang', 'mang', 'pang', 'naka', 'maka', 'paka', 'naki', 'maki', 'paki',
  'nag', 'mag', 'pag', 'nan', 'man', 'pan', 'nam', 'mam', 'pam',
  'kina', 'pina', 'tali', 'taga', 'tig', 'tag', 'sig',
  'gi', 'mi', 'ni', 'mu', 'na', 'ma', 'ka', 'pa', 'hi', 'ig', 'i',
  'napa', 'mapa', 'papa', 'nipa', 'mipa', 'mupa',
];

const SUFFIXES = [
  'unun', 'anay', 'anan', 'han', 'hun', 'nan', 'nun', 'an', 'un', 'ay', 'ha', 'hi', 'a', 'i',
];

function createAccentuator(res) {
  const { wordforms, shiftRightDurative, shiftLeftPa, headwordCanonical } = res;

  // Lookup unambiguous single dominant form in Wolff wordforms
  function lookupWolffExact(folded) {
    const arr = wordforms[folded];
    if (!arr || !arr.length) return null;
    if (arr.length === 1) return arr[0][0];
    const total = arr.reduce((s, x) => s + x[1], 0);
    const [topForm, topCount] = arr[0];
    if (topCount / total >= 0.6) return topForm;
    if (topCount >= arr[1][1] * 1.4) return topForm;
    return topForm;
  }

  // Ortho variants for Wolff lookup (Ciy/Cy, Cuw/Cw, c/k, f/p, v/b, ch/ts, j/dy, z/s, l-vocalization)
  function lookupWolffWithOrtho(folded) {
    let hit = lookupWolffExact(folded);
    if (hit) return hit;
    if (folded.includes('-')) {
      hit = lookupWolffExact(folded.replace(/-/g, ''));
      if (hit) return hit;
    }
    const base = folded
      .replace(/ch/g, 'ts')
      .replace(/qu/g, 'k')
      .replace(/c(?=[au])/g, 'k')
      .replace(/c(?=[i])/g, 's')
      .replace(/f/g, 'p')
      .replace(/v/g, 'b')
      .replace(/j/g, 'dy')
      .replace(/z/g, 's')
      .replace(/ñ/g, 'ny')
      .replace(/ll/g, 'ly');
    const vars = [
      base,
      base.replace(/([bcdfghklmnprstwy])y([au])/g, '$1iy$2'),
      base.replace(/([bcdfghklmnprstwy])iy([au])/g, '$1y$2'),
      base.replace(/([bcdfghklmnprstwy])i([au])/g, '$1y$2'),
      base.replace(/([bcdfghklmnprstwy])w([ai])/g, '$1uw$2'),
      base.replace(/([bcdfghklmnprstwy])uw([ai])/g, '$1w$2'),
      base.replace(/([bcdfghklmnprstwy])u([ai])/g, '$1w$2'),
      base.replace(/ng([aiu])/g, 'ngg$1'),
      base.replace(/([aiu])w([aiu])/g, '$1l$2'),
      base.replace(/syun$/g, 'siyun'),
      base.replace(/siyun$/g, 'syun'),
      base.replace(/([bcdfghklmnprst])\1/g, '$1'),
    ];
    for (const v of vars) {
      if (v && v !== folded) {
        hit = lookupWolffExact(v);
        if (hit) return hit;
      }
    }
    return null;
  }

  // Check if penultimate syllable of folded word is open (ends in vowel) vs closed (followed by 2 consonants / hyphen)
  function isPenultOpen(folded) {
    const vPos = [];
    for (let i = 0; i < folded.length; i++) {
      if (/[aiu]/.test(folded[i])) vPos.push(i);
    }
    if (vPos.length < 2) return false;
    const penIdx = vPos[vPos.length - 2];
    const ultIdx = vPos[vPos.length - 1];
    const between = folded.slice(penIdx + 1, ultIdx);
    if (between.length <= 1) return true;
    if (between === 'ng') return true;
    return false;
  }

  function shiftMarksOnPenult(folded) {
    const vPos = [];
    for (let i = 0; i < folded.length; i++) {
      if (/[aiu]/.test(folded[i])) vPos.push(i);
    }
    const marks = new Array(vPos.length).fill(null);
    if (vPos.length >= 2 && isPenultOpen(folded)) {
      marks[vPos.length - 2] = 'acute';
    }
    return marks;
  }

  function stripFinalGrave(wolffForm) {
    const chars = Array.from(wolffForm.normalize('NFC'));
    for (let i = chars.length - 1; i >= 0; i--) {
      const base = stripDiacritics(chars[i]);
      if (VOWEL_RE.test(base)) {
        const kind = classifyDiacritic(chars[i]);
        if (kind === 'grave') chars[i] = base;
        break;
      }
    }
    return chars.join('');
  }

  // Raw English code-switched words embedded in Cebuano sentences that should NEVER receive Wolff diacritics
  const ENGLISH_NO_ACCENT = new Set([
    'cake', 'pizza', 'video', 'ice', 'cream', 'swimming', 'flat', 'ring', 'cutter', 'carrot',
    'joke', 'fee', 'chef', 'pancake', 'fan', 'media', 'date', 'red', 'app', 'per',
    'paper', 'lotto', 'party', 'sari-sari', 'sari-saring', 't-shirt', 'ice-cream', 'wifi',
    'email', 'online', 'mall', 'laptop', 'phone', 'coffee', 'movie', 'music', 'hotel',
    'painting', 'enchanted', 'river', 'falls', 'bay', 'lake', 'lanzones', 'visayan',
  ]);

  // Proper nouns (personal names, Philippine towns/cities/islands/landmarks/festivals) excluded from Wolff diacritic stamping
  const PROPER_NOUN_EXCLUSIONS = new Set([
    'ana', 'manila', 'jose', 'elena', 'rosa', 'rosag', 'lito', 'maria', 'pedro', 'juan',
    'tomas', 'carlos', 'ben', 'benito', 'nena', 'cruz', 'reyes', 'santos', 'garcia', 'mendoza',
    'diego', 'miguel', 'sofia', 'marco', 'mario', 'paolo', 'liza', 'sara', 'kardo', 'cardo',
    'cebu', 'bohol', 'sugbo', 'davao', 'iloilo', 'leyte', 'negros', 'mindanao', 'carcar',
    'loon', 'baguio', 'luzon', 'visayas', 'visayan', 'panay', 'samar', 'bicol', 'albay', 'boracay',
    'palawan', 'kanlaon', 'mayon', 'guihulngan', 'tagbilaran', 'bayawan', 'iligan', 'batangas',
    'mactan', 'siquijor', 'camiguin', 'dumaguete', 'ormoc', 'tacloban', 'bacolod', 'cagayan',
    'oro', 'colon', 'bogo', 'dapitan', 'mati', 'barili', 'tingko', 'sogod', 'bago',
    'ilog', 'dagohoy', 'agas', 'agas-agas', 'nalak', 'tnalak', 'kadayawan', 'madayaw',
    'candijay', 'ubay', 'talibon', 'bilar', 'dimiao', 'calape', 'sagbayan', 'hinunangan',
    'hindang', 'abuyog', 'burauen', 'palo', 'tanauan', 'carigara', 'tabango', 'tongonan',
    'victorias', 'mambukal', 'canlaon', 'sipaway', 'kabankalan', 'danjugan', 'manjuyod',
    'mabinay', 'malapascua', 'tuburan', 'catmon', 'manunggal', 'bojo', 'simala', 'argao',
    'alcoy', 'tumalog', 'pagadian', 'dipolog', 'tinago', 'cotabato', 'sebu', 'gumasa',
    'sarangani', 'venado', 'kaamulan', 'agusan', 'sohoton', 'surigao', 'britania', 'hamiguitan',
    'samal', 'panglao', 'baclayon', 'anda', 'antequera', 'alicia', 'jagna', 'maasin',
    'palompon', 'limasawa', 'biliran', 'mahagnao', 'silay', 'sipalay', 'sagay', 'bais',
    'kawasan', 'moalboal', 'oslob', 'danao', 'balamban', 'siargao', 'butuan', 'baras',
    'santa', 'general', 'zamboanga', 'bukidnon', 'marawi', 'ozamiz', 'tagum', 'digos',
    'kidapawan', 'koronadal', 'malaybalay', 'tandag', 'bislig', 'gingoog', 'valencia',
    'panabo', 'polomolok', 'baybay', 'hinoba-an', 'apo', 'pintaflores', 'masskara', 'sinulog',
    'kuyayang', 'boli', 'salvador', 'benedicto', 'remigio', 'punta', 'padre', 'burgos',
    'juanico', 'sultan', 'kudarat', 'dahican', 'cristina', 'mag-aso', 'tinuy-an', 'mantayupan',
    'loboc', 'lake', 'bay', 'falls', 'river', 'enchanted',
    'tanduay', 'tabogon', 'europa', 'kabisay', 'islam',
  ]);
  const KINSHIP_TITLES = new Set([
    'nanay', 'tatay', 'mama', 'papa', 'lola', 'lolo', 'kuya', 'ate', 'tiyo', 'tiya', 'nang', 'nong', 'iya', 'iyo',
    'ginoo', 'ginoong', 'ginang', 'maestro', 'maestra', 'doktor', 'doktora', 'pari', 'manong', 'manang', 'inday', 'dodong',
    'titi', 'nana', 'tata', 'manoy', 'ninong', 'ninang',
  ]);

  // Main word accentuator: returns Wolff-accented version of `origWord` preserving modern o/e & case
  function accentWord(origWord, ctx = {}) {
    if (!origWord || origWord.length < 2) return origWord;
    // Skip pure numbers, acronyms (ALL CAPS >= 2), or obvious non-Cebuano abbreviations
    if (/^\d+$/.test(origWord) || (/^[A-Z]{2,}$/.test(origWord) && origWord.length <= 6)) return origWord;
    // Skip URLs or emails
    if (/[/@.]/.test(origWord)) return origWord;

    const cleanOrig = stripDiacritics(origWord);
    const origLower = cleanOrig.toLowerCase();
    const isCap = /^[A-Z]/.test(cleanOrig);
    const prevLower = (ctx.prev || '').toLowerCase();
    const nextLower = (ctx.next || '').toLowerCase();

    // Capitalized proper nouns (e.g. Carcar, Guihulngan, Tabogon, Islam, Europa, Tanduay) never get Wolff diacritics
    if (isCap && PROPER_NOUN_EXCLUSIONS.has(origLower)) return cleanOrig;
    // Bantayan Island proper noun vs verb Bantáyan ("watch over / guard")
    if (isCap && origLower === 'bantayan' && (/\bbantayan\b/i.test(ctx.en || '') || /^(sa|isla|sa-isla)$/.test(prevLower)) && !/^(nako|nimo|niya|namo|nato|ninyo|nila)$/.test(nextLower)) {
      return cleanOrig;
    }

    // Never stamp Wolff diacritics on raw English code-switched words or Spanish proper-noun particle "de"
    if (!ctx.isCardHead) {
      if (ENGLISH_NO_ACCENT.has(origLower)) return cleanOrig;
      if (origLower.includes('-')) {
        const hyParts = origLower.split('-');
        if (hyParts.length === 2 && ENGLISH_NO_ACCENT.has(hyParts[1])) return cleanOrig;
      }
      if (origLower === 'de' && (/^(cagayan|rio|san|santa|santo|ciudad|puerto|monte|valle)$/.test(prevLower) || /^(oro|mindanao|manila|cebu|davao)$/.test(nextLower))) {
        return cleanOrig;
      }
      if (/^[Tt]aga-([A-Z][a-z]+)$/.test(cleanOrig)) {
        const place = cleanOrig.slice(5).toLowerCase();
        if (PROPER_NOUN_EXCLUSIONS.has(place)) return cleanOrig;
      }
      if (isCap && /^(si|ni|kang)$/.test(prevLower) && !KINSHIP_TITLES.has(origLower)) {
        return cleanOrig;
      }
    }

    const folded = foldWolff(cleanOrig);
    if (!folded || folded.length < 2) return cleanOrig;

    // 1. Homograph context resolution first
    const homo = resolveHomograph(folded, origLower, ctx);
    if (homo) {
      return applyVowelMarks(cleanOrig, extractVowelMarks(homo));
    }

    // 2. Direct Wolff wordform lookup (authentic Wolff wordforms only!)
    const exact = lookupWolffWithOrtho(folded);
    if (exact) {
      return applyVowelMarks(cleanOrig, extractVowelMarks(exact));
    }

    // 3. Hyphenated words BEFORE linker check (so pag-ubog -> pag-úbog, not pag-ubu + g!)
    if (cleanOrig.includes('-')) {
      const parts = cleanOrig.split('-');
      if (parts.length === 2 && parts[0].length >= 2 && parts[1].length >= 2) {
        const p0f = foldWolff(parts[0]);
        const p1f = foldWolff(parts[1]);
        // Full reduplication
        if (p0f === p1f) {
          const rHit = resolveHomograph(p0f, parts[0].toLowerCase(), ctx) || lookupWolffWithOrtho(p0f);
          if (rHit) {
            const marks = extractVowelMarks(rHit);
            return `${applyVowelMarks(parts[0], marks)}-${applyVowelMarks(parts[1], marks)}`;
          }
        }
        // Prefix + hyphen + root (e.g., nag-andam, pag-abot, pag-ubog, mag-asawa, na-flat, nag-ring)
        if (PREFIXES.includes(p0f)) {
          const rAcc = accentWord(parts[1], ctx);
          if ((p0f === 'nag' || p0f === 'mag') && shiftRightDurative.has(p1f)) {
            return `${parts[0]}-${stripDiacritics(parts[1])}`;
          }
          return `${parts[0]}-${rAcc}`;
        }
      }
    }

    // 4. Productive Wolff Morphophonemic Rules — Prefix + Root BEFORE linker (so motawag -> mu+tawag, not mutáwa+g!)
    for (const pre of PREFIXES) {
      if (!folded.startsWith(pre)) continue;
      const stem = folded.slice(pre.length);
      if (stem.length < 3 || stem.startsWith('-') || stem[1] === '-') continue;
      const rootHit = resolveHomograph(stem, stem, ctx) || headwordCanonical.get(stem) || lookupWolffWithOrtho(stem);
      if (rootHit) {
        if ((pre === 'nag' || pre === 'mag') && shiftRightDurative.has(stem)) {
          const marks = extractVowelMarks(rootHit).map((m) => (m === 'acute' ? null : m));
          const preVowels = (pre.match(/[aiu]/g) || []).length;
          return applyVowelMarks(cleanOrig, [...new Array(preVowels).fill(null), ...marks]);
        }
        if (/^(pa|mupa|mipa|nipa|nagpa|magpa|pagpa|gipa|ipa)$/.test(pre) && shiftLeftPa.has(stem)) {
          return applyVowelMarks(cleanOrig, shiftMarksOnPenult(folded));
        }
        const preVowels = (pre.match(/[aiu]/g) || []).length;
        const rootMarks = extractVowelMarks(rootHit);
        return applyVowelMarks(cleanOrig, [...new Array(preVowels).fill(null), ...rootMarks]);
      }
    }

    // 5. Linker-attached forms (-ng, -y, -g after vowel/n):
    //    Per Wolff phonology: keep penultimate acute, drop final grave before -ng/-y/-g!
    if (folded.length >= 4) {
      const linkerBases = [];
      if (folded.endsWith('ng') && /[aiun]$/.test(folded.slice(0, -2))) {
        linkerBases.push({ base: folded.slice(0, -2), suf: 'ng' });
        if (/[aiu]$/.test(folded.slice(0, -2))) linkerBases.push({ base: folded.slice(0, -1), suf: 'g' });
      } else if (/[aiu][yg]$/.test(folded)) {
        linkerBases.push({ base: folded.slice(0, -1), suf: folded.slice(-1) });
      }
      for (const lb of linkerBases) {
        if (lb.base.length < 2) continue;
        // For -g clitic, require exact Wolff lookup (no w->l ortho hallucinations like mutawa->mutala!)
        const baseHit = resolveHomograph(lb.base, lb.base, ctx)
          || (lb.suf === 'g' ? lookupWolffExact(lb.base) : lookupWolffWithOrtho(lb.base));
        if (baseHit) {
          const adjusted = stripFinalGrave(baseHit) + lb.suf;
          return applyVowelMarks(cleanOrig, extractVowelMarks(adjusted));
        }
      }
    }

    // 6a. Suffix (-un/-on, -an, -han, -hun, -a, -i, -anan, -anay) with optional prefix
    for (const suf of SUFFIXES) {
      if (!folded.endsWith(suf) || folded.length - suf.length < 3) continue;
      const body = folded.slice(0, -suf.length);
      let rootHit = lookupWolffWithOrtho(body);
      if (!rootHit) {
        for (const pre of PREFIXES) {
          if (body.startsWith(pre) && body.length - pre.length >= 3) {
            const st = body.slice(pre.length);
            if (st.startsWith('-') || st[1] === '-') continue;
            const h = headwordCanonical.get(st) || lookupWolffWithOrtho(st);
            if (h) {
              rootHit = h;
              break;
            }
          }
        }
      }
      if (rootHit) {
        const rootMarks = extractVowelMarks(rootHit);
        const hasAcuteOrFinalGrave = rootMarks.some((m) => m === 'acute' || m === 'grave');
        if (hasAcuteOrFinalGrave && isPenultOpen(folded)) {
          return applyVowelMarks(cleanOrig, shiftMarksOnPenult(folded));
        }
        return cleanOrig;
      }
    }

    // 6b. Infix -in- / -um- (e.g., binisayà, sinulat, gumíkan)
    if (/^[bcdfghklmnprstwy](?:in|um)[aiu]/.test(folded) && folded.length >= 5) {
      const deInf = folded[0] + folded.slice(3);
      const rootHit = headwordCanonical.get(deInf) || lookupWolffWithOrtho(deInf);
      if (rootHit) {
        const rMarks = extractVowelMarks(rootHit);
        return applyVowelMarks(cleanOrig, [null, ...rMarks]);
      }
    }

    return cleanOrig;
  }

  function accentSentence(sentence, enContext = '') {
    if (!sentence || typeof sentence !== 'string') return sentence;
    // Tokenize preserving punctuation, whitespace, quotes, brackets
    const parts = sentence.split(/([\p{L}\p{M}]+(?:-[\p{L}\p{M}]+)*)/gu);
    const wordPositions = [];
    for (let i = 0; i < parts.length; i++) {
      if (i % 2 === 1) wordPositions.push({ idx: i, norm: stripDiacritics(parts[i]).toLowerCase() });
    }
    for (let wi = 0; wi < wordPositions.length; wi++) {
      const { idx } = wordPositions[wi];
      const prev = wi > 0 ? wordPositions[wi - 1].norm : '';
      const next = wi + 1 < wordPositions.length ? wordPositions[wi + 1].norm : '';
      // Skip post-apostrophe fragments like T'nalak / T'boli / wala'y ('nalak, 'boli, 'y)
      const beforeSep = idx > 0 ? parts[idx - 1] : '';
      if (beforeSep === "'" && wi > 0 && wordPositions[wi - 1].idx === idx - 2) {
        continue;
      }
      let accented = accentWord(parts[idx], { prev, next, en: enContext, isCardHead: false });
      // Drop final grave before apostrophe enclitic ('y, 'g, 'ng) e.g. Wala'y -> Wala'y (NOT Walà'y)
      const afterSep = idx + 1 < parts.length ? parts[idx + 1] : '';
      if (afterSep === "'" && wi + 1 < wordPositions.length && wordPositions[wi + 1].idx === idx + 2) {
        const encl = wordPositions[wi + 1].norm;
        if (encl === 'y' || encl === 'g' || encl === 'ng') {
          accented = stripFinalGrave(accented);
        }
      }
      parts[idx] = accented;
    }
    return parts.join('');
  }

  return { accentWord, accentSentence };
}

function main() {
  console.log('Loading Wolff resources...');
  const res = loadResources();
  const { accentWord, accentSentence } = createAccentuator(res);

  // Quick sanity test on key nuanced words & sentences
  console.log('\n=== SANITY CHECK ON WOLFF ACCENT NUANCES ===');
  const tests = [
    ['lakat (walk)', accentSentence('Molakat na ang bata ugma.', 'The child will walk tomorrow.')],
    ['lakat (go on foot)', accentSentence('Lakat na pud ta kay wala nay sakyanan.', 'Let us go on foot again because there is no vehicle.')],
    ['palakat (operate)', accentSentence('Maayo siya mopalakat og negosyo.', 'He is good at running a business.')],
    ['kaon vs nagkaon', accentSentence('Mokaon ko ugma, pero nagkaon na sila karon.', 'I will eat tomorrow, but they are eating now.')],
    ['basa (read vs wet)', accentSentence('Nagbasa siya og libro pero basa ang iyang sinina.', 'She is reading a book but her shirt is wet.')],
    ['usa (one vs first)', accentSentence('Lingkod usa, adunay usa ka libro sa lamesa.', 'Sit down first, there is one book on the table.')],
    ['wala (not vs left)', accentSentence('Wala siya dinhi, miliko siya sa wala.', 'He is not here, he turned to the left.')],
    ['dili / maayo / kaayo', accentSentence('Dili kaayo maayo ang panahon karong hapon.', 'The weather is not very good this afternoon.')],
    ['bata / batang', accentSentence('Ang bata ug ang batang lalaki nagdula sa eskwelahan.', 'The child and the young boy are playing at school.')],
    ['gamiton / katapusan', accentSentence('Gamiton nato kini hangtod sa katapusan sa tuig.', 'We will use this until the end of the year.')],
  ];
  for (const [label, out] of tests) console.log(`  ${label.padEnd(22)} -> ${out}`);

  // 1. Accent all 5,000 word cards + all 10,434 sample sentences in public/index.html
  console.log('\n1. Updating VOCAB_GZ_B64 in public/index.html...');
  let indexHtml = fs.readFileSync(INDEX_HTML_PATH, 'utf8');
  const b64M = indexHtml.match(/const VOCAB_GZ_B64 = "([^"]+)";/);
  if (!b64M) throw new Error('VOCAB_GZ_B64 not found');
  const vocab = JSON.parse(zlib.gunzipSync(Buffer.from(b64M[1], 'base64')).toString('utf8'));

  let accentedHeads = 0;
  let accentedSents = 0;
  let totalSents = 0;

  for (const row of vocab) {
    const origWord = row[1];
    const en = row[4] || '';
    const newWord = origWord.includes(' ')
      ? accentSentence(origWord, en)
      : accentWord(origWord, { en, isCardHead: true });
    if (newWord !== origWord) accentedHeads++;
    row[1] = newWord;

    // Sample sentences start at index 6 (format: "CEB || EN || TL")
    for (let si = 6; si < row.length; si++) {
      if (typeof row[si] !== 'string' || !row[si].includes('||')) continue;
      totalSents++;
      const segs = row[si].split('||');
      const ceb = segs[0].trim();
      const enSent = (segs[1] || '').trim();
      const tlSent = (segs[2] || '').trim();
      const newCeb = accentSentence(ceb, enSent);
      if (newCeb !== ceb) accentedSents++;
      row[si] = `${newCeb} || ${enSent} || ${tlSent}`;
    }
  }

  console.log(`   Accented ${accentedHeads} / ${vocab.length} word card headwords.`);
  console.log(`   Accented ${accentedSents} / ${totalSents} sample sentences.`);

  const newB64 = zlib.gzipSync(Buffer.from(JSON.stringify(vocab), 'utf8'), { level: 9 }).toString('base64');
  indexHtml = indexHtml.replace(/const VOCAB_GZ_B64 = "[^"]+";/, `const VOCAB_GZ_B64 = "${newB64}";`);

  // Also accent hardcoded Cebuano praise/UI phrases in public/index.html
  const uiReplacements = [
    ['"Maayo kaayo!"', '"Maáyo kaáyo!"'],
    ['"Nindot kaayo!"', '"Nindot kaáyo!"'],
    ['"Padayon lang!"', '"Padáyon lang!"'],
    ['"Maayong buntag!"', '"Maáyong buntag!"'],
    ['"Maayong hapon!"', '"Maáyong hápon!"'],
    ['"Maayong gabii!"', '"Maáyong gabíi!"'],
    ['"Salamat kaayo!"', '"Salámat kaáyo!"'],
    ['"Way sapayan!"', '"Way sapáyan!"'],
  ];
  for (const [from, to] of uiReplacements) {
    indexHtml = indexHtml.split(from).join(to);
  }
  fs.writeFileSync(INDEX_HTML_PATH, indexHtml, 'utf8');

  // 2. Accent all 50 Grammar Units in public/grammar-data.js
  console.log('\n2. Updating Cebuano text in public/grammar-data.js...');
  const grammarLines = fs.readFileSync(GRAMMAR_JS_PATH, 'utf8').split('\n');
  const uLineIdx = grammarLines.findIndex((l) => l.trim().startsWith('const UNITS = ['));
  if (uLineIdx < 0) throw new Error('Could not locate const UNITS line in grammar-data.js');
  const uLine = grammarLines[uLineIdx];
  const prefixIdx = uLine.indexOf('[');
  const suffixIdx = uLine.lastIndexOf(']');
  const units = JSON.parse(uLine.slice(prefixIdx, suffixIdx + 1));

  let gAccentCount = 0;
  let gChoiceAccented = 0;
  let gPromptAccented = 0;

  const EN_INDICATOR_RE = /\b(the|and|or|to|of|in|on|at|for|as|by|an|is|are|was|were|am|be|been|being|have|has|had|do|does|did|don't|doesn't|didn't|won't|wouldn't|can't|couldn't|shouldn't|isn't|aren't|wasn't|weren't|this|that|these|those|with|from|into|about|between|through|during|before|after|above|below|under|over|where|when|which|what|who|whom|whose|why|how|because|although|though|while|unless|until|would|could|should|will|shall|might|must|their|there|they|they're|your|you're|you|we're|i'm|he's|she's|it's|let's|she|he|him|her|his|its|our|my|me|us|them|yes|not|never|ever|always|often|again|too|but|very|much|many|more|most|some|any|every|each|all|both|few|only|just|also|already|still|yet|here|now|then|today|tomorrow|yesterday|please|thank|sorry|hello|good|morning|afternoon|evening|night|go|get|got|make|made|let|look|see|come|take|give|put|keep|say|tell|ask|eat|drink|sleep|sleepy|walk|run|work|study|play|buy|sell|cook|read|write|speak|talk|listen|wait|sit|stand|live|stay|want|like|love|need|use|home|house|book|water|food|money|time|day|year|friend|mother|father|child|teacher|student|catch|sew|difficult|easy|identical|same|different|meaning|means|particle|marker|verb|noun|pronoun|subject|object|focus|prefix|suffix|infix|clause|sentence|expresses|indicates|softening|polite|plural|singular|inclusive|exclusive|past|present|future|aspect|factual|afactual|neutral|actor|patient|benefactive|locative|instrumental|imperative|negator|linker|enclitic|topic|ergative|nominative|genitive|oblique|dative|definite|indefinite|question|answer|reply|translate|contrast|incorrect|correct|wrong|right|grammar|usage|form|pattern|root|stem|word|phrase|unmarried|woman|girl|boy|elder|older|young|formal|respectful|affectionate|sister|brother|door|instead|joining|others|sitting|turns|attaches|takes|ends|vowel|names|redundant|together|softens|command|warm|invitation|stressed|syllable|first|second|third)\b/gi;
  const CEB_INDICATOR_RE = /\b(ang|mga|sa|si|ni|kang|ug|og|nga|kay|kon|kun|kung|pero|apan|bisan|aron|tungod|ako|ikaw|siya|kami|kita|kamo|sila|ko|ka|ta|mi|mo|nako|nimo|niya|namo|nato|ninyo|nila|kanako|kanimo|kaniya|kanamo|kanato|kaninyo|kanila|akong|imong|iyang|among|atong|inyong|ilang|kini|kana|kadto|niini|niana|niadto|dinhi|diri|dinha|diha|didto|wala|walay|dili|ayaw|aduna|adunay|duna|dunay|naa|naay|mao|maoy|unsa|unsay|kinsa|kinsay|asa|hain|kanus-a|ngano|nganong|pila|giunsa|unsaon|karon|ugma|gahapon|kagahapon|ganina|kaganina|kagabii|buntag|hapon|gabii|adlaw|balay|bata|tawo|tubig|pagkaon|libro|eskwelahan|merkado|palihog|salamat|maayo|maayong|nindot|dako|gamay|daghan|kaayo|gyud|jud|lagi|kono|kuno|diay|bitaw|man|ba|pa|na|ra|lang|pud|pod|sab|usab|oo|nag|mag|pag|gi|mi|ni|mo|mu|ma|naka|maka|nagka|magka|gipa|nagpa|magpa|nakig|makig|lingkod|palit|kaon|inom|lakaw|adto|abot|hatag|kuha|luto|himo|basa|sulat|sulti|tubag|pangutana|bayad|tabang|tuon|trabaho|puyo|tulog|mata|higugma|gusto|ganahan|kinahanglan|pwede|mahimo|makamao|kahibalo|ambot|sige|tana|dayon|sulod|gawas|duol|layo|taas|mubo|dali|hinay|init|bugnaw|tugnaw|lami|tam-is|asin|parat|aslom|halang|pait|pula|puti|itom|asul|dalag|berde|lunhaw|usa|duha|tulo|upat|lima|unom|pito|walo|siyam|napulo|gatos|libo|gining|ginoo|ginoong|ginang|manong|manang|inday|dodong|bay|dong|day|noy|nang|nong|nanay|tatay|mama|papa|lolo|lola|tiyo|tiya|kuya|ate|igsoon|anak|amahan|inahan|bana|asawa|higala|amigo|amiga|silingan|maestro|maestra|estudyante|doktor|doktora|nars|pulis|drayber)\b|\b(?:nag|mag|pag|gi|naka|maka|nagpa|magpa|gipa|nakig|makig|nagka|magka|nang|mang|pang|mo|mi|ni)[a-z]{3,}/gi;

  // Note: remove hyphenated Cebuano words (like tam-is, tan-aw, nag-ulan) before checking English short words like "is"/"in"/"on"/"at"
  function isCebuanoText(str) {
    if (!str) return false;
    const stripped = stripDiacritics(str)
      .replace(/\([^)]*\)/g, ' ')
      .replace(/\[[^\]]*\]/g, ' ')
      .replace(/\b[a-zA-Z]+-[a-zA-Z]+\b/g, ' cebhyphen ')
      .trim();
    if (!stripped || stripped.length < 2) return false;
    if (/^[()\-/\s.,;:!?*→←]+$/.test(stripped)) return false;
    const enHits = (stripped.match(EN_INDICATOR_RE) || []).length;
    const cebHits = (stripped.match(CEB_INDICATOR_RE) || []).length;
    if (enHits >= 1) return false;
    if (cebHits >= 1) return true;
    const words = stripped.match(/[a-zA-Z]+/g) || [];
    if (words.length >= 1 && words.length <= 3) {
      return words.some((w) => {
        const fk = foldWolff(w);
        return fk.length >= 3 && (res.wordforms[fk] || /^(nag|mag|pag|gi|naka|maka|mo|mi|ni|pa|ka|ma|na)[a-z]{3,}/.test(fk) || /(an|on|un|han|hun|a|i)$/.test(fk));
      });
    }
    return false;
  }

  function accentMaybeLabeled(seg, enContext, assumeCeb) {
    const lblM = seg.match(/^(\s*(?:WRONG|RIGHT|TRAP|FIX|Past|Future|Present|Factual|Non-Factual|Afactual|Affirmative|Negative|Direct|Indirect|Formal|Colloquial|A|B)\s*:\s*)([\s\S]+)$/);
    if (lblM) {
      const [, lbl, body] = lblM;
      return lbl + (isCebuanoText(body) ? accentSentence(body, enContext) : body);
    }
    return (assumeCeb || isCebuanoText(seg)) ? accentSentence(seg, enContext) : seg;
  }

  // Accent Cebuano segments while keeping English parenthetical notes, meta-labels & "ceb → en" right-hand glosses untouched
  function accentGrammarSpan(text, enContext = '', assumeCeb = false) {
    if (!text || typeof text !== 'string') return text;
    // Split out parenthetical blocks (...) FIRST so "(noun → para ONLY)" never breaks across arrows!
    const pieces = text.split(/(\([^)]*\))/g);
    return pieces.map((part, i) => {
      if (i % 2 === 1) {
        const inner = part.slice(1, -1);
        if (/^(or|e\.g\.|lit\.|i\.e\.|note|past|present|future|neutral|formal|informal|plural|singular|inclusive|exclusive|pol|polite|colloquial|bf|af|pf|lf|if|noun|verb|adj|adv|pron)\b/i.test(inner.trim())) {
          return part;
        }
        return isCebuanoText(inner) ? `(${accentSentence(inner, enContext)})` : part;
      }
      if (part.includes('→')) {
        return part.split('→').map((seg) => accentMaybeLabeled(seg, enContext, false)).join('→');
      }
      if (part.includes('|')) {
        return part.split('|').map((seg) => accentMaybeLabeled(seg, enContext, false)).join('|');
      }
      return accentMaybeLabeled(part, enContext, assumeCeb);
    }).join('');
  }

  // Unambiguous Cebuano-only tokens safe to normalize even when unquoted inside English grammar explanations
  // (Carefully excludes any homograph with English words like "among", "basin", "lain", "para", "nato", "ana", "asa")
  const SAFE_CEB_PROSE_MAP = {
    dili: 'dílì', wala: 'walà', maayo: 'maáyo', maayong: 'maáyong', kaayo: 'kaáyo',
    naa: 'náa', naay: 'náay', kana: 'kanà', bata: 'bátà', tawo: 'táwo',
    gani: 'gánì', tuod: 'túod', kaha: 'kahà', unta: 'untà', hapit: 'hápit',
    dayon: 'dáyon', busa: 'búsà', unya: 'unyà', ugma: 'ugmà', kagahapon: 'kagahápon',
    kagabii: 'kagabíi', gabii: 'gabíi', hapon: 'hápon', dugay: 'dúgay', ganahan: 'ganáhan',
    salamat: 'salámat', palihog: 'palíhog', palihug: 'palíhug', pulong: 'púlong',
    kaon: 'káon', inom: 'ínom', himo: 'hímò', kuha: 'kúhà', tubig: 'túbig',
    yuta: 'yútà', dagat: 'dágat', bukid: 'búkid', kahoy: 'káhoy', puyo: 'puyò',
    lami: 'lamì', dako: 'dakò', dagko: 'dagkò',
    nako: 'nákò', nimo: 'nímo', niya: 'níya', namo: 'námò', nila: 'níla',
    kanako: 'kanákò', kanimo: 'kanímo', kaniya: 'kaníya', kanamo: 'kanámò',
    kanato: 'kanátò', kanila: 'kaníla',
    akong: 'ákong', imong: 'ímong', iyang: 'íyang', atong: 'átong', ilang: 'ílang',
    niini: 'niíni', niana: 'niánà',
    aduna: 'adúna', adunay: 'adúnay', duna: 'dúna', dunay: 'dúnay',
    ngano: 'ngáno', nganong: 'ngánong', bitaw: 'bítaw', baya: 'bayà',
    oras: 'óras', gikan: 'gíkan',
    isda: 'isdà', lapis: 'lápis', lamesa: 'lamésa', saging: 'ságing', bulan: 'búlan',
    baso: 'báso', tuig: 'túig', sapatos: 'sapátos', sinina: 'sinínà', bintana: 'bintánà',
    higala: 'higála', kutsara: 'kutsára', silingan: 'silíngan', ganina: 'ganína',
    baligya: 'baligyà', istorya: 'istorya', merkado: 'merkádo', tindahan: 'tindáhan',
    gihimo: 'gihímò', nahimo: 'nahímò', mahimo: 'mahímò', naghimo: 'naghímò', maghimo: 'maghímò',
    gikuha: 'gikúhà', nakuha: 'nakúhà', makuha: 'makúhà', nagkuha: 'nagkúhà', mokuha: 'mokúhà',
    gikaon: 'gikáon', mokaon: 'mokáon', mikaon: 'mikáon', nikaon: 'nikáon',
    moinom: 'moínom', miinom: 'miínom', niinum: 'niínum',
    mopalit: 'mopalit', nagpalit: 'nagpalit', nakita: 'nakítà', makita: 'makítà',
    luto: 'lútò', giluto: 'gilútò', nagluto: 'naglútò', magluto: 'maglútò',
    basa_skip: 'basa_skip',
  };
  delete SAFE_CEB_PROSE_MAP.basa_skip;
  const SAFE_CEB_PROSE_RE = new RegExp(`(?<![\\p{L}\\p{M}-])(${Object.keys(SAFE_CEB_PROSE_MAP).join('|')})(?![\\p{L}\\p{M}-])`, 'giu');

  function matchCase(orig, target) {
    if (!orig) return target;
    if (orig === orig.toUpperCase() && orig.length > 1) return target.toUpperCase();
    if (orig[0] === orig[0].toUpperCase()) return target[0].toUpperCase() + target.slice(1);
    return target;
  }

  function accentEnglishWithCebuanoSpans(text, enContext = '') {
    if (!text || typeof text !== 'string') return text;
    // 1. Accent Cebuano spans inside double quotes "..."
    let out = text.replace(/"([^"]+)"/g, (m, inner) => {
      if (!isCebuanoText(inner) && !/[→|]|\b(?:WRONG|RIGHT|TRAP|FIX|Past|Future):/.test(inner)) return m;
      return `"${accentGrammarSpan(inner, enContext || text)}"`;
    });
    // 2. Accent Cebuano spans inside single quotes '...' (avoiding contractions like don't)
    out = out.replace(/(^|[\s([—:;,-])'([^']+)'/g, (m, lead, inner) => {
      if (!isCebuanoText(inner)) return m;
      return `${lead}'${accentGrammarSpan(inner, enContext || text)}'`;
    });
    // 3. Accent unambiguous Cebuano-only core tokens even when written inline without quotes
    //    (skip tokens inside ALL-CAPS acronyms or preceded/followed by hyphen like -dili)
    out = out.replace(SAFE_CEB_PROSE_RE, (m) => {
      const low = m.toLowerCase();
      // Preserve "wala" when immediately glossed as "left" in contrast notes
      const repl = SAFE_CEB_PROSE_MAP[low];
      if (!repl) return m;
      if (low === 'wala' && /\bleft\b/i.test(text) && !/\b(not|no|none|didn't|past|negat|exist)\b/i.test(text)) return m;
      return matchCase(m, repl);
    });
    return out;
  }

  function buildGrammarBlankUnderscores(word) {
    return Array.from(String(word || '').trim())
      .map((ch) => (ch === ' ' || ch === '-' || ch === "'" || ch === '’' ? ch : '_'))
      .join(' ');
  }

  for (const u of units) {
    if (u.overview) {
      const no = accentEnglishWithCebuanoSpans(u.overview, u.overview);
      if (no !== u.overview) { u.overview = no; gAccentCount++; }
    }
    if (Array.isArray(u.dialogue)) {
      for (const line of u.dialogue) {
        if (line.ceb) {
          const nc = accentGrammarSpan(line.ceb, line.en || '', true);
          if (nc !== line.ceb) { line.ceb = nc; gAccentCount++; }
        }
      }
    }
    if (Array.isArray(u.lessons)) {
      for (const les of u.lessons) {
        if (les.summary) {
          const ns = accentEnglishWithCebuanoSpans(les.summary, les.summary);
          if (ns !== les.summary) { les.summary = ns; gAccentCount++; }
        }
        if (Array.isArray(les.notes)) {
          for (let ni = 0; ni < les.notes.length; ni++) {
            const nn = accentEnglishWithCebuanoSpans(les.notes[ni], les.notes[ni]);
            if (nn !== les.notes[ni]) { les.notes[ni] = nn; gAccentCount++; }
          }
        }
        if (Array.isArray(les.patterns)) {
          for (const pat of les.patterns) {
            if (pat.ceb) {
              // Pattern strings with " | " containing meta-labels like "1st (Topic): ako" keep non-Cebuano labels intact
              const assume = !/\b(Topic|Preposed|Postposed|Oblique|Intransitive|Aptative|Neutral|Factual|Non-Factual|Goal|Actor|TRAP|FIX|WRONG|RIGHT|Past|Future)\b/.test(pat.ceb);
              let nc = accentGrammarSpan(pat.ceb, pat.en || '', assume);
              // Also normalize unambiguous Cebuano tokens inside labeled segments (e.g. "1st: nako")
              nc = accentEnglishWithCebuanoSpans(nc, pat.en || '');
              if (nc !== pat.ceb) { pat.ceb = nc; gAccentCount++; }
            }
          }
        }
        if (Array.isArray(les.questions)) {
          for (const q of les.questions) {
            if (q.prompt) {
              let np = accentEnglishWithCebuanoSpans(q.prompt, q.prompt);
              // Replace generic _____ blank with exact letter-count underscores for single-word answers
              if (/_{3,}/.test(np) && Array.isArray(q.choices) && typeof q.answer === 'number') {
                const ans = String(q.choices[q.answer] || '').trim();
                if (ans && !ans.includes(' ') && !/[\/→|()]/.test(ans) && ans.length <= 18) {
                  np = np.replace(/_{3,}/g, buildGrammarBlankUnderscores(ans));
                }
              }
              if (np !== q.prompt) { q.prompt = np; gAccentCount++; gPromptAccented++; }
            }
            if (q.explanation) {
              const ne = accentEnglishWithCebuanoSpans(q.explanation, q.prompt || q.explanation);
              if (ne !== q.explanation) { q.explanation = ne; gAccentCount++; }
            }
            if (Array.isArray(q.choices)) {
              const nextChoices = q.choices.map((ch) => {
                if (typeof ch !== 'string') return ch;
                const a1 = accentGrammarSpan(ch, q.prompt || '');
                return accentEnglishWithCebuanoSpans(a1, q.prompt || '');
              });
              // Guard: never collapse distinct choices into duplicates
              if (new Set(nextChoices).size === q.choices.length) {
                for (let ci = 0; ci < nextChoices.length; ci++) {
                  if (nextChoices[ci] !== q.choices[ci]) { gAccentCount++; gChoiceAccented++; }
                }
                q.choices = nextChoices;
              }
            }
          }
        }
      }
    }
  }

  console.log(`   Accented ${gAccentCount.toLocaleString()} Cebuano grammar fields across ${units.length} units (prompts: ${gPromptAccented}, choices: ${gChoiceAccented}).`);
  grammarLines[uLineIdx] = uLine.slice(0, prefixIdx) + JSON.stringify(units) + uLine.slice(suffixIdx + 1);
  fs.writeFileSync(GRAMMAR_JS_PATH, grammarLines.join('\n'), 'utf8');

  // 3. Accent Cultural Discovery phrases in public/archipelago-data.js
  console.log('\n3. Updating phraseCeb in public/archipelago-data.js...');
  let archJs = fs.readFileSync(ARCHIPELAGO_JS_PATH, 'utf8');
  let archCount = 0;
  archJs = archJs.replace(/"phraseCeb"\s*:\s*"((?:[^"\\]|\\.)*)"\s*,\s*"phraseEn"\s*:\s*"((?:[^"\\]|\\.)*)"/g, (m, ceb, en) => {
    const nc = accentSentence(ceb, en);
    if (nc !== ceb) archCount++;
    return `"phraseCeb":"${nc}","phraseEn":"${en}"`;
  });
  console.log(`   Accented ${archCount} cultural discovery Cebuano phrases.`);
  fs.writeFileSync(ARCHIPELAGO_JS_PATH, archJs, 'utf8');

  // 4. Only rebuild supplemental Wolff dictionary archive when explicitly requested
  //    (public/wolff-dict.bin also includes conjugations/derivations built downstream).
  if (!process.argv.includes('--rebuild-dict')) {
    console.log('\n4. Skipping wolff-dict archive rebuild (pass --rebuild-dict to regenerate).');
    return;
  }
  console.log('\n4. Building public/wolff-dict.gz (21,712 Wolff + supplemental entries + 5,000-card map)...');
  const cleanGenList = [];
  for (const ge of Object.values(res.genEntries)) {
    const copy = { ...ge };
    delete copy._origWord;
    delete copy._rank;
    // Ensure example sentences inside generated entries adhere cleanly to Wolff wordforms
    if (copy.sec) {
      for (const sec of copy.sec) {
        for (const g of sec.g) {
          for (const s of g.s) {
            if (s.ex) {
              for (const ex of s.ex) {
                // Keep 3-vowel a/i/u while normalizing accents against Wolff wordforms
                const aiuCeb = ex.c
                  .replace(/o/g, 'u').replace(/O/g, 'U')
                  .replace(/e/g, 'i').replace(/E/g, 'I')
                  .replace(/ó/g, 'ú').replace(/Ó/g, 'Ú')
                  .replace(/ò/g, 'ù').replace(/Ò/g, 'Ù')
                  .replace(/é/g, 'í').replace(/É/g, 'Í')
                  .replace(/è/g, 'ì').replace(/È/g, 'Ì');
                ex.c = accentSentence(aiuCeb, ex.e || '');
              }
            }
          }
        }
      }
    }
    cleanGenList.push(copy);
  }

  // Merge all Wolff entries + supplemental entries, sorted alphabetically by Wolff letter + headword
  const allEntries = [...res.wolffEntries, ...cleanGenList];

  // Build exact 5,000-card map: rank -> entryId (100% coverage!)
  // Store compactly as array of length 5000 (index = rank - 1) -> entry index in allEntries!
  const idToIndex = new Map();
  for (let i = 0; i < allEntries.length; i++) idToIndex.set(allEntries[i].id, i);

  const cardMap = new Array(vocab.length).fill(-1);
  let mappedWolff = 0;
  let mappedSup = 0;
  for (const row of vocab) {
    const rank = row[0];
    const m = res.audit.matched[rank];
    if (m && idToIndex.has(m.entryId)) {
      cardMap[rank - 1] = idToIndex.get(m.entryId);
      mappedWolff++;
    } else {
      const supId = `w-sup-${rank}`;
      if (idToIndex.has(supId)) {
        cardMap[rank - 1] = idToIndex.get(supId);
        mappedSup++;
      }
    }
  }

  const unmapped = cardMap.filter((x) => x < 0).length;
  console.log(`   Card -> Dictionary map: ${mappedWolff} Wolff + ${mappedSup} supplemental = ${mappedWolff + mappedSup}/5000 (unmapped: ${unmapped})`);
  if (unmapped > 0) throw new Error(`${unmapped} cards are unmapped!`);

  const payload = {
    v: 1,
    entries: allEntries,
    cardMap,
  };
  const jsonBuf = Buffer.from(JSON.stringify(payload), 'utf8');
  const gzBuf = zlib.gzipSync(jsonBuf, { level: 9 });
  fs.writeFileSync(OUT_DICT_GZ, gzBuf);
  console.log(`   Saved ${OUT_DICT_GZ}: ${(jsonBuf.length / 1024 / 1024).toFixed(2)} MB raw -> ${(gzBuf.length / 1024 / 1024).toFixed(2)} MB gzipped (${allEntries.length.toLocaleString()} entries)!`);
}

main();
