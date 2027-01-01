/* ============================================================================
 * SugboLingo Wolff Cebuano Dictionary Engine (window.SugboWolffDict)
 * - Loads all 22,160 entries (21,712 John U. Wolff 1972 + 448 supplemental
 *   Wolff-style entries) from /wolff-dict.gz via native DecompressionStream.
 * - Decluttered, instant search that does NOT discriminate between o/u, e/i,
 *   or diacritics (matching Wolff's 3-vowel a/i/u phonemic system).
 * - User-friendly entry rendering inspired by Rosas Dictionary:
 *     plain-English verb class expansions, expanded abbreviations, numbered
 *     senses, italic Cebuano examples + English glosses, derived sub-entries,
 *     clickable cross-references, and an interactive Wolff Guidebook.
 * - 100% coverage redirect from all 5,000 SugboLingo word cards via cardMap.
 * ============================================================================ */
(function () {
  "use strict";

  const DICT_URL = "/wolff-dict.bin?v=15";
  const PAGE_SIZE = 24;

  const POS_NAMES = {
    v: "Verb",
    n: "Noun",
    a: "Adjective",
    adj: "Adjective",
    adv: "Adverb",
    conj: "Conjunction",
    prep: "Preposition",
    pron: "Pronoun",
    interj: "Interjection",
    part: "Particle",
    particle: "Particle",
    num: "Numeral",
    det: "Determiner",
    voc: "Vocative",
    nom: "Nominative",
    gen: "Genitive",
    dat: "Dative",
    pl: "Plural",
    "=": "Variant",
  };

  const DEFAULT_CONJ_ROLES = [
    "Simple action (will / did) — subject performs a single, straightforward action",
    "Ongoing or deliberate (will / is doing) — subject does this continuously, habitually, or on purpose",
    "Ability or accidental (can / happened to) — subject is able to do this, manages to, or does it unintentionally",
    "Repeated or thorough action (will / did) — subject does this repeatedly, thoroughly, or toward multiple targets",
    "Causative (will / did have someone do) — subject causes, asks, or allows someone else to do this",
    "Causative ability (can cause / caused) — subject is able to cause or unintentionally brings this about",
    "State or change (will become / became) — subject enters, experiences, or undergoes this condition",
    "Developing or mutual state (getting / becoming) — condition develops gradually or happens together",
    "Mutual action (doing together) — two or more people do this together or to each other",
    "Joining in (do with someone) — subject initiates or joins someone else in doing this together",
    "Direct target (will be / was acted on) — highlights the specific thing or person directly acted on",
    "Directly affected (suffers or hit by) — highlights who or what experiences or is hit by this",
    "Possible or accidental target (can be / was) — highlights what can be acted on or was acted on unintentionally",
    "Place or recipient (where / to whom) — highlights the location where it happens or who receives it",
    "Possible place or recipient (can be done at / to) — highlights where or to whom it can or accidentally happens",
    "Unexpected encounter (happened to be) — highlights who or what is unexpectedly caught or affected by it",
    "Reason or occasion (why it is done) — highlights the reason, motive, or trigger behind the action",
    "Affected person (overtaken or impacted) — highlights who is overtaken, caught, or impacted by the event",
    "Partial target (added to or taken from) — highlights something that a part is added to or removed from",
    "Thing moved or instrument (will be / was moved or used) — highlights what is moved, given, or used as a tool",
    "Instrument or means (used for) — highlights the specific tool, material, or means used for the action",
    "Possible tool or conveyance (can be moved or used) — highlights what can be moved, given, or used for this",
    "Cause of a state (what causes it) — highlights the thing or event that brings about this feeling or condition",
    "Ongoing, habitual, or mutual (will / is doing) — continuous/deliberate action or done together with others",
    "Place, recipient, or reason (where / to whom / why) — highlights the location, recipient, or reason for the action",
    "Place, recipient, or affected target (where / to whom / affected) — highlights where, to whom, or who is affected by it",
    "State or possible target (becomes / can be) — subject enters this state, or the object can/accidentally gets acted on",
    "Durative causative (will / is having someone do) — subject continuously or deliberately causes someone else to do this",
  ];

  const GUIDE_FOCUS_AFFIXES = [
    {
      affix: "mo- (mu-) / mi- / ni-",
      role: "Simple doer focus",
      meaning: "Highlights the person doing a single, quick, or future/past action (mo-/mu- = will, mi-/ni- = did).",
      example: "lakaw (walk) → molakaw (will walk), milakaw (walked)",
    },
    {
      affix: "mag- / nag-",
      role: "Ongoing or habitual doer focus",
      meaning: "Highlights the person doing a continuous, repeated, or deliberate action (mag- = will/usually, nag- = is/was doing).",
      example: "lútò (cook) → maglútò (will cook), naglútò (is cooking)",
    },
    {
      affix: "maka- / naka-",
      role: "Ability or accidental doer focus",
      meaning: "Means 'can', 'managed to', or 'happened to' do something (maka- = can/will manage, naka- = managed/happened to).",
      example: "kítà (see) → makakità (can see), nakakità (happened to see)",
    },
    {
      affix: "ma- / na-",
      role: "State or involuntary change",
      meaning: "Describes becoming a state, feeling an emotion, or something happening to the subject without trying.",
      example: "lípay (happy) → nalípay (became happy) · húg (fall) → nahúg (fell)",
    },
    {
      affix: "-on (-un) / gi-",
      role: "Direct object focus",
      meaning: "Puts the spotlight on the thing directly acted on (-on/-un = will be done to it, gi- = was done to it).",
      example: "bása (read) → basáhon (will be read), gibása (was read) · káon → kan-on (to be eaten)",
    },
    {
      affix: "-an / gi-...-an",
      role: "Place, recipient, or affected focus",
      meaning: "Spotlights the location, the person receiving the action, or someone affected by it.",
      example: "hátag (give) → hatágan (person given to) · palit (buy) → palitan (place to buy from)",
    },
    {
      affix: "i- / gi-",
      role: "Conveyance or tool focus",
      meaning: "Spotlights the thing being moved, handed over, thrown, or used as an instrument.",
      example: "hátag (give) → ihátag (thing to be given) · lábay (throw) → ilábay (thing to throw away)",
    },
    {
      affix: "makig- / magka-",
      role: "Mutual or joint action",
      meaning: "Used when two or more people do something together, to each other, or gradually reach a state together.",
      example: "istorya (talk) → makig-istorya (talk with someone) · kítà → nagkakítà (met each other)",
    },
  ];

  const GUIDE_MEANING_AFFIXES = [
    {
      affix: "pa-",
      title: "Causative (“make / let / have someone do”)",
      meaning: "Turns an action into causing or allowing someone else to do it, or operating something.",
      example: "káon (eat) → pakáon (feed) · lakaw (walk) → palákaw (run/operate a business)",
    },
    {
      affix: "maN- / paN-",
      title: "Plural, habitual, or thorough action",
      meaning: "Adds a sense of doing something repeatedly, thoroughly, or in a group. The N blends with the root’s first letter (p/b → m, t/d/s → n, k → ng).",
      example: "palit (buy) → mamalit (go shopping) · káon (eat) → mangáon (eat together)",
    },
    {
      affix: "ka- / ka-...-an",
      title: "Abstract nouns, collections, or places",
      meaning: "Turns adjectives into qualities or nouns into a whole group or region.",
      example: "lípay (happy) → kalípay (joy) · búkid (mountain) → kabukíran (mountains)",
    },
    {
      affix: "pag-",
      title: "Action noun (“the act of…”)",
      meaning: "Turns almost any verb root into a noun naming the activity itself.",
      example: "lakaw (walk) → paglakaw (walking) · lútò (cook) → paglútò (cooking)",
    },
    {
      affix: "-in-",
      title: "Result, manner, or language/style",
      meaning: "Inserted after the first consonant to show the finished result, a way of doing something, or a language/style.",
      example: "búhat (make) → binúhat (creation) · Sugbo (Cebu) → Sinugboanon (Cebuano)",
    },
    {
      affix: "tig- / tag- / taga-",
      title: "Role, owner, price each, or origin",
      meaning: "tig- = habitual doer; tag- = owner or amount each; taga- = person from a place.",
      example: "bása → tigbása (reader) · balay → tagbalay (homeowner) · Sugbo → taga-Sugbo (from Cebu)",
    },
    {
      affix: "hiN- / pala-",
      title: "Fond of or prone to",
      meaning: "Describes someone who loves doing something or tends to do it constantly.",
      example: "lakaw → hinglákaw (fond of going out) · káon → hingáon (big eater) · inom → palainom (heavy drinker)",
    },
    {
      affix: "tali- / -um-",
      title: "About to happen / on the way",
      meaning: "Shows an action or event that is just about to begin or is approaching.",
      example: "lakaw → talilákaw (about to leave) · abot → umaábot (upcoming)",
    },
    {
      affix: "Repeating syllables",
      title: "Playful, casual, or “a little bit”",
      meaning: "Doubling a root (or adding -ulu- like bulubalintung) softens the meaning into casual, repeated, or playful action.",
      example: "lakaw → lakawlakaw (stroll around) · bátà → batàbátà (playful / protégé)",
    },
  ];

  // Runtime state
  let loadPromise = null;
  let dictData = null; // { entries, cardMap, conjRoles }
  let indexedEntries = null;
  let anchorMap = new Map();
  let idMap = new Map();
  let headFoldMap = new Map();
  let headAllMap = new Map();
  let headBridgeMap = new Map();
  let derivedFormMap = new Map();
  let derivedBridgeMap = new Map();
  let conjFormMap = new Map();

  let uiWired = false;
  let currentQuery = "";
  let visibleCount = PAGE_SIZE;
  let expandedIds = new Set();
  let wotdPools = { noun: [], verb: [], adj: [] };
  let wotdCache = { dateKey: "", items: [] };
  let redirectHistory = []; // stack of { kind: "external", navCtx } | { kind: "lexicon", query, focusedEntryId, focusedSubHead, focusedCardWord, expandedIds, visibleCount, scrollY }
  let focusedEntryId = null;
  let focusedSubHead = null;
  let focusedCardWord = null;
  let guideActiveTab = "affixes";
  let debounceTimer = null;

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function stripDiacritics(str) {
    return String(str || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }

  // Vowel-insensitive & diacritic-insensitive folding: o <-> u, e <-> i
  function foldWolff(str) {
    return stripDiacritics(str)
      .toLowerCase()
      .replace(/o/g, "u")
      .replace(/e/g, "i")
      .replace(/[₀₁₂₃₄₅₆₇₈₉†*’'`]/g, "")
      .trim();
  }

  function foldOrthoLoose(str) {
    return foldWolff(str)
      .replace(/ch/g, "ts")
      .replace(/qu/g, "k")
      .replace(/c(?=[au])/g, "k")
      .replace(/c(?=[i])/g, "s")
      .replace(/f/g, "p")
      .replace(/v/g, "b")
      .replace(/j/g, "dy")
      .replace(/z/g, "s")
      .replace(/ñ/g, "ny")
      .replace(/ll/g, "ly")
      .replace(/-/g, "");
  }

  // Bridges modern Cebuano / Spanish-loan orthography with Wolff 1972 phonemic spelling
  // (e.g. probinsya <-> prubinsiya, estudyante <-> istudiyanti, radyo <-> radiyu, opisyal <-> upisiyal)
  function foldOrthoBridge(str) {
    return foldOrthoLoose(str)
      .replace(/iy(?=[au])/g, "y")
      .replace(/uw(?=[ai])/g, "w")
      .replace(/ks/g, "s")
      .replace(/x/g, "s")
      .replace(/^h(?=[aiu])/, "");
  }

  function isEnglishWolffUsageNote(cebText) {
    const s = String(cebText || "").trim();
    if (!s) return false;
    // Any text containing Cebuano accent marks is real Cebuano (unless explicitly prefixed with English usage note)
    const hasDiacritics = /[áéíóúàèìòùÁÉÍÓÚÀÈÌÒÙ]/.test(s);
    if (/^(?:short for|short forms?\b|vocative short form|in phrases?|with\s+(?:noun|verb|adjective|indirect|interrogative|exclamation|a\s+statement|an\s+exclamation|plurals?|numbers?|time|negatives?|imperatives?|names?|pronouns?|dates?|quantities?|words?|n\.|v\.|a\.)|preceding\s+|following\s+|particle\s+(?:with|indicating|conceding|used|added)|used\s+(?:with|in|before|after|to|as)|referring\s+to|forming\s+|as\s+a\s+|before\s+(?:the\s+)?(?:noun|verb|subjunctive|adjective|pronoun|name|a\s+)|after\s+(?:the\s+)?(?:noun|verb|subjunctive|adjective)|potential\s+forms?\b|active\s+forms?\b|passive\s+forms?\b|local\s+passive|direct\s+passive|instrumental\s+passive|term\s+of\s+|familiar\s+term\s+of|exclamation\s+of\s+|expression\s+of\s+|phases?\s+of\s+|shapes?\s+of\s+|kinds?\s+of\s+|types?\s+of\s+|word\s+referring\s+to|making\s+a\s+statement|added\s+to\s+|in\s+the\s+(?:phrase|expression|sense|meaning)|also\s+used\s+|under\s+the\s+)/i.test(s)) {
      return true;
    }
    if (!hasDiacritics && /\b(?:subjunctive|imperative|interrogative|vocative|nominative|genitive|dative|discomfiture|metaphorically|figuratively|euphemism|euphemistic)\b/i.test(s)) {
      return true;
    }
    if (!hasDiacritics && /(?:^|\s)(?:n\.|v\.|a\.|adv\.|adj\.)(?:\s|,|;|:|$)/.test(s) && /\b(?:with|of|the|or|and|in|forms?|verb|noun|under|preceding|following|used|phrases?)\b/i.test(s)) {
      return true;
    }
    if (!hasDiacritics && /:\s*$/.test(s) && /\b(?:with|for|phrases?|forms?|short|noun|verb|adjective|particle|imperative|plural|singular|question|statement|exclamation|expression|term|address|reproach|disgust|discomfiture|past|future|present|active|passive|meaning|sense|referring|used)\b/i.test(s)) {
      return true;
    }
    if (!hasDiacritics && /^(?:the|a|an|in|with|used|word|term|form|forms|short|exclamation|expression)\b/i.test(s) && /\b(?:noun|verb|adjective|adverb|pronoun|particle|prefix|suffix|infix|passive|active|imperative|plural|singular|vocative|interrogative|exclamation|discomfiture|reproach|disgust|meaning|phrase|statement|forms?)\b/i.test(s)) {
      return true;
    }
    return false;
  }

  function formatPosLabel(pos) {
    if (!pos) return "";
    return pos
      .split(/\s*\/\s*/)
      .map((p) => {
        const clean = p.toLowerCase().replace(/[.\d]+$/g, "").trim();
        return POS_NAMES[clean] || p;
      })
      .filter(Boolean)
      .join(" · ");
  }

  function getConjRoleText(roleId) {
    const roles = (dictData && Array.isArray(dictData.conjRoles) && dictData.conjRoles) || DEFAULT_CONJ_ROLES;
    return roles[roleId] || "";
  }

  function renderVerbLabelConjHtml(posLabel, conjList, query, extraMarginClass = "") {
    if (!Array.isArray(conjList) || !conjList.length) return "";
    const labelText = posLabel || "Verb";
    return `
      <details class="wolff-verb-conj-box ${extraMarginClass} mb-2.5">
        <summary class="wolff-verb-label-btn inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg cursor-pointer select-none transition" title="Show verb conjugations for this definition">
          <span class="wolff-pos-label text-[11px] font-extrabold uppercase tracking-wider">${escapeHtml(labelText)}</span>
          <span class="wolff-verb-conj-meta text-[10px] font-bold">· Conjugations (${conjList.length})</span>
          <i data-lucide="chevron-down" class="wolff-conj-chevron w-3.5 h-3.5 shrink-0 transition-transform duration-200"></i>
        </summary>
        <div class="wolff-conj-box wolff-conj-body rounded-xl border mt-2 px-3.5 py-2.5 divide-y wolff-divider">
          ${conjList
            .map(([forms, _roleId, enText, _tlText, senseNum]) => {
              // Note: The developer has decided to remove Tagalog translations of verb conjugations for simplicity.
              const senseBadge = senseNum
                ? `<span class="wolff-conj-sense font-mono-num shrink-0">${escapeHtml(senseNum)}</span>`
                : "";
              const enLine = enText
                ? `<div class="flex items-baseline gap-1.5 leading-snug"><span class="wolff-conj-lang shrink-0">EN</span><span class="word-body">${escapeHtml(enText)}</span></div>`
                : "";
              return `
                <div class="wolff-conj-row py-2 first:pt-0.5 last:pb-0.5 text-xs">
                  <div class="flex items-baseline gap-1.5 flex-wrap">
                    ${senseBadge}
                    <div class="font-extrabold word-headword text-[13.5px] leading-snug">${highlightHtml(forms, query)}</div>
                  </div>
                  ${enLine ? `<div class="mt-1 space-y-0.5">${enLine}</div>` : ""}
                </div>
              `;
            })
            .join("")}
        </div>
      </details>
    `;
  }

  function cleanBaseHeadword(hw) {
    return String(hw || "").split(/[,;]/)[0].replace(/[₀₁₂₃₄₅₆₇₈₉†*]/g, "").trim();
  }

  function expandWolffText(text, headword, expandAbbr = true) {
    if (!text) return "";
    const root = cleanBaseHeadword(headword);
    let s = String(text);
    if (root && s.includes("—")) {
      s = s.replace(/—/g, root);
    }
    if (expandAbbr) {
      s = s
        .replace(/(^|[^\w])s\.o\.\s*[’']s(?=$|[\s,.;:!?)])/g, "$1someone’s")
        .replace(/(^|[^\w])s\.t\.\s*[’']s(?=$|[\s,.;:!?)])/g, "$1something’s")
        .replace(/(^|[^\w])s\.o\.(?=$|[\s,.;:!?)’'"])/g, "$1someone")
        .replace(/(^|[^\w])s\.t\.?(?=$|[\s,.;:!?)’'"])/g, "$1something")
        .replace(/(^|[^\w])k\.o\.(?=$|[\s,.;:!?)’'"])/g, "$1kind of")
        .replace(/(^|[^\w])s\.w\.(?=$|[\s,.;:!?)’'"])/g, "$1somewhere")
        .replace(/(^|[^\w])et al\.(?=$|[\s,.;:!?)’'"])/g, "$1and others")
        .replace(/(^|[^\w])e\.g\.(?=$|[\s,.;:!?)’'"])/g, "$1for example");
    }
    return s.replace(/[ \t]{2,}/g, " ").replace(/\s+([,.;:!?])/g, "$1").trim();
  }

  // Highlight query matches without discriminating between o/u, e/i, or diacritics
  function highlightHtml(text, query) {
    const raw = String(text || "");
    const qFold = foldWolff(query);
    if (!qFold || qFold.length < 2) return escapeHtml(raw);

    const chars = Array.from(raw);
    let foldedStr = "";
    const idxMap = [];
    for (let i = 0; i < chars.length; i++) {
      const fc = foldWolff(chars[i]);
      for (let j = 0; j < fc.length; j++) {
        foldedStr += fc[j];
        idxMap.push(i);
      }
    }

    const pos = foldedStr.indexOf(qFold);
    if (pos === -1) return escapeHtml(raw);

    const startChar = idxMap[pos];
    const endChar = idxMap[Math.min(pos + qFold.length - 1, idxMap.length - 1)] + 1;
    return (
      escapeHtml(chars.slice(0, startChar).join("")) +
      `<mark class="wolff-match-mark">${escapeHtml(chars.slice(startChar, endChar).join(""))}</mark>` +
      escapeHtml(chars.slice(endChar).join(""))
    );
  }

  async function decompressGzipResponse(res) {
    const buf = await res.arrayBuffer();
    const bytes = new Uint8Array(buf);
    if (bytes.length < 2) {
      throw new Error("Dictionary archive was empty.");
    }
    // Check for raw gzip header (0x1f 0x8b)
    if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
      if (typeof DecompressionStream === "function") {
        const ds = new DecompressionStream("gzip");
        const stream = new Blob([buf]).stream().pipeThrough(ds);
        const txt = await new Response(stream).text();
        return JSON.parse(txt);
      }
      throw new Error("This browser does not support gzip DecompressionStream.");
    }
    // If already decompressed JSON (starts with '{' or whitespace before '{')
    const text = new TextDecoder("utf-8").decode(buf).trim();
    if (text.startsWith("{")) {
      return JSON.parse(text);
    }
    throw new Error("Unexpected response format while loading dictionary.");
  }

  function buildSearchIndex(entries) {
    anchorMap = new Map();
    idMap = new Map();
    headFoldMap = new Map();
    headAllMap = new Map();
    headBridgeMap = new Map();
    derivedFormMap = new Map();
    derivedBridgeMap = new Map();
    conjFormMap = new Map();
    const out = new Array(entries.length);

    const indexVcList = (vcList, entry, sec) => {
      if (!Array.isArray(vcList)) return;
      for (const [formsStr, roleId, enStr, tlStr] of vcList) {
        const parts = String(formsStr || "").split(/\s*·\s*/);
        for (const p of parts) {
          const fk = foldWolff(p);
          if (fk) {
            if (!conjFormMap.has(fk)) conjFormMap.set(fk, []);
            const arr = conjFormMap.get(fk);
            if (!arr.some((x) => x.entry.id === entry.id && x.roleId === roleId)) {
              arr.push({ entry, sec, form: p, forms: formsStr, roleId, en: enStr || "", tl: tlStr || "" });
            }
          }
        }
      }
    };

    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      idMap.set(e.id, e);
      if (e.a) anchorMap.set(e.a.toLowerCase(), e);

      const hwParts = e.hw.split(/[,;]/).map((p) => foldWolff(p.replace(/\(.*?\)/g, ""))).filter(Boolean);
      const hwFold = hwParts[0] || foldWolff(e.hw);
      const hwLoose = foldOrthoLoose(hwParts[0] || e.hw);

      for (const hp of hwParts) {
        if (!headFoldMap.has(hp)) headFoldMap.set(hp, e);
        if (!headAllMap.has(hp)) headAllMap.set(hp, []);
        headAllMap.get(hp).push(e);
        const bk = foldOrthoBridge(hp);
        if (bk && bk.length >= 3) {
          if (!headBridgeMap.has(bk)) headBridgeMap.set(bk, []);
          const bArr = headBridgeMap.get(bk);
          if (!bArr.includes(e)) bArr.push(e);
        }
      }

      if (e.vc) indexVcList(e.vc, e, null);

      const derived = [];
      const baseRoot = cleanBaseHeadword(e.hw);
      if (e.sec) {
        for (const sec of e.sec) {
          if (sec.vc) indexVcList(sec.vc, e, sec);
          for (const g of sec.g || []) {
            if (g.vc) indexVcList(g.vc, e, sec);
          }
          if (sec.h) {
            const expanded = sec.h.replace(/—/g, baseRoot);
            derived.push(foldWolff(expanded));
            const subHeads = expanded.split(/[,;]/);
            for (const sh of subHeads) {
              const trimmedSh = sh.replace(/\([^)]*\)/g, "").trim();
              if (!trimmedSh || trimmedSh.includes(" ")) continue;
              const sfk = foldWolff(trimmedSh);
              if (sfk) {
                if (!derivedFormMap.has(sfk)) derivedFormMap.set(sfk, { entry: e, sec });
                const sbk = foldOrthoBridge(trimmedSh);
                if (sbk && sbk.length >= 4 && !derivedBridgeMap.has(sbk)) {
                  derivedBridgeMap.set(sbk, { entry: e, sec });
                }
              }
            }
          }
        }
      }

      const glossFold = e.gl ? foldWolff(e.gl.join(" ")) : "";
      out[i] = {
        e,
        hwFold,
        hwParts,
        hwLoose,
        derFold: derived.join(" "),
        glFold: glossFold,
      };
    }

    // Build rich Word of the Day pools (Noun, Verb, Adjective)
    const nouns = [];
    const verbs = [];
    const adjs = [];
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      if (!e || e.xr || e.ad || e.sup || !e.hw || e.hw.startsWith("*") || e.hw.startsWith("-") || e.hw.includes(" ")) continue;
      const firstDef = e.sec?.[0]?.g?.[0]?.s?.[0]?.t;
      if (!firstDef || firstDef.length < 3) continue;
      const hasExample = (e.sec || []).some((sec) =>
        (sec.g || []).some((g) => (g.s || []).some((s) => s.ex && s.ex.length > 0))
      );
      if (!hasExample) continue;
      const hasRichVerbConj = (e.sec || []).some((sec) =>
        (sec.g || []).some((g) => Array.isArray(g.vc) && g.vc.length >= 2)
      );
      const primaryPos = String(e.pos || "")
        .split(/\s*\/\s*/)[0]
        .toLowerCase()
        .replace(/[.\d]+$/g, "")
        .trim();
      if (primaryPos === "n") nouns.push(e);
      else if (primaryPos === "v" && hasRichVerbConj) verbs.push(e);
      else if (primaryPos === "a" || primaryPos === "adj") adjs.push(e);
    }
    wotdPools = { noun: nouns, verb: verbs, adj: adjs };
    wotdCache = { dateKey: "", items: [] };
    return out;
  }

  function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function getLocalDateKey() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function getWordsOfTheDay() {
    const dateKey = getLocalDateKey();
    if (wotdCache.dateKey === dateKey && wotdCache.items.length) {
      return wotdCache.items;
    }
    const usedIds = new Set();
    const pickFrom = (pool, salt) => {
      if (!pool || !pool.length) return null;
      const start = hashString(`${dateKey}:${salt}`) % pool.length;
      for (let step = 0; step < pool.length; step++) {
        const cand = pool[(start + step) % pool.length];
        if (!usedIds.has(cand.id)) {
          usedIds.add(cand.id);
          return cand;
        }
      }
      return pool[start];
    };

    const items = [];
    const nounEntry = pickFrom(wotdPools.noun, "noun-of-the-day");
    if (nounEntry) items.push({ entry: nounEntry, score: 100, wotdLabel: "Noun of the Day" });
    const verbEntry = pickFrom(wotdPools.verb, "verb-of-the-day");
    if (verbEntry) items.push({ entry: verbEntry, score: 100, wotdLabel: "Verb of the Day" });
    const adjEntry = pickFrom(wotdPools.adj, "adjective-of-the-day");
    if (adjEntry) items.push({ entry: adjEntry, score: 100, wotdLabel: "Adjective of the Day" });

    wotdCache = { dateKey, items };
    return items;
  }

  function ensureLoaded() {
    if (indexedEntries) return Promise.resolve(dictData);
    if (loadPromise) return loadPromise;

    loadPromise = (async () => {
      const res = await fetch(DICT_URL);
      if (!res.ok) throw new Error(`HTTP ${res.status} loading dictionary`);
      const data = await decompressGzipResponse(res);
      dictData = data;
      indexedEntries = buildSearchIndex(data.entries);
      return data;
    })().catch((err) => {
      loadPromise = null;
      throw err;
    });

    return loadPromise;
  }

  function searchEntries(query) {
    if (!indexedEntries) return [];
    const qRaw = String(query || "").trim();
    if (!qRaw) {
      return getWordsOfTheDay();
    }

    const qFold = foldWolff(qRaw);
    const qLoose = foldOrthoLoose(qRaw);
    const qLower = stripDiacritics(qRaw).toLowerCase().trim();
    if (!qFold) return [];

    const scored = [];
    for (let i = 0; i < indexedEntries.length; i++) {
      const it = indexedEntries[i];
      const e = it.e;
      let score = 0;

      if (it.hwParts.includes(qFold)) {
        score = e.xr ? 920 : e.ad ? 960 : 1000;
      } else if (qLoose && it.hwLoose === qLoose) {
        score = e.xr ? 860 : 940;
      } else if (it.hwFold.startsWith(qFold)) {
        score = 800 - Math.min(100, it.hwFold.length - qFold.length);
      } else if (qLoose && qLoose.length >= 3 && it.hwLoose.startsWith(qLoose)) {
        score = 720 - Math.min(100, it.hwLoose.length - qLoose.length);
      } else if (it.derFold && it.derFold.includes(qFold)) {
        score = 620;
      } else if (qFold.length >= 3 && it.hwFold.includes(qFold)) {
        score = 520;
      } else if (qLower.length >= 3 && it.glFold && it.glFold.includes(qFold)) {
        // Word-boundary boost for English gloss searches
        const wordRe = new RegExp(`(?:^|[^a-z])${qFold.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:$|[^a-z])`);
        score = wordRe.test(it.glFold) ? 460 : 320;
      }

      if (score > 0) {
        // Slight boost for non-supplement, main entries with richer senses
        if (!e.sup && !e.ad && !e.xr) score += 12;
        scored.push({ entry: e, score });
      }
    }

    scored.sort((a, b) => b.score - a.score || a.entry.hw.length - b.entry.hw.length);
    return scored;
  }

  function renderEntryCardHtml(entry, query, wotdLabel = "") {
    const isExpanded = expandedIds.has(entry.id) || focusedEntryId === entry.id;
    const posDisplay = formatPosLabel(entry.pos);
    const previewGloss = entry.xr
      ? `See ${entry.xr.l}`
      : expandWolffText(
          (entry.gl && entry.gl[0]) ||
            (entry.sec?.[0]?.g?.[0]?.s?.[0]?.t) ||
            "",
          entry.hw,
          true
        );

    const wotdEyebrowHtml = wotdLabel
      ? `<div class="wolff-wotd-eyebrow text-[11px] font-black uppercase tracking-wider mb-1">${escapeHtml(wotdLabel)}</div>`
      : "";

    const rootBtnHtml = entry.r
      ? `<button type="button" data-wolff-jump="${escapeHtml(entry.r)}" class="wolff-inline-link text-xs font-semibold">from ${escapeHtml(entry.r)} &rarr;</button>`
      : "";

    const suppLabelHtml = entry.sup
      ? `<span class="text-[11px] font-semibold word-sub">Supplemental (Wolff style)</span>`
      : entry.sp
        ? `<span class="text-[11px] font-semibold word-sub">&dagger; Addenda</span>`
        : "";

    const metaBits = [];
    if (posDisplay) metaBits.push(`<span class="wolff-pos-label text-[11px] font-extrabold uppercase tracking-wider">${escapeHtml(posDisplay)}</span>`);
    if (rootBtnHtml) metaBits.push(rootBtnHtml);
    if (suppLabelHtml) metaBits.push(suppLabelHtml);

    if (!isExpanded) {
      return `
        <article class="wolff-entry-card surface-card rounded-2xl border-2 border-slate-200 hover:border-emerald-400 p-4 sm:p-5 transition cursor-pointer" data-wolff-toggle="${escapeHtml(entry.id)}">
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0 flex-1 space-y-1">
              ${wotdEyebrowHtml}
              <div class="flex items-baseline gap-2.5 flex-wrap">
                <h3 class="wolff-headword word-headword text-xl sm:text-2xl font-extrabold tracking-tight leading-snug break-words">${highlightHtml(entry.hw, query)}</h3>
                ${posDisplay ? `<span class="wolff-pos-label text-[11px] font-extrabold uppercase tracking-wider">${escapeHtml(posDisplay)}</span>` : ""}
              </div>
              ${previewGloss ? `<p class="word-body text-sm leading-relaxed line-clamp-2">${highlightHtml(previewGloss, query)}</p>` : ""}
            </div>
            <span class="p-1.5 rounded-xl word-sub shrink-0 mt-0.5" aria-hidden="true">
              <i data-lucide="chevron-down" class="w-4 h-4"></i>
            </span>
          </div>
        </article>
      `;
    }

    // Expanded rich entry view (Rosas-inspired detailed readability)
    let bodyHtml = "";
    if (entry.xr) {
      bodyHtml = `
        <div class="wolff-divider mt-3 pt-3 border-t flex items-center gap-2 flex-wrap text-sm word-body">
          <span>Variant form of</span>
          <button type="button" data-wolff-jump="${escapeHtml(entry.xr.l)}" data-wolff-anchor="${escapeHtml(entry.xr.a || "")}" class="wolff-xref-btn inline-flex items-center gap-1 font-extrabold hover:underline underline-offset-2">
            <span>${escapeHtml(entry.xr.l)}</span>
            <span aria-hidden="true">&rarr;</span>
          </button>
        </div>
      `;
    } else if (entry.sec && entry.sec.length) {
      const secTextSummary = (secObj) =>
        (secObj && Array.isArray(secObj.g) ? secObj.g : [])
          .flatMap((g) => (g.s || []).map((s) => `${s.t || ""} ${(s.ex || []).map((x) => `${x.c || ""} ${x.e || ""}`).join(" ")}`))
          .join(" ")
          .trim();

      let focusedSecIdx = -1;
      if (focusedEntryId === entry.id && focusedSubHead) {
        const matchIndices = [];
        for (let i = 0; i < entry.sec.length; i++) {
          if (entry.sec[i] && entry.sec[i].h === focusedSubHead) matchIndices.push(i);
        }
        if (matchIndices.length) {
          focusedSecIdx =
            matchIndices.find((i) => {
              const txt = secTextSummary(entry.sec[i]);
              return txt.length > 2 && txt !== ".";
            }) ?? matchIndices[0];
        }
      }
      const mergeNextIntoFocused =
        focusedSecIdx >= 0 &&
        focusedSecIdx + 1 < entry.sec.length &&
        /^short forms?:?$/i.test(secTextSummary(entry.sec[focusedSecIdx]));

      const renderSecInner = (sec, isFocusHead) => {
        const expandedHead = sec.h ? expandWolffText(sec.h, entry.hw, false) : "";
        const showFocusPill = Boolean(
          isFocusHead && focusedCardWord && foldWolff(focusedCardWord) !== foldWolff(expandedHead)
        );
        const secHeading = sec.h
          ? isFocusHead
            ? `<div class="flex items-center gap-2 flex-wrap mb-1.5">
                 <h4 class="wolff-subhead word-headword text-base sm:text-lg font-extrabold leading-snug">${highlightHtml(expandedHead, query)}</h4>
                 ${showFocusPill ? `<span class="wolff-focused-pill inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold">${escapeHtml(focusedCardWord)}</span>` : ""}
               </div>`
            : `<h4 class="wolff-subhead word-headword text-base sm:text-lg font-extrabold leading-snug mb-1.5">${highlightHtml(expandedHead, query)}</h4>`
          : "";

        const groupsHtml = (sec.g || [])
          .map((grp, gIdx) => {
            const gPos = grp.p ? formatPosLabel(grp.p) : "";
            const hasVerbConj = Array.isArray(grp.vc) && grp.vc.length > 0;

            const groupHeader = hasVerbConj
              ? renderVerbLabelConjHtml(gPos || "Verb", grp.vc, query, gIdx > 0 ? "mt-3" : "")
              : gPos
                ? `<div class="${gIdx > 0 ? "mt-3" : ""} mb-2">
                     <span class="wolff-pos-label text-[11px] font-extrabold uppercase tracking-wider">${escapeHtml(gPos)}</span>
                   </div>`
                : "";

            const sensesHtml = (grp.s || [])
              .map((sense) => {
                const defText = sense.t
                  ? `<div class="word-body text-[14.5px] leading-relaxed">${highlightHtml(expandWolffText(sense.t, entry.hw, true), query)}</div>`
                  : "";

                const expandedSenseDef = sense.t ? expandWolffText(sense.t, entry.hw, true) : "";
                const examplesHtml =
                  sense.ex && sense.ex.length
                    ? `<div class="wolff-example-list mt-2 space-y-2 pl-3 border-l-2">
                         ${sense.ex
                           .map((ex) => {
                             const cebEx = expandWolffText(ex.c, entry.hw, false);
                             const enEx = ex.e ? expandWolffText(ex.e, entry.hw, true) : "";
                             const isUsageNote = isEnglishWolffUsageNote(cebEx);
                             const cebHtml =
                               !isUsageNote && window.SugboSentenceGloss && typeof window.SugboSentenceGloss.renderClickableSentence === "function"
                                 ? window.SugboSentenceGloss.renderClickableSentence(cebEx, {
                                     en: enEx,
                                     searchQuery: query,
                                     wolffEntryId: entry.id,
                                     wolffSenseText: expandedSenseDef,
                                     wolffPos: grp.p || entry.pos || "",
                                   })
                                 : highlightHtml(cebEx, query);
                             return `
                             <div class="text-[13.5px] leading-relaxed space-y-0.5">
                               <p class="italic font-semibold word-headword">${cebHtml}</p>
                               ${enEx ? `<p class="word-sub">${highlightHtml(enEx, query)}</p>` : ""}
                             </div>`;
                           })
                           .join("")}
                       </div>`
                    : "";

                const xrefsHtml =
                  sense.xr && sense.xr.length
                    ? `<div class="mt-2 flex items-center gap-2 flex-wrap text-xs word-sub">
                         <span>See:</span>
                         ${sense.xr
                           .map(
                             (x) =>
                               `<button type="button" data-wolff-jump="${escapeHtml(x.l)}" data-wolff-anchor="${escapeHtml(x.a || "")}" class="wolff-xref-btn font-bold hover:underline underline-offset-2">${escapeHtml(x.l)} &rarr;</button>`
                           )
                           .join("")}
                       </div>`
                    : "";

                if (sense.n) {
                  return `
                    <div class="flex items-start gap-2.5 mt-2.5">
                      <span class="wolff-sense-num font-mono-num w-6 shrink-0 text-right font-extrabold text-xs pt-1">${escapeHtml(sense.n)}</span>
                      <div class="flex-1 min-w-0">
                        ${defText}
                        ${examplesHtml}
                        ${xrefsHtml}
                      </div>
                    </div>
                  `;
                }
                return `
                  <div class="mt-2">
                    ${defText}
                    ${examplesHtml}
                    ${xrefsHtml}
                  </div>
                `;
              })
              .join("");

            return `<div>${groupHeader}${sensesHtml}</div>`;
          })
          .join("");

        return `${secHeading}${groupsHtml}`;
      };

      const secHtmlParts = [];
      for (let sIdx = 0; sIdx < entry.sec.length; sIdx++) {
        if (mergeNextIntoFocused && sIdx === focusedSecIdx + 1) continue;
        const sec = entry.sec[sIdx];
        if (sIdx === focusedSecIdx) {
          const inner = renderSecInner(sec, true);
          const contInner = mergeNextIntoFocused
            ? `<div class="mt-2.5 pt-2.5 border-t border-emerald-400/30">${renderSecInner(entry.sec[sIdx + 1], false)}</div>`
            : "";
          secHtmlParts.push(
            `<div id="wolff-focused-subsec" data-wolff-focused-sub="${escapeHtml(sec.h)}" class="wolff-focused-subsec rounded-xl border-2 p-3.5 sm:p-4 scroll-mt-24">${inner}${contInner}</div>`
          );
        } else {
          secHtmlParts.push(
            `<div class="${sIdx > 0 ? "wolff-divider pt-4 border-t" : ""}">${renderSecInner(sec, false)}</div>`
          );
        }
      }
      bodyHtml = `<div class="mt-3.5 space-y-4">${secHtmlParts.join("")}</div>`;
    }

    return `
      <article class="wolff-entry-card is-expanded surface-card rounded-2xl border-2 p-4 sm:p-6 shadow-sm" data-wolff-entry-id="${escapeHtml(entry.id)}">
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0 flex-1 space-y-1">
            ${wotdEyebrowHtml}
            ${metaBits.length ? `<div class="flex items-center gap-2.5 flex-wrap">${metaBits.join('<span class="word-sub opacity-50" aria-hidden="true">&middot;</span>')}</div>` : ""}
            <h3 class="wolff-headword word-headword text-2xl sm:text-3xl font-black tracking-tight leading-snug break-words">${highlightHtml(entry.hw, query)}</h3>
          </div>
          <div class="flex items-center gap-1 shrink-0">
            <button type="button" data-wolff-copy="${escapeHtml(entry.id)}" aria-label="Copy dictionary entry" title="Copy entry" class="wolff-icon-btn p-2 rounded-xl word-sub min-w-[40px] min-h-[40px] flex items-center justify-center transition">
              <i data-lucide="copy" class="w-4 h-4"></i>
            </button>
            <button type="button" data-wolff-toggle="${escapeHtml(entry.id)}" aria-label="Collapse entry" title="Collapse" class="wolff-icon-btn p-2 rounded-xl word-sub min-w-[40px] min-h-[40px] flex items-center justify-center transition">
              <i data-lucide="chevron-up" class="w-4 h-4"></i>
            </button>
          </div>
        </div>
        ${bodyHtml}
      </article>
    `;
  }

  function buildPlainTextCopy(entry) {
    const lines = [entry.hw + (entry.pos ? ` (${entry.pos})` : "")];
    if (entry.xr) {
      lines.push(`= ${entry.xr.l}`);
      return lines.join("\n");
    }
    const formatVcCopyLine = ([forms, _rId, enText, tlText, senseNum]) => {
      const prefix = senseNum ? `  [${senseNum}] ` : "  ";
      const parts = [];
      if (enText) parts.push(`EN: ${enText}`);
      if (tlText) parts.push(`TL: ${tlText}`);
      return parts.length ? `${prefix}${forms} — ${parts.join(" | ")}` : `${prefix}${forms}`;
    };
    for (const sec of entry.sec || []) {
      if (sec.h) lines.push(`\n${expandWolffText(sec.h, entry.hw, false)}`);
      for (const g of sec.g || []) {
        if (g.p) lines.push(formatPosLabel(g.p));
        if (g.vc && g.vc.length) {
          lines.push("  Conjugations:");
          for (const row of g.vc) {
            lines.push(formatVcCopyLine(row));
          }
        }
        for (const s of g.s || []) {
          const num = s.n ? `${s.n}. ` : "• ";
          if (s.t) lines.push(`${num}${expandWolffText(s.t, entry.hw, true)}`);
          for (const ex of s.ex || []) {
            lines.push(`   ${ex.c} — ${ex.e}`);
          }
        }
      }
    }
    return lines.join("\n");
  }

  function describeBackLabel(frame) {
    if (!frame) return "Return to previous view";
    if (frame.kind === "lexicon") return "Back to previous dictionary entry";
    const tab = frame.navCtx && frame.navCtx.tab;
    if (tab === "dictionary") return "Back to Cards";
    if (tab === "session") return "Back to Lesson";
    if (tab === "learn") return "Back to Learn";
    if (tab === "games") return "Back to Games";
    if (tab === "account") return "Back to Account";
    if (tab === "review") return "Back to Review";
    return "Return to previous view";
  }

  function syncHeaderBackButton() {
    const groupEl = document.getElementById("headerDictBackGroup");
    const btnEl = document.getElementById("headerDictBackBtn");
    if (!groupEl) return;
    const lexiconView = document.getElementById("view-lexicon");
    const isOnLexicon = Boolean(lexiconView && !lexiconView.classList.contains("hidden"));
    const shouldShow = isOnLexicon && redirectHistory.length > 0;
    groupEl.classList.toggle("hidden", !shouldShow);
    if (shouldShow && btnEl) {
      const label = describeBackLabel(redirectHistory[redirectHistory.length - 1]);
      btnEl.title = label;
      btnEl.setAttribute("aria-label", label);
    }
    if (shouldShow && window.lucide && typeof window.lucide.createIcons === "function") {
      try {
        if (groupEl.querySelector("[data-lucide]")) {
          window.lucide.createIcons({ root: groupEl });
        }
      } catch (_) {}
    }
  }

  function pushLexiconSnapshot(openModal = null) {
    redirectHistory.push({
      kind: "lexicon",
      query: currentQuery,
      focusedEntryId,
      focusedSubHead,
      focusedCardWord,
      expandedIds: Array.from(expandedIds),
      visibleCount,
      scrollY: window.scrollY || 0,
      openModal: openModal || null,
    });
    if (redirectHistory.length > 40) redirectHistory.shift();
  }

  function clearRedirectHistory() {
    redirectHistory = [];
    syncHeaderBackButton();
  }

  function goBackFromRedirect() {
    if (!redirectHistory.length) {
      syncHeaderBackButton();
      return;
    }
    if (window.SugboSentenceGloss && typeof window.SugboSentenceGloss.closePopover === "function") {
      window.SugboSentenceGloss.closePopover();
    }
    const frame = redirectHistory.pop();
    if (!frame) {
      syncHeaderBackButton();
      return;
    }
    if (frame.kind === "lexicon") {
      const input = document.getElementById("wolffSearchInput");
      const clearBtn = document.getElementById("wolffClearSearchBtn");
      currentQuery = frame.query || "";
      focusedEntryId = frame.focusedEntryId || null;
      focusedSubHead = frame.focusedSubHead || null;
      focusedCardWord = frame.focusedCardWord || null;
      expandedIds = new Set(Array.isArray(frame.expandedIds) ? frame.expandedIds : []);
      visibleCount = frame.visibleCount || PAGE_SIZE;
      if (input) input.value = currentQuery;
      if (clearBtn) clearBtn.classList.toggle("hidden", !currentQuery.trim());
      renderResults();
      syncHeaderBackButton();
      if (frame.openModal && frame.openModal.type === "wolffGuide") {
        openGuide(frame.openModal.tab || guideActiveTab);
        const body = document.getElementById("wolffGuideBody");
        if (body && Number.isFinite(frame.openModal.scrollTop)) {
          body.scrollTop = frame.openModal.scrollTop;
        }
      }
      const y = Number(frame.scrollY) || 0;
      window.scrollTo(0, y);
      return;
    }
    if (frame.kind === "external") {
      syncHeaderBackButton();
      if (typeof window.__sugboRestoreNavContext === "function" && frame.navCtx) {
        window.__sugboRestoreNavContext(frame.navCtx);
      } else if (typeof window.__sugboSwitchTab === "function") {
        window.__sugboSwitchTab((frame.navCtx && frame.navCtx.tab) || "dictionary", { fromDictBack: true });
      }
    }
  }

  function renderResults() {
    const listEl = document.getElementById("wolffResultsList");
    const statusWrap = document.getElementById("wolffStatusWrap");
    const statusEl = document.getElementById("wolffStatusLine");
    const moreWrap = document.getElementById("wolffLoadMoreWrap");
    if (!listEl || !indexedEntries) return;

    syncHeaderBackButton();

    let results = [];
    const trimmed = currentQuery.trim();
    if (focusedEntryId && !trimmed) {
      const target = idMap.get(focusedEntryId);
      if (target) results = [{ entry: target, score: 2000 }];
    } else {
      results = searchEntries(trimmed);
      if (focusedEntryId && trimmed) {
        const idx = results.findIndex((r) => r.entry.id === focusedEntryId);
        if (idx > 0) {
          const [item] = results.splice(idx, 1);
          results.unshift(item);
        } else if (idx === -1) {
          const target = idMap.get(focusedEntryId);
          if (target) results.unshift({ entry: target, score: 2000 });
        }
      }
    }

    if (statusWrap && statusEl) {
      if (trimmed) {
        statusEl.textContent = `${results.length.toLocaleString()} ${results.length === 1 ? "match" : "matches"} for “${trimmed}”`;
        statusWrap.classList.remove("hidden");
      } else {
        statusEl.textContent = "";
        statusWrap.classList.add("hidden");
      }
    }

    if (!results.length) {
      listEl.innerHTML = `
        <div class="surface-card bg-white rounded-2xl border-2 border-slate-200 p-8 text-center space-y-2">
          <p class="word-headword text-base font-extrabold">No matches found for “${escapeHtml(trimmed)}”</p>
          <p class="word-sub text-xs sm:text-sm max-w-md mx-auto leading-relaxed">
            Try searching by root word (for example, <em>lakaw</em>, <em>gámit</em>, or <em>balay</em>) or an English meaning. Spelling with o/u, e/i, or without accents all match automatically.
          </p>
        </div>
      `;
      if (moreWrap) moreWrap.classList.add("hidden");
      return;
    }

    const slice = results.slice(0, visibleCount);
    listEl.innerHTML = slice.map((r) => renderEntryCardHtml(r.entry, trimmed, r.wotdLabel || "")).join("");

    if (moreWrap) {
      const rem = results.length - slice.length;
      if (rem > 0) {
        moreWrap.classList.remove("hidden");
        const btn = document.getElementById("wolffLoadMoreBtn");
        if (btn) btn.textContent = `Show more entries (${rem.toLocaleString()} remaining)`;
      } else {
        moreWrap.classList.add("hidden");
      }
    }

    if (window.lucide && typeof window.lucide.createIcons === "function") {
      try {
        window.lucide.createIcons({ root: listEl });
      } catch (_) {}
    }
  }

  function renderGuideModal() {
    const bodyEl = document.getElementById("wolffGuideBody");
    if (!bodyEl) return;

    document.querySelectorAll("[data-wolff-guide-tab]").forEach((btn) => {
      const active = btn.dataset.wolffGuideTab === guideActiveTab;
      btn.setAttribute("aria-selected", active ? "true" : "false");
      btn.classList.toggle("is-active", active);
    });

    if (guideActiveTab === "affixes") {
      bodyEl.innerHTML = `
        <div class="space-y-5 text-xs sm:text-[13.5px] leading-relaxed word-body">
          <div class="entry-field rounded-2xl p-4 space-y-1.5">
            <h4 class="word-headword text-sm font-black">Why Affixes Matter in Cebuano</h4>
            <p>
              In Cebuano, a single root word (like <em>lakaw</em> “walk” or <em>káon</em> “eat”) can become dozens of words simply by attaching prefixes, infixes, or suffixes.
              Affixes do two jobs: they choose <strong>who or what the sentence spotlights (focus)</strong>, and they <strong>create new related meanings</strong>.
            </p>
          </div>

          <div class="space-y-2">
            <h4 class="text-[11px] font-extrabold uppercase tracking-wider word-sub">1. Verb Focus Affixes (Who or What Is the Spotlight?)</h4>
            <div class="wolff-guide-table divide-y border rounded-2xl overflow-hidden">
              ${GUIDE_FOCUS_AFFIXES.map(
                (item) => `
                  <div class="p-3.5 space-y-1">
                    <div class="flex items-baseline gap-2 flex-wrap">
                      <span class="wolff-pos-label font-mono text-xs sm:text-sm font-black">${escapeHtml(item.affix)}</span>
                      <span class="word-headword font-extrabold text-xs sm:text-[13px]">${escapeHtml(item.role)}</span>
                    </div>
                    <p class="word-body text-xs sm:text-[13px]">${escapeHtml(item.meaning)}</p>
                    <p class="italic word-sub text-xs">${escapeHtml(item.example)}</p>
                  </div>
                `
              ).join("")}
            </div>
          </div>

          <div class="space-y-2">
            <h4 class="text-[11px] font-extrabold uppercase tracking-wider word-sub">2. Meaning-Changing Affixes (Building New Words)</h4>
            <div class="wolff-guide-table divide-y border rounded-2xl overflow-hidden">
              ${GUIDE_MEANING_AFFIXES.map(
                (item) => `
                  <div class="p-3.5 space-y-1">
                    <div class="flex items-baseline gap-2 flex-wrap">
                      <span class="wolff-pos-label font-mono text-xs sm:text-sm font-black">${escapeHtml(item.affix)}</span>
                      <span class="word-headword font-extrabold text-xs sm:text-[13px]">${escapeHtml(item.title)}</span>
                    </div>
                    <p class="word-body text-xs sm:text-[13px]">${escapeHtml(item.meaning)}</p>
                    <p class="italic word-sub text-xs">${escapeHtml(item.example)}</p>
                  </div>
                `
              ).join("")}
            </div>
          </div>
        </div>
      `;
      return;
    }

    if (guideActiveTab === "accents") {
      bodyEl.innerHTML = `
        <div class="space-y-4 text-xs sm:text-[13.5px] leading-relaxed word-body">
          <div class="entry-field rounded-2xl p-4 space-y-2">
            <h4 class="word-headword text-sm font-black">Wolff’s 3-Vowel Spelling vs. Modern 5-Vowel Spelling</h4>
            <p>
              Cebuano has three native vowel phonemes: <strong>a</strong>, <strong>i</strong> (spelled <em>i/e</em>), and <strong>u</strong> (spelled <em>u/o</em>).
              John U. Wolff’s 1972 dictionary uses the 3-vowel system (<em>mu-</em>, <em>-un</em>, <em>maáyu</em>, <em>giinum</em>), while modern Cebuano lessons use 5-vowel spelling (<em>mo-</em>, <em>-on</em>, <em>maáyo</em>, <em>gi-inom</em>).
              Both represent the exact same pronunciation—and dictionary search matches <strong>o/u</strong>, <strong>e/i</strong>, and accents automatically.
            </p>
          </div>

          <div class="space-y-2">
            <h4 class="text-[11px] font-extrabold uppercase tracking-wider word-sub">Wolff’s Cebuano Diacritic Rules (Used Throughout SugboLingo)</h4>
            <div class="wolff-guide-table divide-y border rounded-2xl overflow-hidden">
              <div class="p-3.5 flex items-baseline gap-3">
                <span class="wolff-pos-label font-mono text-sm font-black w-20 shrink-0">á · í · ú</span>
                <div>
                  <strong class="word-headword">Long stressed vowel (penultimate)</strong>
                  <p class="word-sub mt-0.5">Hold this syllable slightly longer and stress it: <em>bása</em> (read), <em>píso</em> (peso), <em>káon</em> (eat), <em>maáyo</em> (good), <em>túo</em> (believe).</p>
                </div>
              </div>
              <div class="p-3.5 flex items-baseline gap-3">
                <span class="wolff-pos-label font-mono text-sm font-black w-20 shrink-0">à · ì · ù</span>
                <div>
                  <strong class="word-headword">Final glottal stop (short catch in the throat)</strong>
                  <p class="word-sub mt-0.5">Marks a glottal stop (like the break in “uh-oh”). Under Wolff’s Cebuano rules, final stress + final glottal uses a grave mark ONLY (no Tagalog circumflex): <em>walà</em> (none), <em>basà</em> (wet), <em>punò</em> (full), <em>pisò</em> (chick).</p>
                </div>
              </div>
              <div class="p-3.5 flex items-baseline gap-3">
                <span class="wolff-pos-label font-mono text-sm font-black w-20 shrink-0">á … à</span>
                <div>
                  <strong class="word-headword">Penultimate stress + final glottal stop</strong>
                  <p class="word-sub mt-0.5">Combines acute on the stressed penult with grave on the final vowel: <em>bátà</em> (child), <em>púnò</em> (tree trunk / chief), <em>dílì</em> (not), <em>kítà</em> (see), <em>lútò</em> (cook).</p>
                </div>
              </div>
              <div class="p-3.5 flex items-baseline gap-3">
                <span class="wolff-pos-label font-mono text-sm font-black w-20 shrink-0">No mark</span>
                <div>
                  <strong class="word-headword">Regular short-vowel stress</strong>
                  <p class="word-sub mt-0.5">Without an acute mark, stress falls on the <strong>last syllable</strong> if the penult is open (<em>wala</em> = left, <em>tuo</em> = right, <em>lakaw</em> = la-KÁW, <em>balay</em> = ba-LÁY), or on the <strong>penult</strong> if it ends in a consonant (<em>sulti</em> = SÚL-ti, <em>laktun</em> = LÁK-tun).</p>
                </div>
              </div>
              <div class="p-3.5 flex items-baseline gap-3">
                <span class="wolff-pos-label font-mono text-sm font-black w-20 shrink-0">- (hyphen)</span>
                <div>
                  <strong class="word-headword">Glottal stop after a consonant</strong>
                  <p class="word-sub mt-0.5">Pause briefly between the consonant and vowel: <em>tan-aw</em> (look), <em>kan-on</em> (be eaten), <em>nag-inom</em> (drinking). Note: Wolff omits hyphens after vowel-final prefixes (<em>giinum</em>), while modern spelling writes <em>gi-inom</em>.</p>
                </div>
              </div>
            </div>
          </div>

          <div class="entry-field rounded-2xl p-4 space-y-2">
            <h4 class="word-headword text-sm font-black">Why Accents Sometimes Move</h4>
            <p>
              Changing a word’s meaning or adding an affix can shift where stress lands:
            </p>
            <ul class="list-disc list-inside space-y-1.5 word-sub">
              <li><strong class="word-headword">lakaw</strong> (to walk) vs. <strong class="word-headword">palákaw</strong> (system / running an enterprise).</li>
              <li><strong class="word-headword">mokáon</strong> (will eat, long <em>á</em>) vs. <strong class="word-headword">nagkaon</strong> (eating, stress moves to the end).</li>
              <li>Adding <strong class="word-headword">-on (-un)</strong> or <strong class="word-headword">-an</strong> often shifts a long vowel onto the new second-to-last syllable: <em>bása</em> &rarr; <em>basáhon</em>, <em>gámit</em> &rarr; <em>gamíton</em>.</li>
              <li>Adding linkers (<strong class="word-headword">-ng</strong>, <strong class="word-headword">-y</strong>) drops a final glottal stop: <em>bátà</em> &rarr; <em>bátang</em>, <em>walà</em> &rarr; <em>walay</em>.</li>
            </ul>
          </div>
        </div>
      `;
      return;
    }

    // Reading Entries tab
    bodyEl.innerHTML = `
      <div class="space-y-4 text-xs sm:text-[13.5px] leading-relaxed word-body">
        <div class="entry-field rounded-2xl p-4 space-y-1.5">
          <h4 class="word-headword text-sm font-black">How Each Dictionary Entry Is Organized</h4>
          <p>
            Entries are grouped by <strong>root word</strong>. Under each root you will see its main meanings first, followed by common derived words built from that root.
          </p>
        </div>

        <div class="wolff-guide-table divide-y border rounded-2xl overflow-hidden">
          <div class="p-3.5 space-y-1">
            <strong class="word-headword">Tap Any “Verb · Conjugations” Label</strong>
            <p class="word-sub">Each verb definition has its own collapsible <strong>Verb · Conjugations</strong> button right above its senses. Tap it to view the exact affixed forms (e.g., <em>molakaw · milakaw</em>, <em>palitun · gipalit</em>), English glosses, and verified Tagalog equivalents for that specific verb meaning.</p>
          </div>
          <div class="p-3.5 space-y-1">
            <strong class="word-headword">Numbered Meanings &amp; Italic Examples</strong>
            <p class="word-sub">Different senses of a word are numbered (1, 1a, 2…). Beneath each meaning, italic Cebuano sentences show how native speakers actually use the word, followed by the English translation. Tap any Cebuano word in an example for an instant contextual gloss.</p>
          </div>
          <div class="p-3.5 space-y-1">
            <strong class="word-headword">Derived Words Below the Root</strong>
            <p class="word-sub">Common derived words (such as <em>palákaw</em> under <em>lakaw</em>, or <em>pálit</em> under <em>palit</em>) appear in separate sub-sections below the main root—each with its own independent verb conjugations when verbal—and you can search for any of them directly.</p>
          </div>
          <div class="p-3.5 space-y-1">
            <strong class="word-headword">Small Numbers (bátà₁, bátà₂) &amp; Links</strong>
            <p class="word-sub">Small subscript numbers separate unrelated words that happen to be spelled the same. Tap any green link to jump straight to that related entry.</p>
          </div>
        </div>
      </div>
    `;
  }

  function openGuide(tab = "affixes") {
    guideActiveTab = tab === "accents" || tab === "reading" ? tab : "affixes";
    renderGuideModal();
    const modal = document.getElementById("wolffGuideModal");
    if (modal) {
      modal.classList.remove("hidden");
      const body = document.getElementById("wolffGuideBody");
      if (body) body.scrollTop = 0;
      if (window.lucide && typeof window.lucide.createIcons === "function") {
        try { window.lucide.createIcons({ root: modal }); } catch (_) {}
      }
    }
  }

  function closeGuide() {
    const modal = document.getElementById("wolffGuideModal");
    if (modal) modal.classList.add("hidden");
  }

  function jumpToWord(label, anchorId) {
    if (!indexedEntries) return;
    let target = null;
    if (anchorId && anchorMap.has(anchorId.toLowerCase())) {
      target = anchorMap.get(anchorId.toLowerCase());
    }
    if (!target) {
      const cleaned = cleanBaseHeadword(label);
      const folded = foldWolff(cleaned);
      target = headFoldMap.get(folded);
    }

    const input = document.getElementById("wolffSearchInput");
    const clearBtn = document.getElementById("wolffClearSearchBtn");
    const searchLabel = target ? cleanBaseHeadword(target.hw) : cleanBaseHeadword(label);

    const alreadyFocusedTarget = Boolean(target && focusedEntryId === target.id && (!currentQuery.trim() || currentQuery.trim() === searchLabel));
    if (!alreadyFocusedTarget) {
      pushLexiconSnapshot();
    }

    currentQuery = searchLabel;
    visibleCount = PAGE_SIZE;
    focusedEntryId = target ? target.id : null;
    focusedSubHead = null;
    focusedCardWord = null;
    expandedIds.clear();
    if (target) expandedIds.add(target.id);

    if (input) input.value = searchLabel;
    if (clearBtn) clearBtn.classList.toggle("hidden", !searchLabel);
    renderResults();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function wireUiOnce() {
    if (uiWired) return;
    uiWired = true;

    const input = document.getElementById("wolffSearchInput");
    const clearBtn = document.getElementById("wolffClearSearchBtn");
    const guideBtn = document.getElementById("wolffGuideBtn");
    const loadMoreBtn = document.getElementById("wolffLoadMoreBtn");
    const listEl = document.getElementById("wolffResultsList");
    const guideModal = document.getElementById("wolffGuideModal");
    const closeGuideBtn = document.getElementById("closeWolffGuideModal");
    const headerBackBtn = document.getElementById("headerDictBackBtn");

    if (headerBackBtn) {
      headerBackBtn.addEventListener("click", () => {
        if (window.SugboFX) window.SugboFX.click();
        goBackFromRedirect();
      });
    }

    if (input) {
      input.addEventListener("input", () => {
        const val = input.value;
        if (clearBtn) clearBtn.classList.toggle("hidden", !val.trim());
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          currentQuery = val;
          visibleCount = PAGE_SIZE;
          focusedEntryId = null;
          focusedSubHead = null;
          focusedCardWord = null;
          expandedIds.clear();
          // Auto-expand top match if exact headword match!
          if (indexedEntries && val.trim()) {
            const top = searchEntries(val.trim())[0];
            if (top && top.score >= 900) expandedIds.add(top.entry.id);
          }
          renderResults();
        }, 90);
      });
    }

    if (clearBtn) {
      clearBtn.addEventListener("click", () => {
        if (input) {
          input.value = "";
          input.focus();
        }
        clearBtn.classList.add("hidden");
        currentQuery = "";
        visibleCount = PAGE_SIZE;
        focusedEntryId = null;
        focusedSubHead = null;
        focusedCardWord = null;
        expandedIds.clear();
        renderResults();
      });
    }

    if (guideBtn) {
      guideBtn.addEventListener("click", () => {
        if (window.SugboFX) window.SugboFX.click();
        openGuide("affixes");
      });
    }

    if (loadMoreBtn) {
      loadMoreBtn.addEventListener("click", () => {
        visibleCount += PAGE_SIZE;
        renderResults();
      });
    }

    if (listEl) {
      listEl.addEventListener("click", (e) => {
        const jumpBtn = e.target.closest("[data-wolff-jump]");
        if (jumpBtn) {
          e.stopPropagation();
          if (window.SugboFX) window.SugboFX.click();
          jumpToWord(jumpBtn.dataset.wolffJump || "", jumpBtn.dataset.wolffAnchor || "");
          return;
        }
        const copyBtn = e.target.closest("[data-wolff-copy]");
        if (copyBtn) {
          e.stopPropagation();
          const entry = idMap.get(copyBtn.dataset.wolffCopy);
          if (entry && navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(buildPlainTextCopy(entry)).catch(() => {});
            if (typeof window.__sugboShowToast === "function") {
              window.__sugboShowToast(`Copied “${entry.hw}”`);
            }
          }
          return;
        }
        const toggleEl = e.target.closest("[data-wolff-toggle]");
        if (toggleEl) {
          const id = toggleEl.dataset.wolffToggle;
          if (!id) return;
          if (expandedIds.has(id) || focusedEntryId === id) {
            expandedIds.delete(id);
            if (focusedEntryId === id) {
              focusedEntryId = null;
              focusedSubHead = null;
              focusedCardWord = null;
            }
          } else {
            expandedIds.add(id);
          }
          renderResults();
        }
      });
    }

    if (closeGuideBtn) closeGuideBtn.addEventListener("click", closeGuide);
    if (guideModal) {
      guideModal.addEventListener("click", (e) => {
        if (e.target === guideModal) closeGuide();
      });
      guideModal.querySelectorAll("[data-wolff-guide-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
          guideActiveTab = btn.dataset.wolffGuideTab || "affixes";
          renderGuideModal();
        });
      });
    }
  }

  async function renderView() {
    wireUiOnce();
    syncHeaderBackButton();
    const listEl = document.getElementById("wolffResultsList");
    const statusWrap = document.getElementById("wolffStatusWrap");
    const statusEl = document.getElementById("wolffStatusLine");
    if (!indexedEntries) {
      if (statusWrap) statusWrap.classList.remove("hidden");
      if (statusEl) statusEl.textContent = "Loading Wolff Cebuano dictionary (22,160 entries)…";
      if (listEl) {
        listEl.innerHTML = `
          <div class="surface-card bg-white rounded-2xl border-2 border-slate-200 p-8 text-center space-y-2">
            <div class="w-8 h-8 mx-auto rounded-full border-4 border-emerald-200 border-t-emerald-500 animate-spin"></div>
            <p class="word-headword text-sm font-extrabold">Opening Wolff’s Cebuano Dictionary…</p>
            <p class="word-sub text-xs">Indexing 22,160 entries for instant offline search</p>
          </div>
        `;
      }
      try {
        await ensureLoaded();
      } catch (err) {
        if (statusWrap) statusWrap.classList.remove("hidden");
        if (statusEl) statusEl.textContent = "Dictionary failed to load";
        if (listEl) {
          listEl.innerHTML = `
            <div class="surface-card bg-white rounded-2xl border-2 border-rose-200 p-6 text-center space-y-3">
              <p class="word-headword text-sm font-extrabold text-rose-600">Could not load dictionary archive</p>
              <p class="word-sub text-xs">${escapeHtml(err && err.message ? err.message : "Please try again.")}</p>
              <button type="button" id="wolffRetryLoadBtn" class="wolff-card-jump-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold min-h-[38px] transition">
                <span>Try Again</span>
              </button>
            </div>
          `;
          const retryBtn = document.getElementById("wolffRetryLoadBtn");
          if (retryBtn) {
            retryBtn.addEventListener("click", () => {
              loadPromise = null;
              renderView();
            });
          }
        }
        return;
      }
    }
    renderResults();
  }

  // Open the dictionary directly to the exact entry for any of the 5,000 word cards!
  async function openForCardRank(rank, cardWord, navCtx = null) {
    wireUiOnce();
    const originCtx = navCtx || (typeof window.__sugboCaptureNavContext === "function"
      ? window.__sugboCaptureNavContext()
      : null);
    if (originCtx && originCtx.tab === "lexicon") {
      pushLexiconSnapshot(originCtx.openModal || null);
    } else if (originCtx) {
      redirectHistory.push({ kind: "external", navCtx: originCtx });
      if (redirectHistory.length > 40) redirectHistory.shift();
    }

    if (typeof window.__sugboSwitchTab === "function" && (!originCtx || originCtx.tab !== "lexicon")) {
      window.__sugboSwitchTab("lexicon", {
        fromDictRedirect: true,
        preserveSession: Boolean(originCtx && (originCtx.tab === "session" || originCtx.preservedGame)),
      });
    }
    syncHeaderBackButton();
    await renderView();
    if (!dictData || !indexedEntries) return;

    const entryIdx = dictData.cardMap ? dictData.cardMap[rank - 1] : -1;
    let target = entryIdx >= 0 ? dictData.entries[entryIdx] : null;
    if (!target && cardWord) {
      const hits = searchEntries(cardWord);
      if (hits.length) target = hits[0].entry;
    }

    const input = document.getElementById("wolffSearchInput");
    const clearBtn = document.getElementById("wolffClearSearchBtn");

    if (target) {
      let subHead = null;
      if (dictData.cardFocus && rank) {
        const mappedSub = dictData.cardFocus[rank] || dictData.cardFocus[String(rank)] || null;
        if (mappedSub && Array.isArray(target.sec) && target.sec.some((s) => s && s.h === mappedSub)) {
          subHead = mappedSub;
        }
      }
      if (!subHead && cardWord && Array.isArray(target.sec) && target.sec.length > 1) {
        const cardFold = foldWolff(cardWord);
        const rootFold = foldWolff(target.hw);
        if (cardFold && cardFold !== rootFold) {
          const hit = target.sec.find((s) =>
            s &&
            s.h &&
            s.h.split(/,\s*/).some((tok) => foldWolff(tok.replace(/—/g, target.hw)) === cardFold)
          );
          if (hit) subHead = hit.h;
        }
      }

      currentQuery = "";
      if (input) input.value = "";
      if (clearBtn) clearBtn.classList.add("hidden");
      focusedEntryId = target.id;
      focusedSubHead = subHead;
      focusedCardWord = subHead ? (cardWord || null) : null;
      expandedIds.clear();
      expandedIds.add(target.id);
      renderResults();
      const subEl = subHead ? document.getElementById("wolff-focused-subsec") : null;
      if (subEl && typeof subEl.scrollIntoView === "function") {
        subEl.scrollIntoView({ behavior: "smooth", block: "center" });
      } else {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    } else if (cardWord) {
      currentQuery = cardWord;
      if (input) input.value = cardWord;
      if (clearBtn) clearBtn.classList.remove("hidden");
      focusedEntryId = null;
      focusedSubHead = null;
      focusedCardWord = null;
      renderResults();
    }
  }

  function lookupWord(word) {
    if (!indexedEntries) return null;
    const fk = foldWolff(word);
    if (!fk) return null;
    let heads = headAllMap.get(fk) || [];
    let derived = derivedFormMap.get(fk) || null;
    const conjs = conjFormMap.get(fk) || [];
    if (!heads.length && !derived && !conjs.length) {
      const bk = foldOrthoBridge(word);
      if (bk && bk.length >= 3) {
        heads = headBridgeMap.get(bk) || [];
        derived = derivedBridgeMap.get(bk) || null;
      }
    }
    if (!heads.length && !derived && !conjs.length) return null;
    return { heads, derived, conj: conjs[0] || null, conjs };
  }

  function getEntryById(id) {
    return idMap.get(id) || null;
  }

  function getEntryForCardRank(rank) {
    if (!dictData || !Array.isArray(dictData.cardMap) || !rank) return null;
    const idx = dictData.cardMap[rank - 1];
    return idx >= 0 && dictData.entries[idx] ? dictData.entries[idx] : null;
  }

  function getFocusSubHeadForCardRank(rank) {
    if (!dictData || !dictData.cardFocus || !rank) return null;
    return dictData.cardFocus[rank] || dictData.cardFocus[String(rank)] || null;
  }

  function isLoaded() {
    return Boolean(indexedEntries);
  }

  async function openEntryOrSearch(entryId, word, navCtx = null) {
    wireUiOnce();
    if (navCtx && navCtx.tab === "lexicon") {
      const isSameFocused = Boolean(
        !navCtx.openModal &&
        entryId &&
        focusedEntryId === entryId &&
        !currentQuery.trim()
      );
      if (!isSameFocused) {
        pushLexiconSnapshot(navCtx.openModal || null);
      }
    } else if (navCtx) {
      redirectHistory.push({ kind: "external", navCtx });
      if (redirectHistory.length > 40) redirectHistory.shift();
    }
    syncHeaderBackButton();

    if (!indexedEntries) {
      await renderView();
    }
    if (!indexedEntries) return;
    const input = document.getElementById("wolffSearchInput");
    const clearBtn = document.getElementById("wolffClearSearchBtn");
    const target = entryId ? idMap.get(entryId) : (word ? headFoldMap.get(foldWolff(word)) : null);
    if (target) {
      currentQuery = "";
      if (input) input.value = "";
      if (clearBtn) clearBtn.classList.add("hidden");
      focusedEntryId = target.id;
      focusedSubHead = null;
      focusedCardWord = null;
      expandedIds.clear();
      expandedIds.add(target.id);
      renderResults();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else if (word) {
      currentQuery = word;
      if (input) input.value = word;
      if (clearBtn) clearBtn.classList.remove("hidden");
      focusedEntryId = null;
      focusedSubHead = null;
      focusedCardWord = null;
      expandedIds.clear();
      const top = searchEntries(word)[0];
      if (top && top.score >= 900) expandedIds.add(top.entry.id);
      renderResults();
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  window.SugboWolffDict = {
    renderView,
    openForCardRank,
    openEntryOrSearch,
    openGuide,
    goBack: goBackFromRedirect,
    clearRedirectHistory,
    syncHeaderBackButton,
    hasRedirectHistory: () => redirectHistory.length > 0,
    getActiveGuideTab: () => guideActiveTab,
    ensureLoaded,
    isLoaded,
    lookupWord,
    getEntryById,
    getEntryForCardRank,
    getFocusSubHeadForCardRank,
    getConjRole: getConjRoleText,
    foldWolff,
    isEnglishWolffUsageNote,
  };
})();
