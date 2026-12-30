#!/usr/bin/env node
/**
 * Parses John U. Wolff's "A Dictionary of Cebuano Visayan" (1972) HTML edition
 * (GITenberg #40074) into:
 *   1. scripts/data/wolff-parsed.json         — full structured dictionary entries
 *   2. scripts/data/wolff-wordforms.json      — every Cebuano word form & frequency observed in Wolff
 *   3. scripts/data/vocab-wolff-audit.json    — mapping of all 5,000 SugboLingo cards -> Wolff entry IDs + list of missing words
 */
import fs from 'fs';
import zlib from 'zlib';

const HTML_PATH = 'scripts/data/wolff-40074.htm';
const INDEX_PATH = 'public/index.html';

const NAMED_ENTITIES = {
  aacute: 'á', Aacute: 'Á', agrave: 'à', Agrave: 'À', acirc: 'â', Acirc: 'Â',
  iacute: 'í', Iacute: 'Í', igrave: 'ì', Igrave: 'Ì', icirc: 'î', Icirc: 'Î',
  uacute: 'ú', Uacute: 'Ú', ugrave: 'ù', Ugrave: 'Ù', ucirc: 'û', Ucirc: 'Û',
  eacute: 'é', Eacute: 'É', egrave: 'è', Egrave: 'È', ecirc: 'ê', Ecirc: 'Ê',
  oacute: 'ó', Oacute: 'Ó', ograve: 'ò', Ograve: 'Ò', ocirc: 'ô', Ocirc: 'Ô',
  ntilde: 'ñ', Ntilde: 'Ñ', ccedil: 'ç', Ccedil: 'Ç',
  mdash: '—', ndash: '–', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“',
  dagger: '†', rarr: '→', larr: '←', Prime: '″', prime: '′',
  amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', hellip: '…',
  frac12: '½', frac14: '¼', frac34: '¾', deg: '°', times: '×',
  middot: '·', bull: '•', sect: '§', copy: '©', reg: '®', trade: '™',
};

const SUB_MAP = { 0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄', 5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉' };

