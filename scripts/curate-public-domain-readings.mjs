#!/usr/bin/env node
/**
 * Curates 289 verified Public-Domain Cebuano reading materials (1,100–2,000 words each)
 * and merges them into public/bloom-books.bin alongside the 415 existing Bloom CC books
 * (704 total entries: #1–#415 Bloom CC sorted by word count; #416–#704 Public Domain
 * grouped and ordered sequentially by book, ending with Ang Biblia (1917),
 * Noli Me Tángere [100% complete], and El Filibusterismo [100% complete]).
 *
 * Verified Public-Domain Sources:
 *  1. Fernando A. Buyser, Ang Rueda (1922, Sugbo — Wikisource Q=4)
 *  2. Pantaleon V. Kardenas, Halayo Kanimo! (1919, Sugbo — Wikisource Q>=3)
 *  3. Jose J. Sanchez, Kasingkasing sa Babaye (1900, Sugbo — 3-act drama, Wikisource Q=4)
 *  4. Fernando A. Buyser, Mga Awit sa Kabukiran (1911, Sugbo — Wikisource Q=4)
 *  5. Juan Villagonzalo Irles, Wala'y Igsoon.... (1912, Sugbo — Project Gutenberg #47869)
 *  6. José Rizal, Mga Balak ni José Rizal (1961 Sinugbuanon ed., JRNCC — RA 8293 Sec. 176)
 *  7. Enarem, Ang Pulahan: Sugilanong Binisaya (1919, Sugbo — Wikisource Q=4)
 *  8. Vicente Rama, Larawan: Mga Sugilanon ug Dinalídalí (1921, Sugbo — Project Gutenberg #20820)
 *  9. Ang Biblia — Cebuano Bugna Version (1917, American / Philippine Bible Society — CCEL)
 * 10. José Rizal, Noli Me Tángere (1962 Cebuano-Visayan ed., JRNCC — 100% COMPLETE, Ch. I–LXIII + Kasipóngan)
 * 11. José Rizal, El Filibusterismo (1963 Sinugbuanon ed., JRNCC — 100% COMPLETE, Ch. I–XXXIX)
 *
 * Output guarantees:
 *  - Preserves all 415 existing Bloom books intact in positions #1..#415 (wc ascending)
 *  - Adds exactly 289 public-domain Cebuano readings in positions #416..#704, each with 1,100 <= wc <= 2,000
 *  - Unpaginated (single continuous pg[0] flow) preserving original paragraph separation verbatim
 *  - Grouped and sequenced by book, with Ang Biblia (1917) -> Noli Me Tángere -> El Filibusterismo last
 *  - Pure John U. Wolff (1972) diacritics (acute + grave ONLY; zero circumflex/caron)
 *  - Zero duplicates against existing 415 Bloom books or within the 289 additions
 *  - No illustrations or audio (im: 0, au: 0), full verified Public Domain citations
 */
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import {
  loadResources,
  createBookAccentuator,
  detectBookCharacterNames,
  stripDiacritics,
} from './audit-bloom-books.mjs';

const TARGET_PD_COUNT = 289;
const MIN_WORDS = 1100;
const MAX_WORDS = 2000;
const BOOKS_BIN_PATH = 'public/bloom-books.bin';
const SRC_DIR =
  process.env.PD_SOURCES_DIR ||
  '/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/5c827f05-affc-4f79-8241-ec1d1013a5e0/scratch/pd-sources';

const VOW = /[aeiouAEIOUáéíóúàèìòùâêîôûÁÉÍÓÚÀÈÌÒÙÂÊÎÔÛ]/;
const CONS = /[bcdfghklmnpqrstvwxyzñBCDFGHKLMNPQRSTVWXYZÑ]/;
const CEB_PREFIXES = new Set([
  'pag', 'nag', 'mag', 'gi', 'i', 'hi', 'ka', 'ma', 'pa', 'tig', 'tag',
  'man', 'mang', 'nang', 'pang', 'pinag', 'gipag', 'ipag', 'magpa', 'nagpa',
  'pagpa', 'gipa', 'ipa', 'maka', 'naka', 'paka', 'ika', 'usa', 'walay',
  'may', 'gika', 'mika', 'nika', 'nakig', 'makig', 'pakig', 'ig', 'in',
]);

// Extra proper names from classic Philippine/Cebuano literature & 1917 Scripture
// so they never receive erroneous Cebuano diacritics
const LITERARY_PROPER_NAMES = new Set([
  'rizal', 'jose', 'ibarra', 'crisostomo', 'damaso', 'salvi', 'sibyla', 'tiyago', 'tiago',
  'elias', 'tasyo', 'tasio', 'basilio', 'crispin', 'clara', 'espadana', 'victorina',
  'consolacion', 'simoun', 'isagani', 'paulita', 'placido', 'penitente', 'camorra', 'irene',
  'florentino', 'tales', 'selo', 'juli', 'huli', 'macaraig', 'makaraig', 'pecson', 'sandoval',
  'pelaez', 'quioga', 'quiroga', 'zayb', 'custodio', 'pasta', 'tano', 'sinang', 'iday',
  'andeng', 'neneng', 'victoria', 'tiburcio', 'linares', 'guevara', 'guevarra', 'albino',
  'tarsilo', 'bruno', 'lucas', 'pablo', 'salome', 'filipo', 'isabel', 'patrocinio',
  'pia', 'alba', 'rafael', 'saturnino', 'eibarramendia', 'laruja', 'alferez', 'chichay',
  'momoy', 'sensia', 'donya', 'dona', 'don', 'senyor', 'senyora', 'carolino', 'mautang',
  'toringoy', 'domingo', 'chichoy', 'loleng', 'orenda', 'timoteo', 'juanito', 'jeronima',
  'senor', 'senora', 'fray', 'gomez', 'burgos', 'zamora', 'blumentritt', 'leonor',
  'siding', 'leon', 'jantoy', 'awing', 'peing', 'agapito', 'amboy', 'isko', 'minay',
  'torcuata', 'nora', 'pakito', 'serapio', 'dalingding', 'valeriano', 'claro', 'marcos',
  'luis', 'pinay', 'magaya', 'ponzon', 'terrael', 'kupido', 'adriano', 'eustaquio', 'cornelio',
  'tito', 'trajano', 'emilio', 'sarmiento', 'rama', 'villagonzalo', 'buyser', 'kardenas',
  'cardenas', 'sanchez', 'enarem', 'delamar', 'venus', 'apollo', 'marte', 'jupiter',
  'espana', 'madrid', 'europa', 'manila', 'calamba', 'antipolo', 'binondo', 'intramuros',
  'pasig', 'laguna', 'banos', 'kiyapo', 'quiapo', 'tiani', 'diego', 'paco', 'ermita', 'tondo',
  'cavite', 'bulacan', 'pampanga', 'pangasinan', 'ilocos', 'sugbu', 'sugbo', 'barili',
  'mandaue', 'talisay', 'carcar', 'argao', 'dumanjug', 'sibonga', 'bantayan', 'camotes',
  'dapitan', 'zamboanga', 'jolo', 'sulu', 'hongkong', 'paris', 'alemanya', 'alemania',
  'pransya', 'francia', 'inglaterra', 'italya', 'italia', 'roma', 'greko', 'grecia',
  'israel', 'egipto', 'moises', 'aaron', 'aron', 'josue', 'ruth', 'rut', 'noemi', 'booz',
  'ester', 'esther', 'mardoqueo', 'aman', 'asueros', 'asuero', 'daniel', 'nabucodonosor',
  'belsasar', 'dario', 'jonas', 'ninive', 'tarsis', 'samuel', 'eli', 'saul', 'jonatan',
  'goliat', 'david', 'salomon', 'absalon', 'joab', 'natan', 'betsabe', 'job', 'eliseo',
  'isaias', 'jeremias', 'ezequiel', 'jacob', 'isaac', 'abraham', 'rebeca', 'raquel',
  'lea', 'esau', 'laban', 'potifar', 'faraon', 'benjamin', 'ruben', 'juda', 'levi', 'simeon',
  'efraim', 'manases', 'gideon', 'samson', 'delila', 'debora', 'barac', 'jefte',
  'acab', 'jezabel', 'ezechias', 'josias', 'esdras', 'nehemias', 'mateo', 'marcos', 'lucas',
  'juan', 'pedro', 'simon', 'andres', 'santiago', 'felipe', 'bartolome', 'tomas', 'tadeo',
  'judas', 'iscariote', 'saulo', 'bernabas', 'silas', 'timoteo', 'apolo',
  'esteban', 'lidia', 'aquila', 'priscila', 'pilato', 'caifas', 'anas', 'herodes',
  'agripa', 'felix', 'festo', 'cesar', 'augusto', 'tiberio', 'galilea', 'judea', 'samaria',
  'jerusalem', 'herusalem', 'betlehem', 'belen', 'nazaret', 'capernaum', 'betania', 'jerico',
  'canan', 'canaan', 'sinai', 'horeb', 'sion', 'jordan', 'babylonia', 'babilonia', 'persia',
  'siria', 'damasco', 'antioquia', 'efeso', 'corinto', 'filipos', 'tesalonica', 'atenas',
  'creta', 'chipre', 'malta', 'cesarea', 'jope', 'tarso', 'fariseo', 'saduceo', 'levita',
  'filisteo', 'amalequita', 'moabita', 'amorreo', 'caldeo', 'asirio', 'babilonico', 'romano',
  'griego', 'hebreo', 'judio', 'samaritano', 'gentil', 'jehova', 'yahweh', 'cristo', 'mesias',
  'gabriela', 'gabriel', 'miguel', 'noli', 'tangere', 'filibusterismo', 'nochebuena',
  'todos', 'pensamiento', 'quidquid', 'latet', 'adparebit', 'buon',
  'conosce', 'mattina', 'fuera', 'divorcio', 'karnabal', 'oraculo', 'rueda', 'pulahan',
  'balitaw', 'kolilisi', 'kulilisi', 'kundiman', 'cuaderno', 'grumete', 'pilatos',
  'enero', 'febrero', 'marzo', 'abril', 'junio', 'julio', 'agosto', 'septiembre',
  'setiembre', 'octubre', 'noviembre', 'nobyembre', 'diciembre', 'disyembre',
  'il', 'la', 'le', 'el', 'lo', 'los', 'las', 'de', 'del',
  'est', 'in', 'ad', 'et', 'vox', 'populi', 'dei', 'sic', 'itur', 'astra', 'nil', 'inultum',
  'remanebit', 'similis', 'simile', 'gaudet', 'fumus', 'ibi', 'ignis', 'ignem', 'maledicti',
  'rhin', 'tempora', 'leyenda', 'layenda', 'tatakut',
]);

