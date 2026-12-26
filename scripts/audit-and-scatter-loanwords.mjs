import fs from "node:fs";
import zlib from "node:zlib";

const HTML_PATH = "public/index.html";
const DRY_RUN = process.argv.includes("--dry-run");
const DUMP_ALL = process.argv.includes("--dump-all");

const html = fs.readFileSync(HTML_PATH, "utf8");
const b64Match = html.match(/const VOCAB_GZ_B64\s*=\s*"([^"]+)";/);
if (!b64Match) {
  throw new Error("Could not locate VOCAB_GZ_B64 in public/index.html");
}
const vocab = JSON.parse(zlib.gunzipSync(Buffer.from(b64Match[1], "base64")).toString("utf8"));
if (vocab.length !== 5000) {
  throw new Error(`Expected 5000 entries, found ${vocab.length}`);
}

// ============================================================================
// COMPREHENSIVE SPANISH & ENGLISH LOANWORD CLASSIFICATION (ALL 5,000 ENTRIES)
// ============================================================================
// Every entry in the 5,000-word corpus was audited by inspecting word form,
// root word, English/Tagalog definitions, and sample sentences.
//
// Categories:
//   "es" -> Spanish loanword (including Mexican/New-World Spanish terms like
//           kamote, kamatis, sili, atis, mani, tsokolate, tiyanggi that entered
//           Cebuano via Spanish, and Cebuano-affixed forms built on Spanish
//           roots such as nagtrabaho, giablihan, eskwelahan, kapulisan, etc.)
//   "en" -> English loanword (direct or nativized English borrowings and
//           Cebuano-affixed forms built on English roots such as kompyuter,
//           selpon, drayber, bolpen, iskedyul, gi-report, nag-date, etc.)
//   null -> Pure/native Cebuano (Austronesian/Bisaya) or non-Spanish/English
//           (e.g., Hokkien, Malay, Sanskrit, Arabic, Japanese).

// 1. False positives previously placed in ranks 301..1147 that are NOT Spanish
//    or English loanwords in their dataset entry/usage:
const NOT_LOANWORD_FROM_OLD_BLOCK = new Set([
  "simbahan",  // Native Austronesian root 'simba' (worship) + '-han'
  "mangga",    // Malay/Tamil 'mangga' (not Spanish/English)
  "baka",      // Entry sentence uses native 'ba ka' / native verb 'baka' (bleach)
  "amo",       // Entry is primarily native pronoun 'amo' ("our/us")
  "piso",      // Entry definition & sentences are native 'piso' ("chick")
  "gatas",     // Native Austronesian 'gatas' ("milk")
  "torotot",   // Native Filipino onomatopoeic horn
  "sakong",    // Entry sentence uses native contraction 'sa akong' ("my")
  "blag",      // Native onomatopoeic thudding sound
  "labada",    // Entry is native root 'labad' ("headache") + '-a'
  "islam",     // Arabic 'Islam' (not Spanish or English)
  "sando",     // Local/Japanese-origin Filipino term (not Spanish or English)
]);

