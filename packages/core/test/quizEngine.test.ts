import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { chunkIntoBatches, shuffle } from '../src/quizEngine.ts';

describe('shuffle', () => {
  it('returns a permutation without mutating the input', () => {
    const input = [1, 2, 3, 4, 5, 6, 7, 8];
    const copy = [...input];
    const result = shuffle(input);
    assert.deepEqual(input, copy);
    assert.deepEqual([...result].sort((a, b) => a - b), copy);
  });
});

describe('chunkIntoBatches', () => {
  it('splits into batches of the given size', () => {
    assert.deepEqual(chunkIntoBatches([1, 2, 3, 4, 5, 6, 7, 8], 4), [
      [1, 2, 3, 4],
      [5, 6, 7, 8],
    ]);
    assert.deepEqual(chunkIntoBatches([1, 2, 3, 4, 5, 6], 4), [
      [1, 2, 3, 4],
      [5, 6],
    ]);
  });

  it('folds a trailing single item into the previous batch', () => {
    assert.deepEqual(chunkIntoBatches([1, 2, 3, 4, 5], 4), [[1, 2, 3, 4, 5]]);
  });

  it('keeps a lone item when it is the only batch', () => {
    assert.deepEqual(chunkIntoBatches([1], 4), [[1]]);
    assert.deepEqual(chunkIntoBatches([], 4), []);
  });
});
