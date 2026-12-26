import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { parseWordEntry, parseSampleSentence, matchesPosFilter } from './wordEntryParser.ts';

describe('wordEntryParser structured extraction', () => {
  it('extracts preposition POS cleanly from "(prep) in, at, on, to, of, from"', () => {
    const parsed = parseWordEntry([
      1,
      'sa',
      22753,
      983,
      '(prep) in, at, on, to, of, from',
      'sa',
      "Ang iyang kasingkasing napuno sa hingpit nga kalipay. (TL: Ang puso niya'y puno nang kaligayahan.)",
      'Nakita nako sa imong mga mata. (TL: Nakikita ko sa mata mo.)',
    ]);

    assert.equal(parsed.posTags.length, 1);
    assert.equal(parsed.posTags[0].label, 'Preposition');
    assert.equal(parsed.posTags[0].key, 'preposition');
    assert.equal(parsed.enClean, 'in, at, on, to, of, from');
    assert.equal(parsed.rootWord, null);
    assert.equal(parsed.tlClean, 'sa');
    assert.equal(parsed.tlIsEnglishFallback, false);
    assert.equal(parsed.frequencyTier, 'Core Top 100');
    assert.equal(parsed.sentences.length, 2);
    assert.equal(parsed.sentences[0].ceb, 'Ang iyang kasingkasing napuno sa hingpit nga kalipay.');
    assert.equal(parsed.sentences[0].translation, "Ang puso niya'y puno nang kaligayahan.");
    assert.equal(parsed.sentences[0].translationLang, 'Tagalog');
  });

  it('extracts root word from [root: ...] and [ugat: ...] and strips them from definitions', () => {
    const parsed = parseWordEntry([
      1501,
      'nobelang',
      11,
      2,
      '[root: nobela] (n) novel; nubilista n novelist',
      '[ugat: nobela] nobela',
      'Sa piyer ng cebu sa nobelang usbon ko ang kalibotan ni ricardo.',
      '',
    ]);

    assert.equal(parsed.rootWord, 'nobela');
    assert.equal(parsed.posTags[0].label, 'Noun');
    assert.equal(parsed.enClean, 'novel; nubilista n novelist');
    assert.deepEqual(parsed.enSenses, ['novel', 'nubilista n novelist']);
    assert.equal(parsed.tlClean, 'nobela');
    assert.equal(parsed.sentences.length, 1);
    assert.equal(parsed.sentences[0].translation, null);
  });

  it('handles compound POS tags, English em-dash sentences, and Tagalog fallback cleanly', () => {
    const compound = parseWordEntry([
      61,
      'uban',
      330,
      189,
      '(n/adj/prep) other, companion, with',
      'iba / kasama',
      'Makahibalo ka gikan sa mga kamalian sa uban. (TL: Matuto ka mula sa pagkakamali ng iba.)',
      '',
    ]);

    assert.deepEqual(
      compound.posTags.map((t) => t.label),
      ['Noun', 'Adjective', 'Preposition']
    );
    assert.equal(matchesPosFilter(compound, 'preposition'), true);
    assert.equal(matchesPosFilter(compound, 'noun'), true);
    assert.equal(matchesPosFilter(compound, 'verb'), false);

    const englishDash = parseWordEntry([
      3001,
      'undak',
      5,
      2,
      '(v) jounce in riding',
      '(katumbas sa Ingles)',
      'Miundak ning trák tungud sa batsi — This bus is jouncing because of the potholes.',
      '',
    ]);

    assert.equal(englishDash.tlIsEnglishFallback, true);
    assert.equal(englishDash.tlClean, '');
    assert.equal(englishDash.sentences[0].ceb, 'Miundak ning trák tungud sa batsi');
    assert.equal(
      englishDash.sentences[0].translation,
      'This bus is jouncing because of the potholes.'
    );
    assert.equal(englishDash.sentences[0].translationLang, 'English');
  });

  it('strips embedded Wolff dictionary example sentences, repairs OCR typos, and drops truncated tails', () => {
    const nakita = parseWordEntry([
      108,
      'nakita',
      173,
      98,
      '[root: kita] (v) see; Nakakità ka ba sa pilikula? Have you seen the movie? Makítà ba nímu ang ayruplánu? Can you see the plane? Nakit-an...',
      'nakita',
      'Nakita nako sa imong mga mata. (TL: Nakikita ko sa mata mo.)',
      '',
    ]);
    assert.equal(nakita.enClean, 'see');
    assert.equal(nakita.rootWord, 'kita');
    assert.equal(nakita.posTags[0].label, 'Verb');

    const mosunod = parseWordEntry([
      273,
      'mosunod',
      50,
      30,
      '[root: sunod] (v) 1 follow, go behind someone Sunda tung awtúha! Follow that car! ; do something later as the next thing',
      'susunod',
      '',
      '',
    ]);
    assert.equal(mosunod.enClean, 'follow, go behind someone; do something later as the next thing');

    const bagOng = parseWordEntry([
      118,
      'bag-ong',
      160,
      80,
      '[root: bag-o] (adj) newith -ng Túgun New Testament',
      'bagong',
      '',
      '',
    ]);
    assert.equal(bagOng.enClean, 'new');

    const ngadto = parseWordEntry([
      81,
      'ngadto',
      240,
      120,
      '(adv) thither (towards a place far from both the listener and the speaker); there (at a place far from both the listener and...',
      'doon / roon',
      '',
      '',
    ]);
    assert.equal(ngadto.enClean, 'thither (towards a place far from both the listener and the speaker)');

    const desidir = parseWordEntry([
      4555,
      'desidir',
      3,
      2,
      '(v) make up one’s mind to do something Disidihi kanag palit, Make up your mind to buy it',
      'magdesisyon',
      '',
      '',
    ]);
    assert.equal(desidir.enClean, 'make up one’s mind to do something');
  });

  it('parses all 5,000 real embedded VOCAB_GZ_B64 entries with zero missing POS tags, empty definitions, duplicate headwords, or leaked inline example sentences', () => {
    const html = fs.readFileSync('public/index.html', 'utf8');
    const m = html.match(/const VOCAB_GZ_B64 = "([^"]+)";/);
    assert.ok(m, 'VOCAB_GZ_B64 must exist');
    const vocab = JSON.parse(zlib.gunzipSync(Buffer.from(m[1], 'base64')).toString('utf8'));
    assert.equal(vocab.length, 5000);

    const allowedQorExWords = new Set(['kumusta', 'komosta', 'naunsa', 'aguy', 'tuara']);
    const seenNormalizedWords = new Set<string>();

    for (let idx = 0; idx < vocab.length; idx++) {
      const item = vocab[idx];
      assert.equal(item[0], idx + 1, `Expected sequential rank ${idx + 1}, got ${item[0]}`);
      const normWord = String(item[1]).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      assert.equal(seenNormalizedWords.has(normWord), false, `Duplicate normalized headword #${item[0]} ${item[1]}`);
      seenNormalizedWords.add(normWord);
      const parsed = parseWordEntry(item);
      assert.ok(parsed.posTags.length >= 1, `Missing POS for #${item[0]} ${item[1]}`);
      assert.ok(parsed.enClean.length > 0, `Empty enClean for #${item[0]} ${item[1]}`);
      assert.equal(
        /[aeo]with\b/i.test(parsed.enClean) && !/\b(?:here|there|where|forth|out)with\b/i.test(parsed.enClean),
        false,
        `Unfixed OCR "with" typo for #${item[0]} ${item[1]}: ${parsed.enClean}`
      );
      if (/[?!]/.test(parsed.enClean)) {
        assert.ok(
          allowedQorExWords.has(item[1]),
          `Leaked inline question/exclamation sentence for #${item[0]} ${item[1]}: ${parsed.enClean}`
        );
      }
      assert.equal(
        /[a-z]\s+[A-Z][a-z]+\s+[a-z]+\s+[a-z]+,\s+[A-Z]/.test(parsed.enClean),
        false,
        `Leaked inline example sentence for #${item[0]} ${item[1]}: ${parsed.enClean}`
      );
      const rawJoined = [item[4], item[5], item[6], item[7], item[8]].filter(Boolean).join(' ');
      assert.equal(
        /Ê|wala\?y|&quot;|Sultihi salamin|Nag-taxi siya papunta sa museo/i.test(rawJoined),
        false,
        `Corrupted artifact found in #${item[0]} ${item[1]}`
      );
      if (item[6] && item[7]) {
        assert.notEqual(item[6], item[7], `Duplicate S1/S2 in #${item[0]} ${item[1]}`);
      }
    }

    const s = parseSampleSentence('   ');
    assert.equal(s, null);
  });

  it('parses bilingual ceb || en || tl format and 3-sentence tuples, verifying #4 ug and all Core Top 100 entries', () => {
    const bi = parseSampleSentence(
      'Kape ug pan ang among pamahaw kada buntag. || Coffee and bread are our breakfast every morning. || Kape at tinapay ang aming almusal tuwing umaga.'
    );
    assert.ok(bi);
    assert.equal(bi.ceb, 'Kape ug pan ang among pamahaw kada buntag.');
    assert.equal(bi.en, 'Coffee and bread are our breakfast every morning.');
    assert.equal(bi.tl, 'Kape at tinapay ang aming almusal tuwing umaga.');
    assert.equal(bi.translation, 'Coffee and bread are our breakfast every morning.');
    assert.equal(bi.translationLang, 'English');

    const html = fs.readFileSync('public/index.html', 'utf8');
    const m = html.match(/const VOCAB_GZ_B64 = "([^"]+)";/);
    assert.ok(m, 'VOCAB_GZ_B64 must exist');
    const vocab = JSON.parse(zlib.gunzipSync(Buffer.from(m[1], 'base64')).toString('utf8'));

    // Verify Rank #4 "ug" specifically: conjunction "and" / "at", 3 bilingual sentences, never "ng"
    const ug = parseWordEntry(vocab[3]);
    assert.equal(ug.rank, 4);
    assert.equal(ug.word, 'ug');
    assert.equal(ug.enClean, 'and');
    assert.equal(ug.tlClean, 'at');
    assert.equal(ug.sentences.length, 3);
    for (const sent of ug.sentences) {
      assert.ok(sent.en && /\band\b/i.test(sent.en), `Expected English "and" in ug sentence: ${sent.en}`);
      assert.ok(sent.tl && /\bat\b/i.test(sent.tl), `Expected Tagalog "at" in ug sentence: ${sent.tl}`);
      assert.equal(/\bMiinum ug\b|\bGaatubang ug\b/i.test(sent.ceb), false);
    }

    // Verify ALL 100 Core Top-100 words have 3 bilingual EN+TL sentences
    for (let i = 0; i < 100; i++) {
      const parsed = parseWordEntry(vocab[i]);
      assert.equal(parsed.sentences.length, 3, `Expected 3 sentences for #${parsed.rank} ${parsed.word}`);
      for (const sent of parsed.sentences) {
        assert.ok(sent.ceb && sent.en && sent.tl, `Missing bilingual translation in #${parsed.rank} ${parsed.word}`);
      }
    }

    const byWord = new Map<string, (typeof vocab)[number]>();
    for (const entry of vocab) {
      byWord.set(String(entry[1]).toLowerCase(), entry);
    }

    // Verify audited entries across the bank still have 3 bilingual EN+TL sentences
    const auditedWords = ['gihapon', 'lamang', 'unsay', 'puti', 'tuna', 'seguro', 'par', 'natabunan'];
    for (const w of auditedWords) {
      const entry = byWord.get(w);
      assert.ok(entry, `Audited word "${w}" must exist`);
      const parsed = parseWordEntry(entry);
      assert.equal(parsed.sentences.length, 3, `Expected 3 sentences for audited "${w}"`);
      for (const sent of parsed.sentences) {
        assert.ok(sent.ceb && sent.en && sent.tl, `Missing bilingual translation in audited "${w}"`);
      }
    }

    // Verify daily-life additions (both promoted shared loanwords and pure Cebuano entries) have Tagalog glosses + 3 bilingual EN+TL sentences
    const addedSpotChecks = [
      'lagi', 'simbako', 'buyag', 'intawn', 'pasensya', 'kilumkilom', 'meryenda',
      'kutsara', 'dentista', 'kamagulangan', 'taksi', 'pisara', 'kompyuter', 'respeto',
      'ulanon', 'lapokon', 'batoon', 'barangay', 'tulay', 'kumbira',
    ];
    for (const w of addedSpotChecks) {
      const entry = byWord.get(w);
      assert.ok(entry, `Added daily-life word "${w}" must exist`);
      const parsed = parseWordEntry(entry);
      assert.ok(parsed.tlClean.length > 0 && !parsed.tlIsEnglishFallback, `Missing Tagalog gloss for "${w}"`);
      assert.equal(parsed.sentences.length, 3, `Expected 3 sentences for "${w}"`);
      for (const sent of parsed.sentences) {
        assert.ok(sent.ceb && sent.en && sent.tl, `Missing bilingual EN+TL translation in "${w}"`);
      }
    }
  });
});