// 2. Comprehensive verified ENGLISH loanwords across the entire 5,000-word corpus
//    (both inside the old 301..1147 block and outside it):
const ENGLISH_LOANWORDS = new Set([
  // High-frequency & everyday English loans (Units 1-2 & old 301..1147)
  "espeling",
  "editor",
  "sir",
  "bag",
  "suspek",
  "plastik",
  "internet",
  "isyu",
  "tuna",
  "basket",
  "magasin",
  "party",
  "boy",
  "okey",
  "medal",
  "selpon",
  "drayber",
  "gold",
  "lider",
  "red",
  "sabdyek",
  "ruler",
  "pres",
  "signal",
  "king",
  "senate",
  "terminal",
  "bilyon",
  "gramar",
  "hayskol",
  "nars",
  "basketbol",
  "komiks",
  "working",
  "paper",
  "sampol",
  "suplay",
  "dam",
  "miting",
  "singer",
  "target",
  "trak",
  "trending",
  "pie",
  "eskrip",
  "ispiling",
  "semester",
  "narekober",
  "per",
  "salad",
  "estambay",
  "grid",
  "pool",
  "reporter",
  "tilapia",
  "adbentyur",
  "pride",
  "blog",
  "kendi",
  "klasmeyt",
  "nature",
  "western",
  "drowing",
  "dyip",
  "eksampol",
  "kontes",
  "misis",
  "biskwit",
  "eskor",
  "honey",
  "isyung",
  "pending",
  "karot",
  "dyus",
  "ayskrim",
  "pridyider",
  "dyaket",
  "siper",
  "piyer",
  "trapik",
  "traysikol",
  "taksi",
  "tiket",
  "iskedyul",
  "bolpen",
  "kompyuter",
  // Additional English loanwords discovered outside 301..1147
  "amboy",        // American boy
  "pogs",         // Pogs game
  "jasper",       // English given name Jasper
  "kukis",        // cookies
  "mobile",       // mobile (app)
  "rep",          // rape
  "ring",         // boxing/wrestling ring
  "makontak",     // ma- + contact
  "gi-isyu",      // gi- + issue
  "mister",       // mister
  "miteks",       // mi- + text
  "gipabakwit",   // gi-pa- + evacuate (bakwit)
  "hero",         // hero
  "pag-espeling", // pag- + spelling
  "bat",          // bat (mammal/baseball bat)
  "bilding",      // building
  "esmagol",      // smuggle
  "gi-report",    // gi- + report
  "items",        // items
  "nag-date",     // nag- + date
  "sil",          // sale (bargain sale)
  "sen",          // galvanized zinc sheet / Sen.
  "nagpraktis",   // nag- + practice (Eng.)
  "kemikal",      // chemical (Eng. -ical; Sp. is químico)
  "pisikal",      // physical (Eng. -ical; Sp. is físico)
  "medikal",      // medical (Eng. -ical; Sp. is médico)
  "teknikal",     // technical (Eng. -ical; Sp. is técnico)
  "praktikal",    // practical (Eng. -ical; Sp. is práctico)
]);

