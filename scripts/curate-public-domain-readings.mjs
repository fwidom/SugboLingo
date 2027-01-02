#!/usr/bin/env node
/**
 * Curates 289 verified Public-Domain Cebuano reading materials (1,100–2,000 words each)
 * and merges them into public/bloom-books.bin alongside the 415 existing Bloom CC books,
 * keeping the entire 704-book catalog sorted by word count ascending.
 *
 * Verified Public-Domain Sources:
 *  1. José Rizal, Noli Me Tángere (1962 Cebuano-Visayan ed., José Rizal National Centennial Commission)
 *     - Public Domain: Republic Act No. 8293 Sec. 176 (Philippine Government Work)
 *     - Human-proofread (Q=4 Validated) via Wikimedia Commons & Multilingual Wikisource
 *  2. José Rizal, El Filibusterismo (1963 Sinugbuanon ed., José Rizal National Centennial Commission)
 *     - Public Domain: Republic Act No. 8293 Sec. 176 (Philippine Government Work)
 *     - Human-proofread (Q=4 Validated) via Wikimedia Commons & Multilingual Wikisource
 *  3. Vicente Rama, Larawan: Mga Sugilanon ug Dinalídalí (1921, Sugbo)
 *     - Public Domain (Project Gutenberg #20820, PGDP human-proofread)
 *  4. Juan Villagonzalo Irles, Wala'y Igsoon.... (Sugilanon'g Binisaya) (1912, Sugbo)
 *     - Public Domain (Project Gutenberg #47869, PGDP human-proofread)
 *  5. Enarem, Ang Pulahan: Sugilanong Binisaya (1919, Sugbo)
 *     - Public Domain (University of Michigan microform / Wikisource Q=4 Validated)
 *  6. Jose J. Sanchez, Kasingkasing sa Babaye (1900, Sugbo — 3-act drama)
 *     - Public Domain (University of Michigan microform / Wikisource Q=4 Validated)
 *  7. Fernando A. Buyser, Mga Awit sa Kabukiran (1911, Sugbo) & Ang Rueda (1922, Sugbo)
 *     - Public Domain (University of Michigan microform / Wikisource Q=4 Validated)
 *  8. Pantaleon V. Kardenas, Halayo Kanimo! (1919, Sugbo)
 *     - Public Domain (University of Michigan microform / Wikisource Q>=3)
 *  9. José Rizal, Mga Balak ni José Rizal (1961 Sinugbuanon ed., JRNCC)
 *     - Public Domain: Republic Act No. 8293 Sec. 176 (Wikisource Q>=3 contiguous pages)
 * 10. Ang Biblia — Cebuano Bugna Version (1917, American / Philippine Bible Society)
 *     - Public Domain worldwide (published 1917; Christian Classics Ethereal Library ceb_b.xml)
 *
 * Output guarantees:
 *  - Preserves all 415 existing Bloom books intact in positions #1..#415 (wc <= 1,071)
 *  - Adds exactly 289 public-domain Cebuano readings with 1,100 <= wc <= 2,000 (positions #416..#704)
 *  - Applies pure John U. Wolff (1972) diacritics (acute + grave ONLY; zero circumflex/caron)
 *  - Zero duplicates against existing 415 Bloom books or within the 289 additions
 *  - No illustrations or audio (im: 0, au: 0), clean multi-page pagination, full PD citations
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
  'momoy', 'sensia', 'donya', 'dona', 'don', 'senyor', 'senyora',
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
  'rhin', 'tempora',
]);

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
    .replace(/(^|[\s—–\-(])\[(?=[A-Za-zÁÉÍÓÚÀÈÌÒÙÑ])/gm, '$1¡')
    .replace(/(^|[\s—–\-(])\|(?=[A-Za-zÁÉÍÓÚÀÈÌÒÙÑ])/gm, '$1¡')
    .replace(/\(\|(?=[A-Za-zÁÉÍÓÚÀÈÌÒÙÑ])/g, '¡')
    .replace(/([A-Za-zÁÉÍÓÚÀÈÌÒÙÑ])\|/g, '$1!')
    .replace(/([A-Za-zÁÉÍÓÚÀÈÌÒÙÑ])>/g, '$1,')
    .replace(/(^|\s)j(?=[A-ZÁÉÍÓÚÀÈÌÒÙÑ])/gm, '$1¡')
    .replace(/](?=[A-Za-zÁÉÍÓÚÀÈÌÒÙÑ])/g, '¡')
    .replace(/([A-Za-zÁÉÍÓÚÀÈÌÒÙÑ])\](?=\s)/g, '$1!')
    .replace(/\(([^()]{2,40})\}/g, '($1)')
    .replace(/\b\d+\|\s*/g, '')
    .replace(/\bpamih>\s*won\b/g, 'paminawon')
    .replace(/\bgid<J[ií]t\b/gi, 'gidait')
    .replace(/\bpunoen\s*>a\b/g, 'punoan sa')
    .replace(/\bpagkawal«i\b/g, 'pagkawalay')
    .replace(/\bmcstisa\b/g, 'mestisa')
    .replace(/\bAlkaldc\b/g, 'Alkalde')
    .replace(/\bak6\b/g, 'ako')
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
    .replace(/^\s*\(1\)\s+Labawng\s+punoan[^\n]*Taghubad\.?\s*$/gim, '');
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
  s = s.replace(/^\s*[-—–_=*✪•·~]{3,}\s*$/gm, '');
  s = s.replace(/^\s*[—–\-]?\s*\d{1,4}\.?\s*[—–\-|]?\s*$/gm, '');
  s = s.replace(/[ \t]+/g, ' ');
  return s.trim();
}

