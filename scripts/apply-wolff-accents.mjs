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
const ACCENT_MAP = {
  a: { acute: 'á', grave: 'à', circ: 'â', caron: 'ǎ', macAcute: 'ā́' },
  e: { acute: 'é', grave: 'è', circ: 'ê', caron: 'ě', macAcute: 'ḗ' },
  i: { acute: 'í', grave: 'ì', circ: 'î', caron: 'ǐ', macAcute: 'ī́' },
  o: { acute: 'ó', grave: 'ò', circ: 'ô', caron: 'ǒ', macAcute: 'ṓ' },
  u: { acute: 'ú', grave: 'ù', circ: 'û', caron: 'ǔ', macAcute: 'ū́' },
  A: { acute: 'Á', grave: 'À', circ: 'Â', caron: 'Ǎ', macAcute: 'Ā́' },
  E: { acute: 'É', grave: 'È', circ: 'Ê', caron: 'Ě', macAcute: 'Ḗ' },
  I: { acute: 'Í', grave: 'Ì', circ: 'Î', caron: 'Ǐ', macAcute: 'Ī́' },
  O: { acute: 'Ó', grave: 'Ò', circ: 'Ô', caron: 'Ǒ', macAcute: 'Ṓ' },
  U: { acute: 'Ú', grave: 'Ù', circ: 'Û', caron: 'Ǔ', macAcute: 'Ū́' },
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
  if (marks.includes('\u0304') && marks.includes('\u0301')) return 'macAcute';
  if (marks.includes('\u0301')) return 'acute';
  if (marks.includes('\u0300')) return 'grave';
  if (marks.includes('\u0302')) return 'circ';
  if (marks.includes('\u030c')) return 'caron';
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
          if (g.i && /A[123]*S/.test(g.i)) shiftRightDurative.add(fk);
          for (const s of g.s) {
            if (s.i && /A[123]*S/.test(s.i)) shiftRightDurative.add(fk);
          }
        }
      }
    }
  }

  // Also register supplemental generated headwords (only if not already in Wolff wordforms)
  for (const ge of Object.values(genEntries)) {
    const fk = foldWolff(ge.hw);
    if (fk && !wordforms[fk] && !ge.hw.includes(' ')) {
      wordforms[fk] = [[ge.hw.toLowerCase(), 3]];
    }
  }

  return { wolffEntries, wordforms, genEntries, audit, shiftRightDurative, shiftLeftPa, headwordCanonical };
}