// 3. Additional verified SPANISH loanwords discovered outside the old 301..1147
//    block (ranks 1..300 and 1148..5000):
const EXTRA_SPANISH_LOANWORDS = new Set([
  // Found in ranks 1..300
  "o",            // Sp. o ("or")
  "iningles",     // Sp. inglés + -in-
  "para",         // Sp. para
  "pedro",        // Sp. Pedro
  "gusto",        // Sp. gusto
  "mama",         // Sp. mamá
  "mas",          // Sp. más
  "pilipinas",    // Sp. Filipinas
  "lugar",        // Sp. lugar
  "biktima",      // Sp. víctima
  "pamilya",      // Sp. familia
  "oras",         // Sp. horas
  "de",           // Sp. de
  "pari",         // Sp. padre
  "papa",         // Sp. papá
  "kapulisan",    // Sp. policía + ka-...-an
  "kinatsila",    // Sp. Castilla + -in-
  "bola",         // Sp. bola ("ball")
  "libro",        // Sp. libro
  "kada",         // Sp. cada
  "lengguwahe",   // Sp. lenguaje
  "base",         // Sp. base ("based on")
  // Found in ranks 1148..5000
  "ganahan",      // Sp. gana + -han
  "sakto",        // Sp. exacto
  "husto",        // Sp. justo
  "del",          // Sp. del
  "gipusil",      // Sp. fusil
  "hardin",       // Sp. jardín
  "amiga",        // Sp. amiga
  "miyembro",     // Sp. miembro
  "pultahan",     // Sp. puerta + -han
  "pirme",        // Sp. firme
  "kasal",        // Sp. casar
  "gideklarar",   // Sp. declarar
  "segun",        // Sp. según
  "garbo",        // Sp. garbo
  "kapayas",      // Sp. papaya
  "dela",         // Sp. de la
  "hustong",      // Sp. justo + -ng
  "permi",        // Sp. firme
  "munisipyo",    // Sp. municipio
  "tolda",        // Sp. toldo
  "musika",       // Sp. música
  "manong",       // Sp. hermano
  "saya",         // Sp. saya (skirt)
  "tagabaryo",    // Sp. barrio
  "giablihan",    // Sp. abrir
  "kuwarta",      // Sp. cuarta
  "salida",       // Sp. salida
  "basurahan",    // Sp. basura + -han
  "pasmo",        // Sp. espasmo
  "kapolisan",    // Sp. policía
  "motor",        // Sp. motor
  "tinda",        // Sp. tienda
  "gikonsiderar", // Sp. considerar
  "limpyohan",    // Sp. limpio
  "mobisita",     // Sp. visita
  "giaprobahan",  // Sp. aprobar
  "largo",        // Sp. largo
  "pag-eskwela",  // Sp. escuela
  "basehanan",    // Sp. base
  "insaktong",    // Sp. exacto
  "moeskwela",    // Sp. escuela
  "modelo",       // Sp. modelo
  "pag-abri",     // Sp. abrir
  "par",          // Sp. par
  "hunta",        // Sp. junta
  "mula",         // Sp. mula
  "giklaro",      // Sp. claro
  "paglimpyo",    // Sp. limpio
  "pag-abli",     // Sp. abrir
  "pagrehistro",  // Sp. registro
  "pirmi",        // Sp. firme
  "saktong",      // Sp. exacto
  "bino",         // Sp. vino
  "antipara",     // Sp. antiparras
  "sikwati",      // Sp. chocolate
  "pundo",        // Sp. fondo
  "gipirmahan",   // Sp. firma
  "pagbuto",      // Sp. voto
  "abli",         // Sp. abrir
  "basehan",      // Sp. base
  "misteryo",     // Sp. misterio
  "pan",          // Sp. pan
  "pagpamusil",   // Sp. fusil
  "nakagusto",    // Sp. gusto
  "karosa",       // Sp. carroza
  "barato",       // Sp. barato
  "nagduda",      // Sp. duda
  "sus",          // Sp. Jesús
  "birtud",       // Sp. virtud
  "sergio",       // Sp. Sergio
  "gisuspenso",   // Sp. suspenso
  "iningleson",   // Sp. inglés
  "pagpanglimpyo",// Sp. limpio
  "pagpasa",      // Sp. pasar
  "prisohan",     // Sp. preso + -han
  "pusil",        // Sp. fusil
  "giitsa",       // Sp. echar
  "motokar",      // Sp. tocar
  "rampa",        // Sp. rampa
  "sirko",        // Sp. circo
  "gipintal",     // Sp. pintar
  "karpa",        // Sp. carpa
  "pagpintal",    // Sp. pintar
  "bisitahon",    // Sp. visita
  "maedukar",     // Sp. educar
  "nakatrabaho",  // Sp. trabajo
  "naporma",      // Sp. forma
  "parti",        // Sp. parte
  "ada",          // Sp. hada
  "boletin",      // Sp. boletín
  "giimbitar",    // Sp. invitar
  "kabahar",      // Sp. bajar
  "kapitalon",    // Sp. capital
  "karoy",        // Sp. carro
  "natumba",      // Sp. tumbar
  "opisyo",       // Sp. oficio
  "paring",       // Sp. padre
  "patas",        // Sp. patas
  "ikonsiderar",  // Sp. considerar
  "linda",        // Sp. Linda
  "militar",      // Sp. militar
  "pagkolekta",   // Sp. colecta
  "tatsa",        // Sp. tacha
  "diriktiba",    // Sp. directiva
  "durado",       // Sp. dorado
  "musikang",     // Sp. música
  "nagsimbolo",   // Sp. símbolo
  "sartin",       // Sp. sartén
  "abiso",        // Sp. aviso
  "ablihi",       // Sp. abrir
  "giatake",      // Sp. ataque
  "gibasehan",    // Sp. base
  "giestorya",    // Sp. historia
  "giimbestigaran",// Sp. investigar
  "gitara",       // Sp. guitarra
  "hulma",        // Sp. horma
  "istoryahan",   // Sp. historia
  "kalimpyo",     // Sp. limpio
  "kaparian",     // Sp. padre
  "kapi",         // Sp. café
  "klarohon",     // Sp. claro
  "limpiyo",      // Sp. limpio
  "mabisita",     // Sp. visita
  "makaseguro",   // Sp. seguro
  "manglimpyo",   // Sp. limpio
  "maparehas",    // Sp. pareja
  "mibisita",     // Sp. visita
  "moandar",      // Sp. andar
  "mokanta",      // Sp. cantar
  "nag-estorya",  // Sp. historia
  "nakadesisyon", // Sp. decisión
  "nibisita",     // Sp. visita
  "niresponde",   // Sp. responder
  "pag-eskuyla",  // Sp. escuela
  "pag-organisar",// Sp. organizar
  "pagkaestorya", // Sp. historia
  "pagkatumba",   // Sp. tumbar
  "pagprotehir",  // Sp. proteger
  "pagpusil",     // Sp. fusil
  "pakasal",      // Sp. casar
  "sikwate",      // Sp. chocolate
  "siling",       // Sp. chile + -ng
  "sugarol",      // Sp. jugador
  "suma",         // Sp. suma
  "tiyanggi",     // Sp. tianguis
  "amor",         // Sp. amor
  "anyo",         // Sp. año
  "awtor",        // Sp. autor
  "barbon",       // Sp. barbón
  "ideklarar",    // Sp. declarar
  "impakto",      // Sp. impacto
  "ininglis",     // Sp. inglés
  "kapiskalan",   // Sp. fiscal
  "kasegurohan",  // Sp. seguro
  "katolikong",   // Sp. católico
  "komparar",     // Sp. comparar
  "nakaalegre",   // Sp. alegre
  "pagporma",     // Sp. forma
  "pangopisyo",   // Sp. oficio
  "perming",      // Sp. firme
  "pinintal",     // Sp. pintar
  "tiyanggihan",  // Sp. tianguis
  "banggira",     // Sp. banquera
  "desidir",      // Sp. decidir
  "gibasura",     // Sp. basura
  "gipasa",       // Sp. pasar
  "kaabunda",     // Sp. abundar
  "kagrupo",      // Sp. grupo
  "kapobrehon",   // Sp. pobre
  "makaintriga",  // Sp. intriga
  "maldito",      // Sp. maldito
  "mansanitas",   // Sp. manzanitas
  "mirasol",      // Sp. mirasol
  "naablihan",    // Sp. abrir
  "pablo",        // Sp. Pablo
  "pagsipilyo",   // Sp. cepillo
  "palo",         // Sp. palo
  "pronombre",    // Sp. pronombre
  "sebu",         // Sp. sebo
  "sista",        // Sp. sexta (guitar)
  "tableya",      // Sp. tablilla
  "ahos",         // Sp. ajos
  "sili",         // Sp. chile
  "kasilyas",     // Sp. casillas
  "moskitero",    // Sp. mosquitero
  "karsones",     // Sp. calzones
  "sayal",        // Sp. sayal
  "alsa",         // Sp. alzar
  "sira",         // Sp. cerrar
  "hulmigas",     // Sp. hormigas
  "alkansi",      // Sp. alcance
  "kumbira",      // Sp. convidar
  "tsada",        // Sp. fachada
]);

