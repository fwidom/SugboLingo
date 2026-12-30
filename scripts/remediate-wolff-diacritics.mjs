#!/usr/bin/env node
/**
 * Wolff (1972) Authoritative Diacritic Remediation Script for SugboLingo.
 *
 * Applies exact, context-aware John U. Wolff (1972) diacritics across:
 *   1. All 5,000 word card headwords + 15,000 sample sentences (public/index.html VOCAB_GZ_B64)
 *   2. All 50 grammar units (public/grammar-data.js: dialogues, patterns, Cebuano quiz items)
 *   3. All 128 cultural map markers (public/archipelago-data.js: phraseCeb)
 *   4. Gloss & dictionary display labels (public/sentence-gloss.js, public/wolff-dictionary.js)
 *
 * Rules enforced:
 *   - Preserves modern Cebuano 5-vowel orthography (o/e) while projecting Wolff's exact
 *     diacritic marks (acute = vowel length/penult stress, grave = word-final glottal stop).
 *   - Zero circumflexes (âêîôû).
 *   - Final grave dropped before linkers -ng / -g / -y (Wolff phonology: dakù -> dakong, ákò -> ákong).
 *   - Preserves authentic Wolff carons on Spanish/English loans (pastǒr, manedyěr, eksǎm).
 *   - Protects proper nouns and English loanwords from spurious accents.
 *   - Preserves all validate-linguistic-qa.mjs gates (5 minimal pairs, REQUIRED_CARDMAP_TARGETS, 0 dupes).
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import vm from 'node:vm';

const ROOT = path.resolve(import.meta.dirname, '..');

const stripDiac = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const cleanWolffHw = (hw) => hw.replace(/[₀₁₂₃₄₅₆₇₈₉]+$/g, '').trim();
const to3V = (s) => s.toLowerCase().replace(/o/g, 'u').replace(/e/g, 'i');
const normKey = (s) => to3V(stripDiac(s));

function diacSignature(word) {
  const out = [];
  for (const ch of word.toLowerCase()) {
    const nfd = ch.normalize('NFD');
    if (nfd.includes('\u0301')) out.push('A');
    else if (nfd.includes('\u0300')) out.push('G');
    else if (nfd.includes('\u0302')) out.push('C');
    else if (nfd.includes('\u030c')) out.push('K'); // caron
    else if (/[\u0300-\u036f]/.test(nfd)) out.push('O');
    else out.push('.');
  }
  return out.join('');
}

function projectWolffDiac(modernWord, wolffAccented, keepCase = true) {
  const mp = stripDiac(modernWord);
  const wp = stripDiac(wolffAccented);
  if (mp.length !== wp.length) return modernWord;
  const sig = diacSignature(wolffAccented);
  let res = '';
  for (let i = 0; i < mp.length; i++) {
    const ch = keepCase ? mp[i] : mp[i].toLowerCase();
    const mark = sig[i];
    if (mark === 'A') res += (ch + '\u0301').normalize('NFC');
    else if (mark === 'G') res += (ch + '\u0300').normalize('NFC');
    else if (mark === 'K') res += (ch + '\u030c').normalize('NFC');
    else res += ch;
  }
  return res;
}

function applyCase(src, targetLower) {
  if (!src) return targetLower;
  if (src === src.toUpperCase() && src !== src.toLowerCase()) return targetLower.toUpperCase();
  if (/^\p{Lu}/u.test(src)) return targetLower[0].toUpperCase() + targetLower.slice(1);
  return targetLower;
}

function dropFinalGrave(w) {
  if (!w) return w;
  const last = w.slice(-1).normalize('NFD');
  if (last.includes('\u0300')) {
    return w.slice(0, -1) + last.replace('\u0300', '').normalize('NFC');
  }
  return w;
}

// =========================================================================
// 1. LOAD WOLFF GROUND TRUTH (hw + sec[].h + wolff-wordforms.json)
// =========================================================================
const dict = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(ROOT, 'public/wolff-dict.bin'))).toString('utf8'));
const wfRaw = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/data/wolff-wordforms.json'), 'utf8'));

const wolffHwByKey = new Map();
function addWolffHeadword(rawStr) {
  if (!rawStr) return;
  for (const part of rawStr.split(/[,;]/)) {
    const hw = cleanWolffHw(part.trim()).replace(/^\*+/, '').trim();
    if (!hw || hw.includes(' ') || hw.startsWith('-') || hw.endsWith('-') || /\d/.test(hw)) continue;
    if (/[âêîôûāēīōū]/i.test(hw)) continue;
    const low = hw.toLowerCase();
    const k = normKey(low);
    if (!wolffHwByKey.has(k)) wolffHwByKey.set(k, new Set());
    wolffHwByKey.get(k).add(low);
  }
}

for (const e of dict.entries) {
  if (e.sup) continue;
  addWolffHeadword(e.hw);
  for (const sec of (e.sec || [])) {
    if (sec.h && !/^\d+$/.test(sec.h.trim())) addWolffHeadword(sec.h);
  }
}

const wfByKey = new Map();
for (const [plainKey, variants] of Object.entries(wfRaw)) {
  const k = to3V(plainKey);
  if (!wfByKey.has(k)) wfByKey.set(k, new Map());
  const m = wfByKey.get(k);
  for (const [form, count] of variants) {
    if (/[âêîôûāēīōū]/i.test(form)) continue;
    const f = form.toLowerCase();
    m.set(f, (m.get(f) || 0) + count);
  }
}

// =========================================================================
// 2. VERIFIED WOLFF CANONICAL OVERRIDES & CONTEXT DISAMBIGUATION
// =========================================================================

// Proper nouns / non-Cebuano words that must NEVER receive diacritics
const PROPER_NO_ACCENT = new Set([
  'pedro','maria','juan','jose','elena','rosa','rosag','lito','ana','carlos','miguel','luis',
  'marco','paolo','paulo','mateo','carlo','ben','jun','boy','nene','inday','dodong','dondon',
  'cebu','sugbo','bohol','leyte','negros','mindanao','davao','manila','iloilo','bacolod','ormoc',
  'tacloban','dumaguete','tagbilaran','cagayan','butuan','surigao','zamboanga','iligan','ozamiz',
  'colon','agusan','tanduay','tabogon','europa','kabisay','kadayawan','tnalak',"t'nalak",'tboli',"t'boli",
  'sinulog','ati-atihan','dinagyang','kaamulan','masskara','sandugo','pintados','buyogan','silay',
  'tagalog','filipino','english','spanish','visayas','luzon','america','japan','china','korea',
  'europe','asia','pacific','atlantic','camotes','bantayan','malapascua','moalboal','oslob','argao',
  'carcar','dalaguete','alcoy','sibonga','simala','badian','kawasan','alegria','tuburan','catmon',
  'liloan','consolacion','mandaue','lapu-lapu','mactan','talisay','minglanilla','naga','san','santa',
  'santo','carmen','panglao','loboc','baclayon','talibon','sagbayan','bilar','maribojoc','anda',
  'canlaon','bago','victorias','mambukal','sipaway','guihulngan','ilog','danjugan','hinunangan',
  'hindang','abuyog','tongonan','venado','apo','samal','sebu','malaybalay','bukidnon','siquijor',
  'camiguin','biliran','samar','panay','palawan','boracay','siargao','marawi','cotabato','koronadal',
  'cellphone','computer','internet','laptop','tablet','email','facebook','youtube','google','school',
  'teacher','doctor','nurse','police','market','hospital','church','hotel','restaurant','airport',
  'office','coffee','water','garden','party','family','happy','birthday','christmas','sorry','thank',
  'monday','tuesday','wednesday','thursday','friday','saturday','sunday','january','february',
  'march','april','may','june','july','august','september','october','november','december',
  'baseball','basketball','football','volleyball','tennis','jacket','shirt','shoes','jeans','shorts',
  'notebook','pencil','paper','plastic','bottle','table','chair','window','door','room','house',
  'extra','flát','flat','ice','cream','tourist','spot','painting','motor','jeepney','tricycle',
  'bus','taxi','train','plane','boat','ship','ticket','passport','visa','bank','store','shop',
  'cafe','bar','club','park','beach','resort','mall','plaza','street','road','bridge','tower',
  'museum','library','university','college','grade','class','exam','test','project','meeting',
  'report','video','photo','camera','music','movie','song','dance','game','team','club','group',
  'direktor','mayor','senator','governor','president','captain','general','chief','boss','sir','maam',
  'barangay','purok','sitio','municipio','munisipyo','probinsya','syudad','siyudad',
]);

// High-frequency unambiguous Wolff forms (modern 5-vowel spelling!)
const CANONICAL_MODERN = {
  // Pronouns & demonstratives (100% Wolff)
  'ako': null, // context-dependent: ako ("I") vs ákò ("mine")
  'akong': 'ákong', 'nako': 'nákò', 'kanako': 'kanákò', 'sakong': 'sákong',
  'ikaw': 'ikaw', 'ka': 'ka',
  'imo': 'ímo', 'imong': 'ímong', 'nimo': 'nímo', 'nimong': 'nímong', 'kanimo': 'kanímo',
  'siya': null, // context: siya ("he/she") vs síya ("chair")
  'iya': 'íya', 'iyang': 'íyang', 'niya': 'níya', 'kaniya': 'kaníya', 'iyaha': 'iyáha',
  'kita': null, // context: kita ("we incl") vs kítà ("see")
  'ta': 'ta', 'ato': 'átò', 'atong': 'átong', 'nato': 'nátò', 'kanato': 'kanátò', 'atoa': 'atóa',
  'kami': 'kami', 'mi': 'mi', 'amo': null, // context: ámò ("our excl"), ámo ("boss"), amò ("monkey")
  'among': 'ámong', 'namo': 'námò', 'kanamo': 'kanámò', 'amoa': 'amóa',
  'kamo': 'kamo', 'mo': 'mo', 'inyo': 'inyo', 'inyong': 'inyong', 'ninyo': 'ninyo', 'kaninyo': 'kaninyo', 'inyoha': 'inyóha',
  'sila': 'sila', 'ila': 'íla', 'ilang': 'ílang', 'nila': 'níla', 'kanila': 'kaníla', 'ilaha': 'iláha',
  'kini': 'kini', 'kining': 'kining', 'niini': 'niíni', 'niining': 'niíning', 'ining': 'íning',
  'kana': 'kanà', 'kanang': 'kanang', 'niana': 'niánà', 'nianang': 'niánang', 'ana': 'ánà',
  'kadto': 'kadto', 'kadtong': 'kadtong', 'niadto': 'niadto', 'niadtong': 'niadtong', 'kato': 'kato', 'katong': 'katong',
  'dinhi': 'dinhi', 'diri': 'diri', 'diha': 'dihà', 'didto': 'didto',
  'nia': 'nía', 'naa': 'náa', 'anaa': 'anáa', 'tua': 'túa', 'atua': 'atúa', 'dia': 'día', 'adia': 'adía',
  // Negators, particles, conjunctions, adverbs
  'dili': 'dílì', 'di': 'dì', 'wala': null, 'wa': 'wà', 'way': 'way', 'walay': 'walay',
  'ayaw': 'ayaw', 'unta': 'untà', 'unya': 'unyà', 'ugma': 'ugmà', 'karon': 'karon', 'karong': 'karong',
  'ganina': 'ganína', 'ganiha': 'ganíha', 'kagahapon': 'kagahápon', 'gahapon': 'gahápon', 'kagabii': 'kagabíi', 'gabii': 'gabíi',
  'maayo': 'maáyo', 'maayong': 'maáyong', 'kaayo': 'kaáyo', 'kaayong': 'kaáyong',
  'aduna': 'adúna', 'adunay': 'adúnay', 'duna': 'dúna', 'dunay': 'dúnay',
  'dako': 'dakò', 'dakong': 'dakong', 'dagko': 'dagkò', 'dagkong': 'dagkong',
  'gamay': 'gamay', 'gamayng': 'gamayng', 'daghan': 'daghan', 'daghang': 'daghang',
  'tanan': 'tanan', 'tanang': 'tanang', 'uban': 'uban', 'ubang': 'ubang',
  'mao': 'mao', 'maong': 'maong', 'maoy': 'maoy',
  'ngano': 'ngánu', 'nganong': 'ngánong', 'kinsa': 'kinsa', 'kinsay': 'kinsay', 'unsa': 'unsa', 'unsay': 'unsay',
  'hain': 'háin', 'kanus-a': 'kanus-a', 'giunsa': 'giunsa', 'unsaon': 'unsáon',
  'bisan': 'bísan', 'bisag': 'bísag', 'gihapon': 'gihápon', 'kanunay': 'kanúnay', 'usahay': 'usáhay',
  'dugay': 'dúgay', 'dali': 'dalì', 'dayon': 'dáyon', 'hapit': 'hápit', 'una': null, 'unang': 'únang',
  'gikan': 'gíkan', 'padulong': 'padúlong', 'paingon': 'paíngon', 'duol': 'dúol', 'layo': 'layò',
  'sulod': 'sulod', 'gawas': 'gawas', 'ibabaw': 'ibábaw', 'ilalom': 'ilálom', 'ilawom': 'iláwom', 'atubangan': 'atubángan', 'luyo': 'luyo', 'kilid': 'kílid', 'tunga': 'tungà', 'tungang': 'tungang',
  'tungod': 'tungod', 'alang': 'álang', 'para': 'pára', 'bahin': 'báhin', 'mahitungod': 'mahitungod', 'pinaagi': 'pinaági', 'sumala': 'sumálà', 'batok': 'bátok', 'kontra': 'kontra',
  'busa': 'búsà', 'apan': 'apan', 'pero': 'péro', 'kay': 'kay', 'kon': 'kon', 'kun': 'kun', 'aron': 'aron', 'samtang': 'samtang', 'hangtod': 'hangtod', 'sukad': 'sukad', 'human': 'human',
  'palihog': 'palíhog', 'palihug': 'palíhug', 'salamat': 'salámat', 'kumusta': 'kumusta', 'pasaylo': 'pasaylo', 'pasayloa': 'pasaylóa',
  'siguro': 'sigúro', 'tingali': 'tingáli', 'basin': 'básin', 'tinuod': 'tinúod', 'sakto': 'sakto', 'sayop': 'sayop', 'pwede': 'pwéde', 'mahimo': 'mahímò', 'kinahanglan': 'kinahanglan',
  'gusto': 'gusto', 'ganahan': 'ganáhan', 'buot': 'buot', 'lami': 'lamì', 'nindot': 'nindot', 'matahom': 'matahom', 'gwapa': 'gwápa', 'gwapo': 'gwápo',
  'tawo': 'táwo', 'tawong': 'táwong', 'katawhan': 'katawhan', 'bata': null, 'batang': 'bátang',
  'babaye': 'babáye', 'lalaki': 'laláki', 'inahan': 'inahan', 'amahan': 'amahan', 'nanay': 'nánay', 'tatay': 'tátay', 'mama': 'máma', 'papa': 'pápa', 'lolo': 'lólo', 'lola': 'lóla', 'kuya': 'kúya', 'ate': 'áte', 'igsoon': 'igsóon', 'asawa': 'asáwa', 'bana': 'bána', 'anak': 'anak', 'higala': 'higála', 'amigo': 'amígo', 'amiga': 'amíga', 'silingan': 'silíngan', 'bisita': 'bisíta', 'magtutudlo': 'magtutudlò', 'estudyante': 'estudyante', 'maestro': 'maestro', 'maestra': 'maestra', 'doktor': 'doktor', 'pamilya': 'pamilya', 'ginikanan': 'ginikánan',
  // Common nouns/verbs/adjs with well-established Wolff forms
  'balay': 'balay', 'kwarto': 'kwarto', 'kusina': 'kusína', 'kosina': 'kosína', 'lamesa': 'lamésa', 'lingkoranan': 'lingkoránan', 'lingkuranan': 'lingkuránan', 'bintana': 'bintánà', 'bentana': 'bentánà', 'pultahan': 'pultahan', 'salog': 'salog', 'atop': 'atop', 'higdaanan': 'higdaánan', 'kaldero': 'kaldéro', 'kaha': 'káhà', 'kalaha': 'kaláhà', 'plato': 'pláto', 'baso': 'báso', 'kutsara': 'kutsára', 'tinidor': 'tinidor', 'kutsilyo': 'kutsilyo',
  'tubig': 'túbig', 'pagkaon': 'pagkáon', 'kan-on': 'kan-on', 'bugas': 'bugas', 'isda': 'isdà', 'karne': 'karne', 'manok': 'manok', 'baboy': 'báboy', 'baka': 'báka', 'itlog': 'itlog', 'utan': 'útan', 'prutas': 'prútas', 'saging': 'ságing', 'mangga': 'mangga', 'lubi': 'lubi', 'kape': 'kape', 'gatas': 'gátas', 'tsaa': 'tsaa', 'pan': 'pán', 'asin': 'asin', 'asukal': 'asúkal', 'asukar': 'asúkar', 'suka': 'súkà', 'mantika': 'mantíkà', 'sili': 'síli', 'ahos': 'áhos', 'sibuyas': 'sibúyas', 'kamatis': 'kamátis',
  'sinina': 'sinínà', 'sapatos': 'sapátos', 'pantalon': 'pantalon', 'karsones': 'karsónes', 'bulsa': 'bulsa', 'kwarta': 'kwarta', 'salapi': 'salapì', 'pesos': 'pésos', 'presyo': 'presyo', 'merkado': 'merkádo', 'tindahan': 'tindáhan', 'eskwelahan': 'eskweláhan', 'eskuylahan': 'eskuylahan', 'opisina': 'opisína', 'ospital': 'ospital', 'simbahan': 'simbahan', 'lungsod': 'lungsod', 'dalan': 'dálan', 'karsada': 'karsáda', 'eskina': 'eskína', 'plasa': 'plása', 'parke': 'parke', 'baybayon': 'baybáyon', 'dagat': 'dágat', 'suba': 'subà', 'sapa': 'sapà', 'bukid': 'búkid', 'bungtod': 'bungtod', 'yuta': 'yútà', 'bato': 'bato', 'kahoy': 'káhoy', 'bulak': 'búlak', 'dahon': 'dáhon', 'bunga': 'búnga', 'tanom': 'tanom', 'hangin': 'hángin', 'ulan': 'ulan', 'adlaw': 'adlaw', 'bulan': 'búlan', 'buwan': 'búwan', 'bituon': 'bitúon', 'langit': 'lángit', 'kalibutan': 'kalibútan', 'panahon': 'panahon', 'oras': 'óras', 'tuig': 'túig', 'semana': 'semána', 'buntag': 'buntag', 'udto': 'udto', 'kilumkilom': 'kilumkilom',
  'libro': 'libro', 'libroha': 'libróha', 'papel': 'papel', 'lapis': 'lápis', 'bolpen': 'bolpen', 'klase': 'kláse', 'leksyon': 'leksyon', 'trabaho': 'trabáho', 'negosyo': 'negosyo', 'proyekto': 'proyekto', 'problema': 'probléma', 'balita': 'balítà', 'estorya': 'estorya', 'istorya': 'istorya', 'pulong': 'púlong', 'pinulongan': 'pinulongan', 'ngalan': 'ngálan', 'numero': 'numero', 'kolor': 'kolor', 'porma': 'porma', 'hitsura': 'hitsúra', 'balak': 'bálak', 'awit': 'áwit', 'kanta': 'kanta', 'sayaw': 'sayaw', 'duwa': 'dúwà', 'dula': 'dúlà', 'salida': 'salída', 'tela': 'téla',
  'init': 'ínit', 'bugnaw': 'bugnaw', 'tugnaw': 'tugnaw', 'limpyo': 'limpyo', 'hugaw': 'húgaw', 'bag-o': 'bag-o', 'bag-ong': 'bag-ong', 'daan': 'dáan', 'daang': 'dáang', 'karaan': 'karáan', 'karaang': 'karáang', 'taas': 'taas', 'mubo': 'mubò', 'lapad': 'lapad', 'hagip-ot': 'hagip-ot', 'bug-at': 'bug-at', 'gaan': 'gaan', 'kusog': 'kusog', 'hinay': 'hínay', 'paspas': 'paspas', 'lisod': 'lisod', 'sayon': 'sayon', 'mahal': 'mahal', 'barato': 'baráto', 'buhi': 'búhì', 'patay': 'patay', 'sakit': 'sakit', 'kapoy': 'kápoy', 'gutom': 'gútom', 'uhaw': 'uhaw', 'busog': 'busog', 'malipayon': 'malipáyon', 'masulub-on': 'masulub-on', 'malinawon': 'malináwon', 'kalinaw': 'kalínaw', 'gugma': 'gugma', 'nahigugma': 'nahigugma', 'hadlok': 'hadlok', 'nahadlok': 'nahadlok', 'suko': 'sukò', 'nasuko': 'nasukò', 'ulaw': 'ulaw', 'naulaw': 'naulaw', 'puti': 'putì', 'itom': 'itom', 'pula': 'pula', 'asul': 'asul', 'berde': 'berde', 'dalag': 'dalag', 'lunhaw': 'lunhaw', 'tam-is': 'tam-is', 'aslom': 'aslom', 'parat': 'parat', 'pait': 'pait', 'halang': 'halang',
  'iro': 'irò', 'iring': 'iring', 'langgam': 'langgam', 'kabaw': 'kábaw', 'kabayo': 'kabáyò', 'kanding': 'kanding', 'ilaga': 'ilagà', 'halas': 'hálas', 'tiki': 'tikì', 'lamok': 'lamok', 'langaw': 'lángaw', 'hulmigas': 'hulmígas', 'pawikan': 'pawíkan', 'siloy': 'síloy', 'tribo': 'tríbo', 'balete': 'baléte',
  // Common verbs & exact Wolff forms (fixing spurious acutes too!)
  'kaon': 'káon', 'mokaon': 'mokáon', 'mikaon': 'mikáon', 'nikaon': 'nikáon', 'nagkaon': 'nagkaon', 'magkaon': 'magkaon', 'gikaon': 'gikaon', 'kan-a': 'kan-a', 'nakakaon': 'nakakaon', 'makakaon': 'makakaon',
  'inom': 'inom', 'moinom': 'moinom', 'miinom': 'miinom', 'niinom': 'niinom', 'nag-inom': 'nag-ínom', 'mag-inom': 'mag-ínom', 'giinom': 'giinom', 'imna': 'imna', 'imnon': 'imnon',
  'tulog': 'túlog', 'matulog': 'matúlog', 'natulog': 'natúlog', 'nagtulog': 'nagtúlog', 'pagtulog': 'pagtúlog', 'katulog': 'katúlog', 'gipatulog': 'gipatúlog',
  'lakaw': 'lakaw', 'molakaw': 'molakaw', 'milakaw': 'milakaw', 'nilakaw': 'nilakaw', 'naglakaw': 'naglakaw', 'maglakaw': 'maglakaw', 'paglakaw': 'paglakaw',
  'adto': 'adto', 'moadto': 'moadto', 'miadto': 'miadto', 'niadto': 'niadto', 'nag-adto': 'nag-adto', 'mag-adto': 'mag-adto', 'giadto': 'giadto', 'pag-adto': 'pag-adto',
  'anhi': 'anhi', 'moanhi': 'moanhi', 'mianhi': 'mianhi', 'nianhi': 'nianhi', 'ari': 'ari',
  'abot': 'abot', 'moabot': 'moabot', 'miabot': 'miabot', 'niabot': 'niabot', 'pag-abot': 'pag-abot',
  'uli': 'ulì', 'mouli': 'moulì', 'miuli': 'miulì', 'niuli': 'niulì', 'nag-uli': 'nag-ulì', 'pag-uli': 'pag-ulì', 'iuli': 'iulì', 'giuli': 'giulì', 'makauli': 'makaulì',
  'palit': 'palit', 'mopalit': 'mopalit', 'mipalit': 'mipalit', 'nipalit': 'nipalit', 'nagpalit': 'nagpalit', 'magpalit': 'magpalit', 'gipalit': 'gipalit', 'paliton': 'paliton', 'palita': 'palita', 'palitan': 'palitan', 'pagpalit': 'pagpalit', 'nakapalit': 'nakapalit', 'makapalit': 'makapalit',
  'hatag': 'hátag', 'mohatag': 'mohátag', 'mihatag': 'mihátag', 'nihatag': 'nihátag', 'naghatag': 'naghátag', 'maghatag': 'maghátag', 'gihatag': 'gihátag', 'ihatag': 'ihátag', 'hatagan': 'hatágan', 'gihatagan': 'gihatágan', 'hatagi': 'hatági', 'paghatag': 'paghátag',
  'kuha': 'kúhà', 'mokuha': 'mokúhà', 'mikuha': 'mikúhà', 'nikuha': 'nikúhà', 'nagkuha': 'nagkúhà', 'magkuha': 'magkúhà', 'gikuha': 'gikúhà', 'kuhaa': 'kuháa', 'kuhaon': 'kuháon', 'nakuha': 'nakúhà', 'makuha': 'makúhà', 'pagkuha': 'pagkúhà',
  'himo': 'hímò', 'mohimo': 'mohímò', 'mihimo': 'mihímò', 'nihimo': 'nihímò', 'naghimo': 'naghímò', 'maghimo': 'maghímò', 'gihimo': 'gihímò', 'himoa': 'himóa', 'himoon': 'himóon', 'nahimo': 'nahímò', 'nahimong': 'nahímong', 'paghimo': 'paghímò',
  'buhat': 'búhat', 'mobuhat': 'mobúhat', 'nagbuhat': 'nagbúhat', 'magbuhat': 'magbúhat', 'gibuhat': 'gibúhat', 'buhata': 'buháta', 'buhaton': 'buháton', 'pagbuhat': 'pagbúhat',
  'sulti': 'sulti', 'mosulti': 'mosulti', 'misulti': 'misulti', 'nisulti': 'nisulti', 'nagsulti': 'nagsulti', 'magsulti': 'magsulti', 'gisulti': 'gisulti', 'isulti': 'isulti', 'sultihi': 'sultíhi', 'gisultihan': 'gisultíhan', 'pagsulti': 'pagsulti',
  'ingon': 'ingon', 'miingon': 'miingon', 'niingon': 'niingon', 'nag-ingon': 'nag-ingon', 'giingon': 'giingon', 'giingnan': 'giingnan', 'ingna': 'ingna',
  'pangutana': 'pangutána', 'nangutana': 'nangutána', 'mangutana': 'mangutána', 'gipangutana': 'gipangutána', 'tubag': 'tubag', 'motubag': 'motubag', 'mitubag': 'mitubag', 'nitubag': 'nitubag', 'gitubag': 'gitubag',
  'basa': null, 'mobasa': 'mobása', 'mibasa': 'mibása', 'nibasa': 'nibása', 'nagbasa': 'nagbása', 'magbasa': 'magbása', 'gibasa': 'gibása', 'basaha': 'basáha', 'basahon': 'basáhon', 'pagbasa': 'pagbása', 'nakabasa': 'nakabása', 'makabasa': 'makabása', 'pagkabasa': 'pagkabása', 'mabasa': null,
  'sulat': 'sulat', 'mosulat': 'mosulat', 'misulat': 'misulat', 'nisulat': 'nisulat', 'nagsulat': 'nagsulat', 'magsulat': 'magsulat', 'gisulat': 'gisulat', 'isulat': 'isulat', 'sulati': 'sulati', 'pagsulat': 'pagsulat',
  'tan-aw': 'tan-aw', 'motan-aw': 'motan-aw', 'mitan-aw': 'mitan-aw', 'nitan-aw': 'nitan-aw', 'nagtan-aw': 'nagtan-aw', 'magtan-aw': 'magtan-aw', 'gitan-aw': 'gitan-aw', 'tan-awa': 'tan-áwa', 'tan-awon': 'tan-áwon',
  'paminaw': 'pamínaw', 'maminaw': 'mamínaw', 'naminaw': 'namínaw', 'paminawa': 'pamináwa', 'gipaminaw': 'gipamínaw', 'nagpaminaw': 'nagpamínaw',
  'dungog': 'dungog', 'nakadungog': 'nakadungog', 'makadungog': 'makadungog', 'nadungog': 'nadungog', 'madungog': 'madungog', 'nadunggan': 'nadunggan', 'madunggan': 'madunggan',
  'tawag': 'tawag', 'motawag': 'motawag', 'mitawag': 'mitawag', 'nitawag': 'nitawag', 'nagtawag': 'nagtawag', 'magtawag': 'magtawag', 'gitawag': 'gitawag', 'tawga': 'tawga', 'tawgon': 'tawgon', 'pagtawag': 'pagtawag',
  'tuon': 'tuon', 'magtuon': 'magtuon', 'nagtuon': 'nagtuon', 'pagtuon': 'pagtuon', 'gitun-an': 'gitun-an', 'tun-an': 'tun-an', 'tun-i': 'tun-i',
  'trabaho': 'trabáho', 'nagtrabaho': 'nagtrabáho', 'magtrabaho': 'magtrabáho', 'motrabaho': 'motrabáho', 'pagtrabaho': 'pagtrabáho',
  'luto': 'lútò', 'magluto': 'maglútò', 'nagluto': 'naglútò', 'moluto': 'molútò', 'giluto': 'gilútò', 'lutoa': 'lutóa', 'lutoon': 'lutóon', 'pagluto': 'paglútò', 'maluto': 'malútò', 'naluto': 'nalútò',
  'puyo': 'puyò', 'nagpuyo': 'nagpuyò', 'magpuyo': 'magpuyò', 'mopuyo': 'mopuyò', 'mipuyo': 'mipuyò', 'nipuyo': 'nipuyò', 'pagpuyo': 'pagpuyò',
  'lingkod': 'lingkod', 'molingkod': 'molingkod', 'milingkod': 'milingkod', 'nilingkod': 'nilingkod', 'naglingkod': 'naglingkod', 'maglingkod': 'maglingkod', 'paglingkod': 'paglingkod',
  'tindog': 'tindog', 'motindog': 'motindog', 'mitindog': 'mitindog', 'nitindog': 'nitindog', 'nagtindog': 'nagtindog', 'magtindog': 'magtindog',
  'dagan': 'dágan', 'modagan': 'modágan', 'midagan': 'midágan', 'nidagan': 'nidágan', 'nagdagan': 'nagdágan', 'magdagan': 'magdágan', 'pagdagan': 'pagdágan',
  'sakay': 'sakay', 'mosakay': 'mosakay', 'misakay': 'misakay', 'nisakay': 'nisakay', 'nagsakay': 'nagsakay', 'magsakay': 'magsakay', 'nakasakay': 'nakasakay', 'sakyanan': 'sakyanan',
  'tabang': 'tábang', 'motabang': 'motábang', 'mitabang': 'mitábang', 'nitabang': 'nitábang', 'nagtabang': 'nagtábang', 'magtabang': 'magtábang', 'gitabangan': 'gitabángan', 'tabangi': 'tabángi', 'pagtabang': 'pagtábang', 'nagpatabang': 'nagpatábang',
  'gamit': 'gámit', 'mogamit': 'mogámit', 'migamit': 'migámit', 'nigamit': 'nigámit', 'naggamit': 'naggámit', 'maggamit': 'maggámit', 'gigamit': 'gigámit', 'gamita': 'gamíta', 'gamiton': 'gamíton', 'paggamit': 'paggámit', 'pagkagamit': 'pagkagámit',
  'human': 'human', 'mahuman': 'mahuman', 'nahuman': 'nahuman', 'pagkahuman': 'pagkahuman', 'humanon': 'humánon',
  'sugod': 'súgod', 'mosugod': 'mosúgod', 'misugod': 'misúgod', 'nisugod': 'nisúgod', 'nagsugod': 'nagsúgod', 'magsugod': 'magsúgod', 'gisugdan': 'gisugdan', 'pagsugod': 'pagsúgod',
  'hunong': 'húnong', 'mohunong': 'mohúnong', 'mihunong': 'mihúnong', 'nihunong': 'nihúnong', 'naghunong': 'naghúnong', 'nahunong': 'nahúnong',
  'hulat': 'hulat', 'maghulat': 'maghulat', 'naghulat': 'naghulat', 'mohulat': 'mohulat', 'gihulat': 'gihulat', 'hulata': 'huláta',
  'pangita': 'pangítà', 'nangita': 'nangítà', 'mangita': 'mangítà', 'gipangita': 'gipangítà', 'mapangita': 'mapangítà', 'makakita': 'makakità', 'nakakita': 'nakakità', 'makita': 'makítà', 'nakita': 'nakítà', 'nakit-an': 'nakit-an', 'makit-an': 'makit-an', 'pagkakita': 'pagkakità', 'makigkita': 'makigkita', 'nakigkita': 'nakigkita',
  'hibalo': 'hibalo', 'kahibalo': 'kahibalo', 'kabalo': 'kabalo', 'makahibalo': 'makahibalo', 'nakahibalo': 'nakahibalo', 'makabalo': 'makabalo', 'nakabalo': 'nakabalo', 'gipahibalo': 'gipahibalo', 'ipahibalo': 'ipahibalo',
  'sabot': null, 'makasabot': 'makasabot', 'nakasabot': 'nakasabot', 'mosabot': 'mosabot', 'misabot': 'misabot', 'pagsabot': 'pagsabot', 'pasabot': 'pasabot', 'gipasabot': 'gipasabot', 'nagpasabot': 'nagpasabot', 'pagpasabot': 'pagpasabot', 'gipasabut': 'gipasabut',
  'atiman': 'atiman', 'giatiman': 'giatiman', 'nag-atiman': 'nag-atiman', 'mag-atiman': 'mag-atiman', 'pag-atiman': 'pag-atiman',
  'higayon': 'higayon', 'nakahigayon': 'nakahigayon', 'gipahigayon': 'gipahigayon', 'ipahigayon': 'ipahigayon', 'pagpahigayon': 'pagpahigayon',
  'pangandoy': 'pangandoy', 'gipangandoy': 'gipangandoy', 'nangandoy': 'nangandoy', 'mangandoy': 'mangandoy',
  'pahuway': 'pahúway', 'nagpahuway': 'nagpahúway', 'magpahuway': 'magpahúway', 'mopahuway': 'mopahúway', 'pagpahuway': 'pagpahúway', 'gipahuway': 'gipahúway', 'mopahulay': 'mopahúlay',
  'apohan': 'apohan', 'mangingisda': 'mangingisdà', 'kabuntagon': 'kabuntágon', 'panaghigalaay': 'panaghigalaay', 'giampingan': 'giampíngan', 'nag-agas': 'nag-agas',
  'nagpabukal': 'nagpabúkal', 'nagtigom': 'nagtígom', 'magtigom': 'magtígom', 'gidapit': 'gidápit', 'nagdawat': 'nagdáwat', 'modawat': 'modáwat', 'gidawat': 'gidáwat',
  'nihilak': 'nihílak', 'mohilak': 'mohílak', 'naghilak': 'naghílak', 'maghilak': 'maghílak', 'nipahiyom': 'nipahíyom', 'naglibot': 'naglíbot', 'niaging': 'niáging',
  'gisubay': 'gisúbay', 'magsalig': 'magsálig', 'nagsalig': 'nagsálig', 'nibutyag': 'nibutyag', 'pagluwas': 'pagluwas', 'gipaligid': 'gipalígid', 'makaligid': 'makalígid',
  'nibiyà': 'nibíyà', 'nibiya': 'nibíyà', 'nimata': 'nimata', 'tatawng': 'tátawng', 'gilatid': 'gilátid', 'ikalima': 'ikalima', 'naasoyng': 'naásoyng',
  'mahinay': 'mahínay', 'modumala': 'modumála', 'nagdumala': 'nagdumála', 'napadulong': 'napadúlong', 'nikamang': 'nikámang', 'nilangoy': 'nilangoy', 'pagsakop': 'pagsakop',
  'kalambigit': 'kalambígit', 'pag-ubog': 'pag-úbog', 'mag-asawa': 'mag-asáwa', 'nakasamad': 'nakasámad', 'pagdahili': 'pagdahílì', 'paglambo': 'paglambò', 'molambo': 'molambò',
  'masuta': 'masútà', 'nasuta': 'nasútà', 'pagpasa': 'pagpása', 'gipasa': 'gipása', 'kahana': 'kahanà', 'kasibot': 'kasíbot', 'nibangon': 'nibángon', 'nitubo': 'nitúbò',
  'nilabay': 'nilabay', 'naila': 'naila', 'tahong': 'tàhong', 'palami': 'palamì', 'ikak': 'ikák', 'gilaay': 'giláay', 'nanghugas': 'nanghúgas', 'tag-usa': 'tag-usa', 'labha': 'labha',
  // Days of week & numbers
  'lunes': 'Lúnes', 'martes': 'Martes', 'miyerkoles': 'Miyérkoles', 'miyerkules': 'Miyérkules', 'huwebes': 'Huwébes', 'biyernes': 'Biyernes', 'sabado': 'Sabado', 'dominggo': 'Dominggo',
  'duha': 'duha', 'upat': 'upat', 'lima': 'lima', 'unom': 'unom', 'walo': 'walo', 'siyam': 'siyam', 'napulo': 'napúlò',
};

// Context-sensitive minimal-pair resolver (for grammar units + ambiguous tokens!)
function disambiguateToken(plainLower, prevLower, nextLower, enLower) {
  switch (plainLower) {
    case 'ako':
      // ákò = possessive "mine" (after sa/ni/ang or before ni/na/kini/kana, or EN has "mine")
      if (/\bmine\b/.test(enLower) && !/\bi\b/.test(enLower.replace(/\bmine\b/g, ''))) return 'ákò';
      if (['sa', 'kang', 'kining', 'kanang', 'ang'].includes(prevLower) && ['ni', 'na', 'kini', 'kanà', 'kadto', ''].includes(nextLower)) return 'ákò';
      return 'ako';
    case 'siya':
      if (/\bchair\b|\bseat\b/.test(enLower) && !/\b(he|she|him|her)\b/.test(enLower)) return 'síya';
      return 'siya';
    case 'wala':
      if (/\bleft\b/.test(enLower) && (prevLower === 'sa' || prevLower === 'ug' || prevLower === 'og' || /\bturn left|on the left|to the left|left side|left hand\b/.test(enLower))) return 'wala';
      return 'walà';
    case 'basa':
      if (/\bwet\b|\bdamp\b|\bsoak/.test(enLower)) return 'basà';
      return 'bása';
    case 'tuo':
      if (/\bright\b/.test(enLower) && !/\bbelieve|think|faith|trust\b/.test(enLower)) return 'tuo';
      return 'túo';
    case 'puno':
      if (/\btree\b|\btrunk\b|\bchief\b|\bhead\b|\badd\b/.test(enLower)) return 'púnò';
      return 'punò';
    case 'piso':
      if (/\bchick\b/.test(enLower)) return 'pisò';
      return 'píso';
    case 'kita':
      if (/\bsee\b|\bfind\b|\bsaw\b|\bfound\b|\bmeet\b|\bincome\b|\bearning/.test(enLower) && !/\bwe\b|\bus\b/.test(enLower)) return 'kítà';
      if (prevLower === 'mag' || prevLower === 'nag' || prevLower === 'pag') return 'kítà';
      return 'kita';
    case 'usa':
      if (/\b(for a while|a moment|first|before|wait|yet)\b/.test(enLower) && !/\b(one|a |an )\b/.test(enLower)) return 'úsà';
      if (['hulat', 'palihog', 'palíhog', 'dili', 'dílì', 'ayaw', 'kadiyot', 'puyo', 'puyò', 'lingkod', 'pahulay', 'pahuway', 'pahúway', 'kaon', 'káon'].includes(prevLower)) return 'úsà';
      if (nextLower === 'ka') return 'usa';
      return 'usa';
    case 'hapon':
      if (/\bjapan/.test(enLower)) return 'hapon';
      return 'hápon';
    case 'tulo':
      if (/\bdrip|drop|leak/.test(enLower)) return 'túlò';
      return 'tulo';
    case 'pito':
      if (/\bwhistle/.test(enLower)) return 'píto';
      return 'pito';
    case 'pila':
      if (/\bline\b|\bqueue\b/.test(enLower) && !/\bhow (many|much)\b/.test(enLower)) return 'píla';
      return 'pila';
    case 'asa':
      if (/\bhope\b|\brely\b/.test(enLower) && !/\bwhere\b/.test(enLower)) return 'asa';
      return 'ása';
    case 'amo':
      if (/\bmonkey\b/.test(enLower)) return 'amò';
      if (/\bboss\b|\bmaster\b|\bemployer\b/.test(enLower) && !/\bour\b|\bus\b/.test(enLower)) return 'ámo';
      return 'ámò';
    case 'bata':
      if (/\brobe\b|\bbathrobe\b/.test(enLower)) return 'báta';
      return 'bátà';
    case 'una':
      if (prevLower === 'ala') return 'úna';
      return 'únà';
    case 'sabot':
      if (/\bagree|appointment|arrangement|deal\b/.test(enLower)) return 'sábot';
      return 'sabot';
    case 'ayo':
      if (/\bhaggle|bargain/.test(enLower)) return 'ayò';
      return 'áyo';
    case 'baho':
      return 'bahò';
    case 'pako':
      if (/\bfern\b/.test(enLower)) return 'pako';
      return 'pakò';
    case 'pulo':
      if (/\bshirt\b|\bhandle\b/.test(enLower)) return 'púlo';
      return 'pulò';
    case 'polo':
      if (/\bisland\b/.test(enLower)) return 'polò';
      return 'pólo';
    case 'hilo':
      if (/\bthread\b|\byarn\b|\bstring\b/.test(enLower)) return 'hílo';
      return 'hilo';
    case 'tubo':
      if (/\bpipe\b|\btube\b/.test(enLower)) return 'túbo';
      if (/\bsugarcane\b/.test(enLower)) return 'tubo';
      return 'túbò';
    case 'labay':
      if (/\bthrow\b|\bdiscard\b|\btrash\b|\bgarbage\b|\bbin\b/.test(enLower)) return 'lábay';
      return 'labay';
    case 'paso':
      if (/\bburn\b|\bscald\b/.test(enLower)) return 'pásò';
      return 'páso';
    case 'luna':
      if (/\bcanvas\b|\bpaint/.test(enLower)) return 'lúna';
      return 'lunà';
    case 'tika':
      if (/\bsticky\b/.test(enLower)) return 'tíka';
      return 'tika';
    case 'laya':
      if (/\bnet\b|\bfish/.test(enLower)) return 'láya';
      if (/\bdried\b|\bwither/.test(enLower)) return 'láyà';
      return 'láya';
    case 'tali':
      if (/\bbetween\b|\btie\b|\bbind\b/.test(enLower)) return 'tálì';
      return 'tali';
    case 'silag':
      if (/\benvy|envious|jealous|hatred/.test(enLower)) return 'sílag';
      return 'silag';
    case 'dapit':
      if (/\binvite/.test(enLower)) return 'dápit';
      return 'dapit';
    case 'abaga':
      if (/\bsweet potato/.test(enLower)) return 'abaga';
      return 'abága';
    case 'alagad':
      if (/\bservant\b|\bserve\b|\bserved\b/.test(enLower)) return 'alágad';
      return 'alagad';
    case 'sala':
      if (/\bliving room\b|\bhall\b|\bparlor\b|\blounge\b/.test(enLower)) return 'sála';
      return 'salà';
    case 'tabi':
      if (/\bexcuse\b|\bpardon\b|\bpassing\b/.test(enLower)) return 'tábì';
      return 'tabì';
    case 'mabasa':
      if (/\bwet\b|\bdamp\b|\bsoak/.test(enLower)) return 'mabasà';
      return 'mabása';
    default:
      return null;
  }
}

const PREFIXES = [
  'ginapang', 'ginapa', 'gipang', 'gipaka', 'nagpang', 'magpang', 'pagpang',
  'makapang', 'nakapang', 'nagpaka', 'magpaka', 'pagpaka', 'gikapa',
  'nagpa', 'magpa', 'pagpa', 'pagka', 'makig', 'nakig', 'pakig', 'maka', 'naka', 'gika',
  'gipa', 'mopa', 'mipa', 'nipa', 'mang', 'nang', 'pang', 'mapa', 'napa',
  'nag', 'mag', 'pag', 'gin', 'ika', 'mo', 'mi', 'ni', 'gi', 'ma', 'na', 'ka', 'pa',
];

// Look up the best Wolff-accented modern form for a single unaccented/accented token
function accentuateToken(rawWord, isSentenceStart, prevLower, nextLower, enLower) {
  if (!rawWord || rawWord.length <= 1) return rawWord;
  const plain = stripDiac(rawWord);
  const plainLower = plain.toLowerCase();

  // Preserve authentic Wolff carons (eksǎm, pastǒr, manedyěr, gikondenǎr, etc.)
  if (/[ǎěǐǒǔ]/i.test(rawWord)) return rawWord;

  // Check Proper Noun protection
  if (PROPER_NO_ACCENT.has(plainLower)) {
    return plain; // Strip any spurious accent on proper nouns!
  }
  const isCapMid = !isSentenceStart && /^\p{Lu}/u.test(rawWord);
  // Common capitalized Cebuano words allowed mid-sentence (kinship, days, geographic common nouns)
  const ALLOWED_CAP_CEB = new Set(['nanay','tatay','mama','papa','lolo','lola','kuya','ate','lunes','martes','miyerkoles','miyerkules','huwebes','biyernes','sabado','dominggo','danaw','bukid','suba','pilipinas','tinagalog','bisaya','sugboanon','sinugboanon','ginoo','diyos','dios','panginoon','santo']);
  if (isCapMid && !ALLOWED_CAP_CEB.has(plainLower)) {
    // Unknown mid-sentence proper noun -> keep unaccented plain!
    return plain;
  }

  // 1. Disambiguated minimal pairs
  const dis = disambiguateToken(plainLower, prevLower, nextLower, enLower);
  if (dis) return applyCase(rawWord, dis);

  // 2. Explicit canonical modern Wolff dictionary
  if (Object.prototype.hasOwnProperty.call(CANONICAL_MODERN, plainLower) && CANONICAL_MODERN[plainLower]) {
    const target = CANONICAL_MODERN[plainLower];
    // Preserve title case if canonical has uppercase (e.g. Huwébes), else match source case
    if (/^\p{Lu}/u.test(target) && isCapMid) return target;
    return applyCase(rawWord, target.toLowerCase());
  }

  // 3. Direct Wolff wordforms / headwords lookup
  const k = to3V(plainLower);
  const wfMap = wfByKey.get(k);
  const hwSet = wolffHwByKey.get(k);

  if (wfMap && wfMap.size > 0) {
    const sorted = [...wfMap.entries()].sort((a, b) => b[1] - a[1]);
    const topForm = sorted[0][0];
    const topCount = sorted[0][1];
    // Only project if unambiguous OR dominant (>= 70% of occurrences) and same length
    const totalCount = sorted.reduce((s, x) => s + x[1], 0);
    if (stripDiac(topForm).length === plainLower.length && (sorted.length === 1 || topCount / totalCount >= 0.65)) {
      // Do NOT inject rare carons onto ordinary words if rawWord didn't have one
      const projected = projectWolffDiac(plainLower, topForm.replace(/ǎ/g,'a').replace(/ě/g,'e').replace(/ǐ/g,'i').replace(/ǒ/g,'o').replace(/ǔ/g,'u'), false);
      return applyCase(rawWord, projected);
    }
  }
  if (hwSet && hwSet.size === 1) {
    const hw = [...hwSet][0];
    if (stripDiac(hw).length === plainLower.length) {
      const projected = projectWolffDiac(plainLower, hw.replace(/ǎ/g,'a').replace(/ě/g,'e').replace(/ǐ/g,'i').replace(/ǒ/g,'o').replace(/ǔ/g,'u'), false);
      return applyCase(rawWord, projected);
    }
  }

  // 4. Linker stripping (-ng, -g, -y) -> Wolff base + drop final grave
  const linkers = [];
  if (plainLower.endsWith('ng') && plainLower.length > 4) linkers.push([plainLower.slice(0, -2), 'ng']);
  else if ((plainLower.endsWith('g') || plainLower.endsWith('y')) && plainLower.length > 4) linkers.push([plainLower.slice(0, -1), plainLower.slice(-1)]);
  for (const [base, lnk] of linkers) {
    const bk = to3V(base);
    const bWf = wfByKey.get(bk);
    const bHw = wolffHwByKey.get(bk);
    let cand = null;
    if (bWf && bWf.size > 0) {
      const sorted = [...bWf.entries()].sort((a, b) => b[1] - a[1]);
      const tot = sorted.reduce((s, x) => s + x[1], 0);
      if (sorted[0][1] / tot >= 0.7 && stripDiac(sorted[0][0]).length === base.length) cand = sorted[0][0];
    } else if (bHw && bHw.size === 1) {
      const h = [...bHw][0];
      if (stripDiac(h).length === base.length) cand = h;
    }
    if (cand) {
      const projBase = dropFinalGrave(projectWolffDiac(base, cand.replace(/ǎ/g,'a').replace(/ě/g,'e').replace(/ǐ/g,'i').replace(/ǒ/g,'o').replace(/ǔ/g,'u'), false));
      return applyCase(rawWord, projBase + lnk);
    }
  }

  // 5. Prefix stripping for derived forms not directly in Wolff wordforms
  // Keep rawWord if it already matches a known Wolff stress-shifted compound (like paábot, palábi, pasáka)
  if (/^(gi|nag|mag|pag|mo|mi|ni|ma|na|maka|naka)?(paábot|palábi|pahúway|pasáka)/i.test(rawWord)) {
    return rawWord;
  }
  for (const pfx of PREFIXES) {
    let stem = null, used = null;
    if (plainLower.startsWith(pfx + '-') && plainLower.length - pfx.length - 1 >= 3) {
      stem = plainLower.slice(pfx.length + 1);
      used = pfx + '-';
    } else if (plainLower.startsWith(pfx) && plainLower.length - pfx.length >= 4) {
      stem = plainLower.slice(pfx.length);
      used = pfx;
    }
    if (!stem) continue;
    const sk = to3V(stem);
    const sHw = wolffHwByKey.get(sk);
    if (sHw && sHw.size === 1) {
      const h = [...sHw][0];
      if (stripDiac(h).length === stem.length) {
        const projStem = projectWolffDiac(stem, h.replace(/ǎ/g,'a').replace(/ě/g,'e').replace(/ǐ/g,'i').replace(/ǒ/g,'o').replace(/ǔ/g,'u'), false);
        return applyCase(rawWord, used + projStem);
      }
    }
  }

  return rawWord;
}

function accentuateSentence(cebText, enText = '') {
  if (!cebText) return cebText;
  const enLower = (enText || '').toLowerCase();
  // Tokenize keeping separators intact
  const parts = [];
  const re = /[\p{L}]+(?:[-'’][\p{L}]+)*/gu;
  let last = 0, m;
  const tokIndices = [];
  while ((m = re.exec(cebText)) !== null) {
    if (m.index > last) parts.push({ isWord: false, text: cebText.slice(last, m.index) });
    const isStart = m.index === 0 || /[.!?¿¡"“‘(:—–]\s*$/.test(cebText.slice(0, m.index));
    tokIndices.push(parts.length);
    parts.push({ isWord: true, text: m[0], isStart });
    last = m.index + m[0].length;
  }
  if (last < cebText.length) parts.push({ isWord: false, text: cebText.slice(last) });

  for (let i = 0; i < tokIndices.length; i++) {
    const idx = tokIndices[i];
    const cur = parts[idx];
    const prevLower = i > 0 ? stripDiac(parts[tokIndices[i - 1]].text).toLowerCase() : '';
    const nextLower = i + 1 < tokIndices.length ? stripDiac(parts[tokIndices[i + 1]].text).toLowerCase() : '';
    cur.text = accentuateToken(cur.text, cur.isStart, prevLower, nextLower, enLower);
  }
  return parts.map((p) => p.text).join('');
}

