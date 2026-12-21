import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { parseVocabData } from '@vocab-builder/core';

import { completeLine } from '../src/cli.ts';
import { createHarness, type Harness } from './helpers.ts';

let h: Harness;
beforeEach(async () => {
  h = await createHarness();
  await h.run(['add', 'strife', '-d', 'Bitter conflict.']);
  await h.run(['add', 'apt', '-d', 'Fitting.']);
});
afterEach(() => h.cleanup());

const savedWords = async (path = h.dataPath) =>
  Object.values(parseVocabData(await readFile(path, 'utf8')).words)
    .map((w) => w.word)
    .sort();

describe('export', () => {
  it('prints the list in the shared format when no file is given', async () => {
    for (const args of [['export'], ['export', '-']]) {
      const result = await h.run(args);
      assert.equal(result.code, 0);
      assert.deepEqual(Object.values(parseVocabData(result.stdout).words).map((w) => w.word).sort(), ['apt', 'strife']);
    }
  });

  it('writes a file, refusing to overwrite without -f', async () => {
    const file = join(h.dir, 'backup', 'words.json');
    const first = await h.run(['export', file]);
    assert.equal(first.code, 0);
    assert.match(first.stdout, /Exported 2 words to .*backup\/words\.json/);
    assert.deepEqual(await savedWords(file), ['apt', 'strife']);
    const again = await h.run(['export', file]);
    assert.equal(again.code, 1);
    assert.match(again.stderr, /already exists\. Use -f/);
    assert.equal((await h.run(['export', file, '-f'])).code, 0);
  });

  it('expands ~/ (typed in the prompt, where no shell does it)', async () => {
    assert.equal((await h.run(['export', '~/home-backup.json'])).code, 0);
    assert.deepEqual(await savedWords(join(h.dir, 'home-backup.json')), ['apt', 'strife']);
  });
});

describe('import', () => {
  async function exportFile(words: [string, string][], name = 'other.json') {
    const other = await createHarness();
    try {
      for (const [word, definition] of words) await other.run(['add', word, '-d', definition]);
      await other.run(['quiz'], { interactive: true, answers: [null] }); // no-op; stats stay 0
      const file = join(h.dir, name);
      await writeFile(file, await readFile(other.dataPath, 'utf8'));
      return file;
    } finally {
      await other.cleanup();
    }
  }

  it('adds new words and skips ones already in the list', async () => {
    const file = await exportFile([
      ['laconic', 'Using few words.'],
      ['strife', 'A different definition.'],
    ]);
    const result = await h.run(['im', file]);
    assert.equal(result.code, 0, result.stderr);
    assert.match(result.stdout, /Imported 1 new word from/);
    assert.match(result.stdout, /Skipped 1 word already in your list: strife/);
    assert.deepEqual(await savedWords(), ['apt', 'laconic', 'strife']);
    const strife = Object.values(parseVocabData(await readFile(h.dataPath, 'utf8')).words).find((w) => w.word === 'strife');
    assert.equal(strife?.definition, 'Bitter conflict.', 'existing entry kept');
  });

  it('keeps imported stats, notes and dates', async () => {
    const file = join(h.dir, 'stats.json');
    await writeFile(
      file,
      JSON.stringify({
        state: {
          words: {
            z1: { id: 'z1', word: 'zeal', definition: 'Great energy.', note: 'n', source: 'api', createdAt: 42, stats: { correctCount: 3, incorrectCount: 2 } },
          },
        },
        version: 0,
      }),
    );
    await h.run(['import', file]);
    const zeal = Object.values(parseVocabData(await readFile(h.dataPath, 'utf8')).words).find((w) => w.word === 'zeal')!;
    assert.deepEqual([zeal.note, zeal.createdAt, zeal.stats], ['n', 42, { correctCount: 3, incorrectCount: 2 }]);
  });

  it('--replace swaps the whole list after confirming', async () => {
    const file = await exportFile([['laconic', 'Using few words.']]);
    assert.equal((await h.run(['import', file, '--replace'])).code, 1, 'non-interactive needs --yes');
    assert.equal((await h.run(['import', file, '--replace'], { interactive: true, answers: ['n'] })).code, 1);
    assert.deepEqual(await savedWords(), ['apt', 'strife']);
    const replaced = await h.run(['import', file, '--replace'], { interactive: true, answers: ['y'] });
    assert.match(replaced.stdout, /Replaced your list with 1 word/);
    assert.deepEqual(await savedWords(), ['laconic']);
  });

  it('reports missing and invalid files without touching the list', async () => {
    assert.match((await h.run(['import', join(h.dir, 'nope.json')])).stderr, /no such file/);
    const bad = join(h.dir, 'bad.json');
    await writeFile(bad, '{"words":{}}');
    assert.match((await h.run(['import', bad])).stderr, /Not a Vocab Builder word list/);
    assert.deepEqual(await savedWords(), ['apt', 'strife']);
  });

  it('round-trips through export and import', async () => {
    const file = join(h.dir, 'round.json');
    await h.run(['export', file]);
    const fresh = await createHarness();
    try {
      assert.equal((await fresh.run(['import', file])).code, 0);
      assert.deepEqual(await savedWords(fresh.dataPath), ['apt', 'strife']);
    } finally {
      await fresh.cleanup();
    }
  });
});

describe('file completion', () => {
  it('lists paths in the prompt, and tells shell scripts to complete files themselves', async () => {
    await mkdir(join(h.dir, 'backups'));
    await writeFile(join(h.dir, 'backup.json'), '');
    await writeFile(join(h.dir, '.hidden.json'), '');
    assert.deepEqual(await completeLine(['import'], 'back', h.io(), h.deps), ['backup.json', 'backups/']);
    assert.deepEqual(await completeLine(['export'], '', h.io(), h.deps), ['backup.json', 'backups/', 'words.json']);
    assert.deepEqual(await completeLine(['export'], '.h', h.io(), h.deps), ['.hidden.json']);
    assert.equal((await h.run(['__complete', '--', 'import', 'back'])).stdout, '__files__\n');
    assert.equal((await h.run(['__complete', '--', '--data', ''])).stdout, '__files__\n');
  });
});