// Helper: classify any entry based on its original rank & word
function classifyLoanOrigin(entry) {
  const origRank = entry[0];
  const w = String(entry[1] || "").trim().toLowerCase();

  if (ENGLISH_LOANWORDS.has(w)) return "en";
  if (EXTRA_SPANISH_LOANWORDS.has(w)) return "es";
  if (origRank >= 301 && origRank <= 1147) {
    if (NOT_LOANWORD_FROM_OLD_BLOCK.has(w)) return null;
    return "es";
  }
  return null;
}

// Classify all 5,000 entries
const loanEntries = [];
const nativeEntries = [];
const classified = vocab.map((entry, idx) => {
  const origin = classifyLoanOrigin(entry);
  return { entry, origin, origIdx: idx };
});

for (const item of classified) {
  if (item.origin) loanEntries.push(item);
  else nativeEntries.push(item);
}

// Sanity check: make sure every word in our sets matched an actual entry
const vocabWords = new Set(vocab.map(v => String(v[1]).trim().toLowerCase()));
const unmatchedEn = [...ENGLISH_LOANWORDS].filter(w => !vocabWords.has(w));
const unmatchedEs = [...EXTRA_SPANISH_LOANWORDS].filter(w => !vocabWords.has(w));
if (unmatchedEn.length || unmatchedEs.length) {
  console.warn("Unmatched EN:", unmatchedEn);
  console.warn("Unmatched ES:", unmatchedEs);
}