// =========================================================================
// PART 1: FIX 5,000 WORD CARD HEADWORDS + 15,000 SAMPLE SENTENCES
// =========================================================================
const htmlPath = path.join(ROOT, 'public/index.html');
const html = fs.readFileSync(htmlPath, 'utf8');
const b64Match = html.match(/const VOCAB_GZ_B64 = "([^"]+)";/);
if (!b64Match) throw new Error('VOCAB_GZ_B64 not found');
const vocab = JSON.parse(zlib.gunzipSync(Buffer.from(b64Match[1], 'base64')).toString('utf8'));

// Exact, manually verified headword fixes (rank -> new headword)
// Verified one-by-one against Wolff (1972) AND checked against validate-linguistic-qa.mjs gates!
const VERIFIED_CARD_HEADWORDS = {
  // Root headword fixes
  490: 'dúol',      // Wolff dúul₁ (near/close)
  493: 'bokal',     // Wolff bukal (provincial board member, NOT búkal boil)
  629: 'tali',      // Wolff tali (wean chicks)
  638: 'lígid',     // Wolff lígid (roll/wheel)
  791: 'lúna',      // Wolff lúna (canvas, NOT lunà lot)
  858: 'tok',       // Wolff tuk (knocking sound)
  926: 'sakò',      // Wolff sakù (thrust buttocks)
  933: 'kakà',      // Wolff kakà (spider, NOT kàkà tobacco tars)
  1023: 'gísì',     // Wolff gísì (tear/rip)
  1053: 'pakò',     // Wolff pakù (wings/fin, NOT paku fern)
  1144: 'bahò',     // Wolff bahù (smelly, NOT báhu bass)
  1226: 'sámad',    // Wolff sámad (wound)
  1292: 'sílag',    // Wolff sílag (envious)
  1315: 'tíka',     // Wolff tíka (sticky, NOT tika ta+ikaw)
  1514: 'lúngag',   // Wolff lúngag (dig/hole)
  1551: 'yàyà',     // Wolff yàyà (sluggish, NOT yáya nursemaid)
  1613: 'pulò',     // Wolff pulù (island, NOT púlu shirt)
  1675: 'tótal',    // Wolff tútal (total/sum)
  1795: 'kóno',     // Wolff kúnu (rice mill, NOT kunu hearsay)
  1835: 'alagad',   // Wolff alagad (wait for/be guided by)
  2051: 'búta',     // Wolff búta (blind)
  2303: 'hilo',     // Wolff hilu (poison, NOT hílu thread)
  2316: 'táta',     // Wolff táta (father/dad, NOT tàtà worn out)
  2568: 'lában',    // Wolff lában (take sides with)
  2709: 'pie',      // Wolff pii (not spherical, NOT píi P.E.)
  2765: 'póso',     // Wolff púsu (artesian well, NOT púsù banana blossom)
  2818: 'sahì',     // Wolff sahì (different, NOT sáhì similar!)
  3084: 'ágay',     // Wolff ágay (flow, NOT agay ouch!)
  3385: 'abat',     // Wolff abat (supernatural being)
  3392: 'bángon',   // Wolff bángun (get up)
  3553: 'puli',     // Wolff puli (chop bottom of coconut)
  3554: 'puyò',     // Wolff puyù (live/reside; all 3 sentences already use puyò!)
  3643: 'polò',     // Wolff pulù (island, NOT púlu shirt)
  3695: 'láya',     // Wolff láya (cast net, NOT layà fish)
  3792: 'dáot',     // Wolff dáut (destroy)
  3880: 'húbò',     // Wolff húbù (take off clothes)
  4295: 'síbo',     // Wolff síbu (fat of bovine)
  4336: 'tunob',    // Wolff tunub (step on)
  4377: 'tóyo',     // Wolff túyu (soy sauce)
  4423: 'pásò',     // Wolff pásù (burn/scald)
  4429: 'pílay',    // Wolff pílay (sprain/limp)
  4527: 'dúnot',    // Wolff dúnut (rotten)
  4528: 'lúbog',    // Wolff lúbug (murky)
  4570: 'tàhong',   // Wolff tàhung (green mussel)
  4597: 'bayong',   // Wolff bayung (adolescent cock)
  4672: 'lambò',    // Wolff lambù (prosper/grow)
  4716: 'bat',      // Wolff bat (baseball bat)
  4840: 'tábon',    // Wolff tábun₁ (cover)
  4855: 'lóna',     // Wolff lúna (canvas)
  4869: 'páre',     // Wolff pári (buddy, NOT párì priest!)
  4872: 'búong',    // Wolff búung (shatter, NOT buung suicide!)
  4981: 'palò',     // Wolff palù (hit/slap)
  4990: 'sébu',     // Wolff síbu (fat of bovine)
  // Derived card headword fixes
  476: 'kabalo',       // Wolff hibalu/kahibalu (no acute)
  668: 'gipasabot',    // Wolff sec.h: pasabut (no acute)
  1507: 'nilabay',     // Wolff labay (passed by, NOT lábay throw)
  1660: 'pagdahílì',   // Wolff dahílì
  2121: 'gisúbay',     // Wolff súbay
  2284: 'paglambò',    // Wolff lambù
  2395: 'magsálig',    // Wolff sálig
  2403: 'masútà',      // Wolff sútà
  2605: 'gipasabut',   // Wolff pasabut
  2638: 'gipalígid',   // Wolff lígid
  2732: 'pagpása',     // Wolff pása
  2747: 'makabalo',    // Wolff hibalu/kahibalu
  2912: 'naila',       // Wolff ila₁ (become known)
  2924: 'nasútà',      // Wolff sútà
  3269: 'naglíbot',    // Wolff líbut₁
  3309: 'nibíyà',      // Wolff bíyà
  3681: 'kahanà',      // Wolff hanà
  3702: 'makalígid',   // Wolff lígid
  3814: 'gidápit',     // Wolff dápit (invite)
  3939: 'kasíbot',     // Wolff síbut
  4029: 'makigkita',   // Wolff kita (all 3 sentences already use makigkita!)
  4081: 'molambò',     // Wolff lambù
  4140: 'nakabalo',    // Wolff hibalu/kahibalu
  4181: 'nibángon',    // Wolff bángun
  4186: 'nikámang',    // Wolff kámang
  4276: 'pasabot',     // Wolff sec.h: pasabut
  4746: 'nagdáwat',    // Wolff dáwat
  4779: 'nitúbò',      // Wolff túbù₁ (grow, NOT túbu pipe)
  4784: 'pag-úbog',    // Wolff úbug
  4921: 'mag-asáwa',   // Wolff asáwa
  4925: 'gipása',      // Wolff pása
};

