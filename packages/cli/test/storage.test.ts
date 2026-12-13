import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';

import { parseVocabData } from '@vocab-builder/core';

import { FileVocabStorage, StorageError } from '../src/storage.ts';

const dir = await mkdtemp(join(tmpdir(), 'vocab-storage-test-'));
after(() => rm(dir, { recursive: true, force: true }));

const word = {
  id: 'a',
  word: 'apt',
  definition: 'Appropriate.',
  source: 'manual' as const,
  createdAt: 1,
  stats: { correctCount: 0, incorrectCount: 0 },
};

describe('FileVocabStorage', () => {
  it('returns null when there is no file yet', async () => {
    assert.equal(await new FileVocabStorage(join(dir, 'none.json')).load(), null);
  });

  it('creates directories and round-trips in the shared format, leaving no temp files', async () => {
    const path = join(dir, 'nested', 'deeper', 'words.json');
    const storage = new FileVocabStorage(path);
    await storage.save({ words: { a: word } });
    assert.deepEqual(await storage.load(), { words: { a: word } });
    assert.deepEqual(parseVocabData(await readFile(path, 'utf8')), { words: { a: word } });
    assert.deepEqual(await readdir(join(dir, 'nested', 'deeper')), ['words.json']);
  });

  it('refuses to load a corrupt file instead of treating it as empty', async () => {
    const path = join(dir, 'corrupt.json');
    await writeFile(path, '{ not json');
    await assert.rejects(new FileVocabStorage(path).load(), StorageError);
  });
});