function decodeEntities(str) {
  if (!str) return '';
  return str
    .replace(/&([a-zA-Z0-9]+);/g, (m, name) => (name in NAMED_ENTITIES ? NAMED_ENTITIES[name] : m))
    .replace(/&#(\d+);/g, (_, n) => {
      const code = Number(n);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .normalize('NFC');
}

function toSubscript(s) {
  return s.replace(/[0-9]/g, (d) => SUB_MAP[d] || d);
}

function stripTags(html) {
  return decodeEntities(
    html
      .replace(/<sub>([\s\S]*?)<\/sub>/gi, (_, t) => toSubscript(t.replace(/<[^>]+>/g, '').trim()))
      .replace(/<[^>]+>/g, '')
      .replace(/\s+/g, ' ')
      .trim()
  );
}

function cleanParagraph(p) {
  return p
    .replace(/\r?\n/g, ' ')
    .replace(/([a-zA-Z0-9-]+)=\s+"/g, '$1="')
    .replace(/<span class="pagenum"[^>]*>[\s\S]*?<\/span>/gi, ' ')
    .replace(/<span class="corr"[^>]*>([\s\S]*?)<\/span>/gi, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function foldWolff(str) {
  return (str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/o/g, 'u')
    .replace(/e/g, 'i')
    .replace(/[₀₁₂₃₄₅₆₇₈₉†*]/g, '')
    .replace(/[’'`]/g, '')
    .trim();
}

const POS_RE = /^(?:v|n|a|adj\.?|adv\.?|conj\.?|prep\.?|pron\.?|interj\.?|part\.?|particle|num\.?|det\.?|voc\.?|nom\.?|gen\.?|dat\.?|n\d+|v\d+|a\d+|pl\.?)$/i;
const SKIP_EXAMPLE_RE = /^(?:see|see also|cf\.?|fig\.?|lit\.?|esp\.?|pl\.?|sg\.?|var\.?|abbr\.?|n\d*\.?|v\d*\.?|a\d*\.?)$/i;

const LETTERS = [
  { id: 'letter.a', letter: 'A' },
  { id: 'letter.b', letter: 'B' },
  { id: 'letter.d', letter: 'D' },
  { id: 'letter.g', letter: 'G' },
  { id: 'letter.h', letter: 'H' },
  { id: 'letter.i', letter: 'I' },
  { id: 'k', letter: 'K' },
  { id: 'letter.l', letter: 'L' },
  { id: 'letter.m', letter: 'M' },
  { id: 'letter.n', letter: 'N' },
  { id: 'letter.p', letter: 'P' },
  { id: 'letter.r', letter: 'R' },
  { id: 'letter.s', letter: 'S' },
  { id: 'letter.t', letter: 'T' },
  { id: 'letter.u', letter: 'U' },
  { id: 'letter.w', letter: 'W' },
  { id: 'letter.y', letter: 'Y' },
  { id: 'addenda', letter: 'Addenda', isAddenda: true },
];

function extractCrossRefs(html) {
  const out = [];
  const seen = new Set();
  const re = /<span[^>]*class="sc"[^>]*>([\s\S]*?)<\/span>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    const inner = m[1];
    const hrefM = inner.match(/href="#([^"]+)"/i);
    const label = stripTags(inner).replace(/[.,;:]+$/, '').trim();
    const key = label.toLowerCase();
    if (label && !seen.has(key)) {
      seen.add(key);
      out.push({ l: label, a: hrefM ? hrefM[1] : undefined });
    }
  }
  return out;
}

const META_LABEL_RE = /^(?:short forms?|preceding verbs?|following\b|used\b|plural|singular|passive|active|causative|imperative|see\b|cf\.|lit\.|fig\.|esp\.)[^.]*:$/i;

function parseSense(html) {
  const xrefs = extractCrossRefs(html);
  const itypes = [];
  const rmRe = /<span[^>]*class="rm"[^>]*>([\s\S]*?)<\/span>/gi;
  let m;
  while ((m = rmRe.exec(html)) !== null) {
    const v = stripTags(m[1]);
    if (v && !itypes.includes(v)) itypes.push(v);
  }
  const itype = itypes.join(' ');
  const examples = [];
  const exRe = /<i\s+[^>]*lang="ceb"[^>]*>([\s\S]*?)<\/i>\s*([\s\S]*?)(?=<i\s+[^>]*lang="ceb"[^>]*>|$)/gi;
  let firstExIdx = -1;
  while ((m = exRe.exec(html)) !== null) {
    const ceb = stripTags(m[1]);
    const before = html.slice(Math.max(0, m.index - 28), m.index).replace(/<[^>]+>/g, '');
    const isInlineCite =
      /(?:from|for|into a|as|called|like|see|or|of|the|a|an|under)\s*$/i.test(before) ||
      /\(\s*from\s*$/i.test(before);
    if (
      !(
        ceb.length >= 6 &&
        /[\s,?!.]/.test(ceb) &&
        !SKIP_EXAMPLE_RE.test(ceb) &&
        !META_LABEL_RE.test(ceb) &&
        !isInlineCite
      )
    ) {
      continue;
    }
    if (firstExIdx === -1) firstExIdx = m.index;
    const en = stripTags(m[2]).replace(/^[,;:\s]+/, '').replace(/\s+/g, ' ').trim();
    examples.push({ c: ceb, e: en });
  }
  const textHtml = (firstExIdx === -1 ? html : html.slice(0, firstExIdx))
    .replace(/<span[^>]*class="rm"[^>]*>[\s\S]*?<\/span>/gi, ' ');
  const text = stripTags(textHtml).replace(/\s+([,.;:!?])/g, '$1').replace(/\s+/g, ' ').trim();
  return { n: '', t: text, i: itype || undefined, ex: examples.length ? examples : undefined, xr: xrefs.length ? xrefs : undefined };
}

function parsePosGroups(html) {
  const posHits = [];
  const posRe = /<i(?:\s+)?>([\s\S]*?)<\/i>/gi;
  let m;
  while ((m = posRe.exec(html)) !== null) {
    const val = stripTags(m[1]).trim();
    if (POS_RE.test(val)) {
      posHits.push({ pos: val, start: m.index, end: m.index + m[0].length });
    }
  }
  const chunks = [];
  if (posHits.length === 0) {
    chunks.push({ pos: '', html });
  } else {
    if (posHits[0].start > 0) {
      const pre = html.slice(0, posHits[0].start).trim();
      if (stripTags(pre).length > 1) chunks.push({ pos: '', html: pre });
    }
    for (let i = 0; i < posHits.length; i++) {
      const end = i + 1 < posHits.length ? posHits[i + 1].start : html.length;
      chunks.push({ pos: posHits[i].pos, html: html.slice(posHits[i].end, end) });
    }
  }

  const groups = [];
  for (const ch of chunks) {
    const numHits = [];
    const numRe = /<b(?:\s+)?>(\d+[a-z]?)<\/b>/gi;
    while ((m = numRe.exec(ch.html)) !== null) {
      numHits.push({ num: m[1], start: m.index, end: m.index + m[0].length });
    }
    const senses = [];
    let groupItype = '';
    if (numHits.length === 0) {
      const s = parseSense(ch.html);
      if (s.t || s.ex) {
        if (s.i) {
          groupItype = s.i;
          delete s.i;
        }
        senses.push(s);
      }
    } else {
      const lead = ch.html.slice(0, numHits[0].start);
      const rmM = lead.match(/<span[^>]*class="rm"[^>]*>([\s\S]*?)<\/span>/i);
      if (rmM) groupItype = stripTags(rmM[1]);
      const leadTxt = stripTags(lead.replace(/<span[^>]*class="rm"[^>]*>[\s\S]*?<\/span>/gi, ' '));
      if (leadTxt.length > 2) {
        const xr = extractCrossRefs(lead);
        senses.push({ n: '', t: leadTxt, xr: xr.length ? xr : undefined });
      }
      for (let i = 0; i < numHits.length; i++) {
        const end = i + 1 < numHits.length ? numHits[i + 1].start : ch.html.length;
        const s = parseSense(ch.html.slice(numHits[i].end, end));
        if (s.t || s.ex) {
          s.n = numHits[i].num;
          senses.push(s);
        }
      }
    }
    if (senses.length > 0) {
      groups.push({ p: ch.pos || undefined, i: groupItype || undefined, s: senses });
    }
  }
  return groups;
}

function normPosTag(pos) {
  const t = (pos || '').toLowerCase().replace(/[.\d]+$/g, '').trim();
  if (t === 'v') return 'v';
  if (t === 'n') return 'n';
  if (t === 'a' || t === 'adj') return 'a';
  return t;
}

const WOLFF_DOT_ABBR_RE = /\b(lit|esp|fig|coll|colloq|usu|var|cf|etc|pl|sg|abbr|arch|obs|hum|naut|dial|sl|approx|prob|orig|trans|intrans|fem|masc|sing|vs|vol|no|pp|ft|in|lb|sq|ca|Mr|Mrs|Ms|Dr|St|Sr|Jr|Prof|Rev|Gov|Pres|Gen|Capt|Sgt|Lt|Col|Hon|Fr|Mt|Ave|Blvd|Rd|Co|Inc|Ltd|Dept|Univ|Est|Jan|Feb|Mar|Apr|Aug|Sept|Sep|Oct|Nov|Dec|Mon|Tue|Wed|Thu|Fri|Sat|Sun|U\.S|U\.S\.A|Ph\.D|A\.D|B\.C|A\.M|P\.M|a\.m|p\.m|n|v|a)\./gi;

function extractCleanShortGloss(rawText) {
  let s = String(rawText || '').trim();
  if (!s) return '';
  // Skip meta-headers that aren't actual definitions
  if (/^(?:short forms?:|\(not without\b|\(from\b)/i.test(s)) return '';
  // Strip leading sentence punctuation left over after short-form bold tags (e.g. ". no, not.")
  s = s.replace(/^[.,;:\s]+/, '').trim();
  if (!s) return '';

  // Expand Wolff's multi-dot abbreviations cleanly BEFORE sentence splitting (including possessives like s.o.’s and rare scan typos like "s.t ")
  s = s
    .replace(/(^|[^\w])s\.o\.?(?=$|[\s,.;:!?)’'”"])/g, '$1someone')
    .replace(/(^|[^\w])s\.t\.?(?=$|[\s,.;:!?)’'”"])/g, '$1something')
    .replace(/(^|[^\w])s\.w\.?(?=$|[\s,.;:!?)’'”"])/g, '$1somewhere')
    .replace(/(^|[^\w])k\.o\.?(?=$|[\s,.;:!?)’'”"])/g, '$1kind of')
    .replace(/(^|[^\w])e\.g\.?(?=$|[\s,.;:!?)’'”"])/g, '$1for example')
    .replace(/(^|[^\w])i\.e\.?(?=$|[\s,.;:!?)’'”"])/g, '$1that is')
    .replace(/(^|[^\w])et al\.(?=$|[\s,.;:!?)’'”"])/g, '$1and others')
    .replace(/(^|[^\w])f\.e\.(?=$|[\s,.;:!?)’'”"])/g, '$1for example')
    .replace(/(^|[^\w])q\.v\.(?=$|[\s,.;:!?)’'”"])/g, '$1which see')
    .replace(/\bk\.m\./gi, 'K.M.');

  // Protect remaining abbreviations with a placeholder dot so we never split inside them
  const DOT_PH = '\uE000';
  let masked = s
    .replace(/\b([A-Za-z])\.([A-Za-z])\./g, `$1${DOT_PH}$2${DOT_PH}`)
    .replace(WOLFF_DOT_ABBR_RE, (m) => m.replace(/\./g, DOT_PH));
  // Also protect single-letter initials like "C." or "N.B." or scientific genus abbreviations "C. nucifera"
  masked = masked.replace(/\b([A-Za-z])\.(?=\s+[A-Za-z])/g, `$1${DOT_PH}`);
  // Protect decimals like "2.5"
  masked = masked.replace(/(\d)\.(\d)/g, `$1${DOT_PH}$2`);

  // Split at the first true clause-ending "." or ";" OUTSIDE parentheses
  let depth = 0;
  let splitIdx = -1;
  for (let i = 0; i < masked.length; i++) {
    const ch = masked[i];
    if (ch === '(' || ch === '[') depth++;
    else if ((ch === ')' || ch === ']') && depth > 0) depth--;
    else if (depth === 0 && (ch === '.' || ch === ';')) {
      splitIdx = i;
      break;
    }
  }
  let out = (splitIdx === -1 ? masked : masked.slice(0, splitIdx))
    .replace(new RegExp(DOT_PH, 'g'), '.')
    .replace(/\s+/g, ' ')
    .replace(/[,:\s]+$/, '')
    .trim();

  // Close any stray unclosed parenthesis (rare source typo)
  const openP = (out.match(/\(/g) || []).length;
  const closeP = (out.match(/\)/g) || []).length;
  if (openP > closeP) {
    out = out.replace(/\s*\([^()]*$/, '').trim();
  }

  if (out.length > 96) {
    out = out.slice(0, 93).replace(/\s+\S*$/, '').replace(/[,;:\s]+$/, '') + '…';
  }
  return out;
}

function parseEntry(pHtml, letter, idx, isAddenda) {
  const clean = cleanParagraph(pHtml)
    .replace(/^<p[^>]*>/i, '')
    .replace(/<\/p>\s*$/i, '')
    .trim();
  if (!clean) return null;

  const bolds = [];
  const bRe = /<b([^>]*\blang="ceb"[^>]*)>([\s\S]*?)<\/b>/gi;
  let m;
  while ((m = bRe.exec(clean)) !== null) {
    bolds.push({ attrs: m[1], raw: m[2], start: m.index, end: m.index + m[0].length });
  }
  if (bolds.length === 0 || bolds[0].start > 24) return null;

  const first = bolds[0];
  const idM = first.attrs.match(/\bid="([^"]+)"/i);
  const anchorId = idM ? idM[1] : undefined;
  const rawHead = stripTags(first.raw);
  const isSupp = rawHead.startsWith('†');
  const headword = rawHead.replace(/^†\s*/, '').trim();
  if (!headword || headword.length > 110) return null;

  const firstBody = clean.slice(first.end, bolds.length > 1 ? bolds[1].start : clean.length);
  let root = '';
  const rootM = firstBody.match(/^\s*\((?:from|short for|cf\.?)\s+<i[^>]*>([\s\S]*?)<\/i>[^)]*\)/i);
  if (rootM) root = stripTags(rootM[1]).replace(/[.,;:]+$/, '').trim();

  let directCrossRef;
  const firstPlain = stripTags(firstBody);
  if (bolds.length === 1 && /^=\s*/.test(firstPlain) && firstPlain.length < 100) {
    const xrs = extractCrossRefs(firstBody);
    if (xrs.length > 0) directCrossRef = xrs[0];
  }

  const sections = [];
  const posSet = new Set();
  const glosses = [];

  for (let i = 0; i < bolds.length; i++) {
    const end = i + 1 < bolds.length ? bolds[i + 1].start : clean.length;
    const heading = i === 0 ? headword : stripTags(bolds[i].raw).replace(/^†\s*/, '').trim();
    let seg = clean.slice(bolds[i].end, end);
    if (i === 0 && rootM) seg = seg.slice(rootM[0].length);
    const pg = parsePosGroups(seg);
    for (const g of pg) {
      const pt = normPosTag(g.p);
      if (pt) posSet.add(pt);
      for (const s of g.s) {
        if (s.t && glosses.length < 5) {
          const shortG = extractCleanShortGloss(s.t);
          if (shortG.length >= 2 && !glosses.includes(shortG)) {
            glosses.push(shortG);
          }
        }
      }
    }
    if (heading && (pg.length > 0 || i === 0)) {
      sections.push({ h: i === 0 ? undefined : heading, g: pg });
    }
  }

  const id = anchorId
    ? `w-${isAddenda ? 'add-' : ''}${anchorId}`
    : `w-${letter.toLowerCase()}-${idx}`;

  const entry = {
    id,
    a: anchorId,
    hw: headword,
    lt: letter,
    pos: directCrossRef ? '=' : [...posSet].slice(0, 3).join('/'),
    r: root || undefined,
    xr: directCrossRef || undefined,
    ad: isAddenda ? 1 : undefined,
    sp: isSupp ? 1 : undefined,
    gl: glosses.length ? glosses : undefined,
    sec: directCrossRef ? undefined : sections,
  };
  return entry;
}

function main() {
  console.log('Reading', HTML_PATH);
  const html = fs.readFileSync(HTML_PATH, 'utf8');

  // 1. Split letter sections
  const markers = [];
  for (const l of LETTERS) {
    const pos = html.indexOf(`<div id="${l.id}"`);
    if (pos !== -1) markers.push({ ...l, pos });
  }
  markers.sort((a, b) => a.pos - b.pos);
  const bibPos = html.indexOf('<div id="biblio"');
  const endPos = bibPos === -1 ? html.length : bibPos;

  const entries = [];
  const wordforms = new Map(); // folded -> Map<exactFormLower, count>

  function recordToken(tok, weight = 1) {
    // Keep letters, diacritics, hyphen inside words
    const cleaned = tok
      .replace(/^[^A-Za-zÀ-ɏ]+|[^A-Za-zÀ-ɏ]+$/g, '')
      .toLowerCase()
      .normalize('NFC');
    if (!cleaned || cleaned.length < 2) return;
    if (/[^a-zà-ɏ\u0300-\u036f\-]/.test(cleaned)) return;
    const key = foldWolff(cleaned);
    if (!key || key.length < 2) return;
    let m = wordforms.get(key);
    if (!m) {
      m = new Map();
      wordforms.set(key, m);
    }
    m.set(cleaned, (m.get(cleaned) || 0) + weight);
  }

  for (let i = 0; i < markers.length; i++) {
    const start = markers[i].pos;
    const end = i + 1 < markers.length ? markers[i + 1].pos : endPos;
    const chunk = html.slice(start, end);
    const pRe = /<p(?:\s+class="first")?>[\s\S]*?<\/p>/gi;
    let pm;
    let idx = 0;
    while ((pm = pRe.exec(chunk)) !== null) {
      const pHtml = pm[0];
      if (!pHtml.includes('lang="ceb"')) continue;
      const e = parseEntry(pHtml, markers[i].letter, idx++, !!markers[i].isAddenda);
      if (!e) continue;
      entries.push(e);

      // Record headwords (weight 5)
      for (const hwPart of e.hw.split(/[,;]/)) {
        const cleanHw = hwPart.replace(/[₀₁₂₃₄₅₆₇₈₉†*()←→]/g, '').trim();
        if (cleanHw && !cleanHw.includes(' ') && !cleanHw.startsWith('-') && !cleanHw.endsWith('-')) {
          recordToken(cleanHw, 5);
        }
      }
      // Record tokens from all Cebuano example sentences (weight 1)
      if (e.sec) {
        for (const sec of e.sec) {
          if (sec.h && !sec.h.includes('—') && !sec.h.includes('-') && !sec.h.includes('←') && !sec.h.includes('→')) {
            for (const w of sec.h.split(/[\s,;]+/)) recordToken(w, 2);
          }
          for (const g of sec.g) {
            for (const s of g.s) {
              if (!s.ex) continue;
              for (const ex of s.ex) {
                for (const w of ex.c.split(/[\s,.;:!?()“”"‘’]+/)) {
                  recordToken(w, 1);
                }
              }
            }
          }
        }
      }
    }
  }

  console.log(`Parsed ${entries.length.toLocaleString()} Wolff entries.`);
  console.log(`Collected ${wordforms.size.toLocaleString()} distinct folded Cebuano wordforms from Wolff!`);

  // Serialize wordforms cleanly: folded -> [[form, count], ...] sorted by count desc
  const wfObj = {};
  for (const [k, m] of wordforms.entries()) {
    wfObj[k] = [...m.entries()].sort((a, b) => b[1] - a[1]);
  }

  fs.writeFileSync('scripts/data/wolff-parsed.json', JSON.stringify(entries));
  fs.writeFileSync('scripts/data/wolff-wordforms.json', JSON.stringify(wfObj));
  console.log('Saved wolff-parsed.json & wolff-wordforms.json.');

  // 2. Audit all 5,000 SugboLingo vocabulary cards against Wolff entries
  const indexHtml = fs.readFileSync(INDEX_PATH, 'utf8');
  const b64M = indexHtml.match(/const VOCAB_GZ_B64 = "([^"]+)";/);
  if (!b64M) throw new Error('VOCAB_GZ_B64 not found');
  const vocab = JSON.parse(zlib.gunzipSync(Buffer.from(b64M[1], 'base64')).toString('utf8'));
  console.log(`Loaded ${vocab.length} SugboLingo vocabulary cards.`);

  // Build lookup indexes over Wolff entries
  const byExactHead = new Map(); // folded headword -> [entry, ...]
  const byAnchor = new Map();
  const byDerived = new Map(); // folded derived form -> [entry, ...]

  for (const e of entries) {
    if (e.a) byAnchor.set(e.a.toLowerCase(), e);
    const parts = e.hw.split(/[,;]/);
    for (const part of parts) {
      const k = foldWolff(part.replace(/\(.*?\)/g, ''));
      if (!k) continue;
      if (!byExactHead.has(k)) byExactHead.set(k, []);
      byExactHead.get(k).push(e);
    }
    if (e.sec) {
      const baseRoot = e.hw.split(/[,;]/)[0].replace(/[₀₁₂₃₄₅₆₇₈₉†*]/g, '').trim();
      for (const sec of e.sec) {
        if (!sec.h) continue;
        const expanded = sec.h.replace(/—/g, baseRoot);
        for (const p of expanded.split(/[,;]/)) {
          const clean = p.replace(/\(.*?\)/g, '').trim();
          if (!clean || clean.startsWith('-') || clean.endsWith('-')) continue;
          const k = foldWolff(clean);
          if (!k) continue;
          if (!byDerived.has(k)) byDerived.set(k, []);
          byDerived.get(k).push(e);
        }
      }
    }
  }

  function pickBestEntry(cands) {
    if (!cands || !cands.length) return null;
    // Prefer non-addenda, non-directCrossRef entries with actual sections
    return (
      cands.find((e) => !e.ad && !e.xr && e.sec && e.sec.length > 0) ||
      cands.find((e) => !e.xr && e.sec && e.sec.length > 0) ||
      cands[0]
    );
  }

  // Common Cebuano affix stripper to find Wolff root when card is an inflected word
  function extractRootCandidates(word, morph) {
    const cands = [];
    const w = foldWolff(word);
    cands.push(w);
    // Also try without hyphens
    if (w.includes('-')) cands.push(w.replace(/-/g, ''));
    // Check morph field (row[10]) e.g. "nag- + lakat" or "Root: lakat" or {root: ...}
    if (morph) {
      const ms = typeof morph === 'string' ? morph : JSON.stringify(morph);
      // Extract root from patterns like "Root: X", "+ X", etc.
      const rm = ms.match(/(?:root|base)\s*[:=]\s*([a-zA-ZÀ-ɏ\-]+)/i);
      if (rm) cands.push(foldWolff(rm[1]));
      for (const part of ms.split(/[+,\s/|]+/)) {
        const clean = foldWolff(part);
        if (clean.length >= 3 && !/^(nag|mag|mu|mi|ni|gi|na|ma|ka|pa|pag|paki|maka|naka|maki|naki|mang|nang|pang|un|an|in|um|hi|ig|ika|tag|tig|root|prefix|suffix|infix|circumfix|verb|noun|adj|active|passive)$/.test(clean)) {
          cands.push(clean);
        }
      }
    }
    return [...new Set(cands.filter(Boolean))];
  }

  const matched = {}; // rank -> { entryId, matchType, wolffHw }
  const missing = []; // { rank, word, pos, en, tl, morph, ex }

  for (const row of vocab) {
    const rank = row[0];
    const word = row[1];
    const pos = row[2];
    const en = row[3];
    const tl = row[4];
    const morph = row[10];
    const folded = foldWolff(word);

    let hit = pickBestEntry(byExactHead.get(folded));
    let matchType = 'exact';

    // Try without hyphen or with common spelling variants (y/iy, w/uw, c/k, f/p, v/b, j/dy, ch/ts, z/s)
    if (!hit) {
      const altFolded = folded
        .replace(/ch/g, 'ts')
        .replace(/c(?=[au])/g, 'k')
        .replace(/c(?=[i])/g, 's')
        .replace(/qu/g, 'k')
        .replace(/f/g, 'p')
        .replace(/v/g, 'b')
        .replace(/j/g, 'dy')
        .replace(/z/g, 's')
        .replace(/ñ/g, 'ny')
        .replace(/ll/g, 'ly');
      if (altFolded !== folded) {
        hit = pickBestEntry(byExactHead.get(altFolded));
        if (hit) matchType = 'orthography_variant';
      }
    }

    if (!hit) {
      hit = pickBestEntry(byDerived.get(folded));
      if (hit) matchType = 'derived';
    }

    // Try root from morph field ONLY if direct headword/derived didn't match
    if (!hit) {
      const rcands = extractRootCandidates(word, morph);
      for (const rc of rcands.slice(1)) {
        const cand = pickBestEntry(byExactHead.get(rc));
        if (cand && rc.length >= 3) {
          // Verify that the word actually contains the root (or close root stem)
          if (folded.includes(rc) || folded.includes(rc.slice(0, -1))) {
            hit = cand;
            matchType = 'root_morph';
            break;
          }
        }
      }
    }

    if (hit) {
      // If directCrossRef, follow to target entry when possible
      if (hit.xr && hit.xr.a) {
        const target = byAnchor.get(hit.xr.a.toLowerCase());
        if (target && !target.xr) {
          matched[rank] = { entryId: target.id, matchType: matchType + '_xref', wolffHw: target.hw, origHw: hit.hw };
          continue;
        }
      }
      matched[rank] = { entryId: hit.id, matchType, wolffHw: hit.hw };
    } else {
      missing.push({ rank, word, pos, en, tl, morph: morph || '', ex: row[5] || '' });
    }
  }

  const byType = {};
  for (const v of Object.values(matched)) byType[v.matchType] = (byType[v.matchType] || 0) + 1;
  console.log(`\nVocab audit: ${Object.keys(matched).length} / ${vocab.length} matched directly in Wolff!`);
  console.log('Match breakdown:', byType);
  console.log(`Missing from Wolff (need generated Wolff-style entries): ${missing.length}`);
  console.log('Sample missing words (first 30):', missing.slice(0, 30).map((m) => `${m.rank}:${m.word} (${m.en})`).join(', '));

  fs.writeFileSync('scripts/data/vocab-wolff-audit.json', JSON.stringify({ matched, missing }, null, 2));
}

main();