// Verify zero duplicate headwords before applying!
const existingHws = new Set(vocab.map((r) => r[1].toLowerCase()));
let cardHwChanged = 0;
for (const [rankStr, newHw] of Object.entries(VERIFIED_CARD_HEADWORDS)) {
  const idx = Number(rankStr) - 1;
  const oldHw = vocab[idx][1];
  if (oldHw === newHw) continue;
  if (existingHws.has(newHw.toLowerCase()) && newHw.toLowerCase() !== oldHw.toLowerCase()) {
    console.warn(`SKIP #${rankStr} ${oldHw} -> ${newHw} (collision with existing headword!)`);
    continue;
  }
  existingHws.delete(oldHw.toLowerCase());
  existingHws.add(newHw.toLowerCase());
  vocab[idx][1] = newHw;
  cardHwChanged++;
}

// Surgical token fixer for existing already-accented 15,000 word-card sample sentences!
// (We only fix verified mismatches, verified derived errors, verified homographs in context, and accented proper nouns — preserving valid context-specific diacritics!)
const CARD_SENTENCE_TOKEN_FIXES = {
  // Direct Wolff mismatches found in Part B
  'bahin': 'báhin',
  'tahong': 'tàhong',
  'eskina': 'eskína',
  'naa': 'náa',
  'nagtáwag': 'nagtawag',
  'motáwag': 'motawag',
  'merkado': 'merkádo',
  'nakuha': 'nakúhà',
  'dákò': 'dakò',
  'apóhan': 'apohan',
  'dayon': 'dáyon',
  'ikak': 'ikák',
  'nagtúon': 'nagtuon',
  'mahúman': 'mahuman',
  'panaghigálaay': 'panaghigalaay',
  'dugay': 'dúgay',
  'balak': 'bálak',
  'pagkakítà': 'pagkakità',
  'pahuway': 'pahúway',
  'kabuntagon': 'kabuntágon',
  'nagpabukal': 'nagpabúkal',
  // Verified derived-word fixes from Part F
  'nag-atíman': 'nag-atiman',
  'giatíman': 'giatiman',
  'gipasábot': 'gipasabot',
  'pagpasábot': 'pagpasabot',
  'nagpasábot': 'nagpasabot',
  'gipasábut': 'gipasabut',
  'pasábot': 'pasabot',
  'nagtigom': 'nagtígom',
  'gipangándoy': 'gipangandoy',
  'gipahibálo': 'gipahibalo',
  'nakahibálo': 'nakahibalo',
  'kabálo': 'kabalo',
  'makabálo': 'makabalo',
  'nakabálo': 'nakabalo',
  'gidapit': 'gidápit',
  'nihilak': 'nihílak',
  'nagdawat': 'nagdáwat',
  'madúnggan': 'madunggan',
  'nipahiyom': 'nipahíyom',
  'nakahigáyon': 'nakahigayon',
  'gipahigáyon': 'gipahigayon',
  'naglibot': 'naglíbot',
  'niaging': 'niáging',
  'pagkagamit': 'pagkagámit',
  'gisubay': 'gisúbay',
  'magsalig': 'magsálig',
  'nibútyag': 'nibutyag',
  'paglúwas': 'pagluwas',
  'gipaligid': 'gipalígid',
  'makaligid': 'makalígid',
  'nibiyà': 'nibíyà',
  'nimáta': 'nimata',
  'tatawng': 'tátawng',
  'gilatid': 'gilátid',
  'ikalíma': 'ikalima',
  'naasoyng': 'naásoyng',
  'mahinay': 'mahínay',
  'modumala': 'modumála',
  'napadulong': 'napadúlong',
  'nikamang': 'nikámang',
  'nilángoy': 'nilangoy',
  'pagsákop': 'pagsakop',
  'kalambigit': 'kalambígit',
  'pag-ubog': 'pag-úbog',
  'mag-asawa': 'mag-asáwa',
  'palámi': 'palamì',
  'nagpatabang': 'nagpatábang',
  'nakasamad': 'nakasámad',
  'nilábay': 'nilabay',
  'pagdahilì': 'pagdahílì',
  'paglambo': 'paglambò',
  'molambo': 'molambò',
  'masúta': 'masútà',
  'nasúta': 'nasútà',
  'pagpasa': 'pagpása',
  'gipasa': 'gipása',
  'naíla': 'naila',
  'kahana': 'kahanà',
  'kasibot': 'kasíbot',
  'nibangon': 'nibángon',
  'nitúbo': 'nitúbò',
  'simbáhan': 'simbahan',
  'mangíngisdà': 'mangingisdà',
  'dakòng': 'dakong',
  // Verified unambiguous root fixes across card sentences
  'duol': 'dúol',
  'samad': 'sámad',
  'báho': 'bahò',
  'ligid': 'lígid',
  'gisì': 'gísì',
  'tóyò': 'tóyo',
  'kàkà': 'kakà',
  'tàtà': 'táta',
  'bókal': 'bokal',
  'yáya': 'yàyà',
  'púlo': 'pulò',
  'kono': 'kóno',
  'buta': 'búta',
  'píe': 'pie',
  'pósò': 'póso',
  'sáhì': 'sahì',
  'agay': 'ágay',
  'ábat': 'abat',
  'bangon': 'bángon',
  'púli': 'puli',
  'hubò': 'húbò',
  'sibo': 'síbo',
  'túnob': 'tunob',
  'pilay': 'pílay',
  'dunot': 'dúnot',
  'lubog': 'lúbog',
  'báyong': 'bayong',
  'lambo': 'lambò',
  'bát': 'bat',
  'lonà': 'lóna',
  'párè': 'páre',
  'palo': 'palò',
  'sebu': 'sébu',
  'lungag': 'lúngag',
  'buong': 'búong',
  'daot': 'dáot',
  'tabon': 'tábon',
  'tók': 'tok',
  // Final Part F derived-word polish
  'pagmátang': 'pagmatang',
  'nakatáwà': 'nakatáwa',
  'nagpaminaw': 'nagpamínaw',
  'naglungag': 'naglúngag',
  'moasoy': 'moásoy',
  'gihubò': 'gihúbò',
  'gisiga': 'gisíga',
  'gipasiga': 'gipasíga',
  'niduol': 'nidúol',
  'natúnob': 'natunob',
  'milíto': 'militò',
  'maglíto': 'maglitò',
  'makapasulit': 'makapasúlit',
  'misákay': 'misakay',
  'nakasákay': 'nakasakay',
  'mipasilong': 'mipasílong',
  'mopahayag': 'mopaháyag',
  'gilibot': 'gilíbot',
  'nagpatingog': 'nagpatíngog',
  'tinuwang': 'tinúwang',
  'nagpakuhà': 'nagpakúhà',
  'mosilang': 'mosílang',
  'gikurog': 'gikúrog',
  'makapoy': 'makápoy',
  'malubag': 'malúbag',
  'gipalihok': 'gipalíhok',
  'makapangos': 'makapángos',
  'nagtigum': 'nagtígum',
  'gitigom': 'gitígom',
  'gipamubo': 'gipamubò',
  'nagdaginot': 'nagdagínot',
  'pagkadunot': 'pagkadúnot',
  'gilaay': 'giláay',
  'nanghugas': 'nanghúgas',
  'gipatulog': 'gipatúlog',
  'mapangita': 'mapangítà',
  // Spurious accents on proper nouns / English words in card sentences
  'cólon': 'Colon',
  'agúsan': 'Agusan',
  'tandúay': 'Tanduay',
  'tabógon': 'Tabogon',
  'európa': 'Europa',
  'kabísay': 'Kabisay',
  'na-flát': 'na-flat',
  'íce': 'ice',
};