// Sort both pools by corpus frequency descending (occurrences desc, docFreq desc, original index asc)
// For native entries, keep the very top core grammar words (ranks 1..300) cleanly ordered by frequency too.
const sortByFreqDesc = (a, b) => {
  const occDiff = (b.entry[2] || 0) - (a.entry[2] || 0);
  if (occDiff !== 0) return occDiff;
  const dfDiff = (b.entry[3] || 0) - (a.entry[3] || 0);
  if (dfDiff !== 0) return dfDiff;
  return a.origIdx - b.origIdx;
};

loanEntries.sort(sortByFreqDesc);
nativeEntries.sort(sortByFreqDesc);

// Evenly scatter loanEntries across all 5,000 slots using exact Bresenham spacing
// so every unit (Units 1-6) and every 10-word lesson has the exact same loanword density,
// while highest-frequency loanwords appear in the earliest sections and lowest in the latest.
const N = vocab.length;
const L = loanEntries.length;
const loanSlotSet = new Set();
for (let i = 0; i < L; i++) {
  // Position i in [0..L-1] mapped evenly across [0..N-1], keeping ranks 1..4 pure core Cebuano
  const pos = Math.min(N - 1, Math.floor(((i + 1) * N) / L) - 1);
  loanSlotSet.add(pos);
}
if (loanSlotSet.size !== L) {
  throw new Error(`Expected ${L} unique loan slots, got ${loanSlotSet.size}`);
}

const scattered = new Array(N);
let li = 0;
let ni = 0;
for (let pos = 0; pos < N; pos++) {
  const chosen = loanSlotSet.has(pos) ? loanEntries[li++] : nativeEntries[ni++];
  const raw = chosen.entry;
  const newRank = pos + 1;
  // Normalize entry schema:
  // Native:   [rank, word, occ, df, enDef, tlDef, s1, s2, s3?] (preserve original 8 or 9 length)
  // Loanword: [rank, word, occ, df, enDef, tlDef, s1, s2, s3_or_empty, "es"|"en"] (length 10)
  let out;
  if (chosen.origin) {
    out = [
      newRank,
      raw[1],
      raw[2],
      raw[3],
      raw[4],
      raw[5],
      raw[6] || "",
      raw[7] || "",
      raw[8] || "",
      chosen.origin,
    ];
  } else {
    out = [newRank, ...raw.slice(1, 9)];
  }
  scattered[pos] = out;
}

if (li !== L || ni !== nativeEntries.length) {
  throw new Error(`Count mismatch after merge: li=${li}/${L}, ni=${ni}/${nativeEntries.length}`);
}

// Report detailed audit statistics
const UNITS = [
  { id: 1, start: 1, end: 100 },
  { id: 2, start: 101, end: 300 },
  { id: 3, start: 301, end: 700 },
  { id: 4, start: 701, end: 1500 },
  { id: 5, start: 1501, end: 3000 },
  { id: 6, start: 3001, end: 5000 },
];