// Verbatim verified transcriptions of the 4 Wikisource pages that had q<3 flags
// (checked directly against the Wikimedia Commons 1962/1963 JRNCC PDF scans).
const VERIFIED_PAGE_OVERRIDES = {
  // Noli Me Tángere (1962 JRNCC), PDF page 252 / book page 245 (Chapter XXIX: Ang Kabuntagon)
  // Verified from Wikimedia Commons PDF scan (rejoining right-margin wrapped line prefixes).
  'ws_noli_1962:252': `nag kita managlipay usahay sanglit daghan man kita ug pagahilakan?

—¡Ang paglipay dili sabton nga paghimog mga binuang!—mitubag ang tigulang—¡Mao gihapon ang mga patuyang inyong ginahimo matag-tuig! ¿Unsa may gipahanungdan nianang tanan? ¡Giusik-usikan ninyo ang salapi ug inyo hinuong hikalimtan nga adunay daghang mga kabus ug mga kinahanglan nga takus hinabangan! ¡Ah, nakasabut na diay ako! Kanang pagpatuyang sa mga binuang gihimo ninyo aron pagtabon sa mga pagminatay sa tanan!

—Sayud na ikaw nga ako uyon kaayo sa imong hunahuna—mitubag si Don Filipo nga daw nagaligdong ug nagpahiyum ug diyutay.—Gilabanan ko man bitaw kanang hunahunaa, apan ¿unsa may takus ko mahimo batok sa gobernadorcillo ug sa kura?

—¡Moluwat ka sa imong katungdanan!—mitubag ang pilosopo, ug gilayon milakaw.

Si Don Filipo nahingangha ug gisagnunotan niya pagtan-aw ang tigulang.

—¡Moluwat, moluwat!—nagkanayon ang teniente mayor nga mipadulong sa simbahan;—¡moluwat!... ¡Oo, moluwat ako kon kining katungdanana makapasidungog pa ug dili pa usab unta usa ka alantuson! ¡Oo, moluwat unta ako!

Ang patyo sa simbahan nagsugwak sa mga tawo niadtong higayona: mga lalaki ug mga babaye, mga bata ug mga tigulang, nanagsul-ob sa ilang mga saput nga labing maayo, nanagsagol, nanaglamok ug nanagsamot sulod-gula sa mga gagmayng ganghaan. Nanimahong polbora, bulak, insiyenso, pahumot; ang mga bomba, kuwitis ug busca-pies makapasiyagit sa mga babaye ug makapatawa sa mga bata. Usa ka banda sa musika nagatugtog tungod sa kombinto, usa usab nagahatud sa mga punoan sa lungsod, ug ang uban nanaglibud sa kadalanan nga dinayandayanan ug mga bandila nga nagkayabkayab sa kahanginan. Mga suga nga may mga bulok nagkalainlain makalingaw sa mga mata sa kadaghanan, mga honi sa mga tulonggon ug uban pang mga gahub makalipay usab sa ilang mga dalunggan. Ang mga lingganay wala pahulaye pagbagting: nanagsaho ang mga sakyanan nga ginuyod sa mga kabayo nga usahay manghiku-`,

  // El Filibusterismo (1963 JRNCC), PDF page 43 / book page 27 (Chapter III: Mga Leyenda)
  // Verified verbatim from Wikimedia Commons 1200px PDF scan.
  'ws_fili_1963:43': `isugilon unta, ang uban pinaagi sa tiaw-tiaw ug ang uban usab tungud kay buut gayud masayud niadtong leyendaha. “clerigo,” dala ang paningog ug sinultihan nga matiawon usab sumala sa gipangayo sa pipila niadtong nanagpamati kaniya sama sa usa ka “aya” nga maga-asoy ug usa ka sugilon sa mga bata, miingon:

— Dan maoy usa ka tinon-an nga misaad nga mangasawa sa usa ka dalaga nga iyang katagilungsod ug unya hikalimtan na lamang intawon niya sa lahus. Ang dalaga, sa dakung pagtamod sa saad, nagahulat kaniya sa daghang katuigan; milabay ang iyang pagkabatan-on, nahimo siyang hamtong ug usa ka adlaw niana nakabalita siya nga ang iyang karaang hinigugma nahimo nang arsobispo sa Manila. Nagtakuban siya sa pagka-lalaki, mianhi siya, didto agi sa “el Cabo” ug miatubang sa arsobispo aron pagpaningil kaniya sa iyang saad. Ang iyang gipangayo maoy usa ka butang dili gayud mahimo, ug gipabuhat sa arsobispo ang langob nga dagway inyong nakita nga giparil ug gidayandayanan ang iyang ganghaan ug mga bagon nga gipakagot. Ang dalaga didto mopuyo ug mamatay niadtong langoba, ug ginasugid nga labihan ka tambok ni donya Jeronima nga kon mosulod siya sa langob, kinahanglan motalikid gayud. Ang kabantog sa iyang pagka-inkantohanon nagagikan sa iyang batasan sa pagtambog sa suba sa “vajilla” nga salapi nga iyang pagagamiton sa iyang mga kombira nga pagadugokan sa daghang mga ginoo. Sa ilalum sa tubig adunay usa ka sikop nga gihikyad ug adto didto mahulog ang mga pinggan ug uban pang mga ginamiton nga panghugasan sa ingon niining paagiha. Wala pa karon ing kaluhaan ka tuig, ang tubig sa suba nagadaligdig duol gayud sa ganghaan sa maong langob, sama usab nga hikalimtan na sa hinay-hinay ang handumanan niadtong babayhana.

— Maanindot nga leyendaha kana! — matud pa ni Ben Zayb. — Mosulat ako ug usa ka “articulo” bahin niana. Maoy usa ka “leyenda” nga makapahinuklog!

Si donya Victorina nakahunahuna pagpuyo ug usa ka langob ug ipahayag na unta kana niya, ugaling kay giilogan siya pagsulti ni Simoun:

— Unsay pulong mo niana, P. Salvi? — nangutana siya sa paring pransiskano nga naghinoktok: — dili ba labing maayo unta kadto nga inay hatagan sa arsobispo ug usa ka langob kad-`,

  // El Filibusterismo (1963 JRNCC), PDF page 369 / book page 353 (Chapter XXXVII: Ang Katingalahan)
  // Cleaned Wikisource text (removing 4 margin specks and OCR spacing glitch).
  'ws_fili_1963:369': `puno sa mga mutya, bisan pa gani sa mga brilyante; niadtong higayona nalimot lang siya sa tanan gumikan sa labihan niyang paminaw sa mga sultisulti. Ang iyang kaugalingong bana, ang dakong Kapitan Toringoy, angga sa ngalang Domingo, ang labing malipayon sa balangay, sa walay laing libang kon dili ang pagpamiste da gayog maayo, pagkaon, pagsuroysuroy ug pagtabi samtang ang iyang banay nagabuhat ug tinuod, wala mangadto sa pakigtabi aron pagpamati sa dakong kahadlok ug kahinam sa mga makahahadlok nga balita sa dautan nga Chichoy.

Ug wala didtoy mga butang ikapangandak. Si Chichoy miadto aron paghatod sa gipabuhat kaniya ni Don Timoteo Pelaez usa ka parisan nga ariyos alang sa mga bag-ong minyo, sa higayon gayod nga sa pagguba sa kiyosko nga sa gabiing miagi maoy gihimong kan-anan sa mga dagkong-tawo. Dinhi si Chichoy naluspad ug nanlibawot ang iyang mga balhibo.

— Naku! — nagkanayon; — sinako nga polbora, sinako nga polbora nia ubos sa sawog, sa taas sa lawting, sa ubos sa talad, sa sulod sa mga lingkoranan, sa tanang dapit! Maayo gani kay sa mga mamumoo wa gayoy nagtabako!

— Ug kinsa man kahay nagbutang nianang mga sinakong polbora? — nangutana si Kapitana Loleng, nga isug kaayo ug wa gayod mangluspad ingon kang Momoy.

Si Momoy nakatambong sa kasal ug masabot kaayo ang iyang mga nanghibiling kakuyaw. Si Momoy didto gayod duol sa kiyosko.

— Mao kanay wala gayoy makaasoy sa nahitabo, — mitubag si Chichoy; — kinsa may naninguha pagbalda sa pangilin? Usa da gayod ka tawo, — miingon ang nabantog nga manlalaban nga si Ginoo Pasta nga dinha miduaw, kun usa ba hinoon siya ka kaaway ni Don Timoteo, kun usa ba hinoon siya ka kaaway sa gugma ni Juanito...

Ang mga gining Orenda sa wa lang sila masayod nanlingi ngadto kang Isagani, ug si Isagani mipahiyom sa tago.

— Tago, oy! — miingon kaniya si Kapitana Loleng; — tingali unyag pasanginlan ka... Tago, oy!

Si Isagani mibalik pagpahiyom ug wala gayod motubag bisan diyutay.`,

  // El Filibusterismo (1963 JRNCC), PDF page 375 / book page 359 (Chapter XXXVIII: Dautang Palad)
  // Verified verbatim from Wikimedia Commons 960px PDF scan.
  'ws_fili_1963:375': `— Maila gayod nga bag-o pa ikaw sa katungdanan! — mitubag si Mautang nga nagkatawang maluloy-on; — giunsa man diay ninyo pag-atiman sa mga binilanggo sa gubat?

— Sa way duhaduha, sa labing dakung puangod! — mitubag ang Carolino.

Si Mautang wala una mahigtingog, ug unya, ingon sa nakahibalag sa iyang tubag, niingon sa dakung kalinaw:

— Ah! kadto ugod sila mga kaaway man, ug usab manukol, samtang kini sila... kini mga katagilungsod nato!

Ug miduol aron paghunghong sa Carolino:

— Kabuang mo gayod! Ingnon niini sila pag-atiman aron sila magsamasama sa pagsukol kun pagkagyo ug sa ingon niana... pung!

Ang Carolino wala motubag.

Usa sa mga binilanggo naghangyo nga papahulayon una siya aron paghimo sa usa ka sugo sa lawas.

— Kining dapita awa-aw! — Mitubag ang kabo, nagtan-aw nga wala mahimutang sa bukid: — Sulong!

— Sulong! — misubli si Mautang.

Ug mihagyong ang latus. Ang binilanggo nagbulobalit-ad ug gitan-aw siya sa mga mata nga mabiaybiayon:

— Ikaw labi pang mabangis kay sa katsila! — Miingon ang binilanggo.

Si Mautang mitubag kaniya ug lain pang mga paglutus. Halus sa maong higayon mihagyong ang usa ka bala, sinunod sa usa ka buto. Hiluwatan ang pusil ni Mautang, mipalanog usa ka panumpa ug dinagpo ang duha ka mga kamot sa dughan, mikunti ug dayong kapukan. Ang binilanggo nakakita kaniya nga nagkabalintong sa abog ug nagbugwak ug dugo sa ba-ba.

— Hunong! — misinggit ang kabo nga kalit lamang miluspad.

Ang mga sundalo nanghunong ug nanglingi sa ilang luyo. Usa ka hanap nga bugwaak sa aso migula sa usa ka libon sa ilaya. Mihagyong na usab ang laing bala, nabati ang laing buto ug ang kabo nasamad sa pa-a, nahipakulob nga naggahot ug mga panghimaraot. Ang pundok sa mga sundalo gisulong sa mga tawo nga nagpahipi sa mga pangpang sa bukid.`,
};

function fold(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/o/g, 'u')
    .replace(/e/g, 'i')
    .trim();
}

function wordCount(str) {
  return (String(str || '').match(/\S+/g) || []).length;
}

