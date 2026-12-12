import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createSuggester, lowerBound, prefixMatches } from '../src/wordSuggestions.ts';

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
