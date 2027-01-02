#!/usr/bin/env node
/**
 * Curates ALL legally available Creative Commons / CC0 Cebuano books from SIL Bloom Library
 * (for non-commercial, personal educational use in SugboLingo).
 *
 * - Queries Bloom Library's public Parse catalog for all 5 isoCode:"ceb" language pointers
 *   (Cebuano, Sinugbuanong Binisaya, Binisaya, Bisaya, Cebuano-Agusan).
 * - Strictly enforces legal licensing: ONLY CC0, CC BY, CC BY-SA, CC BY-NC, CC BY-NC-SA,
 *   CC BY-ND, CC BY-NC-ND (zero "ask", zero custom-restricted, zero country/internetLimits,
 *   zero draft / out-of-circulation / template shell books).
 * - Fetches each book's harvested `bloomdigital/index.htm` and `bloomdigital/meta.json`
 *   from SIL's public `s3.amazonaws.com/bloomharvest/` CDN.
 * - Extracts verbatim Cebuano story pages (excluding `.bloom-imageDescription` alt text from
 *   visible story prose, preserving it cleanly as image `alt`), illustrations (both `<img>`
 *   and CSS `background-image`), Cebuano Talking Book audio segments (`.audio-sentence` inside
 *   `lang="ceb"` story boxes only), optional parallel EN/TL context for Wolff contextual
 *   pop-up disambiguation, and full Creative Commons TASL attribution metadata (title,
 *   authors/credits, illustrators, copyright, publisher, license + URL, Bloom Library link).
 * - Writes a compact gzipped archive to `public/bloom-books.bin`.
 */

import fs from "fs";
import zlib from "zlib";

const PARSE_URL = "https://server.bloomlibrary.org/parse/classes/books";
const PARSE_HEADERS = {
  "X-Parse-Application-Id": "R6qNTeumQXjJCMutAJYAwPtip1qBulkFyLefkCE5",
};
const CEB_LANG_IDS = [
  "G9t7cRlOBo", // Cebuano
  "p2kdtdxDrQ", // Sinugbuanong Binisaya
  "cSTKqEoCFX", // Binisaya
  "MoInyfAWMt", // Bisaya
  "VzntXqtRsJ", // Cebuano-Agusan
];

const ALLOWED_LICENSES = {
  "cc0": { code: "CC0 1.0", url: "https://creativecommons.org/publicdomain/zero/1.0/", nd: false },
  "cc-by": { code: "CC BY 4.0", url: "https://creativecommons.org/licenses/by/4.0/", nd: false },
  "cc-by-sa": { code: "CC BY-SA 4.0", url: "https://creativecommons.org/licenses/by-sa/4.0/", nd: false },
  "cc-by-nc": { code: "CC BY-NC 4.0", url: "https://creativecommons.org/licenses/by-nc/4.0/", nd: false },
  "cc-by-nc-sa": { code: "CC BY-NC-SA 4.0", url: "https://creativecommons.org/licenses/by-nc-sa/4.0/", nd: false },
  "cc-by-nd": { code: "CC BY-ND 4.0", url: "https://creativecommons.org/licenses/by-nd/4.0/", nd: true },
  "cc-by-nc-nd": { code: "CC BY-NC-ND 4.0", url: "https://creativecommons.org/licenses/by-nc-nd/4.0/", nd: true },
};

const OUT_BIN_PATH = "public/bloom-books.bin";
const REPORT_PATH = "/tmp/bloom-curate-report.json";

function decodeEntities(str) {
  return String(str || "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)));
}

function cleanText(html) {
  return decodeEntities(
    String(html || "")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/p>\s*<p[^>]*>/gi, "\n")
      .replace(/<[^>]+>/g, "")
  )
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/[ \t\r]+/g, " ")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function extractBgImageUrl(openTag) {
  const m = String(openTag || "").match(
    /background-image\s*:\s*url\(\s*(?:'([^']+)'|"([^"]+)"|&apos;([^&]+)&apos;|&#39;([^&]+)&\#39;|([^)\s]+))\s*\)/i
  );
  if (!m) return "";
  return m[1] || m[2] || m[3] || m[4] || m[5] || "";
}

function getHarvesterBase(baseUrl) {
  if (!baseUrl) return null;
  let s = String(baseUrl);
  if (s.endsWith("%2f") || s.endsWith("%2F")) s = s.slice(0, -3);
  const idx = s.toLowerCase().lastIndexOf("%2f");
  if (idx < 0) return null;
  return (
    s
      .slice(0, idx)
      .replace("BloomLibraryBooks-Sandbox", "bloomharvest-sandbox")
      .replace("BloomLibraryBooks", "bloomharvest") + "/"
  );
}