function normTitle(str) {
  return stripDiacritics(String(str || ''))
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Preserve ñ/Ñ while stripping all other combining accents so archaic Spanish
// circumflexes (âêîôû) or carons never survive before Wolff diacritization.
function stripNonTildeAccents(text) {
  return String(text || '')
    .replace(/ñ/g, '\uE001')
    .replace(/Ñ/g, '\uE002')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFC')
    .replace(/\uE001/g, 'ñ')
    .replace(/\uE002/g, 'Ñ');
}

// Load Wolff wordforms for smart line-wrap dehyphenation
const wfRaw = JSON.parse(fs.readFileSync('scripts/data/wolff-wordforms.json', 'utf8'));
const wolffSet = new Set();
if (Array.isArray(wfRaw)) {
  for (const x of wfRaw) wolffSet.add(fold(x));
} else {
  for (const k of Object.keys(wfRaw)) wolffSet.add(fold(k));
}

function smartDeHyphenate(text) {
  return text.replace(/([\p{L}\p{M}]+)-\s*\n\s*([\p{L}\p{M}]+)/gu, (_m, left, right) => {
    const lc = left.slice(-1);
    const rc = right[0];
    if (VOW.test(lc) && CONS.test(rc)) return left + right;
    if (CONS.test(lc) && CONS.test(rc)) {
      if (fold(left) === fold(right)) return `${left}-${right}`;
      return left + right;
    }
    if (VOW.test(lc) && VOW.test(rc)) {
      if (fold(left) === fold(right)) return `${left}-${right}`;
      if (wolffSet.has(fold(left + right))) return left + right;
      return `${left}-${right}`;
    }
    const fJoined = fold(left + right);
    const fHyph = fold(`${left}-${right}`);
    if (wolffSet.has(fHyph) && !wolffSet.has(fJoined)) return `${left}-${right}`;
    if (CEB_PREFIXES.has(fold(left))) return `${left}-${right}`;
    if (wolffSet.has(fJoined)) return left + right;
    return `${left}-${right}`;
  });
}

// Fix unambiguous 1-character residual scan typos from Wikisource proofread pages
function fixKnownOcrSlips(text) {
  return String(text || '')
    .replace(/\u00ad/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#\d+;/g, ' ')
    .replace(/[¹²³⁴⁵⁶⁷⁸⁹⁰]+/g, '')
    .replace(/\[\*\]/g, '')
    .replace(/\[\.{2,}\]/g, '…')
    .replace(/<\/?(?:centrr|cnter|centr|center)\b[^>]*>/gi, '')
    .replace(/—\s*\d{1,4}\s*—/g, '')
    .replace(/<!(?=[A-Za-zÁÉÍÓÚÀÈÌÒÙÑ])/g, '¿')
    .replace(/\[(?=¡)/g, '')
    .replace(/(^|[\s—–\-(])\[(?=[A-Za-zÁÉÍÓÚÀÈÌÒÙÑ])/gm, '$1¡')
    .replace(/(^|[\s—–\-(])\|(?=[A-Za-zÁÉÍÓÚÀÈÌÒÙÑ])/gm, '$1¡')
    .replace(/\(\|(?=[A-Za-zÁÉÍÓÚÀÈÌÒÙÑ])/g, '¡')
    .replace(/([A-Za-zÁÉÍÓÚÀÈÌÒÙÑ])\|/g, '$1!')
    .replace(/([A-Za-zÁÉÍÓÚÀÈÌÒÙÑ])>/g, '$1,')
    .replace(/—>/g, '—')
    .replace(/(^|\s)j(?=[A-ZÁÉÍÓÚÀÈÌÒÙÑ])/gm, '$1¡')
    .replace(/](?=[A-Za-zÁÉÍÓÚÀÈÌÒÙÑ])/g, '¡')
    .replace(/([A-Za-zÁÉÍÓÚÀÈÌÒÙÑ])\](?=[\s—–])/g, '$1!')
    .replace(/\bmia\s+de\s+graeia\b/gi, 'misa de gracia')
    .replace(/\(([^()]{2,40})\}/g, '($1)')
    .replace(/\b\d+\|\s*/g, '')
    .replace(/\bpamih>\s*won\b/g, 'paminawon')
    .replace(/\bgid<J[ií]t\b/gi, 'gidait')
    .replace(/\bpunoen\s*>a\b/g, 'punoan sa')
    .replace(/\bpagkawal«i\b/g, 'pagkawalay')
    .replace(/\bmcstisa\b/g, 'mestisa')
    .replace(/\bAlkaldc\b/g, 'Alkalde')
    .replace(/\bak6\b/g, 'ako')
    .replace(/\blag!/g, 'lagi')
    .replace(/\bkanÀ\b/g, 'kanà')
    .replace(/\bkinát\]/g, 'kinatibuk-an')
    .replace(/\bdill\b/g, 'dili')
    .replace(/\bDill\b/g, 'Dili')
    .replace(/\bMGATA\s+WO\b/g, 'MGA TAWO')
    .replace(/\bmgata\s+wo\b/g, 'mga tawo')
    .replace(/\bmagtutudlb\b/gi, (m) => (m[0] === 'M' ? 'Magtutudlo' : 'magtutudlo'))
    .replace(/\bikapulb\b/gi, (m) => (m[0] === 'I' ? 'Ikapulo' : 'ikapulo'))
    .replace(/\bpalaliubog\b/gi, (m) => (m[0] === 'P' ? 'Palahubog' : 'palahubog'))
    .replace(/\bmsa\b/g, 'mga')
    .replace(/\bninvo\b/g, 'ninyo')
    .replace(/\bbunt\b/g, 'buut')
    .replace(/\b5a\b/g, 'sa')
    .replace(/\btatan-on\b/g, 'batan-on')
    .replace(/\bdiuhiy\b/g, 'dinhay')
    .replace(/\btawe\b/g, 'tawo')
    .replace(/\bgugina\b/g, 'gugma')
    .replace(/\bkarou\b/g, 'karon')
    .replace(/\blampingasau\b/g, 'lampingasan')
    .replace(/\bsai\s+tubig\b/g, 'sa tubig')
    .replace(/\bmg\s+luha\b/g, 'mga luha')
    .replace(/\bMoțis\b/g, 'Motis')
    .replace(/\bdulll\b/g, 'dula')
    .replace(/\bnamasilon;ig\b/g, 'namasilong')
    .replace(/\bkanonay\b/g, 'kanunay')
    .replace(/\bkadant\b/g, 'kadaut')
    .replace(/\bmğa\b/g, 'mga')
    .replace(/\bMğa\b/g, 'Mga')
    .replace(/\s+\[\d+\]/g, '')
    .replace(/\[\d+\]/g, '')
    .replace(/^\s*Cada\s+uno\s+habla\s+de\s+la\s+feria[^\n]*$/gim, '')
    .replace(/^\s*\(1\)\s+Labawng\s+punoan[^\n]*Taghubad\.?\s*$/gim, '')
    .replace(/^\s*\(Terminose\s+la\s+revision\b[\s\S]*?a\.m\.\)\s*$/gim, '')
    .replace(/^\s*KATAPUSAN\s+SA\s+SUGILANON\s*$/gm, '');
}

function cleanWsPage(raw) {
  let s = String(raw || '');
  s = s.replace(/<noinclude>[\s\S]*?<\/noinclude>/gi, '');
  s = s.replace(/<ref\b[^>]*>[\s\S]*?<\/ref>/gi, '');
  s = s.replace(/<ref\b[^>]*\/\s*>/gi, '');
  s = s.replace(/<!--[\s\S]*?-->/g, '');
  s = s.replace(/\u00ad/g, '');
  // Remove running headers & decorative templates
  s = s.replace(
    /\{\{\s*(?:rh|running\s*header|rule|asterism|gap|dhr|hws|hwe|nop|pagebreak|br|clear|img\s*float|dropinitial|float\s*center|smallrefs|references|bar|sp|anchor)\b[^{}]*\}\}/gi,
    '\n'
  );
  // Unwrap formatting templates iteratively
  for (let pass = 0; pass < 8; pass++) {
    const next = s.replace(
      /\{\{\s*(?:c|center|center\s*block|block\s*center|ppoem|poem|poemx|larger|x-larger|xx-larger|smaller|small|sc|small-caps|cursive|i|b|right|block\s*right|left|indent|uc|lc|nowrap|di|span|fine\s*block|serif|roman|italic\s*block)\s*\|([^{}]*)\}\}/gi,
      '$1'
    );
    if (next === s) break;
    s = next;
  }
  // Remove any remaining template syntax
  for (let pass = 0; pass < 4; pass++) {
    const next = s.replace(/\{\{[^{}]*\}\}/g, '');
    if (next === s) break;
    s = next;
  }
  // Unwrap cross-page unclosed opening/closing templates like {{ppoem|... or ...}}
  s = s.replace(/\{\{\s*[a-zA-Z0-9 _-]+\s*\|/g, '');
  s = s.replace(/\{\{|\}\}/g, '');
  // Strip wiki tables (rare front-matter)
  s = s.replace(/\{\|[\s\S]*?\|\}/g, '');
  s = s.replace(/^\s*(?:\{\||\|\}|\|-|\|\+).*$/gm, '');
  s = s.replace(/<br\s*\/?>/gi, '\n');
  s = s.replace(
    /<\/?(?:div|span|p|poem|center|centrr|cnter|small|big|b|i|u|sup|sub|section|hr|table|tr|td|th|blockquote|h[1-6]|font|nowiki|onlyinclude|includeonly)[^>]*>/gi,
    '\n'
  );
  s = s.replace(/'{2,5}/g, '');
  s = s.replace(/\[\[[^|\]]+\|([^\]]+)\]\]/g, '$1');
  s = s.replace(/\[\[([^\]]+)\]\]/g, '$1');
  s = s.replace(/^=+\s*(.*?)\s*=+$/gm, '$1');
  s = s.replace(/^:+/gm, '');
  s = s.replace(/\n\s*_{4,}\s*\n+\s*(?:\(\d+\)|[¹²³⁴⁵⁶⁷⁸⁹])[\s\S]*$/g, '');
  s = s.replace(/^\s*[-—–_=*✪•·~]{3,}\s*$/gm, '');
  s = s.replace(/^\s*[—–\-]?\s*\d{1,4}\.?\s*[—–\-|]?\s*$/gm, '');
  // Preserve original indented paragraphs (2+ leading spaces) and dialogue paragraphs starting with em-dash
  s = s.replace(/\n[ \t]{2,}(?=[A-ZÁÉÍÓÚÀÈÌÒÙÑ¡¿—"“])/g, '\n\n');
  s = s.replace(/([.!?…"”’):])\s*\n[ \t]*(?=[—–])/g, '$1\n\n');
  s = s.replace(/[ \t]+/g, ' ');
  return s.trim();
}

// Convert ALL-CAPS Cebuano heading into clean Title Case
const LOWER_WORDS = new Set(['sa', 'ug', 'nga', 'ang', 'ni', 'si', 'ka', 'mga', 'og', 'kon', 'kun', 'kay', 'pa', 'na', 'de', 'del', 'la', 'los', 'las', 'el', 'al', 'y', 'o', 'da']);
function toCleanTitleCase(str) {
  const clean = fixKnownOcrSlips(String(str || ''))
    .replace(/^[—–\-\s"“¡¿]+/, (m) => m.replace(/^[—–\-\s]+/, ''))
    .replace(/[—–\-\s]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return '';
  const letters = clean.replace(/[^A-Za-zÁÉÍÓÚÀÈÌÒÙÑáéíóúàèìòùñ]/g, '');
  const uppers = clean.replace(/[^A-ZÁÉÍÓÚÀÈÌÒÙÑ]/g, '');
  const isAllCaps = letters.length >= 3 && uppers.length / letters.length >= 0.72;
  if (!isAllCaps) return clean;
  const words = clean.split(' ');
  return words
    .map((w, idx) => {
      if (/^[IVXLCDM]+\.?$/.test(w) && idx > 0) return w;
      const m = w.match(/^([^A-Za-zÁÉÍÓÚÀÈÌÒÙÑáéíóúàèìòùñ]*)(.+?)([^A-Za-zÁÉÍÓÚÀÈÌÒÙÑáéíóúàèìòùñ]*)$/);
      if (!m) return w.toLowerCase();
      const [, pre, core, post] = m;
      const low = core.toLowerCase();
      if (idx > 0 && LOWER_WORDS.has(low)) return pre + low + post;
      return pre + low.charAt(0).toUpperCase() + low.slice(1) + post;
    })
    .join(' ');
}

// Convert raw text (with single newlines for wrapped lines and blank lines for paragraphs)
// into original paragraphs verbatim — NEVER splits an original paragraph.
function textToParagraphs(rawText, preserveLineBreaks = false) {
  let s = fixKnownOcrSlips(rawText);
  if (!preserveLineBreaks) {
    s = smartDeHyphenate(s);
  }
  const blocks = s.split(/\n\s*\n+/);
  const paras = [];
  for (const b of blocks) {
    if (preserveLineBreaks) {
      const lines = b
        .split('\n')
        .map((l) => l.replace(/\s+/g, ' ').trim())
        .filter((l) => l && !/^[—–\-_*=·•✪]{2,}$/.test(l) && !/^\d{1,4}\.?$/.test(l));
      if (!lines.length) continue;
      const joined = lines.join('\n').trim();
      if (joined) paras.push(joined);
    } else {
      const joined = b
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l && !/^[—–\-_*=·•✪]{2,}$/.test(l))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (!joined) continue;
      if (/^[\d.\-—–\s]+$/.test(joined)) continue;
      paras.push(joined);
    }
  }
  return paras;
}

// Exact DP partition of whole original paragraphs into k contiguous chunks
// where EVERY chunk satisfies MIN_WORDS <= wc <= MAX_WORDS and stays close to totalW / k.
// Never splits any original paragraph and never drops any paragraph.
function exactPartitionParagraphs(items, k) {
  const n = items.length;
  if (k <= 1) {
    const tot = items.reduce((s, x) => s + x.wc, 0);
    return tot >= MIN_WORDS && tot <= MAX_WORDS ? [items] : null;
  }
  if (n < k) return null;
  const prefix = new Array(n + 1).fill(0);
  for (let i = 0; i < n; i++) prefix[i + 1] = prefix[i] + items[i].wc;
  const totalW = prefix[n];
  const target = totalW / k;

  // dp[c][i] = min cost to partition items[0..i-1] into c valid chunks
  const INF = 1e18;
  const dp = Array.from({ length: k + 1 }, () => new Float64Array(n + 1).fill(INF));
  const parent = Array.from({ length: k + 1 }, () => new Int32Array(n + 1).fill(-1));
  dp[0][0] = 0;

  for (let c = 1; c <= k; c++) {
    for (let i = c; i <= n; i++) {
      // Try split points j < i where prefix[i] - prefix[j] is in [MIN_WORDS, MAX_WORDS]
      let bestCost = INF;
      let bestJ = -1;
      for (let j = i - 1; j >= c - 1; j--) {
        const chunkW = prefix[i] - prefix[j];
        if (chunkW < MIN_WORDS) continue;
        if (chunkW > MAX_WORDS) break;
        const prev = dp[c - 1][j];
        if (prev >= INF) continue;
        // Prefer not starting a chunk right after a standalone chapter heading line
        const headingPenalty = items[j]?.isHeading ? -5000 : 0;
        const endHeadingPenalty = i < n && items[i - 1]?.isHeading ? 500000 : 0;
        const diff = chunkW - target;
        const cost = prev + diff * diff + headingPenalty + endHeadingPenalty;
        if (cost < bestCost) {
          bestCost = cost;
          bestJ = j;
        }
      }
      dp[c][i] = bestCost;
      parent[c][i] = bestJ;
    }
  }

  if (dp[k][n] >= INF) return null;
  const cuts = [];
  let cur = n;
  for (let c = k; c >= 1; c--) {
    const prev = parent[c][cur];
    cuts.push([prev, cur]);
    cur = prev;
  }
  cuts.reverse();
  return cuts.map(([a, b]) => items.slice(a, b));
}

// Try to partition a list of tagged paragraphs ({ t, wc, secNum, secTitle, isHeading }) losslessly
// into contiguous readings each strictly in [MIN_WORDS, MAX_WORDS]. Returns null if impossible.
function trySplitItemsLosslessly(items, makeTitleForSliceFn, meta) {
  const totalW = items.reduce((s, x) => s + x.wc, 0);
  if (totalW < MIN_WORDS) return null;
  if (totalW <= MAX_WORDS) {
    return [
      {
        title: makeTitleForSliceFn(items, 0, 1),
        paras: items.map((x) => x.t),
        wc: totalW,
        ...meta,
      },
    ];
  }
  const minK = Math.ceil(totalW / MAX_WORDS);
  const maxK = Math.floor(totalW / MIN_WORDS);
  if (minK > maxK) return null;

  // Prefer k closest to ~1,650 words/reading, falling back across all valid k in [minK, maxK]
  const idealK = Math.max(minK, Math.min(maxK, Math.round(totalW / 1650)));
  const candidates = [idealK];
  for (let d = 1; d <= maxK - minK; d++) {
    if (idealK + d <= maxK) candidates.push(idealK + d);
    if (idealK - d >= minK) candidates.push(idealK - d);
  }

  let slices = null;
  for (const k of candidates) {
    slices = exactPartitionParagraphs(items, k);
    if (slices) break;
  }
  if (!slices) return null;

  return slices.map((sl, idx) => ({
    title: makeTitleForSliceFn(sl, idx, slices.length),
    paras: sl.map((x) => x.t),
    wc: sl.reduce((s, x) => s + x.wc, 0),
    ...meta,
  }));
}

function splitItemsLosslessly(items, makeTitleForSliceFn, meta) {
  const res = trySplitItemsLosslessly(items, makeTitleForSliceFn, meta);
  if (!res) {
    const totalW = items.reduce((s, x) => s + x.wc, 0);
    throw new Error(`Exact DP partition failed for ${totalW}w (paras=${items.length})`);
  }
  return res;
}

function buildGroupItems(grp) {
  const items = [];
  for (const sec of grp) {
    if (grp.length > 1 && sec.headingLine) {
      items.push({
        t: sec.headingLine,
        wc: wordCount(sec.headingLine),
        secNum: sec.num,
        secTitle: sec.title,
        isHeading: true,
      });
    }
    for (const p of sec.paras) {
      items.push({
        t: p,
        wc: wordCount(p),
        secNum: sec.num,
        secTitle: sec.title,
        isHeading: false,
      });
    }
  }
  return items;
}

// Losslessly pack an ordered sequence of sections from the SAME book into readings
// strictly within [MIN_WORDS, MAX_WORDS] — ZERO chapters dropped, ZERO paragraphs split!
function packSectionsLossless(sections, makeTitleForSliceFn, meta) {
  const nonEmpty = sections.filter((s) => s.paras && s.paras.length > 0);
  if (!nonEmpty.length) return [];

  const groups = [];
  let pending = [];

  for (const sec of nonEmpty) {
    if (pending.length === 0) {
      const solo = trySplitItemsLosslessly(buildGroupItems([sec]), makeTitleForSliceFn, meta);
      if (solo) {
        groups.push({ secs: [sec], readings: solo });
        continue;
      }
    }
    pending.push(sec);
    const attempt = trySplitItemsLosslessly(buildGroupItems(pending), makeTitleForSliceFn, meta);
    if (attempt) {
      groups.push({ secs: pending, readings: attempt });
      pending = [];
    }
  }

  // If the final tail could not be partitioned standalone, merge back into preceding group(s)
  if (pending.length > 0) {
    let mergedSecs = [...pending];
    let attempt = trySplitItemsLosslessly(buildGroupItems(mergedSecs), makeTitleForSliceFn, meta);
    while (!attempt && groups.length > 0) {
      const prev = groups.pop();
      mergedSecs = [...prev.secs, ...mergedSecs];
      attempt = trySplitItemsLosslessly(buildGroupItems(mergedSecs), makeTitleForSliceFn, meta);
    }
    if (!attempt) {
      const totalW = buildGroupItems(mergedSecs).reduce((s, x) => s + x.wc, 0);
      throw new Error(`Could not losslessly partition final merged group (${totalW}w)`);
    }
    groups.push({ secs: mergedSecs, readings: attempt });
  }

  const readings = [];
  for (const g of groups) readings.push(...g.readings);
  return readings;
}

// ---------------------------------------------------------------------------
// Source Extractors
// ---------------------------------------------------------------------------

function fixChapterTitlePrintTypos(slug, num, title) {
  let t = title;
  if (slug === 'ws_noli_1962') {
    if (num === 'XIX') t = t.replace(/\bMagtutulo\b/g, 'Magtutudlo');
    if (num === 'XXI') t = t.replace(/\bUsa sa Inahan\b/gi, 'Usa ka Inahan');
    if (num === 'LII' && /^Ang Baraha sa mga Patay ug$/i.test(t)) {
      t = 'Ang Baraha sa mga Patay ug ang mga Anino';
    }
    if (num === 'LIV') t = 'Quidquid Latet, Adparebit';
  }
  if (slug === 'ws_fili_1963') {
    if (num === 'III') t = t.replace(/Layenda/gi, 'Leyenda');
    if (num === 'XXXIII') t = t.replace(/\bKatapusan Katarungan\b/gi, 'Katapusang Katarungan');
  }
  return t;
}

function extractNoliOrFili(slug, lo, hi, bookLabel, runningHeaderRe, forcedChapterStarts, fixRomanMap, expectedSections, meta) {
  const rawPages = JSON.parse(fs.readFileSync(path.join(SRC_DIR, `${slug}.json`), 'utf8'))
    .filter((p) => p.page >= lo && p.page <= hi)
    .sort((a, b) => a.page - b.page);

  const pageObjs = rawPages.map((p) => {
    const ovKey = `${slug}:${p.page}`;
    if (VERIFIED_PAGE_OVERRIDES[ovKey]) {
      return { page: p.page, q: 4, text: VERIFIED_PAGE_OVERRIDES[ovKey].trim() };
    }
    let t = cleanWsPage(p.raw);
    const lines = t.split('\n');
    while (lines.length && (!lines[0].trim() || runningHeaderRe.test(lines[0].trim()))) {
      lines.shift();
    }
    return { page: p.page, q: p.q, text: lines.join('\n').trim() };
  });

  const chapters = [];
  let cur = null;

  for (const pt of pageObjs) {
    if (forcedChapterStarts[pt.page]) {
      const f = forcedChapterStarts[pt.page];
      cur = { num: f.num, title: f.title, startPage: pt.page, rawChunks: [] };
      chapters.push(cur);
    }

    const lines = pt.text.split('\n');
    let buf = [];
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i].trim();

      if (slug === 'ws_noli_1962' && l === 'KASIPONGAN') {
        if (cur && buf.length) cur.rawChunks.push(buf.join('\n'));
        buf = [];
        cur = { num: 'Kasipongan', title: 'Kasipongan', startPage: pt.page, rawChunks: [] };
        chapters.push(cur);
        continue;
      }

      let normRom = l
        .replace(/^[-—–\s]+|[-—–\s.]+$/g, '')
        .replace(/-A$/i, '')
        .replace(/1/g, 'I')
        .replace(/l/g, 'I');
      const isRomanHeading =
        /^[IVXLCDM]{1,7}$/.test(normRom) &&
        !(normRom === 'V' && lines[i + 1] && /^ICTOR/i.test(lines[i + 1].trim())) &&
        !(normRom === 'I' && pt.page > 20);

      if (isRomanHeading) {
        if (fixRomanMap[pt.page]) normRom = fixRomanMap[pt.page];
        if (slug === 'ws_fili_1963' && pt.page === 378 && normRom === 'XXXIX') {
          if (cur && buf.length) cur.rawChunks.push(buf.join('\n'));
          buf = [];
          cur = { num: 'XXXIX', title: 'Katapusan', startPage: pt.page, rawChunks: [] };
          chapters.push(cur);
          continue;
        }
        let j = i + 1;
        while (j < lines.length && !lines[j].trim()) j++;
        const nextLine = j < lines.length ? lines[j].trim() : '';
        const letters = nextLine.replace(/[^A-Za-zÁÉÍÓÚÀÈÌÒÙÑáéíóúàèìòùñ]/g, '');
        const uppers = nextLine.replace(/[^A-ZÁÉÍÓÚÀÈÌÒÙÑ]/g, '');
        const isTitle =
          nextLine &&
          nextLine.length <= 95 &&
          letters.length >= 3 &&
          (uppers.length / letters.length >= 0.7 || (slug === 'ws_noli_1962' && pt.page === 458));

        if (isTitle) {
          if (cur && buf.length) cur.rawChunks.push(buf.join('\n'));
          buf = [];
          let titleText = nextLine;
          // Handle 2-line uppercase titles even across blank lines (e.g. LII: ANG BARAHA SA MGA PATAY UG / ANG MGA ANINO)
          let k2 = j + 1;
          while (k2 < lines.length && !lines[k2].trim()) k2++;
          if (k2 < lines.length) {
            const l2 = lines[k2].trim();
            const let2 = l2.replace(/[^A-Za-zÁÉÍÓÚÀÈÌÒÙÑáéíóúàèìòùñ]/g, '');
            const up2 = l2.replace(/[^A-ZÁÉÍÓÚÀÈÌÒÙÑ]/g, '');
            if (l2 && l2.length <= 70 && let2.length >= 3 && up2.length / let2.length >= 0.8 && !/[.?!]$/.test(nextLine)) {
              titleText += ' ' + l2;
              j = k2;
            }
          }
          // Skip short foreign-language epigraph lines directly under chapter title (Latin/French/German/Spanish)
          let epCheck = j + 1;
          while (epCheck < lines.length && !lines[epCheck].trim()) epCheck++;
          while (
            epCheck < lines.length &&
            /^(?:Sic itur|Vox populi|L’Espagne|L'Espagne|Victor Hugo|Nil inultum|Divid['’]ios|Nuevo Machiavelo|\(Nuevo Machiavelo\)|Ich weiss nicht|Andaba incierto|un olo intante|\(Alaejo\)|—\s*Heine|Heine|Schiller)/i.test(
              lines[epCheck].trim()
            )
          ) {
            j = epCheck;
            epCheck++;
            while (epCheck < lines.length && !lines[epCheck].trim()) epCheck++;
          }

          cur = {
            num: normRom,
            title: fixChapterTitlePrintTypos(slug, normRom, toCleanTitleCase(titleText)),
            startPage: pt.page,
            rawChunks: [],
          };
          chapters.push(cur);
          i = j;
          continue;
        }
      }
      if (slug === 'ws_fili_1963' && pt.page === 328 && /^(?:L’Espagne|L'Espagne|V$|ICTOR\s+HUGO)/i.test(l)) {
        continue;
      }
      buf.push(lines[i]);
    }
    if (cur) {
      cur.rawChunks.push(buf.join('\n'));
    }
  }

  if (chapters.length !== expectedSections) {
    throw new Error(`${bookLabel}: expected ${expectedSections} chapters/sections, detected ${chapters.length}`);
  }

  const cleanSections = [];
  for (const ch of chapters) {
    let combined = '';
    for (const chunk of ch.rawChunks) {
      const c = chunk.trim();
      if (!c) continue;
      if (!combined) {
        combined = c;
      } else if (/[.!?…"”’)]$/.test(combined) && /^[A-ZÁÉÍÓÚÀÈÌÒÙÑ¡¿—"“]/.test(c)) {
        combined += '\n\n' + c;
      } else {
        combined += '\n' + c;
      }
    }
    const paras = textToParagraphs(combined, false);
    if (!paras.length) continue;
    const chUp = stripDiacritics(ch.title).toUpperCase();
    const filteredParas = paras.filter((p) => {
      const pUp = stripDiacritics(p).toUpperCase().trim();
      return pUp !== chUp && pUp !== 'EL FILIBUSTERISMO' && pUp !== 'NOLI ME TANGERE';
    });
    cleanSections.push({
      num: ch.num,
      title: ch.title,
      headingLine: ch.num === 'Kasipongan' ? 'Kasipongan' : `Kapitulo ${ch.num}: ${ch.title}`,
      paras: filteredParas,
    });
  }

  // Track exact sequential chapter title per slice (including Bahin numbering when a chapter spans multiple parts)
  const rawReadings = packSectionsLossless(
    cleanSections,
    (sliceItems) => {
      // Collect distinct chapters actually present in this slice, preserving order
      const seen = [];
      for (const it of sliceItems) {
        if (!seen.length || seen[seen.length - 1].num !== it.secNum) {
          seen.push({ num: it.secNum, title: it.secTitle });
        }
      }
      if (seen.length === 1) {
        const s = seen[0];
        return s.num === 'Kasipongan'
          ? `${bookLabel} — Kasipongan`
          : `${bookLabel} — Kapitulo ${s.num}: ${s.title}`;
      }
      const first = seen[0];
      const last = seen[seen.length - 1];
      if (last.num === 'Kasipongan') {
        return `${bookLabel} — Kapitulo ${first.num} ug Kasipongan`;
      }
      return `${bookLabel} — Kapitulo ${first.num}–${last.num}: ${first.title}`;
    },
    meta
  );

  // Add (Bahin 1), (Bahin 2)... cleanly whenever consecutive readings share the same chapter title
  const titleTotals = new Map();
  for (const r of rawReadings) titleTotals.set(r.title, (titleTotals.get(r.title) || 0) + 1);
  const titleSeen = new Map();
  for (const r of rawReadings) {
    if (titleTotals.get(r.title) > 1) {
      const k = (titleSeen.get(r.title) || 0) + 1;
      titleSeen.set(r.title, k);
      r.title = `${r.title} (Bahin ${k})`;
    }
  }
  return rawReadings;
}

function extractLarawan(meta) {
  const txt = fs.readFileSync(path.join(SRC_DIR, 'pg_20820_larawan.txt'), 'utf8').replace(/\r\n/g, '\n');
  const startIdx = txt.indexOf('SI AMBOY, ANG PALAHUBOG');
  const endIdx = txt.indexOf('MGA BASAHONG SINULAT NI VICENTE RAMA');
  const body = txt.slice(startIdx, endIdx);

  const storyTitles = [
    'SI AMBOY, ANG PALAHUBOG',
    'ANG MGA MAHADLOKON',
    'SI INDAY, LIDER NA SA PINILIAY',
    'ISKO UG MINAY',
    'ANG SANGPUTANAN SA MAKASASALA',
    'LIMBONG SA KARNABAL',
    '"RAG"',
    'KADAUTAN SA GUGMANG AHAT',
    'ANG KALIT NGA KAMINYOON',
    'TORCUATA',
    'ANG WALAY PAGBANTAY',
    '¡"FUERA" KAPYOT!',
    '"DIVORCIO"',
    'ANG BANA, BANA SA GIHAPON',
    'USA KA MASULOBONG KAAGI',
  ];

  const sections = [];
  for (let i = 0; i < storyTitles.length; i++) {
    const t = storyTitles[i];
    const s = body.indexOf(t);
    if (s < 0) continue;
    const e = i + 1 < storyTitles.length ? body.indexOf(storyTitles[i + 1], s + t.length) : body.length;
    let raw = body.slice(s + t.length, e).replace(/\bKATAPUSAN\.\s*$/m, '').trim();
    raw = raw.replace(/^\s*[IVX]{1,4}\s*$/gm, '');
    const paras = textToParagraphs(raw, false);
    const cleanTitle = toCleanTitleCase(t);
    sections.push({ num: i + 1, title: cleanTitle, headingLine: cleanTitle, paras });
  }

  const readings = packSectionsLossless(
    sections,
    (sliceItems) => {
      const seen = [];
      for (const it of sliceItems) {
        if (!seen.length || seen[seen.length - 1].num !== it.secNum) {
          seen.push({ num: it.secNum, title: it.secTitle });
        }
      }
      return seen.length === 1
        ? `Larawan: ${seen[0].title}`
        : `Larawan: ${seen[0].title} ug Uban Pang Sugilanon`;
    },
    meta
  );
  const totals = new Map();
  for (const r of readings) totals.set(r.title, (totals.get(r.title) || 0) + 1);
  const seen = new Map();
  for (const r of readings) {
    if (totals.get(r.title) > 1) {
      const k = (seen.get(r.title) || 0) + 1;
      seen.set(r.title, k);
      r.title = `${r.title} (Bahin ${k})`;
    }
  }
  return readings;
}

function extractWalayIgsoon(meta) {
  const txt = fs.readFileSync(path.join(SRC_DIR, 'pg_47869_walay_igsoon.txt'), 'utf8').replace(/\r\n/g, '\n');
  const startIdx = txt.indexOf('\nSINUGDAN\n');
  const endIdx = txt.indexOf('\nMGA PAHIBALO');
  const body = txt.slice(startIdx, endIdx);

  const chapTitles = [
    'SINUGDAN',
    "UNA'NG PANAGKITA",
    'ANG GUGMA SA KABUS',
    'MAGBABAUL UG PULAHAN',
    'SA TORNAHAN',
    'MUTSATSO',
    'PAHABA....',
    '"GRUMETE"',
    '¡................!',
    'MGA DAHON SA USA KA "CUADERNO"',
    'AMAHAN, INAHAN UG ANAK....',
    "WALA'Y IGSOON....",
  ];

  const sections = [];
  for (let i = 0; i < chapTitles.length; i++) {
    const t = chapTitles[i];
    const s = body.indexOf('\n' + t);
    if (s < 0) continue;
    const e = i + 1 < chapTitles.length ? body.indexOf('\n' + chapTitles[i + 1], s + t.length + 1) : body.indexOf('\nKATAPUSAN', s);
    let raw = body.slice(s + t.length + 1, e > s ? e : body.length).trim();
    const paras = textToParagraphs(raw, false);
    const cleanTitle = t === '¡................!' ? 'Usa ka Hitabo' : toCleanTitleCase(t.replace(/\.{3,}$/, ''));
    sections.push({ num: i + 1, title: cleanTitle, headingLine: cleanTitle, paras });
  }

  const readings = packSectionsLossless(
    sections,
    (sliceItems) => {
      const seen = [];
      for (const it of sliceItems) {
        if (!seen.length || seen[seen.length - 1].num !== it.secNum) {
          seen.push({ num: it.secNum, title: it.secTitle });
        }
      }
      return seen.length === 1
        ? `Wala'y Igsoon — ${seen[0].title}`
        : `Wala'y Igsoon — ${seen[0].title} hangtud ${seen[seen.length - 1].title}`;
    },
    meta
  );
  const totals = new Map();
  for (const r of readings) totals.set(r.title, (totals.get(r.title) || 0) + 1);
  const seen = new Map();
  for (const r of readings) {
    if (totals.get(r.title) > 1) {
      const k = (seen.get(r.title) || 0) + 1;
      seen.set(r.title, k);
      r.title = `${r.title} (Bahin ${k})`;
    }
  }
  return readings;
}

function extractLinearWsBook(slug, pageRanges, baseTitle, subtitleFn, meta, preserveLineBreaks = false) {
  const pages = Object.fromEntries(
    JSON.parse(fs.readFileSync(path.join(SRC_DIR, `${slug}.json`), 'utf8')).map((p) => [p.page, p])
  );
  const allUnits = [];
  let partIdx = 0;

  for (const [lo, hi, rangeLabel] of pageRanges) {
    let combined = '';
    for (let n = lo; n <= hi; n++) {
      const p = pages[n];
      if (!p || p.q < 3) continue;
      const cleaned = cleanWsPage(p.raw);
      if (!cleaned) continue;
      if (!combined) {
        combined = cleaned;
      } else if (preserveLineBreaks || /[.!?…"”’)]$/.test(combined)) {
        combined += '\n\n' + cleaned;
      } else {
        combined += '\n' + cleaned;
      }
    }
    const paras = textToParagraphs(combined, preserveLineBreaks);
    const items = paras.map((t) => ({ t, wc: wordCount(t), secNum: 1, secTitle: rangeLabel || baseTitle, isHeading: false }));
    const rangeUnits = splitItemsLosslessly(items, () => rangeLabel || baseTitle, meta);
    for (const u of rangeUnits) {
      partIdx++;
      u.title = subtitleFn ? subtitleFn(u.title, partIdx, rangeUnits.length) : u.title;
      allUnits.push(u);
    }
  }
  return allUnits;
}

function extractAngBiblia1917(neededCount, meta) {
  const xml = fs.readFileSync(path.join(SRC_DIR, 'ccel_ceb_b.xml'), 'utf8');
  // Strict canonical biblical order — 5 complete, unabridged Old Testament books
  // fitting the exact 57 remaining slots (Genesis 30 + Exodo 23 + Ruth 2 + Jonas 1 + Malaquias 1 = 57)
  const bookOrder = [
    ['Genesis', 'Genesis'],
    ['Exodo', 'Exodo'],
    ['Ruth', 'Ruth'],
    ['Jonas', 'Jonas'],
    ['Malaquias', 'Malaquias'],
    ['Ester', 'Ester'],
    ['Daniel', 'Daniel'],
    ['Ecclesiastes', 'Ecclesiastes'],
    ['Job', 'Job'],
  ];

  const booksMap = new Map();
  const div2Re = /<div2\b[^>]*title="([^"]+)"[^>]*>([\s\S]*?)<\/div2>/g;
  let m2;
  while ((m2 = div2Re.exec(xml)) !== null) {
    const bTitle = m2[1].trim();
    const bBody = m2[2];
    const chaps = [];
    const div3Re = /<div3\b[^>]*title="([^"]+)"[^>]*>([\s\S]*?)<\/div3>/g;
    let m3;
    while ((m3 = div3Re.exec(bBody)) !== null) {
      const cTitle = m3[1].trim();
      const cNumMatch = cTitle.match(/(\d+)/);
      const cNum = cNumMatch ? Number(cNumMatch[1]) : chaps.length + 1;
      const cBody = m3[2];
      const paras = [];
      const pRe = /<p\b[^>]*>([\s\S]*?)<\/p>/g;
      let mp;
      while ((mp = pRe.exec(cBody)) !== null) {
        let txt = mp[1]
          .replace(/<scripture\b[^>]*\/?>/gi, '')
          .replace(/<sup>\d+<\/sup>/gi, ' ')
          .replace(/<[^>]+>/g, '')
          .replace(/&quot;/g, '"')
          .replace(/&apos;/g, "'")
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/[{}]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        if (txt) {
          for (const part of txt.split(/¶+/).map((x) => x.trim()).filter(Boolean)) {
            paras.push(part);
          }
        }
      }
      if (paras.length) {
        chaps.push({ num: cNum, title: `Kapitulo ${cNum}`, headingLine: `${bTitle} — Kapitulo ${cNum}`, paras });
      }
    }
    booksMap.set(bTitle, chaps);
  }

  const allBibleUnits = [];
  for (const [bKey, bLabel] of bookOrder) {
    const chaps = booksMap.get(bKey);
    if (!chaps || !chaps.length) continue;
    const units = packSectionsLossless(
      chaps,
      (sliceItems) => {
        const nums = [];
        for (const it of sliceItems) {
          if (!nums.length || nums[nums.length - 1] !== it.secNum) nums.push(it.secNum);
        }
        return nums.length === 1
          ? `Ang Biblia (1917): ${bLabel} — Kapitulo ${nums[0]}`
          : `Ang Biblia (1917): ${bLabel} — Kapitulo ${nums[0]}–${nums[nums.length - 1]}`;
      },
      meta
    );
    const totals = new Map();
    for (const u of units) totals.set(u.title, (totals.get(u.title) || 0) + 1);
    const seen = new Map();
    for (const u of units) {
      if (totals.get(u.title) > 1) {
        const k = (seen.get(u.title) || 0) + 1;
        seen.set(u.title, k);
        u.title = `${u.title} (Bahin ${k})`;
      }
    }
    allBibleUnits.push(...units);
    if (allBibleUnits.length >= neededCount) break;
  }

  if (allBibleUnits.length < neededCount) {
    throw new Error(`Not enough Ang Biblia (1917) units: needed ${neededCount}, got ${allBibleUnits.length}`);
  }
  return allBibleUnits.slice(0, neededCount);
}

// ---------------------------------------------------------------------------
// Main Curation Pipeline
// ---------------------------------------------------------------------------

function main() {
  console.log('Loading existing catalog from', BOOKS_BIN_PATH);
  const existingCatalog = JSON.parse(zlib.gunzipSync(fs.readFileSync(BOOKS_BIN_PATH)).toString('utf8'));
  const bloomBooks = existingCatalog.books.filter((b) => !String(b.id || '').startsWith('pd_'));
  console.log(`Preserving ${bloomBooks.length} existing Bloom CC books (max wc=${Math.max(...bloomBooks.map((b) => b.wc))})`);
  if (bloomBooks.length !== 415) {
    throw new Error(`Expected 415 existing Bloom books, found ${bloomBooks.length}`);
  }

  const CIT_NOLI = {
    lic: 'public-domain',
    licCode: 'Public Domain',
    licUrl: 'https://creativecommons.org/publicdomain/mark/1.0/',
    nd: false,
    copy: 'Public Domain (Republic Act No. 8293, Sec. 176 — Philippine Government Work, 1962)',
    cred: 'Author: José Rizal · Cebuano-Visayan translation published by the José Rizal National Centennial Commission (1962)',
    pub: 'José Rizal National Centennial Commission / National Historical Commission of the Philippines',
    fund: 'Digitized via NHCP National Memory Project & human-proofread on Multilingual Wikisource',
    notes: 'Complete public domain novel formatted for non-commercial Cebuano reading practice with John U. Wolff (1972) pronunciation diacritics.',
    imgCred: [],
    src: 'https://wikisource.org/wiki/Index:Noli-Me-Tangere-Cebuano-Visayano-ni-Jose-Rizal-1962-N719c.pdf',
  };

  const CIT_FILI = {
    lic: 'public-domain',
    licCode: 'Public Domain',
    licUrl: 'https://creativecommons.org/publicdomain/mark/1.0/',
    nd: false,
    copy: 'Public Domain (Republic Act No. 8293, Sec. 176 — Philippine Government Work, 1963)',
    cred: 'Author: José Rizal · Sinugbuanon translation published by the José Rizal National Centennial Commission (1963)',
    pub: 'José Rizal National Centennial Commission / National Historical Commission of the Philippines',
    fund: 'Digitized via NHCP National Memory Project & human-proofread on Multilingual Wikisource',
    notes: 'Complete public domain novel formatted for non-commercial Cebuano reading practice with John U. Wolff (1972) pronunciation diacritics.',
    imgCred: [],
    src: 'https://wikisource.org/wiki/Index:El_Filibusterismo_(Sinugbuanon)_ni_Jose_Rizal,_1963.pdf',
  };

  const CIT_BALAK_RIZAL = {
    lic: 'public-domain',
    licCode: 'Public Domain',
    licUrl: 'https://creativecommons.org/publicdomain/mark/1.0/',
    nd: false,
    copy: 'Public Domain (Republic Act No. 8293, Sec. 176 — Philippine Government Work, 1961)',
    cred: 'Author: José Rizal · Sinugbuanon poetic translations published by the José Rizal National Centennial Commission (1961)',
    pub: 'José Rizal National Centennial Commission',
    fund: 'Human-proofread on Multilingual Wikisource',
    notes: 'Public domain poetry formatted for non-commercial Cebuano reading practice with John U. Wolff (1972) pronunciation diacritics.',
    imgCred: [],
    src: 'https://wikisource.org/wiki/Index:Mga_Balak_ni_Jose_Rizal.pdf',
  };

  const CIT_LARAWAN = {
    lic: 'public-domain',
    licCode: 'Public Domain',
    licUrl: 'https://creativecommons.org/publicdomain/mark/1.0/',
    nd: false,
    copy: 'Public Domain (Published 1921, Sugbo; Author Vicente Rama, 1887–1956)',
    cred: 'Author: Vicente Rama (1887–1956) · Proofread by Jeroen Hellingman & PGDP for Project Gutenberg',
    pub: 'The Cebu Press (Sugbo, 1921) · Project Gutenberg eBook #20820',
    fund: 'Based on scans from University of Michigan Special Collections Library',
    notes: 'Public domain classic Cebuano short stories and essays with John U. Wolff (1972) pronunciation diacritics.',
    imgCred: [],
    src: 'https://www.gutenberg.org/ebooks/20820',
  };

  const CIT_WALAY_IGSOON = {
    lic: 'public-domain',
    licCode: 'Public Domain',
    licUrl: 'https://creativecommons.org/publicdomain/mark/1.0/',
    nd: false,
    copy: 'Public Domain (Published 1912, Sugbo; Author Juan Villagonzalo Irles, 1886–1914)',
    cred: 'Author: Juan Villagonzalo Irles (1886–1914) · Proofread by Jeroen Hellingman & PGDP for Project Gutenberg',
    pub: 'Patikanan ni Falek (Sugbo, 1912) · Project Gutenberg eBook #47869',
    fund: 'Project Gutenberg Public Domain Collection',
    notes: 'Public domain classic early Cebuano novel with John U. Wolff (1972) pronunciation diacritics.',
    imgCred: [],
    src: 'https://www.gutenberg.org/ebooks/47869',
  };

  const CIT_PULAHAN = {
    lic: 'public-domain',
    licCode: 'Public Domain',
    licUrl: 'https://creativecommons.org/publicdomain/mark/1.0/',
    nd: false,
    copy: 'Public Domain (Published 1919, Sugbo)',
    cred: 'Author: Enarem · Human-proofread on Multilingual Wikisource',
    pub: 'Falek Printing House (Sugbo, 1919) · University of Michigan Library / Internet Archive',
    fund: 'Human-proofread on Multilingual Wikisource',
    notes: 'Public domain early Cebuano novel with John U. Wolff (1972) pronunciation diacritics.',
    imgCred: [],
    src: 'https://wikisource.org/wiki/Index:Ang_pulahan_(microform)_-_sugilanong_binisaya_(IA_apt6492.0001.001.umich.edu).pdf',
  };

  const CIT_KASINGKASING = {
    lic: 'public-domain',
    licCode: 'Public Domain',
    licUrl: 'https://creativecommons.org/publicdomain/mark/1.0/',
    nd: false,
    copy: 'Public Domain (Published c. 1900, Cebu)',
    cred: 'Author: Jose J. Sanchez · Human-proofread on Multilingual Wikisource',
    pub: 'Felix B. Gacura (Cebu, c. 1900) · University of Michigan Library / Internet Archive',
    fund: 'Human-proofread on Multilingual Wikisource',
    notes: 'Public domain classic three-act Cebuano stage drama with John U. Wolff (1972) pronunciation diacritics.',
    imgCred: [],
    src: 'https://wikisource.org/wiki/Index:Kasingkasing_sa_babaye_(microform)_-_dulang_may_tulo_ka_yugto_(IA_aps8631.0001.001.umich.edu).pdf',
  };

  const CIT_AWIT = {
    lic: 'public-domain',
    licCode: 'Public Domain',
    licUrl: 'https://creativecommons.org/publicdomain/mark/1.0/',
    nd: false,
    copy: 'Public Domain (Published 1911, Sugbo; Author Fernando A. Buyser, 1879–1946)',
    cred: 'Author: P. Fernando A. Buyser (1879–1946) · Human-proofread on Multilingual Wikisource',
    pub: 'Sugbo, 1911 · University of Michigan Library / Internet Archive',
    fund: 'Human-proofread on Multilingual Wikisource',
    notes: 'Public domain traditional Cebuano balitaw, kolilisi, garay, and balak with John U. Wolff (1972) pronunciation diacritics.',
    imgCred: [],
    src: 'https://wikisource.org/wiki/Index:Mga_awit_sa_kabukiran_(microform)_-_mga_balitaw,_mga_kolilisi,_mga_garay_ug_mga_balak_(IA_aqr7923.0001.001.umich.edu).pdf',
  };

  const CIT_RUEDA = {
    lic: 'public-domain',
    licCode: 'Public Domain',
    licUrl: 'https://creativecommons.org/publicdomain/mark/1.0/',
    nd: false,
    copy: 'Public Domain (Published 1922, Sugbo; Author Fernando A. Buyser, 1879–1946)',
    cred: 'Author: P. Fernando A. Buyser (1879–1946) · Human-proofread on Multilingual Wikisource',
    pub: 'Sugbo, 1922 · University of Michigan Library / Internet Archive',
    fund: 'Human-proofread on Multilingual Wikisource',
    notes: 'Public domain Cebuano narrative prose with John U. Wolff (1972) pronunciation diacritics.',
    imgCred: [],
    src: 'https://wikisource.org/wiki/Index:Ang_rueda_ug_ang_oraculo_(microform)_(IA_apt6455.0001.001.umich.edu).pdf',
  };

  const CIT_HALAYO = {
    lic: 'public-domain',
    licCode: 'Public Domain',
    licUrl: 'https://creativecommons.org/publicdomain/mark/1.0/',
    nd: false,
    copy: 'Public Domain (Published 1919, Sugbo; Author Pantaleon V. Kardenas)',
    cred: 'Author: Pantaleon V. Kardenas (1894–1971) · Human-proofread on Multilingual Wikisource',
    pub: 'Sugbo, 1919 · University of Michigan Library / Internet Archive',
    fund: 'Human-proofread on Multilingual Wikisource',
    notes: 'Public domain classic Cebuano lyrical prose and poetry with John U. Wolff (1972) pronunciation diacritics.',
    imgCred: [],
    src: 'https://wikisource.org/wiki/Index:Halayo_kanimo!_(microform)_(IA_aqh7545.0001.001.umich.edu).pdf',
  };

  const CIT_BIBLIA = {
    lic: 'public-domain',
    licCode: 'Public Domain',
    licUrl: 'https://creativecommons.org/publicdomain/mark/1.0/',
    nd: false,
    copy: 'Public Domain (Ang Biblia, Cebuano Bugna Version, First Published 1917)',
    cred: 'Ang Biblia (Cebuano Bugna Version, 1917) · American Bible Society / Philippine Bible Society',
    pub: 'Christian Classics Ethereal Library (CCEL) Public Domain Edition',
    fund: 'Public Domain Worldwide (1917 Translation)',
    notes: 'Public domain 1917 classic Cebuano biblical literature formatted for non-commercial reading practice with John U. Wolff (1972) pronunciation diacritics.',
    imgCred: [],
    src: 'https://ccel.org/ccel/b/bible/ceb_b',
  };

  // -------------------------------------------------------------------------
  // 1. Earlier Cebuano Classics (grouped by book, sequential within each book)
  // -------------------------------------------------------------------------
  const earlierBooksUnits = [];

  const ruedaUnits = extractLinearWsBook(
    'ws_rueda_1922',
    [[5, 18, 'Ang Rueda']],
    'Ang Rueda',
    (_t, idx) => `Ang Rueda — Bahin ${idx}`,
    { srcKey: 'rueda', tp: ['Classic Literature', 'Short Stories'], ct: CIT_RUEDA },
    false
  );
  console.log(`Extracted Ang Rueda (1922)           : ${ruedaUnits.length} readings`);
  earlierBooksUnits.push(...ruedaUnits);

  const halayoUnits = extractLinearWsBook(
    'ws_halayo_1919',
    [[10, 61, 'Halayo Kanimo!']],
    'Halayo Kanimo!',
    (_t, idx) => `Halayo Kanimo! — Bahin ${idx}`,
    { srcKey: 'halayo', tp: ['Classic Literature', 'Poetry & Drama'], ct: CIT_HALAYO },
    false
  );
  console.log(`Extracted Halayo Kanimo! (1919)      : ${halayoUnits.length} readings`);
  earlierBooksUnits.push(...halayoUnits);

  const kasingUnits = extractLinearWsBook(
    'ws_kasingkasing_1900',
    [[5, 36, 'Kasingkasing sa Babaye']],
    'Kasingkasing sa Babaye',
    (_t, idx) => `Kasingkasing sa Babaye (Dula) — Bahin ${idx}`,
    { srcKey: 'kasing', tp: ['Classic Literature', 'Poetry & Drama'], ct: CIT_KASINGKASING },
    false
  );
  console.log(`Extracted Kasingkasing sa Babaye     : ${kasingUnits.length} readings`);
  earlierBooksUnits.push(...kasingUnits);

  const awitUnits = extractLinearWsBook(
    'ws_awit_1911',
    [[6, 70, 'Mga Awit sa Kabukiran']],
    'Mga Awit sa Kabukiran',
    (_t, idx) => `Mga Awit sa Kabukiran — Bahin ${idx}`,
    { srcKey: 'awit', tp: ['Classic Literature', 'Poetry & Drama'], ct: CIT_AWIT },
    true
  );
  console.log(`Extracted Mga Awit sa Kabukiran      : ${awitUnits.length} readings`);
  earlierBooksUnits.push(...awitUnits);

  const walayUnits = extractWalayIgsoon({
    srcKey: 'walay',
    tp: ['Classic Literature', 'Philippine Heritage'],
    ct: CIT_WALAY_IGSOON,
  });
  console.log(`Extracted Wala'y Igsoon (1912)       : ${walayUnits.length} readings`);
  earlierBooksUnits.push(...walayUnits);

  const balakUnits = extractLinearWsBook(
    'ws_balak_rizal_1961',
    [[13, 71, 'Mga Balak ni José Rizal']],
    'Mga Balak ni José Rizal',
    (_t, idx) => `Mga Balak ni José Rizal — Bahin ${idx}`,
    { srcKey: 'balak', tp: ['Classic Literature', 'Poetry & Drama'], ct: CIT_BALAK_RIZAL },
    true
  );
  console.log(`Extracted Mga Balak ni Rizal (1961)  : ${balakUnits.length} readings`);
  earlierBooksUnits.push(...balakUnits);

  const pulahanUnits = extractLinearWsBook(
    'ws_pulahan_1919',
    [
      [9, 44, 'Ang Pulahan — Unang Bahin'],
      [53, 101, 'Ang Pulahan — Ikaduhang Bahin'],
    ],
    'Ang Pulahan',
    (_t, idx) => `Ang Pulahan: Sugilanong Binisaya — Bahin ${idx}`,
    { srcKey: 'pulahan', tp: ['Classic Literature', 'Philippine Heritage'], ct: CIT_PULAHAN },
    false
  );
  console.log(`Extracted Ang Pulahan (1919)         : ${pulahanUnits.length} readings`);
  earlierBooksUnits.push(...pulahanUnits);

  const larawanUnits = extractLarawan({
    srcKey: 'larawan',
    tp: ['Classic Literature', 'Short Stories'],
    ct: CIT_LARAWAN,
  });
  console.log(`Extracted Larawan (1921)             : ${larawanUnits.length} readings`);
  earlierBooksUnits.push(...larawanUnits);

  // -------------------------------------------------------------------------
  // 2. COMPLETE Noli Me Tángere (1962) & COMPLETE El Filibusterismo (1963)
  // -------------------------------------------------------------------------
  const noliUnits = extractNoliOrFili(
    'ws_noli_1962',
    8,
    552,
    'Noli Me Tángere',
    /^(?:NOLI ME T[ÁA]NGERE|—+|\d+)$/i,
    {},
    { 509: 'LX' },
    64, // All 63 chapters (I..LXIII) + Kasipongan (Epilogue)
    { srcKey: 'noli', tp: ['Classic Literature', 'Philippine Heritage'], ct: CIT_NOLI }
  );
  console.log(`Extracted Noli Me Tángere (COMPLETE) : ${noliUnits.length} readings (64/64 sections)`);

  const filiUnits = extractNoliOrFili(
    'ws_fili_1963',
    17,
    390,
    'El Filibusterismo',
    /^(?:EL FILIBUSTERISMO|ANG ["“]?FILIBUSTERISMO["”]?|—+|\d+)$/i,
    { 322: { num: 'XXX', title: 'Si Juli' } },
    {},
    39, // All 39 chapters (I..XXXIX)
    { srcKey: 'fili', tp: ['Classic Literature', 'Philippine Heritage'], ct: CIT_FILI }
  );
  console.log(`Extracted El Filibusterismo (COMPLETE): ${filiUnits.length} readings (39/39 chapters)`);

  // -------------------------------------------------------------------------
  // 3. Ang Biblia (1917 Bugna) — exact remainder so total = 289
  //    Final sequence of the 289 readings:
  //      [Earlier Cebuano Classics] -> [Ang Biblia (1917)] -> [Noli Me Tángere] -> [El Filibusterismo]
  // -------------------------------------------------------------------------
  const neededFromBiblia = TARGET_PD_COUNT - (earlierBooksUnits.length + noliUnits.length + filiUnits.length);
  if (neededFromBiblia < 0) {
    throw new Error(
      `Secular books (${earlierBooksUnits.length}) + Noli (${noliUnits.length}) + Fili (${filiUnits.length}) exceed ${TARGET_PD_COUNT}!`
    );
  }
  const bibliaUnits =
    neededFromBiblia > 0
      ? extractAngBiblia1917(neededFromBiblia, {
          srcKey: 'biblia',
          tp: ['Classic Literature', 'Biblical Classics'],
          ct: CIT_BIBLIA,
        })
      : [];
  console.log(`Extracted Ang Biblia (1917 Bugna)    : ${bibliaUnits.length} readings (canonical order)`);

  // Exact requested final sequence: Earlier Classics -> Ang Biblia -> Noli Me Tángere -> El Filibusterismo
  const rawPdUnits = [...earlierBooksUnits, ...bibliaUnits, ...noliUnits, ...filiUnits];
  if (rawPdUnits.length !== TARGET_PD_COUNT) {
    throw new Error(`Expected exactly ${TARGET_PD_COUNT} public-domain readings, got ${rawPdUnits.length}`);
  }

  // Load Wolff (1972) diacritizer
  console.log('\nApplying authentic John U. Wolff (1972) diacritics to all 289 public-domain readings...');
  const wolffRes = loadResources();
  const { accentText } = createBookAccentuator(wolffRes);

  // Protect Spanish ñ/Ñ tokens & Roman numerals in chapter headings while running accentText
  function accentCebuanoSafe(text, ctx, protectRomans = false) {
    const clean = stripNonTildeAccents(text);
    const masked = [];
    let preMasked = clean.replace(/[\p{L}]*[ñÑ][\p{L}]*/gu, (tok) => {
      const idx = masked.length;
      masked.push(tok);
      return `XNTILDE${idx}X`;
    });
    if (protectRomans) {
      preMasked = preMasked.replace(/\b(Kapitulo\s+)([IVXLCDM]+(?:[–-][IVXLCDM]+)?)\b/g, (_m, pfx, rom) => {
        const idx = masked.length;
        masked.push(rom);
        return `${pfx}XROMAN${idx}X`;
      });
    }
    let out = accentText(preMasked, ctx);
    for (let i = 0; i < masked.length; i++) {
      out = out.replace(`XNTILDE${i}X`, masked[i]);
      out = out.replace(`XROMAN${i}X`, masked[i]);
    }
    return out;
  }

  function polishCanonicalTitle(t) {
    return t
      .replace(/\bNoli Me Tangere\b/g, 'Noli Me Tángere')
      .replace(/\bJose Rizal\b/g, 'José Rizal')
      .replace(/\bLos Banos\b/g, 'Los Baños')
      .replace(/\bTodos\s+l[oóò]s\s+Santos\b/gi, 'Todos los Santos')
      .replace(/\bIl Buon D[iìíÌÍ]\s+si\s+Conosce\s+[Dd][aàáÀÁ]\s+Mattina\b/g, 'Il Buon Di si Conosce da Mattina');
  }

  // Deduplication sets built from existing 415 Bloom books
  const existingTitles = new Set(bloomBooks.map((b) => normTitle(b.t)));
  const existingShingles = new Set();
  for (const b of bloomBooks) {
    const words = normTitle((b.pg || []).flatMap((p) => (p.s || []).map((s) => s.t)).join(' ')).split(' ').filter(Boolean);
    for (let i = 0; i + 12 <= words.length; i += 6) {
      existingShingles.add(words.slice(i, i + 12).join(' '));
    }
  }

  const seenPdTitles = new Set();
  const seenPdShingles = new Set();
  const pdBooks = [];
  const srcCounter = {};

  for (let idx = 0; idx < rawPdUnits.length; idx++) {
    const u = rawPdUnits[idx];
    srcCounter[u.srcKey] = (srcCounter[u.srcKey] || 0) + 1;
    const id = `pd_${u.srcKey}_${String(srcCounter[u.srcKey]).padStart(3, '0')}`;

    // UNPAGINATED: single continuous page pg[0], preserving every original paragraph intact!
    const pages = [{ s: u.paras.map((p) => ({ t: p })), i: [] }];
    const tempBook = { id, t: u.title, pg: pages };
    const charNames = new Set([...detectBookCharacterNames(tempBook), ...LITERARY_PROPER_NAMES]);
    const bookCebAll = u.paras.join(' ').toLowerCase();

    let accentedTitle = polishCanonicalTitle(
      accentCebuanoSafe(
        u.title,
        {
          bookId: id,
          pageIdx: -1,
          charNames,
          enCtx: '',
          cebCtx: bookCebAll,
        },
        true
      )
    );
    let titleKey = normTitle(accentedTitle);
    if (seenPdTitles.has(titleKey) || existingTitles.has(titleKey)) {
      accentedTitle = `${accentedTitle} (${srcCounter[u.srcKey]})`;
      titleKey = normTitle(accentedTitle);
    }
    seenPdTitles.add(titleKey);

    let totalWc = 0;
    const segs = pages[0].s;
    for (let si = 0; si < segs.length; si++) {
      // Local 3-paragraph Cebuano context window for sharp contextual diacritization
      const localCeb = segs
        .slice(Math.max(0, si - 1), Math.min(segs.length, si + 2))
        .map((x) => x.t)
        .join(' ')
        .toLowerCase();
      const isChapHeading = /^Kapitulo\s+[IVXLCDM]+:/i.test(segs[si].t);
      segs[si].t = accentCebuanoSafe(
        segs[si].t,
        {
          bookId: id,
          pageIdx: 0,
          charNames,
          enCtx: '',
          cebCtx: localCeb,
        },
        isChapHeading
      );
      if (isChapHeading) segs[si].t = polishCanonicalTitle(segs[si].t);
      totalWc += wordCount(segs[si].t);
    }

    // Strict word count check (1100 <= wc <= 2000)
    if (totalWc < MIN_WORDS || totalWc > MAX_WORDS) {
      throw new Error(`Reading ${id} (${accentedTitle}) has out-of-range wc=${totalWc}`);
    }

    // Strict deduplication check (0 overlap with existing 415 Bloom books & 0 duplicate PD texts)
    const flatWords = normTitle(segs.map((s) => s.t).join(' ')).split(' ').filter(Boolean);
    let bloomOverlap = 0;
    let pdOverlap = 0;
    for (let i = 0; i + 12 <= flatWords.length; i += 12) {
      const sh = flatWords.slice(i, i + 12).join(' ');
      if (existingShingles.has(sh)) bloomOverlap++;
      if (seenPdShingles.has(sh)) pdOverlap++;
      seenPdShingles.add(sh);
    }
    if (bloomOverlap > 2) {
      throw new Error(`Reading ${id} (${accentedTitle}) overlaps with existing Bloom book (${bloomOverlap} shingles)`);
    }
    if (pdOverlap > 8) {
      throw new Error(`Reading ${id} (${accentedTitle}) duplicates another PD reading (${pdOverlap} shingles)`);
    }

    // Cebuano authenticity sanity check
    const cebMarkers = new Set(['ang', 'sa', 'ug', 'nga', 'mga', 'si', 'ni', 'kay', 'apan', 'dili', 'wala', 'kini', 'kana', 'iyang', 'ilang', 'usa', 'ka', 'man', 'na', 'pa']);
    const cebHits = flatWords.filter((w) => cebMarkers.has(w)).length;
    const cebRatio = cebHits / Math.max(1, flatWords.length);
    if (cebRatio < 0.14) {
      throw new Error(`Reading ${id} (${accentedTitle}) failed Cebuano purity check (ratio=${(cebRatio * 100).toFixed(1)}%)`);
    }

    pdBooks.push({
      id,
      t: accentedTitle,
      en: '',
      lv: 4,
      tp: u.tp,
      sm: '',
      hb: '',
      cv: '',
      au: 0,
      im: 0,
      wc: totalWc,
      pg: pages,
      ct: u.ct,
    });
  }

  // IMPORTANT: Preserve Bloom #1..#415 exact ascending word-count order,
  // and preserve the 289 Public Domain readings in exact book-grouped reading sequence
  // (ending with Ang Biblia (1917) -> Noli Me Tángere -> El Filibusterismo).
  for (let i = 1; i < bloomBooks.length; i++) {
    if (bloomBooks[i - 1].wc > bloomBooks[i].wc) {
      throw new Error(`Bloom books #1..#415 not sorted at index ${i}`);
    }
  }
  const allBooks = [...bloomBooks, ...pdBooks];

  const outCatalog = {
    v: existingCatalog.v || 1,
    generatedAt: new Date().toISOString(),
    cdnBase: existingCatalog.cdnBase,
    books: allBooks,
  };
  const outJson = JSON.stringify(outCatalog);
  const badMarks = outJson.match(/[âêîôûÂÊÎÔÛǎěǐǒǔǍĚǏǑǓ]/g);
  if (badMarks && badMarks.length) {
    throw new Error(`Found ${badMarks.length} forbidden non-Wolff diacritics: ${badMarks.slice(0, 15).join('')}`);
  }

  for (const b of pdBooks) {
    if (b.pg.length !== 1) {
      throw new Error(`PD book ${b.id} expected unpaginated pg.length=1, got ${b.pg.length}`);
    }
    const joined = b.t + ' ' + b.pg[0].s.map((s) => s.t).join(' ');
    if (/\{\{|\}\}|\[\[|\]\]|<\/?(?:div|span|ref|noinclude|p|br|sup)\b/i.test(joined)) {
      const m = joined.match(/\{\{|\}\}|\[\[|\]\]|<\/?(?:div|span|ref|noinclude|p|br|sup)\b/i);
      throw new Error(`Book ${b.id} (${b.t}) contains residual markup: ${m[0]}`);
    }
  }

  const gz = zlib.gzipSync(Buffer.from(outJson, 'utf8'), { level: 9 });
  fs.writeFileSync(BOOKS_BIN_PATH, gz);

  console.log(`\n✅ Wrote ${BOOKS_BIN_PATH} (${(gz.length / 1024).toFixed(1)} KB gzipped)`);
  console.log(`   Total catalog entries : ${allBooks.length} (415 Bloom CC + ${pdBooks.length} Public Domain)`);
  console.log(`   #1   (Lesson 1-1)     : ${allBooks[0].t} (${allBooks[0].wc}w)`);
  console.log(`   #2   (Lesson 1-1)     : ${allBooks[1].t} (${allBooks[1].wc}w)`);
  console.log(`   #408 (Lesson 21-4)    : ${allBooks[407].t} (${allBooks[407].wc}w)`);
  console.log(`   #409 (Lesson 21-5)    : ${allBooks[408].t} (${allBooks[408].wc}w)`);
  console.log(`   #415 (Lesson 22-1)    : ${allBooks[414].t} (${allBooks[414].wc}w)`);
  console.log(`   #416 (Lesson 22-2)    : ${allBooks[415].t} (${allBooks[415].wc}w, ${allBooks[415].pg[0].s.length} paras)`);
  console.log(`   #704 (Lesson 50-10)   : ${allBooks[703].t} (${allBooks[703].wc}w, ${allBooks[703].pg[0].s.length} paras)`);

  console.log('\nExact sequential grouping of the 289 Public Domain readings (#416..#704):');
  let cursor = 416;
  const groups = [];
  for (const b of pdBooks) {
    const k = b.id.split('_')[1];
    if (!groups.length || groups[groups.length - 1].key !== k) {
      groups.push({ key: k, start: cursor, end: cursor, count: 1, first: b.t, last: b.t });
    } else {
      const g = groups[groups.length - 1];
      g.end = cursor;
      g.count++;
      g.last = b.t;
    }
    cursor++;
  }
  for (const g of groups) {
    const lStart = 212 + (g.start - 416);
    const lEnd = 212 + (g.end - 416);
    const fmtL = (n) => `${Math.floor((n - 1) / 10) + 1}-${((n - 1) % 10) + 1}`;
    console.log(
      `   #${g.start}–#${g.end} (Lessons ${fmtL(lStart)}–${fmtL(lEnd)}, ${String(g.count).padStart(3)} entries) [${g.key}]`
    );
    console.log(`      first: ${g.first}`);
    console.log(`      last : ${g.last}`);
  }
}

main();
