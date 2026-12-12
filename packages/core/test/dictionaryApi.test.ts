import assert from 'node:assert/strict';
import { afterEach, describe, it, mock } from 'node:test';

import { lookupWord } from '../src/dictionaryApi.ts';

function respondWith(body: unknown, status = 200) {
  return mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify(body), { status }));
}

afterEach(() => mock.restoreAll());

describe('lookupWord', () => {
  it('maps the API response to meanings and a preferred definition', async () => {
    const fetchMock = respondWith({
      word: 'strife',
      entries: [
        {
          partOfSpeech: 'noun',
          pronunciations: [{ type: 'ipa' }, { type: 'ipa', text: '/stɹaɪf/' }],
          senses: [
            { definition: 'Bitter conflict.', examples: ['civil strife'], synonyms: ['discord'] },
            { definition: '' },
          ],
        },
        { partOfSpeech: 'verb', senses: [] },
      ],
    });

    const result = await lookupWord('  Strife ');
    assert.equal(fetchMock.mock.callCount(), 1);
    assert.match(String(fetchMock.mock.calls[0].arguments[0]), /\/entries\/en\/strife$/);
    assert.deepEqual(result, {
      status: 'found',
      word: 'strife',
      partOfSpeech: 'noun',
      definition: 'Bitter conflict.',
      example: 'civil strife',
      synonyms: ['discord'],
      antonyms: [],
      phonetic: '/stɹaɪf/',
      meanings: [
        {
          partOfSpeech: 'noun',
          definitions: [{ definition: 'Bitter conflict.', example: 'civil strife', synonyms: ['discord'], antonyms: [] }],
        },
      ],
    });
  });

  it('reports not_found for an empty entries list', async () => {
    respondWith({ word: 'qwxz', entries: [] });
    assert.deepEqual(await lookupWord('qwxz'), { status: 'not_found' });
  });

  it('reports HTTP errors', async () => {
    respondWith({}, 500);
    const result = await lookupWord('word');
    assert.equal(result.status, 'error');
  });

  it('retries once after a network failure', async () => {
    let calls = 0;
    mock.method(globalThis, 'fetch', async () => {
      calls++;
      if (calls === 1) throw new TypeError('network down');
      return new Response(JSON.stringify({ word: 'ok', entries: [{ partOfSpeech: 'adj', senses: [{ definition: 'Fine.' }] }] }));
    });
    const result = await lookupWord('ok');
    assert.equal(calls, 2);
    assert.equal(result.status, 'found');
  });

  it('rejects blank input without calling the API', async () => {
    const fetchMock = respondWith({});
    assert.equal((await lookupWord('   ')).status, 'error');
    assert.equal(fetchMock.mock.callCount(), 0);
  });
});