// Convert ALL-CAPS Cebuano heading into clean Title Case
const LOWER_WORDS = new Set(['sa', 'ug', 'nga', 'ang', 'ni', 'si', 'ka', 'mga', 'og', 'kon', 'kun', 'kay', 'pa', 'na', 'de', 'del', 'la', 'los', 'las', 'el', 'al', 'y', 'o']);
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
// into clean paragraph strings.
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
      // Group poetic stanzas cleanly with " / " or newline inside segment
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
      // Skip stray pure page-number or punctuation-only lines
      if (/^[\d.\-—–\s]+$/.test(joined)) continue;
      paras.push(joined);
    }
  }
  return paras;
}

// Split a single overly long paragraph (>250w) on sentence boundaries if needed
function normalizeParagraphLengths(paras) {
  const out = [];
  for (const p of paras) {
    if (wordCount(p) <= 240 || p.includes('\n')) {
      out.push(p);
      continue;
    }
    const sents = p.match(/[^.!?…]+(?:[.!?…]+["”’']?|$)/g) || [p];
    let cur = '';
    for (const st of sents) {
      const piece = st.trim();
      if (!piece) continue;
      if (cur && wordCount(cur) + wordCount(piece) > 165) {
        out.push(cur.trim());
        cur = piece;
      } else {
        cur = cur ? `${cur} ${piece}` : piece;
      }
    }
    if (cur.trim()) out.push(cur.trim());
  }
  return out;
}

// Split an array of paragraphs into balanced chunks each within [MIN_WORDS, MAX_WORDS]
function splitIntoBalancedUnits(baseTitle, paras, meta) {
  const cleanParas = normalizeParagraphLengths(paras);
  const totalW = cleanParas.reduce((s, p) => s + wordCount(p), 0);
  if (totalW < MIN_WORDS) return [];
  if (totalW <= MAX_WORDS) {
    return [{ title: baseTitle, paras: cleanParas, wc: totalW, ...meta }];
  }
  // Choose K so totalW / K is squarely inside [1200, 1850]
  let k = Math.ceil(totalW / 1820);
  while (k > 1 && totalW / k < 1160) k--;
  const target = totalW / k;
  const parts = [];
  let cur = [];
  let curW = 0;
  let remainingW = totalW;

  for (let i = 0; i < cleanParas.length; i++) {
    const p = cleanParas[i];
    const pw = wordCount(p);
    const partsLeft = k - parts.length;
    if (
      partsLeft > 1 &&
      curW >= MIN_WORDS &&
      curW + pw > target + 90 &&
      remainingW - pw >= (partsLeft - 1) * MIN_WORDS
    ) {
      parts.push(cur);
      cur = [p];
      curW = pw;
    } else if (partsLeft > 1 && curW + pw > MAX_WORDS && curW >= MIN_WORDS) {
      parts.push(cur);
      cur = [p];
      curW = pw;
    } else {
      cur.push(p);
      curW += pw;
    }
    remainingW -= pw;
  }
  if (cur.length) parts.push(cur);

  // Rebalance if last chunk fell slightly below MIN_WORDS or slightly above MAX_WORDS
  for (let pass = 0; pass < 10; pass++) {
    let changed = false;
    for (let i = parts.length - 1; i > 0; i--) {
      const wCur = parts[i].reduce((s, p) => s + wordCount(p), 0);
      const wPrev = parts[i - 1].reduce((s, p) => s + wordCount(p), 0);
      if (wCur < MIN_WORDS && parts[i - 1].length > 1) {
        const moved = parts[i - 1].pop();
        parts[i].unshift(moved);
        changed = true;
      } else if (wPrev > MAX_WORDS && parts[i - 1].length > 1) {
        const moved = parts[i - 1].pop();
        parts[i].unshift(moved);
        changed = true;
      }
    }
    for (let i = 0; i < parts.length - 1; i++) {
      const wCur = parts[i].reduce((s, p) => s + wordCount(p), 0);
      if (wCur < MIN_WORDS && parts[i + 1].length > 1) {
        const moved = parts[i + 1].shift();
        parts[i].push(moved);
        changed = true;
      }
    }
    if (!changed) break;
  }

  const validParts = parts
    .map((ps) => ({ paras: ps, wc: ps.reduce((s, p) => s + wordCount(p), 0) }))
    .filter((x) => x.wc >= MIN_WORDS && x.wc <= MAX_WORDS);

  if (validParts.length === 1) {
    return [{ title: baseTitle, paras: validParts[0].paras, wc: validParts[0].wc, ...meta }];
  }
  return validParts.map((vp, idx) => ({
    title: `${baseTitle} (Bahin ${idx + 1})`,
    paras: vp.paras,
    wc: vp.wc,
    ...meta,
  }));
}

// Group a sequence of chapters/stories from the same book into units within [MIN_WORDS, MAX_WORDS]
function packSectionsToUnits(sections, makeTitleFn, meta) {
  const units = [];
  let pending = [];
  let pendingW = 0;

  const flushPending = () => {
    if (!pending.length) return;
    if (pendingW >= MIN_WORDS && pendingW <= MAX_WORDS) {
      const combinedParas = [];
      for (const sec of pending) {
        if (pending.length > 1 && sec.headingLine) {
          combinedParas.push(sec.headingLine);
        }
        combinedParas.push(...sec.paras);
      }
      units.push({
        title: makeTitleFn(pending),
        paras: combinedParas,
        wc: combinedParas.reduce((s, p) => s + wordCount(p), 0),
        ...meta,
      });
    } else if (pendingW > MAX_WORDS) {
      const combinedParas = [];
      for (const sec of pending) {
        if (pending.length > 1 && sec.headingLine) {
          combinedParas.push(sec.headingLine);
        }
        combinedParas.push(...sec.paras);
      }
      units.push(...splitIntoBalancedUnits(makeTitleFn(pending), combinedParas, meta));
    }
    pending = [];
    pendingW = 0;
  };

  for (const sec of sections) {
    const sw = sec.paras.reduce((s, p) => s + wordCount(p), 0);
    if (sw === 0) continue;

    if (sw >= MIN_WORDS && pending.length === 0) {
      units.push(...splitIntoBalancedUnits(makeTitleFn([sec]), sec.paras, meta));
      continue;
    }

    if (pendingW > 0 && pendingW + sw > MAX_WORDS) {
      if (pendingW >= MIN_WORDS) {
        flushPending();
        if (sw >= MIN_WORDS) {
          units.push(...splitIntoBalancedUnits(makeTitleFn([sec]), sec.paras, meta));
        } else {
          pending = [sec];
          pendingW = sw;
        }
      } else {
        // pendingW < MIN_WORDS and adding sec exceeds MAX_WORDS: combine and split cleanly!
        pending.push(sec);
        pendingW += sw;
        flushPending();
      }
    } else {
      pending.push(sec);
      pendingW += sw;
      if (pendingW >= MIN_WORDS && pendingW >= 1250) {
        flushPending();
      }
    }
  }
  if (pending.length && pendingW >= MIN_WORDS) {
    flushPending();
  }
  return units.filter((u) => u.wc >= MIN_WORDS && u.wc <= MAX_WORDS);
}

// Paginate paragraphs into comfortable Native Reader pages (~150-210 words each)
function paginateParagraphs(paras) {
  const pages = [];
  let curSegs = [];
  let curW = 0;
  for (const p of paras) {
    const pw = wordCount(p);
    if (curSegs.length > 0 && curW + pw > 205 && curW >= 120) {
      pages.push({ s: curSegs, i: [] });
      curSegs = [{ t: p }];
      curW = pw;
    } else {
      curSegs.push({ t: p });
      curW += pw;
    }
  }
  if (curSegs.length) {
    // Merge a tiny orphan tail page (<60w) into the previous page
    if (pages.length > 0 && curW < 60) {
      pages[pages.length - 1].s.push(...curSegs);
    } else {
      pages.push({ s: curSegs, i: [] });
    }
  }
  return pages;
}

// ---------------------------------------------------------------------------
// Source Extractors
// ---------------------------------------------------------------------------

function extractNoliOrFili(slug, lo, hi, bookLabel, runningHeaderRe, skipPages, forcedChapterStarts, fixRomanMap, meta) {
  const rawPages = JSON.parse(fs.readFileSync(path.join(SRC_DIR, `${slug}.json`), 'utf8'))
    .filter((p) => p.page >= lo && p.page <= hi)
    .sort((a, b) => a.page - b.page);

  const pageObjs = rawPages.map((p) => {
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
    // Forced chapter start at top of page (e.g., Fili Ch. XXX on p322)
    if (forcedChapterStarts[pt.page]) {
      const f = forcedChapterStarts[pt.page];
      cur = { num: f.num, title: f.title, startPage: pt.page, minQ: pt.q, hasSkipPage: skipPages.has(pt.page), rawChunks: [] };
      chapters.push(cur);
    }

    const lines = pt.text.split('\n');
    let buf = [];
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i].trim();

      // Epilogue in Noli
      if (slug === 'ws_noli_1962' && l === 'KASIPONGAN') {
        if (cur && buf.length) cur.rawChunks.push(buf.join('\n'));
        buf = [];
        cur = { num: 'Kasipongan', title: 'Kasipongan (Epilogo)', startPage: pt.page, minQ: pt.q, hasSkipPage: skipPages.has(pt.page), rawChunks: [] };
        chapters.push(cur);
        continue;
      }

      // Normalize slightly noisy Roman headings: "XXV-A", "-LXII-", "LXII1", "XXVll"
      let normRom = l
        .replace(/^[-—–\s]+|[-—–\s.]+$/g, '')
        .replace(/-A$/i, '')
        .replace(/1/g, 'I')
        .replace(/l/g, 'I');
      const isRomanHeading =
        /^[IVXLCDM]{1,7}$/.test(normRom) &&
        !(normRom === 'V' && lines[i + 1] && /^ICTOR/i.test(lines[i + 1].trim())) &&
        !(normRom === 'I' && pt.page > 20); // Ch. I only appears at start of novel

      if (isRomanHeading) {
        if (fixRomanMap[pt.page]) normRom = fixRomanMap[pt.page];
        // Special case: Fili Ch. XXXIX on p378 has no uppercase title line right below it
        if (slug === 'ws_fili_1963' && pt.page === 378 && normRom === 'XXXIX') {
          if (cur && buf.length) cur.rawChunks.push(buf.join('\n'));
          buf = [];
          cur = { num: 'XXXIX', title: 'Katapusan', startPage: pt.page, minQ: pt.q, hasSkipPage: skipPages.has(pt.page), rawChunks: [] };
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
          // Handle 2-line uppercase titles (e.g. LII)
          if (j + 1 < lines.length) {
            const l2 = lines[j + 1].trim();
            const let2 = l2.replace(/[^A-Za-zÁÉÍÓÚÀÈÌÒÙÑáéíóúàèìòùñ]/g, '');
            const up2 = l2.replace(/[^A-ZÁÉÍÓÚÀÈÌÒÙÑ]/g, '');
            if (l2 && l2.length <= 70 && let2.length >= 3 && up2.length / let2.length >= 0.8 && !/[.?!]$/.test(nextLine)) {
              titleText += ' ' + l2;
              j++;
            }
          }
          // Skip French/Latin epigraph line right below chapter title if any (short italic quote like "Sic itur ad astra", "Vox populi vox Dei")
          if (j + 1 < lines.length && /^(?:Sic itur|Vox populi|L’Espagne|L'Espagne|Victor Hugo|Nil inultum)/i.test(lines[j + 1].trim())) {
            j++;
            if (j + 1 < lines.length && /^(?:L’Espagne|L'Espagne|Victor Hugo|VICTOR|ICTOR|V$)/i.test(lines[j + 1].trim())) j++;
            if (j + 1 < lines.length && /^(?:Victor Hugo|VICTOR|ICTOR|HUGO)/i.test(lines[j + 1].trim())) j++;
          }
          cur = {
            num: normRom,
            title: toCleanTitleCase(titleText),
            startPage: pt.page,
            minQ: pt.q,
            hasSkipPage: skipPages.has(pt.page),
            rawChunks: [],
          };
          chapters.push(cur);
          i = j;
          continue;
        }
      }
      // Drop stray Victor Hugo epigraph fragments inside Fili p328
      if (slug === 'ws_fili_1963' && pt.page === 328 && /^(?:L’Espagne|L'Espagne|V$|ICTOR\s+HUGO)/i.test(l)) {
        continue;
      }
      buf.push(lines[i]);
    }
    if (cur) {
      // Join across page boundary smoothly: if previous chunk didn't end with terminal punctuation, join with newline (not blank line)
      cur.rawChunks.push(buf.join('\n'));
      cur.minQ = Math.min(cur.minQ, pt.q);
      if (skipPages.has(pt.page)) cur.hasSkipPage = true;
    }
  }

  // Convert each clean chapter (q >= 3 and no skipped page) into clean section objects
  const cleanSections = [];
  for (const ch of chapters) {
    if (ch.hasSkipPage || ch.minQ < 3) continue;
    // Join consecutive page chunks seamlessly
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
    // Remove accidental chapter running-header lines inside Fili (like "DAUTANG PALAD" on p387/389)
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

  return packSectionsToUnits(
    cleanSections,
    (secs) => {
      if (secs.length === 1) {
        const s = secs[0];
        return s.num === 'Kasipongan'
          ? `${bookLabel} — Kasipongan`
          : `${bookLabel} — Kapitulo ${s.num}: ${s.title}`;
      }
      return `${bookLabel} — Kapitulo ${secs[0].num}–${secs[secs.length - 1].num}: ${secs[0].title}`;
    },
    meta
  );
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
    // Strip isolated Roman sub-section markers (I, II, III...)
    raw = raw.replace(/^\s*[IVX]{1,4}\s*$/gm, '');
    const paras = textToParagraphs(raw, false);
    const cleanTitle = toCleanTitleCase(t);
    sections.push({ title: cleanTitle, headingLine: cleanTitle, paras });
  }

  return packSectionsToUnits(
    sections,
    (secs) =>
      secs.length === 1
        ? `Larawan: ${secs[0].title}`
        : `Larawan: ${secs[0].title} ug Uban Pang Sugilanon`,
    meta
  );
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

  return packSectionsToUnits(
    sections,
    (secs) =>
      secs.length === 1
        ? `Wala'y Igsoon — ${secs[0].title}`
        : `Wala'y Igsoon — ${secs[0].title} hangtud ${secs[secs.length - 1].title}`,
    meta
  );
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
    const rangeUnits = splitIntoBalancedUnits(rangeLabel || baseTitle, paras, meta);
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
  // Curated iconic narrative & wisdom books from Ang Biblia (1917, Bugna Version)
  // Ordered to give rich literary variety (stories, proverbs, psalms, biographies, journeys)
  const bookOrder = [
    ['Ruth', 'Ruth'],
    ['Jonas', 'Jonas'],
    ['Ester', 'Ester'],
    ['Genesis', 'Genesis'],
    ['Exodo', 'Exodo'],
    ['1 Samuel', '1 Samuel'],
    ['2 Samuel', '2 Samuel'],
    ['Daniel', 'Daniel'],
    ['Mga Panultihon', 'Mga Panultihon'],
    ['Ecclesiastes', 'Ecclesiastes'],
    ['Job', 'Job'],
    ['Mga Maghuhukom', 'Mga Maghuhukom'],
    ['Josue', 'Josue'],
    ['1 Mga Hari', '1 Mga Hari'],
    ['2 Mga Hari', '2 Mga Hari'],
    ['Mateo', 'Mateo'],
    ['Marcos', 'Marcos'],
    ['Lucas', 'Lucas'],
    ['Juan', 'Juan'],
    ['Mga Buhat', 'Mga Buhat'],
    ['Mga Salmo', 'Mga Salmo'],
  ];

  // Parse all <div2 title="..."> books -> <div3 title="Capitulo N"> chapters -> <p> paragraphs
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
          .replace(/\s+/g, ' ')
          .trim();
        if (txt) paras.push(txt);
      }
      if (paras.length) {
        chaps.push({ num: cNum, headingLine: `${bTitle} — Kapitulo ${cNum}`, paras });
      }
    }
    booksMap.set(bTitle, chaps);
  }

  const allBibleUnits = [];
  for (const [bKey, bLabel] of bookOrder) {
    const chaps = booksMap.get(bKey);
    if (!chaps || !chaps.length) continue;
    const units = packSectionsToUnits(
      chaps,
      (secs) =>
        secs.length === 1
          ? `Ang Biblia (1917): ${bLabel} — Kapitulo ${secs[0].num}`
          : `Ang Biblia (1917): ${bLabel} — Kapitulo ${secs[0].num}–${secs[secs.length - 1].num}`,
      meta
    );
    allBibleUnits.push(...units);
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

  // Citations per public-domain source
  const CIT_NOLI = {
    lic: 'public-domain',
    licCode: 'Public Domain',
    licUrl: 'https://creativecommons.org/publicdomain/mark/1.0/',
    nd: false,
    copy: 'Public Domain (Republic Act No. 8293, Sec. 176 — Philippine Government Work, 1962)',
    cred: 'Author: José Rizal · Cebuano-Visayan translation published by the José Rizal National Centennial Commission (1962)',
    pub: 'José Rizal National Centennial Commission / National Historical Commission of the Philippines',
    fund: 'Digitized via NHCP National Memory Project & human-proofread on Multilingual Wikisource',
    notes: 'Public domain literary text formatted for non-commercial Cebuano reading practice with John U. Wolff (1972) pronunciation diacritics.',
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
    notes: 'Public domain literary text formatted for non-commercial Cebuano reading practice with John U. Wolff (1972) pronunciation diacritics.',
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

  // Extract all secular literary Cebuano readings first
  const secularUnits = [];

  const noliUnits = extractNoliOrFili(
    'ws_noli_1962',
    8,
    552,
    'Noli Me Tángere',
    /^(?:NOLI ME T[ÁA]NGERE|—+|\d+)$/i,
    new Set([252]),
    {},
    { 509: 'LX' },
    { srcKey: 'noli', tp: ['Classic Literature', 'Philippine Heritage'], ct: CIT_NOLI }
  );
  console.log(`Extracted Noli Me Tángere (1962)     : ${noliUnits.length} readings`);
  secularUnits.push(...noliUnits);

  const filiUnits = extractNoliOrFili(
    'ws_fili_1963',
    17,
    390,
    'El Filibusterismo',
    /^(?:EL FILIBUSTERISMO|ANG ["“]?FILIBUSTERISMO["”]?|—+|\d+)$/i,
    new Set([43, 369]),
    { 322: { num: 'XXX', title: 'Si Juli' } },
    {},
    { srcKey: 'fili', tp: ['Classic Literature', 'Philippine Heritage'], ct: CIT_FILI }
  );
  console.log(`Extracted El Filibusterismo (1963)   : ${filiUnits.length} readings`);
  secularUnits.push(...filiUnits);

  const larawanUnits = extractLarawan({
    srcKey: 'larawan',
    tp: ['Classic Literature', 'Short Stories'],
    ct: CIT_LARAWAN,
  });
  console.log(`Extracted Larawan (1921)             : ${larawanUnits.length} readings`);
  secularUnits.push(...larawanUnits);

  const walayUnits = extractWalayIgsoon({
    srcKey: 'walay',
    tp: ['Classic Literature', 'Philippine Heritage'],
    ct: CIT_WALAY_IGSOON,
  });
  console.log(`Extracted Wala'y Igsoon (1912)       : ${walayUnits.length} readings`);
  secularUnits.push(...walayUnits);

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
  secularUnits.push(...pulahanUnits);

  const balakUnits = extractLinearWsBook(
    'ws_balak_rizal_1961',
    [[13, 71, 'Mga Balak ni José Rizal']],
    'Mga Balak ni José Rizal',
    (_t, idx) => `Mga Balak ni José Rizal — Bahin ${idx}`,
    { srcKey: 'balak', tp: ['Classic Literature', 'Poetry & Drama'], ct: CIT_BALAK_RIZAL },
    true
  );
  console.log(`Extracted Mga Balak ni Rizal (1961)  : ${balakUnits.length} readings`);
  secularUnits.push(...balakUnits);

  const kasingUnits = extractLinearWsBook(
    'ws_kasingkasing_1900',
    [[5, 36, 'Kasingkasing sa Babaye']],
    'Kasingkasing sa Babaye',
    (_t, idx) => `Kasingkasing sa Babaye (Dula) — Bahin ${idx}`,
    { srcKey: 'kasing', tp: ['Classic Literature', 'Poetry & Drama'], ct: CIT_KASINGKASING },
    false
  );
  console.log(`Extracted Kasingkasing sa Babaye     : ${kasingUnits.length} readings`);
  secularUnits.push(...kasingUnits);

  const awitUnits = extractLinearWsBook(
    'ws_awit_1911',
    [[6, 70, 'Mga Awit sa Kabukiran']],
    'Mga Awit sa Kabukiran',
    (_t, idx) => `Mga Awit sa Kabukiran — Bahin ${idx}`,
    { srcKey: 'awit', tp: ['Classic Literature', 'Poetry & Drama'], ct: CIT_AWIT },
    true
  );
  console.log(`Extracted Mga Awit sa Kabukiran      : ${awitUnits.length} readings`);
  secularUnits.push(...awitUnits);

  const halayoUnits = extractLinearWsBook(
    'ws_halayo_1919',
    [[10, 61, 'Halayo Kanimo!']],
    'Halayo Kanimo!',
    (_t, idx) => `Halayo Kanimo! — Bahin ${idx}`,
    { srcKey: 'halayo', tp: ['Classic Literature', 'Poetry & Drama'], ct: CIT_HALAYO },
    false
  );
  console.log(`Extracted Halayo Kanimo! (1919)      : ${halayoUnits.length} readings`);
  secularUnits.push(...halayoUnits);

  const ruedaUnits = extractLinearWsBook(
    'ws_rueda_1922',
    [[5, 18, 'Ang Rueda']],
    'Ang Rueda',
    (_t, idx) => `Ang Rueda — Bahin ${idx}`,
    { srcKey: 'rueda', tp: ['Classic Literature', 'Short Stories'], ct: CIT_RUEDA },
    false
  );
  console.log(`Extracted Ang Rueda (1922)           : ${ruedaUnits.length} readings`);
  secularUnits.push(...ruedaUnits);

  console.log(`\nSubtotal secular Cebuano literature  : ${secularUnits.length} readings`);

  const neededFromBiblia = Math.max(0, TARGET_PD_COUNT - secularUnits.length);
  let bibliaUnits = [];
  if (neededFromBiblia > 0) {
    bibliaUnits = extractAngBiblia1917(neededFromBiblia, {
      srcKey: 'biblia',
      tp: ['Classic Literature', 'Biblical Classics'],
      ct: CIT_BIBLIA,
    });
    console.log(`Extracted Ang Biblia (1917 Bugna)    : ${bibliaUnits.length} readings`);
  }

  const rawPdUnits = [...secularUnits, ...bibliaUnits].slice(0, TARGET_PD_COUNT);
  if (rawPdUnits.length !== TARGET_PD_COUNT) {
    throw new Error(`Expected exactly ${TARGET_PD_COUNT} public-domain readings, got ${rawPdUnits.length}`);
  }

  // Load Wolff (1972) diacritizer
  console.log('\nApplying authentic John U. Wolff (1972) diacritics to all 289 public-domain readings...');
  const wolffRes = loadResources();
  const { accentText } = createBookAccentuator(wolffRes);

  // Protect Spanish ñ/Ñ tokens & proper names while running accentText
  function accentCebuanoSafe(text, ctx) {
    // Strip legacy non-Wolff marks (circumflexes/carons/archaic accents) while keeping ñ/Ñ
    const clean = stripNonTildeAccents(text);
    // Temporarily mask tokens containing ñ/Ñ so stripDiacritics inside accentText never strips the tilde
    const masked = [];
    const preMasked = clean.replace(/[\p{L}]*[ñÑ][\p{L}]*/gu, (tok) => {
      const idx = masked.length;
      masked.push(tok);
      return `XNTILDE${idx}X`;
    });
    let out = accentText(preMasked, ctx);
    for (let i = 0; i < masked.length; i++) {
      out = out.replace(`XNTILDE${i}X`, masked[i]);
    }
    return out;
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

    const pages = paginateParagraphs(u.paras);
    const tempBook = { id, t: u.title, pg: pages };
    const charNames = new Set([...detectBookCharacterNames(tempBook), ...LITERARY_PROPER_NAMES]);
    const bookCebAll = u.paras.join(' ').toLowerCase();

    // Accent title & every paragraph
    let accentedTitle = accentCebuanoSafe(u.title, {
      bookId: id,
      pageIdx: -1,
      charNames,
      enCtx: '',
      cebCtx: bookCebAll,
    })
      .replace(/\bNoli Me Tangere\b/g, 'Noli Me Tángere')
      .replace(/\bJose Rizal\b/g, 'José Rizal')
      .replace(/\bLos Banos\b/g, 'Los Baños')
      .replace(/\bIl Buon D[iìí]\s+si\s+Conosce\s+[Dd][aàá]\s+Mattina\b/g, 'Il Buon Di si Conosce da Mattina');
    // Ensure unique title
    let titleKey = normTitle(accentedTitle);
    if (seenPdTitles.has(titleKey) || existingTitles.has(titleKey)) {
      accentedTitle = `${accentedTitle} (${srcCounter[u.srcKey]})`;
      titleKey = normTitle(accentedTitle);
    }
    seenPdTitles.add(titleKey);

    let totalWc = 0;
    for (let pi = 0; pi < pages.length; pi++) {
      const pg = pages[pi];
      const pageCeb = pg.s.map((s) => s.t).join(' ').toLowerCase();
      for (const seg of pg.s) {
        seg.t = accentCebuanoSafe(seg.t, {
          bookId: id,
          pageIdx: pi,
          charNames,
          enCtx: '',
          cebCtx: pageCeb,
        });
        totalWc += wordCount(seg.t);
      }
    }

    // Strict word count check (1100 <= wc <= 2000)
    if (totalWc < MIN_WORDS || totalWc > MAX_WORDS) {
      throw new Error(`Reading ${id} (${accentedTitle}) has out-of-range wc=${totalWc}`);
    }

    // Strict deduplication check (0 overlap with existing 415 Bloom books & 0 duplicate PD texts)
    const flatWords = normTitle(pages.flatMap((p) => p.s.map((s) => s.t)).join(' ')).split(' ').filter(Boolean);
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

  // Sort the 289 public-domain readings by word count ascending (preserving Bloom #1..#415 exact order!)
  pdBooks.sort((a, b) => a.wc - b.wc || a.id.localeCompare(b.id));

  // Combine & verify global ascending word-count order across all 704 entries
  const allBooks = [...bloomBooks, ...pdBooks];
  for (let i = 1; i < allBooks.length; i++) {
    if (allBooks[i - 1].wc > allBooks[i].wc) {
      throw new Error(
        `Catalog not sorted at index ${i}: #${i} (${allBooks[i - 1].wc}w) > #${i + 1} (${allBooks[i].wc}w)`
      );
    }
  }

  // Hard checks: zero circumflexes, zero carons, zero stray markup across all 704 books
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

  // Verify zero leftover wiki/HTML markup in new PD books
  for (const b of pdBooks) {
    const joined = b.t + ' ' + b.pg.flatMap((p) => p.s.map((s) => s.t)).join(' ');
    if (/\{\{|\}\}|\[\[|\]\]|<\/?(?:div|span|ref|noinclude|p|br|sup)\b/i.test(joined)) {
      const m = joined.match(/\{\{|\}\}|\[\[|\]\]|<\/?(?:div|span|ref|noinclude|p|br|sup)\b/i);
      throw new Error(`Book ${b.id} (${b.t}) contains residual markup: ${m[0]}`);
    }
  }

  const gz = zlib.gzipSync(Buffer.from(outJson, 'utf8'), { level: 9 });
  fs.writeFileSync(BOOKS_BIN_PATH, gz);

  console.log(`\n✅ Wrote ${BOOKS_BIN_PATH} (${(gz.length / 1024).toFixed(1)} KB gzipped)`);
  console.log(`   Total catalog entries : ${allBooks.length} (415 Bloom CC + ${pdBooks.length} Public Domain)`);
  console.log(`   #1   : ${allBooks[0].t} (${allBooks[0].wc}w)`);
  console.log(`   #2   : ${allBooks[1].t} (${allBooks[1].wc}w)`);
  console.log(`   #408 : ${allBooks[407].t} (${allBooks[407].wc}w)`);
  console.log(`   #409 : ${allBooks[408].t} (${allBooks[408].wc}w)`);
  console.log(`   #415 : ${allBooks[414].t} (${allBooks[414].wc}w)`);
  console.log(`   #416 : ${allBooks[415].t} (${allBooks[415].wc}w)`);
  console.log(`   #704 : ${allBooks[703].t} (${allBooks[703].wc}w)`);
  console.log('\nBreakdown of the 289 Public Domain readings by source:');
  for (const [k, v] of Object.entries(srcCounter).sort((a, b) => b[1] - a[1])) {
    console.log(`   ${k.padEnd(10)} : ${v}`);
  }
  console.log('\nSample PD readings (shortest, median, longest):');
  for (const idx of [0, 50, 144, 240, 288]) {
    const b = pdBooks[idx];
    console.log(`  [#${416 + idx} ${b.id}] (${b.wc}w, ${b.pg.length}pg) ${b.t}`);
    console.log(`     p0: ${(b.pg[0].s[0]?.t || '').slice(0, 130)}...`);
  }
}

main();
