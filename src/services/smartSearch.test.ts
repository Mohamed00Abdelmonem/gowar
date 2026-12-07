import test from 'node:test';
import assert from 'node:assert/strict';
import {
  damerauLevenshtein,
  isSmartMatch,
  normalizeSearchText,
  scoreSmartMatch,
} from './smartSearch.ts';

test('normalizeSearchText normalizes Arabic alef, teh marbuta, alef maksura, diacritics, and digits', () => {
  assert.equal(normalizeSearchText('أَرْز الضُحى ١ كجم'), 'ارز الضحي 1 كجم');
  assert.equal(normalizeSearchText('جبنة السعادة'), 'جبنه السعاده');
  assert.equal(normalizeSearchText('  Juhayna-Milk! '), 'juhayna milk');
});

test('damerauLevenshtein handles substitutions and adjacent transpositions', () => {
  assert.equal(damerauLevenshtein('السعاده', 'السعادم'), 1);
  assert.equal(damerauLevenshtein('السعاده', 'الاسعاده'), 1);
  assert.equal(damerauLevenshtein('milk', 'mlik'), 1);
});

test('isSmartMatch matches Arabic typos like السعادم -> كشك السعادة', () => {
  assert.equal(isSmartMatch('السعادم', ['كشك السعادة', 'El Saada Kiosk']), true);
  assert.equal(isSmartMatch('سعاده', ['كشك السعادة']), true);
  assert.equal(isSmartMatch('الاخلاص', ['سوبر ماركت الإخلاص']), true);
  assert.equal(isSmartMatch('ارز', ['أرز الضحى مصري فاخر ١ كجم']), true);
  assert.equal(isSmartMatch('جهينة لبن', ['لبن جهينة كامل الدسم ١ لتر']), true);
  assert.equal(isSmartMatch('حليب', ['لبن جهينة كامل الدسم ١ لتر']), true);
});

test('isSmartMatch rejects unrelated queries and short false positives', () => {
  assert.equal(isSmartMatch('السعادم', ['ماركت البركة', 'El Baraka Market']), false);
  assert.equal(isSmartMatch('شوكولاتة', ['لبن جهينة كامل الدسم ١ لتر']), false);
});

test('scoreSmartMatch ranks exact/prefix matches higher than fuzzy matches', () => {
  const exactScore = scoreSmartMatch('السعادة', ['كشك السعادة']);
  const fuzzyScore = scoreSmartMatch('السعادم', ['كشك السعادة']);
  assert.ok(exactScore > fuzzyScore);
  assert.ok(fuzzyScore > 0);
});