// High-precision context-aware homograph resolver for Cebuano's key Wolff minimal pairs
function resolveHomograph(folded, origLower, ctx) {
  const prev = (ctx.prev || '').toLowerCase();
  const next = (ctx.next || '').toLowerCase();
  const rawEn = (ctx.en || '').toLowerCase();
  const isCardHead = !!ctx.isCardHead;
  // On card headwords, ignore parenthetical contrast notes (e.g., "distinct from 'basâ' = wet")
  const en = isCardHead ? rawEn.replace(/\([^)]*\)/g, ' ') : rawEn;

  switch (folded) {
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
      // kita (we inclusive) vs kítà (see / earnings / income)
      if (isCardHead) return /\b(see|find|meet|earn|income|profit|vision)\b/.test(en) ? 'kítà' : 'kita';
      if (/^(og|ug|sa|ang|iyang|akong|imong|among|atong|ilang|dako|dakong|gamay|walay|may|adunay|nag|mag|pag)$/.test(prev)) return 'kítà';
      if (/\b(income|earn|profit|salary|revenue|saw|seen)\b/.test(en) && /^(ang|sa|og|ug|walay)$/.test(prev)) return 'kítà';
      return 'kita';
    }
    case 'siya': {
      // siya (he/she) vs síya (chair)
      if (isCardHead) return /\bchair\b/.test(en) ? 'síya' : 'siya';
      if (/\bchair\b/.test(en) && /^(sa|ang|og|ug|usa|kining|kanang|mga)$/.test(prev)) return 'síya';
      return 'siya';
    }
    case 'usa': {
      // usa (one) vs úsà (first / for a moment / before / deer)
      if (isCardHead) return /\b(first|moment|before|deer|wait)\b/.test(en) && !/\bone\b/.test(en) ? 'úsà' : 'usa';
      if (next === 'ka') return 'usa';
      if (/^(lingkod|lingkud|kaon|kaun|inom|inum|hulat|huwat|pahuway|tan-aw|paminaw|hunong|undang|pa|lang|ra|ko|ku|ta|mi|mo|mu|siya|sila|kami|kita|kamo|kami|ayaw|palihog|palihug)$/.test(prev)) return 'úsà';
      if (/^(ta|ko|ku|mi|mo|mu|ka|siya|sila|ba|man|bay|day|dong|noy|inday|manang|manong)$/.test(next)) return 'úsà';
      if (/\b(first|for a moment|for a while|before|deer)\b/.test(en) && next !== 'ka' && !/\b(one|a single|1)\b/.test(en)) return 'úsà';
      return 'usa';
    }
    case 'wala': {
      // walà (none / not / lost) vs wala (left side/direction — final stress, no glottal per Wolff)
      if (isCardHead) return /\bleft\b/.test(en) && !/\b(no|not|none|without|nothing|did not|didn't)\b/.test(en) ? 'wala' : 'walà';
      if (/^(sa|ang|to|liko|liso|kamot|kilid|bahin|dapit|banda|iyang|akong|imong|atong|among|ilang)$/.test(prev) && /\bleft\b/.test(en)) return 'wala';
      if (/^(nga)$/.test(next) && /\bleft\b/.test(en)) return 'wala';
      return 'walà';
    }
    case 'basa': {
      // bása (read — penultimate stress, no glottal) vs basâ (wet — final stress + glottal stop)
      if (isCardHead) return /\b(wet|damp|moist|soak)\b/.test(en) ? 'basâ' : 'bása';
      if (/^(ang|kaayo|kaayu|na|pa|man|gyud|jud|pero|piru|ug)$/.test(next) && /\b(wet|damp|moist|rain|soak|drenched)\b/.test(en)) return 'basâ';
      if (/\b(get wet|got wet|is wet|are wet|was wet|were wet|wet|damp|moist|soak|drenched)\b/.test(en) && !/\b(read|reading)\b/.test(en)) return 'basâ';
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
      if (/\b(get wet|got wet|will wet|wetting|damp|soak|drenched)\b/.test(en)) return pre + 'basâ';
      if (/\b(wet|rain)\b/.test(en) && !/\b(read|reading|writ)\b/.test(en)) return pre + 'basâ';
      return pre + 'bása';
    }
    case 'kundili': {
      return 'kundílì';
    }
    case 'tahung': {
      // Modern Cebuano tahong (green mussel) has unmarked final stress (distinct from Wolff tàhong 'put over')
      if (/\bmussel\b/.test(en)) return 'tahung';
      return null;
    }
    case 'butu': {
      // butó (explode / burst / pop — final stress, no glottal) vs bóto (vote — penultimate stress)
      if (isCardHead && /\b(explod|burst|pop|bang|firecracker|blast)\b/.test(en)) return 'butú';
      if (/\b(explod|burst|pop|bang|firecracker|blast|tire|balloon)\b/.test(en)) return 'butú';
      if (/\b(vote|ballot|election)\b/.test(en)) return 'bútu';
      return null;
    }
    case 'hapun': {
      // hápun (afternoon) vs hapun (Japan / Japanese / fishing line)
      if (isCardHead) return /\b(japan|japanese)\b/.test(en) && !/\bafternoon\b/.test(en) ? 'hapun' : 'hápun';
      if (/\b(japan|japanese)\b/.test(en) && !/\bafternoon\b/.test(en)) return 'hapun';
      return 'hápun';
    }
    case 'tulu': {
      // tulu (three) vs túlù (drop / drip / leak)
      if (isCardHead) return /\b(drop|drip|leak|trickle)\b/.test(en) ? 'túlù' : 'tulu';
      if (next === 'ka') return 'tulu';
      if (/\b(drip|drop|leak|trickle)\b/.test(en) && !/\b(three|3)\b/.test(en)) return 'túlù';
      return 'tulu';
    }
    case 'pitu': {
      // pitu (seven) vs pítu (whistle)
      if (isCardHead) return /\bwhistl/.test(en) ? 'pítu' : 'pitu';
      if (next === 'ka') return 'pitu';
      if (/\bwhistl/.test(en) && !/\b(seven|7)\b/.test(en)) return 'pítu';
      return 'pitu';
    }
    case 'lakat': {
      // lakat (walk/go/depart/course/errand — final stress unmarked) vs lákat (noun: action of going on foot)
      if (isCardHead) return /\bon foot\b/.test(en) && !/\b(walk|go|leave|depart|errand)\b/.test(en) ? 'lákat' : 'lakat';
      // In Wolff: "Lákat na pud ta kay wà nay sakyanan" (going on foot as predicate noun)
      if (next === 'na' && /\bon foot\b/.test(en) && !prev) return 'lákat';
      return 'lakat';
    }
    case 'tuu': {
      // túu (believe / heed) vs tuú (right side/direction — final stress)
      if (isCardHead) return /\bright\b/.test(en) && !/\b(believ|faith|obey|trust|heed)\b/.test(en) ? 'tuú' : 'túu';
      if (/\bright\b/.test(en) && /^(sa|ang|liko|liso|kamot|kilid|dapit|bahin|iyang|akong|imong|atong|among|ilang)$/.test(prev)) return 'tuú';
      if (/\bright\b/.test(en) && /^(nga)$/.test(next)) return 'tuú';
      return 'túu';
    }
    case 'punu': {
      // punô (full / tree trunk — final stress + glottal stop) vs púnu (add / chief — penultimate stress, no glottal)
      if (isCardHead) return /\b(add|replenish|chief|leader|head|president|officer)\b/.test(en) && !/\b(full|filled|trunk)\b/.test(en) ? 'púnu' : 'punô';
      if (/\b(add|more|replenish|chief|leader|head|president)\b/.test(en) && !/\b(full|filled|trunk|tree)\b/.test(en)) return 'púnu';
      return 'punô';
    }
    case 'pisu': {
      // pisô (chick — final stress + glottal stop) vs písu (peso currency — penultimate stress, no glottal)
      if (isCardHead) return /\b(peso|currency|centavo|coin)\b/.test(en) && !/\b(chick|chicken)\b/.test(en) ? 'písu' : 'pisô';
      if (/\b(peso|currency|centavo|coin|cost|price|buy|candy|kendi)\b/.test(en) && !/\b(chick|chicken|hen|bird)\b/.test(en)) return 'písu';
      if (/^(ka|tag|singko|diyes|bente|baynte|gatos)$/.test(prev) && !/\b(chick|chicken)\b/.test(en)) return 'písu';
      return 'pisô';
    }
    case 'pakauna': {
      // Patient-focus causative imperative/afactual pa- + kaon + -a NEVER carries final glottal stop!
      return 'pakaúna';
    }
    case 'labha': {
      // Patient-focus imperative of laba (launder) has no glottal stop (distinct from noun labhà 'welt')
      if (!/\b(welt|whip|bruise|stripe)\b/.test(en)) return 'labha';
      return 'labhà';
    }
    case 'tag-usa': {
      // Distributive 'one each' (tag- + usa 'one') has no glottal stop (distinct from tag-usà)
      return 'tag-usa';
    }
    case 'lutu': {
      // lútù (cook / cooked food) vs lútu (mourning)
      if (isCardHead) return /\bmourn/.test(en) ? 'lútu' : 'lútù';
      if (/\bmourn/.test(en)) return 'lútu';
      return 'lútù';
    }
    case 'puyu': {
      // puyù (live / reside / stay / be quiet) vs púyù (pouch / purse / small bag)
      if (isCardHead) return /\b(pouch|purse|sack|bag)\b/.test(en) ? 'púyù' : 'puyù';
      if (/\b(pouch|purse|sack)\b/.test(en)) return 'púyù';
      return 'puyù';
    }
    case 'bana': {
      // bána (husband) vs banà (estimate / guess)
      if (isCardHead) return /\b(estimate|guess|reckon)\b/.test(en) ? 'banà' : 'bána';
      return 'bána';
    }
    case 'sakit': {
      // sakit (pain / sick / disease / hurt) vs sákit (suffering / hardship)
      if (isCardHead) return /\b(hardship|agony|suffer)\b/.test(en) && !/\b(pain|sick|ill|disease|ache|hurt)\b/.test(en) ? 'sákit' : 'sakit';
      return 'sakit';
    }
    case 'buhi': {
      // búhì (alive / live / support / pet) — Wolff uses búhì (38x)
      return 'búhì';
    }
    case 'inum': {
      // inum (drink) vs ínum (heavy drinking session) — Wolff Section 5.11: inum /ʔinúm/ 'drink' + (←) = ínum 'drink heavily'
      if (isCardHead) return /\b(heavy|session|booze|binge)\b/.test(en) ? 'ínum' : 'inum';
      if (/\b(drinking session|heavy drinking|spree)\b/.test(en)) return 'ínum';
      return 'inum';
    }
    case 'tulug': {
      // túlug (sleep) — Wolff uses matúlug/natúlug/túlug
      return 'túlug';
    }
    case 'himu': {
      // hímù (make / do / become)
      return 'hímù';
    }
    case 'sulti': {
      // sulti (talk / speak / say) — closed penult, unmarked in Wolff!
      return 'sulti';
    }
    case 'basahun': {
      // basáhun (be read — Wolff 5.13: bása + -un = basáhun)
      return 'basáhun';
    }
    case 'panahun': {
      return 'panahun';
    }
    case 'lulu': {
      return 'lúlu';
    }
    case 'tiyu': {
      return 'tiyù';
    }
    case 'tiya': {
      return 'tiyà';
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
];

const SUFFIXES = [
  'unun', 'anay', 'anan', 'han', 'hun', 'nan', 'nun', 'an', 'un', 'ay', 'ha', 'hi', 'a', 'i',
];

function createAccentuator(res) {
  const { wordforms, shiftRightDurative, shiftLeftPa } = res;

  // Lookup unambiguous single dominant form in Wolff wordforms
  function lookupWolffExact(folded) {
    const arr = wordforms[folded];
    if (!arr || !arr.length) return null;
    if (arr.length === 1) return arr[0][0];
    const total = arr.reduce((s, x) => s + x[1], 0);
    const [topForm, topCount] = arr[0];
    if (topCount / total >= 0.6) return topForm;
    // If top form has diacritics and second is plain unaccented typo/variant, still pick top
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
    // Split into vowel positions
    const vPos = [];
    for (let i = 0; i < folded.length; i++) {
      if (/[aiu]/.test(folded[i])) vPos.push(i);
    }
    if (vPos.length < 2) return false;
    const penIdx = vPos[vPos.length - 2];
    const ultIdx = vPos[vPos.length - 1];
    const between = folded.slice(penIdx + 1, ultIdx);
    // Open if 0 consonants (VV), 1 consonant (VCV), or 'ng' (treated as 1 phoneme /ŋ/)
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
        else if (kind === 'circ') chars[i] = ACCENT_MAP[base]?.acute || base;
        break;
      }
    }
    return chars.join('');
  }

  // Proper nouns (personal names & place names) excluded from automated Wolff diacritic stamping
  // so they never collide with common Cebuano words (e.g., Ana ≠ anà, Manila ≠ manílà, Rosa ≠ rúsa, Lito ≠ líto).
  const PROPER_NOUN_EXCLUSIONS = new Set([
    'ana', 'manila', 'jose', 'elena', 'rosa', 'rosag', 'lito', 'maria', 'pedro', 'juan',
    'tomas', 'carlos', 'ben', 'benito', 'nena', 'cruz', 'reyes', 'santos', 'garcia', 'mendoza',
    'diego', 'miguel', 'sofia', 'marco', 'mario', 'paolo', 'liza',
    'cebu', 'bohol', 'sugbo', 'davao', 'iloilo', 'leyte', 'negros', 'mindanao', 'carcar',
    'loon', 'baguio', 'luzon', 'visayas', 'panay', 'samar', 'bicol', 'albay', 'boracay',
    'palawan', 'kanlaon', 'mayon', 'guihulngan', 'tagbilaran', 'bayawan', 'iligan', 'batangas',
    'mactan', 'siquijor', 'camiguin', 'dumaguete', 'ormoc', 'tacloban', 'bacolod', 'cagayan',
  ]);
  const KINSHIP_TITLES = new Set([
    'nanay', 'tatay', 'mama', 'papa', 'lola', 'lolo', 'kuya', 'ate', 'tiyo', 'tiya', 'nang', 'nong', 'iya', 'iyo',
    'ginoo', 'ginoong', 'ginang', 'maestro', 'maestra', 'doktor', 'doktora', 'pari', 'manong', 'manang', 'inday', 'dodong',
  ]);

  // Main word accentuator: returns Wolff-accented version of `origWord` preserving modern o/e & case
  function accentWord(origWord, ctx = {}) {
    if (!origWord || origWord.length < 2) return origWord;
    // Skip pure numbers, acronyms (ALL CAPS >= 2), or obvious non-Cebuano abbreviations
    if (/^\d+$/.test(origWord) || (/^[A-Z]{2,}$/.test(origWord) && origWord.length <= 5)) return origWord;
    // Skip URLs or emails
    if (/[/@.]/.test(origWord)) return origWord;

    const cleanOrig = stripDiacritics(origWord);
    const origLower = cleanOrig.toLowerCase();
    const isCap = /^[A-Z]/.test(cleanOrig);
    const prevLower = (ctx.prev || '').toLowerCase();

    // Exclude capitalized proper nouns (personal names & place names) from automated diacritic stamping
    if (!ctx.isCardHead) {
      if (/^taga-([A-Z][a-z]+)$/.test(cleanOrig)) {
        const place = cleanOrig.slice(5).toLowerCase();
        if (PROPER_NOUN_EXCLUSIONS.has(place)) return cleanOrig;
      }
      if (isCap) {
        if (PROPER_NOUN_EXCLUSIONS.has(origLower)) return cleanOrig;
        if (/^(si|ni|kang)$/.test(prevLower) && !KINSHIP_TITLES.has(origLower)) {
          return cleanOrig;
        }
      }
    }

    const folded = foldWolff(cleanOrig);
    if (!folded || folded.length < 2) return cleanOrig;

    // 1. Homograph context resolution first
    const homo = resolveHomograph(folded, origLower, ctx);
    if (homo) {
      return applyVowelMarks(cleanOrig, extractVowelMarks(homo));
    }

    // 2. Direct Wolff wordform lookup (54,282 exact forms!)
    const exact = lookupWolffWithOrtho(folded);
    if (exact) {
      return applyVowelMarks(cleanOrig, extractVowelMarks(exact));
    }

    // 3. Linker-attached forms (-ng, -y, -g after vowel/n):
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
        const baseHit = resolveHomograph(lb.base, lb.base, ctx) || lookupWolffWithOrtho(lb.base);
        if (baseHit) {
          const adjusted = stripFinalGrave(baseHit) + lb.suf;
          return applyVowelMarks(cleanOrig, extractVowelMarks(adjusted));
        }
      }
    }

    // 4. Reduplicated words with hyphen (e.g. adlaw-adlaw, bata-bata, huna-huna, gamay-gamay)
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
        // Prefix + hyphen + root (e.g., nag-andam, pag-abot, mag-uuma, nag-istorya)
        if (PREFIXES.includes(p0f)) {
          const rAcc = accentWord(parts[1], ctx);
          // Check durative shift-right rule on nag-
          if ((p0f === 'nag' || p0f === 'mag' || p0f === 'gi') && shiftRightDurative.has(p1f)) {
            return `${parts[0]}-${stripDiacritics(parts[1])}`;
          }
          return `${parts[0]}-${rAcc}`;
        }
      }
    }

    // 5. Productive Wolff Morphophonemic Rules (Prefix + Root + Suffix)
    // 5a. Prefix + known Wolff root (no suffix)
    for (const pre of PREFIXES) {
      if (!folded.startsWith(pre)) continue;
      const stem = folded.slice(pre.length);
      if (stem.length < 3) continue;
      const rootHit = resolveHomograph(stem, stem, ctx) || lookupWolffWithOrtho(stem);
      if (rootHit) {
        // Apply Wolff Section 5.11 shift rules!
        if (/^(nag|mag|gi|gipa|nagpa)$/.test(pre) && shiftRightDurative.has(stem)) {
          // Shift right: drop acute on penult (like káun -> nagkaun, gikaun)
          const marks = extractVowelMarks(rootHit).map((m) => (m === 'acute' ? null : m));
          const preVowels = (pre.match(/[aiu]/g) || []).length;
          return applyVowelMarks(cleanOrig, [...new Array(preVowels).fill(null), ...marks]);
        }
        if (/^(pa|mupa|mipa|nipa|nagpa|magpa|pagpa|gipa|ipa)$/.test(pre) && shiftLeftPa.has(stem)) {
          // Shift left to penult of root (like lakat + pa-(←) -> palákat, mupalákat, pagpalákat)
          return applyVowelMarks(cleanOrig, shiftMarksOnPenult(folded));
        }
        // Default Section 5.11 rule: prefix preserves root's exact accent marks
        const preVowels = (pre.match(/[aiu]/g) || []).length;
        const rootMarks = extractVowelMarks(rootHit);
        return applyVowelMarks(cleanOrig, [...new Array(preVowels).fill(null), ...rootMarks]);
      }
    }

    // 5b. Suffix (-un/-on, -an, -han, -hun, -a, -i, -anan, -anay) with optional prefix
    for (const suf of SUFFIXES) {
      if (!folded.endsWith(suf) || folded.length - suf.length < 3) continue;
      const body = folded.slice(0, -suf.length);
      // Direct root + suffix (e.g., basa + hun, gamit + un, sulti + han, iskwila + han)
      let rootHit = lookupWolffWithOrtho(body);
      let matchedRootFold = body;
      if (!rootHit) {
        // Prefix + root + suffix (e.g., ka + tapus + an, ka + lahi + an, gi + sulti + han, gi + gamit + an)
        for (const pre of PREFIXES) {
          if (body.startsWith(pre) && body.length - pre.length >= 3) {
            const st = body.slice(pre.length);
            const h = lookupWolffWithOrtho(st);
            if (h) {
              rootHit = h;
              matchedRootFold = st;
              break;
            }
          }
        }
      }
      if (rootHit) {
        const rootMarks = extractVowelMarks(rootHit);
        const hasAcuteOrFinalGrave = rootMarks.some((m) => m === 'acute' || m === 'grave');
        // Wolff rule: if suffixed word has open penult AND root had a long vowel or final glottal stop,
        // stress/length lands on the new penult (acute); if penult is closed, unmarked!
        if (hasAcuteOrFinalGrave && isPenultOpen(folded)) {
          return applyVowelMarks(cleanOrig, shiftMarksOnPenult(folded));
        }
        return cleanOrig;
      }
    }

    // 5c. Infix -in- / -um- (e.g., binisayà, sinulat, gumíkan)
    if (/^[bcdfghklmnprstwy](?:in|um)[aiu]/.test(folded) && folded.length >= 5) {
      const deInf = folded[0] + folded.slice(3);
      const rootHit = lookupWolffWithOrtho(deInf);
      if (rootHit) {
        const rMarks = extractVowelMarks(rootHit);
        // Insert null mark for the infix vowel (position 0 of vowels)
        return applyVowelMarks(cleanOrig, [null, ...rMarks]);
      }
    }

    return cleanOrig;
  }

  function accentSentence(sentence, enContext = '') {
    if (!sentence || typeof sentence !== 'string') return sentence;
    // Tokenize preserving punctuation, whitespace, quotes, brackets
    const parts = sentence.split(/([\p{L}\p{M}]+(?:-[\p{L}\p{M}]+)*)/gu);
    // Collect word token indices for prev/next context lookup
    const wordPositions = [];
    for (let i = 0; i < parts.length; i++) {
      if (i % 2 === 1) wordPositions.push({ idx: i, norm: stripDiacritics(parts[i]).toLowerCase() });
    }
    for (let wi = 0; wi < wordPositions.length; wi++) {
      const { idx } = wordPositions[wi];
      const prev = wi > 0 ? wordPositions[wi - 1].norm : '';
      const next = wi + 1 < wordPositions.length ? wordPositions[wi + 1].norm : '';
      // Preserve contraction apostrophe prefix like 'ta, 'to, 'ni
      parts[idx] = accentWord(parts[idx], { prev, next, en: enContext, isCardHead: false });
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

  function looksEnglishChoice(str) {
    if (!str) return true;
    const s = str.toLowerCase();
    // Common English indicator words that don't appear in Cebuano sentences
    const enHits = (s.match(/\b(the|is|are|was|were|have|has|had|this|that|these|those|with|from|what|where|when|which|because|would|could|should|their|there|they|your|you're|don't|doesn't|isn't|aren't|first|meaning|particle|marker|verb|noun|pronoun|subject|object|focus|prefix|suffix|clause|sentence|expresses|indicates|softening|polite|plural|singular|inclusive|exclusive)\b/g) || []).length;
    return enHits >= 2;
  }

  for (const u of units) {
    if (Array.isArray(u.dialogue)) {
      for (const line of u.dialogue) {
        if (line.ceb) {
          const nc = accentSentence(line.ceb, line.en || '');
          if (nc !== line.ceb) { line.ceb = nc; gAccentCount++; }
        }
      }
    }
    if (Array.isArray(u.lessons)) {
      for (const les of u.lessons) {
        if (Array.isArray(les.patterns)) {
          for (const pat of les.patterns) {
            if (pat.ceb) {
              const nc = accentSentence(pat.ceb, pat.en || '');
              if (nc !== pat.ceb) { pat.ceb = nc; gAccentCount++; }
            }
          }
        }
        if (Array.isArray(les.questions)) {
          for (const q of les.questions) {
            const drill = (q.drillType || '').toLowerCase();
            const isCebChoices =
              drill.includes('dialogue completion') ||
              drill.includes('grammar construction') ||
              drill.includes('cloze') ||
              drill.includes('word order') ||
              drill.includes('final grammar') ||
              drill.includes('conjugation') ||
              drill.includes('affix') ||
              drill.includes('focus');

            // Accent quoted Cebuano in Cloze / Pattern Translation prompts: e.g. What is the accurate English meaning of "Lingkod usa, Bay."?
            if (q.prompt) {
              if (drill.includes('pattern translation') || drill.includes('cloze') || drill.includes('final grammar')) {
                const np = q.prompt.replace(/"([^"]+)"/g, (m, inner) => {
                  if (looksEnglishChoice(inner)) return m;
                  return `"${accentSentence(inner, q.prompt)}"`;
                });
                if (np !== q.prompt) { q.prompt = np; gAccentCount++; }
              }
            }
            if (Array.isArray(q.choices) && isCebChoices) {
              q.choices = q.choices.map((ch) => {
                if (typeof ch !== 'string' || looksEnglishChoice(ch)) return ch;
                const nc = accentSentence(ch, q.prompt || '');
                if (nc !== ch) gAccentCount++;
                return nc;
              });
            }
          }
        }
      }
    }
  }

  console.log(`   Accented ${gAccentCount.toLocaleString()} Cebuano grammar fields across ${units.length} units.`);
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
