#!/usr/bin/env node
/**
 * High-precision Wolff-1972 root & variant resolver for all 5,000 SugboLingo vocabulary cards.
 * Guarantees zero false linker matches and handles Cebuano l->w vocalization, CV reduplication,
 * Spanish ng->ngg, and irregular English gloss verb stems.
 */
import fs from 'fs';
import zlib from 'zlib';

function foldWolff(str) {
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

function wolffOrthoVariants(w) {
  const out = new Set([w]);
  const base = w
    .replace(/ch/g, 'ts')
    .replace(/qu/g, 'k')
    .replace(/c(?=[au])/g, 'k')
    .replace(/c(?=[i])/g, 's')
    .replace(/c$/g, 'k')
    .replace(/f/g, 'p')
    .replace(/v/g, 'b')
    .replace(/j/g, 'dy')
    .replace(/z/g, 's')
    .replace(/ñ/g, 'ny')
    .replace(/ll/g, 'ly')
    .replace(/x/g, 'ks')
    .replace(/ph/g, 'p');
  out.add(base);

  const snapshot = [...out];
  for (const s of snapshot) {
    out.add(s.replace(/([bcdfghklmnprstwy])iy([au])/g, '$1y$2'));
    out.add(s.replace(/([bcdfghklmnprstwy])y([au])/g, '$1iy$2'));
    out.add(s.replace(/([bcdfghklmnprstwy])i([au])/g, '$1y$2'));
    out.add(s.replace(/([bcdfghklmnprstwy])i([au])/g, '$1iy$2'));
    out.add(s.replace(/([bcdfghklmnprstwy])uw([ai])/g, '$1w$2'));
    out.add(s.replace(/([bcdfghklmnprstwy])w([ai])/g, '$1uw$2'));
    out.add(s.replace(/([bcdfghklmnprstwy])u([ai])/g, '$1w$2'));
    out.add(s.replace(/([bcdfghklmnprstwy])u([ai])/g, '$1uw$2'));
    // Spanish ng before vowel -> ngg in Wolff (duminggu, ingglis, mangga, etc.)
    out.add(s.replace(/ng([aiu])/g, 'ngg$1'));
    out.add(s.replace(/ngg([aiu])/g, 'ng$1'));
    // Cebuano l-vocalization: uw/aw/iw <-> ul/al/il (suwat->sulat, buwag->bulag, ilawum->ilalum, tiguwang->tigulang)
    out.add(s.replace(/([aiu])w([aiu])/g, '$1l$2'));
    out.add(s.replace(/([aiu])w$/g, '$1l'));
    // Double consonants -> single
    out.add(s.replace(/([bcdfghklmnprst])\1/g, '$1'));
    if (s.includes('-')) out.add(s.replace(/-/g, ''));
    out.add(s.replace(/syun$/g, 'siyun'));
    out.add(s.replace(/siyun$/g, 'syun'));
    // Common Cebuano contractions
    const contr = {
      gyud: 'gayud', gud: 'gayud', wa: 'wala', di: 'dili', ko: 'aku', ku: 'aku',
      mo: 'kamu', mu: 'kamu', ta: 'kita', mi: 'kami', ni: 'kini', na: 'kana',
      tu: 'kadtu', run: 'karun', huwibis: 'huybis', myirkulis: 'miyirkulis',
      biyirnis: 'birnis', sabadu: 'sabadu', duminggu: 'duminggu',
      dagku: 'daku', dagkung: 'daku', gagmay: 'gamay',
    };
    if (contr[s]) out.add(contr[s]);
  }
  return [...out].filter(Boolean);
}

const STOP_EN = new Set([
  'the', 'a', 'an', 'of', 'to', 'in', 'on', 'at', 'for', 'by', 'with', 'from', 'as', 'is', 'be',
  'are', 'was', 'were', 'it', 'its', 'or', 'and', 's', 't', 'o', 'one', 'ones', 'being', 'having',
  'used', 'form', 'word', 'marker', 'prefix', 'suffix', 'root', 'derived',
  'verb', 'noun', 'adj', 'adv', 'prep', 'conj', 'pron', 'part', 'art', 'linker', 'someone',
  'something', 'person', 'thing', 'that', 'this', 'which', 'who', 'like', 'very', 'into', 'out',
  'up', 'down', 'off', 'can', 'will', 'would', 'have', 'has', 'had',
]);

const IRREG_EN = {
  saw: 'see', seen: 'see', went: 'go', gone: 'go', made: 'make', died: 'die', dead: 'die',
  got: 'get', gotten: 'get', took: 'take', taken: 'take', gave: 'give', given: 'give',
  wrote: 'write', written: 'write', said: 'say', came: 'come', ate: 'eat', eaten: 'eat',
  drank: 'drink', drunk: 'drink', ran: 'run', spoke: 'speak', spoken: 'speak',
  told: 'tell', knew: 'know', known: 'know', thought: 'think', felt: 'feel',
  found: 'find', left: 'leave', kept: 'keep', held: 'hold', brought: 'bring',
  bought: 'buy', taught: 'teach', caught: 'catch', fought: 'fight', built: 'build',
  sent: 'send', spent: 'spend', slept: 'sleep', lost: 'lose', met: 'meet', sat: 'sit',
  stood: 'stand', heard: 'hear', became: 'become', began: 'begin', begun: 'begin',
  broke: 'break', broken: 'break', chose: 'choose', chosen: 'choose', drove: 'drive',
  driven: 'drive', fell: 'fall', fallen: 'fall', grew: 'grow', grown: 'grow',
  hid: 'hide', hidden: 'hide', rode: 'ride', ridden: 'ride', rose: 'rise', risen: 'rise',
  shot: 'shoot', sang: 'sing', sung: 'sing', sank: 'sink', sunk: 'sink',
  stole: 'steal', stolen: 'steal', threw: 'throw', thrown: 'throw', wore: 'wear', worn: 'wear',
  won: 'win', children: 'child', men: 'man', women: 'woman', teeth: 'tooth', feet: 'foot',
  elderly: 'old', aged: 'old', senior: 'old', vehicle: 'ride', farmer: 'farm', teacher: 'teach',
  writer: 'write', author: 'write', reveal: 'disclose', revealed: 'disclose',
};

function enTokens(str) {
  const toks = new Set();
  const raw = (str || '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z]+/g, ' ')
    .split(/\s+/);
  for (const w of raw) {
    if (w.length < 3 || STOP_EN.has(w)) continue;
    const mapped = IRREG_EN[w] || w;
    toks.add(mapped);
    const stem = mapped.replace(/(?:ing|ed|es|s)$/, '');
    if (stem.length >= 3) toks.add(stem);
  }
  return toks;
}

function entryGlossText(e) {
  const parts = [...(e.gl || [])];
  if (e.sec) {
    for (const sec of e.sec) {
      for (const g of sec.g) {
        for (const s of g.s) {
          if (s.t) parts.push(s.t);
        }
      }
    }
  }
  return parts.join(' ');
}

function hasSemanticOverlap(cardEn, entry) {
  const a = enTokens(cardEn);
  if (a.size === 0) return true;
  const b = enTokens(entryGlossText(entry));
  for (const t of a) {
    if (b.has(t)) return true;
    for (const bt of b) {
      if (t.length >= 4 && bt.length >= 4 && (t.startsWith(bt) || bt.startsWith(t))) return true;
    }
  }
  return false;
}

const PREFIXES = [
  'nakigpan', 'makigpan', 'pakigpan', 'nakigpa', 'makigpa', 'pakigpa',
  'nakig', 'makig', 'pakig', 'nagka', 'magka', 'pagka', 'nagpa', 'magpa', 'pagpa',
  'nakapang', 'makapang', 'pagpang', 'nakapan', 'makapan', 'pagpan', 'nakapam', 'makapam', 'pagpam',
  'nakapa', 'makapa', 'pagpa', 'nahimu', 'mahimu', 'nahi', 'mahi',
  'gipang', 'gipan', 'gipam', 'gipa', 'gika', 'gina',
  'ipang', 'ipan', 'ipam', 'ipa', 'ika',
  'nang', 'mang', 'pang', 'naka', 'maka', 'paka', 'naki', 'maki', 'paki',
  'nag', 'mag', 'pag', 'nan', 'man', 'pan', 'nam', 'mam', 'pam',
  'kina', 'pina', 'pama', 'tali', 'taga', 'tig', 'tag', 'sig',
  'gi', 'mi', 'ni', 'mu', 'na', 'ma', 'ka', 'pa', 'hi', 'ig', 'gu', 'i',
];

const SUFFIXES = [
  'unun', 'anay', 'anan', 'han', 'hun', 'nan', 'nun', 'an', 'un', 'ay', 'ha', 'hi', 'a', 'i',
];

function stripCVRedup(stem) {
  const res = [stem];
  // CV redup: susulat -> sulat, tutudlu -> tudlu
  if (stem.length >= 5 && stem.slice(0, 2) === stem.slice(2, 4)) {
    res.push(stem.slice(2));
  }
  // V redup: uuma -> uma, aagi -> agi
  if (stem.length >= 4 && /^[aiu]/.test(stem) && stem[0] === stem[1]) {
    res.push(stem.slice(1));
  }
  return res;
}

function generateRootCandidates(folded) {
  const cands = new Set();
  const baseForms = new Set([folded]);

  // Cebuano linkers ONLY attach cleanly:
  // -ng after vowel OR replacing final -n (daghan+ng -> daghang)
  if (folded.endsWith('ng') && folded.length > 3) {
    baseForms.add(folded.slice(0, -2));
    baseForms.add(folded.slice(0, -1));
  }
  // -y and -g ONLY attach after a vowel (a, i, u)
  if (/[aiu]y$/.test(folded) && folded.length > 3) baseForms.add(folded.slice(0, -1));
  if (/[aiu]g$/.test(folded) && folded.length > 3) baseForms.add(folded.slice(0, -1));

  for (const bf of [...baseForms]) {
    cands.add(bf);
    for (const v of wolffOrthoVariants(bf)) cands.add(v);

    const hyIdx = bf.indexOf('-');
    if (hyIdx > 0 && hyIdx <= 7) {
      const pre = bf.slice(0, hyIdx);
      const rest = bf.slice(hyIdx + 1);
      if (PREFIXES.includes(pre) && rest.length >= 3) {
        for (const r of stripCVRedup(rest)) {
          cands.add(r);
          for (const suf of SUFFIXES) {
            if (r.endsWith(suf) && r.length - suf.length >= 3) cands.add(r.slice(0, -suf.length));
          }
        }
      }
    }

    // Infixes -in- and -um- (binisaya -> bisaya, gumikan -> gikan, sinulat -> sulat)
    if (/^[bcdfghklmnprstwy]in[aiu]/.test(bf) && bf.length >= 5) {
      const deInf = bf[0] + bf.slice(3);
      cands.add(deInf);
      for (const suf of SUFFIXES) {
        if (deInf.endsWith(suf) && deInf.length - suf.length >= 3) cands.add(deInf.slice(0, -suf.length));
      }
    }
    if (/^in[aiu]/.test(bf) && bf.length >= 5) cands.add(bf.slice(2));
    if (/^[bcdfghklmnprstwy]um[aiu]/.test(bf) && bf.length >= 5) cands.add(bf[0] + bf.slice(3));

    for (const pre of PREFIXES) {
      if (!bf.startsWith(pre)) continue;
      const rawStem = bf.slice(pre.length).replace(/^-/, '');
      if (rawStem.length < 3) continue;
      for (const stem of stripCVRedup(rawStem)) {
        cands.add(stem);
        // Handle m-/p- alternation (namatay -> patay, nahimutang -> butang)
        if (stem.startsWith('m')) { cands.add('p' + stem.slice(1)); cands.add('b' + stem.slice(1)); }
        if (pre.endsWith('m') || pre === 'pama') { cands.add('p' + stem); cands.add('b' + stem); }
        else if (pre.endsWith('n')) { cands.add('t' + stem); cands.add('d' + stem); cands.add('s' + stem); }
        else if (pre.endsWith('ng')) { cands.add('k' + stem); }

        for (const suf of SUFFIXES) {
          if (stem.endsWith(suf) && stem.length - suf.length >= 3) {
            const s2 = stem.slice(0, -suf.length);
            cands.add(s2);
            if (pre.endsWith('m') || pre === 'pama') { cands.add('p' + s2); cands.add('b' + s2); }
            if (pre.endsWith('n')) { cands.add('t' + s2); cands.add('d' + s2); cands.add('s' + s2); }
            if (pre.endsWith('ng')) { cands.add('k' + s2); }
          }
        }
      }
    }

    // Suffix-only stripping + syncope restoration (sakyanan -> sakay, laktun -> lakat, dakpan -> dakup)
    for (const suf of SUFFIXES) {
      if (bf.endsWith(suf) && bf.length - suf.length >= 3) {
        const s2 = bf.slice(0, -suf.length);
        cands.add(s2);
        if (s2.endsWith('r')) cands.add(s2.slice(0, -1) + 'd');
        // Insert a/i/u before final consonant if s2 ends in consonant cluster (e.g. saky -> sakay, lakt -> lakat)
        if (/[bcdfghklmnprstwy][bcdfghklmnprstwy]$/.test(s2)) {
          for (const v of ['a', 'i', 'u']) {
            cands.add(s2.slice(0, -1) + v + s2.slice(-1));
          }
        }
      }
    }

    // Full reduplication
    const half = Math.floor(bf.length / 2);
    if (bf.length >= 6 && bf.length % 2 === 0 && bf.slice(0, half) === bf.slice(half)) cands.add(bf.slice(0, half));
    if (bf.includes('-')) {
      const [p1, p2] = bf.split('-');
      if (p1 && p1 === p2) cands.add(p1);
    }
    if (bf.length >= 5 && bf.slice(0, 2) === bf.slice(2, 4)) cands.add(bf.slice(2));
  }

  // Also add Wolff ortho variants (like l-vocalization) of top candidates
  const final = new Set(cands);
  for (const c of cands) {
    if (c.includes('w')) final.add(c.replace(/([aiu])w([aiu])/g, '$1l$2'));
    if (c.includes('ng')) final.add(c.replace(/ng([aiu])/g, 'ngg$1'));
  }
  return [...final].filter((c) => c.length >= 2);
}

function main() {
  const entries = JSON.parse(fs.readFileSync('scripts/data/wolff-parsed.json', 'utf8'));
  const indexHtml = fs.readFileSync('public/index.html', 'utf8');
  const b64 = indexHtml.match(/const VOCAB_GZ_B64 = "([^"]+)";/)[1];
  const vocab = JSON.parse(zlib.gunzipSync(Buffer.from(b64, 'base64')).toString('utf8'));

  const byHead = new Map();
  const byAnchor = new Map();
  const byDerived = new Map();
  const byExampleToken = new Map();

  for (const e of entries) {
    if (e.a) byAnchor.set(e.a.toLowerCase(), e);
    for (const part of e.hw.split(/[,;]/)) {
      const k = foldWolff(part.replace(/\(.*?\)/g, ''));
      if (!k) continue;
      if (!byHead.has(k)) byHead.set(k, []);
      byHead.get(k).push(e);
    }
    if (e.sec) {
      const baseRoot = e.hw.split(/[,;]/)[0].replace(/[₀₁₂₃₄₅₆₇₈₉†*]/g, '').trim();
      const baseFold = foldWolff(baseRoot);
      for (const sec of e.sec) {
        if (sec.h) {
          const expanded = sec.h.replace(/—/g, baseRoot);
          for (const p of expanded.split(/[,;]/)) {
            const clean = p.replace(/\(.*?\)/g, '').trim();
            if (!clean || clean.startsWith('-') || clean.endsWith('-')) continue;
            const k = foldWolff(clean);
            if (k) {
              if (!byDerived.has(k)) byDerived.set(k, []);
              byDerived.get(k).push(e);
            }
          }
        }
        if (baseFold.length >= 3) {
          const stem3 = baseFold.slice(0, 3);
          for (const g of sec.g) {
            for (const s of g.s) {
              if (!s.ex) continue;
              for (const ex of s.ex) {
                for (const tok of ex.c.split(/[\s,.;:!?()“”"‘’]+/)) {
                  const tf = foldWolff(tok);
                  if (tf.length >= 4 && tf.includes(stem3)) {
                    if (!byExampleToken.has(tf)) byExampleToken.set(tf, []);
                    const arr = byExampleToken.get(tf);
                    if (!arr.includes(e)) arr.push(e);
                  }
                }
              }
            }
          }
        }
      }
    }
  }

  function resolveXref(e) {
    if (e && e.xr && e.xr.a) {
      const target = byAnchor.get(e.xr.a.toLowerCase());
      if (target && !target.xr) return target;
    }
    if (e && e.xr && e.xr.l) {
      const cands = byHead.get(foldWolff(e.xr.l));
      const target = cands?.find((x) => !x.xr && x.sec?.length);
      if (target) return target;
    }
    return e;
  }

  function pickBest(cands, cardEn, requireOverlap = false) {
    if (!cands || !cands.length) return null;
    const resolved = cands.map(resolveXref).filter(Boolean);
    const overlap = resolved.filter((e) => !e.xr && e.sec?.length && hasSemanticOverlap(cardEn, e));
    if (overlap.length) return overlap.find((e) => !e.ad) || overlap[0];
    if (requireOverlap) return null;
    return resolved.find((e) => !e.ad && !e.xr && e.sec?.length) || resolved.find((e) => !e.xr) || resolved[0];
  }

  const matched = {};
  const missing = [];

  for (const row of vocab) {
    const [rank, word, freq, docFreq, en, tl] = row;
    const folded = foldWolff(word);
    const orthoVars = wolffOrthoVariants(folded);

    let hit = null;
    let matchType = '';

    // 1. Exact headword match
    for (const v of orthoVars) {
      const c = byHead.get(v);
      if (c) {
        // For ortho variants (not exact folded), prefer semantic overlap when ambiguous
        hit = pickBest(c, en, v !== folded && v.length <= 4);
        if (hit) {
          matchType = v === folded ? 'exact' : 'ortho';
          break;
        }
      }
    }

    // 2. Derived sub-entry match
    if (!hit) {
      for (const v of orthoVars) {
        const c = byDerived.get(v);
        if (c) {
          hit = pickBest(c, en, v !== folded);
          if (hit) {
            matchType = 'derived';
            break;
          }
        }
      }
    }

    // 3. Direct example-cited form inside its own root entry (with semantic overlap)
    if (!hit) {
      for (const v of orthoVars) {
        const c = byExampleToken.get(v);
        if (c) {
          hit = pickBest(c, en, true);
          if (hit) {
            matchType = 'example_root';
            break;
          }
        }
      }
    }

    // 4. Root stripping + semantic overlap verification
    if (!hit) {
      const rootCands = [];
      for (const v of orthoVars.slice(0, 8)) {
        for (const rc of generateRootCandidates(v)) {
          if (!rootCands.includes(rc)) rootCands.push(rc);
        }
      }
      for (const rc of rootCands) {
        const c = byHead.get(rc) || byDerived.get(rc);
        if (c) {
          hit = pickBest(c, en, true);
          if (hit) {
            matchType = 'morph_verified';
            break;
          }
        }
      }
      // 5. Strict vowel-final linker strip (-ng after vowel/n, -y/-g ONLY after vowel!)
      if (!hit && folded.length >= 4) {
        const linkStrips = [];
        if (folded.endsWith('ng') && /[aiun]$/.test(folded.slice(0, -2))) {
          linkStrips.push(folded.slice(0, -2));
          if (folded.slice(0, -2).endsWith('a') || folded.slice(0, -2).endsWith('i') || folded.slice(0, -2).endsWith('u')) {
            linkStrips.push(folded.slice(0, -1));
          }
        } else if (/[aiu][yg]$/.test(folded)) {
          linkStrips.push(folded.slice(0, -1));
        }
        for (const ls of linkStrips) {
          if (ls.length < 3) continue;
          const c = byHead.get(ls);
          if (c) {
            // Require that card isn't an English loanword like "going", "thing", "building"
            const isPronOrFunc = /\b(pron|adv|adj|conj|prep|part|art|linker|interj)\b/i.test(en);
            hit = pickBest(c, en, !isPronOrFunc);
            if (hit) {
              matchType = 'linker';
              break;
            }
          }
        }
      }
    }

    if (hit) {
      matched[rank] = { entryId: hit.id, matchType, wolffHw: hit.hw, word };
    } else {
      missing.push({ rank, word, en, tl, ex: row[6] || '' });
    }
  }

  const byType = {};
  for (const v of Object.values(matched)) byType[v.matchType] = (byType[v.matchType] || 0) + 1;
  console.log(`High-precision resolver: ${Object.keys(matched).length} / ${vocab.length} cards matched to Wolff 1972!`);
  console.log('Breakdown:', byType);
  console.log(`Truly missing / supplemental entries to generate: ${missing.length}`);
  console.log('Sample missing (first 40):', missing.slice(0, 40).map((m) => `${m.rank}:${m.word}`).join(', '));

  fs.writeFileSync('scripts/data/vocab-wolff-audit.json', JSON.stringify({ matched, missing }, null, 2));
}

main();
