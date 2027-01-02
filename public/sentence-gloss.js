/* ============================================================================
 * SugboLingo Contextual Cebuano Sentence Word-Gloss Popover Engine
 * - Makes every Cebuano word in sample sentences across the entire app
 *   clickable to inspect its brief, context-accurate definition, POS badge,
 *   accurate Tagalog gloss (when sense-matched), and descriptive pills.
 * - Resolves words using:
 *     1. Context-aware proper-noun recognizer & Philippine gazetteer
 *     2. Comprehensive Cebuano function words, particles, markers & contractions
 *     3. Host-sentence anchoring (Wolff dictionary sense & 5,000 word cards)
 *     4. Full John U. Wolff (1972) 22,160-entry dictionary + conjugation index
 *        with orthographic bridging & recursive cross-reference dereferencing
 *     5. Cebuano morphological analyzer (affixes, syncope, reduplication,
 *        demonstrative -a, enclitics -ng / -y / -g, and bilingual EN+TL scoring)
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
      .replace(/[₀₁₂₃₄₅₆₇₈₉†‡*]/g, "")
      .replace(/o/g, "u")
      .replace(/e/g, "i")
      .replace(/[^a-z0-9'-]/g, "")
      .trim();
  }

  function foldPlain(str) {
    return stripDiacritics(str)
      .toLowerCase()
      .replace(/[₀₁₂₃₄₅₆₇₈₉†‡*’'`]/g, "")
      .replace(/[^a-z0-9-]/g, "")
      .trim();
  }

  function isCapitalized(tok) {
    return /^[A-ZÁÉÍÓÚÀÈÌÒÙÑ]/.test(String(tok || ""));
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
      .replace(/[₀₁₂₃₄₅₆₇₈₉†‡*]/g, "")
      .replace(/\([^)]*\)/g, "")
      .trim();
  }

  // Preserves diacritics, internal hyphens (kan-un, bag-u, pag-anhi), and internal apostrophes
  const WORD_TOKEN_RE = /([\p{L}\p{M}]+(?:[-'’][\p{L}\p{M}]+)*|\d+(?:[.,:]\d+)*)/gu;

  // Grammar meta-labels that appear in grammar pattern comparison strings (not Cebuano words)
  const GRAMMAR_META_PREFIX_RE = /^(?:AF|BF|GF|LF|IF|OF|Non-AF|A|B|Q|L|L\d+|1st|2nd|3rd|4th|Formal|Spoken|Standard|Colloquial|Direct|Indirect|Correct|Wrong|Trap|Goal|Causative|Benefactive|Instrumental|Locative|Actor|Patient|Active|Passive):$/i;
  const GRAMMAR_META_TOKENS = new Set([
    "af", "bf", "gf", "lf", "if", "of", "non-af", "vs", "vs.", "goal", "correct", "wrong",
    "trap", "causative", "colloquial", "benefactive", "direct", "indirect", "formal", "spoken",
    "standard", "factual", "aptative",
  ]);
  const ORDINAL_SUFFIX_RE = /^(?:st|nd|rd|th)$/i;

  // Split sentence while optionally keeping parenthetical English grammar notes unclickable
  function tokenizeSentence(sentence, skipGrammarAnnotations = false) {
    const raw = String(sentence || "");
    const parts = [];

    const pushWordsFromChunk = (chunk) => {
      let last = 0;
      let m;
      WORD_TOKEN_RE.lastIndex = 0;
      while ((m = WORD_TOKEN_RE.exec(chunk)) !== null) {
        if (m.index > last) {
          parts.push({ isWord: false, text: chunk.slice(last, m.index) });
        }
        const tok = m[0];
        const prevChar = m.index > 0 ? chunk[m.index - 1] : "";
        const nextChar = chunk[m.index + tok.length] || "";
        const isOrdinalSuffix = skipGrammarAnnotations && /\d/.test(prevChar) && ORDINAL_SUFFIX_RE.test(tok);
        const isLessonCode = skipGrammarAnnotations && tok.toLowerCase() === "l" && /\d/.test(nextChar);
        const isMetaLabel =
          skipGrammarAnnotations &&
          (isOrdinalSuffix ||
            isLessonCode ||
            (nextChar === ":" && GRAMMAR_META_PREFIX_RE.test(tok + ":")) ||
            GRAMMAR_META_TOKENS.has(tok.toLowerCase()));
        parts.push({ isWord: !isMetaLabel, text: tok });
        last = m.index + tok.length;
      }
      if (last < chunk.length) {
        parts.push({ isWord: false, text: chunk.slice(last) });
      }
    };

    if (!skipGrammarAnnotations) {
      pushWordsFromChunk(raw);
      return parts;
    }

    // Separate parenthetical grammar annotations like "(Factual)", "(vocative — no [si])", "(man)"
    const parenRe = /\([^()]{1,80}\)/g;
    let lastIdx = 0;
    let pm;
    while ((pm = parenRe.exec(raw)) !== null) {
      if (pm.index > lastIdx) {
        pushWordsFromChunk(raw.slice(lastIdx, pm.index));
      }
      parts.push({ isWord: false, text: pm[0] });
      lastIdx = pm.index + pm[0].length;
    }
    if (lastIdx < raw.length) {
      pushWordsFromChunk(raw.slice(lastIdx));
    }
    return parts;
  }

  // ---------------------------------------------------------------------------
  // 2. Bilingual Stemmer (English + Tagalog) & Context Scoring Helpers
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

  const TL_STOP = new Set([
    "ang", "ng", "mga", "sa", "na", "at", "ay", "si", "ni", "kay", "ko", "mo",
    "ka", "siya", "sila", "kami", "tayo", "kayo", "niya", "nila", "namin", "natin",
    "ninyo", "ako", "ikaw", "ito", "iyan", "iyon", "hindi", "wala", "may", "mayroon",
    "ba", "pa", "rin", "din", "lang", "lamang", "naman", "nga", "pala", "po", "ho",
    "kung", "dahil", "kasi", "pero", "ngunit", "para", "upang", "habang", "kahit",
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
    forgot: "forget", forgotten: "forget", forgetting: "forget",
    understood: "understand", understanding: "understand",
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

  function extractTlStems(tlText) {
    const out = new Set();
    const toks = stripDiacritics(tlText).toLowerCase().match(/[a-z]+/g) || [];
    for (const t of toks) {
      if (t.length < 3 || TL_STOP.has(t)) continue;
      out.add(t);
      if (t.endsWith("ng") && t.length >= 5) out.add(t.slice(0, -2));
      if (t.endsWith("g") && t.length >= 5) out.add(t.slice(0, -1));
      // Strip common Tagalog verb prefixes to catch root matches
      const stripped = t.replace(/^(?:nag|mag|naka|maka|pina|pinag|pag|ni|na|ma|um|in)/, "");
      if (stripped.length >= 3) out.add(stripped);
    }
    return out;
  }

  // ---------------------------------------------------------------------------
  // 3. POS Metadata & Pill Helpers (matching SugboLingo word cards)
  // ---------------------------------------------------------------------------
  const POS_INFO = {
    noun: { key: "noun", label: "Noun" },
    proper: { key: "noun", label: "Proper Noun" },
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
    if (raw === "proper" || raw === "proper noun") return POS_INFO.proper;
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
  // 4. Proper Noun Gazetteer & Context Recognizer
  //    (All keys stored in folded ASCII to keep zero diacritic-bug footprints)
  // ---------------------------------------------------------------------------
  const PERSON_MARKERS = new Set([
    "si", "ni", "kang", "sina", "silas", "kila", "santa", "santu", "san",
    "dun", "dunya", "amuy", "birhin", "manung", "manang", "nung", "nang",
    "tiyu", "tiya", "iyu", "iya", "padri", "duktur", "duktura", "ginuung", "ginang",
    "g", "gng", "mr", "mrs", "ms", "al",
  ]);

  const PLACE_LEAD_WORDS = new Set([
    "busay", "isla", "siyudad", "syudad", "lungsud", "prubinsya", "prubinsiya",
    "baybayun", "bukid", "bungtud", "suba", "simbahan", "tulay", "pantalan",
    "parki", "plasa", "mirikadu", "kalye", "dalan", "distritu", "barangay",
    "munisipyu", "kagasangan", "tubud", "langub", "lawa", "dagat",
  ]);

  // Curated Proper Nouns (only triggered when capitalized or preceded by a marker)
  const PROPER_NOUN_GAZETTEER = {
    // Common Filipino / Cebuano personal names
    maria: { en: "Maria (personal name)", pills: ["person’s name"] },
    mariya: { en: "Maria / Mary (personal name)", pills: ["person’s name"] },
    juan: { en: "Juan (personal name)", pills: ["person’s name"] },
    huwan: { en: "Juan (personal name)", pills: ["person’s name"] },
    pedru: { en: "Pedro (personal name)", pills: ["person’s name"] },
    pidru: { en: "Pedro (personal name)", pills: ["person’s name"] },
    ana: { en: "Ana (personal name)", pills: ["person’s name"] },
    ilina: { en: "Elena (personal name)", pills: ["person’s name"] },
    husi: { en: "Jose (personal name)", pills: ["person’s name"] },
    jusi: { en: "Jose (personal name)", pills: ["person’s name"] },
    rusa: { en: "Rosa (personal name)", pills: ["person’s name"] },
    karlus: { en: "Carlos (personal name)", pills: ["person’s name"] },
    carlus: { en: "Carlos (personal name)", pills: ["person’s name"] },
    migil: { en: "Miguel (personal name)", pills: ["person’s name"] },
    miguil: { en: "Miguel (personal name)", pills: ["person’s name"] },
    litu: { en: "Lito (personal name)", pills: ["person’s name"] },
    marku: { en: "Marco (personal name)", pills: ["person’s name"] },
    marcu: { en: "Marco (personal name)", pills: ["person’s name"] },
    supiya: { en: "Sofia (personal name)", pills: ["person’s name"] },
    sufiya: { en: "Sofia (personal name)", pills: ["person’s name"] },
    luwis: { en: "Luis (personal name)", pills: ["person’s name"] },
    luis: { en: "Luis (personal name)", pills: ["person’s name"] },
    ramun: { en: "Ramon (personal name)", pills: ["person’s name"] },
    antunyu: { en: "Antonio (personal name)", pills: ["person’s name"] },
    antuniu: { en: "Antonio (personal name)", pills: ["person’s name"] },
    isabil: { en: "Isabel (personal name)", pills: ["person’s name"] },
    tirisa: { en: "Teresa (personal name)", pills: ["person’s name"] },
    lusiya: { en: "Lucia (personal name)", pills: ["person’s name"] },
    klara: { en: "Clara (personal name)", pills: ["person’s name"] },
    andris: { en: "Andres (personal name)", pills: ["person’s name"] },
    gabriil: { en: "Gabriel (personal name)", pills: ["person’s name"] },
    rapail: { en: "Rafael (personal name)", pills: ["person’s name"] },
    matiyu: { en: "Mateo (personal name)", pills: ["person’s name"] },
    tumas: { en: "Tomas (personal name)", pills: ["person’s name"] },
    pablu: { en: "Pablo (personal name)", pills: ["person’s name"] },
    diyigu: { en: "Diego (personal name)", pills: ["person’s name"] },
    hulyu: { en: "Julio (personal name)", pills: ["person’s name"] },
    maryu: { en: "Mario (personal name)", pills: ["person’s name"] },
    nina: { en: "Nena (personal name)", pills: ["person’s name"] },
    tirisita: { en: "Teresita (personal name)", pills: ["person’s name"] },
    pidung: { en: "Pedong (nickname for Pedro)", pills: ["person’s name"] },
    magnu: { en: "Magno (personal name)", pills: ["person’s name"] },
    militun: { en: "Meliton (personal name)", pills: ["person’s name"] },
    kristina: { en: "Cristina (personal / landmark name)", pills: ["proper name"] },
    cristina: { en: "Cristina (personal / landmark name)", pills: ["proper name"] },
    risal: { en: "Jose Rizal (Philippine national hero)", pills: ["historical figure"] },
    rizal: { en: "Jose Rizal (Philippine national hero)", pills: ["historical figure"] },
    lapulapu: { en: "Lapulapu (Mactan chieftain / Cebu city)", pills: ["historical / place"] },
    "lapu-lapu": { en: "Lapu-Lapu (Mactan chieftain / Cebu city)", pills: ["historical / place"] },
    daguhuy: { en: "Francisco Dagohoy (Boholano hero)", pills: ["historical figure"] },
    magillan: { en: "Ferdinand Magellan (explorer)", pills: ["historical figure"] },
    hisus: { en: "Jesus", pills: ["religious name"] },
    jisus: { en: "Jesus", pills: ["religious name"] },
    kristu: { en: "Christ", pills: ["religious name"] },
    cristu: { en: "Christ", pills: ["religious name"] },
    ninyu: { en: "Santo Nino (Child Jesus)", pills: ["religious title"] },
    // Philippine regions, islands, provinces, cities, towns & cultural landmarks
    pilipinas: { en: "the Philippines", tl: "Pilipinas", pills: ["country"] },
    manila: { en: "Manila (capital city of the Philippines)", tl: "Maynila", pills: ["Philippine city"] },
    maynila: { en: "Manila (capital city of the Philippines)", tl: "Maynila", pills: ["Philippine city"] },
    lusun: { en: "Luzon (northern Philippine island group)", tl: "Luzon", pills: ["island group"] },
    luzun: { en: "Luzon (northern Philippine island group)", tl: "Luzon", pills: ["island group"] },
    bisayas: { en: "Visayas (central Philippine island group)", tl: "Visayas", pills: ["island group"] },
    visayas: { en: "Visayas (central Philippine island group)", tl: "Visayas", pills: ["island group"] },
    "kabisay-an": { en: "the Visayas (central Philippine island region)", tl: "Kabisayaan", pills: ["Philippine region"] },
    kabisayan: { en: "the Visayas (central Philippine island region)", tl: "Kabisayaan", pills: ["Philippine region"] },
    mindanaw: { en: "Mindanao (southern Philippine island group)", tl: "Mindanao", pills: ["island group"] },
    mindanau: { en: "Mindanao (southern Philippine island group)", tl: "Mindanao", pills: ["island group"] },
    iurupa: { en: "Europe", tl: "Europa", pills: ["continent"] },
    eurupa: { en: "Europe", tl: "Europa", pills: ["continent"] },
    amirika: { en: "America / United States", tl: "Amerika", pills: ["country / continent"] },
    ispanya: { en: "Spain", tl: "Espanya", pills: ["country"] },
    murus: { en: "Moro (Muslim peoples of the southern Philippines)", tl: "Moro", pills: ["people"] },
    manubu: { en: "Manobo (indigenous people of Mindanao)", tl: "Manobo", pills: ["indigenous people"] },
    ata: { en: "Ata (indigenous Manobo people of Mindanao)", tl: "Ata", pills: ["indigenous people"] },
    bitkung: { en: "Viet Cong (historical Vietnamese guerrilla force)", pills: ["historical name"] },
    magiliw: { en: "Magiliw (in Bayang Magiliw, Philippine national anthem)", tl: "Magiliw", pills: ["proper title"] },
    bayang: { en: "Bayang (in Bayang Magiliw, Philippine national anthem)", tl: "Bayang", pills: ["proper title"] },
    upun: { en: "Opon (historic name of Lapu-Lapu City, Mactan)", pills: ["Cebu place"] },
    lutupan: { en: "Lutopan (barangay and mining area in Toledo, Cebu)", pills: ["Cebu place"] },
    hibukhibuk: { en: "Mount Hibok-Hibok (volcano on Camiguin Island)", pills: ["Mindanao landmark"] },
    ininsik: { en: "Chinese language", tl: "Intsik", pills: ["language"] },
    nasyunalista: { en: "Nacionalista (Philippine political party)", tl: "Nasyonalista", pills: ["political party"] },
    kamay: { en: "Camay (soap brand)", pills: ["brand name"] },
    dumingguha: { en: "this Sunday", tl: "Linggong ito", pills: ["Duminggu + -ha", "day of week"] },
    abrila: { en: "this April", tl: "Abril na ito", pills: ["Abril + -a", "month"] },
    sibu: { en: "Cebu (province and city in Central Visayas)", tl: "Cebu", pills: ["place in Visayas"] },
    cibu: { en: "Cebu (province and city in Central Visayas)", tl: "Cebu", pills: ["place in Visayas"] },
    sugbu: { en: "Cebu (native Cebuano name for Cebu)", tl: "Cebu", pills: ["place in Visayas"] },
    buhul: { en: "Bohol (island province in Central Visayas)", tl: "Bohol", pills: ["island province"] },
    layti: { en: "Leyte (island province in Eastern Visayas)", tl: "Leyte", pills: ["island province"] },
    liyti: { en: "Leyte (island province in Eastern Visayas)", tl: "Leyte", pills: ["island province"] },
    nigrus: { en: "Negros (island in the Visayas)", tl: "Negros", pills: ["island"] },
    samar: { en: "Samar (island in Eastern Visayas)", tl: "Samar", pills: ["island"] },
    panay: { en: "Panay (island in Western Visayas)", tl: "Panay", pills: ["island"] },
    sikihur: { en: "Siquijor (island province in Central Visayas)", tl: "Siquijor", pills: ["island province"] },
    siquijur: { en: "Siquijor (island province in Central Visayas)", tl: "Siquijor", pills: ["island province"] },
    biliran: { en: "Biliran (island province in Eastern Visayas)", pills: ["island province"] },
    kamigin: { en: "Camiguin (volcanic island province in Mindanao)", pills: ["island province"] },
    camiguin: { en: "Camiguin (volcanic island province in Mindanao)", pills: ["island province"] },
    maktan: { en: "Mactan (island in Cebu)", pills: ["Cebu island"] },
    mactan: { en: "Mactan (island in Cebu)", pills: ["Cebu island"] },
    mandawi: { en: "Mandaue (city in Metro Cebu)", pills: ["Cebu city"] },
    mandaui: { en: "Mandaue (city in Metro Cebu)", pills: ["Cebu city"] },
    talisay: { en: "Talisay (city in Cebu / Negros)", pills: ["Philippine city"] },
    karkar: { en: "Carcar (heritage city in southern Cebu)", pills: ["Cebu city"] },
    carcar: { en: "Carcar (heritage city in southern Cebu)", pills: ["Cebu city"] },
    argaw: { en: "Argao (heritage town in southern Cebu)", pills: ["Cebu town"] },
    argau: { en: "Argao (heritage town in southern Cebu)", pills: ["Cebu town"] },
    dalagiti: { en: "Dalaguete (mountain town in southern Cebu)", pills: ["Cebu town"] },
    dalaguiti: { en: "Dalaguete (mountain town in southern Cebu)", pills: ["Cebu town"] },
    uslub: { en: "Oslob (coastal town in southern Cebu)", pills: ["Cebu town"] },
    mualbual: { en: "Moalboal (coastal town in southwestern Cebu)", pills: ["Cebu town"] },
    badian: { en: "Badian (town in southwestern Cebu)", pills: ["Cebu town"] },
    kawasan: { en: "Kawasan Falls (famous waterfall in Badian, Cebu)", pills: ["Cebu landmark"] },
    bantayan: { en: "Bantayan Island (northern Cebu)", pills: ["Cebu island"] },
    malapaskwa: { en: "Malapascua Island (northern Cebu)", pills: ["Cebu island"] },
    malapascua: { en: "Malapascua Island (northern Cebu)", pills: ["Cebu island"] },
    kamutis: { en: "Camotes Islands (eastern Cebu)", pills: ["Cebu islands"] },
    camutis: { en: "Camotes Islands (eastern Cebu)", pills: ["Cebu islands"] },
    alkuy: { en: "Alcoy (coastal town in southern Cebu)", pills: ["Cebu town"] },
    alcuy: { en: "Alcoy (coastal town in southern Cebu)", pills: ["Cebu town"] },
    sugud: { en: "Sogod (town in Cebu / Southern Leyte)", pills: ["Visayan town"] },
    tabugun: { en: "Tabogon (town in northern Cebu)", pills: ["Cebu town"] },
    danaw: { en: "Danao (city in northern Cebu)", pills: ["Cebu city"] },
    danau: { en: "Danao (city in northern Cebu)", pills: ["Cebu city"] },
    tulidu: { en: "Toledo (city in western Cebu)", pills: ["Cebu city"] },
    balamban: { en: "Balamban (town in western Cebu)", pills: ["Cebu town"] },
    tuburan: { en: "Tuburan (town in northwestern Cebu)", pills: ["Cebu town"] },
    daanbantayan: { en: "Daanbantayan (town in northern Cebu)", pills: ["Cebu town"] },
    karbun: { en: "Carbon Market (historic public market in Cebu City)", pills: ["Cebu landmark"] },
    carbun: { en: "Carbon Market (historic public market in Cebu City)", pills: ["Cebu landmark"] },
    kulun: { en: "Colon Street (historic street in Cebu City)", pills: ["Cebu landmark"] },
    culun: { en: "Colon Street (historic street in Cebu City)", pills: ["Cebu landmark"] },
    tagbilaran: { en: "Tagbilaran (capital city of Bohol)", pills: ["Bohol city"] },
    panglaw: { en: "Panglao (island and beach town in Bohol)", pills: ["Bohol island"] },
    panglau: { en: "Panglao (island and beach town in Bohol)", pills: ["Bohol island"] },
    lubuk: { en: "Loboc (river town in Bohol)", pills: ["Bohol town"] },
    baklayun: { en: "Baclayon (historic town in Bohol)", pills: ["Bohol town"] },
    baclayun: { en: "Baclayon (historic town in Bohol)", pills: ["Bohol town"] },
    talibun: { en: "Talibon (coastal town in northern Bohol)", pills: ["Bohol town"] },
    sagbayan: { en: "Sagbayan (town in Bohol)", pills: ["Bohol town"] },
    anda: { en: "Anda (beach town in eastern Bohol)", pills: ["Bohol town"] },
    luun: { en: "Loon (coastal town in western Bohol)", pills: ["Bohol town"] },
    tubigun: { en: "Tubigon (port town in Bohol)", pills: ["Bohol town"] },
    ubay: { en: "Ubay (town in northeastern Bohol)", pills: ["Bohol town"] },
    hagna: { en: "Jagna (port town in southern Bohol)", pills: ["Bohol town"] },
    jagna: { en: "Jagna (port town in southern Bohol)", pills: ["Bohol town"] },
    dauis: { en: "Dauis (town on Panglao Island, Bohol)", pills: ["Bohol town"] },
    karmn: { en: "Carmen (town in Bohol, home of the Chocolate Hills)", pills: ["Bohol town"] },
    takluban: { en: "Tacloban (capital city of Leyte)", pills: ["Leyte city"] },
    tacluban: { en: "Tacloban (capital city of Leyte)", pills: ["Leyte city"] },
    urmuk: { en: "Ormoc (city in western Leyte)", pills: ["Leyte city"] },
    urmuc: { en: "Ormoc (city in western Leyte)", pills: ["Leyte city"] },
    maasin: { en: "Maasin (capital city of Southern Leyte)", pills: ["Southern Leyte city"] },
    baybay: { en: "Baybay (coastal city in western Leyte)", pills: ["Leyte city"] },
    palu: { en: "Palo (historic town in Leyte)", pills: ["Leyte town"] },
    hilungus: { en: "Hilongos (town in southwestern Leyte)", pills: ["Leyte town"] },
    limasawa: { en: "Limasawa (historic island in Southern Leyte)", pills: ["Leyte island"] },
    nabal: { en: "Naval (capital town of Biliran)", pills: ["Biliran town"] },
    naval: { en: "Naval (capital town of Biliran)", pills: ["Biliran town"] },
    kalbayug: { en: "Calbayog (city in Samar)", pills: ["Samar city"] },
    calbayug: { en: "Calbayog (city in Samar)", pills: ["Samar city"] },
    katbalugan: { en: "Catbalogan (capital city of Samar)", pills: ["Samar city"] },
    catbalugan: { en: "Catbalogan (capital city of Samar)", pills: ["Samar city"] },
    dumagiti: { en: "Dumaguete (capital city of Negros Oriental)", pills: ["Negros city"] },
    dumaguiti: { en: "Dumaguete (capital city of Negros Oriental)", pills: ["Negros city"] },
    bakulud: { en: "Bacolod (capital city of Negros Occidental)", pills: ["Negros city"] },
    baculud: { en: "Bacolod (capital city of Negros Occidental)", pills: ["Negros city"] },
    silay: { en: "Silay (heritage city in Negros Occidental)", pills: ["Negros city"] },
    bais: { en: "Bais (coastal city in Negros Oriental)", pills: ["Negros city"] },
    mambukal: { en: "Mambukal (mountain hot-spring resort in Negros Occidental)", pills: ["Negros landmark"] },
    "mag-asu": { en: "Mag-Aso Falls (waterfall in Kabankalan, Negros Occidental)", pills: ["Negros landmark"] },
    kanlaun: { en: "Canlaon / Mount Kanlaon (volcano and city in Negros)", pills: ["Negros landmark"] },
    canlaun: { en: "Canlaon / Mount Kanlaon (volcano and city in Negros)", pills: ["Negros landmark"] },
    kabankalan: { en: "Kabankalan (city in Negros Occidental)", pills: ["Negros city"] },
    sipalay: { en: "Sipalay (coastal city in Negros Occidental)", pills: ["Negros city"] },
    dauin: { en: "Dauin (diving town in Negros Oriental)", pills: ["Negros town"] },
    tanjay: { en: "Tanjay (city in Negros Oriental)", pills: ["Negros city"] },
    lazi: { en: "Lazi (historic town in Siquijor)", pills: ["Siquijor town"] },
    valincia: { en: "Valencia (mountain town in Negros Oriental)", pills: ["Negros town"] },
    dabaw: { en: "Davao (major city and region in Mindanao)", pills: ["Mindanao city"] },
    davau: { en: "Davao (major city and region in Mindanao)", pills: ["Mindanao city"] },
    kagayan: { en: "Cagayan de Oro (city in Northern Mindanao)", pills: ["Mindanao city"] },
    cagayan: { en: "Cagayan de Oro (city in Northern Mindanao)", pills: ["Mindanao city"] },
    iligan: { en: "Iligan (city of waterfalls in Northern Mindanao)", pills: ["Mindanao city"] },
    butuan: { en: "Butuan (historic city in Caraga, Mindanao)", pills: ["Mindanao city"] },
    surigaw: { en: "Surigao (province and city in northeastern Mindanao)", pills: ["Mindanao place"] },
    surigau: { en: "Surigao (province and city in northeastern Mindanao)", pills: ["Mindanao place"] },
    siargaw: { en: "Siargao (surfing island in Surigao del Norte)", pills: ["Mindanao island"] },
    siargau: { en: "Siargao (surfing island in Surigao del Norte)", pills: ["Mindanao island"] },
    zambuangga: { en: "Zamboanga (peninsula and city in western Mindanao)", pills: ["Mindanao place"] },
    zambuanga: { en: "Zamboanga (peninsula and city in western Mindanao)", pills: ["Mindanao place"] },
    dipulug: { en: "Dipolog (city in Zamboanga del Norte)", pills: ["Mindanao city"] },
    dapitan: { en: "Dapitan (historic shrine city in Zamboanga del Norte)", pills: ["Mindanao city"] },
    pagadian: { en: "Pagadian (city in Zamboanga del Sur)", pills: ["Mindanao city"] },
    uzamis: { en: "Ozamiz (city in Misamis Occidental)", pills: ["Mindanao city"] },
    bukidnun: { en: "Bukidnon (highland province in Northern Mindanao)", pills: ["Mindanao province"] },
    malaybalay: { en: "Malaybalay (capital city of Bukidnon)", pills: ["Mindanao city"] },
    kutabatu: { en: "Cotabato (city and province in Mindanao)", pills: ["Mindanao place"] },
    cutabatu: { en: "Cotabato (city and province in Mindanao)", pills: ["Mindanao place"] },
    marawi: { en: "Marawi (city in Lanao del Sur)", pills: ["Mindanao city"] },
    tandag: { en: "Tandag (capital city of Surigao del Sur)", pills: ["Mindanao city"] },
    bislig: { en: "Bislig (city in Surigao del Sur)", pills: ["Mindanao city"] },
    mati: { en: "Mati (capital city of Davao Oriental)", pills: ["Mindanao city"] },
    tagum: { en: "Tagum (capital city of Davao del Norte)", pills: ["Mindanao city"] },
    digus: { en: "Digos (capital city of Davao del Sur)", pills: ["Mindanao city"] },
    kidapawan: { en: "Kidapawan (capital city of Cotabato)", pills: ["Mindanao city"] },
    iluilu: { en: "Iloilo (province and city in Western Visayas)", pills: ["Philippine city"] },
    burakay: { en: "Boracay (island in Aklan)", pills: ["Philippine island"] },
    buracay: { en: "Boracay (island in Aklan)", pills: ["Philippine island"] },
    palawan: { en: "Palawan (island province in the Philippines)", pills: ["island province"] },
    baguiu: { en: "Baguio (mountain city in northern Luzon)", pills: ["Philippine city"] },
    // Festivals, institutions & brands
    sinulug: { en: "Sinulog (grand annual Cebu festival honoring Santo Nino)", pills: ["Cebu festival"] },
    sandugu: { en: "Sandugo (Bohol blood-compact festival)", pills: ["Bohol festival"] },
    pintadus: { en: "Pintados (Leyte cultural festival)", pills: ["Leyte festival"] },
    maskara: { en: "MassKara (Bacolod festival of smiles)", pills: ["Negros festival"] },
    masskara: { en: "MassKara (Bacolod festival of smiles)", pills: ["Negros festival"] },
    kadayawan: { en: "Kadayawan (Davao harvest festival)", pills: ["Mindanao festival"] },
    buglasan: { en: "Buglasan (Negros Oriental festival of festivals)", pills: ["Negros festival"] },
    tanduay: { en: "Tanduay (Philippine rum brand)", pills: ["brand name"] },
    jullibii: { en: "Jollibee (Philippine fast-food chain)", pills: ["brand name"] },
    // Languages & peoples (when capitalized in noun position)
    binisaya: { en: "Visayan / Cebuano language", tl: "Bisaya", pills: ["language"] },
    bisaya: { en: "Visayan / Cebuano (language or person)", tl: "Bisaya", pills: ["language / people"] },
    ininglis: { en: "English language", tl: "Ingles", pills: ["language"] },
    inglis: { en: "English language", tl: "Ingles", pills: ["language"] },
    tinagalug: { en: "Tagalog language", tl: "Tagalog", pills: ["language"] },
    tagalug: { en: "Tagalog language", tl: "Tagalog", pills: ["language"] },
    sinugbuanun: { en: "Cebuano language", tl: "Cebuano", pills: ["language"] },
    sugbuanun: { en: "Cebuano (person or language of Cebu)", tl: "Cebuano", pills: ["people / language"] },
    sibuanu: { en: "Cebuano (language or person)", tl: "Cebuano", pills: ["language / people"] },
    cibuanu: { en: "Cebuano (language or person)", tl: "Cebuano", pills: ["language / people"] },
    kinatsila: { en: "Spanish language", tl: "Kastila", pills: ["language"] },
    katsila: { en: "Spanish / Spaniard", tl: "Kastila", pills: ["people / language"] },
    "bul-anun": { en: "Boholano (person from Bohol)", tl: "Boholano", pills: ["demonym"] },
    buhulanu: { en: "Boholano (person from Bohol)", tl: "Boholano", pills: ["demonym"] },
    pilipinu: { en: "Filipino (person or language)", tl: "Pilipino", pills: ["nationality"] },
    filipinu: { en: "Filipino (person or language)", tl: "Filipino", pills: ["nationality"] },
    amirikanu: { en: "American", tl: "Amerikano", pills: ["nationality"] },
    hapun: { en: "Japanese (when capitalized as nationality)", tl: "Hapon", pills: ["nationality"] },
    intsik: { en: "Chinese", tl: "Intsik", pills: ["nationality"] },
    // Months & Days (often capitalized in Cebuano)
    iniru: { en: "January", tl: "Enero", pills: ["month"] },
    pibriru: { en: "February", tl: "Pebrero", pills: ["month"] },
    fibriru: { en: "February", tl: "Pebrero", pills: ["month"] },
    marsu: { en: "March", tl: "Marso", pills: ["month"] },
    abril: { en: "April", tl: "Abril", pills: ["month"] },
    mayu: { en: "May", tl: "Mayo", pills: ["month"] },
    hunyu: { en: "June", tl: "Hunyo", pills: ["month"] },
    hulyu_m: { en: "July", tl: "Hulyo", pills: ["month"] },
    agustu: { en: "August", tl: "Agosto", pills: ["month"] },
    siptiyimbri: { en: "September", tl: "Setyembre", pills: ["month"] },
    sityimbri: { en: "September", tl: "Setyembre", pills: ["month"] },
    uktubri: { en: "October", tl: "Oktubre", pills: ["month"] },
    nubyimbri: { en: "November", tl: "Nobyembre", pills: ["month"] },
    disyimbri: { en: "December", tl: "Disyembre", pills: ["month"] },
    lunis: { en: "Monday", tl: "Lunes", pills: ["day of week"] },
    martis: { en: "Tuesday", tl: "Martes", pills: ["day of week"] },
    miyirkulis: { en: "Wednesday", tl: "Miyerkules", pills: ["day of week"] },
    myirkulis: { en: "Wednesday", tl: "Miyerkules", pills: ["day of week"] },
    huwibis: { en: "Thursday", tl: "Huwebes", pills: ["day of week"] },
    byirnis: { en: "Friday", tl: "Biyernes", pills: ["day of week"] },
    biyirnis: { en: "Friday", tl: "Biyernes", pills: ["day of week"] },
    sabadu: { en: "Saturday", tl: "Sabado", pills: ["day of week"] },
    duminggu: { en: "Sunday", tl: "Linggo", pills: ["day of week"] },
  };

  // Words that can also be ordinary capitalized sentence-initial Cebuano words
  const AMBIGUOUS_WHEN_INITIAL = new Set([
    "ana", "ata", "hapun", "palu", "anda", "baybay", "bantayan", "sugud", "mayu", "abril", "nina", "mati",
  ]);

  function resolveProperNoun(rawTok, foldTok, wordIdx, wordTokens, ctx) {
    const cap = isCapitalized(rawTok);
    const prevRaw = wordIdx > 0 ? wordTokens[wordIdx - 1] : "";
    const nextRaw = wordIdx < wordTokens.length - 1 ? wordTokens[wordIdx + 1] : "";
    const prevFold = foldWolff(prevRaw);
    const nextFold = foldWolff(nextRaw);
    const enLower = String(ctx.en || "").toLowerCase();
    const rawCleanLow = stripDiacritics(rawTok).toLowerCase();
    const sentStarts = ctx && Array.isArray(ctx.sentStarts) ? ctx.sentStarts : null;
    const isSentStart = wordIdx === 0 || (sentStarts && sentStarts.includes(wordIdx));

    // 0a. Dynamic character names detected in the active book (e.g. Betty, Momay, Katkat, Koko, Pila, Pito, Oli, Luna, Maya)
    if (ctx && Array.isArray(ctx.chars) && ctx.chars.length && (cap || PERSON_MARKERS.has(prevFold))) {
      if (ctx.chars.includes(rawCleanLow)) {
        const hasAccent = /[\u0300\u0301]/.test(String(rawTok || "").normalize("NFD"));
        if (!hasAccent) {
          return {
            word: rawTok,
            pos: POS_INFO.proper,
            en: `${rawTok} (character’s name)`,
            tl: "",
            pills: ["character’s name"],
          };
        }
      }
    }

    // 0. Origin prefix "taga-<Place>" (e.g. "taga-Davao", "taga-Sugbo", "taga-Manila")
    if (foldTok.startsWith("taga-") && foldTok.length > 6) {
      const placeFold = foldTok.slice(5);
      const placeGaz = PROPER_NOUN_GAZETTEER[placeFold];
      const rawPlace = String(rawTok).split("-").slice(1).join("-");
      if (placeGaz) {
        return {
          word: rawTok,
          pos: POS_INFO.adjective,
          en: `from ${rawPlace || placeGaz.en.split(" (")[0]} / native of ${rawPlace || placeGaz.en.split(" (")[0]}`,
          tl: `taga-${rawPlace || placeGaz.tl || ""}`.replace(/-$/, ""),
          pills: ["taga- + place"],
        };
      }
      if (rawPlace && isCapitalized(rawPlace)) {
        return {
          word: rawTok,
          pos: POS_INFO.adjective,
          en: `from ${rawPlace} / native of ${rawPlace}`,
          tl: `taga-${rawPlace}`,
          pills: ["taga- + place"],
        };
      }
    }

    // 1. Capitalized token immediately after a personal marker (si / ni / kang / sina / silas / Don / Santa / Manang...)
    if (cap && !isSentStart && PERSON_MARKERS.has(prevFold)) {
      const gaz = PROPER_NOUN_GAZETTEER[foldTok];
      if (gaz) {
        return {
          word: rawTok,
          pos: POS_INFO.proper,
          en: gaz.en,
          tl: gaz.tl || "",
          pills: [...gaz.pills],
        };
      }
      // Kinship/title tokens after si/ni like "Si Manang Maria", "ni Lólo", "si Lóla"
      if (foldTok === "manang" || foldTok === "nang") {
        return { word: rawTok, pos: POS_INFO.noun, en: "older sister / respectful title for a woman", tl: "Ate / Aling", pills: ["title"] };
      }
      if (foldTok === "manung" || foldTok === "nung" || foldTok === "manuy" || foldTok === "nuy") {
        return { word: rawTok, pos: POS_INFO.noun, en: "older brother / respectful title for a man", tl: "Kuya / Mang", pills: ["title"] };
      }
      if (foldTok === "tatay" || foldTok === "papa") {
        return { word: rawTok, pos: POS_INFO.noun, en: "father / dad", tl: "Tatay", pills: ["kinship"] };
      }
      if (foldTok === "nanay" || foldTok === "mama" || foldTok === "ina" || foldTok === "inahan") {
        return { word: rawTok, pos: POS_INFO.noun, en: "mother / mom", tl: "Nanay", pills: ["kinship"] };
      }
      if (foldTok === "lulu" || rawCleanLow === "lolo") {
        return { word: rawTok, pos: POS_INFO.noun, en: "grandfather / grandpa", tl: "lolo", pills: ["kinship"] };
      }
      if (foldTok === "lula" || rawCleanLow === "lola") {
        return { word: rawTok, pos: POS_INFO.noun, en: "grandmother / grandma", tl: "lola", pills: ["kinship"] };
      }
      if (foldTok === "tiyu") {
        return { word: rawTok, pos: POS_INFO.noun, en: "uncle", tl: "tiyo", pills: ["kinship"] };
      }
      if (foldTok === "tiya") {
        return { word: rawTok, pos: POS_INFO.noun, en: "aunt", tl: "tiya", pills: ["kinship"] };
      }
      if (foldTok === "dudung") {
        return { word: rawTok, pos: POS_INFO.noun, en: "young boy / son (affectionate term of address)", tl: "Totoy", pills: ["term of address"] };
      }
      if (foldTok === "inday") {
        return { word: rawTok, pos: POS_INFO.noun, en: "young girl / daughter (affectionate term of address)", tl: "Nene", pills: ["term of address"] };
      }
      if (foldTok === "amigu" || foldTok === "migu") {
        return { word: rawTok, pos: POS_INFO.noun, en: "friend / pal", tl: "kaibigan", pills: ["noun"] };
      }
      if (foldTok === "sir") {
        return { word: rawTok, pos: POS_INFO.noun, en: "Sir (respectful title for a teacher or man)", tl: "Sir / Ginoo", pills: ["title"] };
      }
      // Personified animal storybook characters (e.g. "Si Manok", "Si Báboy", "Si Ilagà", "Si Bakì", "Si Kakà")
      if (/^(manuk|babuy|ilaga|kunihu|kaba-kaba|labud|kaka|iru|iring|baki|langgam|isda|bau|kabaw|kalabaw|baka|kanding|unggu?y|halas|tuku|tiki|hulmigas|ulmigas|alibangbang|buyug|lamuk|langaw|patu|itik|kabayu|karniru|liun|tigri|ilipanti|usu|lubu|uwak|agila|banug|salampati|uk-uk)$/.test(foldTok)) {
        return null; // Let Wolff / cards resolve the real animal noun!
      }
      const isPlaceTitle = prevFold === "santa" || prevFold === "santu" || prevFold === "san";
      return {
        word: rawTok,
        pos: POS_INFO.proper,
        en: isPlaceTitle ? `${rawTok} (saint / place name)` : `${rawTok} (person’s name)`,
        tl: "",
        pills: [isPlaceTitle ? "saint / place" : "person’s name"],
      };
    }

    // 1b. Surname / second token of a multi-word proper name (NEVER across sentence boundaries, on verb/noun-affixed words, or on common Cebuano words!)
    const prevIsSentStart = sentStarts && sentStarts.includes(wordIdx - 1);
    const looksCebuanoInflected =
      /^(?:nag|mag|gi|ni|mi|mo|mu|ma|na|pa|pag|ka|naka|maka|nang|mang|gipa|ipa|makig|nakig|pinaka|manag|nanag|gipang)/i.test(rawCleanLow) &&
      rawCleanLow.length >= 6;
    if (
      cap &&
      !isSentStart &&
      !looksCebuanoInflected &&
      rawCleanLow.length >= 2 &&
      wordIdx >= 2 &&
      isCapitalized(prevRaw) &&
      !PROPER_NOUN_GAZETTEER[foldTok] &&
      !STATIC_FUNCTION_WORDS[foldTok] &&
      !/^(ang|sa|si|ni|ug|og|mga|dili|wala|naa|anaa|ania|tua|usa|duha|tulo|upat|lima|pito|kini|kana|kadto|siya|sila|ako|ikaw|kami|kita|kamo|apan|pero|kay|kung|kun|ayaw|mao|may|duna|aduna|kaka|bata|saya|sapa|tubig|balay|kamot|mata|bag|manok|baboy|iro|iring|baki|isda|ilaga|lingaw|lipay|buotan|buotana|taasa|malipayon|gihuwat|pahuwaman|pahuwami|pinangga|natabangan|dios|diyos|manluluwas|city|terminal|sir|mrs|mr|ms)$/.test(rawCleanLow) &&
      ((!prevIsSentStart && PERSON_MARKERS.has(foldWolff(wordTokens[wordIdx - 2]))) ||
        (wordIdx >= 3 && !prevIsSentStart && !(sentStarts && sentStarts.includes(wordIdx - 2)) && PERSON_MARKERS.has(foldWolff(wordTokens[wordIdx - 3]))))
    ) {
      return {
        word: rawTok,
        pos: POS_INFO.proper,
        en: `${rawTok} (family / proper name)`,
        tl: "",
        pills: ["person’s name"],
      };
    }

    // 2. Capitalized "Bay" immediately after a place name (e.g. "Sógod Bay")
    if (cap && foldTok === "bay" && wordIdx > 0 && isCapitalized(prevRaw)) {
      return {
        word: rawTok,
        pos: POS_INFO.proper,
        en: "bay (body of water in place name)",
        tl: "look",
        pills: ["geographic name"],
      };
    }

    // 3. Capitalized "Santa" / "Santo" / "San" / "Birhin" / "Don" / "Dun" before a capitalized name
    if (cap && nextRaw && isCapitalized(nextRaw)) {
      if (foldTok === "santa" || foldTok === "santu" || foldTok === "san") {
        return { word: rawTok, pos: POS_INFO.proper, en: "Saint (in saint or place name)", tl: rawTok, pills: ["title"] };
      }
      if (foldTok === "birhin") {
        return { word: rawTok, pos: POS_INFO.proper, en: "Virgin (religious title)", tl: "Birhen", pills: ["religious title"] };
      }
      if (foldTok === "dun" || foldTok === "don") {
        return { word: rawTok, pos: POS_INFO.proper, en: "Don (respectful title for a gentleman)", tl: "Don", pills: ["title"] };
      }
      if (foldTok === "amuy") {
        return { word: rawTok, pos: POS_INFO.noun, en: "uncle / elder (respectful title)", tl: "Tiyo", pills: ["title"] };
      }
    }

    // 4. Capitalized gazetteer match
    const gaz = PROPER_NOUN_GAZETTEER[foldTok];
    if (cap && gaz) {
      // Disambiguate words that can be regular words at sentence start (e.g., "Hapon" afternoon vs Japanese, "Palo" stick vs town)
      if (AMBIGUOUS_WHEN_INITIAL.has(foldTok)) {
        const hasPlaceLead =
          prevFold === "sa" || prevFold === "taga" || prevFold === "ngadtu" ||
          PLACE_LEAD_WORDS.has(prevFold) ||
          (wordIdx >= 2 && PLACE_LEAD_WORDS.has(foldWolff(wordTokens[wordIdx - 2])));
        const plainName = foldPlain(rawTok);
        const mentionedInEn = plainName.length >= 3 && new RegExp(`\\b${plainName}\\b`, "i").test(enLower);
        if (wordIdx === 0 && !hasPlaceLead && !mentionedInEn) {
          return null;
        }
        // For "Hapon" meaning afternoon ("afternoon" in EN, not "Japanese")
        if (foldTok === "hapun" && !/\bjapan/i.test(enLower)) return null;
        // For "Ana" with grave accent (ánà = "like that")
        if (foldTok === "ana" && String(rawTok).normalize("NFD").includes("\u0300")) return null;
        // For "Ata" with diacritics (átà = ink/stain, NOT the Ata indigenous people)
        if (foldTok === "ata" && /[\u0300\u0301]/.test(String(rawTok).normalize("NFD"))) return null;
        // For "Baybay" when EN says "beach/shore" and not "Baybay"
        if (foldTok === "baybay" && !/\bbaybay\b/i.test(enLower)) return null;
        // For "Bantayan" when EN says "watch/guard" and not "Bantayan"
        if (foldTok === "bantayan" && !/\bbantayan\b/i.test(enLower)) return null;
        // For "Sugud" when EN says "start/begin" and not "Sogod"
        if (foldTok === "sugud" && !/\bsogod\b/i.test(enLower)) return null;
      }
      // Special check for "Hulyu" (July vs person Julio)
      if (foldTok === "hulyu" && /\bjuly\b/i.test(enLower)) {
        return { word: rawTok, pos: POS_INFO.proper, en: "July", tl: "Hulyo", pills: ["month"] };
      }
      // Check if language/demonym word is actually used as a verb (e.g. "Magbinisaya", not bare "Binisayà")
      return {
        word: rawTok,
        pos: POS_INFO.proper,
        en: gaz.en,
        tl: gaz.tl || "",
        pills: [...gaz.pills],
      };
    }

    // 5. Capitalized "Amihanang" / "Habagatang" before a capitalized place (e.g. "Amihanang Lusun")
    if (cap && nextRaw && isCapitalized(nextRaw)) {
      if (foldTok === "amihanang") {
        return { word: rawTok, pos: POS_INFO.adjective, en: "northern", tl: "hilagang", pills: ["amihánan + -ng"] };
      }
      if (foldTok === "habagatang") {
        return { word: rawTok, pos: POS_INFO.adjective, en: "southern", tl: "timog na", pills: ["habagatan + -ng"] };
      }
    }

    // 6. Capitalized non-initial word appearing verbatim in the English translation (strong signal for proper name!)
    if (cap && wordIdx > 0) {
      const plain = foldPlain(rawTok);
      if (plain === "bag" && prevFold === "gu") return null;
      if (plain.length >= 3 && new RegExp(`\\b${plain}\\b`, "i").test(enLower)) {
        // Make sure it's actually capitalized in the English sentence too (not a common English loanword like "taxi" or "radio")
        const enRaw = String(ctx.en || "");
        const capInEn = new RegExp(`(?<!^|[.!?]\\s+)\\b${plain[0].toUpperCase()}${plain.slice(1)}\\b`).test(stripDiacritics(enRaw));
        const afterPlace = prevFold === "sa" || PLACE_LEAD_WORDS.has(prevFold);
        if (capInEn || afterPlace) {
          return {
            word: rawTok,
            pos: POS_INFO.proper,
            en: afterPlace ? `${rawTok} (place / landmark name)` : `${rawTok} (proper name)`,
            tl: "",
            pills: [afterPlace ? "place name" : "proper name"],
          };
        }
      }
    }

    return null;
  }

  // ---------------------------------------------------------------------------
  // 5. Context-Aware Cebuano Function Words, Markers, Pronouns & Contractions
  // ---------------------------------------------------------------------------
  const NUMERALS_FOLD = new Set([
    "usa", "isa", "duha", "tulu", "upat", "lima", "unum", "pitu", "walu", "siyam",
    "napulu", "pulu", "gatus", "libu", "milyun", "pila", "daghan", "daghang",
    "ubay", "ubay-ubay", "pipila", "tunga", "katunga", "unang", "ikaduha", "ikatulu",
  ]);

  const NEGATORS_FOLD = new Set(["wala", "wa", "dili", "di", "ayaw", "way", "walay"]);

  const GREETING_TIME_NOUNS = new Set([
    "buntag", "udtu", "hapun", "gabii", "adlaw", "pasku", "tuig", "pag-abut", "biyahing", "lawas", "balita",
  ]);

  const STATIC_FUNCTION_WORDS = {
    // Markers & Linkers
    ang: { word: "ang", pos: "marker", en: "the", tl: "ang", pills: ["focus / subject marker"] },
    si: { word: "si", pos: "marker", en: "subject marker for a person’s name", tl: "si", pills: ["personal", "singular"] },
    sila: { word: "sila", pos: "pronoun", en: "they", tl: "sila", pills: ["subject", "plural"] },
    silas: { word: "sila’s", pos: "contraction", en: "and companions", tl: "sina", pills: ["sila + si", "personal plural"] },
    sina: { word: "sina", pos: "marker", en: "and companions (before a person’s name)", tl: "sina", pills: ["personal", "plural"] },
    kang: { word: "kang", pos: "marker", en: "to / for / of (a person)", tl: "kay", pills: ["personal indirect marker"] },
    nila: { word: "níla", pos: "pronoun", en: "they / their / by them", tl: "nila", pills: ["non-focus", "plural"] },
    mga: { word: "mga", pos: "particle", en: "plural marker", tl: "mga", pills: ["marks plural noun"] },
    nga: { word: "nga", pos: "linker", en: "that / who / which", tl: "na", pills: ["connects modifier or clause"] },
    // Aspect & Discourse Particles
    ba: { word: "ba", pos: "particle", en: "question marker", tl: "ba", pills: ["yes/no question"] },
    ra: { word: "ra", pos: "particle", en: "only / just", tl: "lang", pills: ["softener", "limiting"] },
    rag: { word: "rag", pos: "contraction", en: "just / only (+ marker)", tl: "lang ng", pills: ["ra + ug"] },
    ray: { word: "ray", pos: "contraction", en: "only / just (+ focus marker)", tl: "lang ang", pills: ["ra + -y"] },
    rang: { word: "rang", pos: "contraction", en: "just / only (+ linker)", tl: "lang na", pills: ["ra + -ng"] },
    da: { word: "da", pos: "particle", en: "only / just", tl: "lang", pills: ["variant of ra"] },
    man: { word: "man", pos: "particle", en: "indeed / actually / after all", tl: "naman / nga", pills: ["emphasis", "explanation"] },
    mang: { word: "mang", pos: "contraction", en: "indeed (+ marker)", tl: "namang", pills: ["man + ug / -ng"] },
    lang: { word: "lang", pos: "particle", en: "just / only", tl: "lang", pills: ["limiting", "politeness"] },
    lag: { word: "lag", pos: "contraction", en: "just / only (+ marker)", tl: "lang ng", pills: ["lang + ug"] },
    lay: { word: "lay", pos: "contraction", en: "just / only (+ focus marker)", tl: "lang ang", pills: ["lang + -y"] },
    lamang: { word: "lámang", pos: "particle", en: "only / merely", tl: "lamang", pills: ["formal"] },
    sab: { word: "sab", pos: "particle", en: "also / too", tl: "din / rin", pills: ["addition"] },
    pud: { word: "pud", pos: "particle", en: "also / too", tl: "din / rin", pills: ["addition"] },
    usab: { word: "usab", pos: "particle", en: "also / again", tl: "din / ulit", pills: ["addition / repetition"] },
    upud: { word: "upud", pos: "particle", en: "also / too", tl: "din / rin", pills: ["formal variant of pud"] },
    gyud: { word: "gyud", pos: "particle", en: "really / truly / definitely", tl: "talaga", pills: ["strong emphasis"] },
    giyud: { word: "giyud", pos: "particle", en: "really / truly / definitely", tl: "talaga", pills: ["Wolff spelling of gyud", "emphasis"] },
    giyuy: { word: "giyuy", pos: "contraction", en: "really / truly (+ focus marker)", tl: "talaga ang", pills: ["giyud + -y", "emphasis"] },
    gyuy: { word: "gyuy", pos: "contraction", en: "really / truly (+ focus marker)", tl: "talaga ang", pills: ["gyud + -y", "emphasis"] },
    gyung: { word: "gyung", pos: "contraction", en: "really / truly (+ linker)", tl: "talagang", pills: ["gyud + -ng", "emphasis"] },
    jud: { word: "jud", pos: "particle", en: "really / truly / definitely", tl: "talaga", pills: ["colloquial emphasis"] },
    juy: { word: "juy", pos: "contraction", en: "really (+ focus marker)", tl: "talaga ang", pills: ["jud + -y"] },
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
    midyu: { word: "medyo", pos: "adverb", en: "somewhat / a bit / slightly", tl: "medyo", pills: ["degree"] },
    puhun: { word: "puhun", pos: "particle", en: "God willing / in the future", tl: "sa hinaharap", pills: ["hopeful future"] },
    intawun: { word: "intáwun", pos: "particle", en: "please / alas / poor thing", tl: "naman / kawawa", pills: ["sympathy / plea"] },
    tawun: { word: "táwun", pos: "particle", en: "please / poor thing", tl: "naman", pills: ["short for intáwun"] },
    puy: { word: "pu’y", pos: "contraction", en: "also / too (+ focus marker)", tl: "din ang", pills: ["pud + -y"] },
    untay: { word: "untà’y", pos: "contraction", en: "hopefully / wish (+ focus marker)", tl: "sana ang", pills: ["untà + -y"] },
    hinuuy: { word: "hinúu’y", pos: "contraction", en: "instead / rather (+ focus marker)", tl: "sa halip ang", pills: ["hinúun + -y"] },
    syaru: { word: "syáru", pos: "interjection", en: "come on! / surely! / it’s impossible that not", tl: "naman / imposible", pills: ["exclamation"] },
    pwidi: { word: "pwéde", pos: "adverb", en: "can / may / possible / allowed", tl: "puwede", pills: ["possibility / permission"] },
    pwiding: { word: "pwédeng", pos: "adverb", en: "can / may / possible (+ linker)", tl: "puwedeng", pills: ["pwéde + -ng"] },
    // Pronouns (Nominative / Subject, Genitive / Non-focus, Possessive, Oblique)
    aku: { word: "aku", pos: "pronoun", en: "I", tl: "ako", pills: ["subject", "singular"] },
    ikaw: { word: "ikaw", pos: "pronoun", en: "you", tl: "ikaw", pills: ["subject", "singular"] },
    siya: { word: "siya", pos: "pronoun", en: "he / she", tl: "siya", pills: ["subject", "singular"] },
    sya: { word: "sya", pos: "pronoun", en: "he / she", tl: "siya", pills: ["short for siya"] },
    kita: { word: "kita", pos: "pronoun", en: "we (including listener)", tl: "tayo", pills: ["subject", "inclusive"] },
    kami: { word: "kami", pos: "pronoun", en: "we (excluding listener)", tl: "kami", pills: ["subject", "exclusive"] },
    mi: { word: "mi", pos: "pronoun", en: "we (excluding listener)", tl: "kami", pills: ["short for kami"] },
    kamu: { word: "kamu", pos: "pronoun", en: "you (plural)", tl: "kayo", pills: ["subject", "plural"] },
    naku: { word: "nákù", pos: "pronoun", en: "I / my / by me", tl: "ko", pills: ["non-focus", "singular"] },
    nimu: { word: "nímu", pos: "pronoun", en: "you / your / by you", tl: "mo", pills: ["non-focus", "singular"] },
    niya: { word: "níya", pos: "pronoun", en: "he / she / his / her", tl: "niya", pills: ["non-focus", "singular"] },
    natu: { word: "nátù", pos: "pronoun", en: "we / our (inclusive)", tl: "natin", pills: ["non-focus", "inclusive"] },
    namu: { word: "námù", pos: "pronoun", en: "we / our (exclusive)", tl: "namin", pills: ["non-focus", "exclusive"] },
    ninyu: { word: "ninyu", pos: "pronoun", en: "you / your (plural)", tl: "ninyo", pills: ["non-focus", "plural"] },
    akung: { word: "ákung", pos: "pronoun", en: "my", tl: "aking", pills: ["possessive", "+ linker -ng"] },
    imung: { word: "ímung", pos: "pronoun", en: "your (singular)", tl: "iyong", pills: ["possessive", "+ linker -ng"] },
    iyang: { word: "íyang", pos: "pronoun", en: "his / her", tl: "kanyang", pills: ["possessive", "+ linker -ng"] },
    atung: { word: "átung", pos: "pronoun", en: "our (inclusive)", tl: "ating", pills: ["possessive", "inclusive", "+ linker -ng"] },
    amung: { word: "ámung", pos: "pronoun", en: "our (exclusive)", tl: "aming", pills: ["possessive", "exclusive", "+ linker -ng"] },
    inyung: { word: "inyung", pos: "pronoun", en: "your (plural)", tl: "inyong", pills: ["possessive", "plural", "+ linker -ng"] },
    ilang: { word: "ílang", pos: "pronoun", en: "their", tl: "kanilang", pills: ["possessive", "plural", "+ linker -ng"] },
    imu: { word: "ímu", pos: "pronoun", en: "your / yours", tl: "iyo", pills: ["possessive", "singular"] },
    iya: { word: "íya", pos: "pronoun", en: "his / hers", tl: "kanya", pills: ["possessive", "singular"] },
    atu: { word: "átù", pos: "pronoun", en: "our / ours (inclusive)", tl: "atin", pills: ["possessive", "inclusive"] },
    amu: { word: "ámù", pos: "pronoun", en: "our / ours (exclusive)", tl: "amin", pills: ["possessive", "exclusive"] },
    amua: { word: "amúa", pos: "pronoun", en: "ours / our place (exclusive)", tl: "amin", pills: ["possessive", "exclusive"] },
    atua: { word: "atúa", pos: "particle", en: "is over there", tl: "naroon", pills: ["far"] },
    inyu: { word: "inyu", pos: "pronoun", en: "your / yours (plural)", tl: "inyo", pills: ["possessive", "plural"] },
    ila: { word: "íla", pos: "pronoun", en: "their / theirs", tl: "kanila", pills: ["possessive", "plural"] },
    kanaku: { word: "kanákù", pos: "pronoun", en: "to me / for me", tl: "sa akin", pills: ["oblique"] },
    kanimu: { word: "kanímu", pos: "pronoun", en: "to you / for you", tl: "sa iyo", pills: ["oblique"] },
    kaniya: { word: "kaníya", pos: "pronoun", en: "to him / to her", tl: "sa kanya", pills: ["oblique"] },
    kanatu: { word: "kanátù", pos: "pronoun", en: "to us (inclusive)", tl: "sa atin", pills: ["oblique", "inclusive"] },
    kanamu: { word: "kanámù", pos: "pronoun", en: "to us (exclusive)", tl: "sa amin", pills: ["oblique", "exclusive"] },
    kaninyu: { word: "kaninyu", pos: "pronoun", en: "to you (plural)", tl: "sa inyo", pills: ["oblique", "plural"] },
    kanila: { word: "kaníla", pos: "pronoun", en: "to them", tl: "sa kanila", pills: ["oblique", "plural"] },
    "usag-usa": { word: "usag-usa", pos: "pronoun", en: "each other / one another", tl: "isa’t isa", pills: ["usa + ug + usa"] },
    // Demonstratives & Locatives
    kini: { word: "kini", pos: "determiner", en: "this", tl: "ito", pills: ["near speaker"] },
    kana: { word: "kanà", pos: "determiner", en: "that", tl: "iyan", pills: ["near listener"] },
    kadtu: { word: "kadtu", pos: "determiner", en: "that (over there)", tl: "iyon", pills: ["far from both"] },
    kining: { word: "kining", pos: "determiner", en: "this", tl: "itong", pills: ["near speaker", "+ linker -ng"] },
    kanang: { word: "kanang", pos: "determiner", en: "that", tl: "iyang", pills: ["near listener", "+ linker -ng"] },
    kadtung: { word: "kadtung", pos: "determiner", en: "that (over there)", tl: "iyong", pills: ["far", "+ linker -ng"] },
    ning: { word: "ning", pos: "determiner", en: "this", tl: "itong", pills: ["short for kining", "+ linker -ng"] },
    nig: { word: "nig", pos: "contraction", en: "of this / when (+ marker)", tl: "nitong", pills: ["ni + ug / inig"] },
    nang: { word: "nang", pos: "determiner", en: "that", tl: "iyang", pills: ["short for kanang", "+ linker -ng"] },
    tung: { word: "tung", pos: "determiner", en: "that (far)", tl: "iyong", pills: ["short for kadtung", "+ linker -ng"] },
    niini: { word: "niíni", pos: "determiner", en: "of / in / with this", tl: "nito", pills: ["non-focus", "near speaker"] },
    niining: { word: "niíning", pos: "determiner", en: "of / in this", tl: "nitong", pills: ["niíni + -ng"] },
    niana: { word: "niánà", pos: "determiner", en: "of / in / with that", tl: "niyan", pills: ["non-focus", "near listener"] },
    nianang: { word: "niánang", pos: "determiner", en: "of / in that", tl: "niyang", pills: ["niánà + -ng"] },
    ana: { word: "ánà", pos: "determiner", en: "of / like that", tl: "niyan", pills: ["short for niánà"] },
    anang: { word: "ánang", pos: "determiner", en: "of / in that", tl: "niyang", pills: ["short for niánang", "+ linker -ng"] },
    aning: { word: "áning", pos: "determiner", en: "of / in this", tl: "nitong", pills: ["short for niíning", "+ linker -ng"] },
    niadtu: { word: "niadtu", pos: "determiner", en: "of that / back then", tl: "noon / niyon", pills: ["non-focus", "far / past"] },
    niadtung: { word: "niadtung", pos: "determiner", en: "that (past) / back then", tl: "noong", pills: ["niadtu + -ng"] },
    dinhi: { word: "dinhi", pos: "adverb", en: "here", tl: "dito", pills: ["near speaker"] },
    dinhig: { word: "dinhig", pos: "contraction", en: "here (+ object marker)", tl: "dito ng", pills: ["dinhi + ug"] },
    diri: { word: "diri", pos: "adverb", en: "here", tl: "dito", pills: ["near speaker"] },
    diha: { word: "dihà", pos: "adverb", en: "there (near you)", tl: "diyan", pills: ["near listener"] },
    dinha: { word: "dinhà", pos: "adverb", en: "there (near you)", tl: "diyan", pills: ["near listener"] },
    dinhay: { word: "dinhà’y", pos: "contraction", en: "there (+ focus marker)", tl: "diyan ang", pills: ["dinhà + -y"] },
    dira: { word: "dirà", pos: "adverb", en: "there (near you)", tl: "diyan", pills: ["near listener"] },
    didtu: { word: "didtu", pos: "adverb", en: "over there", tl: "doon", pills: ["far from both"] },
    didtug: { word: "didtug", pos: "contraction", en: "over there (+ object marker)", tl: "doon ng", pills: ["didtu + ug"] },
    nganhi: { word: "nganhi", pos: "adverb", en: "toward here", tl: "papunta rito", pills: ["direction"] },
    nganha: { word: "nganhà", pos: "adverb", en: "toward there", tl: "papunta riyan", pills: ["direction"] },
    ngadtu: { word: "ngadtu", pos: "adverb", en: "toward there / to", tl: "papunta roon", pills: ["direction"] },
    ngadtug: { word: "ngadtug", pos: "contraction", en: "over there (+ marker)", tl: "doon ng", pills: ["ngadtu + ug"] },
    // Negators & Existentials
    wala: { word: "walà", pos: "particle", en: "not / none / there is no", tl: "wala", pills: ["past negator", "non-existence"] },
    wa: { word: "wà", pos: "particle", en: "not / none / there is no", tl: "wala", pills: ["short for walà"] },
    way: { word: "wà’y", pos: "contraction", en: "no / without / there is no", tl: "walang", pills: ["walà + -y"] },
    walay: { word: "walay", pos: "contraction", en: "no / without / there is no", tl: "walang", pills: ["walà + -y"] },
    walag: { word: "walag", pos: "contraction", en: "no / without (+ marker)", tl: "walang", pills: ["walà + ug"] },
    wag: { word: "wag", pos: "contraction", en: "no / without (+ marker)", tl: "walang", pills: ["wà + ug"] },
    dili: { word: "dílì", pos: "particle", en: "not / no", tl: "hindi", pills: ["future / general negator"] },
    di: { word: "dì", pos: "particle", en: "not / no", tl: "hindi", pills: ["short for dílì"] },
    ayaw: { word: "ayaw", pos: "particle", en: "don’t", tl: "huwag", pills: ["negative command"] },
    ayawg: { word: "ayawg", pos: "contraction", en: "don’t (+ object marker)", tl: "huwag", pills: ["ayaw + ug", "negative command"] },
    ayg: { word: "ay’g", pos: "contraction", en: "don’t (+ object marker)", tl: "huwag", pills: ["ayaw + ug", "colloquial"] },
    may: { word: "may", pos: "particle", en: "there is / has", tl: "may", pills: ["existential"] },
    duna: { word: "dúna", pos: "particle", en: "there is / has", tl: "mayroon", pills: ["existential"] },
    dunay: { word: "dúnay", pos: "contraction", en: "there is / has", tl: "mayroong", pills: ["dúna + -y"] },
    dunag: { word: "dúnag", pos: "contraction", en: "there is / has (+ marker)", tl: "mayroong", pills: ["dúna + ug"] },
    aduna: { word: "adúna", pos: "particle", en: "there is / has", tl: "mayroon", pills: ["existential", "formal"] },
    adunay: { word: "adúnay", pos: "contraction", en: "there is / has", tl: "mayroong", pills: ["adúna + -y"] },
    adunag: { word: "adúnag", pos: "contraction", en: "there is / has (+ marker)", tl: "mayroong", pills: ["adúna + ug"] },
    naa: { word: "naa", pos: "particle", en: "there is / is present / has", tl: "nasa / mayroon", pills: ["existential / location"] },
    naay: { word: "naay", pos: "contraction", en: "there is / has", tl: "mayroong", pills: ["naa + -y"] },
    naag: { word: "naag", pos: "contraction", en: "there is / has (+ marker)", tl: "mayroong", pills: ["naa + ug"] },
    ania: { word: "ania", pos: "particle", en: "is here", tl: "narito", pills: ["near speaker"] },
    anaa: { word: "anaa", pos: "particle", en: "is there", tl: "nariyan", pills: ["near listener"] },
    // Interrogatives
    unsa: { word: "unsa", pos: "pronoun", en: "what", tl: "ano", pills: ["question word"] },
    unsay: { word: "unsay", pos: "contraction", en: "what is", tl: "ano ang", pills: ["unsa + -y"] },
    unsag: { word: "unsag", pos: "contraction", en: "what (+ marker)", tl: "anong", pills: ["unsa + ug"] },
    say: { word: "sa’y", pos: "contraction", en: "what is (short for unsa’y)", tl: "ano ang", pills: ["unsa + -y", "colloquial"] },
    kinsa: { word: "kinsa", pos: "pronoun", en: "who", tl: "sino", pills: ["question word"] },
    kinsay: { word: "kinsay", pos: "contraction", en: "who is", tl: "sino ang", pills: ["kinsa + -y"] },
    kinsang: { word: "kinsang", pos: "pronoun", en: "whose / which person", tl: "kaninong", pills: ["kinsa + -ng"] },
    kinsag: { word: "kinsag", pos: "contraction", en: "who (+ marker)", tl: "sinong", pills: ["kinsa + ug"] },
    asa: { word: "asa", pos: "adverb", en: "where", tl: "saan", pills: ["question word"] },
    asay: { word: "ásay", pos: "contraction", en: "which / where is", tl: "alin ang", pills: ["ása + -y"] },
    asag: { word: "ásag", pos: "contraction", en: "where (+ marker)", tl: "saan ng", pills: ["ása + ug"] },
    hain: { word: "hain", pos: "adverb", en: "where (is)", tl: "nasaan", pills: ["question word"] },
    diin: { word: "diin", pos: "adverb", en: "where (past)", tl: "saan", pills: ["past location question"] },
    "kanus-a": { word: "kanus-a", pos: "adverb", en: "when", tl: "kailan", pills: ["question word"] },
    nganu: { word: "ngánu", pos: "adverb", en: "why", tl: "bakit", pills: ["question word"] },
    nganung: { word: "ngánung", pos: "adverb", en: "why", tl: "bakit", pills: ["ngánu + -ng"] },
    nganug: { word: "ngánug", pos: "contraction", en: "why (+ marker)", tl: "bakit", pills: ["ngánu + ug"] },
    pila: { word: "pila", pos: "pronoun", en: "how many / how much", tl: "ilan / magkano", pills: ["question word"] },
    // Conjunctions & Prepositions
    inig: { word: "inig", pos: "conjunction", en: "when / upon / by the time", tl: "pag / kapag", pills: ["future time"] },
    kay: { word: "kay", pos: "conjunction", en: "because / since / than", tl: "kasi / dahil", pills: ["cause / comparison"] },
    kaysa: { word: "kaysa", pos: "conjunction", en: "than / rather than", tl: "kaysa", pills: ["comparison"] },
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
    mahitungud: { word: "mahitungud", pos: "preposition", en: "about / regarding / concerning", tl: "tungkol sa", pills: ["topic"] },
    bisan: { word: "bísan", pos: "conjunction", en: "even / although", tl: "kahit", pills: ["concession"] },
    bisag: { word: "bisag", pos: "contraction", en: "even though / although / even if", tl: "kahit / kahit na", pills: ["bísan + ug", "concession"] },
    gikan: { word: "gíkan", pos: "preposition", en: "from", tl: "galing sa", pills: ["origin"] },
    padulung: { word: "padúlung", pos: "preposition", en: "toward / heading to", tl: "patungo sa", pills: ["direction"] },
    paingun: { word: "paingun", pos: "preposition", en: "toward / heading to", tl: "papunta sa", pills: ["direction"] },
    alang: { word: "álang", pos: "preposition", en: "for", tl: "para sa", pills: ["formal"] },
    matud: { word: "matud", pos: "preposition", en: "according to", tl: "ayon sa", pills: ["attribution"] },
    ilawum: { word: "iláwum", pos: "preposition", en: "under / beneath / below", tl: "ilalim", pills: ["location"] },
    mas: { word: "mas", pos: "adverb", en: "more", tl: "mas", pills: ["comparative"] },
    labing: { word: "labing", pos: "adverb", en: "most", tl: "pinaka-", pills: ["superlative"] },
    kaayu: { word: "kaáyu", pos: "adverb", en: "very / very much", tl: "napaka- / sobra", pills: ["intensifier"] },
    kagapun: { word: "kagahápun", pos: "adverb", en: "yesterday", tl: "kahapon", pills: ["colloquial for kagahápun"] },
    // Common pronoun + ug / -y / -s (= + sa) contractions
    kag: { word: "ka’g", pos: "contraction", en: "you + a / some", tl: "ka ng", pills: ["ka + ug"] },
    "ka'g": { word: "ka’g", pos: "contraction", en: "you + a / some", tl: "ka ng", pills: ["ka + ug"] },
    kug: { word: "kug", pos: "contraction", en: "I + a / some", tl: "ako ng", pills: ["ku + ug"] },
    tag: { word: "tag", pos: "contraction", en: "we + a / some", tl: "tayo ng", pills: ["ta + ug"] },
    mig: { word: "mig", pos: "contraction", en: "we + a / some", tl: "kami ng", pills: ["mi + ug"] },
    mug: { word: "mug", pos: "contraction", en: "you (pl.) + a / some", tl: "kayo ng", pills: ["mu + ug"] },
    silag: { word: "silag", pos: "contraction", en: "they + a / some", tl: "sila ng", pills: ["sila + ug"] },
    siyag: { word: "siyag", pos: "contraction", en: "he / she + a / some", tl: "siya ng", pills: ["siya + ug"] },
    syag: { word: "syag", pos: "contraction", en: "he / she + a / some", tl: "siya ng", pills: ["siya + ug"] },
    siyas: { word: "siya’s", pos: "contraction", en: "he / she + in / at / to", tl: "siya sa", pills: ["siya + sa"] },
    syas: { word: "sya’s", pos: "contraction", en: "he / she + in / at / to", tl: "siya sa", pills: ["siya + sa"] },
    niyas: { word: "níya’s", pos: "contraction", en: "he / she / by him/her + in / at / to", tl: "niya sa", pills: ["níya + sa"] },
    ngadtus: { word: "ngadtu’s", pos: "contraction", en: "over there + in / at / to", tl: "doon sa", pills: ["ngadtu + sa"] },
    didtus: { word: "didtu’s", pos: "contraction", en: "over there + in / at", tl: "doon sa", pills: ["didtu + sa"] },
    dinhis: { word: "dinhi’s", pos: "contraction", en: "here + in / at", tl: "dito sa", pills: ["dinhi + sa"] },
    nas: { word: "na’s", pos: "contraction", en: "already + in / at / to", tl: "na sa", pills: ["na + sa"] },
    tas: { word: "ta’s", pos: "contraction", en: "we (incl.) + in / at / to", tl: "tayo sa", pills: ["ta + sa"] },
    kas: { word: "ka’s", pos: "contraction", en: "you + in / at / to", tl: "ka sa", pills: ["ka + sa"] },
    kus: { word: "ku’s", pos: "contraction", en: "I + in / at / to", tl: "ako sa", pills: ["ku + sa"] },
    mis: { word: "mi’s", pos: "contraction", en: "we (excl.) + in / at / to", tl: "kami sa", pills: ["mi + sa"] },
    mus: { word: "mu’s", pos: "contraction", en: "you (pl.) + in / at / to", tl: "kayo sa", pills: ["mu + sa"] },
    was: { word: "wà’s", pos: "contraction", en: "not + in / at", tl: "wala sa", pills: ["wà + sa"] },
    dis: { word: "dì’s", pos: "contraction", en: "not + in / at", tl: "hindi sa", pills: ["dì + sa"] },
    ras: { word: "ra’s", pos: "contraction", en: "only / just + in / at", tl: "lang sa", pills: ["ra + sa"] },
    las: { word: "la’s", pos: "contraction", en: "just + in / at", tl: "lang sa", pills: ["lang + sa"] },
    pas: { word: "pa’s", pos: "contraction", en: "still + in / at", tl: "pa sa", pills: ["pa + sa"] },
    niy: { word: "ni’y", pos: "contraction", en: "this (+ focus marker)", tl: "ito ang", pills: ["ni + -y"] },
    tug: { word: "tu’g", pos: "contraction", en: "that (+ object marker)", tl: "iyon ng", pills: ["tu + ug"] },
    rug: { word: "ru’g", pos: "contraction", en: "now / just (+ marker)", tl: "ngayon ng", pills: ["run / ra + ug"] },
    unsaug: { word: "unsáug", pos: "contraction", en: "how / what to do (+ marker)", tl: "paano", pills: ["unsáun + ug"] },
    tikawg: { word: "tikaw’g", pos: "contraction", en: "I to you (+ object marker)", tl: "kita ng", pills: ["tikaw + ug"] },
    daghag: { word: "daghag", pos: "contraction", en: "many / much (+ marker)", tl: "maraming", pills: ["daghan + ug"] },
    kuy: { word: "ku’y", pos: "contraction", en: "I (have / am)", tl: "ako’y", pills: ["ku + -y"] },
    akuy: { word: "akuy", pos: "contraction", en: "I am the one who", tl: "ako ang", pills: ["aku + -y"] },
    siyay: { word: "siyay", pos: "contraction", en: "he / she is the one who", tl: "siya ang", pills: ["siya + -y"] },
    silay: { word: "silay", pos: "contraction", en: "they are the ones who", tl: "sila ang", pills: ["sila + -y"] },
    kitay: { word: "kitay", pos: "contraction", en: "we are the ones who", tl: "tayo ang", pills: ["kita + -y"] },
    kamiy: { word: "kamiy", pos: "contraction", en: "we are the ones who", tl: "kami ang", pills: ["kami + -y"] },
    tay: { word: "ta’y", pos: "contraction", en: "we (inclusive) (+ marker)", tl: "tayo’y", pills: ["ta + -y"] },
    miy: { word: "mi’y", pos: "contraction", en: "we (exclusive) (+ marker)", tl: "kami’y", pills: ["mi + -y"] },
    muy: { word: "mu’y", pos: "contraction", en: "you (plural) (+ marker)", tl: "kayo’y", pills: ["mu + -y"] },
    imuy: { word: "ímu’y", pos: "contraction", en: "yours is", tl: "iyo ang", pills: ["ímu + -y"] },
    atuy: { word: "átù’y", pos: "contraction", en: "ours (inclusive) is", tl: "atin ang", pills: ["átù + -y"] },
    amuy: { word: "ámù’y", pos: "contraction", en: "ours (exclusive) is", tl: "amin ang", pills: ["ámù + -y"] },
    inyuy: { word: "inyu’y", pos: "contraction", en: "yours (plural) is", tl: "inyo ang", pills: ["inyu + -y"] },
    ilay: { word: "íla’y", pos: "contraction", en: "theirs is", tl: "kanila ang", pills: ["íla + -y"] },
    kiniy: { word: "kini’y", pos: "contraction", en: "this is what", tl: "ito ang", pills: ["kini + -y"] },
    kanay: { word: "kanà’y", pos: "contraction", en: "that is what", tl: "iyan ang", pills: ["kanà + -y"] },
    kadtuy: { word: "kadtu’y", pos: "contraction", en: "that (yonder) is what", tl: "iyon ang", pills: ["kadtu + -y"] },
    pay: { word: "pa’y", pos: "contraction", en: "still / yet (+ focus marker)", tl: "pa’y", pills: ["pa + -y"] },
    nay: { word: "na’y", pos: "contraction", en: "already (+ focus marker)", tl: "na’y", pills: ["na + -y"] },
    // Linked high-frequency function words
    karung: { word: "karung", pos: "adverb", en: "this / now", tl: "ngayong", pills: ["karun + -ng"] },
    tanan: { word: "tanán", pos: "determiner", en: "all / everyone / everything", tl: "lahat", pills: ["quantifier"] },
    tanang: { word: "tanang", pos: "determiner", en: "all / every", tl: "lahat ng", pills: ["tanán + -ng"] },
    ubang: { word: "ubang", pos: "determiner", en: "other / some", tl: "ibang", pills: ["uban + -ng"] },
    maung: { word: "maung", pos: "conjunction", en: "that is why / the said", tl: "kaya / ang nasabing", pills: ["mau + -ng"] },
    mauy: { word: "mauy", pos: "contraction", en: "is the one that / is what", tl: "ang siyang", pills: ["mau + -y"] },
    sad: { word: "sad", pos: "particle", en: "also / too / as well", tl: "din / rin", pills: ["variant of sab / usab"] },
    siyang: { word: "siyang", pos: "pronoun", en: "he / she (+ linker)", tl: "siyang", pills: ["siya + -ng"] },
    silang: { word: "silang", pos: "pronoun", en: "they (+ linker)", tl: "silang", pills: ["sila + -ng"] },
    kitang: { word: "kitang", pos: "pronoun", en: "we (inclusive, + linker)", tl: "tayong", pills: ["kita + -ng"] },
    kaming: { word: "kaming", pos: "pronoun", en: "we (exclusive, + linker)", tl: "kaming", pills: ["kami + -ng"] },
    kamung: { word: "kamung", pos: "pronoun", en: "you (plural, + linker)", tl: "kayong", pills: ["kamu + -ng"] },
    usahay: { word: "usáhay", pos: "adverb", en: "sometimes", tl: "minsan", pills: ["frequency"] },
    // Numerals (native + Spanish loans used in Wolff & cards)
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
    sais: { word: "sais", pos: "numeral", en: "six (esp. time or money)", tl: "sais", pills: ["Spanish numeral"] },
    says: { word: "says", pos: "numeral", en: "six (esp. time or money)", tl: "sais", pills: ["Spanish numeral"] },
    syiti: { word: "syete", pos: "numeral", en: "seven (esp. time or money)", tl: "siyete", pills: ["Spanish numeral"] },
    utsu: { word: "otso", pos: "numeral", en: "eight (esp. time or money)", tl: "otso", pills: ["Spanish numeral"] },
    nwibi: { word: "nwebe", pos: "numeral", en: "nine (esp. time or money)", tl: "nuwebe", pills: ["Spanish numeral"] },
    nuybi: { word: "nuybe", pos: "numeral", en: "nine (esp. time or money)", tl: "nuwebe", pills: ["Spanish numeral"] },
    diyis: { word: "diyis", pos: "numeral", en: "ten (esp. money or time)", tl: "diyes", pills: ["Spanish numeral"] },
    unsi: { word: "unsi", pos: "numeral", en: "eleven (esp. money or time)", tl: "onse", pills: ["Spanish numeral"] },
    dusi: { word: "dusi", pos: "numeral", en: "twelve (esp. money or time)", tl: "dose", pills: ["Spanish numeral"] },
    trisi: { word: "trisi", pos: "numeral", en: "thirteen (esp. money or time)", tl: "trese", pills: ["Spanish numeral"] },
    katursi: { word: "katursi", pos: "numeral", en: "fourteen (esp. money or time)", tl: "katorse", pills: ["Spanish numeral"] },
    kinsi: { word: "kinsi", pos: "numeral", en: "fifteen (esp. money or time)", tl: "kinse", pills: ["Spanish numeral"] },
    baynti: { word: "baynti", pos: "numeral", en: "twenty (esp. money or time)", tl: "bente", pills: ["Spanish numeral"] },
    traynta: { word: "traynta", pos: "numeral", en: "thirty (esp. money or time)", tl: "trenta", pills: ["Spanish numeral"] },
    kwarinta: { word: "kwarinta", pos: "numeral", en: "forty (esp. money or time)", tl: "kuwarenta", pills: ["Spanish numeral"] },
    singkwinta: { word: "singkwinta", pos: "numeral", en: "fifty (esp. money or time)", tl: "singkuwenta", pills: ["Spanish numeral"] },
    sisinta: { word: "sisinta", pos: "numeral", en: "sixty (esp. money or time)", tl: "sisenta", pills: ["Spanish numeral"] },
    sitinta: { word: "sitinta", pos: "numeral", en: "seventy (esp. money or time)", tl: "sitenta", pills: ["Spanish numeral"] },
    utsinta: { word: "utsinta", pos: "numeral", en: "eighty (esp. money or time)", tl: "otsenta", pills: ["Spanish numeral"] },
    nubinta: { word: "nubinta", pos: "numeral", en: "ninety (esp. money or time)", tl: "nobenta", pills: ["Spanish numeral"] },
    syintu: { word: "syintu", pos: "numeral", en: "hundred (Spanish loan)", tl: "siyento", pills: ["Spanish numeral"] },
    // High-frequency kinship/address & common trap words
    dudung: { word: "Dudung", pos: "noun", en: "young boy / son (affectionate term of address)", tl: "Totoy", pills: ["term of address"] },
    inday: { word: "Inday", pos: "noun", en: "young girl / daughter (affectionate term of address)", tl: "Nene", pills: ["term of address"] },
    maistru: { word: "maistru", pos: "noun", en: "male teacher", tl: "guro", pills: ["profession"] },
    maistra: { word: "maistra", pos: "noun", en: "female teacher", tl: "guro", pills: ["profession"] },
    sir: { word: "sir", pos: "noun", en: "sir / respectful address for a man or teacher", tl: "sir", pills: ["term of address"] },
    mam: { word: "mam", pos: "noun", en: "ma’am / respectful address for a woman or teacher", tl: "ma’am", pills: ["term of address"] },
    maam: { word: "ma’am", pos: "noun", en: "ma’am / respectful address for a woman or teacher", tl: "ma’am", pills: ["term of address"] },
    mrs: { word: "Mrs.", pos: "noun", en: "Mrs. (courtesy title for a married woman)", tl: "Gng.", pills: ["title"] },
    mr: { word: "Mr.", pos: "noun", en: "Mr. (courtesy title for a man)", tl: "G.", pills: ["title"] },
    ms: { word: "Ms.", pos: "noun", en: "Ms. (courtesy title for a woman)", tl: "Bb.", pills: ["title"] },
    dius: { word: "Dios", pos: "noun", en: "God", tl: "Diyos", pills: ["noun"] },
    diyus: { word: "Diyos", pos: "noun", en: "God", tl: "Diyos", pills: ["noun"] },
    manluluwas: { word: "Manluluwas", pos: "noun", en: "Savior / Redeemer", tl: "Tagapagligtas", pills: ["root: luwás"] },
    // High-frequency verbs/nouns/pronouns prone to Wolff homograph collisions
    niyang: { word: "níyang", pos: "pronoun", en: "his / her / by him or her (+ linker)", tl: "niyang", pills: ["níya + -ng"] },
    yang: { word: "’yang", pos: "pronoun", en: "his / her (short for íyang)", tl: "kanyang", pills: ["short for íyang"] },
    ilaha: { word: "iláha", pos: "pronoun", en: "theirs / their place", tl: "kanila", pills: ["possessive", "plural"] },
    ilahang: { word: "iláhang", pos: "pronoun", en: "their (+ linker)", tl: "kanilang", pills: ["iláha + -ng"] },
    iyaha: { word: "iyáha", pos: "pronoun", en: "his / hers / his or her place", tl: "kanya", pills: ["possessive"] },
    iyahang: { word: "iyáhang", pos: "pronoun", en: "his / her (+ linker)", tl: "kanyang", pills: ["iyáha + -ng"] },
    akua: { word: "akúa", pos: "pronoun", en: "mine / my place", tl: "akin", pills: ["possessive"] },
    akuang: { word: "akúang", pos: "pronoun", en: "my (+ linker)", tl: "aking", pills: ["akúa + -ng"] },
    imua: { word: "imúa", pos: "pronoun", en: "yours / your place", tl: "iyo", pills: ["possessive"] },
    imuha: { word: "imúha", pos: "pronoun", en: "yours / your place", tl: "iyo", pills: ["possessive"] },
    imuhang: { word: "imúhang", pos: "pronoun", en: "your (+ linker)", tl: "iyong", pills: ["imúha + -ng"] },
    amuha: { word: "amúha", pos: "pronoun", en: "ours / our place (exclusive)", tl: "amin", pills: ["possessive", "exclusive"] },
    amuhang: { word: "amúhang", pos: "pronoun", en: "our (exclusive, + linker)", tl: "aming", pills: ["amúha + -ng"] },
    atuha: { word: "atúha", pos: "pronoun", en: "ours / our place (inclusive)", tl: "atin", pills: ["possessive", "inclusive"] },
    atuhang: { word: "atúhang", pos: "pronoun", en: "our (inclusive, + linker)", tl: "ating", pills: ["atúha + -ng"] },
    matag: { word: "matag", pos: "determiner", en: "every / each", tl: "bawat", pills: ["quantifier"] },
    "pag-ayu": { word: "pag-áyu", pos: "adverb", en: "well / thoroughly / very much", tl: "nang mabuti", pills: ["adverbial"] },
    nangayu: { word: "nangáyù", pos: "verb", en: "asked for / requested", tl: "humingi", pills: ["doer focus", "past", "root: pangáyù"] },
    mangayu: { word: "mangáyù", pos: "verb", en: "ask for / request", tl: "humingi", pills: ["doer focus", "future", "root: pangáyù"] },
    pangayu: { word: "pangáyù", pos: "verb", en: "ask for / request", tl: "hingi", pills: ["root: pangáyù"] },
    gitagaan: { word: "gitagáan", pos: "verb", en: "was given to / received", tl: "binigyan", pills: ["recipient focus", "past", "root: hátag"] },
    tagaan: { word: "tagáan", pos: "verb", en: "will be given to / give to", tl: "bibigyan", pills: ["recipient focus", "future", "root: hátag"] },
    "taga-an": { word: "tagá-an", pos: "verb", en: "will be given to / give to", tl: "bibigyan", pills: ["recipient focus", "future", "root: hátag"] },
    tagai: { word: "tagái", pos: "verb", en: "give to (command)", tl: "bigyan", pills: ["command", "root: hátag"] },
    lula: { word: "lúla", pos: "noun", en: "grandmother / grandma", tl: "lola", pills: ["kinship"] },
    maminaw: { word: "mamínaw", pos: "verb", en: "listen / pay attention", tl: "makinig", pills: ["doer focus", "future", "root: pamínaw"] },
    naminaw: { word: "namínaw", pos: "verb", en: "listened / is listening", tl: "nakinig / nakikinig", pills: ["doer focus", "ongoing / past", "root: pamínaw"] },
    paminaw: { word: "pamínaw", pos: "verb", en: "listen / feel / perception", tl: "makinig / pakiramdam", pills: ["root: pamínaw"] },
    pagpaminaw: { word: "pagpamínaw", pos: "noun", en: "listening / paying attention", tl: "pakikinig", pills: ["action noun", "root: pamínaw"] },
    panghitabu: { word: "panghitabò", pos: "noun", en: "event / happening / incident", tl: "pangyayari", pills: ["root: hitabò"] },
    panghitabug: { word: "panghitabò’g", pos: "noun", en: "event / incident (+ marker)", tl: "pangyayaring", pills: ["panghitabò + ug"] },
    panghitabung: { word: "panghitabong", pos: "noun", en: "event / incident (+ linker)", tl: "pangyayaring", pills: ["panghitabò + -ng"] },
    kalipay: { word: "kalípay", pos: "noun", en: "joy / happiness / gladness", tl: "kaligayahan", pills: ["ka- + lípay", "root: lípay"] },
    buutan: { word: "buótan", pos: "adjective", en: "kind / good-hearted / well-behaved", tl: "mabait", pills: ["root: búut"] },
    buutang: { word: "buótang", pos: "adjective", en: "kind / well-behaved (+ linker)", tl: "mabait na", pills: ["buótan + -ng"] },
    amahan: { word: "amahan", pos: "noun", en: "father", tl: "ama", pills: ["kinship"] },
    pagkatawu: { word: "pagkatáwo", pos: "noun", en: "birth / being born; character / personhood", tl: "kapanganakan / pagkatao", pills: ["root: táwu"] },
    natawu: { word: "natáwo", pos: "verb", en: "was born", tl: "ipinanganak", pills: ["past", "root: táwu"] },
    utanun: { word: "utanon", pos: "noun", en: "vegetables", tl: "gulay", pills: ["root: útan"] },
    tinuud: { word: "tinúod", pos: "adjective", en: "true / real / truth", tl: "totoo", pills: ["adjective / noun"] },
    mahilig: { word: "mahílig", pos: "adjective", en: "fond of / inclined to / enjoys", tl: "mahilig", pills: ["root: hílig"] },
    pahiyum: { word: "pahiyom", pos: "noun", en: "smile", tl: "ngiti", pills: ["noun / verb"] },
    babaw: { word: "babaw", pos: "noun", en: "top / upper surface / above", tl: "ibabaw", pills: ["location"] },
    iring: { word: "iring", pos: "noun", en: "cat", tl: "pusa", pills: ["animal"] },
    tua: { word: "túa", pos: "adverb", en: "over there (far away)", tl: "naroon", pills: ["locative"] },
    panahun: { word: "panahon", pos: "noun", en: "time / weather / season", tl: "panahon", pills: ["noun"] },
    higala: { word: "higála", pos: "noun", en: "friend", tl: "kaibigan", pills: ["noun"] },
    sulti: { word: "sulti", pos: "verb", en: "speak / say / talk / word", tl: "magsalita / sabi", pills: ["verb / noun"] },
    bahin: { word: "báhin", pos: "preposition", en: "about / regarding / part / share", tl: "tungkol sa / bahagi", pills: ["preposition / noun"] },
    unsaun: { word: "unsáon", pos: "pronoun", en: "how / what to do with", tl: "paano / aanuhin", pills: ["interrogative"] },
    bugtung: { word: "bugtong", pos: "adjective", en: "only / sole / lone", tl: "bugtong / nag-iisa", pills: ["adjective"] },
    ginuu: { word: "Ginóo", pos: "noun", en: "Lord / God", tl: "Panginoon", pills: ["noun"] },
    tawu: { word: "táwo", pos: "noun", en: "person / human / people", tl: "tao", pills: ["noun"] },
    tawung: { word: "táwong", pos: "noun", en: "person / human (+ linker -ng)", tl: "taong", pills: ["táwo + -ng"] },
    nawung: { word: "nawong", pos: "noun", en: "face", tl: "mukha", pills: ["body part"] },
    mawung: { word: "máwong", pos: "noun", en: "face (spoken variant of nawong)", tl: "mukha", pills: ["colloquial for nawong"] },
    bisita: { word: "bisíta", pos: "noun", en: "visitor / guest / visit", tl: "bisita", pills: ["noun / verb"] },
    hardin: { word: "hardin", pos: "noun", en: "garden / flower garden", tl: "hardin", pills: ["Spanish loanword"] },
    pirmi: { word: "pirmi", pos: "adverb", en: "always / constantly", tl: "palagi", pills: ["adverb"] },
    sinina: { word: "sinínà", pos: "noun", en: "dress / shirt / clothes", tl: "damit", pills: ["noun"] },
    gamay: { word: "gamay", pos: "adjective", en: "small / little / few", tl: "maliit / kaunti", pills: ["adjective"] },
    gamayng: { word: "gamayng", pos: "adjective", en: "small / little (+ linker -ng)", tl: "maliit na", pills: ["gamay + -ng"] },
    unlan: { word: "unlan", pos: "noun", en: "pillow", tl: "unan", pills: ["noun"] },
    sir: { word: "Sír", pos: "noun", en: "Sir (respectful title for a teacher or man)", tl: "Sir / Ginoo", pills: ["title"] },
    pinangga: { word: "pinanggà", pos: "adjective", en: "beloved / dearly loved / cherished", tl: "minamahal", pills: ["-in- + panggà", "root: panggà"] },
    binuhi: { word: "binuhì", pos: "noun", en: "pet / livestock / animal raised or kept", tl: "alagang hayop", pills: ["-in- + búhì", "root: búhì"] },
    kwarta: { word: "kwarta", pos: "noun", en: "money", tl: "pera", pills: ["noun"] },
    nakwarta: { word: "nakwarta", pos: "verb", en: "earned money / made money", tl: "kumita ng pera", pills: ["na- + kwarta"] },
    maguwang: { word: "maguwang", pos: "noun", en: "older sibling / elder", tl: "nakatatandang kapatid", pills: ["spoken l→w", "root: magúlang"] },
    kamagwangan: { word: "kamagwángan", pos: "noun", en: "eldest child / oldest sibling", tl: "panganay", pills: ["spoken l-deletion", "root: gúlang"] },
    "pag-abut": { word: "pag-abot", pos: "noun", en: "arrival / upon arriving / when reaching", tl: "pagdating", pills: ["pag- + abót", "root: abót"] },
    pagtawag: { word: "pagtáwag", pos: "noun", en: "calling / act of calling", tl: "pagtawag", pills: ["pag- + táwag", "root: táwag"] },
    manawag: { word: "manáwag", pos: "verb", en: "call / will call", tl: "tatawag", pills: ["maN- + táwag", "root: táwag"] },
    daghay: { word: "daghay", pos: "adjective", en: "many / a lot (+ marker -y)", tl: "maraming", pills: ["daghan + -y"] },
    masayran: { word: "masayran", pos: "verb", en: "can be known / found out", tl: "malalaman", pills: ["syncope", "root: sayúd"] },
    taasa: { word: "taása", pos: "adjective", en: "how tall! / so tall!", tl: "ang tangkad!", pills: ["exclamative -a", "root: taas"] },
    buutana: { word: "buotána", pos: "adjective", en: "how kind! / so kind!", tl: "ang bait!", pills: ["exclamative -a", "root: buótan"] },
    natabangan: { word: "natabángan", pos: "verb", en: "was helped / assisted", tl: "natulungan", pills: ["past", "root: tábang"] },
    pangutana: { word: "pangutána", pos: "noun", en: "question / ask a question", tl: "tanong", pills: ["root: kutána"] },
    tubig: { word: "túbig", pos: "noun", en: "water", tl: "tubig", pills: ["noun"] },
    gatas: { word: "gátas", pos: "noun", en: "milk", tl: "gatas", pills: ["noun"] },
    itik: { word: "ítik", pos: "noun", en: "duck", tl: "itik / pato", pills: ["animal"] },
    balay: { word: "balay", pos: "noun", en: "house / home", tl: "bahay", pills: ["noun"] },
    bata: { word: "bátà", pos: "noun", en: "child / kid / young", tl: "bata", pills: ["noun / adjective"] },
    miingun: { word: "miingon", pos: "verb", en: "said / told", tl: "nagsabi / sinabi", pills: ["past", "root: ingón"] },
    niingun: { word: "niingon", pos: "verb", en: "said / told", tl: "nagsabi / sinabi", pills: ["past", "root: ingón"] },
    muingun: { word: "moingon", pos: "verb", en: "will say / says", tl: "magsasabi", pills: ["future", "root: ingón"] },
    // English/Spanish loanword traps where Wolff homographs would otherwise mislead
    lati: null, // handled contextually below (late vs calf)
  };

  function resolveFunctionWord(rawTok, foldTok, wordIdx, wordTokens, ctx) {
    const prevRaw = wordIdx > 0 ? wordTokens[wordIdx - 1] : "";
    const nextRaw = wordIdx < wordTokens.length - 1 ? wordTokens[wordIdx + 1] : "";
    const prevFold = foldWolff(prevRaw);
    const nextFold = foldWolff(nextRaw);
    const enLower = String(ctx.en || "").toLowerCase();
    const rawCleanLow = stripDiacritics(rawTok).toLowerCase();
    const rawNfd = String(rawTok || "").normalize("NFD");

    // ALL-CAPS health/general acronyms (prevent "TB" -> "tíbi" TV!)
    if (rawTok === "TB") {
      return { word: rawTok, pos: POS_INFO.noun, en: "tuberculosis (TB)", tl: "tuberkulosis", pills: ["medical acronym"] };
    }
    // Single-letter conjunction "o" ("or") vs "oo" ("yes")
    if (rawCleanLow === "o" && rawTok.length === 1) {
      return { word: rawTok, pos: POS_INFO.conjunction, en: "or", tl: "o", pills: ["conjunction"] };
    }
    if (rawCleanLow === "oo") {
      return { word: rawTok, pos: POS_INFO.particle, en: "yes", tl: "oo", pills: ["affirmative"] };
    }
    // Kinship "lolo" / "lólo" (grandfather) — protect against Wolff lùlù!
    if (foldTok === "lulu" && !rawNfd.includes("\u0300")) {
      return { word: rawTok, pos: POS_INFO.noun, en: "grandfather / grandpa", tl: "lolo", pills: ["kinship"], wolffHw: "lúlu", fromWolff: Boolean(ctx.preferWolff) };
    }
    // Linked "bátang" (young child, bátà + -ng) vs Wolff batang ("lie prostrate")
    if (foldTok === "batang" && (rawNfd.includes("\u0301") || /^(ang|sa|mga|usa|kining|kanang|kadtung|si|ni|maayung|gamayng|buutang|batang)$/.test(prevFold) || /^(lalaki|babayi|gamay|buutan|maayu|isug|abtik|bata|puya|masusu|iskwila)$/.test(nextFold))) {
      return { word: rawTok, pos: POS_INFO.noun, en: "child / young (+ linker -ng)", tl: "batang", pills: ["bátà + -ng"], wolffHw: "bátà", fromWolff: Boolean(ctx.preferWolff) };
    }
    // Contraction "sákong" = sa ákong ("in / on my")
    if (foldTok === "sakung" && /^(mga|kamut|balay|lawas|kasingkasing|kinabuhi|nawung|tiil|ulu|higala|pamilya|inahan|amahan|nanay|tatay|mama|papa)$/.test(nextFold)) {
      return { word: rawTok, pos: POS_INFO.contraction, en: "in / on my (sa + ákong)", tl: "sa aking", pills: ["sa + ákong"] };
    }
    // Context-aware trap: English "late" / "malate" vs Wolff "lati" (calf)
    if (rawCleanLow === "late" && /\blate\b/.test(enLower)) {
      return { word: rawTok, pos: POS_INFO.adjective, en: "late / tardy", tl: "huli", pills: ["English loanword"] };
    }
    if (rawCleanLow === "malate" && /\blate\b/.test(enLower)) {
      return { word: rawTok, pos: POS_INFO.verb, en: "be late / get delayed", tl: "mahuli", pills: ["ma- + late"] };
    }
    // Context-aware trap: "ate" ("older sister" vs Wolff "ati" hunt with dog)
    if (rawCleanLow === "ate") {
      return { word: rawTok, pos: POS_INFO.noun, en: "older sister", tl: "ate", pills: ["kinship"] };
    }
    // Context-aware trap: "natawhan" ("birth / birthday / birthplace" vs generic "person")
    if (foldTok === "natawhan") {
      const isBday = prevFold === "adlawng" || prevFold === "adlaw" || /\bbirthday\b/i.test(enLower);
      return {
        word: rawTok,
        pos: POS_INFO.noun,
        en: isBday ? "birth (adlaw’ng natawhan = birthday)" : "birth / birthplace / born",
        tl: "kapanganakan",
        pills: ["root: táwu"],
      };
    }
    // Context-aware trap: "grábe" ("extreme / intense / heavy" vs medical "in serious condition")
    if (foldTok === "grabi" && !/\b(serious condition|critical|ill|sick|hospital)\b/i.test(enLower)) {
      return {
        word: rawTok,
        pos: POS_INFO.adjective,
        en: "extreme / intense / heavy / very",
        tl: "grabe / matindi",
        pills: ["intensifier"],
      };
    }
    // Context-aware trap: "ingon" before demonstrative ("like / such as" vs verb "say")
    if (foldTok === "ingun" && ["ani", "ana", "niini", "niana", "niadtu", "adtu", "ning", "nang"].includes(nextFold)) {
      return {
        word: rawTok,
        pos: POS_INFO.preposition,
        en: "like / such as (with áni / ánà)",
        tl: "ganito / ganyan",
        pills: ["comparison"],
      };
    }
    // Context-aware trap: "human" ("after / finished / done" vs rare baseball "run for home")
    if (foldTok === "human" && !/\b(home run|run for home|baseball)\b/i.test(enLower)) {
      const isAfter = /\bafter\b/i.test(enLower) || (wordIdx < wordTokens.length - 1 && !["na", "pa"].includes(nextFold));
      return {
        word: rawTok,
        pos: isAfter ? POS_INFO.conjunction : POS_INFO.adjective,
        en: isAfter ? "after / once finished" : "finished / done / after",
        tl: isAfter ? "pagkatapos" : "tapos",
        pills: ["time / completion"],
      };
    }
    // Context-aware trap: "alas" before time numerals ("o'clock" vs "ace of cards")
    if (
      foldTok === "alas" &&
      (/^\d/.test(nextRaw) ||
        ["una", "dus", "tris", "kwatru", "singku", "sais", "says", "syiti", "siti", "utsu", "nwibi", "nuybi", "diyis", "unsi", "dusi", "midya"].includes(nextFold) ||
        /\b(o'clock|o’clock|a\.m\.|p\.m\.|am|pm|\d:\d\d|at\s+(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve))\b/i.test(enLower))
    ) {
      return {
        word: rawTok,
        pos: POS_INFO.adverb,
        en: "o’clock (telling time)",
        tl: "alas",
        pills: ["time expression"],
      };
    }
    // Context-aware trap: inflected "áyu" ("fix / repair") written with grave accent ("nag-ayò") vs Wolff "ayù" ("ask for trouble")
    if (
      ["nag-ayu", "mag-ayu", "giayu", "gipang-ayu", "napaayu", "pag-ayu", "ayuhun", "ayuha"].includes(foldTok) &&
      /\b(fix|repair|mend|restor|rebuilt|rebuild|fixed|repaired)\b/i.test(enLower)
    ) {
      const isPast = foldTok.startsWith("nag") || foldTok.startsWith("gi") || foldTok.startsWith("napa");
      const isNoun = foldTok.startsWith("pag");
      return {
        word: rawTok,
        pos: isNoun ? POS_INFO.noun : POS_INFO.verb,
        en: isNoun ? "repair / fixing" : isPast ? "fixed / repaired / is repairing" : "fix / repair",
        tl: isNoun ? "pag-aayos" : isPast ? "nag-ayos / inayos" : "mag-ayos / ayusin",
        pills: ["root: áyu"],
      };
    }
    // Context-aware trap: colloquial Cebuano "sud" (= sulod, "enter / inside")
    if (foldTok === "sud" && /\b(inside|enter|go in|come in|into|within|contain)\b/i.test(enLower)) {
      return {
        word: rawTok,
        pos: prevFold === "sa" ? POS_INFO.preposition : POS_INFO.verb,
        en: prevFold === "sa" ? "inside / within (short for sulud)" : "enter / go inside (short for sulud)",
        tl: prevFold === "sa" ? "loob" : "pumasok",
        pills: ["colloquial for sulud"],
      };
    }
    // Context-aware trap: "kompanya" ("company" vs Wolff "kampanya" campaign)
    if ((rawCleanLow === "kompanya" || rawCleanLow === "kompaniya") && /\bcompan/i.test(enLower)) {
      return { word: rawTok, pos: POS_INFO.noun, en: "company / business firm", tl: "kompanya", pills: ["Spanish loanword"] };
    }
    // Context-aware: "maayong" ("good" modifier in greetings & noun phrases vs verb "get better")
    if (foldTok === "maayung") {
      if (GREETING_TIME_NOUNS.has(nextFold) || !/\b(get better|improve|recover|heal)\b/i.test(enLower)) {
        return {
          word: rawTok,
          pos: POS_INFO.adjective,
          en: "good / fine / pleasant",
          tl: "magandang",
          pills: ["maáyu + -ng"],
        };
      }
    }

    // Context-aware kinship guards: máma (mother, NOT mute!), nánay (mother, NOT "voc"), pápa (father, NOT "voc")
    if (foldTok === "mama" && !rawNfd.includes("\u0300") && !/\b(mute|speechless|betel)\b/i.test(enLower)) {
      return { word: rawTok, pos: POS_INFO.noun, en: "mother / mom", tl: "nanay / mama", pills: ["kinship"], wolffHw: "máma₁", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (foldTok === "nanay" && !/\bcall\b.*\bmother\b/i.test(enLower)) {
      return { word: rawTok, pos: POS_INFO.noun, en: "mother / mom", tl: "nanay", pills: ["kinship"], wolffHw: "nánay", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (foldTok === "papa" && !rawNfd.includes("\u0300") && !/\b(pope|bite|chew)\b/i.test(enLower)) {
      return { word: rawTok, pos: POS_INFO.noun, en: "father / dad", tl: "tatay / papa", pills: ["kinship"], wolffHw: "pápa₁", fromWolff: Boolean(ctx.preferWolff) };
    }

    // Context-aware "kong" = ko + -ng ("I / my + linker", e.g. "Pinanggà kong pisò", "Gusto kong magdúlà") vs "kon/kung" ("if / when")
    if (rawCleanLow === "kong") {
      const sentStarts = ctx && Array.isArray(ctx.sentStarts) ? ctx.sentStarts : null;
      const isClauseInit = wordIdx === 0 || (sentStarts && sentStarts.includes(wordIdx));
      const prevTakesKoNg =
        /^(gustu|ganahan|kabalu|kahibalu|hibalu|mahibalu|nahibalu|pinangga|suud|amigu|amiga|higala|inahan|amahan|anak|bata|gyud|jud|gayud|tinuud|unta|sigi|pirmi|kanunay|angay|kinahanglan|lisud|sayun|dili|wala|wa|na|pa|man|ra|lang|bitaw|usab|sab|pud|sad|labi|daku|gamay|nindut|maayu|buutan)$/.test(prevFold) ||
        /^(nag|mag|na|ma|ni|mi|mu|naka|maka|gi)/.test(prevFold);
      const nextIsIfClause = /^(hilaw|hinug|ulahi|sayu|dili|wala|wa|may|naa|aduna|duna|ugaling|pananglitan)$/.test(nextFold) && !prevTakesKoNg;
      if (!isClauseInit && !nextIsIfClause && (prevTakesKoNg || (prevFold && !/^(ug|og|kay|apan|piru|bisan|nga|sa|ang|si|ni|o)$/.test(prevFold)))) {
        return {
          word: rawTok,
          pos: POS_INFO.pronoun,
          en: "I / my (+ linker -ng)",
          tl: "kong / aking",
          pills: ["ku + -ng"],
        };
      }
    }

    // Context-aware spoken Cebuano l<->w & l-deletion forms (story context prioritized over rare typographic Wolff homonyms!)
    const fullStoryCtx = `${enLower} ${wordTokens.join(" ").toLowerCase()} ${String(ctx.bookCtx || "").toLowerCase()} ${String(ctx.bookCeb || "").toLowerCase()} ${String(ctx.pageCeb || "").toLowerCase()}`;

    // 1. lálug <-> láwug / lawgan ("feed animals", NOT láwug "warp or bend" or lawig "pasture"!)
    if (/^(lawgan|gilawgan|lawgi|lawga|ilawug|gilawug|maglawug|naglawug|mulawug|nilawug|milawug|paglawug|makalawug|nakalawug|lawug)$/.test(foldTok) && !/\b(warp|bend|stiff|curve)\b/i.test(enLower)) {
      const isPast = /^(gi|nag|ni|mi|naka)/.test(foldTok);
      const isNoun = foldTok.startsWith("pag");
      const isCmd = /i$|a$/.test(foldTok) && !isPast;
      return {
        word: rawTok,
        pos: isNoun ? POS_INFO.noun : POS_INFO.verb,
        en: isNoun ? "feeding animals" : isPast ? "fed (animals)" : "feed (animals)",
        tl: isNoun ? "pagpapakain ng hayop" : isPast ? "pinakain (hayop)" : "pakainin (hayop)",
        pills: [
          ...(isCmd ? ["command"] : isPast ? ["past"] : !isNoun ? ["future / habitual"] : ["action noun"]),
          "root: lálug (spoken láwug)",
        ],
        wolffHw: "lálug",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }

    // 2. Causative paimnon / gipainom / painom ("give to drink / let drink", root: inúm)
    if (/^(paimnun|paimna|paimni|gipaimnun|gipainum|ipainum|nagpainum|magpainum|mupainum|nipainum|mipainum|pagpainum|painum)$/.test(foldTok)) {
      const isPast = /^(gi|nag|ni|mi)/.test(foldTok);
      const isNoun = foldTok.startsWith("pag");
      return {
        word: rawTok,
        pos: isNoun ? POS_INFO.noun : POS_INFO.verb,
        en: isNoun ? "giving something to drink" : isPast ? "gave to drink / watered" : "give to drink / let drink",
        tl: isNoun ? "pagpapainom" : isPast ? "pinainom" : "painumin",
        pills: ["causative", isPast ? "past" : !isNoun ? "future" : "action noun", "root: inúm"],
        wolffHw: "inúm",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }

    // 3. sulát <-> suwát ("write / letter", NOT Wolff suwat₁ "sneeze remark"!)
    if (/^(suwat|suwatan|suwati|suwata|gisuwat|gisuwatan|isuwat|nagsuwat|magsuwat|musuwat|nisuwat|misuwat|pagsuwat|makasuwat|nakasuwat)$/.test(foldTok) && !/\bsneez/i.test(enLower)) {
      const isPast = /^(gi|nag|ni|mi|naka)/.test(foldTok);
      const isNoun = foldTok.startsWith("pag") || (foldTok === "suwat" && /^(ang|sa|mga|ug|og|usa|iyang|akung|imung|ilang)$/.test(prevFold));
      return {
        word: rawTok,
        pos: isNoun ? POS_INFO.noun : POS_INFO.verb,
        en: foldTok === "pagsuwat" ? "writing" : isNoun ? "letter / writing" : isPast ? "wrote / was written" : "write",
        tl: foldTok === "pagsuwat" ? "pagsulat" : isNoun ? "sulat" : isPast ? "sumulat / isinulat" : "magsulat / isulat",
        pills: ["spoken l→w", "root: sulát"],
        wolffHw: "sulát",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }

    // 4. hulát <-> huwát ("wait / await", NOT Wolff huwat "whoa draft animal"!)
    if (/^(huwat|huwatan|huwati|huwata|gihuwat|gihuwatan|naghuwat|maghuwat|muhuwat|nihuwat|mihuwat|paghuwat|makahuwat|nakahuwat)$/.test(foldTok) && !/\b(whoa|draft animal|halt)\b/i.test(enLower)) {
      const isPast = /^(gi|nag|ni|mi|naka)/.test(foldTok);
      const isNoun = foldTok.startsWith("pag");
      return {
        word: rawTok,
        pos: isNoun ? POS_INFO.noun : POS_INFO.verb,
        en: isNoun ? "waiting" : isPast ? "waited / was waited for" : "wait / await",
        tl: isNoun ? "paghihintay" : isPast ? "naghintay / hinintay" : "maghintay / hintayin",
        pills: ["spoken l→w", "root: hulát"],
        wolffHw: "hulát",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }

    // 5. tigúlang <-> tigúwang ("old person / elder / elderly", NOT tígul "nipa palm tobacco leaf" or ulang "separate"!)
    if (foldTok === "tiguwang" || foldTok === "tiguwanga" || foldTok === "tiguwangun") {
      return {
        word: rawTok,
        pos: POS_INFO.noun,
        en: "old person / elder / elderly",
        tl: "matanda",
        pills: ["spoken l→w", "root: tigúlang"],
        wolffHw: "tigúlang",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }

    // 6. búlan <-> búwan ("moon / month", NOT Wolff búwan = ílis "replacement"!)
    if (foldTok === "buwan" || foldTok === "buwana" || foldTok === "buwanun") {
      const isMonth = /\b(month|january|february|march|april|may|june|july|august|september|october|november|december|usa ka|duha ka|tulu ka|matag|sunud|miagi|karung)\b/i.test(`${prevFold} ${enLower} ${String(ctx.pageCeb || "").toLowerCase()}`);
      return {
        word: rawTok,
        pos: POS_INFO.noun,
        en: isMonth ? "month / moon" : "moon / month",
        tl: "buwan",
        pills: ["spoken l→w", "root: búlan"],
        wolffHw: "búlan",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }

    // 7. pálung <-> páwung / pawng ("turn off / extinguish / go out / stall")
    if (/^(pawng|pawnga|pawngi|pawngun|pawngan|napawng|mapawng|gipawng|ipawng|nagpawng|magpawng|pagpawng|pawung|napawung|mapawung|gipawung)$/.test(foldTok)) {
      const isPast = /^(na|gi|nag)/.test(foldTok);
      const isNoun = foldTok.startsWith("pag");
      return {
        word: rawTok,
        pos: isNoun ? POS_INFO.noun : POS_INFO.verb,
        en: isNoun ? "turning off / extinguishing" : isPast ? "turned off / went out / stalled" : "turn off / extinguish",
        tl: isNoun ? "pagpatay ng ilaw" : isPast ? "namatay / pinatay" : "patayin",
        pills: ["spoken l→w", "root: pálung"],
        wolffHw: "pálung",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }

    // 8. hibaló <-> hibaw- / pahibaw ("know / find out / inform", NOT "I don't know" or báwì "take back"!)
    if (/^(nahibalu|nahibaw-an|nahibal-an|nahibaluan|mahibalu|mahibaw-an|mahibal-an|mahibaluan|kahibalu|kahibaw|kabalu|kabaw)$/.test(foldTok)) {
      // Protect "kábaw" (carabao / water buffalo) from "kabáw" (colloquial for kahibalo "know")!
      if (foldTok === "kabaw") {
        const isKnow = /^(dili|di|wala|wa|aku|ku|ka|ikaw|siya|kami|kita|sila|ba|na|pa|bisan)$/.test(prevFold) && !/^(ang|sa|mga|usa|ka|si|ni|kining|kanang|iyang|akung)$/.test(prevFold);
        if (!isKnow) {
          // fall through to carabao
        } else {
          return { word: rawTok, pos: POS_INFO.verb, en: "know / know how to", tl: "alam / marunong", pills: ["colloquial for kahibaló", "root: hibaló"] };
        }
      } else {
        const isPast = foldTok.startsWith("na");
        return {
          word: rawTok,
          pos: POS_INFO.verb,
          en: isPast ? "knew / found out / learned" : "know / find out / learn",
          tl: isPast ? "nalaman" : "malaman / alam",
          pills: [isPast ? "past" : "potential / state", "root: hibaló"],
          wolffHw: "hibaló",
          fromWolff: Boolean(ctx.preferWolff),
        };
      }
    }
    if (/^(pahibalu|pahibaw|ipahibalu|ipahibaw|gipahibalu|gipahibaw|nagpahibalu|nagpahibaw|magpahibalu|magpahibaw|mapahibaw-i|napahibaw-i|pahibaw-i|pahibaw-a|pahibaw-un|pahibaw-an|gipahibaw-an|mapahibal-an|napahibal-an)$/.test(foldTok)) {
      const isPast = /^(gi|nag|na)/.test(foldTok);
      return {
        word: rawTok,
        pos: POS_INFO.verb,
        en: isPast ? "informed / notified / announced" : "inform / notify / let know",
        tl: isPast ? "ipinaalam / binalitaan" : "ipaalam / abisuhan",
        pills: ["causative", "root: hibaló"],
        wolffHw: "hibaló",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }

    // 9. hulám <-> huwám ("borrow") & pahulám <-> pahuwám ("lend / allow to borrow")
    if (/^(pahuwam|pahuwaman|pahuwami|pahuwama|gipahuwam|gipahuwaman|ipahuwam|nagpahuwam|magpahuwam|mupahuwam|nipahuwam|mipahuwam|pagpahuwam|pahulam|pahulaman|pahulami|gipahulaman|gipahulam|ipahulam|nagpahulam|magpahulam)$/.test(foldTok)) {
      const isPast = /^(gi|nag|ni|mi)/.test(foldTok);
      const isNoun = foldTok.startsWith("pag");
      return {
        word: rawTok,
        pos: isNoun ? POS_INFO.noun : POS_INFO.verb,
        en: isNoun ? "lending" : isPast ? "lent / allowed to borrow" : "lend / allow to borrow",
        tl: isNoun ? "pagpapahiram" : isPast ? "pinahiram" : "ipahiram / magpahiram",
        pills: ["causative", "root: hulám"],
        wolffHw: "hulám",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }

    // 10. bálus <-> báwos / baws ("reciprocate / repay / get back at / reply", NOT báwas "deduct"!)
    if (/^(baws|bawus|mibaws|nibaws|mubaws|magbaws|nagbaws|gibawsan|bawsan|bawsi|pagbaws|makabaws|nakabaws)$/.test(foldTok) && !/\b(deduct|subtract|reduce)\b/i.test(enLower)) {
      const isPast = /^(mi|ni|nag|gi|naka)/.test(foldTok);
      const isNoun = foldTok.startsWith("pag");
      return {
        word: rawTok,
        pos: isNoun ? POS_INFO.noun : POS_INFO.verb,
        en: isNoun ? "repayment / reciprocating" : isPast ? "reciprocated / repaid / replied" : "reciprocate / repay / reply",
        tl: isNoun ? "pagganti / pagbawi" : isPast ? "gumanti / bumawi" : "gumanti / bumawi",
        pills: ["spoken l→w", "root: bálus"],
        wolffHw: "bálus",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }

    // 11. balángaw <-> bángaw ("rainbow", NOT bangaw "party with lots of food"!)
    if (foldTok === "bangaw" && !/\b(party|feast|banquet)\b/i.test(enLower)) {
      return {
        word: rawTok,
        pos: POS_INFO.noun,
        en: "rainbow",
        tl: "bahaghari",
        pills: ["spoken l-elision", "root: balángaw"],
        wolffHw: "balángaw",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }

    // 12. halúk <-> hawúk / hawkan ("kiss", NOT háwak "having influence"!)
    if (/^(gihawkan|hawkan|hawki|hawka|gihawukan|nihawuk|mihawuk|muhawuk|naghawuk|maghawuk|hawuk)$/.test(foldTok) && !/\b(influence|pull|waist)\b/i.test(enLower)) {
      const isPast = /^(gi|ni|mi|nag)/.test(foldTok);
      return {
        word: rawTok,
        pos: POS_INFO.verb,
        en: isPast ? "kissed / was kissed" : "kiss",
        tl: isPast ? "hinalikan / humalik" : "halikan / humalik",
        pills: ["spoken l→w", "root: halúk"],
        wolffHw: "halúk",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }

    // 13. túlug <-> tuwug / tug ("sleep", NOT nátù "we, us" or tu "carabao command"!)
    if (/^(natug|matug|katug|nagtug|magtug|pagtug|natuwug|matuwug|katuwug|tuwug)$/.test(foldTok)) {
      const isPast = foldTok.startsWith("na");
      const isNoun = foldTok.startsWith("pag") || foldTok === "katug";
      return {
        word: rawTok,
        pos: isNoun ? POS_INFO.noun : POS_INFO.verb,
        en: isNoun ? "sleep / sleeping" : isPast ? "slept / is asleep" : "sleep / go to sleep",
        tl: isNoun ? "pagtulog / antok" : isPast ? "natulog / tulog" : "matulog",
        pills: ["colloquial for túlug", "root: túlug"],
        wolffHw: "túlug",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }

    // 14. húlug <-> huwug / hug ("fall / drop", NOT "whoa horse" or hulu "strong in character"!)
    if (/^(nahug|mahug|gihug|ihug|nahuwug|mahuwug|gihuwug|ihuwug|huwug)$/.test(foldTok) && !/\b(whoa|horse|strong in character)\b/i.test(enLower)) {
      const isPast = /^(na|gi)/.test(foldTok);
      return {
        word: rawTok,
        pos: POS_INFO.verb,
        en: isPast ? "fell / dropped" : "fall / drop",
        tl: isPast ? "nahulog / inihulog" : "mahulog / ihulog",
        pills: ["colloquial for húlug", "root: húlug"],
        wolffHw: "húlug",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }

    // 15. búlag <-> búwag ("separate / part ways", NOT búla "ball"!)
    if (/^(buwag|nagbuwag|magbuwag|nibuwag|mibuwag|mubuwag|gibuwagan|buwagan|buwagi|pagbuwag)$/.test(foldTok)) {
      const isPast = /^(nag|ni|mi|gi)/.test(foldTok);
      const isNoun = foldTok.startsWith("pag");
      return {
        word: rawTok,
        pos: isNoun ? POS_INFO.noun : POS_INFO.verb,
        en: isNoun ? "separating / parting ways" : isPast ? "separated / parted ways" : "separate / part ways",
        tl: isNoun ? "paghihiwalay" : isPast ? "naghiwalay" : "maghiwalay",
        pills: ["spoken l→w", "root: búlag"],
        wolffHw: "búlag",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }

    // 16. huwás ("relieved / subside / sober up", NOT hulas "feel uneasy"!)
    if (/^(huwas|nahuwasan|mahuwasan|huwasan)$/.test(foldTok)) {
      const isPast = foldTok.startsWith("na");
      return {
        word: rawTok,
        pos: POS_INFO.verb,
        en: isPast ? "was relieved / subsided" : "be relieved / subside / recover",
        tl: isPast ? "nahimasmasan / gumaan" : "mahimasmasan / gumaan",
        pills: ["root: huwás"],
        wolffHw: "huwás",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }

    // 17. dalá <-> da ("bring / carry" in nagda, magda, gida, gada, pagda)
    if (/^(nagda|magda|gida|gada|pagda|nada|mada)$/.test(foldTok)) {
      const isPast = /^(nag|gi|ga|na)/.test(foldTok);
      const isNoun = foldTok.startsWith("pag");
      return {
        word: rawTok,
        pos: isNoun ? POS_INFO.noun : POS_INFO.verb,
        en: isNoun ? "bringing / carrying" : isPast ? "brought / is carrying" : "bring / carry",
        tl: isNoun ? "pagdadala" : isPast ? "nagdala / dinala" : "magdala",
        pills: ["colloquial for dalá", "root: dalá"],
        wolffHw: "dalá",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }

    // 18. kaláyu <-> kayu ("fire"), dálan <-> dan ("road"), púlung <-> pung ("word"), dúlù <-> duwò ("tip/end"), súlà <-> súwa ("viand"), káwus <-> kawo ("fetch water")
    if (foldTok === "kayu" && !/\b(very|much|wood|tree)\b/i.test(enLower)) {
      return { word: rawTok, pos: POS_INFO.noun, en: "fire", tl: "apoy", pills: ["colloquial for kaláyu", "root: kaláyu"], wolffHw: "kaláyu", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (foldTok === "dan" && /^(sa|ang|mga|niining|kanang|kadtung|gamayng|dakung|taas|lapad)$/.test(prevFold)) {
      return { word: rawTok, pos: POS_INFO.noun, en: "road / street / path", tl: "daan / kalsada", pills: ["colloquial for dálan", "root: dálan"], wolffHw: "dálan", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (foldTok === "pung" && !/\bmahjong\b/i.test(enLower) && /^(iyang|akung|imung|ilang|atung|amung|ang|sa|mga|matud)$/.test(prevFold)) {
      return { word: rawTok, pos: POS_INFO.noun, en: "word / saying / remark", tl: "salita / sabi", pills: ["colloquial for púlung", "root: púlung"], wolffHw: "púlung", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (foldTok === "duwu" && (rawNfd.includes("\u0302") || rawNfd.includes("\u0300"))) {
      return { word: rawTok, pos: POS_INFO.noun, en: "end / tip / edge", tl: "dulo", pills: ["spoken l→w", "root: dúlù"], wolffHw: "dúlù", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (foldTok === "suwa" && !/\b(citrus|lime|pomelo|chicken|terminal stem|cogon)\b/i.test(enLower) && (/\b(lami|kan-un|kan-on|isda|kaun|kaon|pagkaun|sud-an|lutu|luto|sabaw|rice|viand|dish|eat|meal|food|karon)\b/i.test(fullStoryCtx) || prevFold === "ang" || prevFold === "og" || prevFold === "ug")) {
      return { word: rawTok, pos: POS_INFO.noun, en: "viand / side dish eaten with rice", tl: "ulam", pills: ["spoken l→w", "root: súlà"], wolffHw: "súlà", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (/^(nagkawu|magkawu|nikawu|mikawu|mukawu|gikawu|pagkawu|kawu)$/.test(foldTok) && (/\b(tubig|atabay|baldi|balde|sapa|water|well|fetch|draw)\b/i.test(fullStoryCtx) || /^(nag|mag|ni|mi|mu|gi|pag)/.test(foldTok))) {
      const isPast = /^(nag|ni|mi|gi)/.test(foldTok);
      return { word: rawTok, pos: POS_INFO.verb, en: isPast ? "fetched / drew water" : "fetch / draw water", tl: isPast ? "nag-igib" : "mag-igib", pills: ["spoken variant", "root: káwus"], wolffHw: "káwus", fromWolff: Boolean(ctx.preferWolff) };
    }
    // 18b. Additional contextual guards audited across all 415 books & 5,000 cards
    if (rawCleanLow === "amen" && !/\b(admit|confess|wrong|mistake)\b/i.test(enLower)) {
      return { word: rawTok, pos: POS_INFO.interjection, en: "amen / so be it", tl: "amen / siya nawa", pills: ["prayer closing"] };
    }
    if (foldTok === "mata" && !/\b(estimate|inspect|measurement)\b/i.test(enLower)) {
      const isVerb = /^(mu|mi|ni|mag|nag|pag|na|ma|gi|ayaw|dili|wala|sayu)$/.test(prevFold) || /\b(wake|woke|awake)\b/i.test(enLower);
      return { word: rawTok, pos: isVerb ? POS_INFO.verb : POS_INFO.noun, en: isVerb ? "wake up / awaken" : "eye", tl: isVerb ? "gumising" : "mata", pills: [isVerb ? "verb" : "body part"], wolffHw: "mata", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (foldTok === "dahun" && !/^(mu|mi|ni|mag|nag)$/.test(prevFold) && !/\bgrow leaves\b/i.test(enLower)) {
      return { word: rawTok, pos: POS_INFO.noun, en: "leaf", tl: "dahon", pills: ["plant part"], wolffHw: "dáhun", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (foldTok === "langaw" && !/^(mu|mi|ni|mag|nag|gi)$/.test(prevFold) && !/\bswarm\b/i.test(enLower)) {
      return { word: rawTok, pos: POS_INFO.noun, en: "housefly / fly", tl: "langaw", pills: ["insect"], wolffHw: "lángaw", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (foldTok === "init" && !/^(gi|nag|mag)$/.test(prevFold) && !/\bexpose\b/i.test(enLower)) {
      const isNoun = /^(ug|og|ang|sa)$/.test(prevFold) && !/^(nga|kaayu|pa|na)$/.test(nextFold);
      return { word: rawTok, pos: isNoun ? POS_INFO.noun : POS_INFO.adjective, en: isNoun ? "heat / warmth" : "hot / warm", tl: isNoun ? "init" : "mainit", pills: [isNoun ? "noun" : "adjective"], wolffHw: "ínit", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (foldTok === "laag" && !/\b(roving|aimless)\b/i.test(enLower) && (/^(ug|og|mag|nag|mu|mi|ni|pag)$/.test(prevFold) || /\b(stroll|wander|hang out|go out)\b/i.test(enLower))) {
      return { word: rawTok, pos: POS_INFO.verb, en: "stroll / wander / go out for leisure", tl: "mamasyal / gumala", pills: ["root: láag"], wolffHw: "láag", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (/^(waswas|waswasan|giwaswasan|nagwaswas|magwaswas|pagwaswas)$/.test(foldTok) && !/\brip off\b/i.test(enLower)) {
      const isPast = /^(gi|nag)/.test(foldTok);
      return { word: rawTok, pos: POS_INFO.verb, en: isPast ? "rinsed (laundry / clothes)" : "rinse (laundry / clothes)", tl: isPast ? "binanlawan" : "banlawan", pills: ["root: waswas"], wolffHw: "waswas", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (/^(nagkawaykaway|magkawaykaway|nagkaway-kaway|mikaway|nikaway|nagkaway)$/.test(foldTok) && !/\btentacle\b/i.test(enLower)) {
      return { word: rawTok, pos: POS_INFO.verb, en: "waving / swaying back and forth", tl: "kumakaway / sumasayaw sa hangin", pills: ["root: kaway"], wolffHw: "kaway", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (/^(mapa-uswag|mapauswag|pag-uswag|paguswag|miuswag|niuswag|muuswag|nauswag|uswag)$/.test(foldTok) && !/\bupstairs\b/i.test(enLower)) {
      const isNoun = foldTok.startsWith("pag");
      return { word: rawTok, pos: isNoun ? POS_INFO.noun : POS_INFO.verb, en: isNoun ? "progress / advancement / development" : "progress / advance / improve", tl: isNoun ? "pag-unlad" : "umunlad / paunlarin", pills: ["root: uswag"], wolffHw: "uswag", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (/^(naghiwa|gihiwa|maghiwa|hiwaun|hiwaa|paghiwa)$/.test(foldTok) && !/\b(emotion|feelings|heart)\b/i.test(enLower)) {
      const isPast = /^(nag|gi)/.test(foldTok);
      const isNoun = foldTok.startsWith("pag");
      return { word: rawTok, pos: isNoun ? POS_INFO.noun : POS_INFO.verb, en: isNoun ? "slicing / cutting into pieces" : isPast ? "sliced / cut into pieces" : "slice / cut into pieces", tl: isNoun ? "paghiwa" : isPast ? "hiniwa / naghiwa" : "hiwain", pills: ["root: híwà"], wolffHw: "híwà", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (foldTok === "bawug" && !/\bwidow\b/i.test(enLower)) {
      return { word: rawTok, pos: POS_INFO.adjective, en: "curved / bent / arched", tl: "kurba / baluktot", pills: ["root: báwug"], wolffHw: "báwug", fromWolff: Boolean(ctx.preferWolff) };
    }
    if ((foldTok === "kaadlaw" || foldTok === "adlawng") && (prevFold === "usa" || /^(duminggu|lunis|martis|mirkulis|huwibis|birnis|sabadu|natawhan)$/.test(nextFold) || /\b(day|birthday)\b/i.test(enLower))) {
      return { word: rawTok, pos: POS_INFO.noun, en: foldTok === "adlawng" ? "day (+ linker -ng)" : "day (ka + adlaw)", tl: "araw", pills: ["root: adlaw"], wolffHw: "adlaw", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (foldTok === "balaw" && /\b(himungaan|manuk|hiniktan|sunuy|hen|rooster|chicken|feather|plumage)\b/i.test(fullStoryCtx)) {
      return { word: rawTok, pos: POS_INFO.adjective, en: "yellowish-brown / buff-colored (chicken plumage)", tl: "kulay-balaw (manok)", pills: ["fowl color"], wolffHw: "bálaw", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (foldTok === "sulud" && !/\bsent into a game\b/i.test(enLower)) {
      const isVerb = /^(mu|mi|ni|mag|nag|pag|ayaw)$/.test(prevFold) || nextFold === "sa" && wordIdx === 0;
      return { word: rawTok, pos: isVerb ? POS_INFO.verb : POS_INFO.noun, en: isVerb ? "enter / go inside" : "inside / within / contents", tl: isVerb ? "pumasok" : "loob / laman", pills: [isVerb ? "verb" : "location / noun"], wolffHw: "sulúd", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (foldTok === "palibut" && /^(sa|ang|mga|iyang|atung|amung|ilang|nindut|limpyu)$/.test(prevFold)) {
      return { word: rawTok, pos: POS_INFO.noun, en: "surroundings / environment / neighborhood", tl: "kapaligiran", pills: ["root: líbut"], wolffHw: "líbut", fromWolff: Boolean(ctx.preferWolff) };
    }

    // 19. High-frequency book & app contextual traps (nalípay, nakítà, nahímò, moadto, nagawas, ulan-úlan, dúwà, sáyaw, láwas, tábang, lámas, salída, dápat, masúta, kawatan, lakaw, sington)
    if (foldTok === "nalipay" || foldTok === "malipay") {
      const isPast = foldTok.startsWith("na");
      return {
        word: rawTok,
        pos: POS_INFO.verb,
        en: isPast ? "felt happy / rejoiced / was glad" : "will be happy / rejoice / be glad",
        tl: isPast ? "natuwa / nasiyahan" : "matutuwa / masisiyahan",
        pills: [isPast ? "past / state" : "future / state", "root: lípay"],
        wolffHw: "lípay",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }
    if (foldTok === "nakita" || foldTok === "makita") {
      const isPast = foldTok.startsWith("na");
      return {
        word: rawTok,
        pos: POS_INFO.verb,
        en: isPast ? "saw / was seen / found" : "can see / will be seen / visible",
        tl: isPast ? "nakita" : "makikita",
        pills: [isPast ? "past / potential" : "potential / future", "root: kítà"],
        wolffHw: "kítà",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }
    if (foldTok === "nahimu" || foldTok === "mahimu") {
      const isPast = foldTok.startsWith("na");
      return {
        word: rawTok,
        pos: POS_INFO.verb,
        en: isPast ? "became / was made / happened" : "can / may / will become / is possible",
        tl: isPast ? "naging / nagawa" : "maaari / magiging",
        pills: [isPast ? "past" : "potential / future", "root: hímu"],
        wolffHw: "hímu",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }
    if (foldTok === "muadtu" || foldTok === "miadtu" || (foldTok === "niadtu" && !/\b(that|back then|ago|when)\b/i.test(enLower) && (/^(siya|sila|kami|kita|aku|ku|ka|ikaw|si|sa|sila|ang)$/.test(prevFold) || /^(siya|sila|kami|kita|aku|ku|ka|si|sa|didtu|ngadtu)$/.test(nextFold)))) {
      const isPast = foldTok.startsWith("mi") || foldTok.startsWith("ni");
      return {
        word: rawTok,
        pos: POS_INFO.verb,
        en: isPast ? "went (to a place)" : "will go / goes (to a place)",
        tl: isPast ? "pumunta" : "pupunta",
        pills: ["doer focus", isPast ? "past" : "future", "root: adtu"],
        wolffHw: "adtu",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }
    if (foldTok === "nagawas") {
      return {
        word: rawTok,
        pos: POS_INFO.verb,
        en: "came out / emerged / went out",
        tl: "lumabas",
        pills: ["past", "root: gawás"],
        wolffHw: "gawás",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }
    if ((foldTok === "ulan-ulan" || foldTok === "uwan-uwan") && !/\bfish\b/i.test(enLower)) {
      return {
        word: rawTok,
        pos: POS_INFO.noun,
        en: "light rain / drizzle / little rain",
        tl: "ambon / ulan-ulan",
        pills: ["reduplicated", "root: ulán"],
        wolffHw: "ulán",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }
    if (/^(duwa|dula|nagduwa|magduwa|muduwa|niduwa|miduwa|makigduwa|nakigduwa|nagdula|magdula|mudula|nidula|midula|makigdula|nakigdula)$/.test(foldTok) && !/\b(gambl|shy animal|pull something on)\b/i.test(enLower)) {
      const isPast = /^(nag|ni|mi|nakig)/.test(foldTok);
      const isNoun = (foldTok === "duwa" || foldTok === "dula") && /^(ang|sa|mga|ug|og|usa|iyang|akung|imung|atung|amung|ilang)$/.test(prevFold) && !/^(mu|mi|ni|mag|nag|pag|makig|nakig)$/.test(prevFold);
      return {
        word: rawTok,
        pos: isNoun ? POS_INFO.noun : POS_INFO.verb,
        en: isNoun ? "game / play" : isPast ? "played / is playing" : "play / play a game",
        tl: isNoun ? "laro" : isPast ? "naglaro / naglalaro" : "maglaro",
        pills: [foldTok.includes("w") ? "spoken l→w" : isNoun ? "noun" : "verb", "root: dúlà"],
        wolffHw: "dúlà",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }
    if (/^(nisayaw|misayaw|musayaw|nagsayaw|magsayaw|isayaw|sayaw)$/.test(foldTok) && !/\b(swift|collocalia|bird)\b/i.test(enLower)) {
      const isPast = /^(ni|mi|nag)/.test(foldTok);
      const isNoun = foldTok === "sayaw" && /^(ang|sa|mga|usa|iyang|akung|imung)$/.test(prevFold);
      return {
        word: rawTok,
        pos: isNoun ? POS_INFO.noun : POS_INFO.verb,
        en: isNoun ? "dance" : isPast ? "danced / is dancing" : "dance",
        tl: isNoun ? "sayaw" : isPast ? "sumayaw" : "sumayaw",
        pills: ["root: sayáw"],
        wolffHw: "sayáw",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }
    if (foldTok === "lawas" && !/\b(internode|plant stem|node)\b/i.test(enLower)) {
      return {
        word: rawTok,
        pos: POS_INFO.noun,
        en: "body (of a person or animal)",
        tl: "katawan",
        pills: ["noun"],
        wolffHw: "lawas",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }
    if (foldTok === "tabang" && !/\b(gaff|fishhook|fishline)\b/i.test(enLower)) {
      const isNoun = /^(ang|sa|mga|ug|og|daku|dakug|gamay|usa|iyang|akung|imung|walay|way|may|naay)$/.test(prevFold);
      return {
        word: rawTok,
        pos: isNoun ? POS_INFO.noun : POS_INFO.verb,
        en: isNoun ? "help / assistance / aid" : "help / assist / give a hand",
        tl: "tulong",
        pills: [isNoun ? "noun" : "verb / noun"],
        wolffHw: "tabáng",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }
    if (foldTok === "lamas" && !/\b(rinse|wash)\b/i.test(enLower)) {
      return {
        word: rawTok,
        pos: POS_INFO.noun,
        en: "spices / seasoning / ingredients",
        tl: "pampalasa / rekado",
        pills: ["cooking"],
        wolffHw: "lamas",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }
    if (foldTok === "salida" && !/\b(brisk|sales)\b/i.test(enLower)) {
      return {
        word: rawTok,
        pos: POS_INFO.noun,
        en: "show / movie / screening / performance",
        tl: "palabas",
        pills: ["noun"],
        wolffHw: "salída₁",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }
    if (foldTok === "dapat" && !/\b(touch|contact|apply|material|house)\b/i.test(enLower) && (/^(dili|di|ka|ikaw|aku|ku|siya|kami|kita|kamu|sila|nga|ang|kay|nga)$/.test(prevFold) || /^(nga|ma|na|mu|mi|ni|mag|nag|buhat|himu|amping|tuun|kaun|paminaw|dili)$/.test(nextFold) || /\b(should|must|ought)\b/i.test(enLower))) {
      return {
        word: rawTok,
        pos: POS_INFO.adverb,
        en: "should / ought to / must",
        tl: "dapat",
        pills: ["obligation / advice"],
      };
    }
    if (/^(masuta|nasuta|gisuta|sutaun|sutaa|pagsuta)$/.test(foldTok) && !/\bgroom\b/i.test(enLower)) {
      const isPast = /^(na|gi)/.test(foldTok);
      const isNoun = foldTok.startsWith("pag");
      return {
        word: rawTok,
        pos: isNoun ? POS_INFO.noun : POS_INFO.verb,
        en: isNoun ? "verification / finding out" : isPast ? "verified / ascertained / found out" : "ascertain / verify / determine",
        tl: isNoun ? "pagtiyak / pag-alam" : isPast ? "natiyak / napag-alaman" : "tiyakin / alamin",
        pills: ["root: sútà"],
        wolffHw: "sútà",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }
    if (foldTok === "kawatan" && (/^(ang|mga|sa|ug|og|ka|usa|duha|tulu|walay|way|may|naay|adunay|dunay|kining|kanang|kadtung)$/.test(prevFold) || /\b(thief|thieves|burglar|robber)\b/i.test(enLower))) {
      return {
        word: rawTok,
        pos: POS_INFO.noun,
        en: "thief / burglar",
        tl: "magnanakaw",
        pills: ["root: káwat"],
        wolffHw: "káwat",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }
    if (foldTok === "lakaw" && (/^(mu|mi|ni|mag|nag|pag|ayaw|gustu|ganahan|pwidi|puidi|dili|di)$/.test(prevFold) || /\b(walk|leave|go)\b/i.test(enLower))) {
      return {
        word: rawTok,
        pos: POS_INFO.verb,
        en: "walk / leave / go",
        tl: "lumakad / umalis",
        pills: ["t↔w variant of lakát"],
        wolffHw: "lakaw",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }
    if (/^(singtun|gisingut|nagsingut|magsingut|pagsingut)$/.test(foldTok)) {
      const isPast = /^(gi|nag)/.test(foldTok);
      return {
        word: rawTok,
        pos: POS_INFO.verb,
        en: isPast ? "sweated / is sweating" : "sweat / perspire",
        tl: isPast ? "pinawisan" : "pawisan",
        pills: ["root: singút"],
        wolffHw: "singút",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }

    // 20. Full 415-book contextual & spoken-Cebuano audit fixes
    // Single-letter multiple-choice quiz labels (a., b., c., d.) must not match random Wolff affixes like pan-
    if (/^[a-d]$/i.test(rawCleanLow) && /\b(pangutana|question|letter|circle|pilii|tubag|answer|direction)\b/i.test(fullStoryCtx)) {
      return {
        word: rawTok,
        pos: POS_INFO.particle,
        en: `choice ${rawCleanLow.toUpperCase()} (multiple-choice label)`,
        tl: `pagpipilian ${rawCleanLow.toUpperCase()}`,
        pills: ["quiz option"],
      };
    }
    // dágan (spoken l-deletion of dalágan = run)
    if (/^(dagan|mudagan|midagan|nidagan|nagdagan|magdagan|nadagan|pagdagan|makadagan|nakadagan|dagana|daganan|nagadagan)$/.test(foldTok)) {
      const isPast = /^(mi|ni|nag|na|naka)/.test(foldTok);
      const isNoun = foldTok.startsWith("pag");
      return {
        word: rawTok,
        pos: isNoun ? POS_INFO.noun : POS_INFO.verb,
        en: isNoun ? "running" : isPast ? "ran / is running" : "run / will run",
        tl: isNoun ? "pagtakbo" : isPast ? "tumakbo / tumatakbo" : "tumakbo / tatakbo",
        pills: ["spoken l-elision", "root: dalágan"],
        wolffHw: "dalágan",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }
    // kaugalíngon / kaugalíngong ("self / oneself / own", NOT ugáling ". = gánì"!)
    if (foldTok === "kaugalingun" || foldTok === "kaugalingung") {
      return {
        word: rawTok,
        pos: foldTok.endsWith("g") ? POS_INFO.adjective : POS_INFO.noun,
        en: foldTok.endsWith("g") ? "own / personal (+ linker)" : "self / oneself / own",
        tl: foldTok.endsWith("g") ? "sariling" : "sarili",
        pills: [foldTok.endsWith("g") ? "kaugalíngun + -g" : "reflexive / possessive"],
        wolffHw: "kaugalíngun",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }
    if (foldTok === "ugaling") {
      return {
        word: rawTok,
        pos: POS_INFO.particle,
        en: "however / in case / if by chance / indeed",
        tl: "gayunman / sakali / nga",
        pills: ["particle"],
        wolffHw: "ugáling",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }
    // pamaagi ("way / method / means", NOT báag "become embers"!)
    if (foldTok === "pamaagi" || foldTok === "pamaaging") {
      return {
        word: rawTok,
        pos: POS_INFO.noun,
        en: "way / method / means",
        tl: "paraan",
        pills: ["root: ági"],
        wolffHw: "ági",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }
    // pasaylo ("forgive / pardon", NOT saylu "pass by beyond somewhere"!)
    if (/^(pasaylu|pasaylua|pasayluun|pasaylui|gipasaylu|nagpasaylu|magpasaylu|pagpasaylu|mapasaylu|napasaylu|makapasaylu|nakapasaylu)$/.test(foldTok)) {
      const isPast = /^(gi|nag|na)/.test(foldTok);
      const isNoun = foldTok.startsWith("pag") || (foldTok === "pasaylu" && /^(ang|sa|ug|og|iyang|akung|imung)$/.test(prevFold));
      return {
        word: rawTok,
        pos: isNoun ? POS_INFO.noun : POS_INFO.verb,
        en: isNoun ? "forgiveness / pardon" : isPast ? "forgave / was forgiven" : "forgive / pardon",
        tl: isNoun ? "pagpapatawad" : isPast ? "pinatawad / nagpatawad" : "patawarin / magpatawad",
        pills: ["root: pasaylo"],
        wolffHw: "pasaylu",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }
    // pakítà ("show / display / reveal", NOT kita "we, us"!)
    if (/^(pakita|nagpakita|magpakita|gipakita|ipakita|pagpakita|makapakita|nakapakita|mipakita|nipakita|mupakita|pakit-a|pakit-un|pakit-i|gipakit-an)$/.test(foldTok)) {
      const isPast = /^(nag|gi|naka|mi|ni)/.test(foldTok);
      const isNoun = foldTok.startsWith("pag");
      return {
        word: rawTok,
        pos: isNoun ? POS_INFO.noun : POS_INFO.verb,
        en: isNoun ? "showing / displaying" : isPast ? "showed / displayed / revealed" : "show / display / reveal",
        tl: isNoun ? "pagpapakita" : isPast ? "ipinakita / nagpakita" : "ipakita / magpakita",
        pills: ["causative", "root: kítà"],
        wolffHw: "kítà",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }
    // panggà ("love dearly / cherish / beloved", NOT ga "short for sangga"!)
    if (/^(pangga|gipangga|pagpangga|pinangga|nagpangga|magpangga|panggaun|panggaa|mapanggaun)$/.test(foldTok)) {
      const isNoun = foldTok.startsWith("pag");
      const isAdj = foldTok === "pinangga" || foldTok === "mapanggaun";
      return {
        word: rawTok,
        pos: isNoun ? POS_INFO.noun : isAdj ? POS_INFO.adjective : POS_INFO.verb,
        en: isNoun ? "deep love / tender care / affection" : foldTok === "pinangga" ? "beloved / dearly loved / cherished" : foldTok === "mapanggaun" ? "loving / affectionate / caring" : foldTok.startsWith("gi") || foldTok.startsWith("nag") ? "loved dearly / cherished" : "love dearly / cherish",
        tl: isNoun ? "pagmamahal / pag-aaruga" : foldTok === "pinangga" ? "minamahal" : foldTok === "mapanggaun" ? "mapagmahal" : "mahalin nang labis",
        pills: ["root: panggà"],
        wolffHw: "panggà",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }
    // tan-aw ("look at / watch / see", NOT idiomatic "wait and see what turns out"!)
    if (/^(tan-aw|tan-awa|tan-awun|tan-awi|gitan-aw|nagtan-aw|magtan-aw|nagatan-aw|mitan-aw|nitan-aw|mutan-aw|pagtan-aw|makatan-aw|nakatan-aw)$/.test(foldTok) && !/\bwait and see\b/i.test(enLower)) {
      const isPast = /^(gi|nag|mi|ni|naka)/.test(foldTok);
      const isNoun = foldTok.startsWith("pag");
      return {
        word: rawTok,
        pos: isNoun ? POS_INFO.noun : POS_INFO.verb,
        en: isNoun ? "looking / watching / view" : isPast ? "looked at / watched / saw" : "look at / watch / see",
        tl: isNoun ? "pagtingin / panonood" : isPast ? "tumingin / nanood / tiningnan" : "tingnan / manood",
        pills: ["root: tan-aw"],
        wolffHw: "tan-aw",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }
    // unsang / naunsa / maunsa ("what / what happened", NOT bare "interrogative"!)
    if (foldTok === "unsang" || foldTok === "naunsa" || foldTok === "maunsa") {
      return {
        word: rawTok,
        pos: foldTok === "unsang" ? POS_INFO.pronoun : POS_INFO.verb,
        en: foldTok === "unsang" ? "what / which (+ linker -ng)" : foldTok === "naunsa" ? "what happened / what became of" : "what will happen to",
        tl: foldTok === "unsang" ? "anong" : foldTok === "naunsa" ? "anong nangyari" : "anong mangyayari",
        pills: ["question word", "root: unsa"],
        wolffHw: "unsa",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }
    // sakto / saktong ("correct / right / exact / enough", NOT "short for iksaktu"!)
    if (foldTok === "saktu" || foldTok === "saktung") {
      return {
        word: rawTok,
        pos: POS_INFO.adjective,
        en: foldTok.endsWith("g") ? "correct / right / proper / exact (+ linker)" : "correct / right / exact / enough",
        tl: foldTok.endsWith("g") ? "tamang / wastong" : "tama / eksakto / sapat",
        pills: ["Spanish loanword", "root: iksaktu"],
        wolffHw: "iksaktu",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }
    // tika / gud / ron / nata
    if (foldTok === "tika") {
      return { word: rawTok, pos: POS_INFO.pronoun, en: "I ... you (subject 'I' + object 'you')", tl: "kita (ako sa iyo)", pills: ["ta + ikaw", "pronoun"] };
    }
    if (foldTok === "gud") {
      return { word: rawTok, pos: POS_INFO.particle, en: "really / indeed / after all (emphatic particle)", tl: "talaga / nga / naman", pills: ["emphatic particle"] };
    }
    if (foldTok === "run" && !/\b(run|running)\b/i.test(enLower)) {
      return { word: rawTok, pos: POS_INFO.adverb, en: "now / today (short for karon)", tl: "ngayon", pills: ["colloquial for karun"], wolffHw: "karun", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (foldTok === "nata" && !/\b(wish|hope|coconut gel)\b/i.test(enLower)) {
      return { word: rawTok, pos: POS_INFO.contraction, en: "already + we / let's ... now (na + ta)", tl: "na tayo", pills: ["na + ta", "contraction"] };
    }
    // kabáhin ("about / regarding / concerning")
    if (foldTok === "kabahin" && !/\b(share|partner|portion|inheritance)\b/i.test(enLower)) {
      return { word: rawTok, pos: POS_INFO.preposition, en: "about / regarding / concerning", tl: "tungkol sa", pills: ["preposition"], wolffHw: "báhin", fromWolff: Boolean(ctx.preferWolff) };
    }
    // pag-usab ("again / once more", NOT "and"!)
    if (foldTok === "pag-usab" || foldTok === "pagusab") {
      return { word: rawTok, pos: POS_INFO.adverb, en: "again / once more / changing", tl: "muli / ulit", pills: ["root: usáb"], wolffHw: "usáb", fromWolff: Boolean(ctx.preferWolff) };
    }
    // babáye / babáyi / baye ("woman / girl / female", NOT "female animal or plant"!)
    if (foldTok === "babayi" || foldTok === "babaying" || foldTok === "bayi") {
      return { word: rawTok, pos: POS_INFO.noun, en: foldTok.endsWith("g") ? "female / woman / girl (+ linker)" : "woman / girl / female", tl: "babae", pills: ["noun"], wolffHw: "babáyi", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (foldTok === "gak") {
      return { word: rawTok, pos: POS_INFO.interjection, en: "croak (sound of a frog)", tl: "kokak (tunog ng palaka)", pills: ["sound effect"] };
    }
    if (foldTok === "tukk") {
      return { word: rawTok, pos: POS_INFO.interjection, en: "knock / cluck / crunch (sound effect)", tl: "tunog ng katok / kagat", pills: ["sound effect"] };
    }
    if (foldTok === "rin" && !/\b(reign|rain)\b/i.test(enLower)) {
      return { word: rawTok, pos: POS_INFO.particle, en: "also / too (Tagalog)", tl: "rin / din", pills: ["Tagalog"] };
    }
    // mahadlok / nahadlok ("be afraid / scared", NOT "scare someone"!)
    if (foldTok === "mahadluk" || foldTok === "nahadluk") {
      const isPast = foldTok.startsWith("na");
      return { word: rawTok, pos: POS_INFO.verb, en: isPast ? "was afraid / got scared" : "be afraid / get scared", tl: isPast ? "natakot" : "matakot", pills: [isPast ? "past / state" : "future / state", "root: hadluk"], wolffHw: "hadluk", fromWolff: Boolean(ctx.preferWolff) };
    }
    // andam ("ready / prepared / prepare", NOT "preparation for a banquet"!)
    if (/^(andam|nag-andam|mag-andam|giandam|pag-andam|andama|andamun|naandam|maandam)$/.test(foldTok)) {
      const isPast = /^(nag|gi|na)/.test(foldTok);
      const isNoun = foldTok.startsWith("pag");
      const isAdj = foldTok === "andam" && !/^(mu|mi|ni|mag|nag|pag)$/.test(prevFold);
      return {
        word: rawTok,
        pos: isNoun ? POS_INFO.noun : isAdj ? POS_INFO.adjective : POS_INFO.verb,
        en: isNoun ? "preparation / preparing" : isAdj ? "ready / prepared" : isPast ? "prepared / got ready" : "prepare / get ready",
        tl: isNoun ? "paghahanda" : isAdj ? "handa" : isPast ? "naghanda / inihanda" : "maghanda / ihanda",
        pills: ["root: andam"],
        wolffHw: "andam",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }
    // umahan ("farm / field")
    if (foldTok === "umahan") {
      return { word: rawTok, pos: POS_INFO.noun, en: "farm / agricultural field", tl: "bukid / sakahan", pills: ["root: umá"], wolffHw: "umá", fromWolff: Boolean(ctx.preferWolff) };
    }
    // tabánog, sanínà, parého, amígas, kalsáda, tsinélas, sarado/gisirádo
    if (foldTok === "tabanug") {
      return { word: rawTok, pos: POS_INFO.noun, en: "kite", tl: "saranggola", pills: ["toy / noun"], wolffHw: "tabánug", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (foldTok === "sanina" || foldTok === "sinina") {
      return { word: rawTok, pos: POS_INFO.noun, en: "clothes / shirt / dress", tl: "damit", pills: ["noun"], wolffHw: "sinínà", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (foldTok === "parihu" || foldTok === "parihas" || foldTok === "pariha") {
      return { word: rawTok, pos: POS_INFO.adjective, en: "same / alike / equal / both", tl: "pareho / magkatulad", pills: ["Spanish loanword"], wolffHw: "paríhu", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (foldTok === "amigas" || foldTok === "ulmigas" || foldTok === "hulmigas") {
      return { word: rawTok, pos: POS_INFO.noun, en: "ant", tl: "langgam", pills: ["insect"], wolffHw: "hulmígas", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (foldTok === "kalsada" || foldTok === "karsada") {
      return { word: rawTok, pos: POS_INFO.noun, en: "street / road", tl: "kalsada / daan", pills: ["Spanish loanword"], wolffHw: "karsáda", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (foldTok === "tsinilas" || foldTok === "sinilas") {
      return { word: rawTok, pos: POS_INFO.noun, en: "slippers / flip-flops", tl: "tsinelas", pills: ["Spanish loanword"], wolffHw: "sinílas", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (/^(saradu|siradu|gisiradu|isiradu|nagsiradu|magsiradu|nasiradu|masiradu)$/.test(foldTok)) {
      const isPast = /^(gi|nag|na)/.test(foldTok);
      const isAdj = foldTok === "saradu" || foldTok === "siradu";
      return { word: rawTok, pos: isAdj ? POS_INFO.adjective : POS_INFO.verb, en: isAdj ? "closed / shut" : isPast ? "closed / shut" : "close / shut", tl: isAdj ? "sarado" : isPast ? "isinara" : "isara", pills: ["Spanish loanword"], wolffHw: "sira", fromWolff: Boolean(ctx.preferWolff) };
    }
    // nakapuntos / puntos, karakter, pancit, gipasulod, nasudnon(g), kámay, atubángan, gabíe
    if ((foldTok === "nakapuntus" || foldTok === "makapuntus" || foldTok === "puntus") && !/\bmahjong\b/i.test(enLower)) {
      const isVerb = foldTok.startsWith("naka") || foldTok.startsWith("maka");
      return { word: rawTok, pos: isVerb ? POS_INFO.verb : POS_INFO.noun, en: foldTok === "nakapuntus" ? "scored a point" : foldTok === "makapuntus" ? "can score a point" : "point / score", tl: isVerb ? "nakapuntos / makapuntos" : "puntos", pills: ["sports / game"], wolffHw: "puntus", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (foldTok === "karaktir" && !/\bmahjong\b/i.test(enLower)) {
      return { word: rawTok, pos: POS_INFO.noun, en: "character (in a story) / personal character", tl: "tauhan / karakter", pills: ["noun"] };
    }
    if (foldTok === "pancit" || foldTok === "pansit") {
      return { word: rawTok, pos: POS_INFO.noun, en: "pancit / Filipino stir-fried noodles", tl: "pansit", pills: ["Filipino dish"], wolffHw: "pansit", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (/^(gipasulud|ipasulud|pasulud|nasulud|masulud|misulud|nisulud|musulud|nagsulud|magsulud)$/.test(foldTok) && !/\bgame\b/i.test(enLower)) {
      const isCaus = foldTok.includes("pasulud");
      const isPast = /^(gi|na|mi|ni|nag)/.test(foldTok);
      return {
        word: rawTok,
        pos: POS_INFO.verb,
        en: isCaus ? (isPast ? "let in / sent inside / brought inside" : "let in / send inside / put inside") : isPast ? "entered / went inside / fit inside" : "enter / go inside / fit inside",
        tl: isCaus ? (isPast ? "pinapasok / ipinasok" : "papasukin / ipasok") : isPast ? "pumasok" : "pumasok",
        pills: [isCaus ? "causative" : "verb", "root: sulúd"],
        wolffHw: "sulúd",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }
    if (foldTok === "nasudnun" || foldTok === "nasudnung") {
      return { word: rawTok, pos: POS_INFO.adjective, en: foldTok.endsWith("g") ? "national (+ linker)" : "national", tl: foldTok.endsWith("g") ? "pambansang" : "pambansa", pills: ["root: násud"], wolffHw: "násud", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (foldTok === "kamay" && /\b(sugar|sweet|muscovado|tam-is|tubo|sugarcane|kalamay|coffee|kape|biko)\b/i.test(fullStoryCtx)) {
      return { word: rawTok, pos: POS_INFO.noun, en: "brown sugar / muscovado sugar", tl: "asukal na pula / maskobado", pills: ["food / ingredient"], wolffHw: "kamay", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (foldTok === "atubangan") {
      return { word: rawTok, pos: POS_INFO.noun, en: "front / in front of / presence", tl: "harapan", pills: ["location", "root: atúbang"], wolffHw: "atúbang", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (foldTok === "gabii" && !/\bgood evening\b/i.test(enLower)) {
      return { word: rawTok, pos: POS_INFO.noun, en: "night / evening", tl: "gabi", pills: ["time of day"], wolffHw: "gabíi", fromWolff: Boolean(ctx.preferWolff) };
    }
    // Apostrophe contractions siya'g, níya'g & regional/book words
    if (rawCleanLow === "siya'g" || rawCleanLow === "siya’g") {
      return { word: rawTok, pos: POS_INFO.contraction, en: "he / she + a / some (siya + ug)", tl: "siya ng", pills: ["siya + ug"] };
    }
    if (rawCleanLow === "niya'g" || rawCleanLow === "niya’g") {
      return { word: rawTok, pos: POS_INFO.contraction, en: "by him / her + a / some (niya + ug)", tl: "niya ng", pills: ["niya + ug"] };
    }
    if (foldTok === "panginabuhian") {
      return { word: rawTok, pos: POS_INFO.noun, en: "livelihood / means of living", tl: "kabuhayan", pills: ["root: búhì"], wolffHw: "búhì", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (foldTok === "katagibarangay") {
      return { word: rawTok, pos: POS_INFO.noun, en: "fellow barangay residents / neighbors", tl: "kabarangay", pills: ["ka-tagi- + barangay"] };
    }
    if (foldTok === "pagpamahulay") {
      return { word: rawTok, pos: POS_INFO.noun, en: "resting / taking a break", tl: "pagpapahinga", pills: ["root: pahúlay"], wolffHw: "pahúlay", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (foldTok === "nag-inatubangay") {
      return { word: rawTok, pos: POS_INFO.verb, en: "facing each other", tl: "magkaharap / nagkaharapan", pills: ["reciprocal", "root: atúbang"], wolffHw: "atúbang", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (foldTok === "magpulihanay" || foldTok === "nagpulihanay") {
      return { word: rawTok, pos: POS_INFO.verb, en: foldTok.startsWith("nag") ? "took turns" : "take turns", tl: foldTok.startsWith("nag") ? "nagsalitan" : "magsalitan", pills: ["reciprocal", "root: púli"], wolffHw: "púli", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (foldTok === "ara" && rawNfd.includes("\u0300")) {
      return { word: rawTok, pos: POS_INFO.adverb, en: "there (near you) / right there", tl: "diyan / nariyan", pills: ["regional variant of dihà"] };
    }
    if (foldTok === "ukbun") {
      return { word: rawTok, pos: POS_INFO.verb, en: "open / lift open", tl: "buksan", pills: ["root: úkab"], wolffHw: "úkab", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (foldTok === "matupngan") {
      return { word: rawTok, pos: POS_INFO.verb, en: "be matched / be equaled", tl: "mapantayan", pills: ["root: túpung"], wolffHw: "túpung", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (rawCleanLow === "galilea") {
      return { word: rawTok, pos: POS_INFO.proper, en: "Galilee (biblical region in northern Israel)", tl: "Galilea", pills: ["place name"], isProperNoun: true };
    }
    if (foldTok === "kahit" && /\b(even if|although|tagalog)\b/i.test(fullStoryCtx)) {
      return { word: rawTok, pos: POS_INFO.conjunction, en: "even if / although (Tagalog)", tl: "kahit", pills: ["Tagalog"] };
    }
    if (foldTok === "hindi" && /\b(not|no|tagalog)\b/i.test(fullStoryCtx)) {
      return { word: rawTok, pos: POS_INFO.particle, en: "not / no (Tagalog)", tl: "hindi", pills: ["Tagalog"] };
    }
    if (foldTok === "tayu" && /\b(we|us|let's|tagalog)\b/i.test(fullStoryCtx)) {
      return { word: rawTok, pos: POS_INFO.pronoun, en: "we / us (inclusive, Tagalog)", tl: "tayo", pills: ["Tagalog"] };
    }
    if (foldTok === "pang" && wordIdx < wordTokens.length - 1) {
      return { word: rawTok, pos: POS_INFO.preposition, en: "for / used for (prefix/marker)", tl: "pang-", pills: ["prefix / marker"] };
    }


    // Context-aware: "bay" / "ba'y" (colloquial "balay" house vs question particle ba + -y vs vocative "buddy / pal")
    if (foldTok === "bay" || rawCleanLow === "ba'y" || rawCleanLow === "ba’y") {
      const prevIsPossOrLoc = /^(ilang|akung|imung|atung|amung|inyung|iyang|sa|ang|ning|nang|tung|kining|kanang|kadtung)$/.test(prevFold);
      if (!rawCleanLow.includes("'") && !rawCleanLow.includes("’") && (/\b(house|home)\b/i.test(enLower) || prevIsPossOrLoc)) {
        return {
          word: rawTok,
          pos: POS_INFO.noun,
          en: "house / home (short for balay)",
          tl: "bahay",
          pills: ["colloquial for balay"],
        };
      }
      const prevIsBaHost = [
        "aduna", "duna", "naa", "wala", "wa", "may", "pa", "na", "ra", "man", "dili", "di", "usa", "kinsa", "unsa", "asa",
      ].includes(prevFold);
      if (rawCleanLow.includes("'") || rawCleanLow.includes("’") || prevIsBaHost || /\?/.test(ctx.en || "")) {
        const isVocativeDriver = /\b(pal|buddy|friend|driver|mate|bro|fellow)\b/i.test(enLower) && !prevIsBaHost;
        if (!isVocativeDriver) {
          return {
            word: rawTok,
            pos: POS_INFO.contraction,
            en: "question marker (+ focus marker)",
            tl: "ba ang",
            pills: ["ba + -y", "yes/no question"],
          };
        }
      }
      return {
        word: rawTok,
        pos: POS_INFO.noun,
        en: "buddy / pal / friend (casual male address)",
        tl: "pare / kaibigan",
        pills: ["vocative"],
      };
    }

    // Context-aware standalone "pag" (pa + ug contraction vs action-noun marker)
    if (foldTok === "pag") {
      const isPaUg =
        ["basin", "wala", "wa", "dili", "di", "may", "naa", "duna", "aduna"].includes(prevFold) ||
        /^(nag|mag|ni|mi|mu|gi|na|ma|naka|maka)/.test(prevFold) ||
        /\b(still|yet|even|more)\b/i.test(enLower);
      if (isPaUg && nextFold && !/^(ka|sa|ug|ang|si|ni)$/.test(nextFold)) {
        return {
          word: rawTok,
          pos: POS_INFO.contraction,
          en: "still / even (+ object marker)",
          tl: "pa ng",
          pills: ["pa + ug"],
        };
      }
      return {
        word: rawTok,
        pos: POS_INFO.particle,
        en: "action-noun / command prefix (pag-)",
        tl: "pag-",
        pills: ["verbal noun / imperative"],
      };
    }

    // Context-aware standalone "nag" (na + ug contraction vs verb prefix)
    if (foldTok === "nag") {
      if (wordIdx > 0) {
        return {
          word: rawTok,
          pos: POS_INFO.contraction,
          en: "already / now (+ object marker)",
          tl: "na ng",
          pills: ["na + ug"],
        };
      }
      return {
        word: rawTok,
        pos: POS_INFO.particle,
        en: "ongoing / past doer-focus verb prefix (nag-)",
        tl: "nag-",
        pills: ["verb prefix"],
      };
    }

    // Standalone "mag" (verb prefix or ma + ug)
    if (foldTok === "mag") {
      return {
        word: rawTok,
        pos: POS_INFO.particle,
        en: "future / habitual doer-focus verb prefix (mag-)",
        tl: "mag-",
        pills: ["verb prefix"],
      };
    }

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
      const prev2Fold = wordIdx >= 2 ? foldWolff(wordTokens[wordIdx - 2]) : "";
      const isVerbLike = (f) =>
        /^(mu|mi|ni|mag|nag|maka|naka|ma|na|gi|i|pag|hi|pa|mang|nang|man|nan|mam|nam|makig|nakig)/i.test(f) ||
        ["wala", "wa", "walay", "way", "may", "duna", "aduna", "naa", "ganahan", "gustu", "kinahanglan", "hatag", "palit", "kaun", "inum", "lutu", "basa", "sulat", "lakat", "lakaw", "adtu", "kuha", "dala", "buhat", "himu", "dawat", "pangita", "daghan", "punu", "kulang", "parihu", "sama", "labaw", "subra", "puru"].includes(f);
      const isSubjPron = /^(aku|ku|ikaw|ka|siya|sya|kami|mi|kita|ta|kamu|mu|sila|naku|nimu|niya|namu|natu|ninyu|nila)$/.test(prevFold);
      const prevIsVerbLike = isVerbLike(prevFold) || (isSubjPron && isVerbLike(prev2Fold));
      const nextStartsClauseOrPhrase =
        /^(ang|si|sina|sa|mga|ni|kang|aku|ikaw|siya|sya|kami|kita|kamu|sila|kini|kana|kadtu|iyang|akung|imung|atung|amung|inyung|ilang|wala|wa|dili|di|ayaw)$/.test(nextFold) ||
        /^(nag|mag|ni|mi|mu|gi|na|ma|naka|maka|mang|nang|man|nan|mam|nam)/.test(nextFold);
      const prevIsCoordinatedNoun =
        !prevIsVerbLike &&
        wordIdx >= 1 &&
        wordIdx < wordTokens.length - 1 &&
        (
          /^(ang|si|sina|sa|mga|ni|kang|iyang|akung|imung|atung|amung|inyung|ilang|ug|og)$/.test(prev2Fold) ||
          (isCapitalized(prevRaw) && isCapitalized(nextRaw)) ||
          (prevFold === "wala" && nextFold === "tuu") ||
          (prevFold === "tuu" && nextFold === "wala")
        );
      const enHasAnd = /\band\b/.test(enLower);
      if (
        rawCleanLow !== "og" &&
        ((enHasAnd && !prevIsVerbLike) || nextStartsClauseOrPhrase || prevIsCoordinatedNoun) &&
        wordIdx > 0 &&
        wordIdx < wordTokens.length - 1
      ) {
        return {
          word: "ug",
          pos: POS_INFO.conjunction,
          en: "and",
          tl: "at",
          pills: ["joins words or clauses"],
          wolffHw: "ug",
          fromWolff: Boolean(ctx.preferWolff),
        };
      }
      return {
        word: rawCleanLow === "og" ? "og" : "ug",
        pos: POS_INFO.marker,
        en: "a / some",
        tl: "ng",
        pills: ["indefinite object marker"],
        wolffHw: "ug",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }

    if (foldTok === "ni") {
      const nextIsCap = nextRaw && isCapitalized(nextRaw);
      const nextIsKinship = /^(nanay|tatay|mama|papa|lula|lulu|ati|kuya|manang|manung|tiya|tiyu|tita|titu|inahan|amahan|ginuu|diyus|dius)$/.test(nextFold);
      if (nextIsCap || nextIsKinship) {
        return {
          word: "ni",
          pos: POS_INFO.marker,
          en: "by / of (a person)",
          tl: "ni",
          pills: ["non-focus person marker"],
          wolffHw: "ni",
          fromWolff: Boolean(ctx.preferWolff),
        };
      }
      return {
        word: "ni",
        pos: POS_INFO.determiner,
        en: "this",
        tl: "ito",
        pills: ["near speaker", "short for kini"],
        wolffHw: "ni",
        fromWolff: Boolean(ctx.preferWolff),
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
          wolffHw: "nà",
          fromWolff: Boolean(ctx.preferWolff),
        };
      }
      return {
        word: "na",
        pos: POS_INFO.particle,
        en: /\bnow\b/.test(enLower) ? "now / already" : "already / now",
        tl: "na",
        pills: ["completed / change of state"],
        wolffHw: "na",
        fromWolff: Boolean(ctx.preferWolff),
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
          wolffHw: "pa",
          fromWolff: Boolean(ctx.preferWolff),
        };
      }
      return {
        word: "pa",
        pos: POS_INFO.particle,
        en: /\bmore\b/.test(enLower) ? "still / more" : "still / yet",
        tl: "pa",
        pills: ["ongoing / incomplete"],
        wolffHw: "pa",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }

    if (foldTok === "sa") {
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
        wolffHw: "sa",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }

    if (foldTok === "ku") {
      return {
        word: rawTok,
        pos: POS_INFO.pronoun,
        en: "I",
        tl: "ako",
        pills: ["subject", "short for aku"],
        wolffHw: "ku",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }

    if (foldTok === "mu") {
      const prevIsPassive = /^(gi|gika|ma|na)|(?:un|on|an|a|i)$/.test(prevFold);
      if (prevIsPassive && (/\byour?\b/.test(enLower) || !enLower)) {
        return {
          word: rawTok,
          pos: POS_INFO.pronoun,
          en: "you / your",
          tl: "mo",
          pills: ["non-focus", "singular"],
          wolffHw: "mu",
          fromWolff: Boolean(ctx.preferWolff),
        };
      }
      return {
        word: rawTok,
        pos: POS_INFO.pronoun,
        en: "you (plural)",
        tl: "kayo",
        pills: ["subject", "short for kamu"],
        wolffHw: "mu",
        fromWolff: Boolean(ctx.preferWolff),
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
          wolffHw: "ta",
          fromWolff: Boolean(ctx.preferWolff),
        };
      }
      return {
        word: "ta",
        pos: POS_INFO.pronoun,
        en: "we (inclusive)",
        tl: "tayo",
        pills: ["inclusive", "short for kita"],
        wolffHw: "ta",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }

    if (foldTok === "tu") {
      return {
        word: "tu",
        pos: POS_INFO.determiner,
        en: "that (over there)",
        tl: "iyon",
        pills: ["far", "short for kadtu"],
        wolffHw: "tu",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }

    if (foldTok === "wala") {
      const nfd = String(rawTok || "").normalize("NFD");
      const prev2Fold = wordIdx >= 2 ? foldWolff(wordTokens[wordIdx - 2]) : "";
      const spatialPrev = /^(sa|ang|liku|lisu|kamut|kilid|bahin|dapit|banda|tuu|iyang|akung|imung|atung|amung|ilang)$/.test(prevFold);
      const negContinuation = /^(pa|na|nay|madugay|magdugay|damha|hibalui|siya|sya|ku|ka|mi|ta|mu|sila|aku|ikaw|kami|kita|kamu|naku|nimu|niya|namu|natu|ninyu|nila|ug|og)$/.test(nextFold) ||
        /^(nag|mag|ni|mi|mu|gi|na|ma|naka|maka)/.test(nextFold);
      const monolingualLeft =
        !enLower &&
        spatialPrev &&
        !negContinuation &&
        (prevFold === "liku" ||
          prevFold === "lisu" ||
          prev2Fold === "liku" ||
          prev2Fold === "lisu" ||
          prev2Fold === "banda" ||
          prev2Fold === "dapit" ||
          prev2Fold === "kilid" ||
          nextFold === "" ||
          /^(nga|ug|tuu|kamut|tiil|mata|kilid|bahin|dapit|sa|ni|ang)$/.test(nextFold));
      const diacritizedLeft = Boolean(ctx && ctx.diacritized) && !nfd.includes("\u0300");
      const isLeft =
        diacritizedLeft ||
        (nfd.includes("\u0301") && !nfd.includes("\u0300")) ||
        (/\bleft\b/.test(enLower) && spatialPrev) ||
        monolingualLeft;
      if (isLeft) {
        return {
          word: rawTok,
          pos: POS_INFO.noun,
          en: "left hand / left side",
          tl: "kaliwa",
          pills: ["direction", "final stress"],
          wolffHw: "wala",
          fromWolff: Boolean(ctx.preferWolff),
        };
      }
    }

    // Diacritic-aware deferrals: let Wolff handle accented minimal-pair nouns/verbs instead of static function words!
    if (foldTok === "kita") {
      if (rawNfd.includes("\u0301") || rawNfd.includes("\u0300")) return null; // kítà = see / visible / earnings
      const prev2Fold = wordIdx >= 2 ? foldWolff(wordTokens[wordIdx - 2]) : "";
      const isNominalKita = /^(ang|sa|ug|og|walay|way|dakung|gamayng|akung|imung|iyang|atung|amung|inyung|ilang|maayung|daghang)$/.test(prevFold);
      const isNegVerbKita =
        /^(wala|wa|dili|di)$/.test(prevFold) ||
        (/^(wala|wa|dili|di)$/.test(prev2Fold) && /^(ku|ka|siya|sya|mi|ta|mu|sila|aku|ikaw|kami|kamu)$/.test(prevFold));
      const isAdjKita = nextFold === "kaayu" || prevFold === "mas" || prevFold === "labing";
      const enSuggestsSee = /\b(see|saw|seen|find|found|visible|earn|income)\b/.test(enLower);
      if (isNominalKita || isNegVerbKita || isAdjKita || enSuggestsSee) {
        return null; // Let Wolff kítà handle it contextually!
      }
    }
    if (foldTok === "amu" && rawNfd.includes("\u0301") && !rawNfd.includes("\u0300")) {
      return null; // ámo = master / owner / boss (NOT ámò = our/ours!)
    }
    if (foldTok === "pitu" && rawNfd.includes("\u0301")) {
      return null; // pítu = whistle (NOT pito = seven!)
    }
    if (foldTok === "tulu" && (rawNfd.includes("\u0301") || rawNfd.includes("\u0300"))) {
      return null; // túlò = drip / leak (NOT tulo = three!)
    }
    if (foldTok === "pila" && rawNfd.includes("\u0301")) {
      return null; // píla = line / queue (NOT pila = how many!)
    }
    if (foldTok === "usa" && rawNfd.includes("\u0300")) {
      return { word: rawTok, pos: POS_INFO.adverb, en: "first / for a moment / before", tl: "muna", pills: ["adverb / particle"], wolffHw: "úsà", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (foldTok === "ana" && Boolean(ctx && ctx.diacritized) && !rawNfd.includes("\u0300") && !rawNfd.includes("\u0301") && /^(si|ni)$/.test(nextFold)) {
      return { word: rawTok, pos: POS_INFO.verb, en: "said / says (colloquial)", tl: "sabi", pills: ["colloquial verb"] };
    }
    if (foldTok === "aku" && (rawNfd.includes("\u0301") || rawNfd.includes("\u0300"))) {
      return { word: rawTok, pos: POS_INFO.pronoun, en: "mine / my (possessive)", tl: "akin", pills: ["possessive"], wolffHw: "ákù", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (foldTok === "paku" && Boolean(ctx && ctx.diacritized) && !rawNfd.includes("\u0300") && !rawNfd.includes("\u0301")) {
      return { word: rawTok, pos: POS_INFO.contraction, en: "still I (colloquial for pa ko)", tl: "pa ako", pills: ["pa + ko"], wolffHw: "pa ku", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (foldTok === "pulu" && nextFold === "ka") {
      return { word: rawTok, pos: POS_INFO.numeral, en: "ten", tl: "sampu", pills: ["numeral"], wolffHw: "púlù", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (foldTok === "bag" && prevFold === "gu") {
      return { word: rawTok, pos: POS_INFO.noun, en: "bag / emergency kit (Go Bag)", tl: "bag", pills: ["English loanword"], wolffHw: "bág", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (foldTok === "bag" && nextFold === "u") {
      return { word: rawTok, pos: POS_INFO.adjective, en: "new (split spelling of bag-o)", tl: "bago", pills: ["bag-o"], wolffHw: "bag-u", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (foldTok === "nagkalayu" || foldTok === "magkalayu") {
      return { word: rawTok, pos: POS_INFO.verb, en: "burning / flaming / on fire", tl: "nagliliyab", pills: ["nag- + kaláyo", "root: kaláyu"], wolffHw: "kaláyu", fromWolff: Boolean(ctx.preferWolff) };
    }
    if (foldTok === "nanguli" || foldTok === "manguli" || foldTok === "panguli") {
      const isPast = foldTok.startsWith("nang");
      return { word: rawTok, pos: POS_INFO.verb, en: isPast ? "went home / returned home (plural)" : "go home / return home (plural)", tl: isPast ? "umuwi" : "uuwi", pills: ["plural", "root: úlì"], wolffHw: "úlì", fromWolff: Boolean(ctx.preferWolff) };
    }

    const hit = STATIC_FUNCTION_WORDS[foldTok];
    if (hit) {
      return {
        word: rawTok,
        pos: POS_INFO[hit.pos] || POS_INFO.other,
        en: hit.en,
        tl: hit.tl || "",
        pills: [...(hit.pills || [])],
        wolffHw: hit.word || "",
        fromWolff: Boolean(ctx.preferWolff),
      };
    }

    return null;
  }

  // ---------------------------------------------------------------------------
  // 6. Modern Loanwords & Cultural Terms Fallback Lexicon
  //    (Used only when cards & Wolff have no direct hit)
  // ---------------------------------------------------------------------------
  const MODERN_LOANWORDS = {
    mall: { pos: "noun", en: "shopping mall", tl: "mall", pills: ["English loanword"] },
    iksam: { pos: "noun", en: "exam / examination", tl: "pagsusulit", pills: ["English loanword"] },
    ixam: { pos: "noun", en: "exam / examination", tl: "pagsusulit", pills: ["English loanword"] },
    iksaminasyun: { pos: "noun", en: "examination / test", tl: "pagsusulit", pills: ["Spanish loanword"] },
    silphuni: { pos: "noun", en: "cellphone / mobile phone", tl: "selpon", pills: ["English loanword"] },
    cillphuni: { pos: "noun", en: "cellphone / mobile phone", tl: "selpon", pills: ["English loanword"] },
    silpun: { pos: "noun", en: "cellphone / mobile phone", tl: "selpon", pills: ["English loanword"] },
    caki: { pos: "noun", en: "cake", tl: "keyk", pills: ["English loanword"] },
    buss: { pos: "noun", en: "boss / supervisor", tl: "boss / amo", pills: ["English loanword"] },
    baskitball: { pos: "noun", en: "basketball", tl: "basketbol", pills: ["English loanword"] },
    baskitbul: { pos: "noun", en: "basketball", tl: "basketbol", pills: ["English loanword"] },
    matimatika: { pos: "noun", en: "mathematics", tl: "matematika", pills: ["Spanish loanword"] },
    tradisyunal: { pos: "adjective", en: "traditional", tl: "tradisyonal", pills: ["Spanish loanword"] },
    kumpitisyun: { pos: "noun", en: "competition / contest", tl: "kompetisyon", pills: ["Spanish loanword"] },
    upisyal: { pos: "noun", en: "official", tl: "opisyal", pills: ["Spanish loanword"] },
    plaza: { pos: "noun", en: "public square / plaza", tl: "plasa", pills: ["Spanish loanword"] },
    plasa: { pos: "noun", en: "public square / plaza", tl: "plasa", pills: ["Spanish loanword"] },
    prubinsya: { pos: "noun", en: "province", tl: "probinsya", pills: ["Spanish loanword"] },
    istudyanti: { pos: "noun", en: "student", tl: "estudyante", pills: ["Spanish loanword"] },
    siyudad: { pos: "noun", en: "city", tl: "lungsod", pills: ["Spanish loanword"] },
    syudad: { pos: "noun", en: "city", tl: "lungsod", pills: ["Spanish loanword"] },
    liksyun: { pos: "noun", en: "lesson", tl: "leksyon", pills: ["Spanish loanword"] },
    radyu: { pos: "noun", en: "radio", tl: "radyo", pills: ["Spanish loanword"] },
    kulur: { pos: "noun", en: "color", tl: "kulay", pills: ["Spanish loanword"] },
    bakasyun: { pos: "noun", en: "vacation / holiday", tl: "bakasyon", pills: ["Spanish loanword"] },
    limpyu: { pos: "adjective", en: "clean / tidy", tl: "malinis", pills: ["Spanish loanword"] },
    vinta: { pos: "noun", en: "traditional colorful Mindanawon outrigger sailboat", tl: "vinta", pills: ["cultural term"] },
    binta: { pos: "noun", en: "traditional colorful Mindanawon outrigger sailboat", tl: "vinta", pills: ["cultural term"] },
    liimpu: { pos: "noun", en: "grilled pork belly", tl: "liempo", pills: ["Filipino dish"] },
    lanzunis: { pos: "noun", en: "lanzones (sweet tropical fruit)", tl: "lansones", pills: ["fruit"] },
    lansunis: { pos: "noun", en: "lanzones (sweet tropical fruit)", tl: "lansones", pills: ["fruit"] },
    inaul: { pos: "noun", en: "traditional handwoven Maguindanaon textile", tl: "inaul", pills: ["cultural weave"] },
    pit: { pos: "interjection", en: "short for Sangpit! (Call out! — in Pit Senyor!)", pills: ["Sinulog chant"] },
    magkukulun: { pos: "noun", en: "potter / clay-pot maker", tl: "magpapalayok", pills: ["root: kúlun"] },
    "maabi-abihun": { pos: "adjective", en: "hospitable / warm / welcoming", tl: "magiliw", pills: ["root: abí-abi"] },
    maabiabihun: { pos: "adjective", en: "hospitable / warm / welcoming", tl: "magiliw", pills: ["root: abí-abi"] },
    pagkamaabiabihun: { pos: "noun", en: "hospitality / warm welcome", tl: "pagiging magiliw", pills: ["pagka- + maabiabíhon"] },
    palalitun: { pos: "noun", en: "groceries / items to buy", tl: "bibilhin", pills: ["root: palit"] },
    sawug: { pos: "noun", en: "floor (of a house)", tl: "sahig", pills: ["noun"] },
    jiip: { pos: "noun", en: "jeepney / jeep", tl: "dyip", pills: ["English loanword"] },
    jeep: { pos: "noun", en: "jeepney / jeep", tl: "dyip", pills: ["English loanword"] },
    manidyir: { pos: "noun", en: "manager", tl: "tagapamahala", pills: ["English loanword"] },
    managir: { pos: "noun", en: "manager", tl: "tagapamahala", pills: ["English loanword"] },
    miiting: { pos: "noun", en: "meeting", tl: "pulong / miting", pills: ["English loanword"] },
    meeting: { pos: "noun", en: "meeting", tl: "pulong / miting", pills: ["English loanword"] },
    busy: { pos: "adjective", en: "busy / occupied", tl: "abala", pills: ["English loanword"] },
    pagdrayb: { pos: "noun", en: "driving (a vehicle)", tl: "pagmamaneho", pills: ["pag- + drive"] },
    "pag-absint": { pos: "noun", en: "absence / being absent", tl: "pagliban", pills: ["pag- + absent"] },
    siyinsya: { pos: "noun", en: "science", tl: "agham / siyensya", pills: ["Spanish loanword"] },
    supurta: { pos: "noun", en: "support / backing", tl: "suporta", pills: ["Spanish loanword"] },
    nagsupurta: { pos: "verb", en: "supported / is supporting", tl: "sumuporta / sumusuporta", pills: ["nag- + suporta"] },
    risidinti: { pos: "noun", en: "resident / inhabitant", tl: "residente", pills: ["Spanish loanword"] },
    suspitsadu: { pos: "noun", en: "suspect", tl: "suspek", pills: ["Spanish loanword"] },
    kunsyirtu: { pos: "noun", en: "concert", tl: "konsiyerto", pills: ["Spanish loanword"] },
    traysikil: { pos: "noun", en: "tricycle (motorized pedicab)", tl: "traysikel", pills: ["English loanword"] },
    kakanin: { pos: "noun", en: "traditional Filipino rice cake / snack", tl: "kakanin", pills: ["Filipino delicacy"] },
    nigatibu: { pos: "adjective", en: "negative", tl: "negatibo", pills: ["Spanish loanword"] },
    insidinti: { pos: "noun", en: "incident / event", tl: "insidente", pills: ["Spanish loanword"] },
    "t-shirt": { pos: "noun", en: "T-shirt", tl: "t-shirt / kamiseta", pills: ["English loanword"] },
    gupit: { pos: "noun", en: "haircut / trim", tl: "gupit", pills: ["noun"] },
    sariwa: { pos: "adjective", en: "fresh", tl: "sariwa", pills: ["adjective"] },
    sariwang: { pos: "adjective", en: "fresh (+ linker)", tl: "sariwang", pills: ["sariwa + -ng"] },
    bililhun: { pos: "adjective", en: "precious / valuable", tl: "mahalaga", pills: ["root: bili"] },
    bililhung: { pos: "adjective", en: "precious / valuable (+ linker)", tl: "mahalagang", pills: ["bililhun + -ng"] },
    pasigarbu: { pos: "noun", en: "pride / boast / taking pride in", tl: "pagmamalaki", pills: ["root: garbu"] },
    gipasigarbu: { pos: "verb", en: "was proud of / showcased with pride", tl: "ipinagmamalaki", pills: ["gipa- + garbu"] },
    "nag-inusara": { pos: "verb", en: "is alone / living or being alone", tl: "nag-iisa", pills: ["nag-in- + usa ra"] },
    salabat: { pos: "noun", en: "ginger tea (traditional warm ginger brew)", tl: "salabat", pills: ["Filipino drink"] },
    pagpalung: { pos: "noun", en: "turning off / extinguishing (a light, faucet, or fire)", tl: "pagpatay / pagsara", pills: ["pag- + pálung"] },
    kuigsuun: { pos: "noun", en: "sibling / brother or sister", tl: "kapatid", pills: ["variant of igsúun"] },
    pumapalit: { pos: "noun", en: "buyer / shopper / customer", tl: "mamimili", pills: ["root: palit"] },
    panaghiusa: { pos: "noun", en: "unity / solidarity / coming together", tl: "pagkakaisa", pills: ["panag- + hiúsa"] },
    makaiikag: { pos: "adjective", en: "interesting / intriguing / fascinating", tl: "nakakaakit / kawili-wili", pills: ["root: íkag"] },
    giprisirbar: { pos: "verb", en: "preserved / was preserved", tl: "pinreserba", pills: ["gi- + preserve"] },
    naapiktuhan: { pos: "verb", en: "was affected / impacted", tl: "naapektuhan", pills: ["na-...-an + apekto"] },
    manamit: { pos: "adjective", en: "delicious / tasty", tl: "masarap", pills: ["Hiligaynon / Visayan"] },
    "pag-apud-apud": { pos: "noun", en: "distribution / handing out", tl: "pamamahagi", pills: ["pag- + ápud-ápud"] },
    dibutadu: { pos: "adjective", en: "devoted / dedicated", tl: "deboto", pills: ["Spanish loanword"] },
    dibutadung: { pos: "adjective", en: "devoted / dedicated (+ linker)", tl: "debotong", pills: ["debotádo + -ng"] },
    prusisu: { pos: "noun", en: "process / procedure", tl: "proseso", pills: ["Spanish loanword"] },
    pagprusisu: { pos: "noun", en: "processing", tl: "pagpoproseso", pills: ["pag- + proseso"] },
    kapasilungan: { pos: "noun", en: "shelter / refuge from sun or rain", tl: "masisilungan", pills: ["ka-pa-...-an + sílung"] },
    miriinda: { pos: "noun", en: "afternoon snack", tl: "meryenda", pills: ["Spanish loanword"] },
    mirinda: { pos: "noun", en: "afternoon snack", tl: "meryenda", pills: ["Spanish loanword"] },
    sustansyadu: { pos: "adjective", en: "nutritious / nourishing", tl: "masustansiya", pills: ["Spanish loanword"] },
    sundu: { pos: "verb", en: "fetch / pick up (someone)", tl: "sundo", pills: ["verb / noun"] },
    uturidad: { pos: "noun", en: "authority / officials", tl: "awtoridad", pills: ["Spanish loanword"] },
    pruwiba: { pos: "noun", en: "proof / evidence", tl: "pruweba / patunay", pills: ["Spanish loanword"] },
    luttu: { pos: "noun", en: "lotto / lottery", tl: "lotto", pills: ["loanword"] },
    braunawt: { pos: "noun", en: "power outage / blackout", tl: "brownout", pills: ["English loanword"] },
    brownout: { pos: "noun", en: "power outage / blackout", tl: "brownout", pills: ["English loanword"] },
    pugita: { pos: "noun", en: "octopus", tl: "pugita", pills: ["marine animal"] },
    kiyk: { pos: "noun", en: "cake", tl: "keyk", pills: ["English loanword"] },
    mainpiksyun: { pos: "verb", en: "get infected", tl: "maimpeksiyon", pills: ["ma- + infection"] },
    aplikanti: { pos: "noun", en: "applicant", tl: "aplikante", pills: ["Spanish loanword"] },
    piyisa: { pos: "noun", en: "piece / part / musical piece", tl: "piyesa", pills: ["Spanish loanword"] },
    prutiktadu: { pos: "adjective", en: "protected / safe", tl: "protektado", pills: ["Spanish loanword"] },
    siyinsiya: { pos: "noun", en: "science", tl: "agham / siyensya", pills: ["Spanish loanword"] },
    rihiyun: { pos: "noun", en: "region", tl: "rehiyon", pills: ["Spanish loanword"] },
    tiyatru: { pos: "noun", en: "theater", tl: "teatro", pills: ["Spanish loanword"] },
    tiatru: { pos: "noun", en: "theater", tl: "teatro", pills: ["Spanish loanword"] },
    kahinguhaan: { pos: "noun", en: "resources / livelihood / means", tl: "pinagkukunan", pills: ["noun"] },
    "lawak-klasehan": { pos: "noun", en: "classroom", tl: "silid-aralan", pills: ["lawak + klase"] },
    "lawak-klasihan": { pos: "noun", en: "classroom", tl: "silid-aralan", pills: ["lawak + klase"] },
    "likud-balay": { pos: "noun", en: "backyard", tl: "likod-bahay", pills: ["likud + balay"] },
    girikuminda: { pos: "verb", en: "recommended / was recommended", tl: "inirekomenda", pills: ["gi- + rekomenda"] },
    makaskwila: { pos: "verb", en: "can attend school / go to school", tl: "makapag-aral", pills: ["maka- + eskwela"] },
    pristihiyusung: { pos: "adjective", en: "prestigious (+ linker)", tl: "prestihiyosong", pills: ["prestihiyoso + -ng"] },
    "di-batirya": { pos: "adjective", en: "battery-powered / battery-operated", tl: "de-baterya", pills: ["de- + baterya"] },
    indiksiyun: { pos: "noun", en: "injection / shot", tl: "ineksiyon", pills: ["Spanish loanword"] },
    misitira: { pos: "noun", en: "potted plant / flowerpot", tl: "masetera", pills: ["Spanish loanword"] },
    dusintus: { pos: "numeral", en: "two hundred", tl: "dosiyentos", pills: ["Spanish numeral"] },
    tuyum: { pos: "noun", en: "sea urchin", tl: "salungo", pills: ["marine animal"] },
    kilus: { pos: "noun", en: "movement / action / gesture", tl: "kilos", pills: ["noun / verb"] },
    imbitaha: { pos: "verb", en: "invite (command)", tl: "imbitahin", pills: ["imbita + -ha"] },
    pipar: { pos: "noun", en: "paper / document / newspaper", tl: "papel", pills: ["English loanword"] },
    humwurk: { pos: "noun", en: "homework", tl: "takdang-aralin", pills: ["English loanword"] },
    kuk: { pos: "noun", en: "Coke / Coca-Cola", tl: "Coke", pills: ["beverage"] },
    kustums: { pos: "noun", en: "customs (border / tariff office)", tl: "adwana", pills: ["English loanword"] },
    tagdiyis: { pos: "adverb", en: "ten each / ten centavos or pesos each", tl: "tig-diyes", pills: ["tag- + diyis"] },
    "bat-ana": { pos: "noun", en: "that child", tl: "iyang bata", pills: ["bátà + -ana"] },
    // Everyday Cebuano book vocabulary & common loanwords audited across all 415 books
    hulin: { pos: "noun", en: "marbles (glass playing marbles)", tl: "holen", pills: ["toy / game"] },
    "nakit-an": { pos: "verb", en: "saw / found / spotted", tl: "nakita", pills: ["past", "root: kítà"] },
    "makit-an": { pos: "verb", en: "can see / visible / will be found", tl: "makikita", pills: ["potential", "root: kítà"] },
    kiay: { pos: "verb", en: "sway / wiggle / swing gracefully", tl: "kembot / ugoy", pills: ["verb"] },
    naluluuy: { pos: "verb", en: "felt pity / felt sorry for", tl: "naawa", pills: ["past", "root: lúuy"] },
    masustansya: { pos: "adjective", en: "nutritious / nourishing", tl: "masustansiya", pills: ["adjective"] },
    masustansyang: { pos: "adjective", en: "nutritious (+ linker)", tl: "masustansiyang", pills: ["masustánsya + -ng"] },
    balahibu: { pos: "noun", en: "feathers / fur / body hair", tl: "balahibo", pills: ["noun"] },
    bandila: { pos: "noun", en: "flag / banner", tl: "bandila / watawat", pills: ["noun"] },
    puidi: { pos: "adverb", en: "can / may / possible / allowed", tl: "puwede", pills: ["possibility / permission"] },
    puwidi: { pos: "adverb", en: "can / may / possible / allowed", tl: "puwede", pills: ["possibility / permission"] },
    bisbisan: { pos: "verb", en: "water (plants) / sprinkle with water", tl: "diligan", pills: ["root: bisbis"] },
    gihinganlan: { pos: "verb", en: "was named / was called", tl: "pinangalanan", pills: ["past", "root: ngálan"] },
    panggaun: { pos: "verb", en: "cherish / love dearly / pamper", tl: "mahalin / alagaan", pills: ["root: panggà"] },
    pasagdaan: { pos: "verb", en: "leave alone / neglect / let be", tl: "pabayaan", pills: ["root: paságad"] },
    "kangit-ngit": { pos: "noun", en: "darkness / dark", tl: "kadiliman", pills: ["ka- + ngitngit"] },
    ulmigas: { pos: "noun", en: "ant / ants", tl: "langgam", pills: ["insect"] },
    hulmigas: { pos: "noun", en: "ant / ants", tl: "langgam", pills: ["insect"] },
    ingkantada: { pos: "noun", en: "fairy / enchantress", tl: "engkantada / diwata", pills: ["folklore"] },
    maldita: { pos: "adjective", en: "naughty / bratty / sassy (female)", tl: "maldita", pills: ["Spanish loanword"] },
    risistinsya: { pos: "noun", en: "resistance / immunity / stamina", tl: "resistensiya", pills: ["Spanish loanword"] },
    impurtansya: { pos: "noun", en: "importance / value", tl: "kahalagahan", pills: ["Spanish loanword"] },
    piyanu: { pos: "noun", en: "piano", tl: "piyano", pills: ["musical instrument"] },
    "sigi'g": { pos: "contraction", en: "keeps on / continuously", tl: "tuloy-tuloy na", pills: ["síge + ug"] },
    sigig: { pos: "contraction", en: "keeps on / continuously", tl: "tuloy-tuloy na", pills: ["síge + ug"] },
    "uk-uk": { pos: "noun", en: "cockroach", tl: "ipis", pills: ["insect"] },
    pangalan: { pos: "noun", en: "name", tl: "pangalan", pills: ["noun"] },
    pansit: { pos: "noun", en: "stir-fried noodles", tl: "pansit", pills: ["Filipino dish"] },
    pancit: { pos: "noun", en: "stir-fried noodles", tl: "pansit", pills: ["Filipino dish"] },
    kantun: { pos: "noun", en: "canton noodles (stir-fried wheat noodles)", tl: "kanton", pills: ["Filipino dish"] },
    canton: { pos: "noun", en: "canton noodles (stir-fried wheat noodles)", tl: "kanton", pills: ["Filipino dish"] },
    ixircisi: { pos: "noun", en: "exercise / physical workout", tl: "ehersisyo", pills: ["English loanword"] },
    exercise: { pos: "noun", en: "exercise / physical workout", tl: "ehersisyo", pills: ["English loanword"] },
    cumputir: { pos: "noun", en: "computer", tl: "kompyuter", pills: ["English loanword"] },
    computer: { pos: "noun", en: "computer", tl: "kompyuter", pills: ["English loanword"] },
    ixtra: { pos: "adjective", en: "extra / additional", tl: "ekstra", pills: ["English loanword"] },
    extra: { pos: "adjective", en: "extra / additional", tl: "ekstra", pills: ["English loanword"] },
    rici: { pos: "noun", en: "rice", tl: "kanin / bigas", pills: ["English loanword"] },
    rice: { pos: "noun", en: "rice", tl: "kanin / bigas", pills: ["English loanword"] },
    gual: { pos: "noun", en: "goal / aim", tl: "layunin / goal", pills: ["English loanword"] },
    goal: { pos: "noun", en: "goal / aim", tl: "layunin / goal", pills: ["English loanword"] },
    cuntist: { pos: "noun", en: "contest / competition", tl: "paligsahan", pills: ["English loanword"] },
    contest: { pos: "noun", en: "contest / competition", tl: "paligsahan", pills: ["English loanword"] },
    zuu: { pos: "noun", en: "zoo", tl: "zoo", pills: ["English loanword"] },
    zoo: { pos: "noun", en: "zoo", tl: "zoo", pills: ["English loanword"] },
    vasi: { pos: "noun", en: "vase (flower vase)", tl: "plorera", pills: ["English loanword"] },
    vase: { pos: "noun", en: "vase (flower vase)", tl: "plorera", pills: ["English loanword"] },
    birthday: { pos: "noun", en: "birthday", tl: "kaarawan", pills: ["English loanword"] },
    classruum: { pos: "noun", en: "classroom", tl: "silid-aralan", pills: ["English loanword"] },
    classroom: { pos: "noun", en: "classroom", tl: "silid-aralan", pills: ["English loanword"] },
    xyluphuni: { pos: "noun", en: "xylophone", tl: "saylopon", pills: ["musical instrument"] },
    xylophone: { pos: "noun", en: "xylophone", tl: "saylopon", pills: ["musical instrument"] },
    slugan: { pos: "noun", en: "slogan / motto", tl: "islogan", pills: ["English loanword"] },
    slogan: { pos: "noun", en: "slogan / motto", tl: "islogan", pills: ["English loanword"] },
    viulin: { pos: "noun", en: "violin", tl: "biyolin", pills: ["musical instrument"] },
    violin: { pos: "noun", en: "violin", tl: "biyolin", pills: ["musical instrument"] },
    tablit: { pos: "noun", en: "tablet (computer or medicine)", tl: "tablet", pills: ["English loanword"] },
    tablet: { pos: "noun", en: "tablet (computer or medicine)", tl: "tablet", pills: ["English loanword"] },
    "mag-diit": { pos: "verb", en: "go on a diet", tl: "mag-diyeta", pills: ["mag- + diet"] },
    "mag-diet": { pos: "verb", en: "go on a diet", tl: "mag-diyeta", pills: ["mag- + diet"] },
    flashlight: { pos: "noun", en: "flashlight / torch", tl: "plaslayt", pills: ["English loanword"] },
    riciss: { pos: "noun", en: "recess / school break", tl: "reses", pills: ["English loanword"] },
    recess: { pos: "noun", en: "recess / school break", tl: "reses", pills: ["English loanword"] },
    diapirs: { pos: "noun", en: "diapers", tl: "dayaper", pills: ["English loanword"] },
    diapers: { pos: "noun", en: "diapers", tl: "dayaper", pills: ["English loanword"] },
    diaper: { pos: "noun", en: "diaper", tl: "dayaper", pills: ["English loanword"] },
    ixcitid: { pos: "adjective", en: "excited / eager", tl: "sabik", pills: ["English loanword"] },
    excited: { pos: "adjective", en: "excited / eager", tl: "sabik", pills: ["English loanword"] },
    nursi: { pos: "noun", en: "nurse", tl: "nars", pills: ["English loanword"] },
    nurse: { pos: "noun", en: "nurse", tl: "nars", pills: ["English loanword"] },
    mask: { pos: "noun", en: "face mask", tl: "maskara / face mask", pills: ["English loanword"] },
    facemask: { pos: "noun", en: "face mask", tl: "face mask", pills: ["English loanword"] },
    kalamansi: { pos: "noun", en: "calamansi (Philippine lime)", tl: "kalamansi", pills: ["fruit"] },
    "covid-19": { pos: "noun", en: "COVID-19 (coronavirus disease)", tl: "COVID-19", pills: ["health"] },
    // Additional modern / everyday book & card vocabulary audited across all 415 books + 5,000 cards
    city: { pos: "noun", en: "city", tl: "lungsod", pills: ["English loanword"] },
    terminal: { pos: "noun", en: "terminal / bus or transport station", tl: "terminal", pills: ["transport"] },
    tirminal: { pos: "noun", en: "terminal / bus or transport station", tl: "terminal", pills: ["transport"] },
    skwila: { pos: "noun", en: "school / attend school", tl: "eskwela", pills: ["short for eskwela"] },
    wiri: { pos: "noun", en: "wire", tl: "kawad / alambre", pills: ["English loanword"] },
    wire: { pos: "noun", en: "wire", tl: "kawad / alambre", pills: ["English loanword"] },
    bandiritas: { pos: "noun", en: "buntings / festive hanging flags", tl: "banderitas", pills: ["Spanish loanword"] },
    rabbit: { pos: "noun", en: "rabbit", tl: "koneho", pills: ["English loanword"] },
    vidiu: { pos: "noun", en: "video", tl: "bidyo", pills: ["English loanword"] },
    video: { pos: "noun", en: "video", tl: "bidyo", pills: ["English loanword"] },
    bundpapir: { pos: "noun", en: "bond paper", tl: "bond paper", pills: ["English loanword"] },
    bondpaper: { pos: "noun", en: "bond paper", tl: "bond paper", pills: ["English loanword"] },
    karuts: { pos: "noun", en: "carrots", tl: "karots", pills: ["English loanword"] },
    partisipanti: { pos: "noun", en: "participant", tl: "kalahok", pills: ["Spanish loanword"] },
    ginasaulug: { pos: "verb", en: "is being celebrated", tl: "ipinagdiriwang", pills: ["gipa-/gina- + saúlog"] },
    painggun: { pos: "preposition", en: "toward / heading to", tl: "papunta sa", pills: ["variant of paingon"] },
    tugtugauk: { pos: "interjection", en: "cock-a-doodle-doo (rooster’s crow)", tl: "tiktilaok", pills: ["onomatopoeia"] },
    twit: { pos: "interjection", en: "tweet / chirp (bird sound)", tl: "twit", pills: ["onomatopoeia"] },
    natanggung: { pos: "verb", en: "got stuck / stranded / detained", tl: "naipit / natigil", pills: ["root: tanggong"] },
    natanggug: { pos: "verb", en: "got stuck / stranded / detained", tl: "naipit / natigil", pills: ["root: tanggong"] },
    tanggung: { pos: "verb", en: "stuck / detained / held up", tl: "naipit / natigil", pills: ["verb"] },
    istruktura: { pos: "noun", en: "structure", tl: "istruktura", pills: ["Spanish loanword"] },
    intirisanti: { pos: "adjective", en: "interesting", tl: "interesante", pills: ["Spanish loanword"] },
    istriktu: { pos: "adjective", en: "strict", tl: "istrikto", pills: ["Spanish loanword"] },
    striktu: { pos: "adjective", en: "strict", tl: "istrikto", pills: ["Spanish loanword"] },
    nisupurta: { pos: "verb", en: "supported", tl: "sumuporta", pills: ["ni- + suporta"] },
    supurtahi: { pos: "verb", en: "support (command)", tl: "suportahan", pills: ["suporta + -hi"] },
    gisupurtahan: { pos: "verb", en: "was supported", tl: "sinuportahan", pills: ["gi-...-han + suporta"] },
    kamisadintru: { pos: "noun", en: "long-sleeved dress shirt / barong", tl: "kamisadentro", pills: ["Spanish loanword"] },
    piniritu: { pos: "adjective", en: "fried", tl: "pinirito", pills: ["root: príto"] },
    piniritung: { pos: "adjective", en: "fried (+ linker -ng)", tl: "piniritong", pills: ["piniríto + -ng"] },
    siyintipiku: { pos: "adjective", en: "scientific / scientist", tl: "siyentipiko", pills: ["Spanish loanword"] },
    kalimtanun: { pos: "adjective", en: "forgetful", tl: "makakalimutin", pills: ["root: kalimot"] },
    "kinatibuk-ang": { pos: "adjective", en: "total / overall / entire (+ linker)", tl: "kabuuang", pills: ["root: tibúok"] },
    umabut: { pos: "verb", en: "reach / arrive / come", tl: "umabot", pills: ["root: abót"] },
    tsitsarun: { pos: "noun", en: "crispy pork cracklings (chicharrón)", tl: "tsitsaron", pills: ["Filipino food"] },
    trupiyu: { pos: "noun", en: "trophy", tl: "tropeo", pills: ["Spanish loanword"] },
    upurtunidad: { pos: "noun", en: "opportunity", tl: "oportunidad", pills: ["Spanish loanword"] },
    bitiis: { pos: "noun", en: "lower leg / calf / shin", tl: "binti", pills: ["body part"] },
    tilisiryi: { pos: "noun", en: "TV drama series / soap opera", tl: "teleserye", pills: ["media"] },
    antibiyutiku: { pos: "noun", en: "antibiotic", tl: "antibyotiko", pills: ["medicine"] },
    antibiutiku: { pos: "noun", en: "antibiotic", tl: "antibyotiko", pills: ["medicine"] },
    bright: { pos: "adjective", en: "smart / intelligent / bright", tl: "matalino", pills: ["English loanword"] },
    dukumintaryu: { pos: "noun", en: "documentary", tl: "dokumentaryo", pills: ["media"] },
    tisyu: { pos: "noun", en: "tissue paper", tl: "tisyu", pills: ["English loanword"] },
    plaslayt: { pos: "noun", en: "flashlight", tl: "plaslayt", pills: ["English loanword"] },
    trupikal: { pos: "adjective", en: "tropical", tl: "tropikal", pills: ["climate"] },
    simintadung: { pos: "adjective", en: "cemented / concrete (+ linker)", tl: "sementadong", pills: ["sementádo + -ng"] },
    pursyintu: { pos: "noun", en: "percent", tl: "porsiyento", pills: ["Spanish loanword"] },
    rinta: { pos: "noun", en: "rent", tl: "upa / renta", pills: ["Spanish loanword"] },
    sufdrinks: { pos: "noun", en: "soft drinks / soda", tl: "softdrinks", pills: ["English loanword"] },
    suftdrinks: { pos: "noun", en: "soft drinks / soda", tl: "softdrinks", pills: ["English loanword"] },
    "pag-typi": { pos: "noun", en: "typing", tl: "pag-type", pills: ["pag- + type"] },
    "naka-tili": { pos: "adjective", en: "tiled / fitted with tiles", tl: "naka-tile", pills: ["naka- + tile"] },
    "ipa-styli": { pos: "verb", en: "have styled", tl: "ipa-style", pills: ["ipa- + style"] },
    pagkapahimutang: { pos: "noun", en: "arrangement / placement / condition", tl: "pagkakaayos", pills: ["root: butang"] },
    makapanghakut: { pos: "verb", en: "can scoop / fetch / haul", tl: "makapanghakot", pills: ["root: hákot"] },
    "dun't": { pos: "contraction", en: "don’t (English)", tl: "huwag", pills: ["English quote"] },
    dunt: { pos: "contraction", en: "don’t (English)", tl: "huwag", pills: ["English quote"] },
    pakwan: { pos: "noun", en: "watermelon", tl: "pakwan", pills: ["fruit"] },
    asukal: { pos: "noun", en: "sugar", tl: "asukal", pills: ["Spanish loanword"] },
    hinlu: { pos: "adjective", en: "clean / spotless / tidy", tl: "malinis", pills: ["adjective"] },
    paghinlu: { pos: "noun", en: "cleaning / tidying up", tl: "paglilinis", pills: ["pag- + hinlò"] },
    hinlui: { pos: "verb", en: "clean (command)", tl: "linisin", pills: ["command", "root: hinlò"] },
    gihinluan: { pos: "verb", en: "was cleaned", tl: "nilinis", pills: ["past", "root: hinlò"] },
    siyiti: { pos: "numeral", en: "seven (time / Spanish number)", tl: "siyete / pito", pills: ["Spanish numeral"] },
    lamigas: { pos: "noun", en: "grain / kernel (of corn or rice)", tl: "butil", pills: ["noun"] },
    kwiba: { pos: "noun", en: "cave", tl: "kuweba / yungib", pills: ["Spanish loanword"] },
    ritwal: { pos: "noun", en: "ritual / ceremony", tl: "ritwal", pills: ["Spanish loanword"] },
    prutiktahan: { pos: "verb", en: "protect / be protected", tl: "protektahan", pills: ["root: protekta"] },
    giprutiktahan: { pos: "verb", en: "was protected / protects", tl: "pinoprotektahan", pills: ["past", "root: protekta"] },
    asaynmint: { pos: "noun", en: "assignment / homework", tl: "takdang-aralin", pills: ["English loanword"] },
    purmat: { pos: "noun", en: "format", tl: "pormat", pills: ["English loanword"] },
    pulitikal: { pos: "adjective", en: "political", tl: "pampolitika", pills: ["Spanish loanword"] },
    turri: { pos: "noun", en: "tower", tl: "tore", pills: ["Spanish loanword"] },
    tubiru: { pos: "noun", en: "plumber", tl: "tubero", pills: ["Spanish loanword"] },
    magtutuu: { pos: "noun", en: "believer / faithful person", tl: "mananampalataya", pills: ["root: túo"] },
    giimbistigahan: { pos: "verb", en: "was investigated", tl: "inimbestigahan", pills: ["past", "root: imbestiga"] },
    nikabat: { pos: "verb", en: "reached / amounted to", tl: "umabot", pills: ["past", "root: kábat"] },
    "gamut-pulung": { pos: "noun", en: "root word", tl: "salitang-ugat", pills: ["grammar term"] },
    "balay-imprintahan": { pos: "noun", en: "printing house / publishing press", tl: "palimbagan", pills: ["compound noun"] },
    prisintasyun: { pos: "noun", en: "presentation", tl: "presentasyon", pills: ["Spanish loanword"] },
    hungihung: { pos: "noun", en: "whisper / rumor / hearsay", tl: "bulong / tsismis", pills: ["noun"] },
  };

  // ---------------------------------------------------------------------------
  // 7. 5,000 Word Cards Index (lazy-built once from window.WORDS_DATA)
  // ---------------------------------------------------------------------------
  let cardFoldMap = null; // foldedWord -> Array<parsedEntry>
  let cardByRank = null;  // rank -> parsedEntry

  function ensureCardIndex() {
    if (cardFoldMap && cardFoldMap.size > 0) return cardFoldMap;
    const vocabList = window.SUGBO_VOCAB || window.WORDS_DATA;
    if (!Array.isArray(vocabList) || !vocabList.length || typeof window.parseWordEntry !== "function") {
      return new Map();
    }
    cardFoldMap = new Map();
    cardByRank = new Map();
    for (let i = 0; i < vocabList.length; i++) {
      const parsed = window.parseWordEntry(vocabList[i]);
      if (!parsed || !parsed.word) continue;
      if (parsed.rank) cardByRank.set(parsed.rank, parsed);
      const key = foldWolff(parsed.word);
      if (!key) continue;
      if (!cardFoldMap.has(key)) cardFoldMap.set(key, []);
      cardFoldMap.get(key).push(parsed);
    }
    return cardFoldMap;
  }

  // ---------------------------------------------------------------------------
  // 8. Affix, Syncope & Reduplication Morphological Analyzer
  // ---------------------------------------------------------------------------
  const PREFIX_RULES = [
    { p: "gipapang", pos: "verb", nasal: "ng", pills: ["causative", "plural", "past"] },
    { p: "pagpakig", pos: "noun", pills: ["mutual action noun (pagpakig-)"] },
    { p: "gipakig", pos: "verb", pills: ["mutual / joint", "past"] },
    { p: "nagpanag", pos: "verb", pills: ["collective / mutual", "ongoing / past"] },
    { p: "magpanag", pos: "verb", pills: ["collective / mutual", "future"] },
    { p: "nakapahi", pos: "verb", pills: ["causative / accidental", "past"] },
    { p: "makapahi", pos: "verb", pills: ["causative / accidental", "future"] },
    { p: "pagpang", pos: "noun", nasal: "ng", pills: ["action noun (pagpang-)"] },
    { p: "pagpan", pos: "noun", nasal: "n", pills: ["action noun (pagpan-)"] },
    { p: "pagpam", pos: "noun", nasal: "m", pills: ["action noun (pagpam-)"] },
    { p: "pagpala", pos: "noun", pills: ["habitual noun (pagpala-)"] },
    { p: "pagkama", pos: "noun", pills: ["quality noun (pagkama-)"] },
    { p: "magpapa", pos: "verb", pills: ["causative", "future / ongoing"] },
    { p: "nagpapa", pos: "verb", pills: ["causative", "ongoing / past"] },
    { p: "gipang", pos: "verb", nasal: "ng", pills: ["object focus", "plural / repeated", "past"] },
    { p: "gipan", pos: "verb", nasal: "n", pills: ["object focus", "plural / repeated", "past"] },
    { p: "gipam", pos: "verb", nasal: "m", pills: ["object focus", "plural / repeated", "past"] },
    { p: "mapang", pos: "verb", nasal: "ng", pills: ["potential / plural", "future"] },
    { p: "napang", pos: "verb", nasal: "ng", pills: ["potential / plural", "past"] },
    { p: "mapahi", pos: "verb", pills: ["causative / accidental", "future"] },
    { p: "napahi", pos: "verb", pills: ["causative / accidental", "past"] },
    { p: "mapaha", pos: "verb", pills: ["causative", "future"] },
    { p: "napaha", pos: "verb", pills: ["causative", "past"] },
    { p: "isigka", pos: "noun", pills: ["fellow (isigka-)"] },
    { p: "pinaka", pos: "adjective", pills: ["superlative (pinaka-)"] },
    { p: "nanag", pos: "verb", pills: ["doer focus", "plural", "past"] },
    { p: "manag", pos: "verb", pills: ["doer focus", "plural", "future"] },
    { p: "makig", pos: "verb", pills: ["doer focus", "future / join in"] },
    { p: "nakig", pos: "verb", pills: ["doer focus", "past / joined in"] },
    { p: "pakig", pos: "noun", pills: ["mutual / joint (pakig-)"] },
    { p: "panag", pos: "noun", pills: ["collective / mutual (panag-)"] },
    { p: "nagpaka", pos: "verb", pills: ["pretending / acting as", "ongoing / past"] },
    { p: "magpaka", pos: "verb", pills: ["pretending / acting as", "future"] },
    { p: "gipaka", pos: "verb", pills: ["treated as / considered", "past"] },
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
    { p: "mapa", pos: "verb", pills: ["causative potential", "future"] },
    { p: "napa", pos: "verb", pills: ["causative potential", "past"] },
    { p: "pina", pos: "adjective", pills: ["caused / manner (pina-)"] },
    { p: "ipa", pos: "verb", pills: ["causative", "conveyance", "future"] },
    { p: "pagpa", pos: "noun", pills: ["causative noun form"] },
    { p: "paghi", pos: "noun", pills: ["action noun (paghi-)"] },
    { p: "inigka", pos: "adverb", pills: ["upon becoming (inigka-)"] },
    { p: "inig", pos: "adverb", pills: ["upon / when (inig-)"] },
    { p: "manga", pos: "verb", pills: ["plural state / event", "future"] },
    { p: "nanga", pos: "verb", pills: ["plural state / event", "past"] },
    { p: "makai", pos: "verb", pills: ["causing / evoking (makai-)"] },
    { p: "nakai", pos: "verb", pills: ["caused / evoked (nakai-)"] },
    { p: "maka", pos: "verb", pills: ["doer focus", "ability / accidental"] },
    { p: "naka", pos: "verb", pills: ["doer focus", "managed / happened to"] },
    { p: "mahi", pos: "verb", pills: ["accidental / potential", "future"] },
    { p: "nahi", pos: "verb", pills: ["accidental / happened to", "past"] },
    { p: "gihi", pos: "verb", pills: ["object focus", "past"] },
    { p: "pahi", pos: "verb", pills: ["causative (pahi-)"] },
    { p: "maha", pos: "verb", pills: ["accidental / potential", "future"] },
    { p: "naha", pos: "verb", pills: ["accidental / ended up", "past"] },
    { p: "naga", pos: "verb", pills: ["doer focus", "progressive / habitual"] },
    { p: "maga", pos: "verb", pills: ["doer focus", "future / progressive"] },
    { p: "paga", pos: "verb", pills: ["formal future passive (paga-)"] },
    { p: "paka", pos: "verb", pills: ["treating as / causative"] },
    { p: "paha", pos: "verb", pills: ["causative"] },
    { p: "pala", pos: "adjective", pills: ["fond of / prone to (pala-)"] },
    { p: "gika", pos: "verb", pills: ["cause / potential", "past"] },
    { p: "ika", pos: "verb", pills: ["cause / potential", "future"] },
    { p: "pagka", pos: "noun", pills: ["state / quality noun"] },
    { p: "kaka", pos: "verb", pills: ["just / recently (kaka-)"] },
    { p: "ting", pos: "noun", pills: ["season / time of (ting-)"] },
    { p: "uma", pos: "adjective", pills: ["upcoming / coming (uma-)"] },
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
    { p: "ga", pos: "verb", pills: ["doer focus", "progressive (short for nag-)"] },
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
    { s: "hay", pos: "verb", pills: ["mutual (-hay)"] },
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

  // Known Cebuano syncopated stems (unstressed root vowel drops before -un/-an/-i/-a)
  const SYNCOPE_ROOTS = {
    sabt: ["sabut"],
    kalimt: ["kalimut"],
    limt: ["kalimut", "limut"],
    sund: ["sunud"],
    sudl: ["sulud"],
    saky: ["sakay"],
    tawh: ["tawu"],
    taw: ["tawu"],
    abt: ["abut"],
    sirh: ["sira"],
    sirad: ["siradu", "sira"],
    dad: ["dala"],
    dalh: ["dala"],
    kan: ["kaun"],
    imn: ["inum"],
    hibal: ["hibalu"],
    hibaw: ["hibalu"],
    hulm: ["hulam", "huwam"],
    huwm: ["hulam", "huwam"],
    huwam: ["hulam"],
    biln: ["bilin"],
    butng: ["butang"],
    hatg: ["hatag"],
    tagd: ["tagad"],
    tugt: ["tugut"],
    putl: ["putul"],
    tuln: ["tulun"],
    tun: ["tuun"],
    ilh: ["ila"],
    bayr: ["bayad"],
    wad: ["wala"],
    gabhi: ["gabii"],
    hiladm: ["ilawum", "lalum"],
    usb: ["usab"],
    uwan: ["ulan"],
    did: ["dili"],
    pugng: ["pugung"],
    tumb: ["tunub"],
    lakw: ["lakaw"],
    ibt: ["ibut"],
    sak: ["saka"],
    binya: ["biya"],
    ubh: ["ubu"],
    angk: ["anak"],
    dangp: ["dangup"],
    ulitaw: ["ulitawu"],
    sigarbu: ["garbu"],
    panalipd: ["panalipud", "salipud"],
    salipd: ["salipud"],
    pasidan: ["pasidaan"],
    sidan: ["pasidaan"],
    puy: ["puyu"],
    gam: ["galam", "gamit"],
    tas: ["taas"],
    matd: ["matud"],
    tawg: ["tawag"],
    kup: ["kupuk"],
    daug: ["daug"],
    kuha: ["kuha"],
    paty: ["patay"],
    buh: ["buhi"],
    pili: ["pili"],
    luth: ["lutu"],
    subl: ["subli"],
    sakp: ["sakup"],
    dakp: ["dakup"],
    takp: ["takup"],
    baly: ["balay"],
    pund: ["punud"],
    pun: ["punu"],
    pil: ["pilu"],
    higd: ["higda"],
    ingn: ["ingun"],
    sultih: ["sulti"],
    sabw: ["sabaw"],
    bulg: ["bulag"],
    bant: ["bantay"],
    // Spoken Cebuano l<->w, l-elision, and t<->w stems
    lawg: ["lalug", "lawug"],
    lawug: ["lalug"],
    pawng: ["palung", "pawung"],
    pawung: ["palung"],
    tiguwang: ["tigulang"],
    guwang: ["gulang"],
    maguwang: ["magulang"],
    buwan: ["bulan"],
    buwak: ["bulak"],
    suwat: ["sulat"],
    huwat: ["hulat"],
    kuwang: ["kulang"],
    puwa: ["pula"],
    duwa: ["dula"],
    duwaan: ["dulaan", "dula"],
    baws: ["balus"],
    bawus: ["balus"],
    hawk: ["haluk"],
    hawuk: ["haluk"],
    bangaw: ["balangaw"],
    pahibaw: ["pahibalu", "hibalu"],
    suwud: ["sulud"],
    sud: ["sulud"],
    tuwug: ["tulug"],
    tug: ["tulug"],
    huwug: ["hulug"],
    hug: ["hulug"],
    tuwud: ["tulud"],
    sawug: ["salug"],
    buwag: ["bulag"],
    bawun: ["balun"],
    bawud: ["balud"],
    sawup: ["salup"],
    kawut: ["kalut"],
    suwug: ["sulug"],
    pahuway: ["pahulay"],
    suway: ["sulay"],
    tuwa: ["tula"],
    suwa: ["sula"],
    duwu: ["dulu"],
    pung: ["pulung"],
    kayu: ["kalayu"],
    dunggan: ["dalunggan"],
    dan: ["dalan"],
    singt: ["singut"],
    lakat: ["lakaw", "lakat"],
    lakaw: ["lakaw", "lakat"],
  };

  function expandSyncopeStems(stem) {
    const clean = String(stem || "").replace(/-+$/g, "");
    const out = [];
    const pushUnique = (v) => {
      if (v && v !== clean && !out.includes(v)) out.push(v);
    };
    if (SYNCOPE_ROOTS[clean]) {
      for (const s of SYNCOPE_ROOTS[clean]) pushUnique(s);
    }
    // Colloquial Cebuano intervocalic L-vocalization recovery (uw -> ul, aw -> al, iw -> il)
    // Protect real w-roots (híwà, táwag, táwo, báwug, máwong) from false w->l collisions!
    const W_ROOT_GUARD = /^(hiwa|tawa|tawag|tawun|tawu|bawu|bawug|mawu|mawun|nawu|nawun|kaway|lawas|dawat|kawat|waswas)$/;
    const addLRecovery = (form) => {
      if (W_ROOT_GUARD.test(form)) return;
      if (form.includes("uw")) pushUnique(form.replace(/uw/g, "ul"));
      if (form.includes("aw") && form.length >= 4) pushUnique(form.replace(/aw(?=[aiu]|$)/g, "al"));
      if (form.includes("iw") && form.length >= 4) pushUnique(form.replace(/iw(?=[aiu]|$)/g, "il"));
    };
    addLRecovery(clean);
    // Generic C1C2 ending recovery (e.g. sabt -> sabut, hatg -> hatag, lawg -> lawug -> lalug!)
    const m = clean.match(/^([a-z]+[aiu])([bcdfghklmnprstwy])([bcdfghklmnprstwy])$/);
    if (m && clean.length >= 4 && clean.length <= 7) {
      const expanded = [m[1] + m[2] + "u" + m[3], m[1] + m[2] + "a" + m[3], m[1] + m[2] + "i" + m[3]];
      for (const ex of expanded) {
        pushUnique(ex);
        // Chain syncope expansion with intervocalic l->w recovery (e.g. lawg -> lawug -> lalug, hawk -> hawuk -> haluk, baws -> bawus -> balus!)
        addLRecovery(ex);
      }
    }
    return out;
  }

  function expandNasalRoots(stem, nasalType) {
    const out = [stem];
    if (nasalType === "m") {
      out.push("p" + stem, "b" + stem);
    } else if (nasalType === "n") {
      out.push("t" + stem, "d" + stem, "s" + stem);
    } else if (nasalType === "ng") {
      out.push("k" + stem, "g" + stem);
    }
    return out;
  }

  const DEMONSTRATIVE_LEAD = new Set([
    "karung", "karun", "kining", "kini", "kanang", "kana", "kadtung", "kadtu",
    "ning", "nang", "tung", "niining", "nianang", "niadtung", "aning", "anang",
    "usa", "matag", "iyang", "akung", "imung", "atung", "amung", "ilang", "sa", "ang",
  ]);

  function generateStemHypotheses(foldWord, prevFold = "") {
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

    // 2. Enclitics (-ng, -y, -g)
    const bases = [{ w: foldWord, extraPills: [] }];
    if (foldWord.length >= 4 && foldWord.endsWith("ng")) {
      bases.push({ w: foldWord.slice(0, -2), extraPills: ["+ linker -ng"] });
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

      // Bare syncope / colloquial Cebuano intervocalic L-deletion (skip on enclitic-stripped bases to prevent táwong->talun, pagtáwag->tala, báwog->bálu!)
      if (!b.extraPills.length) {
        for (const syn of expandSyncopeStems(w)) {
          if (syn !== w) add(syn, null, ["colloquial form"], 0.35);
        }
      }

      // Demonstrative noun suffix -a / -ha (e.g. karong panahóna -> panahon, kining libroha -> libro)
      if (DEMONSTRATIVE_LEAD.has(prevFold)) {
        if (w.endsWith("ha") && w.length >= 5) {
          add(w.slice(0, -2), "noun", ["+ demonstrative -ha", ...b.extraPills], 0.25);
        }
        if (w.endsWith("a") && w.length >= 5) {
          add(w.slice(0, -1), "noun", ["+ demonstrative -a", ...b.extraPills], 0.3);
        }
      }

      // Hyphenated reduplication (e.g. layo-layo, naglukso-lukso, naglangoy-langoy, pag-apil-apil)
      if (w.includes("-")) {
        const segs = w.split("-").filter(Boolean);
        if (segs.length === 2) {
          const [s1, s2] = segs;
          if (s1 === s2 && s1.length >= 2) {
            add(s1, null, ["casual / moderate repetition", ...b.extraPills], 0.25);
          } else {
            for (const pr of PREFIX_RULES) {
              if (s1.startsWith(pr.p) && s1.length >= pr.p.length + 2) {
                const rem1 = s1.slice(pr.p.length);
                if (rem1 === s2 || s2.startsWith(rem1)) {
                  add(rem1, pr.pos, [...pr.pills, "repeated action", ...b.extraPills], 0.3);
                }
              }
            }
          }
        } else if (segs.length === 3 && segs[1] === segs[2]) {
          // Prefix + hyphen + reduplicated root: pag-apil-apil -> pag- + apil
          for (const pr of PREFIX_RULES) {
            if (segs[0] === pr.p) {
              add(segs[1], pr.pos, [...pr.pills, "repeated action", ...b.extraPills], 0.3);
              break;
            }
          }
        }
      }

      // Superlative circumfix kina-...-an / kina-...-han (e.g. kinatás-ang -> taas, kinahiladman -> ilawum)
      if (w.startsWith("kina") && (w.endsWith("an") || w.endsWith("han")) && w.length >= 8) {
        const inner = w.slice(4, w.endsWith("han") ? -3 : -2).replace(/^-+|-+$/g, "");
        add(inner, "adjective", ["superlative (kina-...-an)", ...b.extraPills], 0.25);
        for (const syn of expandSyncopeStems(inner)) {
          add(syn, "adjective", ["superlative (kina-...-an)", ...b.extraPills], 0.3);
        }
      }

      // Circumfix ka-...-an
      if (w.startsWith("ka") && (w.endsWith("an") || w.endsWith("han")) && w.length >= 6) {
        const inner = w.slice(2, w.endsWith("han") ? -3 : -2).replace(/^-+|-+$/g, "");
        add(inner, "noun", ["collective / abstract ka-...-an", ...b.extraPills], 0.3);
        if (inner.endsWith("r")) add(inner.slice(0, -1) + "d", "noun", ["collective / abstract ka-...-an", ...b.extraPills], 0.4);
        for (const syn of expandSyncopeStems(inner)) {
          add(syn, "noun", ["collective / abstract ka-...-an", ...b.extraPills], 0.35);
        }
      }

      // Adjectival circumfix ma-...-on / ma-...-hon (skip maka-/naka- verb prefixes like makakaon!)
      if (w.startsWith("ma") && !w.startsWith("maka") && (w.endsWith("un") || w.endsWith("hun")) && w.length >= 6) {
        const inner = w.slice(2, w.endsWith("hun") ? -3 : -2).replace(/^-+|-+$/g, "");
        add(inner, "adjective", ["characterized by (ma-...-on)", ...b.extraPills], 0.22);
        if (inner.endsWith("r")) add(inner.slice(0, -1) + "d", "adjective", ["characterized by (ma-...-on)", ...b.extraPills], 0.3);
        for (const syn of expandSyncopeStems(inner)) {
          add(syn, "adjective", ["characterized by (ma-...-on)", ...b.extraPills], 0.28);
        }
        // ma- + -in- + -on (e.g. matinabangon -> tabang, mabinantayon -> bantay, mapinanggaon -> pangga)
        const inAdj = inner.match(/^([bcdfghklmnprstwy])in([aiu].+)$/);
        if (inAdj) {
          const inRoot = inAdj[1] + inAdj[2];
          add(inRoot, "adjective", ["characterized by (ma-...-in-...-on)", ...b.extraPills], 0.25);
          for (const syn of expandSyncopeStems(inRoot)) {
            add(syn, "adjective", ["characterized by (ma-...-in-...-on)", ...b.extraPills], 0.3);
          }
        }
      }

      // Agent-noun CV-reduplication: mag-aawit -> awit, magdudulà -> dulà, magsusulat -> sulat, magtutudlò -> tudlò
      const agentMatch = w.match(/^(?:mag|nag)-?([bcdfghklmnprstwy]?[aiu])\1([a-z]{2,})$/);
      if (agentMatch) {
        const agentRoot = agentMatch[1] + agentMatch[2];
        add(agentRoot, "noun", ["occupation / doer noun", ...b.extraPills], 0.25);
      }

      // Diminutive Cu- reduplication: pupananghid -> pananghid, bubaratu -> baratu
      const dimMatch = w.match(/^([bcdfghklmnprstwy])u(\1[a-z]{3,})$/);
      if (dimMatch) {
        add(dimMatch[2], null, ["casual / mild diminutive", ...b.extraPills], 0.35);
      }

      // Mutual / manner -in-...-ay / -in-...-anay / mag-/nag- + -in-: magsinabtanay, magkasinabtanay, magtinarong
      const mutInMatch = w.match(/^(magka|nagka|mag|nag|pag)([bcdfghklmnprstwy])in([a-z]+?)(anay|hay|ay)?$/);
      if (mutInMatch) {
        const pPos = mutInMatch[1] === "pag" ? "noun" : "verb";
        const pPills = mutInMatch[4]
          ? [mutInMatch[1] === "pag" ? "mutual action noun" : "mutual action (-in-...-ay)", ...b.extraPills]
          : ["deliberate / manner (-in-)", ...b.extraPills];
        const mutStem = mutInMatch[2] + mutInMatch[3];
        add(mutStem, pPos, pPills, 0.3);
        for (const syn of expandSyncopeStems(mutStem)) {
          add(syn, pPos, pPills, 0.32);
        }
      }

      // Verbal circumfixes gi-...-an / ma-...-an / na-...-an / maka-...-an / naka-...-an / hi-...-an / pag-...-an
      for (const [pref, pPills, pPos] of [
        ["maka", ["potential / accidental", "future"], "verb"],
        ["naka", ["potential / accidental", "past"], "verb"],
        ["gipang", ["place / recipient", "plural", "past"], "verb"],
        ["mapang", ["potential", "plural", "future"], "verb"],
        ["napang", ["potential", "plural", "past"], "verb"],
        ["gipa", ["causative", "place / recipient", "past"], "verb"],
        ["mapa", ["causative potential", "future"], "verb"],
        ["napa", ["causative potential", "past"], "verb"],
        ["mahi", ["potential / accidental", "future"], "verb"],
        ["nahi", ["accidental / happened to", "past"], "verb"],
        ["gi", ["place / recipient focus", "ongoing / past"], "verb"],
        ["ma", ["possible place / recipient", "future"], "verb"],
        ["na", ["possible place / recipient", "past"], "verb"],
        ["hi", ["accidental / unexpected"], "verb"],
        ["pag", ["action noun"], "noun"],
      ]) {
        if (w.startsWith(pref) && (w.endsWith("an") || w.endsWith("han")) && w.length >= pref.length + 4) {
          const inner = w.slice(pref.length, w.endsWith("han") ? -3 : -2).replace(/^-+|-+$/g, "");
          const shortPen = inner.length <= 3 ? 1.4 : 0.35;
          add(inner, pPos, [...pPills, ...b.extraPills], shortPen);
          if (inner.endsWith("r")) add(inner.slice(0, -1) + "d", pPos, [...pPills, ...b.extraPills], shortPen + 0.1);
          for (const syn of expandSyncopeStems(inner)) {
            add(syn, pPos, [...pPills, ...b.extraPills], 0.4);
          }
        }
      }

      // Prefixes (plus prefix + suffix + syncope + unhyphenated reduplication)
      for (const pr of PREFIX_RULES) {
        if (w.startsWith(pr.p) && w.length >= pr.p.length + 2) {
          const rem = w.slice(pr.p.length).replace(/^-/, "");
          if (rem.length < 2) continue;
          const stems = pr.nasal ? expandNasalRoots(rem, pr.nasal) : [rem];
          for (const st of stems) {
            const stemShortPen = st.length <= 3 && pr.p.length <= 2 ? 1.35 : (pr.p.length === 1 ? 1.15 : 0.4);
            add(st, pr.pos, [...pr.pills, ...b.extraPills], stemShortPen);
            for (const syn of expandSyncopeStems(st)) {
              add(syn, pr.pos, [...pr.pills, ...b.extraPills], 0.45);
            }
            // Prefixed unhyphenated reduplication: nagsakaysakay -> nag- + sakay
            if (!st.includes("-") && st.length >= 6 && st.length % 2 === 0) {
              const half = st.slice(0, st.length / 2);
              if (half === st.slice(st.length / 2)) {
                add(half, pr.pos, [...pr.pills, "repeated / casual action", ...b.extraPills], 0.4);
              }
            }
            for (const sr of SUFFIX_RULES) {
              if (st.endsWith(sr.s) && st.length >= sr.s.length + 3) {
                const sRem = st.slice(0, -sr.s.length).replace(/-+$/g, "");
                const comboPen = sRem.length <= 3 ? 1.55 : (sr.s.length === 1 ? 0.95 : 0.55);
                add(sRem, pr.pos, [...pr.pills, ...b.extraPills], comboPen);
                if (sRem.endsWith("r")) add(sRem.slice(0, -1) + "d", pr.pos, [...pr.pills, ...b.extraPills], 0.65);
                for (const syn of expandSyncopeStems(sRem)) {
                  add(syn, pr.pos, [...pr.pills, ...b.extraPills], 0.5);
                }
              }
            }
          }
        }
      }

      // Infix -in- / vowel-initial in- / infix -um- (with syncope recovery for linakwan, pinusilay, etc.)
      const inMatch = w.match(/^([bcdfghklmnprstwyz])in([aiu].+)$/);
      if (inMatch) {
        const root = inMatch[1] + inMatch[2];
        add(root, "adjective", ["passive / style (-in-)", ...b.extraPills], 0.45);
        for (const syn of expandSyncopeStems(root)) {
          add(syn, "adjective", ["passive / style (-in-)", ...b.extraPills], 0.5);
        }
        if ((root.endsWith("an") || root.endsWith("ay")) && root.length >= 5) {
          const baseR = root.slice(0, -2);
          const inLabel = root.endsWith("ay") ? "mutual (-in-...-ay)" : "manner / result (-in-...-an)";
          add(baseR, "noun", [inLabel, ...b.extraPills], 0.5);
          for (const syn of expandSyncopeStems(baseR)) {
            add(syn, "noun", [inLabel, ...b.extraPills], 0.52);
          }
        }
      }
      const inVowelMatch = w.match(/^in([aiu][a-z]{2,})$/);
      if (inVowelMatch) {
        add(inVowelMatch[1], "adjective", ["passive / result (in-)", ...b.extraPills], 0.5);
      }
      const umMatch = w.match(/^([bcdfghklmnprstwyz])um([aiu].+)$/);
      if (umMatch) {
        add(umMatch[1] + umMatch[2], "verb", ["active (-um-)", ...b.extraPills], 0.5);
      }

      // Suffixes alone (with syncope stem recovery!)
      for (const sr of SUFFIX_RULES) {
        if (w.endsWith(sr.s) && w.length >= sr.s.length + 3) {
          const rem = w.slice(0, -sr.s.length).replace(/-+$/g, "");
          add(rem, sr.pos, [...sr.pills, ...b.extraPills], sr.s.length === 1 ? 1.05 : 0.45);
          if (rem.endsWith("r")) add(rem.slice(0, -1) + "d", sr.pos, [...sr.pills, ...b.extraPills], 0.55);
          for (const syn of expandSyncopeStems(rem)) {
            add(syn, sr.pos, [...sr.pills, ...b.extraPills], 0.45);
          }
        }
      }

      // Unhyphenated full reduplication (e.g. balaybalay -> balay, dugaydugay -> dugay)
      if (!w.includes("-") && w.length >= 6 && w.length % 2 === 0) {
        const half = w.slice(0, w.length / 2);
        if (half === w.slice(w.length / 2)) {
          add(half, null, ["diminutive / casual repetition", ...b.extraPills], 0.35);
        }
      }
    }

    return hyps;
  }

  // ---------------------------------------------------------------------------
  // 9. Sense Sanitizer, Cross-Reference Dereferencer & Bilingual Scorer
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

  function looksLikeExampleLeak(text) {
    const s = String(text || "").trim();
    if (!s) return true;
    // Reject broken leading-period Wolff example leaks like ". Ása man ning dyípa, bay? Where..."
    if (/^\.\s*[A-ZÁÉÍÓÚÀÈÌÒÙ]/.test(s)) return true;
    // Reject unparsed question + English translation pairs leaked into glosses
    if (/[áéíóúàèìòùÁÉÍÓÚÀÈÌÒÙ].*\?\s+[A-Z]/.test(s)) return true;
    return false;
  }

  function cleanBriefGloss(rawText) {
    let s = String(rawText || "").trim();
    if (looksLikeExampleLeak(s) || /^\.?\s*=\s*/.test(s) || /^for forms beginning with\b/i.test(s)) return { main: "", notes: [] };

    // Strip dagger symbols, subscripts, bracketed Wolff slot templates, trailing cross-refs, and expand Wolff shorthand
    s = s
      .replace(/[†‡]/g, "")
      .replace(/[₀₁₂₃₄₅₆₇₈₉]/g, "")
      .replace(/\[[^\]]{1,48}\]/g, " ")
      .replace(/^(?:voc|pl|sg|dim|fig|lit|coll|arch|obs|sl|derog|euph)\.\s+/i, "")
      .replace(/[.;,]?\s*\bsee\s+(?:also\s+)?[a-záéíóúàèìòùñ'’-]+(?:\s+for\s+[^.;]+)?\.?$/i, "")
      .replace(/(^|[^\w])s\.\s*o\.(?=$|[\s,.;:!?)])/g, "$1someone")
      .replace(/(^|[^\w])s\.\s*t\.(?=$|[\s,.;:!?)])/g, "$1something")
      .replace(/(^|[^\w])k\.\s*o\.(?=$|[\s,.;:!?)])/g, "$1kind of")
      .replace(/(^|[^\w])s\.\s*w\.(?=$|[\s,.;:!?)])/g, "$1somewhere")
      .replace(/(^|[^\w])esp\.(?=$|[\s,.;:!?)])/g, "$1especially")
      .replace(/(^|[^\w])usu\.(?=$|[\s,.;:!?)])/g, "$1usually")
      .replace(/(^|[^\w])lit\.(?=$|[\s,.;:!?)])/g, "$1literally")
      .replace(/(^|[^\w])coll\.(?=$|[\s,.;:!?)])/g, "$1colloquial")
      .replace(/\bborned on\b/gi, "was born")
      .replace(/\bborned\b/gi, "born");

    const extracted = extractParentheticalNotes(s);
    let main = extracted.main.replace(/\.\s*$/, "").trim();
    // Strip inline Wolff example sentences leaked after a period (e.g. "peso, the Philippine unit of currency . Un písu, One peso")
    const inlineExIdx = main.search(/\s*\.\s+[A-ZÁÉÍÓÚÀÈÌÒÙ]/);
    if (inlineExIdx >= 10) {
      main = main.slice(0, inlineExIdx).trim();
    }

    if (main.length > 68 && main.includes(";")) {
      main = main.split(";")[0].trim();
    }
    if (main.length > 74) {
      const parts = main.split(/,\s*/);
      let acc = parts[0];
      if (parts[1] && acc.length + parts[1].length < 62) {
        acc += ", " + parts[1];
      }
      main = acc;
    }
    main = main.replace(/\.\s*$/, "").trim();
    // Reject empty, 1-char, bare grammatical abbreviation ("voc", "pl"), unresolved cross-ref, or punctuation-only artifacts
    if (
      main.length < 2 ||
      !/[a-zA-Z]/.test(main) ||
      /^\.?\s*=\s*/.test(main) ||
      /^for forms beginning with\b/i.test(main) ||
      /^(?:voc|pl|sg|dim|abbr|arch|obs|fig|lit|coll|sl|derog|euph|var|cf|syn|ant|not without l|interrogative)\.?$/i.test(main) ||
      looksLikeExampleLeak(main)
    ) {
      return { main: "", notes: [] };
    }
    return { main, notes: extracted.notes };
  }

  // Dereference Wolff cross-reference glosses like "= gubirnu", "= *abubhu", "see *búlung"
  function extractCrossRefTarget(text) {
    const s = String(text || "").replace(/[†‡]/g, "").trim();
    const mEq = s.match(/^=\s*\*?([A-Za-zÁÉÍÓÚáéíóúÀÈÌÒÙàèìòùÑñ'’-]+)/);
    if (mEq) return mEq[1].replace(/[₀₁₂₃₄₅₆₇₈₉.,;:]+$/g, "");
    const mSee = s.match(/^see\s+\*?([A-Za-zÁÉÍÓÚáéíóúÀÈÌÒÙàèìòùÑñ'’-]+)/i);
    if (mSee) return mSee[1].replace(/[₀₁₂₃₄₅₆₇₈₉.,;:]+$/g, "");
    return null;
  }

  function resolveCrossRefGloss(rawSenseText, wolffLookup, cards, depth = 0, visited = new Set(), preferWolff = false) {
    if (depth > 3) return null;
    const target = extractCrossRefTarget(rawSenseText);
    if (!target) return null;
    const fTarget = foldWolff(target);
    if (!fTarget || visited.has(fTarget)) return null;
    visited.add(fTarget);

    const lookupInWolff = () => {
      if (!wolffLookup) return null;
      const hit = wolffLookup(target);
      if (hit && hit.heads && hit.heads.length) {
        for (const hEntry of hit.heads) {
          for (const sec of (hEntry.sec || []).slice(0, 2)) {
            for (const grp of sec.g || []) {
              for (const s of (grp.s || []).slice(0, 3)) {
                if (!s.t) continue;
                const nestedTarget = extractCrossRefTarget(s.t);
                if (nestedTarget) {
                  const nested = resolveCrossRefGloss(s.t, wolffLookup, cards, depth + 1, visited, preferWolff);
                  if (nested) return nested;
                  continue;
                }
                const cleaned = cleanBriefGloss(s.t);
                if (cleaned.main) {
                  return {
                    en: cleaned.main,
                    tl: "",
                    pos: mapPosCode(grp.p || hEntry.pos),
                    notes: cleaned.notes,
                    wolffHw: cleanHeadword(hEntry.hw),
                  };
                }
              }
            }
          }
        }
      }
      return null;
    };

    const lookupInCards = () => {
      if (!cards || !cards.has(fTarget)) return null;
      const cList = cards.get(fTarget);
      for (const c of cList) {
        const cleaned = cleanBriefGloss(c.enClean);
        if (cleaned.main && !extractCrossRefTarget(cleaned.main)) {
          return {
            en: cleaned.main,
            tl: String(c.tlClean || "").split(/\s*[;/]\s*/)[0].trim(),
            pos: (c.posTags && c.posTags[0]) ? mapPosCode(c.posTags[0].key || c.posTags[0].label) : null,
            notes: cleaned.notes,
          };
        }
      }
      return null;
    };

    if (preferWolff) {
      return lookupInWolff() || lookupInCards();
    }
    return lookupInCards() || lookupInWolff();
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

  function extractVowelMarks(word) {
    const marks = [];
    const chars = Array.from(String(word || "").normalize("NFC"));
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      const base = stripDiacritics(ch);
      if (base.length === 1 && /[aeiouAEIOU]/.test(base)) {
        const next = chars[i + 1] || "";
        const nfd = (ch + (next && /[\u0300-\u036f]/.test(next) ? next : "")).normalize("NFD");
        const m = nfd.slice(1);
        if (m.includes("\u0301")) marks.push("acute");
        else if (m.includes("\u0300") || m.includes("\u0302")) marks.push("grave");
        else marks.push(null);
        if (next && /[\u0300-\u036f]/.test(next)) i++;
      }
    }
    return marks;
  }

  function computeDiacriticBonus(rawTok, candWord, diacritized = false) {
    if (!rawTok || !candWord) return 0;
    // Only compare exact vowel-mark patterns when both tokens represent the same folded word
    if (foldWolff(rawTok) !== foldWolff(candWord)) return 0;
    const rawMarks = extractVowelMarks(rawTok);
    const candMarks = extractVowelMarks(candWord);
    if (!rawMarks.length || rawMarks.length !== candMarks.length) return 0;
    const rawHasDiac = rawMarks.some((m) => m !== null);
    const candHasDiac = candMarks.some((m) => m !== null);
    const exactMatch = rawMarks.every((m, i) => m === candMarks[i]);

    if (rawHasDiac) {
      return exactMatch ? 26 : -18;
    }
    // When reading diacritized Cebuano text (books / audited sentences), an unmarked token
    // specifically matches an unmarked Wolff headword (wala=left, tuo=right, sulod=inside, butang=thing, tulo=three)
    if (diacritized) {
      return !candHasDiac ? 18 : -14;
    }
    return 0;
  }

  function inferSentencePosHint(rawTok, foldTok, wordIdx, wordTokens) {
    const prevFold = wordIdx > 0 ? foldWolff(wordTokens[wordIdx - 1]) : "";
    const nextFold = wordIdx < wordTokens.length - 1 ? foldWolff(wordTokens[wordIdx + 1]) : "";
    const next2Fold = wordIdx < wordTokens.length - 2 ? foldWolff(wordTokens[wordIdx + 2]) : "";
    const nextIsContent = Boolean(nextFold) && !/^(ug|og|sa|ang|nga|kay|apan|piru|kun|kung|na|pa|ba|ra|man|lang|sab|pud|usab|gyud|jud)$/.test(nextFold);
    if (nextFold === "nga" || (foldTok.endsWith("ng") && nextIsContent && foldTok !== "butang")) return "adjective";
    if (prevFold === "mas" || prevFold === "labing" || nextFold === "kaayu") return "adjective";

    // Cebuano predicate-initial bare stative / adjective before focus marker "ang" / "si" / demonstrative
    // e.g. "Basa ang yuta", "Puno ang baso", "Puno sa tubig", "Luto na ang mangga", "Buhi pa ang isda"
    const hasVerbAffix = /^(nag|mag|ni|mi|mu|gi|na|ma|naka|maka|mang|nang|man|nan|mam|nam|pag|ipa|gipa)/.test(foldTok);
    const clauseLead = wordIdx === 0 || /^(kay|apan|piru|nga|samtang|ug|kun|kung|bisan|arun)$/.test(prevFold);
    if (!hasVerbAffix && clauseLead) {
      if (
        nextFold === "ang" || nextFold === "si" || nextFold === "kini" || nextFold === "kana" || nextFold === "kadtu" ||
        ((nextFold === "na" || nextFold === "pa" || nextFold === "man" || nextFold === "gyud" || nextFold === "kaayu") &&
          (next2Fold === "ang" || next2Fold === "si" || next2Fold === "sa" || next2Fold === "kini" || next2Fold === ""))
      ) {
        return "adjective";
      }
      if (nextFold === "sa" && foldTok === "punu" && !/^(kahuy|mangga|lubi|saging|kawayan|bulak|tanum)$/.test(next2Fold)) {
        return "adjective";
      }
    }

    if (
      prevFold === "ang" || prevFold === "mga" || prevFold === "sa" || prevFold === "ug" ||
      prevFold === "si" || prevFold === "ni" || prevFold === "nga" || prevFold === "ka" ||
      prevFold === "kuy" || prevFold === "way" || prevFold === "walay" ||
      prevFold === "naay" || prevFold === "dunay" || prevFold === "adunay" || prevFold === "may" ||
      (prevFold.length >= 4 && prevFold.endsWith("ng"))
    ) {
      return "noun";
    }
    return null;
  }

  // Stopwords excluded from neighbor-context profiling in monolingual Cebuano books
  const BOOK_CONTEXT_CEB_STOP = new Set([
    "ang", "sa", "ug", "og", "nga", "si", "ni", "sina", "nila", "kang", "mga",
    "na", "pa", "ba", "ra", "man", "lang", "sab", "pud", "usab", "gyud", "jud", "gayud",
    "kay", "apan", "piru", "kun", "kung", "samtang", "arun", "para", "bisan",
    "aku", "ku", "ikaw", "ka", "siya", "sya", "kami", "mi", "kita", "ta", "kamu", "mu", "sila",
    "naku", "nimu", "niya", "natu", "namu", "ninyu", "akung", "imung", "iyang", "atung", "amung", "inyung", "ilang",
    "kini", "kana", "kadtu", "kining", "kanang", "kadtung", "ning", "nang", "tung",
    "wala", "wa", "walay", "way", "dili", "di", "may", "naa", "naay", "duna", "dunay", "aduna", "adunay",
    "usa", "ka", "mau", "maung", "mauy", "dinhi", "diha", "didtu",
  ]);

  // Semantic domain bridges grounded in Wolff's (1972) core senses for high-ambiguity unaccented Cebuano homographs
  const WOLFF_SEMANTIC_BRIDGES = [
    {
      senseKeys: ["wet", "watery", "damp", "soak"],
      contextKeys: ["water", "rain", "river", "stream", "sea", "ocean", "ground", "earth", "soil", "mud", "cloth", "dress", "shirt", "wash", "swim", "bath", "puddle", "flood", "sweat", "tear", "drop", "umbrella", "tubig", "ulan", "uwan", "sapa", "dagat", "yuta", "lapuk", "sinina", "ligu", "hugas", "payung"],
    },
    {
      senseKeys: ["read", "reading", "aloud", "peruse"],
      contextKeys: ["book", "letter", "story", "school", "teacher", "student", "paper", "page", "word", "write", "study", "learn", "newspaper", "bible", "poem", "lesson", "class", "library", "libru", "sulat", "isturya", "sugilanun", "iskwilahan", "maistra", "maistru", "papel", "papil", "basa", "tuun"],
    },
    {
      senseKeys: ["trunk", "tree", "stem", "plant"],
      contextKeys: ["tree", "wood", "mango", "coconut", "banana", "bamboo", "leaf", "branch", "fruit", "forest", "woods", "shade", "climb", "root", "bird", "nest", "flower", "garden", "under", "kahuy", "mangga", "lubi", "saging", "kawayan", "dahon", "dahun", "sanga", "bunga", "lasang", "langgam", "ilawum", "silung", "tanum"],
    },
    {
      senseKeys: ["filled", "full", "fill", "covered"],
      contextKeys: ["water", "glass", "cup", "pail", "bucket", "basket", "bag", "sack", "pocket", "room", "house", "people", "joy", "happy", "glad", "food", "rice", "fish", "fruit", "overflow", "empty", "tubig", "basu", "baldi", "baskit", "saku", "bulsa", "lawak", "tawu", "kalipay", "lipay", "pagkaun", "kan-un"],
    },
    {
      senseKeys: ["right", "hand", "side"],
      contextKeys: ["left", "hand", "arm", "foot", "leg", "eye", "ear", "turn", "side", "road", "path", "way", "corner", "direction", "wala", "kamut", "tiil", "mata", "liku", "lisu", "kilid", "dalan", "bahin", "dapit"],
    },
    {
      senseKeys: ["believe", "heed", "obey", "trust"],
      contextKeys: ["true", "truth", "word", "say", "tell", "speak", "god", "lord", "promise", "story", "advice", "listen", "lie", "heart", "faith", "tinuud", "sulti", "pulung", "ginuu", "diyus", "dius", "saad", "tambag", "paminaw", "bakak", "kasingkasing"],
    },
    {
      senseKeys: ["cook", "cooked", "boil", "roast", "fry"],
      contextKeys: ["food", "rice", "kitchen", "pot", "pan", "fire", "stove", "eat", "meal", "delicious", "tasty", "soup", "fish", "meat", "vegetable", "mother", "dinner", "breakfast", "lunch", "kusina", "kaldaru", "kalayu", "kaun", "pagkaun", "kan-un", "sud-an", "lami", "sabaw", "isda", "karni", "utan", "nanay", "mama"],
    },
    {
      senseKeys: ["ripe", "mature"],
      contextKeys: ["fruit", "mango", "banana", "papaya", "sweet", "yellow", "tree", "harvest", "pick", "raw", "green", "prutas", "bunga", "mangga", "saging", "kapayas", "tam-is", "dalag", "hilaw", "pupu"],
    },
    {
      senseKeys: ["sin", "fault", "wrong", "offense", "blame"],
      contextKeys: ["forgive", "god", "lord", "evil", "bad", "mistake", "sorry", "repent", "punish", "law", "command", "pasaylu", "ginuu", "diyus", "dius", "dautan", "sayup", "silut", "balaud"],
    },
    {
      senseKeys: ["living", "room", "parlor"],
      contextKeys: ["house", "home", "chair", "table", "floor", "sit", "guest", "visitor", "door", "window", "balay", "lingkuranan", "lamisa", "sawug", "lingkud", "bisita", "pultahan"],
    },
    {
      senseKeys: ["grow", "sprout", "growth", "rise"],
      contextKeys: ["plant", "tree", "seed", "soil", "earth", "water", "tall", "big", "child", "flower", "leaf", "sun", "garden", "farm", "tanum", "kahuy", "lisu", "yuta", "tubig", "taas", "daku", "bata", "bulak", "dahun", "adlaw", "uma"],
    },
    {
      senseKeys: ["sugar", "cane"],
      contextKeys: ["sweet", "sugar", "field", "farm", "chew", "juice", "harvest", "tam-is", "asukar", "uma", "kalamay"],
    },
    {
      senseKeys: ["color", "hue", "colour", "dye"],
      contextKeys: ["red", "blue", "yellow", "green", "white", "black", "orange", "purple", "pink", "rainbow", "paint", "draw", "pretty", "beautiful", "bright", "flower", "dress", "comb", "butterfly", "bird", "pula", "asul", "dalag", "birdi", "puti", "itum", "balangaw", "nindut", "bulak", "sinina", "sudlay", "alibangbang", "langgam"],
    },
    {
      senseKeys: ["alive", "living", "life"],
      contextKeys: ["dead", "die", "death", "breathe", "animal", "fish", "bird", "heart", "world", "health", "patay", "namatay", "ginhawa", "hayup", "isda", "langgam", "kalibutan"],
    },
    {
      senseKeys: ["free", "release", "escape"],
      contextKeys: ["cage", "pen", "rope", "tie", "hold", "catch", "bird", "animal", "prison", "let", "hawla", "tangkal", "pisi", "hikut", "kuput", "dakup"],
    },
    {
      senseKeys: ["feed", "slop", "fodder", "grain"],
      contextKeys: ["animal", "chick", "birdling", "chicken", "pig", "dog", "cat", "goat", "cow", "duck", "bird", "carabao", "horse", "pet", "drink", "water", "yard", "farm", "pisu", "manuk", "babuy", "iru", "iring", "kanding", "baka", "patu", "itik", "kabaw", "hayup", "mananap", "paimnun", "inum", "tubig", "tugkaran", "uma", "amigo"],
    },
    {
      senseKeys: ["body", "health", "healthy", "physical"],
      contextKeys: ["milk", "eat", "food", "exercise", "strong", "healthy", "sick", "wash", "bath", "water", "head", "hand", "foot", "heart", "gatas", "kaun", "himsug", "ligu", "sakit", "kamut", "tiil", "ulu", "tambuk", "niwang", "ehersisyu", "sustansya"],
    },
    {
      senseKeys: ["moon", "month", "rainbow", "rain", "sky", "star", "cloud", "sun"],
      contextKeys: ["night", "sky", "star", "bright", "light", "dark", "sun", "cloud", "rain", "color", "arch", "gabii", "langit", "kalangitan", "bituun", "hayag", "ngitngit", "adlaw", "panganud", "dag-um", "ulan", "uwan", "kulur", "badlis", "balangaw"],
    },
    {
      senseKeys: ["help", "assist", "aid", "support", "rescue"],
      contextKeys: ["friend", "family", "mother", "father", "child", "work", "need", "good", "kind", "thank", "people", "community", "higala", "pamilya", "mama", "nanay", "papa", "tatay", "bata", "trabahu", "salamat", "tawu", "daku", "maayu", "buutan"],
    },
    {
      senseKeys: ["play", "game", "toy", "fun", "enjoy", "amuse"],
      contextKeys: ["child", "friend", "ball", "kite", "doll", "dog", "puppy", "goat", "happy", "laugh", "yard", "park", "run", "bata", "higala", "bula", "tabanug", "munyika", "duwaan", "ituy", "iru", "kanding", "lipay", "lingaw", "katawa", "dagan", "tugkaran"],
    },
    {
      senseKeys: ["write", "letter", "pencil", "paper", "draw"],
      contextKeys: ["pencil", "pen", "paper", "book", "school", "teacher", "student", "read", "study", "name", "class", "lapis", "papil", "libru", "iskwilahan", "tunghaan", "maistra", "maistru", "istudyanti", "basa", "tuun", "ngalan", "klasi"],
    },
    {
      senseKeys: ["spice", "seasoning", "vegetable", "viand", "dish"],
      contextKeys: ["rice", "food", "market", "cook", "kitchen", "soup", "fish", "meat", "ginger", "vinegar", "soy", "corn", "plant", "garden", "bugas", "kan-un", "sud-an", "mirkadu", "lutu", "kusina", "sabaw", "isda", "karni", "luy-a", "suka", "tuyu", "mais", "tanum", "prutas", "gulay"],
    },
    {
      senseKeys: ["wait", "await", "bus", "station", "terminal", "ride"],
      contextKeys: ["arrive", "come", "bus", "car", "jeep", "road", "home", "go", "time", "watch", "clock", "friend", "father", "abut", "sakay", "dalan", "pauli", "adtu", "uras", "rilu", "higala", "tatay"],
    },
  ];

  function extractCebTokensFromText(text) {
    const out = [];
    const m = String(text || "").match(/[\p{L}\p{M}]+(?:[-'’][\p{L}\p{M}]+)*/gu) || [];
    for (const tok of m) {
      const f = foldWolff(tok);
      if (f && f.length >= 2) out.push(f);
    }
    return out;
  }

  function buildBookContextProfile(wordIdx, wordTokens, ctx, wolffLookup) {
    const bookEnStems = extractContentStems([ctx.bookCtx || "", ctx.imgCtx || ""].filter(Boolean).join(" "));
    const sentenceCebSet = new Set();
    const neighborCeb = new Set();
    const neighborEnStems = new Set();
    const targetFold = wordIdx >= 0 && wordIdx < wordTokens.length ? foldWolff(wordTokens[wordIdx]) : "";

    const contentNeighbors = [];
    for (let i = 0; i < wordTokens.length; i++) {
      const f = foldWolff(wordTokens[i]);
      if (!f) continue;
      sentenceCebSet.add(f);
      if (i === wordIdx || f === targetFold) continue;
      if (!BOOK_CONTEXT_CEB_STOP.has(f) && f.length >= 3) {
        neighborCeb.add(f);
        contentNeighbors.push(f);
      }
    }

    if (ctx.pageCeb) {
      const pageToks = extractCebTokensFromText(ctx.pageCeb);
      for (const f of pageToks) {
        if (f === targetFold || BOOK_CONTEXT_CEB_STOP.has(f) || f.length < 3) continue;
        if (!neighborCeb.has(f)) {
          neighborCeb.add(f);
          if (contentNeighbors.length < 22) contentNeighbors.push(f);
        }
      }
    }

    // Whole-book Cebuano story title + recurring keywords (so sparse pages still inherit full story theme!)
    if (ctx.bookCeb) {
      const bookToks = extractCebTokensFromText(ctx.bookCeb);
      for (const f of bookToks) {
        if (f === targetFold || BOOK_CONTEXT_CEB_STOP.has(f) || f.length < 3) continue;
        if (!neighborCeb.has(f)) {
          neighborCeb.add(f);
          if (contentNeighbors.length < 32) contentNeighbors.push(f);
        }
      }
    }

    // Pull primary Wolff glosses of surrounding Cebuano content words for monolingual disambiguation!
    if (wolffLookup) {
      const inspected = new Set();
      for (const nf of contentNeighbors.slice(0, 26)) {
        if (inspected.has(nf)) continue;
        inspected.add(nf);
        let hit = wolffLookup(nf);
        if (!hit) {
          // Try quick prefix strip for inflected neighbor (e.g. nag-ulan -> ulan, nagbasa -> basa)
          for (const p of ["nag", "mag", "naka", "maka", "gipa", "nang", "mang", "gi", "mi", "ni", "mu", "na", "ma", "pag"]) {
            if (nf.startsWith(p) && nf.length >= p.length + 3) {
              const rem = nf.slice(p.length).replace(/^-/, "");
              const subHit = wolffLookup(rem);
              if (subHit && subHit.heads && subHit.heads.length) {
                neighborCeb.add(rem);
                hit = subHit;
                break;
              }
            }
          }
        }
        if (hit && hit.heads && hit.heads.length) {
          // Only take unambiguous or primary glosses (max 2 entries, first 2 senses) so we don't inject noise
          for (const he of hit.heads.slice(0, 2)) {
            if (he.sup || String(he.id || "").startsWith("w-addenda")) continue;
            const s0 = he.sec && he.sec[0] && he.sec[0].g && he.sec[0].g[0] && he.sec[0].g[0].s && he.sec[0].g[0].s[0];
            if (s0 && s0.t && !extractCrossRefTarget(s0.t)) {
              const c = cleanBriefGloss(s0.t);
              if (c.main) {
                for (const st of extractContentStems(c.main)) neighborEnStems.add(st);
              }
            }
          }
        }
      }
    }

    return { bookEnStems, sentenceCebSet, neighborCeb, neighborEnStems };
  }

  function scoreCandidate(cand, enStems, tlStems, desiredPos, sentencePosHint, rawTok, ctx = {}, bookProfile = null) {
    let score = cand.baseScore || 0;
    score += computeDiacriticBonus(rawTok, cand.matchForm || cand.word, Boolean(ctx && ctx.diacritized));
    const candEnStems = extractContentStems(cand.en);

    // Lexical overlap with sentence English translation
    let enOverlap = 0;
    for (const st of candEnStems) {
      if (enStems.has(st)) enOverlap++;
    }
    if (enOverlap > 0) {
      const precision = candEnStems.size > 0 ? enOverlap / candEnStems.size : 0;
      score += 34 + enOverlap * 14 + Math.round(precision * 22);
      if (cand.en.length <= 28) score += 6;
    }

    // Lexical overlap with sentence Tagalog translation (when available!)
    if (tlStems && tlStems.size > 0 && cand.tl) {
      const candTlStems = extractTlStems(cand.tl);
      let tlOverlap = 0;
      for (const st of candTlStems) {
        if (tlStems.has(st)) tlOverlap++;
      }
      if (tlOverlap > 0) {
        score += 18 + tlOverlap * 10;
      }
    }

    // Suppress vulgar/taboo/hyper-obscure Wolff homograph senses unless explicitly corroborated by English translation
    const looksTabooOrWrongHomograph = /\b(female genitalia|genital organ|genitalia|masturbate|aborted fetus|tobacco tars|for the anus|copulate|defecate|woman['’]s nightgown|headhunters in negros|shouted simultaneously with a karate blow|broil unhusked|oil cloth|fine-toothed comb|washer;\s*disc|disc with a hole|give unwanted advice|caught,\s*snagged on a fishhook|action of heaving (?:something )?onto one['’]s shoulders|for sugar,\s*salt,\s*or dried fish|dried corn or rice grains|in plant description|storey of a building|indicate the sound of a blow|action of stoning|torture,\s*inflict unnecessary pain|undo something sewn|lie prostrate|sweet made of corn grits|for stiff and long things to warp or bend|a gaff attached to a handle|the acts of the apostles|will serve as a tan birinu|ornamental shrub planted for its leaves|general name for swifts|entry of the parties['’] name into marriage records|for young corn plants to be eaten by fowl|be eaten to get one to act in an unusual way|one['’]s wife or husband,\s*referred to in the third person|someone left to watch the house|the lord['’]s prayer|the son of man|pull something on someone|term in mahjong|in mahjong|set of dishes,\s*furniture,\s*mahjong|kind of longline sea fishing|two-man fishing boat|command for a carabao|command for a horse|hearing someone else sneezing|dried young leaf of a nipa|for animals to be shy|gambling,\s*especially in a table game|be,\s*become a groom|stump of tree or post|word to drive away chickens|internode,\s*section of a plant stem|take a man in games of chess|piece used in a game of checkers|way of playing billiards|hold on to the cue in billiards|take hold of the hand that delivers a blow|gather palm toddy|the one who is ['’]it['’] in the game of takyan|for the emotions to be deeply affected|rip off clothes|monthly menstruation|handle stuck into a frying pan|cloth-like sheath|variety of grain that gives a big yield|most feared and influential head|estimate a measurement by inspection|it['’]s going to be a profit|unopened terminal stem of plants|score in a game of tubigt|game of chance where a coin is spun|be sent into a game|grow up in a certain atmosphere|form a thought,\s*compose a song|bottle-feed an infant)\b/i.test(cand.en);
    if (looksTabooOrWrongHomograph && enOverlap === 0) {
      score -= 68;
    }

    // Primary vs secondary Wolff homograph tie-breaker (e.g. máma₁ vs máma₂, salída₁ vs salída₂) & Addenda penalty
    if (cand.wolffId && String(cand.wolffId).startsWith("w-addenda") && enOverlap === 0) {
      score -= 18;
    }
    if (cand.wolffRawHw && enOverlap === 0) {
      if (cand.wolffRawHw.includes("₁")) score += 7;
      else if (/[₂₃₄]/.test(cand.wolffRawHw)) score -= 7;
    }

    // Book Mode: Story context takes top priority over bare typographic exactness!
    if (ctx && ctx.preferWolff) {
      if (cand.isWolff) {
        score += cand.isWolffNative ? 12 : 6;
        if (cand.entryRichness) score += Math.min(7, cand.entryRichness);
      }
      // Penalize obscure specialized / rare glosses unless corroborated by context
      const looksRare = /\b(kind of|species of|ulcerated|phonograph|cockfight|radio-phono|blister gotten|mourning clothes|crack one['’]s knuckle|storey of a building|deprecatory)\b/i.test(cand.en);
      if (looksRare && enOverlap === 0 && !/\bspider\b/i.test(cand.en)) score -= 14;

      if (bookProfile) {
        // Multi-word Wolff idiom sub-section bonus/penalty
        if (cand.secHead && cand.secHead.includes(" ")) {
          const idToks = extractCebTokensFromText(cand.secHead).filter((t) => !BOOK_CONTEXT_CEB_STOP.has(t) && t !== foldWolff(rawTok));
          const allMatch = idToks.length > 0 && idToks.every((t) => bookProfile.sentenceCebSet.has(t));
          score += allMatch ? 24 : -14;
        }

        // Book title / topics / summary alignment
        if (bookProfile.bookEnStems && bookProfile.bookEnStems.size > 0) {
          let bOverlap = 0;
          for (const st of candEnStems) {
            if (bookProfile.bookEnStems.has(st)) bOverlap += 2;
          }
          if (cand.exampleEnStems) {
            for (const st of cand.exampleEnStems) {
              if (!candEnStems.has(st) && bookProfile.bookEnStems.has(st)) bOverlap += 1;
            }
          }
          if (bOverlap > 0) score += Math.min(24, bOverlap * 5);
        }

        // Surrounding Cebuano sentence, page & whole-book semantic overlap
        if (bookProfile.neighborEnStems && bookProfile.neighborEnStems.size > 0) {
          let nDefOverlap = 0;
          for (const st of candEnStems) {
            if (bookProfile.neighborEnStems.has(st)) nDefOverlap++;
          }
          let nExOverlap = 0;
          if (cand.exampleEnStems) {
            for (const st of cand.exampleEnStems) {
              if (!candEnStems.has(st) && bookProfile.neighborEnStems.has(st)) nExOverlap++;
            }
          }
          if (nDefOverlap > 0) score += Math.min(24, nDefOverlap * 9);
          if (nExOverlap > 0) score += Math.min(10, nExOverlap * 3);
        }

        // Authentic Wolff Cebuano example collocation match against surrounding book text
        if (cand.exampleCebTokens && cand.exampleCebTokens.size > 0 && bookProfile.neighborCeb.size > 0) {
          let cebColloc = 0;
          for (const ct of cand.exampleCebTokens) {
            if (bookProfile.neighborCeb.has(ct)) cebColloc++;
          }
          if (cebColloc > 0) score += Math.min(22, cebColloc * 7);
        }

        // Semantic domain bridges (story context overrides typographic coincidence!)
        if (!looksTabooOrWrongHomograph) {
          let bridgeHits = 0;
          for (const br of WOLFF_SEMANTIC_BRIDGES) {
            const senseMatches = br.senseKeys.some((k) => candEnStems.has(k));
            if (!senseMatches) continue;
            let ctxMatches = 0;
            for (const ck of br.contextKeys) {
              if (
                enStems.has(ck) ||
                bookProfile.bookEnStems.has(ck) ||
                bookProfile.neighborEnStems.has(ck) ||
                bookProfile.neighborCeb.has(ck)
              ) {
                ctxMatches++;
              }
            }
            if (ctxMatches > 0) {
              bridgeHits += ctxMatches;
            }
          }
          if (bridgeHits > 0) {
            score += Math.min(42, 16 + bridgeHits * 8);
          }
        }
      }
    }

    // POS alignment
    const cPos = cand.pos ? cand.pos.key : "other";
    if (desiredPos && cPos === desiredPos) score += 16;
    if (sentencePosHint && cPos === sentencePosHint) score += (ctx && ctx.preferWolff ? 16 : 12);

    // Penalize nominalized definitions when scoring a verb candidate
    if (cPos === "verb" && /^(manner of|something or someone|someone who|person who|place where|act of|one who|thing that)\b/i.test(cand.en)) {
      score -= 20;
    }
    // Slight preference for concise definitions
    if (cand.en.length > 65) score -= 4;
    return score;
  }

  function collectCandidatesFromCard(card, extraPills, baseScore, isDerivedRoot) {
    const cands = [];
    const primaryPos = (card.posTags && card.posTags[0])
      ? mapPosCode(card.posTags[0].key || card.posTags[0].label)
      : POS_INFO.other;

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
        if (!cleaned.main || extractCrossRefTarget(cleaned.main)) return;
        const pills = [...extraPills, ...cleaned.notes];
        if (idx === 0 && cardNotes.length) pills.push(...cardNotes);
        if (isDerivedRoot && card.word) pills.push(`root: ${card.word}`);
        cands.push({
          word: card.word,
          pos: primaryPos,
          en: cleaned.main,
          tl: tlParts[idx] || tlParts[0] || "",
          tlVerified: true,
          pills,
          baseScore: baseScore + (idx === 0 ? 3 : 0),
          rootWord: card.rootWord || card.word,
          cardRank: card.rank,
        });
      });
    } else if (rawSenses.length === 1) {
      const cleaned = cleanBriefGloss(rawSenses[0]);
      if (cleaned.main && !extractCrossRefTarget(cleaned.main)) {
        const pills = [...extraPills, ...cleaned.notes, ...cardNotes];
        if (isDerivedRoot && card.word) pills.push(`root: ${card.word}`);
        cands.push({
          word: card.word,
          pos: primaryPos,
          en: cleaned.main,
          tl: tlParts[0] || "",
          tlVerified: true,
          pills,
          baseScore: baseScore + 3,
          rootWord: card.rootWord || card.word,
          cardRank: card.rank,
        });
      }
    }
    return cands;
  }

  function computeWolffEntryRichness(entry) {
    if (!entry) return 0;
    if (String(entry.id || "").startsWith("w-addenda")) return -2;
    let senseCount = 0;
    let exCount = 0;
    let vcCount = 0;
    for (const sec of entry.sec || []) {
      if (Array.isArray(sec.vc)) vcCount += sec.vc.length;
      for (const g of sec.g || []) {
        if (Array.isArray(g.vc)) vcCount += g.vc.length;
        for (const s of g.s || []) {
          if (s.t) senseCount++;
          if (Array.isArray(s.ex)) exCount += s.ex.length;
        }
      }
    }
    return Math.min(7, (exCount > 0 ? 2 : 0) + (vcCount > 0 ? 2 : 0) + Math.min(3, Math.floor(senseCount / 2)));
  }

  function collectCandidatesFromWolffEntry(entry, extraPills, baseScore, matchedSec, isDerivedRoot, rolePills, wolffLookup, cards, expectedPosKey = null, preferWolff = false) {
    const cands = [];
    if (!entry) return cands;
    const rootHw = cleanHeadword(entry.hw);
    const rootFold = foldWolff(rootHw);
    const isVerbConj = (Array.isArray(rolePills) && rolePills.length > 0) || expectedPosKey === "verb";
    const isMaOnAdj = Array.isArray(extraPills) && extraPills.some((p) => p.includes("ma-...-on") || p.includes("ma-...-in-...-on"));
    const isWolffNative = !entry.sup;
    const entryRichness = computeWolffEntryRichness(entry);

    const sections = matchedSec ? [matchedSec] : (entry.sec || []).slice(0, preferWolff ? 3 : 2);
    const hasAnyVerbGroup = isVerbConj && sections.some((sec) => (sec.g || []).some((g) => mapPosCode(g.p || entry.pos).key === "verb"));

    for (let si = 0; si < sections.length; si++) {
      const sec = sections[si];
      const secHeadClean = sec.h ? cleanHeadword(sec.h.replace(/—/g, rootHw)) : "";
      // Skip single-word derived sub-sections (e.g. "punúan", "salahan", "makapunù") when scoring the bare root
      if (!matchedSec && secHeadClean && !secHeadClean.includes(" ")) {
        const secHeadFold = foldWolff(secHeadClean);
        if (secHeadFold && secHeadFold !== rootFold && !/^(to|a|n|v)$/.test(secHeadFold)) {
          continue;
        }
      }
      const hasNonVerbGroup = !isDerivedRoot && !isVerbConj && (sec.g || []).some((g) => {
        const k = mapPosCode(g.p || entry.pos).key;
        return k === "noun" || k === "adjective";
      });
      for (const grp of sec.g || []) {
        const posObj = mapPosCode(grp.p || entry.pos);
        if (hasAnyVerbGroup && posObj.key !== "verb") continue;
        const senses = (grp.s || []).slice(0, 6);
        let emittedInGrp = 0;
        for (let idx = 0; idx < senses.length; idx++) {
          const s = senses[idx];
          if (!s.t) continue;

          // Dereference Wolff cross-references (= target / see target) instead of displaying raw "= ..."!
          const xref = extractCrossRefTarget(s.t);
          if (xref) {
            const resolved = resolveCrossRefGloss(s.t, wolffLookup, cards, 0, new Set([rootFold]), preferWolff);
            if (resolved && resolved.en) {
              const isPrimarySense = si === 0 && emittedInGrp === 0;
              emittedInGrp++;
              const pills = [...(rolePills || []), ...extraPills, ...(resolved.notes || [])];
              if (isDerivedRoot && rootHw) pills.push(`root: ${rootHw}`);
              cands.push({
                word: matchedSec && matchedSec.h ? cleanHeadword(matchedSec.h) : rootHw,
                matchForm: rootHw,
                pos: resolved.pos || posObj,
                en: resolved.en,
                tl: resolved.tl || "",
                tlVerified: Boolean(resolved.tl),
                pills,
                baseScore: baseScore + (isPrimarySense ? 4 : 0),
                rootWord: rootHw,
                wolffHw: resolved.wolffHw || rootHw,
                isWolff: true,
                isWolffNative,
                entryRichness,
                secHead: secHeadClean,
              });
            }
            continue;
          }

          const cleaned = cleanBriefGloss(s.t);
          if (!cleaned.main) continue;
          const isPrimarySense = si === 0 && emittedInGrp === 0;
          emittedInGrp++;
          const pills = [...(rolePills || []), ...extraPills, ...cleaned.notes];
          if (isDerivedRoot && rootHw) pills.push(`root: ${rootHw}`);
          const barePosAdj = hasNonVerbGroup && posObj.key === "verb" ? -6 : 0;
          const maOnAdjBonus = isMaOnAdj ? (posObj.key === "noun" ? 8 : posObj.key === "adjective" ? -4 : 0) : 0;
          const glossEn =
            isMaOnAdj && posObj.key === "noun" && /^[a-z][a-z\s-]{2,28}$/i.test(cleaned.main)
              ? `full of / characterized by ${cleaned.main}`
              : cleaned.main;

          // Gather Wolff's own example context (both EN and CEB) for contextual disambiguation
          let exampleEnStems = null;
          let exampleCebTokens = null;
          if (preferWolff) {
            exampleEnStems = new Set();
            exampleCebTokens = new Set();
            for (const ex of (s.ex || []).slice(0, 4)) {
              if (ex && ex.e) {
                for (const st of extractContentStems(ex.e)) exampleEnStems.add(st);
              }
              if (ex && ex.c) {
                const exCeb = String(ex.c).replace(/—/g, rootHw);
                for (const ct of extractCebTokensFromText(exCeb)) {
                  if (ct !== rootFold && !BOOK_CONTEXT_CEB_STOP.has(ct) && ct.length >= 3) {
                    exampleCebTokens.add(ct);
                  }
                }
              }
            }
          }

          cands.push({
            word: matchedSec && matchedSec.h ? cleanHeadword(matchedSec.h) : rootHw,
            matchForm: rootHw,
            pos: posObj,
            en: glossEn,
            tl: "",
            tlVerified: false,
            pills,
            baseScore: baseScore + barePosAdj + maOnAdjBonus + (isPrimarySense ? 6 : si === 0 ? 1 : -2),
            rootWord: rootHw,
            wolffHw: rootHw,
            wolffId: entry.id || "",
            wolffRawHw: entry.hw || "",
            isWolff: true,
            isWolffNative,
            entryRichness,
            secHead: secHeadClean,
            exampleEnStems,
            exampleCebTokens,
          });
        }
      }
    }

    if (!cands.length && entry.gl && entry.gl.length) {
      for (const gText of entry.gl) {
        const xref = extractCrossRefTarget(gText);
        if (xref) {
          const resolved = resolveCrossRefGloss(gText, wolffLookup, cards, 0, new Set([rootFold]), preferWolff);
          if (resolved && resolved.en) {
            const pills = [...(rolePills || []), ...extraPills, ...(resolved.notes || [])];
            if (isDerivedRoot && rootHw) pills.push(`root: ${rootHw}`);
            cands.push({
              word: rootHw,
              pos: resolved.pos || mapPosCode(entry.pos),
              en: resolved.en,
              tl: resolved.tl || "",
              tlVerified: Boolean(resolved.tl),
              pills,
              baseScore: baseScore - 2,
              rootWord: rootHw,
              wolffHw: resolved.wolffHw || rootHw,
              isWolff: true,
              isWolffNative,
              entryRichness,
            });
            break;
          }
          continue;
        }
        const cleaned = cleanBriefGloss(gText);
        if (cleaned.main) {
          const pills = [...(rolePills || []), ...extraPills, ...cleaned.notes];
          if (isDerivedRoot && rootHw) pills.push(`root: ${rootHw}`);
          cands.push({
            word: rootHw,
            pos: mapPosCode(entry.pos),
            en: cleaned.main,
            tl: "",
            tlVerified: false,
            pills,
            baseScore,
            rootWord: rootHw,
            wolffHw: rootHw,
            isWolff: true,
            isWolffNative,
            entryRichness,
          });
          break;
        }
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

  // Only enrich a Wolff candidate with a card's Tagalog gloss when the English senses genuinely match
  function findAlignedTagalog(best, cards) {
    if (best.tl && best.tlVerified) return best.tl;
    if (!best.rootWord || !cards) return best.tl || "";
    const cardMatches = cards.get(foldWolff(best.rootWord)) || [];
    if (!cardMatches.length) return "";
    const bestEnStems = extractContentStems(best.en);
    const bestPosKey = best.pos ? best.pos.key : "other";
    for (const cm of cardMatches) {
      if (!cm.tlClean) continue;
      const cmPosKey = (cm.posTags && cm.posTags[0]) ? mapPosCode(cm.posTags[0].key || cm.posTags[0].label).key : "other";
      const cmEnStems = extractContentStems(cm.enClean);
      let shared = 0;
      for (const st of bestEnStems) {
        if (cmEnStems.has(st)) {
          shared++;
          break;
        }
      }
      if (shared > 0 && (cmPosKey === bestPosKey || bestPosKey === "other" || cmPosKey === "other")) {
        return String(cm.tlClean).split(/\s*[;/]\s*/)[0].trim();
      }
    }
    return "";
  }

  // Pick the exact tense half from a Wolff g.vc "future · past" translation pair based on the token's prefix
  function pickTenseHalf(text, rawTok) {
    const s = String(text || "").trim();
    if (!s || !s.includes(" · ")) return s;
    const parts = s.split(/\s+·\s+/);
    if (parts.length !== 2) return s;
    const fk = foldWolff(rawTok);
    const isPastOrOngoing =
      /^(?:mi|ni|nag|naka|nang|nan|nam|nakig|napa|nahi|naha|na|gi)/.test(fk);
    const isFutureOrContemplated =
      /^(?:mu|mag|maka|mang|man|mam|makig|mapa|mahi|maha|ma|i)/.test(fk) ||
      (!isPastOrOngoing && /(?:un|an|a|i)$/.test(fk));
    if (isPastOrOngoing) return parts[1].trim();
    if (isFutureOrContemplated) return parts[0].trim();
    return s;
  }

  function resolveWordInSentence(rawTok, wordIdx, wordTokens, ctx = {}) {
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

    const prevFold = wordIdx > 0 ? foldWolff(wordTokens[wordIdx - 1]) : "";
    const enStems = extractContentStems(ctx.en || "");
    const tlStems = extractTlStems(ctx.tl || "");
    const sentencePosHint = inferSentencePosHint(rawTok, foldTok, wordIdx, wordTokens);

    const cards = ensureCardIndex();
    const wolffLookup = window.SugboWolffDict && typeof window.SugboWolffDict.lookupWord === "function"
      ? window.SugboWolffDict.lookupWord
      : null;
    const getConjRole = window.SugboWolffDict && typeof window.SugboWolffDict.getConjRole === "function"
      ? window.SugboWolffDict.getConjRole
      : () => "";

    // 1. Proper Noun Recognition (BEFORE affix stripping so Maria / Manila / Talibon / Kawasan never become verbs!)
    const properHit = resolveProperNoun(rawTok, foldTok, wordIdx, wordTokens, ctx);
    if (properHit) {
      return {
        ...properHit,
        pills: dedupePills(properHit.pills),
      };
    }

    // 2. High-precision Context-Aware Function Words, Particles, Markers & Contractions
    const fnHit = resolveFunctionWord(rawTok, foldTok, wordIdx, wordTokens, ctx);
    if (fnHit) {
      return {
        ...fnHit,
        pills: dedupePills(fnHit.pills),
      };
    }

    // 3. Exact Wolff Dictionary Example Sense Anchor (highest accuracy inside Dictionary examples!)
    if (ctx.wolffEntryId && ctx.wolffSenseText && window.SugboWolffDict && typeof window.SugboWolffDict.getEntryById === "function") {
      const wEntry = window.SugboWolffDict.getEntryById(ctx.wolffEntryId);
      if (wEntry) {
        const rootFold = foldWolff(cleanHeadword(wEntry.hw));
        const conjHit = wolffLookup ? wolffLookup(rawTok) : null;
        const isSameEntry =
          foldTok === rootFold ||
          (conjHit && conjHit.conjs && conjHit.conjs.some((c) => c.entry && c.entry.id === wEntry.id)) ||
          (conjHit && conjHit.derived && conjHit.derived.entry && conjHit.derived.entry.id === wEntry.id) ||
          (rootFold.length >= 3 && foldTok.includes(rootFold));

        if (isSameEntry) {
          let senseEn = "";
          let senseNotes = [];
          let senseTl = "";
          const xref = extractCrossRefTarget(ctx.wolffSenseText);
          if (xref) {
            const resolved = resolveCrossRefGloss(ctx.wolffSenseText, wolffLookup, cards, 0, new Set([rootFold]));
            if (resolved) {
              senseEn = resolved.en;
              senseNotes = resolved.notes || [];
              senseTl = resolved.tl || "";
            }
          } else {
            const cleaned = cleanBriefGloss(ctx.wolffSenseText);
            senseEn = cleaned.main;
            senseNotes = cleaned.notes;
          }

          if (senseEn) {
            const pills = [...senseNotes];
            let posObj = mapPosCode(ctx.wolffPos || wEntry.pos);
            const matchingConj = conjHit && conjHit.conjs ? conjHit.conjs.find((c) => c.entry && c.entry.id === wEntry.id) : null;
            if (matchingConj) {
              posObj = POS_INFO.verb;
              const roleTxt = getConjRole(matchingConj.roleId);
              pills.push(...simplifyConjRoleToPills(roleTxt, rawTok));
              if (!senseTl && matchingConj.tl) senseTl = pickTenseHalf(matchingConj.tl, rawTok);
            } else {
              const hyps = generateStemHypotheses(foldTok, prevFold);
              const matchH = hyps.find((h) => h.stem === rootFold && h.pills.length);
              if (matchH) {
                if (matchH.posHint) posObj = POS_INFO[matchH.posHint] || posObj;
                pills.push(...matchH.pills);
              }
            }
            const rootClean = cleanHeadword(wEntry.hw);
            if (foldTok !== foldWolff(rootClean)) {
              pills.push(`root: ${rootClean}`);
            }
            return {
              word: rawTok,
              pos: posObj,
              en: senseEn,
              tl: senseTl,
              pills: dedupePills(pills),
            };
          }
        }
      }
    }

    // 4. Gather candidates from Host Word Card + 5,000 Word Cards + Wolff Dictionary + Morphological Analysis
    const allCandidates = [];

    // 4a. Host word card anchor (when viewing a word card's own sample sentence!)
    if (ctx.cardRank && cardByRank && cardByRank.has(Number(ctx.cardRank))) {
      const hostCard = cardByRank.get(Number(ctx.cardRank));
      const hostFold = foldWolff(hostCard.word);
      const hostRootFold = hostCard.rootWord ? foldWolff(hostCard.rootWord) : "";
      const isHostMatch =
        foldTok === hostFold ||
        (hostFold.length >= 4 && foldTok.includes(hostFold)) ||
        (hostRootFold.length >= 4 && foldTok.includes(hostRootFold));
      if (isHostMatch) {
        const extraPills = [];
        if (foldTok !== hostFold) {
          const hyps = generateStemHypotheses(foldTok, prevFold);
          const mHyp = hyps.find((h) => h.stem === hostFold || (hostRootFold && h.stem === hostRootFold));
          if (mHyp && mHyp.pills.length) extraPills.push(...mHyp.pills);
        }
        const hostCands = collectCandidatesFromCard(hostCard, extraPills, 28, foldTok !== hostFold);
        for (const hc of hostCands) {
          hc.matchForm = hostCard.word;
          hc.word = rawTok;
        }
        allCandidates.push(...hostCands);
      }
    }

    // 4b. Direct hit in 5,000 Word Cards
    const exactCards = cards.get(foldTok) || [];
    for (const c of exactCards) {
      allCandidates.push(...collectCandidatesFromCard(c, [], 22, false));
    }

    // 4c. Direct hit in Wolff Dictionary (heads, derived forms, AND curated g.vc verb conjugations!)
    const preferWolff = Boolean(ctx.preferWolff);
    if (wolffLookup) {
      const wHit = wolffLookup(rawTok);
      if (wHit) {
        for (const hEntry of wHit.heads || []) {
          if (foldTok === "kita" && hEntry.id === "w-kita") continue;
          allCandidates.push(...collectCandidatesFromWolffEntry(hEntry, [], 20, null, false, [], wolffLookup, cards, null, preferWolff));
        }
        if (wHit.derived) {
          allCandidates.push(
            ...collectCandidatesFromWolffEntry(wHit.derived.entry, [], 21, wHit.derived.sec, true, [], wolffLookup, cards, null, preferWolff)
          );
        }
        const conjHits = Array.isArray(wHit.conjs) && wHit.conjs.length ? wHit.conjs : (wHit.conj ? [wHit.conj] : []);
        const prevIsVerbHelper = /^(mu|mi|ni|mag|nag|pag|gustu|ganahan|pwidi|puidi|ayaw|dili|di|makig|nakig|maka|naka)$/.test(prevFold);
        for (const ch of conjHits) {
          const rolePills = simplifyConjRoleToPills(getConjRole(ch.roleId), rawTok);
          const rootHw = cleanHeadword(ch.entry.hw);
          const conjRich = computeWolffEntryRichness(ch.entry);
          // Prevent bare uninflected nouns/adjectives (Balay, Mata, Túbig, Gamay, Taas, Bátà, Dáhon, Lángaw, Sulat)
          // from being hijacked by bare verb-conjugation table rows when NOT preceded by a verb helper!
          const isBareRootConj = foldTok === foldWolff(rootHw);
          const entryHasNonVerbPrimary =
            isBareRootConj &&
            (ch.entry.sec || []).slice(0, 2).some((sc) =>
              (sc.g || []).some((gr) => {
                const k = mapPosCode(gr.p || ch.entry.pos).key;
                return k === "noun" || k === "adjective";
              })
            );
          const conjEnBase = entryHasNonVerbPrimary && !prevIsVerbHelper ? 14 : 26;
          const conjEntryBase = entryHasNonVerbPrimary && !prevIsVerbHelper ? 13 : 23;
          // Curated g.vc English & Tagalog conjugation translation (tense-matched!)
          if (ch.en) {
            const tenseEn = pickTenseHalf(ch.en, rawTok);
            const tenseTl = pickTenseHalf(ch.tl || "", rawTok);
            const cleanedConj = cleanBriefGloss(tenseEn);
            if (cleanedConj.main) {
              const pills = [...rolePills, ...cleanedConj.notes];
              if (rootHw && foldTok !== foldWolff(rootHw)) pills.push(`root: ${rootHw}`);
              allCandidates.push({
                word: rawTok,
                matchForm: ch.form || rawTok,
                pos: POS_INFO.verb,
                en: cleanedConj.main,
                tl: tenseTl,
                tlVerified: Boolean(tenseTl),
                pills,
                baseScore: conjEnBase,
                rootWord: rootHw,
                wolffHw: rootHw,
                wolffId: ch.entry.id || "",
                wolffRawHw: ch.entry.hw || "",
                isWolff: true,
                isWolffNative: !ch.entry.sup,
                entryRichness: conjRich,
              });
            }
          }
          const conjCands = collectCandidatesFromWolffEntry(ch.entry, [], conjEntryBase, ch.sec || null, true, rolePills, wolffLookup, cards, "verb", preferWolff);
          for (const cc of conjCands) {
            cc.pos = POS_INFO.verb;
            cc.matchForm = ch.form || rawTok;
            cc.word = rawTok;
          }
          allCandidates.push(...conjCands);
        }
      }
    }

    // 4d. Morphological affix, syncope & reduplication hypotheses
    const hyps = generateStemHypotheses(foldTok, prevFold);
    for (const h of hyps) {
      if (h.stem === foldTok && !h.pills.length) continue;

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

      if (wolffLookup) {
        const wRoot = wolffLookup(h.stem);
        if (wRoot) {
          for (const he of (wRoot.heads || [])) {
            const wCands = collectCandidatesFromWolffEntry(he, h.pills, 15 - h.scorePenalty * 4, null, true, [], wolffLookup, cards, h.posHint || null, preferWolff);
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
              const rootHw = cleanHeadword(ch.entry.hw);
              const conjRich = computeWolffEntryRichness(ch.entry);
              if (ch.en) {
                const tenseEn = pickTenseHalf(ch.en, rawTok);
                const tenseTl = pickTenseHalf(ch.tl || "", rawTok);
                const cleanedConj = cleanBriefGloss(tenseEn);
                if (cleanedConj.main) {
                  const pills = [...rolePills, ...h.pills, ...cleanedConj.notes];
                  if (rootHw && foldTok !== foldWolff(rootHw)) pills.push(`root: ${rootHw}`);
                  allCandidates.push({
                    word: rawTok,
                    matchForm: ch.form || rawTok,
                    pos: POS_INFO.verb,
                    en: cleanedConj.main,
                    tl: tenseTl,
                    tlVerified: Boolean(tenseTl),
                    pills,
                    baseScore: 21 - h.scorePenalty * 4,
                    rootWord: rootHw,
                    wolffHw: rootHw,
                    isWolff: true,
                    isWolffNative: !ch.entry.sup,
                    entryRichness: conjRich,
                  });
                }
              }
              const cCands = collectCandidatesFromWolffEntry(ch.entry, h.pills, 19 - h.scorePenalty * 4, ch.sec || null, true, rolePills, wolffLookup, cards, "verb", preferWolff);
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

    // 4e. Modern loanwords & cultural terms candidate (scored alongside cards/Wolff)
    const loanHit = MODERN_LOANWORDS[foldTok] || MODERN_LOANWORDS[foldPlain(rawTok)];
    if (loanHit) {
      allCandidates.push({
        word: rawTok,
        matchForm: rawTok,
        pos: POS_INFO[loanHit.pos] || POS_INFO.noun,
        en: loanHit.en,
        tl: loanHit.tl || "",
        tlVerified: Boolean(loanHit.tl),
        pills: [...(loanHit.pills || [])],
        baseScore: 25,
        rootWord: rawTok,
      });
    }

    // 4f. English Loanword Guard (bare OR Cebuano-affixed English word appearing in the English translation)
    //     e.g. "meeting", "busy", "manager", "pag-check", "na-shock", "mag-apply", "i-publish"
    const rawNoDiac = stripDiacritics(rawTok);
    const plainGuard = foldPlain(rawTok);
    if (rawNoDiac === rawTok && !loanHit) {
      if (plainGuard.length >= 3 && !plainGuard.includes("-") && enStems.has(stemEn(plainGuard))) {
        allCandidates.push({
          word: rawTok,
          matchForm: rawTok,
          pos: POS_INFO[sentencePosHint] || POS_INFO.noun,
          en: plainGuard,
          tl: "",
          tlVerified: false,
          pills: ["English loanword"],
          baseScore: 24,
          rootWord: rawTok,
        });
      } else if (plainGuard.includes("-")) {
        const dashIdx = plainGuard.indexOf("-");
        const pPart = plainGuard.slice(0, dashIdx);
        const rPart = plainGuard.slice(dashIdx + 1);
        const matchedPr = PREFIX_RULES.find((pr) => pr.p === foldWolff(pPart));
        if (matchedPr && rPart.length >= 3 && enStems.has(stemEn(rPart))) {
          allCandidates.push({
            word: rawTok,
            matchForm: rawTok,
            pos: POS_INFO[matchedPr.pos] || POS_INFO.verb,
            en: rPart,
            tl: "",
            tlVerified: false,
            pills: [...matchedPr.pills, `${pPart}- + ${rPart}`],
            baseScore: 24,
            rootWord: rPart,
          });
        }
      }
    }

    // 5. Pick the SINGLE best context-matching candidate!
    if (allCandidates.length) {
      const bookProfile = preferWolff ? buildBookContextProfile(wordIdx, wordTokens, ctx, wolffLookup) : null;
      let best = null;
      let bestScore = -Infinity;
      for (const c of allCandidates) {
        const sc = scoreCandidate(c, enStems, tlStems, null, sentencePosHint, rawTok, ctx, bookProfile);
        if (sc > bestScore) {
          bestScore = sc;
          best = c;
        }
      }
      if (best) {
        // Guard: if a capitalized non-initial word ONLY matched via a weak low-score affix guess (no EN/TL overlap),
        // treat it as a proper noun instead of a spurious verb/root match!
        const weakCapThresh = preferWolff ? 34 : 20;
        if (isCapitalized(rawTok) && wordIdx > 0 && bestScore < weakCapThresh && best.pos && best.pos.key === "verb" && (!best.isWolff || foldWolff(best.rootWord) !== foldTok)) {
          const prevIsPlace = prevFold === "sa" || PLACE_LEAD_WORDS.has(prevFold);
          return {
            word: rawTok,
            pos: POS_INFO.proper,
            en: prevIsPlace ? `${rawTok} (place name)` : `${rawTok} (proper name)`,
            tl: "",
            pills: [prevIsPlace ? "place name" : "proper name"],
          };
        }

        const alignedTl = findAlignedTagalog(best, cards);
        return {
          word: rawTok,
          pos: best.pos || POS_INFO.other,
          en: best.en,
          tl: alignedTl,
          pills: dedupePills(best.pills),
          wolffHw: preferWolff && best.isWolff ? (best.wolffHw || best.rootWord || "") : "",
          fromWolff: Boolean(preferWolff && best.isWolff),
        };
      }
    }

    // 6. Capitalized proper-noun fallback
    if (isCapitalized(rawTok) && (wordIdx > 0 || PERSON_MARKERS.has(prevFold))) {
      const isPerson = PERSON_MARKERS.has(prevFold);
      return {
        word: rawTok,
        pos: POS_INFO.proper,
        en: isPerson ? `${rawTok} (person’s name)` : `${rawTok} (proper name / place)`,
        tl: "",
        pills: [isPerson ? "person’s name" : "proper name"],
      };
    }

    // 7. English loanword present verbatim in the English translation (e.g. "exhibit", "accent", "zoo")
    const plainTok = foldPlain(rawTok);
    if (plainTok.length >= 2 && enStems.has(stemEn(plainTok))) {
      return {
        word: rawTok,
        pos: POS_INFO[sentencePosHint] || POS_INFO.noun,
        en: plainTok,
        tl: "",
        pills: ["English loanword"],
      };
    }

    return {
      word: rawTok,
      pos: POS_INFO.other,
      en: ctx.en ? "Cebuano regional or idiomatic form (see sentence translation)" : "Cebuano regional form or proper name",
      tl: "",
      pills: [],
    };
  }

  // ---------------------------------------------------------------------------
  // 10. Clickable HTML Renderer for Cebuano Sample Sentences
  // ---------------------------------------------------------------------------
  function renderClickableSentence(sentence, opts = {}) {
    const raw = String(sentence || "");
    if (!raw) return "";
    const {
      en = "",
      tl = "",
      targetWord = "",
      cardRank = "",
      searchQuery = "",
      wolffEntryId = "",
      wolffSenseText = "",
      wolffPos = "",
      preserveBlank = false,
      blankHtml = "",
      inline = true,
      skipGrammarAnnotations = false,
      preferWolff = false,
      bookCtx = "",
      bookCeb = "",
      pageCeb = "",
      imgCtx = "",
      chars = null,
      diacritized = false,
    } = opts;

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

    const parts = tokenizeSentence(raw, skipGrammarAnnotations);
    const wordTokens = [];
    const sentStarts = [];
    let pendingBoundary = true;
    for (const p of parts) {
      if (p.isWord) {
        if (pendingBoundary) sentStarts.push(wordTokens.length);
        wordTokens.push(p.text);
        pendingBoundary = false;
      } else if (/[.!?\n:;/|→]/.test(p.text)) {
        pendingBoundary = true;
      }
    }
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
    if (sentStarts.length > 1) attrs.push(`data-gs-starts="${escapeHtml(JSON.stringify(sentStarts))}"`);
    if (en) attrs.push(`data-gs-en="${escapeHtml(en)}"`);
    if (tl) attrs.push(`data-gs-tl="${escapeHtml(tl)}"`);
    if (cardRank) attrs.push(`data-gs-card-rank="${escapeHtml(String(cardRank))}"`);
    if (wolffEntryId) attrs.push(`data-gs-entry="${escapeHtml(wolffEntryId)}"`);
    if (wolffSenseText) attrs.push(`data-gs-sense="${escapeHtml(wolffSenseText)}"`);
    if (wolffPos) attrs.push(`data-gs-pos="${escapeHtml(wolffPos)}"`);
    if (preferWolff) attrs.push(`data-gs-prefer-wolff="1"`);
    if (diacritized) attrs.push(`data-gs-diac="1"`);
    if (bookCtx) attrs.push(`data-gs-book-ctx="${escapeHtml(String(bookCtx).slice(0, 260))}"`);
    if (bookCeb) attrs.push(`data-gs-book-ceb="${escapeHtml(String(bookCeb).slice(0, 500))}"`);
    if (pageCeb) attrs.push(`data-gs-page-ceb="${escapeHtml(String(pageCeb).slice(0, 800))}"`);
    if (imgCtx) attrs.push(`data-gs-img-ctx="${escapeHtml(String(imgCtx).slice(0, 200))}"`);
    if (Array.isArray(chars) && chars.length) attrs.push(`data-gs-chars="${escapeHtml(JSON.stringify(chars.slice(0, 40)))}"`);

    const tag = inline ? "span" : "div";
    return `<${tag} ${attrs.join(" ")}>${inner}</${tag}>`;
  }

  // ---------------------------------------------------------------------------
  // 11. Floating Popover UI & Global Event Delegation (NO Dictionary Redirect)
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
      }
    });
    return popoverEl;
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

    popoverEl.style.visibility = "hidden";
    popoverEl.classList.remove("hidden");
    const popRect = popoverEl.getBoundingClientRect();
    const popW = Math.min(popRect.width || 276, vw - pad * 2);
    const popH = popRect.height || 110;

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

    const showWolffAccent = Boolean(
      info.fromWolff &&
      info.wolffHw &&
      foldWolff(info.wolffHw) === foldWolff(info.word) &&
      info.wolffHw.toLowerCase().normalize("NFC") !== String(info.word || "").toLowerCase().normalize("NFC")
    );
    const wolffAccentHtml = showWolffAccent
      ? `<span class="text-[12px] font-bold word-sub" title="Wolff (1972) pronunciation headword">(${escapeHtml(info.wolffHw)})</span>`
      : "";

    const tlHtml = info.tl
      ? `<div class="mt-1.5 flex items-baseline gap-1.5 text-xs leading-snug">
           <span class="text-[9.5px] font-extrabold uppercase tracking-wider trans-lang-tl shrink-0">TL</span>
           <span class="word-sub font-medium">${escapeHtml(info.tl)}</span>
         </div>`
      : "";

    const wolffSourceHtml = info.fromWolff && !loadingWolff
      ? `<div class="mt-1.5 text-[10px] word-sub opacity-75">Definition via Wolff (1972)</div>`
      : "";

    const loadingHtml = loadingWolff
      ? `<div class="mt-1.5 text-[10px] word-sub opacity-80">Refining from Wolff lexicon…</div>`
      : "";

    return `
      <div class="sugbo-gloss-arrow" aria-hidden="true"></div>
      <div class="flex items-start justify-between gap-2">
        <div class="min-w-0 flex items-center gap-1.5 flex-wrap">
          <span class="word-headword text-[15px] font-black leading-tight break-words">${escapeHtml(info.word)}</span>
          ${wolffAccentHtml}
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
      ${loadingHtml || wolffSourceHtml}
    `;
  }

  function openWordPopover(tokEl) {
    const sentEl = tokEl.closest(".ceb-gloss-sent");
    if (!sentEl) return;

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
    let sentStarts = null;
    try {
      if (sentEl.dataset.gsStarts) sentStarts = JSON.parse(sentEl.dataset.gsStarts);
    } catch (_) {}
    let chars = null;
    try {
      if (sentEl.dataset.gsChars) chars = JSON.parse(sentEl.dataset.gsChars);
    } catch (_) {}
    const idx = Number(tokEl.dataset.gwIdx || 0);
    const rawTok = tokEl.dataset.gwWord || tokEl.textContent || "";
    const ctx = {
      en: sentEl.dataset.gsEn || "",
      tl: sentEl.dataset.gsTl || "",
      cardRank: sentEl.dataset.gsCardRank ? Number(sentEl.dataset.gsCardRank) : 0,
      wolffEntryId: sentEl.dataset.gsEntry || "",
      wolffSenseText: sentEl.dataset.gsSense || "",
      wolffPos: sentEl.dataset.gsPos || "",
      preferWolff: sentEl.dataset.gsPreferWolff === "1",
      diacritized: sentEl.dataset.gsDiac === "1",
      bookCtx: sentEl.dataset.gsBookCtx || "",
      bookCeb: sentEl.dataset.gsBookCeb || "",
      pageCeb: sentEl.dataset.gsPageCeb || "",
      imgCtx: sentEl.dataset.gsImgCtx || "",
      sentStarts,
      chars,
    };

    const reqId = ++lastRequestId;
    const wolffReady = Boolean(window.SugboWolffDict && typeof window.SugboWolffDict.isLoaded === "function" && window.SugboWolffDict.isLoaded());

    const el = ensurePopoverEl();
    const initialInfo = resolveWordInSentence(rawTok, idx, wordTokens, ctx);
    if (!initialInfo) return;

    el.innerHTML = renderPopoverContent(initialInfo, !wolffReady);
    positionPopover(tokEl);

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
    tokenizeSentence,
    closePopover,
  };
})();
