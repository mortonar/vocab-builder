import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { parseVocabData } from '@vocab-builder/core';

import { createHarness, type Harness } from './helpers.ts';

let h: Harness;
beforeEach(async () => {
  h = await createHarness();
});
afterEach(() => h.cleanup());

async function saved() {
  return Object.values(parseVocabData(await readFile(h.dataPath, 'utf8')).words);
}

describe('command resolution', () => {
  it('runs a command from a unique prefix', async () => {
    const result = await h.run(['lo', 'strife']);
    assert.equal(result.code, 0);
    assert.match(result.stdout, /strife/);
    assert.deepEqual(h.lookups, ['strife']);
  });

  it('rejects an ambiguous prefix with the candidates', async () => {
    const result = await h.run(['l', 'strife']);
    assert.equal(result.code, 2);
    assert.match(result.stderr, /ambiguous: list, lookup/);
    assert.deepEqual(h.lookups, []);
  });

  it('rejects unknown commands and options', async () => {
    assert.equal((await h.run(['frobnicate'])).code, 2);
    const bad = await h.run(['add', 'x', '--bogus']);
    assert.equal(bad.code, 2);
    assert.match(bad.stderr, /Unknown option '--bogus'/);
  });

  it('accepts global options before the command', async () => {
    const other = `${h.dir}/other.json`;
    assert.equal((await h.run(['--data', other, 'add', 'apt', '-d', 'Fitting.'])).code, 0);
    assert.deepEqual(Object.values(parseVocabData(await readFile(other, 'utf8')).words).map((w) => w.word), ['apt']);
  });

  it('prints help and version', async () => {
    assert.match((await h.run([])).stdout, /Commands:/);
    assert.match((await h.run(['--help'])).stdout, /unique prefix/);
    assert.match((await h.run(['help', 'ad'])).stdout, /Usage: vocab add/);
    assert.match((await h.run(['add', '-h'])).stdout, /Usage: vocab add/);
    assert.match((await h.run(['--version'])).stdout, /^\d+\.\d+\.\d+\n$/);
  });
});

describe('add', () => {
  it('saves the first dictionary definition when not interactive', async () => {
    const result = await h.run(['add', 'Strife']);
    assert.equal(result.code, 0, result.stderr);
    assert.match(result.stdout, /Added strife \(noun\): Bitter conflict\./);
    const [entry] = await saved();
    assert.equal(entry.source, 'api');
    assert.equal(entry.preferredMeaningIndex, 0);
    assert.equal(entry.meanings?.length, 2);
    assert.deepEqual(result.asked, []);
  });

  it('lets an interactive user pick a definition, re-asking on bad input', async () => {
    const result = await h.run(['add', 'strife'], { interactive: true, answers: ['9', '2'] });
    assert.equal(result.code, 0, result.stderr);
    assert.equal(result.asked.length, 2);
    assert.match(result.stdout, /1\. Bitter conflict\.[\s\S]*2\. To struggle\./);
    const [entry] = await saved();
    assert.equal(entry.definition, 'To struggle.');
    assert.equal(entry.partOfSpeech, 'verb');
    assert.deepEqual([entry.preferredMeaningIndex, entry.preferredDefinitionIndex], [1, 0]);
  });

  it('skips the picker with --yes, and cancels on q', async () => {
    assert.equal((await h.run(['add', 'strife', '-y'], { interactive: true })).code, 0);
    const other = await createHarness();
    try {
      const cancelled = await other.run(['add', 'strife'], { interactive: true, answers: ['q'] });
      assert.equal(cancelled.code, 1);
      assert.match(cancelled.stdout, /Not added/);
    } finally {
      await other.cleanup();
    }
  });

  it('saves a manual definition without calling the dictionary', async () => {
    const result = await h.run(['add', 'Ad', 'hoc', '-d', ' For this purpose. ', '-p', 'adjective']);
    assert.equal(result.code, 0, result.stderr);
    assert.deepEqual(h.lookups, []);
    const [entry] = await saved();
    assert.deepEqual([entry.word, entry.definition, entry.partOfSpeech, entry.source], ['ad hoc', 'For this purpose.', 'adjective', 'manual']);
  });

  it('asks for a definition when the dictionary has none (interactive)', async () => {
    const result = await h.run(['add', 'zorp'], { interactive: true, answers: ['A made-up word.'] });
    assert.equal(result.code, 0, result.stderr);
    assert.match(result.stderr, /No dictionary definition found/);
    assert.equal((await saved())[0].definition, 'A made-up word.');
  });

  it('explains how to add manually when the dictionary has none (non-interactive)', async () => {
    const result = await h.run(['add', 'zorp']);
    assert.equal(result.code, 1);
    assert.match(result.stderr, /vocab add zorp -d/);
  });

  it('refuses duplicates before looking anything up', async () => {
    await h.run(['add', 'strife']);
    h.lookups.length = 0;
    const result = await h.run(['add', ' STRIFE ']);
    assert.equal(result.code, 1);
    assert.match(result.stderr, /already in your list/);
    assert.deepEqual(h.lookups, []);
  });

  it('rejects an empty manual definition', async () => {
    assert.equal((await h.run(['add', 'x', '-d', '  '])).code, 2);
  });
});

