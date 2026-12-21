import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { VocabWord } from '../src/types.ts';
import {
  addInputFromLookup,
  addWord,
  mergeWords,
  findByWord,
  getWord,
  normalizeWord,
  recordQuizResult,
  removeWord,
  restoreWord,
  updateWord,
  type WordMap,
} from '../src/vocabOps.ts';

function ids() {
  let n = 0;
  return () => `id-${++n}`;
}

const deps = () => ({ generateId: ids(), now: () => 1_000 });

function withWords(...entries: string[]): WordMap {
  const d = deps();
  let words: WordMap = {};
  for (const word of entries) {
    const result = addWord(words, { word, definition: `def of ${word}`, source: 'manual' }, d);
    assert.ok(result.ok);
    words = result.words;
  }
  return words;
}

describe('normalizeWord', () => {
  it('trims and lowercases', () => {
    assert.equal(normalizeWord('  Strife \n'), 'strife');
  });
});

describe('addWord', () => {
  it('stores a normalized entry with fresh stats', () => {
    const result = addWord({}, { word: '  Strife ', definition: ' Bitter conflict. ', partOfSpeech: 'noun', source: 'api' }, deps());
    assert.ok(result.ok);
    const expected: VocabWord = {
      id: 'id-1',
      word: 'strife',
      definition: 'Bitter conflict.',
      partOfSpeech: 'noun',
      phonetic: undefined,
      example: undefined,
      synonyms: undefined,
      antonyms: undefined,
      meanings: undefined,
      preferredMeaningIndex: undefined,
      preferredDefinitionIndex: undefined,
      source: 'api',
      createdAt: 1_000,
      stats: { correctCount: 0, incorrectCount: 0 },
    };
    assert.deepEqual(result.entry, expected);
    assert.deepEqual(result.words, { 'id-1': expected });
  });

  it('rejects duplicates regardless of case and whitespace, without changing the map', () => {
    const words = withWords('ephemeral');
    const result = addWord(words, { word: ' EPHEMERAL', definition: 'x', source: 'manual' }, deps());
    assert.equal(result.ok, false);
    assert.ok(!result.ok && result.existing.word === 'ephemeral');
  });

  it('does not mutate the input map', () => {
    const words = withWords('a');
    const snapshot = structuredClone(words);
    addWord(words, { word: 'b', definition: 'x', source: 'manual' }, { generateId: () => 'new' });
    assert.deepEqual(words, snapshot);
  });
});

describe('lookups', () => {
  it('findByWord matches normalized spelling', () => {
    const words = withWords('ubiquitous');
    assert.equal(findByWord(words, ' Ubiquitous ')?.id, 'id-1');
    assert.equal(findByWord(words, 'other'), undefined);
    assert.equal(findByWord(words, '   '), undefined);
  });

  it('getWord ignores Object.prototype keys', () => {
    const words = withWords('a');
    for (const key of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
      assert.equal(getWord(words, key), undefined, key);
    }
    assert.equal(getWord(words, 'id-1')?.word, 'a');
  });
});

describe('removeWord / restoreWord', () => {
  it('removes and restores an entry intact (undo)', () => {
    let words = withWords('a', 'b');
    words = recordQuizResult(words, 'id-1', true);
    const { words: afterRemove, removed } = removeWord(words, 'id-1');
    assert.equal(removed?.word, 'a');
    assert.equal(getWord(afterRemove, 'id-1'), undefined);
    assert.ok(getWord(words, 'id-1'), 'input map unchanged');
    const restored = restoreWord(afterRemove, removed!);
    assert.deepEqual(restored, words);
  });

  it('returns the same map for an unknown or prototype id', () => {
    const words = withWords('a');
    assert.equal(removeWord(words, 'missing').words, words);
    assert.equal(removeWord(words, 'constructor').words, words);
  });
});

