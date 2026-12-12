import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { prefixMatches } from '../src/wordSuggestions.ts';

const words: string[] = JSON.parse(readFileSync(new URL('../data/englishWords.json', import.meta.url), 'utf8'));

describe('englishWords.json', () => {
  it('is non-empty, lowercase, and strictly sorted (required by the binary search)', () => {
    assert.ok(words.length > 100_000);
    for (let i = 0; i < words.length; i++) {
      assert.equal(words[i], words[i].toLowerCase(), `not lowercase: ${words[i]}`);
      if (i > 0) assert.ok(words[i - 1] < words[i], `out of order at ${i}: ${words[i - 1]} / ${words[i]}`);
    }
  });

  it('matches the old linear scan for sample prefixes', () => {
    for (const prefix of ['a', 'eph', 'manli', 'sharrow', 'ubiq', 'zz', 'qwxz']) {
      const linear = words.filter((word) => word.startsWith(prefix)).slice(0, 8);
      assert.deepEqual(prefixMatches(words, prefix), linear, prefix);
    }
  });
});
