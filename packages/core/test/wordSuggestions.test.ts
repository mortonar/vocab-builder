import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createSuggester, lowerBound, prefixMatches, withTypedWord } from '../src/wordSuggestions.ts';

const words = ['apple', 'apply', 'apt', 'banana', 'band', 'bandana', 'can'];

describe('lowerBound', () => {
  it('finds the first entry >= the prefix', () => {
    assert.equal(lowerBound(words, 'a'), 0);
    assert.equal(lowerBound(words, 'apt'), 2);
    assert.equal(lowerBound(words, 'b'), 3);
    assert.equal(lowerBound(words, 'zzz'), words.length);
    assert.equal(lowerBound([], 'a'), 0);
  });
});

describe('prefixMatches', () => {
  it('returns the contiguous run of matches in list order', () => {
    assert.deepEqual(prefixMatches(words, 'ap'), ['apple', 'apply', 'apt']);
    assert.deepEqual(prefixMatches(words, 'band'), ['band', 'bandana']);
  });

  it('normalizes case and whitespace', () => {
    assert.deepEqual(prefixMatches(words, '  BAN '), ['banana', 'band', 'bandana']);
  });

  it('respects the limit', () => {
    assert.deepEqual(prefixMatches(words, 'a', 2), ['apple', 'apply']);
    assert.deepEqual(prefixMatches(words, 'a', 0), []);
  });

  it('returns nothing for an empty prefix or no match', () => {
    assert.deepEqual(prefixMatches(words, '   '), []);
    assert.deepEqual(prefixMatches(words, 'x'), []);
  });
});

describe('withTypedWord', () => {
  it('offers a typed word that is missing from the list first', () => {
    const matches = prefixMatches(['empathetic', 'empathic', 'empathy'], 'empath');
    assert.deepEqual(withTypedWord(matches, 'empath'), ['empath', 'empathetic', 'empathic', 'empathy']);
  });

  it('offers the typed word even when nothing else matches', () => {
    assert.deepEqual(withTypedWord([], 'doomscroll'), ['doomscroll']);
  });

  it('leaves the list alone when it already starts with the typed word', () => {
    assert.deepEqual(withTypedWord(['band', 'bandana'], 'band'), ['band', 'bandana']);
  });

  it('normalizes case and whitespace and does not duplicate', () => {
    assert.deepEqual(withTypedWord(['apple', 'apt'], '  APT '), ['apt', 'apple']);
  });

  it('keeps within the limit', () => {
    assert.deepEqual(withTypedWord(['ab', 'abc', 'abd'], 'a', 2), ['a', 'ab']);
    assert.deepEqual(withTypedWord(['ab'], 'a', 0), []);
  });

  it('accepts inner hyphens and apostrophes but not other input', () => {
    assert.deepEqual(withTypedWord([], "o'clock"), ["o'clock"]);
    assert.deepEqual(withTypedWord([], 'well-being'), ['well-being']);
    assert.deepEqual(withTypedWord([], ''), []);
    assert.deepEqual(withTypedWord([], 'two words'), []);
    assert.deepEqual(withTypedWord(['abc'], 'ab1'), ['abc']);
    assert.deepEqual(withTypedWord([], 'ab-'), []);
  });
});

describe('createSuggester', () => {
  it('loads the list once and reuses it', async () => {
    let loads = 0;
    const suggester = createSuggester(async () => {
      loads++;
      return words;
    });
    suggester.preload();
    assert.deepEqual(await suggester.suggest('ca'), ['can']);
    assert.deepEqual(await suggester.suggest('app'), ['apple', 'apply']);
    assert.equal(loads, 1);
  });

  it('does not load the list for an empty prefix', async () => {
    let loads = 0;
    const suggester = createSuggester(async () => {
      loads++;
      return words;
    });
    assert.deepEqual(await suggester.suggest(''), []);
    assert.equal(loads, 0);
  });

  it('retries after a failed load', async () => {
    let attempt = 0;
    const suggester = createSuggester(async () => {
      attempt++;
      if (attempt === 1) throw new Error('offline');
      return words;
    });
    await assert.rejects(suggester.suggest('a'), /offline/);
    assert.deepEqual(await suggester.suggest('apt'), ['apt']);
  });
});
