/* ============================================================================
 * SugboLingo Contextual Cebuano Sentence Word-Gloss Popover Engine
 * - Makes every word in Cebuano sample sentences across the entire app
 *   clickable to inspect its brief, context-accurate definition, POS badge,
 *   and descriptive grammatical pills (matching word-card pill design).
 * - Resolves words using:
 *     1. Context-aware Cebuano function words, particles, markers & clitics
 *     2. All 5,000 SugboLingo word cards (simplified to the in-sentence sense)
 *     3. Full John U. Wolff (1972) 22,160-entry dictionary + conjugation index
 *     4. Cebuano morphological affix analyzer (prefixes, infixes, suffixes,
 *        circumfixes, enclitics -ng / -y / -g, and reduplication)
 * ============================================================================ */
(function () {
  "use strict";

  // ---------------------------------------------------------------------------
  // 1. Normalization & Tokenization Utilities
  // ---------------------------------------------------------------------------
  function stripDiacritics(str) {
    return String(str || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  }

  function foldWolff(str) {
    return stripDiacritics(str)
      .toLowerCase()
      .replace(/[₀₁₂₃₄₅₆₇₈₉†*]/g, "")
      .replace(/o/g, "u")
      .replace(/e/g, "i")
      .replace(/[^a-z0-9'-]/g, "")
      .trim();
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function cleanHeadword(hw) {
    return String(hw || "")
      .split(/[,;]/)[0]
      .replace(/[₀₁₂₃₄₅₆₇₈₉†*]/g, "")
      .replace(/\([^)]*\)/g, "")
      .trim();
  }

  // Split Cebuano sentence into alternating word tokens and non-word delimiters
  // Preserves diacritics, internal hyphens (kan-un, bag-u, pag-anhi), and internal apostrophes
  const WORD_TOKEN_RE = /([\p{L}\p{M}]+(?:[-'’][\p{L}\p{M}]+)*|\d+(?:[.,:]\d+)*)/gu;

  function tokenizeSentence(sentence) {
    const raw = String(sentence || "");
    const parts = [];
    let last = 0;
    let m;
    WORD_TOKEN_RE.lastIndex = 0;
    while ((m = WORD_TOKEN_RE.exec(raw)) !== null) {
      if (m.index > last) {
        parts.push({ isWord: false, text: raw.slice(last, m.index) });
      }
      parts.push({ isWord: true, text: m[0] });
      last = m.index + m[0].length;
    }
    if (last < raw.length) {
      parts.push({ isWord: false, text: raw.slice(last) });
    }
    return parts;
  }

  // ---------------------------------------------------------------------------
  // 2. English Stemmer & Context Scoring Helpers
  // ---------------------------------------------------------------------------
  const EN_STOP = new Set([
    "a", "an", "the", "to", "of", "in", "on", "at", "for", "with", "by", "from",
    "is", "are", "was", "were", "be", "been", "being", "am", "do", "does", "did",
    "will", "would", "can", "could", "shall", "should", "may", "might", "must",
    "have", "has", "had", "it", "its", "this", "that", "these", "those", "i",
    "you", "he", "she", "we", "they", "me", "him", "her", "us", "them", "my",
    "your", "his", "our", "their", "and", "or", "but", "if", "so", "as", "not",
    "no", "very", "just", "now", "already", "still", "yet", "here", "there",
    "someone", "something", "one", "kind", "some", "any", "all", "about", "up",
    "out", "into", "over", "after", "before", "when", "while", "what", "who",
    "which", "where", "how", "why", "let", "s", "t", "don", "doesn", "didn", "re",
  ]);

  const EN_IRREG = {
    went: "go", gone: "go", going: "go", goes: "go",
    ate: "eat", eaten: "eat", eating: "eat",
    ran: "run", running: "run",
    bought: "buy", buying: "buy",
    saw: "see", seen: "see", seeing: "see",
    gave: "give", given: "give", giving: "give",
    took: "take", taken: "take", taking: "take",
    came: "come", coming: "come",
    made: "make", making: "make",
    said: "say", saying: "say",
    told: "tell", telling: "tell",
    wrote: "write", written: "write", writing: "write",
    slept: "sleep", sleeping: "sleep",
    left: "leave", leaving: "leave",
    felt: "feel", feeling: "feel",
    brought: "bring", bringing: "bring",
    drank: "drink", drunk: "drink", drinking: "drink",
    knew: "know", known: "know",
    found: "find", finding: "find",
    got: "get", gotten: "get", getting: "get",
    put: "put", putting: "put",
    sat: "sit", sitting: "sit",
    stood: "stand", standing: "stand",
    held: "hold", holding: "hold",
    kept: "keep", keeping: "keep",
    sent: "send", sending: "send",
    built: "build", building: "build",
    fell: "fall", fallen: "fall", falling: "fall",
    spoke: "speak", spoken: "speak", speaking: "speak",
    broke: "break", broken: "break", breaking: "break",
    caught: "catch", catching: "catch",
    taught: "teach", teaching: "teach",
    thought: "think", thinking: "think",
    heard: "hear", hearing: "hear",
    met: "meet", meeting: "meet",
    paid: "pay", paying: "pay",
    sold: "sell", selling: "sell",
    spent: "spend", spending: "spend",
    won: "win", winning: "win",
    lost: "lose", losing: "lose",
    wore: "wear", worn: "wear", wearing: "wear",
    flew: "fly", flown: "fly", flying: "fly",
    grew: "grow", grown: "grow", growing: "grow",
    drew: "draw", drawn: "draw", drawing: "draw",
    sang: "sing", sung: "sing", singing: "sing",
    swam: "swim", swum: "swim", swimming: "swim",
    began: "begin", begun: "begin", beginning: "begin",
    chose: "choose", chosen: "choose", choosing: "choose",
    drove: "drive", driven: "drive", driving: "drive",
    rode: "ride", ridden: "ride", riding: "ride",
    rose: "rise", risen: "rise", rising: "rise",
    woke: "wake", woken: "wake", waking: "wake",
    children: "child", babies: "baby", people: "person", men: "man", women: "woman",
    feet: "foot", teeth: "tooth", years: "year", days: "day", houses: "house",
    better: "good", best: "good", worse: "bad", worst: "bad",
    happier: "happy", happiest: "happy", happily: "happy",
    quickly: "quick", slowly: "slow", easily: "easy",
    walking: "walk", walked: "walk", walks: "walk",
    cooking: "cook", cooked: "cook", cooks: "cook",
    reading: "read", reads: "read",
  };

  function stemEn(w) {
    const low = String(w || "").toLowerCase().replace(/[^a-z]/g, "");
    if (!low) return "";
    if (EN_IRREG[low]) return EN_IRREG[low];
    if (low.length <= 3) return low;
    if (low.endsWith("ies") && low.length > 4) return low.slice(0, -3) + "y";
    if (low.endsWith("ied") && low.length > 4) return low.slice(0, -3) + "y";
    if (low.endsWith("ing") && low.length > 5) {
      let b = low.slice(0, -3);
      if (b.length >= 2 && b[b.length - 1] === b[b.length - 2]) b = b.slice(0, -1);
      return b;
    }
    if (low.endsWith("ed") && low.length > 4) {
      let b = low.slice(0, -2);
      if (b.length >= 2 && b[b.length - 1] === b[b.length - 2]) b = b.slice(0, -1);
      return b;
    }
    if (low.endsWith("es") && low.length > 4) return low.slice(0, -2);
    if (low.endsWith("s") && !low.endsWith("ss") && low.length > 3) return low.slice(0, -1);
    if (low.endsWith("ly") && low.length > 5) return low.slice(0, -2);
    return low;
  }

  function extractContentStems(enText) {
    const out = new Set();
    const toks = String(enText || "").toLowerCase().match(/[a-z]+/g) || [];
    for (const t of toks) {
      if (EN_STOP.has(t)) continue;
      const st = stemEn(t);
      if (st && st.length >= 2 && !EN_STOP.has(st)) {
        out.add(st);
        out.add(t);
      }
    }
    return out;
  }

  // ---------------------------------------------------------------------------
  // 3. POS Metadata & Pill Helpers (matching SugboLingo word cards)
  // ---------------------------------------------------------------------------
  const POS_INFO = {
    noun: { key: "noun", label: "Noun" },
    verb: { key: "verb", label: "Verb" },
    adjective: { key: "adjective", label: "Adjective" },
    adverb: { key: "adverb", label: "Adverb" },
    pronoun: { key: "pronoun", label: "Pronoun" },
    particle: { key: "particle", label: "Particle" },
    marker: { key: "article", label: "Marker" },
    article: { key: "article", label: "Marker" },
    linker: { key: "linker", label: "Linker" },
    conjunction: { key: "conjunction", label: "Conjunction" },
    preposition: { key: "preposition", label: "Preposition" },
    determiner: { key: "determiner", label: "Determiner" },
    numeral: { key: "numeral", label: "Numeral" },
    interjection: { key: "interjection", label: "Interjection" },
    contraction: { key: "contraction", label: "Contraction" },
    other: { key: "other", label: "Word" },
  };

  function mapPosCode(posStr) {
    const raw = String(posStr || "")
      .split(/\s*[/,]\s*/)[0]
      .toLowerCase()
      .replace(/[.\d]+$/g, "")
      .trim();
    if (raw === "v" || raw === "verb") return POS_INFO.verb;
    if (raw === "n" || raw === "noun") return POS_INFO.noun;
    if (raw === "a" || raw === "adj" || raw === "adjective") return POS_INFO.adjective;
    if (raw === "adv" || raw === "adverb") return POS_INFO.adverb;
    if (raw === "pron" || raw === "pronoun") return POS_INFO.pronoun;
    if (raw === "part" || raw === "particle") return POS_INFO.particle;
    if (raw === "prep" || raw === "preposition") return POS_INFO.preposition;
    if (raw === "conj" || raw === "conjunction") return POS_INFO.conjunction;
    if (raw === "det" || raw === "determiner") return POS_INFO.determiner;
    if (raw === "num" || raw === "numeral") return POS_INFO.numeral;
    if (raw === "interj" || raw === "intj" || raw === "interjection") return POS_INFO.interjection;
    if (raw === "art" || raw === "article" || raw === "marker") return POS_INFO.marker;
    if (raw === "linker") return POS_INFO.linker;
    if (raw === "contraction") return POS_INFO.contraction;
    return POS_INFO.other;
  }

  // ---------------------------------------------------------------------------
  // 4. Context-Aware Cebuano Function Words, Markers, Pronouns & Particles
  // ---------------------------------------------------------------------------
  const NUMERALS_FOLD = new Set([
    "usa", "isa", "duha", "tulu", "upat", "lima", "unum", "pitu", "walu", "siyam",
    "napulu", "pulu", "gatus", "libu", "milyun", "pila", "daghan", "daghang",
    "ubay", "ubay-ubay", "pipila", "tunga", "katunga", "unang", "ikaduha", "ikatulu",
  ]);

  const NOMINAL_BEFORE = new Set([
    "ang", "sa", "ug", "mga", "si", "ni", "kang", "kining", "kanang", "kadtung",
    "ning", "nang", "tung", "akung", "imung", "iyang", "atung", "amung", "inyung", "ilang",
    "usa", "duha", "tulu", "upat", "lima", "unum", "pitu", "walu", "siyam", "ka",
    "may", "duna", "dunay", "naa", "naay", "wala", "wa", "way", "walay",
  ]);

  const NEGATORS_FOLD = new Set(["wala", "wa", "dili", "di", "ayaw", "way", "walay"]);

  const STATIC_FUNCTION_WORDS = {
    // Markers & Linkers
    ang: { word: "ang", pos: "marker", en: "the", tl: "ang", pills: ["focus / subject marker"] },
    si: { word: "si", pos: "marker", en: "subject marker for a person’s name", tl: "si", pills: ["personal", "singular"] },
    sila: { word: "silá", pos: "pronoun", en: "they", tl: "sila", pills: ["subject", "plural"] },
    sina: { word: "sina", pos: "marker", en: "and companions (before a person’s name)", tl: "sina", pills: ["personal", "plural"] },
    kang: { word: "kang", pos: "marker", en: "to / for / of (a person)", tl: "kay", pills: ["personal indirect marker"] },
    nila: { word: "níla", pos: "pronoun", en: "they / their / by them", tl: "nila", pills: ["non-focus", "plural"] },
    mga: { word: "mga", pos: "particle", en: "plural marker", tl: "mga", pills: ["marks plural noun"] },
    nga: { word: "nga", pos: "linker", en: "that / who / which", tl: "na", pills: ["connects modifier or clause"] },
    // Aspect & Discourse Particles
    ba: { word: "ba", pos: "particle", en: "question marker", tl: "ba", pills: ["yes/no question"] },
    ra: { word: "ra", pos: "particle", en: "only / just", tl: "lang", pills: ["softener", "limiting"] },
    da: { word: "da", pos: "particle", en: "only / just", tl: "lang", pills: ["variant of ra"] },
    man: { word: "man", pos: "particle", en: "indeed / actually / after all", tl: "naman / nga", pills: ["emphasis", "explanation"] },
    lang: { word: "lang", pos: "particle", en: "just / only", tl: "lang", pills: ["limiting", "politeness"] },
    lamang: { word: "lámang", pos: "particle", en: "only / merely", tl: "lamang", pills: ["formal"] },
    sab: { word: "sab", pos: "particle", en: "also / too", tl: "din / rin", pills: ["addition"] },
    pud: { word: "pud", pos: "particle", en: "also / too", tl: "din / rin", pills: ["addition"] },
    usab: { word: "usab", pos: "particle", en: "also / again", tl: "din / ulit", pills: ["addition / repetition"] },
    upud: { word: "upud", pos: "particle", en: "also / too", tl: "din / rin", pills: ["formal variant of pud"] },
    gyud: { word: "gyud", pos: "particle", en: "really / truly / definitely", tl: "talaga", pills: ["strong emphasis"] },
    jud: { word: "jud", pos: "particle", en: "really / truly / definitely", tl: "talaga", pills: ["colloquial emphasis"] },
    gayud: { word: "gayud", pos: "particle", en: "really / truly / indeed", tl: "talaga", pills: ["formal emphasis"] },
    bitaw: { word: "bitaw", pos: "particle", en: "indeed / really / right", tl: "nga naman", pills: ["agreement", "confirmation"] },
    diay: { word: "diay", pos: "particle", en: "oh / so / turns out", tl: "pala", pills: ["realization", "surprise"] },
    lagi: { word: "lagi", pos: "particle", en: "of course / really / yes indeed", tl: "nga / talaga", pills: ["reassurance"] },
    unta: { word: "untà", pos: "particle", en: "hopefully / wish / would have", tl: "sana", pills: ["optative", "wish"] },
    kaha: { word: "kahà", pos: "particle", en: "maybe / I wonder", tl: "kaya", pills: ["uncertainty", "wonder"] },
    baya: { word: "bayà", pos: "particle", en: "you know / mind you / don’t forget", tl: "naman / ha", pills: ["reminder", "emotion"] },
    tingali: { word: "tingáli", pos: "adverb", en: "maybe / perhaps", tl: "baka / siguro", pills: ["possibility"] },
    kunu: { word: "kunu", pos: "particle", en: "they say / reportedly", tl: "daw / raw", pills: ["hearsay"] },
    gani: { word: "gánì", pos: "particle", en: "even / in fact", tl: "nga / pati", pills: ["emphasis"] },
    gihapun: { word: "gihápun", pos: "adverb", en: "still / anyway / as before", tl: "pa rin", pills: ["continuation"] },
    daw: { word: "daw", pos: "particle", en: "like / seemingly / reportedly", tl: "parang / daw", pills: ["comparison / hearsay"] },
    mura: { word: "mura", pos: "particle", en: "seems like / as if", tl: "parang", pills: ["resemblance"] },
    murag: { word: "murag", pos: "contraction", en: "seems like / looks like", tl: "parang", pills: ["mura + ug"] },
    puhun: { word: "puhun", pos: "particle", en: "God willing / in the future", tl: "sa hinaharap", pills: ["hopeful future"] },
    intawun: { word: "intáwun", pos: "particle", en: "please / alas / poor thing", tl: "naman / kawawa", pills: ["sympathy / plea"] },
    tawun: { word: "táwun", pos: "particle", en: "please / poor thing", tl: "naman", pills: ["short for intáwun"] },
    // Pronouns (Nominative / Subject, Genitive / Non-focus, Possessive, Oblique)
    aku: { word: "aku", pos: "pronoun", en: "I", tl: "ako", pills: ["subject", "singular"] },
    ikaw: { word: "ikaw", pos: "pronoun", en: "you", tl: "ikaw", pills: ["subject", "singular"] },
    siya: { word: "siya", pos: "pronoun", en: "he / she", tl: "siya", pills: ["subject", "singular"] },
    sya: { word: "sya", pos: "pronoun", en: "he / she", tl: "siya", pills: ["short for siya"] },
    kita: { word: "kita", pos: "pronoun", en: "we (including listener)", tl: "tayo", pills: ["subject", "inclusive"] },
    kami: { word: "kami", pos: "pronoun", en: "we (excluding listener)", tl: "kami", pills: ["subject", "exclusive"] },
    mi: { word: "mi", pos: "pronoun", en: "we (excluding listener)", tl: "kami", pills: ["short for kami"] },
    kamu: { word: "kamu", pos: "pronoun", en: "you (plural)", tl: "kayo", pills: ["subject", "plural"] },
    naku: { word: "náku", pos: "pronoun", en: "I / my / by me", tl: "ko", pills: ["non-focus", "singular"] },
    nimu: { word: "nímu", pos: "pronoun", en: "you / your / by you", tl: "mo", pills: ["non-focus", "singular"] },
    niya: { word: "níya", pos: "pronoun", en: "he / she / his / her", tl: "niya", pills: ["non-focus", "singular"] },
    natu: { word: "nátù", pos: "pronoun", en: "we / our (inclusive)", tl: "natin", pills: ["non-focus", "inclusive"] },
    namu: { word: "námù", pos: "pronoun", en: "we / our (exclusive)", tl: "namin", pills: ["non-focus", "exclusive"] },
    ninyu: { word: "nínyu", pos: "pronoun", en: "you / your (plural)", tl: "ninyo", pills: ["non-focus", "plural"] },
    akung: { word: "ákung", pos: "pronoun", en: "my", tl: "aking", pills: ["possessive", "+ linker -ng"] },
    imung: { word: "ímung", pos: "pronoun", en: "your (singular)", tl: "iyong", pills: ["possessive", "+ linker -ng"] },
    iyang: { word: "íyang", pos: "pronoun", en: "his / her", tl: "kanyang", pills: ["possessive", "+ linker -ng"] },
    atung: { word: "átung", pos: "pronoun", en: "our (inclusive)", tl: "ating", pills: ["possessive", "inclusive", "+ linker -ng"] },
    amung: { word: "ámung", pos: "pronoun", en: "our (exclusive)", tl: "aming", pills: ["possessive", "exclusive", "+ linker -ng"] },
    inyung: { word: "ínyung", pos: "pronoun", en: "your (plural)", tl: "inyong", pills: ["possessive", "plural", "+ linker -ng"] },
    ilang: { word: "ílang", pos: "pronoun", en: "their", tl: "kanilang", pills: ["possessive", "plural", "+ linker -ng"] },
    imu: { word: "ímù", pos: "pronoun", en: "your / yours", tl: "iyo", pills: ["possessive", "singular"] },
    iya: { word: "íya", pos: "pronoun", en: "his / hers", tl: "kanya", pills: ["possessive", "singular"] },
    atu: { word: "átù", pos: "pronoun", en: "our / ours (inclusive)", tl: "atin", pills: ["possessive", "inclusive"] },
    amu: { word: "ámù", pos: "pronoun", en: "our / ours (exclusive)", tl: "amin", pills: ["possessive", "exclusive"] },
    inyu: { word: "ínyu", pos: "pronoun", en: "your / yours (plural)", tl: "inyo", pills: ["possessive", "plural"] },
    ila: { word: "íla", pos: "pronoun", en: "their / theirs", tl: "kanila", pills: ["possessive", "plural"] },
    kanaku: { word: "kanákù", pos: "pronoun", en: "to me / for me", tl: "sa akin", pills: ["oblique"] },
    kanimu: { word: "kanímu", pos: "pronoun", en: "to you / for you", tl: "sa iyo", pills: ["oblique"] },
    kaniya: { word: "kaníya", pos: "pronoun", en: "to him / to her", tl: "sa kanya", pills: ["oblique"] },
    kanatu: { word: "kanátù", pos: "pronoun", en: "to us (inclusive)", tl: "sa atin", pills: ["oblique", "inclusive"] },
    kanamu: { word: "kanámù", pos: "pronoun", en: "to us (exclusive)", tl: "sa amin", pills: ["oblique", "exclusive"] },
    kaninyu: { word: "kanínyu", pos: "pronoun", en: "to you (plural)", tl: "sa inyo", pills: ["oblique", "plural"] },
    kanila: { word: "kaníla", pos: "pronoun", en: "to them", tl: "sa kanila", pills: ["oblique", "plural"] },
    // Demonstratives & Locatives
    kini: { word: "kini", pos: "determiner", en: "this", tl: "ito", pills: ["near speaker"] },
    kana: { word: "kanà", pos: "determiner", en: "that", tl: "iyan", pills: ["near listener"] },
    kadtu: { word: "kadtu", pos: "determiner", en: "that (over there)", tl: "iyon", pills: ["far from both"] },
    kining: { word: "kining", pos: "determiner", en: "this", tl: "itong", pills: ["near speaker", "+ linker -ng"] },
    kanang: { word: "kanang", pos: "determiner", en: "that", tl: "iyang", pills: ["near listener", "+ linker -ng"] },
    kadtung: { word: "kadtung", pos: "determiner", en: "that (over there)", tl: "iyong", pills: ["far", "+ linker -ng"] },
    ning: { word: "ning", pos: "determiner", en: "this", tl: "itong", pills: ["short for kining", "+ linker -ng"] },
    nang: { word: "nang", pos: "determiner", en: "that", tl: "iyang", pills: ["short for kanang", "+ linker -ng"] },
    tung: { word: "tung", pos: "determiner", en: "that (far)", tl: "iyong", pills: ["short for kadtung", "+ linker -ng"] },
    niini: { word: "niíni", pos: "determiner", en: "of / in / with this", tl: "nito", pills: ["non-focus", "near speaker"] },
    niana: { word: "niánà", pos: "determiner", en: "of / in / with that", tl: "niyan", pills: ["non-focus", "near listener"] },
    ana: { word: "ánà", pos: "determiner", en: "of / like that", tl: "niyan", pills: ["short for niánà"] },
    anang: { word: "ánang", pos: "determiner", en: "of / in that", tl: "niyang", pills: ["short for niánang", "+ linker -ng"] },
    niadtu: { word: "niadtu", pos: "determiner", en: "of that / back then", tl: "noon / niyon", pills: ["non-focus", "far / past"] },
    dinhi: { word: "dinhi", pos: "adverb", en: "here", tl: "dito", pills: ["near speaker"] },
    diri: { word: "diri", pos: "adverb", en: "here", tl: "dito", pills: ["near speaker"] },
    diha: { word: "dihà", pos: "adverb", en: "there (near you)", tl: "diyan", pills: ["near listener"] },
    dira: { word: "dirà", pos: "adverb", en: "there (near you)", tl: "diyan", pills: ["near listener"] },
    didtu: { word: "didtu", pos: "adverb", en: "over there", tl: "doon", pills: ["far from both"] },
    nganhi: { word: "nganhi", pos: "adverb", en: "toward here", tl: "papunta rito", pills: ["direction"] },
    nganha: { word: "nganhà", pos: "adverb", en: "toward there", tl: "papunta riyan", pills: ["direction"] },
    ngadtu: { word: "ngadtu", pos: "adverb", en: "toward there / to", tl: "papunta roon", pills: ["direction"] },
    // Negators & Existentials
    wala: { word: "walà", pos: "particle", en: "not / none / there is no", tl: "wala", pills: ["past negator", "non-existence"] },
    wa: { word: "wà", pos: "particle", en: "not / none / there is no", tl: "wala", pills: ["short for walà"] },
    way: { word: "way", pos: "contraction", en: "no / without / there is no", tl: "walang", pills: ["walà + -y"] },
    walay: { word: "walay", pos: "contraction", en: "no / without / there is no", tl: "walang", pills: ["walà + -y"] },
    dili: { word: "dílì", pos: "particle", en: "not / no", tl: "hindi", pills: ["future / general negator"] },
    di: { word: "dì", pos: "particle", en: "not / no", tl: "hindi", pills: ["short for dílì"] },
    ayaw: { word: "ayaw", pos: "particle", en: "don’t", tl: "huwag", pills: ["negative command"] },
    may: { word: "may", pos: "particle", en: "there is / has", tl: "may", pills: ["existential"] },
    duna: { word: "dúna", pos: "particle", en: "there is / has", tl: "mayroon", pills: ["existential"] },
    dunay: { word: "dúnay", pos: "contraction", en: "there is / has", tl: "mayroong", pills: ["dúna + -y"] },
    naa: { word: "naa", pos: "particle", en: "there is / is present / has", tl: "nasa / mayroon", pills: ["existential / location"] },
    naay: { word: "naay", pos: "contraction", en: "there is / has", tl: "mayroong", pills: ["naa + -y"] },
    ania: { word: "ania", pos: "particle", en: "is here", tl: "narito", pills: ["near speaker"] },
    anaa: { word: "anaa", pos: "particle", en: "is there", tl: "nariyan", pills: ["near listener"] },
    atua: { word: "atua", pos: "particle", en: "is over there", tl: "naroon", pills: ["far"] },
    // Interrogatives
    unsa: { word: "unsa", pos: "pronoun", en: "what", tl: "ano", pills: ["question word"] },
    unsay: { word: "unsay", pos: "contraction", en: "what is", tl: "ano ang", pills: ["unsa + -y"] },
    kinsa: { word: "kinsa", pos: "pronoun", en: "who", tl: "sino", pills: ["question word"] },
    kinsay: { word: "kinsay", pos: "contraction", en: "who is", tl: "sino ang", pills: ["kinsa + -y"] },
    asa: { word: "asa", pos: "adverb", en: "where", tl: "saan", pills: ["question word"] },
    hain: { word: "hain", pos: "adverb", en: "where (is)", tl: "nasaan", pills: ["question word"] },
    diin: { word: "diin", pos: "adverb", en: "where (past)", tl: "saan", pills: ["past location question"] },
    "kanus-a": { word: "kanus-a", pos: "adverb", en: "when", tl: "kailan", pills: ["question word"] },
    nganu: { word: "ngánu", pos: "adverb", en: "why", tl: "bakit", pills: ["question word"] },
    nganung: { word: "ngánung", pos: "adverb", en: "why", tl: "bakit", pills: ["ngánu + -ng"] },
    pila: { word: "pila", pos: "pronoun", en: "how many / how much", tl: "ilan / magkano", pills: ["question word"] },
    // Conjunctions & Prepositions
    kay: { word: "kay", pos: "conjunction", en: "because / since / than", tl: "kasi / dahil", pills: ["cause / comparison"] },
    kun: { word: "kun", pos: "conjunction", en: "if / whether / or", tl: "kung", pills: ["condition"] },
    kung: { word: "kung", pos: "conjunction", en: "if / when", tl: "kung", pills: ["condition"] },
    apan: { word: "apan", pos: "conjunction", en: "but / however", tl: "ngunit", pills: ["contrast", "formal"] },
    piru: { word: "piru", pos: "conjunction", en: "but", tl: "pero", pills: ["contrast"] },
    samtang: { word: "samtang", pos: "conjunction", en: "while / whereas", tl: "habang", pills: ["simultaneous"] },
    sukad: { word: "sukad", pos: "preposition", en: "since / ever since", tl: "mula nang", pills: ["time"] },
    hangtud: { word: "hangtud", pos: "preposition", en: "until / up to", tl: "hanggang", pills: ["limit"] },
    arun: { word: "arun", pos: "conjunction", en: "so that / in order to", tl: "upang / para", pills: ["purpose"] },
    para: { word: "para", pos: "preposition", en: "for / in order to", tl: "para", pills: ["purpose / recipient"] },
    tungud: { word: "tungud", pos: "preposition", en: "because of / regarding", tl: "dahil sa", pills: ["cause"] },
    bisan: { word: "bísan", pos: "conjunction", en: "even / although", tl: "kahit", pills: ["concession"] },
    gikan: { word: "gíkan", pos: "preposition", en: "from", tl: "galing sa", pills: ["origin"] },
    padulung: { word: "padúlung", pos: "preposition", en: "toward / heading to", tl: "patungo sa", pills: ["direction"] },
    alang: { word: "álang", pos: "preposition", en: "for", tl: "para sa", pills: ["formal"] },
    matud: { word: "matud", pos: "preposition", en: "according to", tl: "ayon sa", pills: ["attribution"] },
    mas: { word: "mas", pos: "adverb", en: "more", tl: "mas", pills: ["comparative"] },
    labing: { word: "labing", pos: "adverb", en: "most", tl: "pinaka-", pills: ["superlative"] },
    kaayu: { word: "kaáyu", pos: "adverb", en: "very / very much", tl: "napaka- / sobra", pills: ["intensifier"] },
    // Common pronoun + ug contractions
    kag: { word: "kag", pos: "contraction", en: "you + a / some", tl: "ka ng", pills: ["ka + ug"] },
    kug: { word: "kug", pos: "contraction", en: "I + a / some", tl: "ako ng", pills: ["ku + ug"] },
    tag: { word: "tag", pos: "contraction", en: "we + a / some", tl: "tayo ng", pills: ["ta + ug"] },
    mig: { word: "mig", pos: "contraction", en: "we + a / some", tl: "kami ng", pills: ["mi + ug"] },
    mug: { word: "mug", pos: "contraction", en: "you (pl.) + a / some", tl: "kayo ng", pills: ["mu + ug"] },
    silag: { word: "silag", pos: "contraction", en: "they + a / some", tl: "sila ng", pills: ["silá + ug"] },
    siyag: { word: "siyag", pos: "contraction", en: "he/she + a / some", tl: "siya ng", pills: ["siya + ug"] },
    syag: { word: "syag", pos: "contraction", en: "he/she + a / some", tl: "siya ng", pills: ["siya + ug"] },
    akuy: { word: "akuy", pos: "contraction", en: "I am the one who", tl: "ako ang", pills: ["aku + -y"] },
    siyay: { word: "siyay", pos: "contraction", en: "he/she is the one who", tl: "siya ang", pills: ["siya + -y"] },
    silay: { word: "silay", pos: "contraction", en: "they are the ones who", tl: "sila ang", pills: ["silá + -y"] },
    kitay: { word: "kitay", pos: "contraction", en: "we are the ones who", tl: "tayo ang", pills: ["kita + -y"] },
    kamiy: { word: "kamiy", pos: "contraction", en: "we are the ones who", tl: "kami ang", pills: ["kami + -y"] },
    // Numerals
    usa: { word: "usa", pos: "numeral", en: "one / a", tl: "isa", pills: ["number"] },
    duha: { word: "duha", pos: "numeral", en: "two", tl: "dalawa", pills: ["number"] },
    tulu: { word: "tulu", pos: "numeral", en: "three", tl: "tatlo", pills: ["number"] },
    upat: { word: "upat", pos: "numeral", en: "four", tl: "apat", pills: ["number"] },
    lima: { word: "lima", pos: "numeral", en: "five", tl: "lima", pills: ["number"] },
    unum: { word: "unum", pos: "numeral", en: "six", tl: "anim", pills: ["number"] },
    pitu: { word: "pitu", pos: "numeral", en: "seven", tl: "pito", pills: ["number"] },
    walu: { word: "walu", pos: "numeral", en: "eight", tl: "walo", pills: ["number"] },
    siyam: { word: "siyam", pos: "numeral", en: "nine", tl: "siyam", pills: ["number"] },
    napulu: { word: "napúlù", pos: "numeral", en: "ten", tl: "sampu", pills: ["number"] },

    // High-frequency Cebuano enclitic + -y (uy) contractions
    kuy: { word: "ku’y", pos: "pronoun", en: "I (have / am)", tl: "ako’y", pills: ["subject", "short for ku + uy"] },
    akuy: { word: "akú’y", pos: "pronoun", en: "I am the one who", tl: "ako ang", pills: ["emphatic subject", "+ marker -y"] },
    siyay: { word: "siyá’y", pos: "pronoun", en: "he / she is the one who", tl: "siya ang", pills: ["subject", "+ marker -y"] },
    tay: { word: "ta’y", pos: "pronoun", en: "we (incl.)", tl: "tayo’y", pills: ["inclusive", "+ marker -y"] },
    miy: { word: "mi’y", pos: "pronoun", en: "we (excl.)", tl: "kami’y", pills: ["exclusive", "+ marker -y"] },
    muy: { word: "mu’y", pos: "pronoun", en: "you (plural)", tl: "kayo’y", pills: ["plural", "+ marker -y"] },
    imuy: { word: "ímu’y", pos: "pronoun", en: "yours is", tl: "iyo ang", pills: ["possessive", "+ marker -y"] },
    atuy: { word: "átù’y", pos: "pronoun", en: "ours (incl.) is", tl: "atin ang", pills: ["possessive", "+ marker -y"] },
    amuy: { word: "ámù’y", pos: "pronoun", en: "ours (excl.) is", tl: "amin ang", pills: ["possessive", "+ marker -y"] },
    inyuy: { word: "ínyu’y", pos: "pronoun", en: "yours (pl.) is", tl: "inyo ang", pills: ["possessive", "+ marker -y"] },
    ilay: { word: "íla’y", pos: "pronoun", en: "theirs is", tl: "kanila ang", pills: ["possessive", "+ marker -y"] },
    way: { word: "wà’y", pos: "particle", en: "have no / there is no", tl: "walang", pills: ["negator", "short for walà + uy"] },
    walay: { word: "walá’y", pos: "particle", en: "have no / there is no", tl: "walang", pills: ["negator", "+ marker -y"] },
    naay: { word: "naá’y", pos: "particle", en: "there is / have", tl: "mayroon", pills: ["existential", "+ marker -y"] },
    dunay: { word: "duná’y", pos: "particle", en: "there is / have", tl: "mayroon", pills: ["existential", "+ marker -y"] },
    unsay: { word: "únsa’y", pos: "pronoun", en: "what", tl: "ano ang", pills: ["interrogative", "+ marker -y"] },
    kinsay: { word: "kínsa’y", pos: "pronoun", en: "who", tl: "sino ang", pills: ["interrogative", "+ marker -y"] },
    asay: { word: "ása’y", pos: "pronoun", en: "which / where", tl: "alin ang", pills: ["interrogative", "+ marker -y"] },
    kiniy: { word: "kiní’y", pos: "determiner", en: "this is what", tl: "ito ang", pills: ["near speaker", "+ marker -y"] },
    kanay: { word: "kanà’y", pos: "determiner", en: "that is what", tl: "iyan ang", pills: ["near listener", "+ marker -y"] },
    kadtuy: { word: "kádtu’y", pos: "determiner", en: "that (yonder) is what", tl: "iyon ang", pills: ["far", "+ marker -y"] },
    pay: { word: "pa’y", pos: "particle", en: "still / yet (+ marker)", tl: "pa’y", pills: ["ongoing", "+ marker -y"] },
    nay: { word: "na’y", pos: "particle", en: "already (+ marker) / there is", tl: "na’y", pills: ["aspect", "+ marker -y"] },

    // High-frequency linked (-ng / -g) function words so obscure homographs never shadow them
    karung: { word: "karúng", pos: "adverb", en: "this / now", tl: "ngayong", pills: ["time", "+ linker -ng"] },
    tanang: { word: "tanáng", pos: "determiner", en: "all / every", tl: "lahat ng", pills: ["quantifier", "+ linker -ng"] },
    ubang: { word: "ubáng", pos: "determiner", en: "other / some", tl: "ibang", pills: ["quantifier", "+ linker -ng"] },
    kanang: { word: "kanáng", pos: "determiner", en: "that", tl: "iyang", pills: ["near listener", "+ linker -ng"] },
    kining: { word: "kiníng", pos: "determiner", en: "this", tl: "itong", pills: ["near speaker", "+ linker -ng"] },
    kadtung: { word: "kádtung", pos: "determiner", en: "that (over there)", tl: "iyong", pills: ["far", "+ linker -ng"] },
    maung: { word: "maúng", pos: "conjunction", en: "that is why / the said", tl: "kaya / ang nasabing", pills: ["linked form of maú"] },
  };

  function resolveFunctionWord(rawTok, foldTok, wordIdx, wordTokens, ctx) {
    const prevRaw = wordIdx > 0 ? wordTokens[wordIdx - 1] : "";
    const nextRaw = wordIdx < wordTokens.length - 1 ? wordTokens[wordIdx + 1] : "";
    const prevFold = foldWolff(prevRaw);
    const nextFold = foldWolff(nextRaw);
    const enLower = String(ctx.en || "").toLowerCase();

    // Ambiguous high-frequency words resolved strictly by sentence context!
    if (foldTok === "ka") {
      if (NUMERALS_FOLD.has(prevFold) || /^\d+$/.test(prevRaw)) {
        return {
          word: "ka",
          pos: POS_INFO.linker,
          en: "counter linker",
          tl: "na",
          pills: ["links number to noun"],
        };
      }
      return {
        word: "ka",
        pos: POS_INFO.pronoun,
        en: "you",
        tl: "ka",
        pills: ["subject", "singular"],
      };
    }

    if (foldTok === "ug") {
      const prevIsVerbLike = /^(mu|mi|ni|mag|nag|maka|naka|ma|na|gi|i|pag|hi|pa|mang|nang|man|nan|mam|nam|makig|nakig)/i.test(prevFold) ||
        ["wala", "wa", "may", "duna", "naa", "ganahan", "gustu", "kinahanglan", "hatag", "palit", "kaun", "inum", "lutu", "basa", "sulat", "lakat", "adto", "adtu"].includes(prevFold);
      const enHasAnd = /\band\b/.test(enLower);
      if (enHasAnd && !prevIsVerbLike && wordIdx > 0 && wordIdx < wordTokens.length - 1) {
        return {
          word: "ug",
          pos: POS_INFO.conjunction,
          en: "and",
          tl: "at",
          pills: ["joins words or clauses"],
        };
      }
      return {
        word: "ug",
        pos: POS_INFO.marker,
        en: "a / some",
        tl: "ng",
        pills: ["indefinite object marker"],
      };
    }

    if (foldTok === "ni") {
      const nextIsCap = nextRaw && /^[A-ZÁÍÚÀÌÙ]/.test(nextRaw);
      if (nextIsCap) {
        return {
          word: "ni",
          pos: POS_INFO.marker,
          en: "by / of (a person)",
          tl: "ni",
          pills: ["non-focus person marker"],
        };
      }
      return {
        word: "ni",
        pos: POS_INFO.determiner,
        en: "this",
        tl: "ito",
        pills: ["near speaker", "short for kini"],
      };
    }

    if (foldTok === "na") {
      const hasGrave = String(rawTok || "").normalize("NFD").includes("\u0300");
      if (hasGrave || (prevFold === "ang" || prevFold === "sa" || prevFold === "ug")) {
        return {
          word: "nà",
          pos: POS_INFO.determiner,
          en: "that",
          tl: "iyan",
          pills: ["near listener", "short for kanà"],
        };
      }
      return {
        word: "na",
        pos: POS_INFO.particle,
        en: /\bnow\b/.test(enLower) ? "now / already" : "already / now",
        tl: "na",
        pills: ["completed / change of state"],
      };
    }

    if (foldTok === "pa") {
      const prevNeg = NEGATORS_FOLD.has(prevFold) || (wordIdx >= 2 && NEGATORS_FOLD.has(foldWolff(wordTokens[wordIdx - 2])));
      if (prevNeg || /\byet\b/.test(enLower)) {
        return {
          word: "pa",
          pos: POS_INFO.particle,
          en: "yet",
          tl: "pa",
          pills: ["with negator: not yet"],
        };
      }
      return {
        word: "pa",
        pos: POS_INFO.particle,
        en: /\bmore\b/.test(enLower) ? "still / more" : "still / yet",
        tl: "pa",
        pills: ["ongoing / incomplete"],
      };
    }

    if (foldTok === "sa") {
      // Tailor the preposition cue to what appears in the English sentence
      const preps = [];
      if (/\bin\b/.test(enLower)) preps.push("in");
      if (/\bat\b/.test(enLower)) preps.push("at");
      if (/\bto\b/.test(enLower)) preps.push("to");
      if (/\bon\b/.test(enLower)) preps.push("on");
      if (/\bof\b/.test(enLower)) preps.push("of");
      if (/\bfrom\b/.test(enLower)) preps.push("from");
      if (/\bfor\b/.test(enLower)) preps.push("for");
      const enText = preps.length ? preps.slice(0, 3).join(" / ") : "in / at / on / to / of";
      return {
        word: "sa",
        pos: POS_INFO.marker,
        en: enText,
        tl: "sa",
        pills: ["location / indirect marker"],
      };
    }

    if (foldTok === "ku") {
      return {
        word: "ku",
        pos: POS_INFO.pronoun,
        en: "I",
        tl: "ako",
        pills: ["subject", "short for aku"],
      };
    }

    if (foldTok === "mu") {
      // Check if non-focus singular "you/your" (after passive verb/noun) vs plural "you"
      const prevIsPassive = /^(gi|gika|ma|na)|(?:un|on|an|a|i)$/.test(prevFold);
      if (prevIsPassive && /\byour?\b/.test(enLower)) {
        return {
          word: "mu",
          pos: POS_INFO.pronoun,
          en: "you / your",
          tl: "mo",
          pills: ["non-focus", "singular"],
        };
      }
      return {
        word: "mu",
        pos: POS_INFO.pronoun,
        en: "you (plural)",
        tl: "kayo",
        pills: ["subject", "short for kamu"],
      };
    }

    if (foldTok === "ta") {
      if (/\blet['’]?s\b/.test(enLower)) {
        return {
          word: "ta",
          pos: POS_INFO.pronoun,
          en: "we / let’s",
          tl: "tayo",
          pills: ["inclusive", "short for kita"],
        };
      }
      return {
        word: "ta",
        pos: POS_INFO.pronoun,
        en: "we (inclusive)",
        tl: "tayo",
        pills: ["inclusive", "short for kita"],
      };
    }

    if (foldTok === "tu") {
      return {
        word: "tu",
        pos: POS_INFO.determiner,
        en: "that (over there)",
        tl: "iyon",
        pills: ["far", "short for kadtu"],
      };
    }

    if (foldTok === "ana") {
      const hasGrave = String(rawTok || "").normalize("NFD").includes("\u0300");
      const isCapName = /^[A-Z]/.test(String(rawTok || "")) && !hasGrave;
      if (isCapName && (prevFold === "si" || prevFold === "ni" || prevFold === "kang" || /\bana\b/i.test(enLower))) {
        return {
          word: "Ana",
          pos: POS_INFO.noun,
          en: "Ana (personal name)",
          tl: "Ana",
          pills: ["proper noun"],
        };
      }
    }

    if (foldTok === "wala") {
      const nfd = String(rawTok || "").normalize("NFD");
      const isLeft = (nfd.includes("\u0301") && !nfd.includes("\u0300")) ||
        (/\bleft\b/.test(enLower) && /^(sa|ang|liku|lisu|kamut|kilid|bahin|dapit|banda|iyang|akung|imung|atung|amung|ilang)$/.test(prevFold));
      if (isLeft) {
        return {
          word: "wala",
          pos: POS_INFO.noun,
          en: "left / left side / left direction",
          tl: "kaliwa",
          pills: ["direction", "penultimate stress"],
        };
      }
    }

    const hit = STATIC_FUNCTION_WORDS[foldTok];
    if (hit) {
      return {
        word: hit.word,
        pos: POS_INFO[hit.pos] || POS_INFO.other,
        en: hit.en,
        tl: hit.tl || "",
        pills: [...(hit.pills || [])],
      };
    }

    return null;
  }

  // ---------------------------------------------------------------------------
  // 5. 5,000 Word Cards Index (lazy-built once from window.WORDS_DATA)
  // ---------------------------------------------------------------------------
  let cardFoldMap = null; // foldedWord -> Array<parsedEntry>

  function ensureCardIndex() {
    if (cardFoldMap && cardFoldMap.size > 0) return cardFoldMap;
    const vocabList = window.SUGBO_VOCAB || window.WORDS_DATA;
    if (!Array.isArray(vocabList) || !vocabList.length || typeof window.parseWordEntry !== "function") {
      return new Map();
    }
    cardFoldMap = new Map();
    for (let i = 0; i < vocabList.length; i++) {
      const parsed = window.parseWordEntry(vocabList[i]);
      if (!parsed || !parsed.word) continue;
      const key = foldWolff(parsed.word);
      if (!key) continue;
      if (!cardFoldMap.has(key)) cardFoldMap.set(key, []);
      cardFoldMap.get(key).push(parsed);
    }
    return cardFoldMap;
  }

  // ---------------------------------------------------------------------------
  // 6. Affix / Morphological Analyzer for Cebuano Words
  // ---------------------------------------------------------------------------
  const PREFIX_RULES = [
    { p: "makig", pos: "verb", pills: ["doer focus", "future / join in"] },
    { p: "nakig", pos: "verb", pills: ["doer focus", "past / joined in"] },
    { p: "magka", pos: "verb", pills: ["developing / mutual", "future"] },
    { p: "nagka", pos: "verb", pills: ["developing / mutual", "ongoing / past"] },
    { p: "makapa", pos: "verb", pills: ["causative", "can cause"] },
    { p: "nakapa", pos: "verb", pills: ["causative", "caused"] },
    { p: "magpa", pos: "verb", pills: ["causative", "future / ongoing"] },
    { p: "nagpa", pos: "verb", pills: ["causative", "ongoing / past"] },
    { p: "mupa", pos: "verb", pills: ["causative", "future"] },
    { p: "mipa", pos: "verb", pills: ["causative", "past"] },
    { p: "nipa", pos: "verb", pills: ["causative", "past"] },
    { p: "gipa", pos: "verb", pills: ["causative", "object focus", "past"] },
    { p: "ipa", pos: "verb", pills: ["causative", "conveyance", "future"] },
    { p: "pagpa", pos: "noun", pills: ["causative noun form"] },
    { p: "maka", pos: "verb", pills: ["doer focus", "ability / accidental"] },
    { p: "naka", pos: "verb", pills: ["doer focus", "managed / happened to"] },
    { p: "paka", pos: "verb", pills: ["treating as / causative"] },
    { p: "paha", pos: "verb", pills: ["causative"] },
    { p: "gika", pos: "verb", pills: ["cause / potential", "past"] },
    { p: "ika", pos: "verb", pills: ["cause / potential", "future"] },
    { p: "pagka", pos: "noun", pills: ["state / quality noun"] },
    { p: "mang", pos: "verb", nasal: "ng", pills: ["doer focus", "repeated / plural"] },
    { p: "nang", pos: "verb", nasal: "ng", pills: ["doer focus", "past / plural"] },
    { p: "pang", pos: "noun", nasal: "ng", pills: ["noun / instrument form"] },
    { p: "man", pos: "verb", nasal: "n", pills: ["doer focus", "repeated / plural"] },
    { p: "nan", pos: "verb", nasal: "n", pills: ["doer focus", "past / plural"] },
    { p: "pan", pos: "noun", nasal: "n", pills: ["noun form"] },
    { p: "mam", pos: "verb", nasal: "m", pills: ["doer focus", "repeated / plural"] },
    { p: "nam", pos: "verb", nasal: "m", pills: ["doer focus", "past / plural"] },
    { p: "pam", pos: "noun", nasal: "m", pills: ["noun form"] },
    { p: "mag", pos: "verb", pills: ["doer focus", "ongoing / future"] },
    { p: "nag", pos: "verb", pills: ["doer focus", "ongoing / past"] },
    { p: "pag", pos: "noun", pills: ["action noun / command"] },
    { p: "mu", pos: "verb", pills: ["doer focus", "future / simple"] },
    { p: "mi", pos: "verb", pills: ["doer focus", "past"] },
    { p: "ni", pos: "verb", pills: ["doer focus", "past"] },
    { p: "gi", pos: "verb", pills: ["object focus", "ongoing / past"] },
    { p: "ma", pos: "verb", pills: ["state / possible", "future"] },
    { p: "na", pos: "verb", pills: ["state / accidental", "past"] },
    { p: "ka", pos: "noun", pills: ["quality / collective"] },
    { p: "pa", pos: "verb", pills: ["causative / direction"] },
    { p: "ig", pos: "verb", pills: ["instrument focus"] },
    { p: "hi", pos: "verb", pills: ["accidental / unexpected"] },
    { p: "tig", pos: "noun", pills: ["habitual doer"] },
    { p: "taga", pos: "adjective", pills: ["from / native of"] },
    { p: "tag", pos: "adverb", pills: ["each / per"] },
    { p: "tali", pos: "adjective", pills: ["about to"] },
    { p: "i", pos: "verb", pills: ["conveyance / instrument", "future"] },
  ];

  const SUFFIX_RULES = [
    { s: "hanan", pos: "noun", pills: ["place / venue (-anan)"] },
    { s: "anan", pos: "noun", pills: ["place / venue (-anan)"] },
    { s: "hunun", pos: "adjective", pills: ["to be done (-unun)"] },
    { s: "unun", pos: "adjective", pills: ["to be done (-unun)"] },
    { s: "anay", pos: "verb", pills: ["mutual (-anay)"] },
    { s: "hun", pos: "verb", pills: ["object focus", "future"] },
    { s: "un", pos: "verb", pills: ["object focus", "future"] },
    { s: "han", pos: "verb", pills: ["place / recipient focus", "future"] },
    { s: "an", pos: "verb", pills: ["place / recipient focus", "future"] },
    { s: "ha", pos: "verb", pills: ["object focus", "command"] },
    { s: "hi", pos: "verb", pills: ["place / recipient", "command"] },
    { s: "a", pos: "verb", pills: ["object focus", "command"] },
    { s: "i", pos: "verb", pills: ["place / recipient", "command"] },
    { s: "ay", pos: "verb", pills: ["mutual (-ay)"] },
  ];

  function expandNasalRoots(stem, nasalType) {
    const out = [stem];
    if (nasalType === "m") {
      out.push("p" + stem, "b" + stem);
    } else if (nasalType === "n") {
      out.push("t" + stem, "d" + stem, "s" + stem);
    } else if (nasalType === "ng") {
      out.push("k" + stem, "ng" + stem);
    }
    return out;
  }

  function generateStemHypotheses(foldWord) {
    const hyps = [];
    const seen = new Set();
    const add = (stem, posHint, pills, scorePenalty = 0) => {
      const clean = stem.replace(/^-+|-+$/g, "");
      if (!clean || clean.length < 2) return;
      const sig = `${clean}|${posHint}|${pills.join(",")}`;
      if (seen.has(sig)) return;
      seen.add(sig);
      hyps.push({ stem: clean, posHint, pills, scorePenalty });
    };

    // 1. Exact
    add(foldWord, null, [], 0);

    // 2. Strip enclitics (-ng after vowel, -g after n like daghang -> daghan, -y, -g)
    const bases = [{ w: foldWord, extraPills: [] }];
    if (foldWord.length >= 4 && foldWord.endsWith("ng")) {
      bases.push({ w: foldWord.slice(0, -2), extraPills: ["+ linker -ng"] });
      // Cebuano linker after final -n: daghan + -g = daghang, tanan + -g = tanang
      bases.push({ w: foldWord.slice(0, -1), extraPills: ["+ linker -ng"] });
    }
    if (foldWord.length >= 4 && foldWord.endsWith("y") && !foldWord.endsWith("ay") && !foldWord.endsWith("uy")) {
      bases.push({ w: foldWord.slice(0, -1), extraPills: ["+ focus -y"] });
    }
    if (foldWord.length >= 4 && foldWord.endsWith("g") && /[aiu]g$/.test(foldWord)) {
      bases.push({ w: foldWord.slice(0, -1), extraPills: ["+ marker ug"] });
    }

    for (const b of bases) {
      const w = b.w;
      if (b.extraPills.length) add(w, null, b.extraPills, 0.2);

      // Circumfix ka-...-an (plural/collective noun or abstract noun: katuigan -> tuig, kalipayan -> lipay)
      if (w.startsWith("ka") && (w.endsWith("an") || w.endsWith("han")) && w.length >= 6) {
        const inner = w.slice(2, w.endsWith("han") ? -3 : -2).replace(/^-/, "");
        add(inner, "noun", ["collective / abstract ka-...-an", ...b.extraPills], 0.3);
        if (inner.endsWith("r")) add(inner.slice(0, -1) + "d", "noun", ["collective / abstract ka-...-an", ...b.extraPills], 0.4);
      }

      // Circumfix gi-...-an / ma-...-an / na-...-an / hi-...-an / pag-...-an
      for (const [pref, pPills, pPos] of [
        ["gi", ["place / recipient focus", "ongoing / past"], "verb"],
        ["gipa", ["causative", "place / recipient", "past"], "verb"],
        ["ma", ["possible place / recipient", "future"], "verb"],
        ["na", ["possible place / recipient", "past"], "verb"],
        ["hi", ["accidental / unexpected"], "verb"],
        ["pag", ["action noun"], "noun"],
      ]) {
        if (w.startsWith(pref) && (w.endsWith("an") || w.endsWith("han")) && w.length >= pref.length + 4) {
          const inner = w.slice(pref.length, w.endsWith("han") ? -3 : -2).replace(/^-/, "");
          add(inner, pPos, [...pPills, ...b.extraPills], 0.35);
          if (inner.endsWith("r")) add(inner.slice(0, -1) + "d", pPos, [...pPills, ...b.extraPills], 0.45);
        }
      }

      // Prefixes
      for (const pr of PREFIX_RULES) {
        if (w.startsWith(pr.p) && w.length >= pr.p.length + 2) {
          const rem = w.slice(pr.p.length).replace(/^-/, "");
          if (rem.length < 2) continue;
          const stems = pr.nasal ? expandNasalRoots(rem, pr.nasal) : [rem];
          for (const st of stems) {
            add(st, pr.pos, [...pr.pills, ...b.extraPills], pr.p.length === 1 ? 0.9 : 0.4);
            // Also try stripping -un/-an after prefix (e.g. pakaunun -> kaun, gipalitan -> palit)
            for (const sr of SUFFIX_RULES) {
              if (sr.s.length >= 2 && st.endsWith(sr.s) && st.length >= sr.s.length + 3) {
                const sRem = st.slice(0, -sr.s.length);
                add(sRem, pr.pos, [...pr.pills, ...b.extraPills], 0.55);
                if (sRem.endsWith("r")) add(sRem.slice(0, -1) + "d", pr.pos, [...pr.pills, ...b.extraPills], 0.65);
              }
            }
          }
        }
      }

      // Infix -in- / -um- (e.g. binuhat -> buhat, sinulat -> sulat, lumalakat -> lakat)
      const inMatch = w.match(/^([bcdfghklmnprstwyz])in([aiu].+)$/);
      if (inMatch) {
        const root = inMatch[1] + inMatch[2];
        add(root, "adjective", ["passive / style (-in-)", ...b.extraPills], 0.45);
        if (root.endsWith("an") && root.length >= 5) {
          add(root.slice(0, -2), "noun", ["manner / result (-in-...-an)", ...b.extraPills], 0.55);
        }
      }
      const umMatch = w.match(/^([bcdfghklmnprstwyz])um([aiu].+)$/);
      if (umMatch) {
        add(umMatch[1] + umMatch[2], "verb", ["active (-um-)", ...b.extraPills], 0.5);
      }

      // Suffixes alone
      for (const sr of SUFFIX_RULES) {
        if (w.endsWith(sr.s) && w.length >= sr.s.length + 3) {
          const rem = w.slice(0, -sr.s.length);
          add(rem, sr.pos, [...sr.pills, ...b.extraPills], sr.s.length === 1 ? 0.85 : 0.45);
          if (rem.endsWith("r")) add(rem.slice(0, -1) + "d", sr.pos, [...sr.pills, ...b.extraPills], 0.55);
        }
      }

      // Full reduplication (e.g. balaybalay -> balay, dugaydugay -> dugay)
      if (w.length >= 6 && w.length % 2 === 0) {
        const half = w.slice(0, w.length / 2);
        if (half === w.slice(w.length / 2)) {
          add(half, null, ["diminutive / casual repetition", ...b.extraPills], 0.35);
        }
      }
    }

    return hyps;
  }

  // ---------------------------------------------------------------------------
  // 7. Sense Simplifier & Contextual Scorer
  // ---------------------------------------------------------------------------
  function extractParentheticalNotes(raw) {
    const notes = [];
    const seen = new Set();
    let main = String(raw || "");
    let prev;
    do {
      prev = main;
      main = main.replace(/\(([^()]+)\)/g, (_, inner) => {
        const c = String(inner || "").replace(/\s+/g, " ").trim();
        if (c && c.length <= 36) {
          const k = c.toLowerCase();
          if (!seen.has(k)) {
            seen.add(k);
            notes.push(c);
          }
        }
        return " ";
      });
    } while (main !== prev);
    main = main
      .replace(/[()]/g, " ")
      .replace(/\s+/g, " ")
      .replace(/^[\s/;,:]+|[\s/;,:]+$/g, "")
      .trim();
    return { main, notes };
  }

  function cleanBriefGloss(rawText) {
    let s = String(rawText || "").trim();
    // Expand Wolff shorthand if any slipped through
    s = s
      .replace(/(^|[^\w])s\.o\.(?=$|[\s,.;:!?)])/g, "$1someone")
      .replace(/(^|[^\w])s\.t\.(?=$|[\s,.;:!?)])/g, "$1something")
      .replace(/(^|[^\w])k\.o\.(?=$|[\s,.;:!?)])/g, "$1kind of")
      .replace(/(^|[^\w])s\.w\.(?=$|[\s,.;:!?)])/g, "$1somewhere")
      .replace(/(^|[^\w])esp\.(?=$|[\s,.;:!?)])/g, "$1especially");

    // Extract parenthetical notes into pills
    const extracted = extractParentheticalNotes(s);
    let main = extracted.main.replace(/\.$/, "").trim();

    // Trim long secondary clauses after semicolon or colon if very verbose
    if (main.length > 68 && main.includes(";")) {
      main = main.split(";")[0].trim();
    }
    if (main.length > 74) {
      // Keep first two comma-separated gloss phrases
      const parts = main.split(/,\s*/);
      let acc = parts[0];
      if (parts[1] && (acc.length + parts[1].length) < 62) {
        acc += ", " + parts[1];
      }
      main = acc;
    }
    return { main: main.replace(/\.$/, "").trim(), notes: extracted.notes };
  }

  function simplifyConjRoleToPills(roleText, rawTok = "") {
    if (!roleText) return [];
    const lead = String(roleText).split(" — ")[0].trim();
    const m = lead.match(/^([^(]+)(?:\(([^)]+)\))?$/);
    if (!m) return [lead.toLowerCase()];
    const pills = [];
    const head = m[1].trim().toLowerCase();
    let paren = m[2] ? m[2].trim().toLowerCase() : "";
    const fk = foldWolff(rawTok);
    // Narrow tense/aspect pill to the exact tapped verb form!
    if (fk) {
      if (fk.startsWith("mu") && paren === "will / did") paren = "future";
      else if ((fk.startsWith("mi") || fk.startsWith("ni")) && paren === "will / did") paren = "past";
      else if (fk.startsWith("mag") && paren === "will / is doing") paren = "future / habitual";
      else if (fk.startsWith("nag") && paren === "will / is doing") paren = "ongoing / past";
      else if (fk.startsWith("maka") && paren === "can / happened to") paren = "can / ability";
      else if (fk.startsWith("naka") && paren === "can / happened to") paren = "managed / past";
      else if (fk.startsWith("gi") && paren.includes("/")) paren = "ongoing / past";
      else if ((fk.endsWith("un") || fk.endsWith("an")) && !fk.startsWith("gi") && !fk.startsWith("na") && paren.includes("/")) paren = "future";
      else if (fk.startsWith("ma") && !fk.startsWith("mag") && !fk.startsWith("mak") && paren.includes("/")) paren = "future / possible";
      else if (fk.startsWith("na") && !fk.startsWith("nag") && !fk.startsWith("nak") && paren.includes("/")) paren = "past / state";
    }
    if (head) pills.push(head);
    if (paren && paren.length <= 24) pills.push(paren);
    return pills;
  }

  function computeDiacriticBonus(rawTok, candWord) {
    if (!rawTok || !candWord) return 0;
    const rawLow = String(rawTok).toLowerCase().normalize("NFC");
    const candLow = String(candWord).toLowerCase().normalize("NFC");
    const rawHasDiac = stripDiacritics(rawLow) !== rawLow;
    if (!rawHasDiac) return 0;
    if (rawLow === candLow) return 26;
    const rawHasGrave = rawLow.normalize("NFD").includes("\u0300");
    const candHasGrave = candLow.normalize("NFD").includes("\u0300");
    if (rawHasGrave && candHasGrave) return 18;
    if (rawHasGrave && !candHasGrave) return -14;
    const rawHasAcute = rawLow.normalize("NFD").includes("\u0301");
    const candHasAcute = candLow.normalize("NFD").includes("\u0301");
    if (rawHasAcute && candHasAcute) return 8;
    return 0;
  }

  function inferSentencePosHint(rawTok, foldTok, wordIdx, wordTokens) {
    const prevFold = wordIdx > 0 ? foldWolff(wordTokens[wordIdx - 1]) : "";
    const nextFold = wordIdx < wordTokens.length - 1 ? foldWolff(wordTokens[wordIdx + 1]) : "";
    if (nextFold === "nga" || foldTok.endsWith("ng")) return "adjective";
    if (
      prevFold === "ang" || prevFold === "mga" || prevFold === "sa" || prevFold === "ug" ||
      prevFold === "si" || prevFold === "ni" || prevFold === "nga" || prevFold === "ka" ||
      prevFold === "kuy" || prevFold === "way" || prevFold === "walay" ||
      prevFold === "naay" || prevFold === "dunay" || prevFold === "may" ||
      (prevFold.length >= 4 && prevFold.endsWith("ng"))
    ) {
      return "noun";
    }
    if (prevFold === "mas" || prevFold === "labing" || nextFold === "kaayu") return "adjective";
    return null;
  }

  function scoreCandidate(cand, enStems, desiredPos, sentencePosHint, rawTok) {
    let score = cand.baseScore || 0;
    score += computeDiacriticBonus(rawTok, cand.matchForm || cand.word);
    const candStems = extractContentStems(cand.en);

    // Lexical overlap with the sentence's English translation
    let overlap = 0;
    for (const st of candStems) {
      if (enStems.has(st)) overlap++;
    }
    if (overlap > 0) {
      const precision = candStems.size > 0 ? overlap / candStems.size : 0;
      score += 32 + overlap * 14 + Math.round(precision * 22);
      // Bonus for compact, focused sense when it matches!
      if (cand.en.length <= 28) score += 6;
    }

    // POS alignment
    const cPos = cand.pos ? cand.pos.key : "other";
    if (desiredPos && cPos === desiredPos) score += 16;
    if (sentencePosHint && cPos === sentencePosHint) score += 12;

    // Penalize bare cross-reference glosses like "= kumári"
    if (/^=\s*/.test(cand.en)) score -= 18;
    // Penalize nominalized definitions when scoring a verb candidate
    if (cPos === "verb" && /^(manner of|something or someone|someone who|person who|place where|act of|one who|thing that)\b/i.test(cand.en)) {
      score -= 20;
    }
    // Slight preference for concise definitions over sprawling ones
    if (cand.en.length > 65) score -= 4;
    return score;
  }

  function collectCandidatesFromCard(card, extraPills, baseScore, isDerivedRoot) {
    const cands = [];
    const primaryPos = (card.posTags && card.posTags[0])
      ? mapPosCode(card.posTags[0].key || card.posTags[0].label)
      : POS_INFO.other;

    // Split multi-sense English definition (e.g. "walk / go away / depart") so we can pick ONLY the in-sentence sense!
    const rawSenses = String(card.enClean || "")
      .split(/\s*[;/]\s*/)
      .map((s) => s.trim())
      .filter(Boolean);

    const tlParts = String(card.tlClean || "")
      .split(/\s*[;/]\s*/)
      .map((s) => s.trim())
      .filter(Boolean);

    const cardNotes = Array.isArray(card.enNotes) ? card.enNotes.slice(0, 2) : [];

    if (rawSenses.length > 1) {
      rawSenses.forEach((sText, idx) => {
        const cleaned = cleanBriefGloss(sText);
        if (!cleaned.main) return;
        const pills = [...extraPills, ...cleaned.notes];
        if (idx === 0 && cardNotes.length) pills.push(...cardNotes);
        if (isDerivedRoot && card.word) pills.push(`root: ${card.word}`);
        cands.push({
          word: card.word,
          pos: primaryPos,
          en: cleaned.main,
          tl: tlParts[idx] || tlParts[0] || "",
          pills,
          baseScore: baseScore + (idx === 0 ? 3 : 0),
          dictWord: card.rootWord || card.word,
          cardRank: card.rank,
        });
      });
    } else if (rawSenses.length === 1) {
      const cleaned = cleanBriefGloss(rawSenses[0]);
      if (cleaned.main) {
        const pills = [...extraPills, ...cleaned.notes, ...cardNotes];
        if (isDerivedRoot && card.word) pills.push(`root: ${card.word}`);
        cands.push({
          word: card.word,
          pos: primaryPos,
          en: cleaned.main,
          tl: tlParts[0] || "",
          pills,
          baseScore: baseScore + 3,
          dictWord: card.rootWord || card.word,
          cardRank: card.rank,
        });
      }
    }
    return cands;
  }

  function collectCandidatesFromWolffEntry(entry, extraPills, baseScore, matchedSec, isDerivedRoot, rolePills) {
    const cands = [];
    if (!entry) return cands;
    const rootHw = cleanHeadword(entry.hw);
    const isVerbConj = Array.isArray(rolePills) && rolePills.length > 0;

    const sections = matchedSec ? [matchedSec] : (entry.sec || []).slice(0, 2);
    // When matching a verb conjugation, prefer verb POS groups if the entry has any!
    const hasAnyVerbGroup = isVerbConj && sections.some((sec) => (sec.g || []).some((g) => mapPosCode(g.p || entry.pos).key === "verb"));

    for (let si = 0; si < sections.length; si++) {
      const sec = sections[si];
      const hasNonVerbGroup = !isDerivedRoot && !isVerbConj && (sec.g || []).some((g) => {
        const k = mapPosCode(g.p || entry.pos).key;
        return k === "noun" || k === "adjective";
      });
      for (const grp of sec.g || []) {
        const posObj = mapPosCode(grp.p || entry.pos);
        if (hasAnyVerbGroup && posObj.key !== "verb") continue;
        const senses = (grp.s || []).slice(0, 6);
        for (let idx = 0; idx < senses.length; idx++) {
          const s = senses[idx];
          if (!s.t) continue;
          const cleaned = cleanBriefGloss(s.t);
          if (!cleaned.main || /^see\s+/i.test(cleaned.main)) continue;
          const pills = [...(rolePills || []), ...extraPills, ...cleaned.notes];
          if (isDerivedRoot && rootHw) pills.push(`root: ${rootHw}`);
          // Bare unaffixed root with both noun/adj and verb senses leans toward noun/adj unless affixed
          const barePosAdj = hasNonVerbGroup && posObj.key === "verb" ? -6 : 0;
          cands.push({
            word: matchedSec && matchedSec.h ? cleanHeadword(matchedSec.h) : rootHw,
            pos: posObj,
            en: cleaned.main,
            tl: "",
            pills,
            baseScore: baseScore + barePosAdj + (si === 0 && idx === 0 ? 4 : si === 0 ? 1 : -2),
            dictEntryId: entry.id,
            dictWord: rootHw,
          });
        }
      }
    }

    // Fallback to entry.gl if no sense text yielded candidates
    if (!cands.length && entry.gl && entry.gl.length) {
      const cleaned = cleanBriefGloss(entry.gl[0]);
      if (cleaned.main) {
        const pills = [...(rolePills || []), ...extraPills, ...cleaned.notes];
        if (isDerivedRoot && rootHw) pills.push(`root: ${rootHw}`);
        cands.push({
          word: rootHw,
          pos: mapPosCode(entry.pos),
          en: cleaned.main,
          tl: "",
          pills,
          baseScore,
          dictEntryId: entry.id,
          dictWord: rootHw,
        });
      }
    }
    return cands;
  }

  function dedupePills(pills) {
    const out = [];
    const seen = new Set();
    for (const p of pills || []) {
      const clean = String(p || "").trim();
      if (!clean) continue;
      const k = clean.toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(clean);
      if (out.length >= 4) break;
    }
    return out;
  }

  function resolveWordInSentence(rawTok, wordIdx, wordTokens, ctx) {
    const foldTok = foldWolff(rawTok);
    if (!foldTok) return null;

    // 0. Pure numbers
    if (/^\d+(?:[.,:]\d+)*$/.test(rawTok)) {
      return {
        word: rawTok,
        pos: POS_INFO.numeral,
        en: `number ${rawTok}`,
        tl: "",
        pills: ["numeral"],
      };
    }

    // 0b. Capitalized person's name immediately after personal marker (si / ni / kang / sina)
    const prevFoldEarly = wordIdx > 0 ? foldWolff(wordTokens[wordIdx - 1]) : "";
    if (/^[A-ZÁÍÚÀÌÙ]/.test(rawTok) && (prevFoldEarly === "si" || prevFoldEarly === "ni" || prevFoldEarly === "kang" || prevFoldEarly === "sina")) {
      return {
        word: rawTok,
        pos: POS_INFO.noun,
        en: "person’s name",
        tl: "",
        pills: ["proper noun"],
      };
    }

    const enStems = extractContentStems(ctx.en || "");
    const sentencePosHint = inferSentencePosHint(rawTok, foldTok, wordIdx, wordTokens);

    // 1. Exact Wolff Dictionary Example Sense Match (highest accuracy inside Dictionary examples!)
    if (ctx.wolffEntryId && ctx.wolffSenseText && window.SugboWolffDict && typeof window.SugboWolffDict.getEntryById === "function") {
      const wEntry = window.SugboWolffDict.getEntryById(ctx.wolffEntryId);
      if (wEntry) {
        const rootFold = foldWolff(cleanHeadword(wEntry.hw));
        const conjHit = window.SugboWolffDict.lookupWord ? window.SugboWolffDict.lookupWord(rawTok) : null;
        const isSameEntry =
          foldTok === rootFold ||
          (conjHit && conjHit.conj && conjHit.conj.entry && conjHit.conj.entry.id === wEntry.id) ||
          (conjHit && conjHit.derived && conjHit.derived.entry && conjHit.derived.entry.id === wEntry.id) ||
          (rootFold.length >= 3 && foldTok.includes(rootFold));

        if (isSameEntry) {
          const cleaned = cleanBriefGloss(ctx.wolffSenseText);
          if (cleaned.main) {
            const pills = [...cleaned.notes];
            let posObj = mapPosCode(ctx.wolffPos || wEntry.pos);
            if (conjHit && conjHit.conj && conjHit.conj.entry.id === wEntry.id) {
              posObj = POS_INFO.verb;
              const roleTxt = window.SugboWolffDict.getConjRole(conjHit.conj.roleId);
              pills.push(...simplifyConjRoleToPills(roleTxt, rawTok));
            } else {
              // Check morphological pills if affixed
              const hyps = generateStemHypotheses(foldTok);
              const matchH = hyps.find((h) => h.stem === rootFold && h.pills.length);
              if (matchH) {
                if (matchH.posHint) posObj = POS_INFO[matchH.posHint] || posObj;
                pills.push(...matchH.pills);
              }
            }
            const rootClean = cleanHeadword(wEntry.hw);
            if (foldWolff(rawTok) !== foldWolff(rootClean)) {
              pills.push(`root: ${rootClean}`);
            }
            return {
              word: rawTok,
              pos: posObj,
              en: cleaned.main,
              tl: "",
              pills: dedupePills(pills),
              dictEntryId: wEntry.id,
              dictWord: rootClean,
            };
          }
        }
      }
    }

    // 2. High-precision Context-Aware Function Words (markers, particles, pronouns, etc.)
    const fnHit = resolveFunctionWord(rawTok, foldTok, wordIdx, wordTokens, ctx);
    if (fnHit) {
      // Attach dict link if available
      if (window.SugboWolffDict && typeof window.SugboWolffDict.lookupWord === "function") {
        const wLook = window.SugboWolffDict.lookupWord(fnHit.word);
        if (wLook && wLook.heads && wLook.heads[0]) {
          fnHit.dictEntryId = wLook.heads[0].id;
          fnHit.dictWord = cleanHeadword(wLook.heads[0].hw);
        }
      }
      return fnHit;
    }

    // 3. Gather candidates from 5,000 Word Cards + Wolff Dictionary (exact, derived, conjugated, and morphologically analyzed!)
    const cards = ensureCardIndex();
    const wolffLookup = window.SugboWolffDict && typeof window.SugboWolffDict.lookupWord === "function"
      ? window.SugboWolffDict.lookupWord
      : null;
    const getConjRole = window.SugboWolffDict && typeof window.SugboWolffDict.getConjRole === "function"
      ? window.SugboWolffDict.getConjRole
      : () => "";

    const allCandidates = [];

    // 3a. Direct hit in 5,000 Word Cards
    const exactCards = cards.get(foldTok) || [];
    for (const c of exactCards) {
      allCandidates.push(...collectCandidatesFromCard(c, [], 22, false));
    }

    // 3b. Direct hit in Wolff Dictionary (heads, derived forms, AND precomputed verb conjugations!)
    if (wolffLookup) {
      const wHit = wolffLookup(rawTok);
      if (wHit) {
        for (const hEntry of wHit.heads || []) {
          allCandidates.push(...collectCandidatesFromWolffEntry(hEntry, [], 20, null, false, []));
        }
        if (wHit.derived) {
          allCandidates.push(
            ...collectCandidatesFromWolffEntry(
              wHit.derived.entry,
              [],
              21,
              wHit.derived.sec,
              true,
              []
            )
          );
        }
        const conjHits = Array.isArray(wHit.conjs) && wHit.conjs.length ? wHit.conjs : (wHit.conj ? [wHit.conj] : []);
        for (const ch of conjHits) {
          const rolePills = simplifyConjRoleToPills(getConjRole(ch.roleId), rawTok);
          const conjCands = collectCandidatesFromWolffEntry(
            ch.entry,
            [],
            24,
            ch.sec || null,
            true,
            rolePills
          );
          for (const cc of conjCands) {
            cc.pos = POS_INFO.verb;
            cc.matchForm = ch.form || rawTok;
            cc.word = rawTok;
          }
          allCandidates.push(...conjCands);
        }
      }
    }

    // 3c. Morphological affix hypotheses (strips -ng/-y/-g, prefixes, circumfixes, infixes, suffixes, reduplication)
    const hyps = generateStemHypotheses(foldTok);
    for (const h of hyps) {
      if (h.stem === foldTok && !h.pills.length) continue;

      // Check 5,000 Word Cards for the stripped root
      const rootCards = cards.get(h.stem) || [];
      for (const rc of rootCards) {
        const subCands = collectCandidatesFromCard(rc, h.pills, 16 - h.scorePenalty * 4, true);
        for (const sc of subCands) {
          if (h.posHint && POS_INFO[h.posHint]) sc.pos = POS_INFO[h.posHint];
          sc.matchForm = rc.word;
          sc.word = rawTok;
        }
        allCandidates.push(...subCands);
      }

      // Check Wolff Dictionary for the stripped root (including conjugated forms after stripping -ng/-y/-g!)
      if (wolffLookup) {
        const wRoot = wolffLookup(h.stem);
        if (wRoot) {
          for (const he of (wRoot.heads || []).slice(0, 3)) {
            const wCands = collectCandidatesFromWolffEntry(he, h.pills, 15 - h.scorePenalty * 4, null, true, []);
            for (const wc of wCands) {
              if (h.posHint && POS_INFO[h.posHint]) wc.pos = POS_INFO[h.posHint];
              wc.matchForm = cleanHeadword(he.hw);
              wc.word = rawTok;
            }
            allCandidates.push(...wCands);
          }
          const rootConjs = Array.isArray(wRoot.conjs) && wRoot.conjs.length ? wRoot.conjs : (wRoot.conj ? [wRoot.conj] : []);
          if (rootConjs.length && h.pills.some((p) => p.startsWith("+ "))) {
            for (const ch of rootConjs) {
              const rolePills = simplifyConjRoleToPills(getConjRole(ch.roleId), rawTok);
              const cCands = collectCandidatesFromWolffEntry(
                ch.entry,
                h.pills,
                19 - h.scorePenalty * 4,
                ch.sec || null,
                true,
                rolePills
              );
              for (const cc of cCands) {
                cc.pos = POS_INFO.verb;
                cc.matchForm = ch.form || rawTok;
                cc.word = rawTok;
              }
              allCandidates.push(...cCands);
            }
          }
        }
      }
    }

    // 4. Pick the SINGLE best context-matching candidate!
    if (allCandidates.length) {
      let best = null;
      let bestScore = -Infinity;
      for (const c of allCandidates) {
        const sc = scoreCandidate(c, enStems, null, sentencePosHint, rawTok);
        if (sc > bestScore) {
          bestScore = sc;
          best = c;
        }
      }
      if (best) {
        // If best came from Wolff and we have a 5,000-card entry with a Tagalog translation for the same root, enrich tl!
        if (!best.tl && best.dictWord) {
          const cardMatches = cards.get(foldWolff(best.dictWord)) || [];
          if (cardMatches[0] && cardMatches[0].tlClean) {
            best.tl = String(cardMatches[0].tlClean).split(/\s*[;/]\s*/)[0].trim();
          }
        }
        // Attach Wolff entry ID if missing
        if (!best.dictEntryId && wolffLookup && best.dictWord) {
          const wl = wolffLookup(best.dictWord);
          if (wl && wl.heads && wl.heads[0]) {
            best.dictEntryId = wl.heads[0].id;
            best.dictWord = cleanHeadword(wl.heads[0].hw);
          }
        }
        return {
          word: rawTok,
          pos: best.pos || POS_INFO.other,
          en: best.en,
          tl: best.tl || "",
          pills: dedupePills(best.pills),
          dictEntryId: best.dictEntryId || "",
          dictWord: best.dictWord || "",
        };
      }
    }

    // 5. Proper noun fallback (capitalized names/places)
    const prevFold = wordIdx > 0 ? foldWolff(wordTokens[wordIdx - 1]) : "";
    if (/^[A-ZÁÍÚÀÌÙ]/.test(rawTok) && (wordIdx > 0 || prevFold === "si" || prevFold === "ni" || prevFold === "kang")) {
      const isPerson = prevFold === "si" || prevFold === "ni" || prevFold === "kang" || prevFold === "sina";
      return {
        word: rawTok,
        pos: POS_INFO.noun,
        en: isPerson ? "person’s name" : "proper name / place",
        tl: "",
        pills: ["proper noun"],
      };
    }

    return {
      word: rawTok,
      pos: POS_INFO.other,
      en: "Tap Dictionary to explore related roots",
      tl: "",
      pills: [],
      dictWord: rawTok,
    };
  }

  // ---------------------------------------------------------------------------
  // 8. Clickable HTML Renderer for Cebuano Sample Sentences
  // ---------------------------------------------------------------------------
  // Renders a Cebuano sentence with every word wrapped in a tappable span,
  // preserving optional target-word highlighting or search-query highlighting.
  function renderClickableSentence(sentence, opts = {}) {
    const raw = String(sentence || "");
    if (!raw) return "";
    const {
      en = "",
      tl = "",
      targetWord = "",
      searchQuery = "",
      wolffEntryId = "",
      wolffSenseText = "",
      wolffPos = "",
      preserveBlank = false,
      blankHtml = "",
      inline = true,
    } = opts;

    // Handle fill-in-the-blank sentences containing "______"
    if (preserveBlank && raw.includes("______")) {
      const segments = raw.split("______");
      const renderedSegs = segments.map((seg) =>
        renderClickableSentence(seg, {
          ...opts,
          preserveBlank: false,
          inline: true,
        })
      );
      return renderedSegs.join(blankHtml);
    }

    const parts = tokenizeSentence(raw);
    const wordTokens = parts.filter((p) => p.isWord).map((p) => p.text);
    const targetFold = targetWord ? foldWolff(targetWord) : "";
    const queryFold = searchQuery ? foldWolff(searchQuery) : "";

    let wordCounter = 0;
    const inner = parts
      .map((p) => {
        if (!p.isWord) return escapeHtml(p.text);
        const idx = wordCounter++;
        const tokFold = foldWolff(p.text);
        let labelHtml = escapeHtml(p.text);

        if (targetFold && tokFold === targetFold) {
          labelHtml = `<mark class="word-hl">${labelHtml}</mark>`;
        } else if (queryFold && queryFold.length >= 2 && tokFold.includes(queryFold)) {
          labelHtml = `<mark class="wolff-match-mark">${labelHtml}</mark>`;
        }

        return `<span role="button" tabindex="0" class="ceb-word-tok" data-gw-idx="${idx}" data-gw-word="${escapeHtml(p.text)}">${labelHtml}</span>`;
      })
      .join("");

    const attrs = [
      `class="ceb-gloss-sent"`,
      `data-gs-words="${escapeHtml(JSON.stringify(wordTokens))}"`,
    ];
    if (en) attrs.push(`data-gs-en="${escapeHtml(en)}"`);
    if (tl) attrs.push(`data-gs-tl="${escapeHtml(tl)}"`);
    if (wolffEntryId) attrs.push(`data-gs-entry="${escapeHtml(wolffEntryId)}"`);
    if (wolffSenseText) attrs.push(`data-gs-sense="${escapeHtml(wolffSenseText)}"`);
    if (wolffPos) attrs.push(`data-gs-pos="${escapeHtml(wolffPos)}"`);

    const tag = inline ? "span" : "div";
    return `<${tag} ${attrs.join(" ")}>${inner}</${tag}>`;
  }

  // ---------------------------------------------------------------------------
  // 9. Floating Popover UI & Global Event Delegation
  // ---------------------------------------------------------------------------
  let popoverEl = null;
  let activeWordEl = null;
  let lastRequestId = 0;
  let popoverOpenedScrollY = 0;

  function ensurePopoverEl() {
    if (popoverEl && document.body.contains(popoverEl)) return popoverEl;
    popoverEl = document.createElement("div");
    popoverEl.id = "sugboWordGlossPopover";
    popoverEl.setAttribute("role", "dialog");
    popoverEl.setAttribute("aria-label", "Word definition");
    popoverEl.className = "sugbo-gloss-popover hidden";
    document.body.appendChild(popoverEl);

    popoverEl.addEventListener("click", (e) => {
      e.stopPropagation();
      const closeBtn = e.target.closest("[data-gloss-close]");
      if (closeBtn) {
        closePopover();
        return;
      }
      const dictBtn = e.target.closest("[data-gloss-open-dict]");
      if (dictBtn) {
        const entryId = dictBtn.dataset.glossEntryId || "";
        const word = dictBtn.dataset.glossOpenDict || "";
        closePopover();
        openInWolffDictionary(entryId, word);
      }
    });
    return popoverEl;
  }

  function openInWolffDictionary(entryId, word) {
    // Capture the user's exact return context BEFORE closing modals or switching tabs
    const navCtx = typeof window.__sugboCaptureNavContext === "function"
      ? window.__sugboCaptureNavContext()
      : null;
    // Close any open modals cleanly first
    ["cardModal", "grammarGuideModal", "culturalModal", "wolffGuideModal"].forEach((mid) => {
      const m = document.getElementById(mid);
      if (m && !m.classList.contains("hidden")) m.classList.add("hidden");
    });
    if (typeof window.__sugboSwitchTab === "function" && (!navCtx || navCtx.tab !== "lexicon")) {
      window.__sugboSwitchTab("lexicon", {
        fromDictRedirect: true,
        preserveSession: Boolean(navCtx && (navCtx.tab === "session" || navCtx.preservedGame)),
      });
    }
    if (window.SugboWolffDict && typeof window.SugboWolffDict.openEntryOrSearch === "function") {
      window.SugboWolffDict.openEntryOrSearch(entryId, word, navCtx);
    }
  }

  function closePopover() {
    if (activeWordEl) {
      activeWordEl.classList.remove("is-active-gloss");
      activeWordEl = null;
    }
    if (popoverEl) {
      popoverEl.classList.add("hidden");
    }
  }

  function positionPopover(anchorEl) {
    if (!popoverEl || !anchorEl) return;
    const rect = anchorEl.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const pad = 12;

    // Reveal invisibly first to measure natural size
    popoverEl.style.visibility = "hidden";
    popoverEl.classList.remove("hidden");
    const popRect = popoverEl.getBoundingClientRect();
    const popW = Math.min(popRect.width || 276, vw - pad * 2);
    const popH = popRect.height || 130;

    // Prefer above the tapped word if there's room; otherwise below
    const spaceAbove = rect.top - pad;
    const spaceBelow = vh - rect.bottom - pad;
    const placeAbove = spaceAbove >= popH + 10 || spaceAbove > spaceBelow;

    let top = placeAbove ? rect.top - popH - 10 : rect.bottom + 10;
    top = Math.max(pad, Math.min(vh - popH - pad, top));

    let left = rect.left + rect.width / 2 - popW / 2;
    left = Math.max(pad, Math.min(vw - popW - pad, left));

    popoverEl.style.top = `${Math.round(top)}px`;
    popoverEl.style.left = `${Math.round(left)}px`;
    popoverEl.dataset.placement = placeAbove ? "top" : "bottom";

    const arrowX = Math.max(18, Math.min(popW - 18, rect.left + rect.width / 2 - left));
    popoverEl.style.setProperty("--gloss-arrow-x", `${Math.round(arrowX)}px`);
    popoverEl.style.visibility = "visible";
  }

  function renderPopoverContent(info, loadingWolff) {
    const posKey = (info.pos && info.pos.key) || "other";
    const posLabel = (info.pos && info.pos.label) || "Word";
    const pillsHtml = info.pills && info.pills.length
      ? `<div class="def-pills mt-2">${info.pills
          .map((p) => {
            const tone = p.startsWith("root:") ? " def-pill-en" : "";
            return `<span class="def-pill def-pill-compact${tone}">${escapeHtml(p)}</span>`;
          })
          .join("")}</div>`
      : "";

    const tlHtml = info.tl
      ? `<div class="mt-1.5 flex items-baseline gap-1.5 text-xs leading-snug">
           <span class="text-[9.5px] font-extrabold uppercase tracking-wider trans-lang-tl shrink-0">TL</span>
           <span class="word-sub font-medium">${escapeHtml(info.tl)}</span>
         </div>`
      : "";

    const dictBtnHtml = (info.dictEntryId || info.dictWord)
      ? `<div class="mt-2.5 pt-2 border-t wolff-divider flex items-center justify-between gap-2">
           ${loadingWolff ? `<span class="text-[10px] word-sub">Checking Wolff…</span>` : `<span></span>`}
           <button type="button" data-gloss-open-dict="${escapeHtml(info.dictWord || info.word)}" data-gloss-entry-id="${escapeHtml(info.dictEntryId || "")}"
             class="wolff-inline-link text-[11px] font-extrabold hover:underline underline-offset-2 inline-flex items-center gap-1">
             <span>Dictionary</span><span aria-hidden="true">&rarr;</span>
           </button>
         </div>`
      : "";

    return `
      <div class="sugbo-gloss-arrow" aria-hidden="true"></div>
      <div class="flex items-start justify-between gap-2">
        <div class="min-w-0 flex items-center gap-2 flex-wrap">
          <span class="word-headword text-[15px] font-black leading-tight break-words">${escapeHtml(info.word)}</span>
          <span class="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider word-sub">
            <span class="pos-dot pos-dot-${escapeHtml(posKey)}" aria-hidden="true"></span>
            <span>${escapeHtml(posLabel)}</span>
          </span>
        </div>
        <button type="button" data-gloss-close="1" aria-label="Close definition" class="p-1 -mr-1 -mt-1 rounded-lg word-sub hover:text-slate-700 shrink-0">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" class="w-3.5 h-3.5" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
        </button>
      </div>
      <div class="mt-1.5 word-body text-[13.5px] font-semibold leading-snug break-words">${escapeHtml(info.en)}</div>
      ${tlHtml}
      ${pillsHtml}
      ${dictBtnHtml}
    `;
  }

  function openWordPopover(tokEl) {
    const sentEl = tokEl.closest(".ceb-gloss-sent");
    if (!sentEl) return;

    // Toggle off if tapping the same already-open word
    if (activeWordEl === tokEl && popoverEl && !popoverEl.classList.contains("hidden")) {
      closePopover();
      return;
    }

    if (activeWordEl) activeWordEl.classList.remove("is-active-gloss");
    activeWordEl = tokEl;
    activeWordEl.classList.add("is-active-gloss");
    popoverOpenedScrollY = window.scrollY || 0;

    if (window.SugboFX && typeof window.SugboFX.click === "function") {
      window.SugboFX.click();
    }

    let wordTokens = [];
    try {
      wordTokens = JSON.parse(sentEl.dataset.gsWords || "[]");
    } catch (_) {
      wordTokens = [];
    }
    const idx = Number(tokEl.dataset.gwIdx || 0);
    const rawTok = tokEl.dataset.gwWord || tokEl.textContent || "";
    const ctx = {
      en: sentEl.dataset.gsEn || "",
      tl: sentEl.dataset.gsTl || "",
      wolffEntryId: sentEl.dataset.gsEntry || "",
      wolffSenseText: sentEl.dataset.gsSense || "",
      wolffPos: sentEl.dataset.gsPos || "",
    };

    const reqId = ++lastRequestId;
    const wolffReady = Boolean(window.SugboWolffDict && typeof window.SugboWolffDict.isLoaded === "function" && window.SugboWolffDict.isLoaded());

    const el = ensurePopoverEl();
    const initialInfo = resolveWordInSentence(rawTok, idx, wordTokens, ctx);
    if (!initialInfo) return;

    el.innerHTML = renderPopoverContent(initialInfo, !wolffReady);
    positionPopover(tokEl);

    // If Wolff archive hasn't finished preloading yet, load it silently and refine immediately!
    if (!wolffReady && window.SugboWolffDict && typeof window.SugboWolffDict.ensureLoaded === "function") {
      window.SugboWolffDict.ensureLoaded()
        .then(() => {
          if (reqId !== lastRequestId || activeWordEl !== tokEl || !popoverEl || popoverEl.classList.contains("hidden")) return;
          const refined = resolveWordInSentence(rawTok, idx, wordTokens, ctx);
          if (refined) {
            popoverEl.innerHTML = renderPopoverContent(refined, false);
            positionPopover(tokEl);
          }
        })
        .catch(() => {});
    }
  }

  function wireGlobalListeners() {
    document.addEventListener("click", (e) => {
      const tokEl = e.target.closest(".ceb-word-tok");
      if (tokEl) {
        e.stopPropagation();
        openWordPopover(tokEl);
        return;
      }
      if (popoverEl && !popoverEl.classList.contains("hidden") && !e.target.closest("#sugboWordGlossPopover")) {
        closePopover();
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closePopover();
        return;
      }
      if ((e.key === "Enter" || e.key === " ") && document.activeElement && document.activeElement.classList.contains("ceb-word-tok")) {
        e.preventDefault();
        openWordPopover(document.activeElement);
      }
    });

    window.addEventListener("resize", () => {
      if (activeWordEl && popoverEl && !popoverEl.classList.contains("hidden")) {
        positionPopover(activeWordEl);
      }
    });

    // Close popover on scroll of main window or modal scroll containers
    window.addEventListener(
      "scroll",
      (e) => {
        if (!popoverEl || popoverEl.classList.contains("hidden")) return;
        const isDocScroll = e.target === document || e.target === window || e.target === document.documentElement || e.target === document.body;
        if (isDocScroll && Math.abs((window.scrollY || 0) - popoverOpenedScrollY) < 4) return;
        closePopover();
      },
      { passive: true, capture: true }
    );

    // Quietly preload Wolff dictionary on idle so word popovers have full 22,160-entry coverage immediately!
    const schedulePreload = () => {
      if (window.SugboWolffDict && typeof window.SugboWolffDict.ensureLoaded === "function") {
        window.SugboWolffDict.ensureLoaded().catch(() => {});
      }
    };
    if (typeof window.requestIdleCallback === "function") {
      window.requestIdleCallback(schedulePreload, { timeout: 2500 });
    } else {
      setTimeout(schedulePreload, 1600);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", wireGlobalListeners);
  } else {
    wireGlobalListeners();
  }

  window.SugboSentenceGloss = {
    renderClickableSentence,
    resolveWordInSentence,
    closePopover,
  };
})();