// Extract nested balanced <div ...>...</div> blocks matching an opening tag predicate
function extractDivBlocks(html, openTagRegex) {
  const results = [];
  let pos = 0;
  const src = String(html || "");
  while (pos < src.length) {
    openTagRegex.lastIndex = pos;
    const m = openTagRegex.exec(src);
    if (!m) break;
    const startIdx = m.index;
    const openTagEnd = startIdx + m[0].length;
    let depth = 1;
    let scan = openTagEnd;
    const tagRe = /<\/?div\b[^>]*>/gi;
    tagRe.lastIndex = scan;
    let tm;
    while ((tm = tagRe.exec(src)) !== null) {
      if (tm[0].startsWith("</")) {
        depth--;
        if (depth === 0) {
          results.push({
            openTag: m[0],
            innerHtml: src.slice(openTagEnd, tm.index),
            fullHtml: src.slice(startIdx, tm.index + tm[0].length),
            start: startIdx,
            end: tm.index + tm[0].length,
          });
          pos = tm.index + tm[0].length;
          break;
        }
      } else if (!tm[0].endsWith("/>")) {
        depth++;
      }
    }
    if (depth !== 0) {
      pos = openTagEnd;
    }
  }
  return results;
}

function getAttr(tag, name) {
  const re = new RegExp(`\\b${name}="([^"]*)"`, "i");
  const m = tag.match(re);
  return m ? decodeEntities(m[1]) : "";
}

