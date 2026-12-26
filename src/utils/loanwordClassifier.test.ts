import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import {
  classifySharedLoanword,
  reorderVocabLoanwordsEarlier,
  type VocabTuple,
} from './loanwordClassifier';

function loadEmbeddedVocab(): VocabTuple[] {
  const html = fs.readFileSync('public/index.html', 'utf8');
  const m = html.match(/const VOCAB_GZ_B64 = "([^"]+)";/);
  assert.ok(m, 'VOCAB_GZ_B64 must exist');
  return JSON.parse(zlib.gunzipSync(Buffer.from(m[1], 'base64')).toString('utf8')) as VocabTuple[];
}

describe('loanwordClassifier & curriculum ordering', () => {
  it('identifies Spanish/English loanwords used in Tagalog while keeping pure Cebuano and Cebuano-only loans distinct', () => {
    // Shared Spanish/English loanwords used in Tagalog -> MUST be true
    assert.equal(
      classifySharedLoanword([4995, 'kompyuter', 3, 3, '(n) computer', 'kompyuter']).isSharedLoanword,
      true
    );
    assert.equal(
      classifySharedLoanword([5000, 'respeto', 3, 3, '(n) respect', 'respeto / paggalang']).isSharedLoanword,
      true
    );
    assert.equal(
      classifySharedLoanword([4716, 'meryenda', 3, 3, '(n) snack', 'meryenda']).isSharedLoanword,
      true
    );
    assert.equal(
      classifySharedLoanword([3006, 'eskrip', 5, 2, '(n) script of a movie or play', 'iskrip']).isSharedLoanword,
      true
    );
    assert.equal(
      classifySharedLoanword([2001, 'pakete', 5, 2, '(n) package', 'balot']).isSharedLoanword,
      true
    );

    // Cebuano-only loanwords NOT used in Tagalog (or false friends) -> MUST be false
    assert.equal(
      classifySharedLoanword([4719, 'ahos', 3, 3, '(n) garlic', 'bawang']).isSharedLoanword,
      false
    );
    assert.equal(
      classifySharedLoanword([4791, 'yawi', 3, 3, '(n) key', 'susi']).isSharedLoanword,
      false
    );
    assert.equal(
      classifySharedLoanword([4771, 'karsones', 3, 3, '(n) pants', 'pantalon']).isSharedLoanword,
      false
    );
    assert.equal(
      classifySharedLoanword([4985, 'alkansi', 3, 3, '(adj/n) at a financial loss', 'lugi']).isSharedLoanword,
      false
    );

    // Pure / native Cebuano words & homographs -> MUST be false
    assert.equal(
      classifySharedLoanword([4694, 'lagi', 3, 3, '(part) indeed', 'nga / oo nga']).isSharedLoanword,
      false
    );
    assert.equal(
      classifySharedLoanword([4695, 'simbako', 3, 3, '(intj) God forbid', 'huwag naman sana']).isSharedLoanword,
      false
    );
    assert.equal(
      classifySharedLoanword([4702, 'kilumkilom', 3, 3, '(n) dusk', 'takipsilim']).isSharedLoanword,
      false
    );
    assert.equal(
      classifySharedLoanword([4825, 'kamagulangan', 3, 3, '(n) eldest child', 'panganay']).isSharedLoanword,
      false
    );
    assert.equal(
      classifySharedLoanword([342, 'inyong', 50, 20, '(pron) your', 'inyong']).isSharedLoanword,
      false
    );
    assert.equal(
      classifySharedLoanword([2384, 'date', 5, 2, '(n) kind of small blister', 'tipo / atay']).isSharedLoanword,
      false
    );
  });

  it('places all Spanish/English loanwords shared with Tagalog in earlier units (Units 1-4) and zero in Units 5-6', () => {
    const vocab = loadEmbeddedVocab();
    assert.equal(vocab.length, 5000);

    // Units 1-2 (#1-#300) remain core grammar & foundation
    assert.equal(vocab[0][1], 'sa');
    assert.equal(vocab[3][1], 'ug');

    // Zero shared Spanish/English loanwords remain in Units 5 & 6 (#1501-#5000)
    const remainingInLaterUnits = vocab
      .slice(1500)
      .filter((row) => classifySharedLoanword(row).isSharedLoanword);
    assert.equal(
      remainingInLaterUnits.length,
      0,
      `Found shared Spanish/English loanwords still in Units 5-6: ${remainingInLaterUnits
        .slice(0, 15)
        .map((r) => `#${r[0]} ${r[1]}`)
        .join(', ')}`
    );

    // Spot-check key promoted loanwords now sit in Units 3-4 (rank <= 1500)
    const rankByWord = new Map<string, number>();
    for (const row of vocab) {
      rankByWord.set(row[1].toLowerCase(), row[0]);
    }
    const mustBeEarlier = [
      'kompyuter',
      'respeto',
      'pasensya',
      'meryenda',
      'kutsara',
      'dentista',
      'taksi',
      'trapik',
      'pisara',
      'klase',
      'eksamen',
      'abogado',
      'eskrip',
      'hamon',
      'pakete',
      'seguro',
      'signal',
      'pelikula',
      'botika',
      'tradisyon',
    ];
    for (const w of mustBeEarlier) {
      const r = rankByWord.get(w);
      assert.ok(r && r >= 301 && r <= 1500, `Expected shared loanword "${w}" in Units 3-4 (#301-#1500), got #${r}`);
    }

    // Spot-check pure Cebuano & Cebuano-only words remain after shared loanwords (Units 5-6)
    const mustBeLater = ['kilumkilom', 'kamagulangan', 'kinamanghoran', 'taligsik', 'ahos', 'yawi', 'karsones', 'kumbira'];
    for (const w of mustBeLater) {
      const r = rankByWord.get(w);
      assert.ok(r && r > 1500, `Expected pure/Cebuano-only word "${w}" in Units 5-6 (#1501-#5000), got #${r}`);
    }

    // Reordering is idempotent
    const secondPass = reorderVocabLoanwordsEarlier(vocab, 300);
    assert.deepEqual(
      secondPass.reordered.map((r) => r[1]),
      vocab.map((r) => r[1])
    );
  });

  it('removes frequency count and literature count displays from public/index.html UI', () => {
    const html = fs.readFileSync('public/index.html', 'utf8');
    assert.equal(html.includes('Corpus Usage'), false, 'Corpus Usage block should be removed');
    assert.equal(html.includes('/1k texts'), false, 'Literature count (/1k texts) should be removed');
    assert.equal(html.includes('occ.toLocaleString()'), false, 'Frequency occurrence count should be removed from quiz badge');
    assert.equal(html.includes('22,753&times;'), false, 'Placeholder frequency count should be removed');
  });
});