describe('show, list, edit, rm', () => {
  beforeEach(async () => {
    await h.run(['add', 'strife']);
    await h.run(['add', 'apt', '-d', 'Fitting.']);
  });

  it('show prints the entry, other definitions and stats', async () => {
    const result = await h.run(['sh', 'Strife']);
    assert.equal(result.code, 0);
    assert.match(result.stdout, /strife {2}\/stɹaɪf\/ {2}noun/);
    assert.match(result.stdout, /Example: civil strife/);
    assert.match(result.stdout, /Other definitions:\n {4}verb {2}To struggle\./);
    assert.match(result.stdout, /not quizzed yet/);
  });

  it('show suggests similar words for a miss', async () => {
    const result = await h.run(['show', 'stri']);
    assert.equal(result.code, 1);
    assert.match(result.stderr, /Did you mean: strife\?/);
  });

  it('list sorts alphabetically by default, or by most recent', async () => {
    const alpha = await h.run(['li']);
    assert.match(alpha.stdout, /^apt {5}Fitting\.\nstrife {2}\(noun\) Bitter conflict\.\n2 words\n$/);
    const recent = await h.run(['list', '-s', 'recent']);
    assert.ok(recent.stdout.indexOf('apt') < recent.stdout.indexOf('strife'));
    assert.equal((await h.run(['list', '--sort', 'nope'])).code, 2);
  });

  it('list says how to start when empty', async () => {
    const empty = await createHarness();
    try {
      assert.match((await empty.run(['list'])).stdout, /Your list is empty/);
    } finally {
      await empty.cleanup();
    }
  });

  it('edit changes fields and clears with an empty value', async () => {
    assert.match((await h.run(['e', 'apt', '-d', 'x'])).stderr, /ambiguous: edit, export/);
    assert.equal((await h.run(['ed', 'apt', '-d', 'Suitable.', '-n', 'adroit'])).code, 0);
    let entry = (await saved()).find((w) => w.word === 'apt')!;
    assert.deepEqual([entry.definition, entry.note], ['Suitable.', 'adroit']);
    await h.run(['edit', 'apt', '-n', '']);
    entry = (await saved()).find((w) => w.word === 'apt')!;
    assert.equal(entry.note, undefined);
    assert.equal((await h.run(['edit', 'apt'])).code, 2);
  });

  it('rm confirms interactively and requires --yes otherwise', async () => {
    assert.equal((await h.run(['rm', 'apt'])).code, 1);
    assert.equal((await h.run(['rm', 'apt'], { interactive: true, answers: ['n'] })).code, 1);
    assert.equal((await saved()).length, 2);
    const removed = await h.run(['rm', 'apt'], { interactive: true, answers: ['y'] });
    assert.equal(removed.code, 0);
    assert.deepEqual((await saved()).map((w) => w.word), ['strife']);
    assert.equal((await h.run(['rm', 'strife', '--yes'])).code, 0);
    assert.deepEqual(await saved(), []);
  });

  it('never overwrites a word list it could not read', async () => {
    await writeFile(h.dataPath, 'garbage');
    const result = await h.run(['add', 'new', '-d', 'x']);
    assert.equal(result.code, 1);
    assert.match(result.stderr, /Couldn't load your word list/);
    assert.equal(await readFile(h.dataPath, 'utf8'), 'garbage');
  });
});