function normalizeImageName(rawSrc) {
  let s = decodeEntities(String(rawSrc || "")).trim();
  if (!s) return "";
  s = s.replace(/^['"]|['"]$/g, "").split("?")[0].split("#")[0].trim();
  if (!s || /^data:/i.test(s) || /^https?:\/\//i.test(s)) return "";
  // Skip Bloom internal UI/license icons & placeholder SVGs
  if (
    /^(?:license\.png|placeHolder\.png|placeholder\.png|back-cover|branding|cc-by|sil-logo)/i.test(s) ||
    /(?:^|\/)(?:license\.png|placeHolder\.png|placeholder\.png)$/i.test(s)
  ) {
    return "";
  }
  try {
    s = decodeURIComponent(s);
  } catch (_) {}
  return s;
}

// Check if Cebuano text actually looks like real Cebuano/Visayan text (not pure English/Tagalog/other language)
const CEB_MARKERS = new Set([
  "ang", "sa", "ug", "nga", "ka", "si", "ni", "og", "mga", "kini", "kana", "kanà",
  "siya", "sila", "ako", "ikaw", "kita", "kami", "kamo", "ko", "mo", "ta", "mi",
  "niya", "nila", "nako", "nákò", "nimo", "nímo", "namo", "námò", "nato", "nátò",
  "akong", "ákong", "imong", "ímong", "iyang", "íyang", "ilang", "ílang", "among", "ámong", "atong", "átong",
  "wala", "walà", "dili", "dílì", "kay", "apan", "aron", "kon", "kun", "man", "ba",
  "gyud", "jud", "lang", "ra", "pud", "pod", "sad", "usab", "gihapon", "diay", "mao",
  "naa", "aduna", "adunay", "dunay", "walay", "way", "usa", "duha", "tulo", "upat",
  "unsa", "kinsa", "asa", "ása", "hain", "háin", "ngano", "ngánong", "kanus-a", "giunsa",
  "karon", "ugma", "gahapon", "ganiha", "dinhi", "didto", "diri", "diha",
  "balay", "bata", "bátà", "inahan", "amahan", "nanay", "tatay", "mama", "papa",
  "higala", "higála", "tubig", "túbig", "kaon", "káon", "dako", "dakù", "gamay",
  "maayo", "maáyo", "nindot", "gusto", "ganahan", "daghan", "tanan",
  "adlaw", "gabii", "buntag", "hapon", "buhok", "kamot", "tiil", "mata", "iro", "iring",
  "manok", "isda", "kahoy", "bukid", "dagat", "ulan", "hangin", "eskwelahan", "libro",
  "baki", "sapa", "ambak", "malipayon", "lukso", "naglukso",
]);

const TL_STRICT = new Set([
  "isang", "dahil", "bakit", "paano", "ito", "iyan", "iyon", "naman", "kasi",
  "habang", "upang", "hindi", "tayo", "kayo", "aking", "iyong", "kanyang",
  "kanilang", "aming", "ating", "bahay", "marami", "malaki", "maliit", "maganda",
  "masaya", "mabait", "masarap", "ngunit", "subalit", "sapagkat", "kapag", "tuwing",
  "palengke", "ibinibinta", "ibinebenta",
]);

const EN_STRICT = new Set([
  "the", "and", "is", "are", "was", "were", "have", "has", "had", "this", "that",
  "with", "from", "they", "their", "she", "he", "her", "his", "you", "your",
  "for", "not", "but", "what", "when", "where", "who", "how", "will", "would",
  "can", "could", "said", "one", "two", "three",
]);

function stripD(s) {
  return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function scoreCebuanoText(allCebText) {
  const tokens = stripD(allCebText).match(/[a-z]+(?:-[a-z]+)*/g) || [];
  if (tokens.length === 0) return { tokenCount: 0, cebHits: 0, strongCeb: 0, tlStrict: 0, enStrict: 0, ratio: 0 };
  let cebHits = 0;
  let strongCeb = 0;
  let tlStrict = 0;
  let enStrict = 0;
  const STRONG_ONLY_CEB = new Set([
    "ug", "og", "kini", "kana", "dili", "kay", "apan", "aron", "gyud", "jud",
    "mao", "naa", "aduna", "adunay", "dunay", "walay", "usa", "unsa", "kinsa",
    "asa", "hain", "ngano", "nganong", "karon", "ugma", "gahapon", "dinhi", "didto",
    "balay", "gamay", "dako", "maayo", "nindot", "daghan", "kaayo", "bisan", "gikan", "hangtod",
    "nako", "nimo", "namo", "nato", "akong", "imong", "iyang", "ilang", "among", "atong",
    "niadtong", "kining", "kanang", "siya", "sila", "gisulat", "miingon", "niingon", "ingon",
    "baki", "sapa", "ambak", "malipayon",
  ]);
  for (const t of tokens) {
    if (CEB_MARKERS.has(t) || /^(?:nag|mag|gi|ni|mi|mo|mu|naka|maka|pag|ka|hi|pa)[a-z]{3,}/.test(t)) {
      cebHits++;
    }
    if (STRONG_ONLY_CEB.has(t)) strongCeb++;
    if (TL_STRICT.has(t)) tlStrict++;
    if (EN_STRICT.has(t)) enStrict++;
  }
  return {
    tokenCount: tokens.length,
    cebHits,
    strongCeb,
    tlStrict,
    enStrict,
    ratio: cebHits / tokens.length,
  };
}

function parseBloomHtml(htm, bookMeta) {
  const dataDivBlocks = extractDivBlocks(htm, /<div\b[^>]*\bid="bloomDataDiv"[^>]*>/gi);
  const dataFields = {};
  if (dataDivBlocks[0]) {
    const inner = dataDivBlocks[0].innerHtml;
    const items = extractDivBlocks(inner, /<div\b[^>]*\bdata-book="[^"]+"[^>]*>/gi);
    for (const it of items) {
      const key = getAttr(it.openTag, "data-book");
      const lang = getAttr(it.openTag, "lang") || "*";
      const val = cleanText(it.innerHtml);
      if (!val) continue;
      if (!dataFields[key]) dataFields[key] = {};
      if (!dataFields[key][lang]) dataFields[key][lang] = val;
    }
  }

  const pageBlocks = extractDivBlocks(htm, /<div\b[^>]*\bclass="[^"]*\bbloom-page\b[^"]*"[^>]*>/gi);
  const pages = [];
  const imageCredits = new Set();
  let coverImage = normalizeImageName(dataFields.coverImage?.["*"] || "");
  let cebAudioCount = 0;
  let totalImages = 0;

  for (const pb of pageBlocks) {
    const cls = getAttr(pb.openTag, "class");
    const isFront = /\b(?:bloom-frontMatter|frontCover|outsideFrontCover|insideFrontCover|titlePage)\b/i.test(cls);
    const isBack = /\b(?:bloom-backMatter|backCover|outsideBackCover|insideBackCover|credits)\b/i.test(cls);
    const isActivity = /\b(?:bloom-interactive-page|simple-comprehension-quiz|quiz)\b/i.test(cls);
    if (isFront || isBack || isActivity) {
      // Grab cover image if not already set
      if (isFront && !coverImage) {
        const imgC = extractDivBlocks(
          pb.innerHtml,
          /<div\b[^>]*\bclass="[^"]*\b(?:bloom-imageContainer|bloom-canvas)\b[^"]*"[^>]*>/gi
        );
        for (const ic of imgC) {
          const bgRaw = extractBgImageUrl(ic.openTag);
          const tagM = ic.innerHtml.match(/<img\b[^>]*\bsrc="([^"]+)"/i);
          const cand = normalizeImageName((tagM && tagM[1]) || bgRaw || "");
          if (cand) {
            coverImage = cand;
            break;
          }
        }
      }
      continue;
    }

    // Extract images + alt descriptions + image-level copyright/creator credits
    // Supports BOTH Bloom <=5 (.bloom-imageContainer) AND Bloom 6 (.bloom-canvas)
    const pageImages = [];
    const imgContainers = extractDivBlocks(
      pb.innerHtml,
      /<div\b[^>]*\bclass="[^"]*\b(?:bloom-imageContainer|bloom-canvas)\b[^"]*"[^>]*>/gi
    );
    for (const ic of imgContainers) {
      const bgRaw = extractBgImageUrl(ic.openTag);
      const tagM = ic.innerHtml.match(/<img\b[^>]*\bsrc="([^"]+)"/i);
      const fname = normalizeImageName((tagM && tagM[1]) || bgRaw || "");
      const icCopy = getAttr(ic.openTag, "data-copyright") || (tagM ? getAttr(tagM[0], "data-copyright") : "");
      const icCreator = getAttr(ic.openTag, "data-creator") || (tagM ? getAttr(tagM[0], "data-creator") : "");
      const icLic = getAttr(ic.openTag, "data-license") || (tagM ? getAttr(tagM[0], "data-license") : "");
      if (icCopy || icCreator) {
        const piece = [icCreator, icCopy, icLic ? `(${icLic.toUpperCase()})` : ""].filter(Boolean).join(" — ");
        if (piece) imageCredits.add(piece);
      }

      // Extract optional image description for alt text (NOT shown as story prose!)
      let alt = "";
      const descGroups = extractDivBlocks(ic.innerHtml, /<div\b[^>]*\bclass="[^"]*\bbloom-imageDescription\b[^"]*"[^>]*>/gi);
      if (descGroups[0]) {
        const cebAlt = extractDivBlocks(descGroups[0].innerHtml, /<div\b[^>]*\bclass="[^"]*\bbloom-editable\b[^"]*"[^>]*\blang="ceb"[^>]*>/gi)[0];
        const enAlt = extractDivBlocks(descGroups[0].innerHtml, /<div\b[^>]*\bclass="[^"]*\bbloom-editable\b[^"]*"[^>]*\blang="en"[^>]*>/gi)[0];
        alt = cleanText((enAlt && enAlt.innerHtml) || (cebAlt && cebAlt.innerHtml) || "");
      }

      if (fname && !pageImages.some((x) => x.f === fname)) {
        pageImages.push(alt ? { f: fname, a: alt } : { f: fname });
        totalImages++;
      }
    }

    // Remove .bloom-imageDescription blocks BEFORE reading story translation groups!
    let storyHtml = pb.innerHtml;
    const descAll = extractDivBlocks(storyHtml, /<div\b[^>]*\bclass="[^"]*\bbloom-imageDescription\b[^"]*"[^>]*>/gi);
    for (let k = descAll.length - 1; k >= 0; k--) {
      storyHtml = storyHtml.slice(0, descAll[k].start) + storyHtml.slice(descAll[k].end);
    }

    // Extract story translationGroups
    const tGroups = extractDivBlocks(storyHtml, /<div\b[^>]*\bclass="[^"]*\bbloom-translationGroup\b[^"]*"[^>]*>/gi);
    const cebSegments = [];
    const enSegments = [];
    const enParts = [];
    const tlParts = [];

    const extractSegmentsFromEditable = (ed, targetArr, countAudio) => {
      const wholeAudioId = /\baudio-sentence\b/i.test(ed.openTag) ? getAttr(ed.openTag, "id") : "";
      const spanMatches = [
        ...ed.innerHtml.matchAll(
          /<span\b([^>]*\bclass="[^"]*\baudio-sentence\b[^"]*"[^>]*)>([\s\S]*?)<\/span>/gi
        ),
      ];
      if (spanMatches.length > 0) {
        let lastIdx = 0;
        for (const sm of spanMatches) {
          const before = cleanText(ed.innerHtml.slice(lastIdx, sm.index));
          if (before) targetArr.push({ t: before });
          const segText = cleanText(sm[2]);
          const audId = getAttr(`<span ${sm[1]}>`, "id");
          if (segText) {
            if (audId) {
              targetArr.push({ t: segText, a: audId });
              if (countAudio) cebAudioCount++;
            } else {
              targetArr.push({ t: segText });
            }
          }
          lastIdx = sm.index + sm[0].length;
        }
        const after = cleanText(ed.innerHtml.slice(lastIdx));
        if (after) targetArr.push({ t: after });
      } else {
        const txt = cleanText(ed.innerHtml);
        if (txt) {
          if (wholeAudioId) {
            targetArr.push({ t: txt, a: wholeAudioId });
            if (countAudio) cebAudioCount++;
          } else {
            targetArr.push({ t: txt });
          }
        }
      }
    };

    for (const tg of tGroups) {
      if (/\bbox-header-off\b/i.test(tg.openTag)) continue;
      const editables = extractDivBlocks(tg.innerHtml, /<div\b[^>]*\bclass="[^"]*\bbloom-editable\b[^"]*"[^>]*>/gi);
      for (const ed of editables) {
        const lang = getAttr(ed.openTag, "lang").toLowerCase();
        if (!lang || lang === "z" || lang === "*") continue;

        if (lang === "ceb" || lang.startsWith("ceb-")) {
          extractSegmentsFromEditable(ed, cebSegments, true);
        } else if (lang === "en" || lang.startsWith("en-")) {
          extractSegmentsFromEditable(ed, enSegments, false);
          const txt = cleanText(ed.innerHtml);
          if (txt) enParts.push(txt);
        } else if (lang === "tl" || lang === "fil" || lang.startsWith("tl-") || lang.startsWith("fil-")) {
          const txt = cleanText(ed.innerHtml);
          if (txt) tlParts.push(txt);
        }
      }
    }

    if (cebSegments.length > 0 || pageImages.length > 0 || enSegments.length > 0) {
      const pageObj = {};
      if (cebSegments.length > 0) pageObj.s = cebSegments;
      if (pageImages.length > 0) pageObj.i = pageImages;
      if (enParts.length > 0) pageObj.en = enParts.join(" ");
      if (tlParts.length > 0) pageObj.tl = tlParts.join(" ");
      if (!cebSegments.length && enSegments.length > 0) pageObj._enFallback = enSegments;
      pages.push(pageObj);
    }
  }

  // Rescue books where the Cebuano author accidentally typed Cebuano story text into `lang="en"` boxes!
  let textPages = pages.filter((p) => p.s && p.s.length > 0);
  if (textPages.length === 0) {
    const enAllText = pages.flatMap((p) => (p._enFallback || []).map((x) => x.t)).join(" ");
    const enScore = scoreCebuanoText(enAllText);
    if (enScore.tokenCount >= 6 && enScore.strongCeb >= 2 && enScore.enStrict < enScore.strongCeb) {
      for (const p of pages) {
        if (p._enFallback && p._enFallback.length > 0) {
          p.s = p._enFallback;
          if (p.s.some((seg) => seg.a)) cebAudioCount += p.s.filter((seg) => seg.a).length;
          delete p.en; // It was actually Cebuano, not English!
        }
      }
      textPages = pages.filter((p) => p.s && p.s.length > 0);
    }
  }

  // Clean temporary fallback property and drop empty non-illustrated pages
  const cleanPages = [];
  for (const p of pages) {
    delete p._enFallback;
    if ((p.s && p.s.length > 0) || (p.i && p.i.length > 0)) {
      cleanPages.push(p);
    }
  }

  const allCebText = textPages.map((p) => p.s.map((x) => x.t).join(" ")).join(" ");

  return {
    pages: cleanPages,
    textPageCount: textPages.length,
    allCebText,
    coverImage,
    cebAudioCount,
    totalImages,
    dataFields,
    imageCredits: [...imageCredits],
  };
}

function pickTitle(book, meta, dataFields) {
  // Prefer the Cebuano title from bloomDataDiv / allTitles
  if (dataFields.bookTitle?.ceb) return dataFields.bookTitle.ceb;
  try {
    const parsed = JSON.parse(book.allTitles || meta?.allTitles || "{}");
    if (parsed.ceb) return cleanText(parsed.ceb);
  } catch (_) {}
  return cleanText(book.title || meta?.title || "");
}

function pickEnglishTitle(book, meta, dataFields) {
  if (dataFields.bookTitle?.en) return dataFields.bookTitle.en;
  try {
    const parsed = JSON.parse(book.allTitles || meta?.allTitles || "{}");
    if (parsed.en) return cleanText(parsed.en);
  } catch (_) {}
  if (book.originalTitle && book.originalTitle !== book.title) return cleanText(book.originalTitle);
  return "";
}

function pickLevel(book, dataFields) {
  const tags = Array.isArray(book.tags) ? book.tags : [];
  for (const t of tags) {
    const m = String(t).match(/^(?:computedLevel|level):(\d+)/i);
    if (m) return Math.max(1, Math.min(4, Number(m[1])));
  }
  const lv = Number(dataFields.levelOrStageNumber?.["*"] || 0);
  if (lv >= 1 && lv <= 4) return lv;
  return 0; // ungraded -> we'll estimate cleanly from average words/page
}

function estimateReadingLevel(pages) {
  const textPages = pages.filter((p) => p.s && p.s.length);
  if (!textPages.length) return 1;
  let totalWords = 0;
  for (const p of textPages) {
    const txt = p.s.map((x) => x.t).join(" ");
    totalWords += (txt.match(/\S+/g) || []).length;
  }
  const avgPerPage = totalWords / textPages.length;
  if (avgPerPage <= 10) return 1;
  if (avgPerPage <= 25) return 2;
  if (avgPerPage <= 55) return 3;
  return 4;
}

function pickTopics(book, dataFields) {
  const set = new Set();
  for (const t of book.tags || []) {
    const m = String(t).match(/^topic:(.+)$/i);
    if (m && m[1].trim() && !/^notopic$/i.test(m[1].trim())) set.add(m[1].trim());
  }
  if (!set.size && dataFields.topic?.en && !/^notopic$/i.test(dataFields.topic.en.trim())) {
    set.add(dataFields.topic.en.trim());
  }
  return [...set];
}

function buildCitation(book, meta, dataFields, imageCredits) {
  const licKey = String(book.license || meta?.license || "").toLowerCase().trim();
  const licInfo = ALLOWED_LICENSES[licKey];
  const rawLicUrl = dataFields.licenseUrl?.["*"] || "";
  const licUrl =
    /^https?:\/\/creativecommons\.org\//i.test(rawLicUrl)
      ? rawLicUrl.replace(/^http:\/\//i, "https://")
      : licInfo.url;

  const copyright = cleanText(book.copyright || meta?.copyright || dataFields.copyright?.["*"] || "");
  const creditsCandidates = [
    book.credits,
    meta?.credits,
    dataFields.originalContributions?.ceb,
    dataFields.originalContributions?.en,
    dataFields.smallCoverCredits?.ceb,
    dataFields.smallCoverCredits?.en,
    dataFields.versionAcknowledgments?.ceb,
    dataFields.versionAcknowledgments?.en,
  ]
    .map((x) => cleanText(x || ""))
    .filter(Boolean);

  // Deduplicate credit strings cleanly
  const uniqueCredits = [];
  for (const c of creditsCandidates) {
    const low = c.toLowerCase();
    if (!uniqueCredits.some((u) => u.toLowerCase().includes(low) || low.includes(u.toLowerCase()))) {
      uniqueCredits.push(c);
    } else {
      // Replace shorter substring with fuller credit line
      const idx = uniqueCredits.findIndex((u) => low.includes(u.toLowerCase()) && c.length > u.length);
      if (idx >= 0) uniqueCredits[idx] = c;
    }
  }

  const funding = cleanText(dataFields.funding?.en || dataFields.funding?.ceb || "");
  const publisher = cleanText(book.publisher || book.originalPublisher || meta?.publisher || "");
  const licenseNotes = cleanText(book.licenseNotes || meta?.licenseNotes || "");

  return {
    lic: licKey,
    licCode: licInfo.code,
    licUrl,
    nd: licInfo.nd,
    copy: copyright,
    cred: uniqueCredits.join(" · "),
    pub: publisher,
    fund: funding,
    notes: licenseNotes,
    imgCred: imageCredits.slice(0, 6),
    src: `https://bloomlibrary.org/book/${book.objectId}`,
  };
}

async function fetchWithRetry(url, retries = 2) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
      if (res.ok) return res;
      if (res.status === 404 || res.status === 403) return res;
    } catch (_) {}
    await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
  }
  return null;
}

