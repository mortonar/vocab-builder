import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  migrateVocabData,
  parseVocabData,
  serializeVocabData,
  VOCAB_DATA_VERSION,
  VocabDataError,
} from '../src/vocabData.ts';

// What the app's zustand persist middleware writes to AsyncStorage today.
const appStorageJson = JSON.stringify({
  state: {
    words: {
      'a1b2': {
        id: 'a1b2',
        word: 'ephemeral',
        definition: 'Lasting for a very short time.',
        partOfSpeech: 'adjective',
        source: 'manual',
        createdAt: 1765000000000,
        stats: { correctCount: 3, incorrectCount: 1 },
      },
      'c3d4': {
        id: 'c3d4',
        word: 'strife',
        definition: 'Bitter conflict.',
        phonetic: '/stɹaɪf/',
        synonyms: ['discord'],
        antonyms: [],
        meanings: [{ partOfSpeech: 'noun', definitions: [{ definition: 'Bitter conflict.', synonyms: [], antonyms: [] }] }],
        preferredMeaningIndex: 0,
        preferredDefinitionIndex: 0,
        source: 'api',
        createdAt: 1765000001000,
        stats: { correctCount: 0, incorrectCount: 0 },
      },
    },
  },
  version: 0,
});

describe('parseVocabData', () => {
  it("reads the app's stored format unchanged", () => {
    const data = parseVocabData(appStorageJson);
    assert.deepEqual(data, JSON.parse(appStorageJson).state);
  });

  it('round-trips through serializeVocabData', () => {
    const data = parseVocabData(appStorageJson);
    const text = serializeVocabData(data, 2);
    assert.equal(JSON.parse(text).version, VOCAB_DATA_VERSION);
    assert.deepEqual(parseVocabData(text), data);
  });

  it('treats a missing version as 0', () => {
    assert.deepEqual(parseVocabData('{"state":{"words":{}}}'), { words: {} });
  });

  it('rejects invalid JSON, wrong shapes and newer versions', () => {
    assert.throws(() => parseVocabData('not json'), VocabDataError);
    assert.throws(() => parseVocabData('[]'), VocabDataError);
    assert.throws(() => parseVocabData('{"words":{}}'), VocabDataError);
    assert.throws(() => parseVocabData('{"state":{}}'), /missing its "words"/);
    assert.throws(() => parseVocabData(`{"state":{"words":{}},"version":${VOCAB_DATA_VERSION + 1}}`), /newer version/);
    assert.throws(() => parseVocabData('{"state":{"words":{}},"version":"1"}'), VocabDataError);
  });
});

describe('migrateVocabData', () => {
  it('drops unusable entries, fills defaults and re-keys by id', () => {
    const data = migrateVocabData(
      {
        words: {
          wrongKey: { id: 'k1', word: 'valid', definition: 'ok', source: 'weird', stats: { correctCount: -1 } },
          noDef: { id: 'k2', word: 'x' },
          blank: { id: 'k3', word: '  ', definition: 'x' },
          notObject: 'nope',
          badExtras: { id: 'k4', word: 'y', definition: 'd', synonyms: ['a', 3], createdAt: 'yesterday', preferredMeaningIndex: -2 },
        },
      },
      0,
    );
    assert.deepEqual(data, {
      words: {
        k1: { id: 'k1', word: 'valid', definition: 'ok', source: 'manual', createdAt: 0, stats: { correctCount: 0, incorrectCount: 0 } },
        k4: { id: 'k4', word: 'y', definition: 'd', synonyms: ['a'], source: 'manual', createdAt: 0, stats: { correctCount: 0, incorrectCount: 0 } },
      },
    });
  });

  it('keeps an entry whose id is a prototype key as an own property', () => {
    const data = migrateVocabData(JSON.parse('{"words":{"x":{"id":"__proto__","word":"w","definition":"d"}}}'), 0);
    assert.ok(Object.hasOwn(data.words, '__proto__'));
    assert.equal(Object.getPrototypeOf(data.words), Object.prototype);
  });
});