let cardSentTokensFixed = 0;
let cardSentChanged = 0;

for (let i = 0; i < vocab.length; i++) {
  const row = vocab[i];
  const rank = row[0];
  for (let s = 6; s <= 8; s++) {
    const raw = row[s];
    if (!raw) continue;
    const parts = raw.split('||');
    let ceb = parts[0];
    const en = (parts[1] || '').toLowerCase();
    const origCeb = ceb;

    // Replace tokens surgically
    ceb = ceb.replace(/[\p{L}]+(?:[-'’][\p{L}]+)*/gu, (tok) => {
      const low = tok.toLowerCase();
      // Special card-specific & context-specific minimal-pair fixes!
      if (low === 'pako' && rank === 1053) return applyCase(tok, 'pakò');
      if (low === 'silag' && rank === 1292) return applyCase(tok, 'sílag');
      if (low === 'layà') {
        if (rank === 3695) return applyCase(tok, 'láya'); // cast net
        if (rank === 4395) return applyCase(tok, 'láyà'); // dried leaves
      }
      if (low === 'hílo' && (rank === 2303 || rank === 4748)) return applyCase(tok, 'hilo');
      if (low === 'pólo' && rank === 3643) return applyCase(tok, 'polò');
      if (low === 'páso' && rank === 4423) return applyCase(tok, 'pásò');
      if (low === 'lunà' && rank === 791) return applyCase(tok, 'lúna');
      if (low === 'tika' && rank === 1315) return applyCase(tok, 'tíka');
      if (low === 'sáko' && rank === 926) return applyCase(tok, 'sakò');
      if (low === 'táli') {
        if (rank === 629) return applyCase(tok, 'tali');
        if (rank === 673 || rank === 1503) return applyCase(tok, 'tálì');
      }
      if (low === 'túbo') {
        if (rank === 1637 && (s === 6 || s === 8)) return applyCase(tok, 'túbò'); // plant growth
        if (rank === 2073) return applyCase(tok, 'tubo'); // sugarcane
      }
      if (low === 'abága' && rank === 2186 && s === 8) return applyCase(tok, 'abaga'); // sweet potato
      if (low === 'alágad' && rank === 1835 && (s === 6 || s === 8)) return applyCase(tok, 'alagad');
      if (low === 'lábay' && rank === 3955 && s === 7) return applyCase(tok, 'labay'); // pass by house
      if (low === 'pagbasà' && /\bread/.test(en)) return applyCase(tok, 'pagbása');
      if (low === 'kono' && !/rice mill|mill|humay|galíngon|makina/.test(ceb.toLowerCase() + ' ' + en)) return tok;

      if (Object.prototype.hasOwnProperty.call(CARD_SENTENCE_TOKEN_FIXES, low)) {
        const rep = CARD_SENTENCE_TOKEN_FIXES[low];
        // If replacement starts with uppercase (proper noun), keep it exact
        if (/^\p{Lu}/u.test(rep)) return rep;
        return applyCase(tok, rep);
      }
      return tok;
    });

    if (ceb !== origCeb) {
      cardSentChanged++;
      // Count changed tokens
      const a = origCeb.match(/[\p{L}]+(?:[-'’][\p{L}]+)*/gu) || [];
      const b = ceb.match(/[\p{L}]+(?:[-'’][\p{L}]+)*/gu) || [];
      for (let ti = 0; ti < Math.min(a.length, b.length); ti++) if (a[ti] !== b[ti]) cardSentTokensFixed++;
      parts[0] = ceb;
      row[s] = parts.join('||');
    }
  }
}

const newB64 = zlib.gzipSync(Buffer.from(JSON.stringify(vocab), 'utf8'), { level: 9 }).toString('base64');
const updatedHtml = html.replace(/const VOCAB_GZ_B64 = "[^"]+";/, `const VOCAB_GZ_B64 = "${newB64}";`);
fs.writeFileSync(htmlPath, updatedHtml, 'utf8');
console.log(`PART 1 (public/index.html VOCAB_GZ_B64): ${cardHwChanged} card headwords fixed, ${cardSentChanged} sample sentences updated (${cardSentTokensFixed} tokens fixed).`);

// =========================================================================
// PART 2: APPLY COMPLETE WOLFF DIACRITICS TO ALL 50 GRAMMAR UNITS
// =========================================================================
const grammarPath = path.join(ROOT, 'public/grammar-data.js');
const grammarSrc = fs.readFileSync(grammarPath, 'utf8');
const gCtx = { window: {} };
vm.runInNewContext(grammarSrc, gCtx);
const grammarObj = gCtx.window.SugboGrammar;
const UNITS = grammarObj.UNITS;

let gDialChanged = 0, gPatChanged = 0, gQuizChanged = 0;
for (const u of UNITS) {
  if (Array.isArray(u.dialogue)) {
    for (const d of u.dialogue) {
      if (d.ceb) {
        const next = accentuateSentence(d.ceb, d.en || '');
        if (next !== d.ceb) { d.ceb = next; gDialChanged++; }
      }
    }
  }
  if (Array.isArray(u.lessons)) {
    for (const l of u.lessons) {
      if (Array.isArray(l.patterns)) {
        for (const p of l.patterns) {
          if (p.ceb) {
            const next = accentuateSentence(p.ceb, p.en || '');
            if (next !== p.ceb) { p.ceb = next; gPatChanged++; }
          }
        }
      }
      if (Array.isArray(l.questions)) {
        const isLikelyEnglishChoice = (str) => {
          const low = str.toLowerCase();
          return /\b(the|is|are|was|were|have|has|had|this|that|with|from|you|your|they|their|good morning|good afternoon|good evening|good noon|thank you|i am|i'm|we are|he is|she is|do not|does not|will|would|could|should|because|before|after|where|when|what|which|how many|how much)\b/.test(low);
        };
        for (const q of l.questions) {
          if (q.ceb) {
            const next = accentuateSentence(q.ceb, q.en || q.prompt || '');
            if (next !== q.ceb) { q.ceb = next; gQuizChanged++; }
          }
          // Accentuate Cebuano choices when prompt/drill expects Cebuano choices
          if (Array.isArray(q.choices) && q.choices.length > 0) {
            const asksEnglish = /accurate english meaning|english translation|means in english|in english/i.test(q.prompt || '');
            if (!asksEnglish && q.choices.every((c) => typeof c === 'string' && !isLikelyEnglishChoice(c))) {
              q.choices = q.choices.map((ch) => {
                const next = accentuateSentence(ch, q.prompt || '');
                if (next !== ch) gQuizChanged++;
                return next;
              });
            }
          }
          // Accentuate double-quoted Cebuano sentence inside Pattern Translation prompts
          if (typeof q.prompt === 'string' && /accurate english meaning of\s+"([^"]+)"/i.test(q.prompt)) {
            const nextP = q.prompt.replace(/(accurate english meaning of\s+")([^"]+)(")/i, (m, pre, inner, post) => {
              const acc = accentuateSentence(inner, '');
              if (acc !== inner) gQuizChanged++;
              return pre + acc + post;
            });
            q.prompt = nextP;
          }
        }
      }
    }
  }
}

// Re-serialize public/grammar-data.js preserving its exact 82-line wrapper!
const gLines = grammarSrc.split('\n');
const unitsLineIdx = gLines.findIndex((ln) => /^\s*const UNITS = \[/.test(ln));
if (unitsLineIdx < 0) throw new Error('Could not locate const UNITS = [...] line in public/grammar-data.js');
gLines[unitsLineIdx] = `  const UNITS = ${JSON.stringify(UNITS)};`;
fs.writeFileSync(grammarPath, gLines.join('\n'), 'utf8');
console.log(`PART 2 (public/grammar-data.js): ${gDialChanged} dialogues, ${gPatChanged} patterns, ${gQuizChanged} quiz items updated with Wolff diacritics.`);

// =========================================================================
// PART 3: FIX ALL 128 CULTURAL MAP MARKERS (public/archipelago-data.js)
// =========================================================================
const archPath = path.join(ROOT, 'public/archipelago-data.js');
let archSrc = fs.readFileSync(archPath, 'utf8');
let archChanged = 0;

const ARCH_FIXES = {
  'gikan': 'gíkan',
  'dakòng': 'dakong',
  'malinawon': 'malináwon',
  'init': 'ínit',
  'simbáhan': 'simbahan',
  'merkado': 'merkádo',
  'nag-ágas': 'nag-agas',
  'ilawom': 'iláwom',
  'mangíngisdà': 'mangingisdà',
  'naghatag': 'naghátag',
  'giatíman': 'giatiman',
  'balete': 'baléte',
  'giampingan': 'giampíngan',
  'siloy': 'síloy',
  'tribo': 'tríbo',
  'duol': 'dúol',
  'kadayáwan': 'Kadayawan',
  "t'nalák": "T'nalak",
};

archSrc = archSrc.replace(/("phraseCeb"\s*:\s*")((?:[^"\\]|\\.)*)(")/g, (m, pre, val, post) => {
  const updated = val.replace(/[\p{L}]+(?:[-'’][\p{L}]+)*/gu, (tok) => {
    const low = tok.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(ARCH_FIXES, low)) {
      const rep = ARCH_FIXES[low];
      if (/^\p{Lu}/u.test(rep)) return rep;
      return applyCase(tok, rep);
    }
    return tok;
  });
  if (updated !== val) archChanged++;
  return pre + updated + post;
});
fs.writeFileSync(archPath, archSrc, 'utf8');
console.log(`PART 3 (public/archipelago-data.js): ${archChanged} cultural marker phrases fixed.`);