describe('updateWord', () => {
  it('applies edits to an existing word only', () => {
    const words = withWords('a');
    const updated = updateWord(words, 'id-1', { definition: 'new', note: 'remember' });
    assert.equal(updated['id-1'].definition, 'new');
    assert.equal(updated['id-1'].note, 'remember');
    assert.equal(words['id-1'].definition, 'def of a');
    assert.equal(updateWord(words, 'nope', { definition: 'x' }), words);
  });
});

describe('recordQuizResult', () => {
  it('counts correct and incorrect answers', () => {
    let words = withWords('a');
    words = recordQuizResult(words, 'id-1', true);
    words = recordQuizResult(words, 'id-1', false);
    words = recordQuizResult(words, 'id-1', true);
    assert.deepEqual(words['id-1'].stats, { correctCount: 2, incorrectCount: 1 });
    assert.equal(recordQuizResult(words, 'toString', true), words);
  });
});

describe('addInputFromLookup', () => {
  const found = {
    word: 'strife',
    phonetic: '/stɹaɪf/',
    meanings: [
      { partOfSpeech: 'noun', definitions: [{ definition: 'Bitter conflict.', example: 'civil strife', synonyms: ['discord'], antonyms: [] }] },
      { partOfSpeech: 'verb', definitions: [{ definition: 'To struggle.', synonyms: [], antonyms: ['yield'] }] },
    ],
  };

  it('maps the chosen definition and keeps all meanings', () => {
    assert.deepEqual(addInputFromLookup(found, 1, 0), {
      word: 'strife',
      definition: 'To struggle.',
      partOfSpeech: 'verb',
      phonetic: '/stɹaɪf/',
      example: undefined,
      synonyms: undefined,
      antonyms: ['yield'],
      meanings: found.meanings,
      preferredMeaningIndex: 1,
      preferredDefinitionIndex: 0,
      source: 'api',
    });
    assert.equal(addInputFromLookup(found)?.definition, 'Bitter conflict.');
  });

  it('returns null for a missing index', () => {
    assert.equal(addInputFromLookup(found, 5, 0), null);
    assert.equal(addInputFromLookup(found, 0, 3), null);
  });
});

describe('mergeWords', () => {
  const entry = (id: string, word: string, extra: Partial<VocabWord> = {}): VocabWord => ({
    id,
    word,
    definition: `def of ${word}`,
    source: 'manual',
    createdAt: 5,
    stats: { correctCount: 2, incorrectCount: 1 },
    ...extra,
  });

  it('adds new words with their stats and dates, skipping ones already in the list', () => {
    const words = withWords('strife'); // id-1
    const { words: merged, added, skipped } = mergeWords(
      words,
      [entry('x1', ' STRIFE '), entry('x2', 'Apt', { note: 'n' }), entry('x3', 'apt')],
      { generateId: () => 'new' },
    );
    assert.deepEqual(added.map((w) => [w.id, w.word, w.note, w.stats.correctCount, w.createdAt]), [['x2', 'apt', 'n', 2, 5]]);
    assert.deepEqual(skipped.map((w) => w.id), ['x1', 'x3']);
    assert.deepEqual(Object.keys(merged).sort(), ['id-1', 'x2']);
    assert.equal(merged['id-1'].definition, 'def of strife', 'existing entry untouched');
    assert.equal(Object.keys(words).length, 1, 'input not mutated');
  });

  it('gives an entry a fresh id when its id is taken by a different word', () => {
    let n = 0;
    const words = withWords('strife'); // id-1
    const { added } = mergeWords(words, [entry('id-1', 'apt')], { generateId: () => (n++ === 0 ? 'id-1' : 'fresh') });
    assert.equal(added[0].id, 'fresh');
  });

  it('skips blank words and stores prototype-key ids as own properties', () => {
    const { words, added, skipped } = mergeWords({}, [entry('a', '   '), entry('__proto__', 'odd')], { generateId: () => 'g' });
    assert.equal(skipped.length, 1);
    assert.equal(added[0].id, '__proto__');
    assert.ok(Object.hasOwn(words, '__proto__'));
  });
});