async function main() {
  console.log("1. Fetching all Cebuano (isoCode=ceb) books from Bloom Library catalog...");
  const rawMap = new Map();
  for (const lid of CEB_LANG_IDS) {
    let skip = 0;
    while (true) {
      const where = {
        langPointers: { __type: "Pointer", className: "language", objectId: lid },
        inCirculation: { $ne: false },
        draft: { $ne: true },
      };
      const keys =
        "objectId,title,allTitles,originalTitle,license,licenseNotes,copyright,credits,summary,tags,features,pageCount,baseUrl,harvestState,inCirculation,draft,rebrand,internetLimits,bookInstanceId,publisher,originalPublisher,brandingProjectName,show,langPointers,suitableForMakingShells";
      const url = `${PARSE_URL}?limit=200&skip=${skip}&include=langPointers&keys=${keys}&where=${encodeURIComponent(JSON.stringify(where))}`;
      const res = await fetch(url, { headers: PARSE_HEADERS });
      const data = await res.json();
      const rows = data.results || [];
      for (const r of rows) rawMap.set(r.objectId, r);
      if (rows.length < 200) break;
      skip += 200;
    }
  }

  const allRaw = [...rawMap.values()];
  console.log(`   Found ${allRaw.length} unique catalog entries.`);

  const excluded = [];
  const candidates = [];

  for (const b of allRaw) {
    const lic = String(b.license || "").toLowerCase().trim();
    if (!ALLOWED_LICENSES[lic]) {
      excluded.push({ id: b.objectId, title: b.title, reason: `disallowed_license:${lic || "none"}` });
      continue;
    }
    if (b.harvestState !== "Done") {
      excluded.push({ id: b.objectId, title: b.title, reason: `harvest_not_done:${b.harvestState}` });
      continue;
    }
    if (b.internetLimits && Object.keys(b.internetLimits).length > 0) {
      excluded.push({ id: b.objectId, title: b.title, reason: "internet_limits" });
      continue;
    }
    if (b.suitableForMakingShells) {
      excluded.push({ id: b.objectId, title: b.title, reason: "template_shell" });
      continue;
    }
    if (b.show && b.show.readOnline && b.show.readOnline.harvester === false) {
      excluded.push({ id: b.objectId, title: b.title, reason: "readOnline_hidden" });
      continue;
    }
    const hb = getHarvesterBase(b.baseUrl);
    if (!hb) {
      excluded.push({ id: b.objectId, title: b.title, reason: "no_harvester_url" });
      continue;
    }
    candidates.push({ book: b, hb });
  }

  console.log(`2. Processing ${candidates.length} eligible CC/CC0 harvested books (concurrency=16)...`);
  const curated = [];
  const seenContentHashes = new Set();
  let processed = 0;

  const CONCURRENCY = 16;
  let cursor = 0;

  async function worker() {
    while (cursor < candidates.length) {
      const idx = cursor++;
      const { book, hb } = candidates[idx];
      try {
        const [htmRes, metaRes] = await Promise.all([
          fetchWithRetry(hb + "bloomdigital%2findex.htm"),
          fetchWithRetry(hb + "bloomdigital%2fmeta.json"),
        ]);
        if (!htmRes || !htmRes.ok) {
          excluded.push({ id: book.objectId, title: book.title, reason: `htm_http_${htmRes?.status || "err"}` });
          continue;
        }
        const htm = await htmRes.text();
        let meta = null;
        if (metaRes && metaRes.ok) {
          try {
            meta = await metaRes.json();
          } catch (_) {}
        }

        // Verify meta.json license hasn't downgraded to restricted
        const metaLic = String(meta?.license || book.license || "").toLowerCase().trim();
        if (!ALLOWED_LICENSES[metaLic]) {
          excluded.push({ id: book.objectId, title: book.title, reason: `meta_disallowed_license:${metaLic}` });
          continue;
        }

        const parsed = parseBloomHtml(htm, meta);
        if (parsed.textPageCount === 0) {
          excluded.push({ id: book.objectId, title: book.title, reason: "no_ceb_story_pages" });
          continue;
        }

        const cebStats = scoreCebuanoText(parsed.allCebText);
        if (cebStats.tokenCount < 6) {
          excluded.push({ id: book.objectId, title: book.title, reason: `too_short:${cebStats.tokenCount}_words` });
          continue;
        }
        // Reject books where `lang="ceb"` actually contains Tagalog-only, English-only, or non-Cebuano text
        if (
          (cebStats.tlStrict >= 3 && cebStats.strongCeb === 0) ||
          (cebStats.enStrict >= 4 && cebStats.enStrict > cebStats.strongCeb) ||
          (cebStats.strongCeb === 0 && cebStats.ratio < 0.25)
        ) {
          excluded.push({
            id: book.objectId,
            title: book.title,
            reason: `not_cebuano_text:tokens=${cebStats.tokenCount},ceb=${cebStats.strongCeb},tl=${cebStats.tlStrict},en=${cebStats.enStrict},ratio=${cebStats.ratio.toFixed(2)}`,
            sample: parsed.allCebText.slice(0, 120),
          });
          continue;
        }

        const title = pickTitle(book, meta, parsed.dataFields);
        const enTitle = pickEnglishTitle(book, meta, parsed.dataFields);
        const contentKey = stripD(`${title}|${parsed.allCebText.slice(0, 180)}`);

        // Verify talking book audio actually exists on S3 for at least the first audio segment!
        let hasAudio = parsed.cebAudioCount > 0;
        if (hasAudio) {
          const firstAudioSeg = parsed.pages.flatMap((p) => p.s || []).find((seg) => seg.a);
          if (firstAudioSeg) {
            const aRes = await fetchWithRetry(hb + "bloomdigital%2faudio%2f" + encodeURIComponent(firstAudioSeg.a + ".mp3"), 1);
            if (!aRes || !aRes.ok) {
              // Strip dead audio IDs so UI never shows broken play buttons
              for (const p of parsed.pages) {
                for (const seg of p.s || []) delete seg.a;
              }
              hasAudio = false;
            }
          }
        }

        const level = pickLevel(book, parsed.dataFields) || estimateReadingLevel(parsed.pages);
        const topics = pickTopics(book, parsed.dataFields);
        const citation = buildCitation(book, meta, parsed.dataFields, parsed.imageCredits);
        const hbRel = hb.replace(/^https:\/\/s3\.amazonaws\.com\/bloomharvest\//, "");

        curated.push({
          _ck: contentKey,
          id: book.objectId,
          t: title,
          en: enTitle && enTitle.toLowerCase() !== title.toLowerCase() ? enTitle : "",
          lv: level,
          tp: topics,
          sm: cleanText(book.summary || meta?.summary || ""),
          hb: hbRel,
          cv: parsed.coverImage || "",
          au: hasAudio ? 1 : 0,
          im: parsed.totalImages,
          wc: cebStats.tokenCount,
          pg: parsed.pages,
          ct: citation,
        });
      } catch (err) {
        excluded.push({ id: book.objectId, title: book.title, reason: `exception:${err.message}` });
      } finally {
        processed++;
        if (processed % 50 === 0 || processed === candidates.length) {
          console.log(`   Processed ${processed}/${candidates.length} (fetched=${curated.length}, excluded=${excluded.length})`);
        }
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

  // Deterministic deduplication: always keep the richest version (audio > parallel EN > more images > more pages > id)
  const richnessScore = (b) =>
    (b.au ? 10000 : 0) +
    (b.pg.some((p) => p.en) ? 2000 : 0) +
    (b.im * 10) +
    b.pg.length;
  const bestByKey = new Map();
  for (const b of curated) {
    const prev = bestByKey.get(b._ck);
    if (!prev) {
      bestByKey.set(b._ck, b);
    } else if (richnessScore(b) > richnessScore(prev) || (richnessScore(b) === richnessScore(prev) && b.id < prev.id)) {
      excluded.push({ id: prev.id, title: prev.t, reason: "duplicate_content" });
      bestByKey.set(b._ck, b);
    } else {
      excluded.push({ id: b.id, title: b.t, reason: "duplicate_content" });
    }
  }
  const deduped = [...bestByKey.values()].map(({ _ck, ...rest }) => rest);

  // Sort curated books cleanly: Level 1 -> 4, Talking Books & illustrated stories prioritized, then alphabetical
  deduped.sort((a, b) => {
    if (a.lv !== b.lv) return a.lv - b.lv;
    if (a.au !== b.au) return b.au - a.au;
    if ((b.im > 0 ? 1 : 0) !== (a.im > 0 ? 1 : 0)) return (b.im > 0 ? 1 : 0) - (a.im > 0 ? 1 : 0);
    return a.t.localeCompare(b.t, "en");
  });

  const payload = {
    v: 1,
    generatedAt: new Date().toISOString(),
    cdnBase: "https://s3.amazonaws.com/bloomharvest/",
    books: deduped,
  };

  const jsonStr = JSON.stringify(payload);
  const gz = zlib.gzipSync(Buffer.from(jsonStr, "utf8"), { level: 9 });
  fs.writeFileSync(OUT_BIN_PATH, gz);

  const byLevel = { 1: 0, 2: 0, 3: 0, 4: 0 };
  const byLic = {};
  let withAudio = 0, withImg = 0, withEnCtx = 0, totalPages = 0, totalWords = 0;
  for (const b of deduped) {
    byLevel[b.lv] = (byLevel[b.lv] || 0) + 1;
    byLic[b.ct.licCode] = (byLic[b.ct.licCode] || 0) + 1;
    if (b.au) withAudio++;
    if (b.im > 0) withImg++;
    if (b.pg.some((p) => p.en)) withEnCtx++;
    totalPages += b.pg.length;
    totalWords += b.wc;
  }

  const excludedReasons = {};
  for (const ex of excluded) {
    const k = ex.reason.split(":")[0];
    excludedReasons[k] = (excludedReasons[k] || 0) + 1;
  }

  const summary = {
    totalCatalogFound: allRaw.length,
    curatedBooks: deduped.length,
    excludedBooks: excluded.length,
    excludedReasons,
    byLevel,
    byLicense: byLic,
    withAudio,
    withIllustrations: withImg,
    withParallelEnContext: withEnCtx,
    totalPages,
    totalWords,
    rawJsonBytes: jsonStr.length,
    gzipBytes: gz.length,
  };

  fs.writeFileSync(REPORT_PATH, JSON.stringify({ summary, excluded }, null, 2));
  console.log("\n✅ Bloom Library Cebuano curation complete:");
  console.log(summary);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
