import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  createSuggester,
  createWordCheck,
  lowerBound,
  normalizeTypedWord,
  prefixMatches,
  withTypedWord,
} from '../src/wordSuggestions.ts';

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

describe('normalizeTypedWord', () => {
  it('accepts single words, with inner hyphens or apostrophes', () => {
    assert.equal(normalizeTypedWord('  Empath '), 'empath');
    assert.equal(normalizeTypedWord("o'clock"), "o'clock");
    assert.equal(normalizeTypedWord('well-being'), 'well-being');
  });

  it('rejects anything else', () => {
    for (const input of ['', '   ', 'two words', 'ab1', 'ab-', "'ab"]) {
      assert.equal(normalizeTypedWord(input), null, input);
    }
  });
});

describe('withTypedWord', () => {
  it('puts the word first', () => {
    const matches = prefixMatches(['empathetic', 'empathic', 'empathy'], 'empath');
    assert.deepEqual(withTypedWord(matches, 'empath'), ['empath', 'empathetic', 'empathic', 'empathy']);
    assert.deepEqual(withTypedWord([], 'doomscroll'), ['doomscroll']);
  });

  it('leaves the list alone when it already starts with the word', () => {
    assert.deepEqual(withTypedWord(['band', 'bandana'], 'band'), ['band', 'bandana']);
  });

  it('does not duplicate, and keeps within the limit', () => {
    assert.deepEqual(withTypedWord(['apple', 'apt'], '  APT '), ['apt', 'apple']);
    assert.deepEqual(withTypedWord(['ab', 'abc', 'abd'], 'a', 2), ['a', 'ab']);
    assert.deepEqual(withTypedWord(['ab'], 'a', 0), []);
  });

  it('ignores input that is not a word', () => {
    assert.deepEqual(withTypedWord(['abc'], 'ab1'), ['abc']);
  });
});

describe('createWordCheck', () => {
  it('checks each word once', async () => {
    const calls: string[] = [];
    const isWord = createWordCheck(async (word) => {
      calls.push(word);
      return word === 'empath';
    });
    assert.equal(await isWord('empath'), true);
    assert.equal(await isWord('empath'), true);
    assert.equal(await isWord('empathx'), false);
    assert.equal(await isWord('empathx'), false);
    assert.deepEqual(calls, ['empath', 'empathx']);
  });

  it('shares an in-flight check', async () => {
    let calls = 0;
    const isWord = createWordCheck(async () => {
      calls++;
      return true;
    });
    assert.deepEqual(await Promise.all([isWord('a'), isWord('a')]), [true, true]);
    assert.equal(calls, 1);
  });

  it('treats an unknown answer or a failure as "no" and checks again later', async () => {
    const answers: (boolean | undefined | Error)[] = [undefined, new Error('offline'), true];
    let calls = 0;
    const isWord = createWordCheck(async () => {
      const answer = answers[calls++];
      if (answer instanceof Error) throw answer;
      return answer;
    });
    assert.equal(await isWord('empath'), false);
    assert.equal(await isWord('empath'), false);
    assert.equal(await isWord('empath'), true);
    assert.equal(await isWord('empath'), true);
    assert.equal(calls, 3);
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