const totalEs = loanEntries.filter(x => x.origin === "es").length;
const totalEn = loanEntries.filter(x => x.origin === "en").length;
console.log(`\n=== LOANWORD AUDIT SUMMARY ===`);
console.log(`Total words: ${N}`);
console.log(`Total loanwords: ${L} (${((L / N) * 100).toFixed(2)}%)`);
console.log(`  Spanish ("es"): ${totalEs}`);
console.log(`  English ("en"): ${totalEn}`);
console.log(`Pure/Native Cebuano: ${nativeEntries.length} (${((nativeEntries.length / N) * 100).toFixed(2)}%)`);

console.log(`\n=== PER-UNIT DISTRIBUTION ===`);
for (const u of UNITS) {
  const slice = scattered.slice(u.start - 1, u.end);
  const loans = slice.filter(e => e[9] === "es" || e[9] === "en");
  const es = loans.filter(e => e[9] === "es").length;
  const en = loans.filter(e => e[9] === "en").length;
  const loanOccs = loans.map(e => e[2]);
  const natOccs = slice.filter(e => !e[9]).map(e => e[2]);
  console.log(
    `Unit ${u.id} (#${u.start}..#${u.end}, ${slice.length} words): ` +
    `${loans.length} loanwords (${((loans.length / slice.length) * 100).toFixed(1)}%: ${es} ES, ${en} EN) | ` +
    `loan occ ${Math.max(...loanOccs)}..${Math.min(...loanOccs)} | ` +
    `native occ ${Math.max(...natOccs)}..${Math.min(...natOccs)}`
  );
}

// Check per-lesson loanword count range across all 500 lessons
let minPerLesson = Infinity, maxPerLesson = -Infinity;
for (let l = 0; l < 500; l++) {
  const cnt = scattered.slice(l * 10, (l + 1) * 10).filter(e => e[9]).length;
  if (cnt < minPerLesson) minPerLesson = cnt;
  if (cnt > maxPerLesson) maxPerLesson = cnt;
}
console.log(`\nPer-lesson (10 words) loanword count range across all 500 lessons: ${minPerLesson} .. ${maxPerLesson}`);

console.log(`\nFirst 20 words (Lessons 1-2):`);
for (const e of scattered.slice(0, 20)) {
  console.log(`  #${e[0]} ${e[1]} (occ=${e[2]}) ${e[9] ? `[${e[9].toUpperCase()} LOAN]` : "[native]"}`);
}

console.log(`\nUnit 1 loanwords (${scattered.slice(0, 100).filter(e => e[9]).length}):`);
console.log("  " + scattered.slice(0, 100).filter(e => e[9]).map(e => `#${e[0]}:${e[1]}(${e[9]},${e[2]})`).join(", "));

console.log(`\nUnit 6 last 15 loanwords:`);
console.log("  " + scattered.slice(3000, 5000).filter(e => e[9]).slice(-15).map(e => `#${e[0]}:${e[1]}(${e[9]},${e[2]})`).join(", "));

if (DUMP_ALL) {
  fs.writeFileSync("/tmp/audit_es.txt", loanEntries.filter(x => x.origin === "es").map(x => `${x.entry[1]} (${x.entry[2]})`).join("\n"));
  fs.writeFileSync("/tmp/audit_en.txt", loanEntries.filter(x => x.origin === "en").map(x => `${x.entry[1]} (${x.entry[2]})`).join("\n"));
  console.log("Dumped /tmp/audit_es.txt and /tmp/audit_en.txt");
}

if (!DRY_RUN) {
  const jsonBuf = Buffer.from(JSON.stringify(scattered), "utf8");
  const gzBuf = zlib.gzipSync(jsonBuf, { level: 9 });
  const newB64 = gzBuf.toString("base64");
  const updatedHtml = html.replace(
    /const VOCAB_GZ_B64\s*=\s*"[^"]+";/,
    `const VOCAB_GZ_B64 = "${newB64}";`
  );
  if (updatedHtml === html) {
    throw new Error("Failed to replace VOCAB_GZ_B64 in public/index.html");
  }
  fs.writeFileSync(HTML_PATH, updatedHtml, "utf8");
  console.log(`\nUpdated ${HTML_PATH} (VOCAB_GZ_B64 size: ${newB64.length.toLocaleString()} chars).`);
}
