import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { completeLine } from '../src/cli.ts';
import { completePromptLine } from '../src/repl.ts';
import { createHarness, type Harness } from './helpers.ts';

let h: Harness;
beforeEach(async () => {
  h = await createHarness();
  await h.run(['add', 'strife', '-d', 'Bitter conflict.']);
  await h.run(['add', 'stringent', '-d', 'Strict.']);
  await h.run(['add', 'ad', 'hoc', '-d', 'For this purpose.']);
});
afterEach(() => h.cleanup());

const completeArgs = (before: string[], current: string, inShell = false) =>
  completeLine(before, current, h.io({ session: inShell ? { lastRemoved: null, exitRequested: false } : undefined }), h.deps);

describe('completing commands', () => {
  it('lists commands matching the prefix, without hidden or shell-only ones outside the prompt', async () => {
    assert.deepEqual(await completeArgs([], 'l'), ['list', 'lookup']);
    assert.deepEqual(await completeArgs([], 'u'), []);
    assert.deepEqual(await completeArgs([], 'u', true), ['undo']);
    assert.ok(!(await completeArgs([], '')).some((name) => name.startsWith('__')));
  });

  it('completes global flags and skips --data values', async () => {
    assert.deepEqual(await completeArgs([], '--d'), ['--data']);
    assert.deepEqual(await completeArgs(['--data'], 'x'), []);
    assert.deepEqual(await completeArgs(['--data', 'other.json'], 'sh'), ['show']);
  });
});

describe('completing words', () => {
  it('uses your saved words for show, rm and edit (also via prefixes)', async () => {
    assert.deepEqual(await completeArgs(['show'], 'str'), ['strife', 'stringent']);
    assert.deepEqual(await completeArgs(['sh'], 'STRI'), ['strife', 'stringent']);
    assert.deepEqual(await completeArgs(['rm'], ''), ['ad hoc', 'strife', 'stringent']);
    assert.deepEqual(await completeArgs(['ed'], 'ad'), ['ad hoc']);
  });

  it('uses the dictionary for add and lookup, but not for an empty word', async () => {
    assert.deepEqual(await completeArgs(['add'], 'stri'), ['strife', 'strifeful', 'string', 'stringent']);
    assert.deepEqual(await completeArgs(['lo'], 'apt'), ['apt', 'aptitude']);
    assert.deepEqual(await completeArgs(['add'], ''), []);
  });

  it('completes only the first word argument', async () => {
    assert.deepEqual(await completeArgs(['show', 'strife'], ''), []);
  });

  it('completes nothing after an ambiguous or unknown command', async () => {
    assert.deepEqual(await completeArgs(['l'], 'str'), []);
    assert.deepEqual(await completeArgs(['zz'], 'str'), []);
  });
});

describe('completing options', () => {
  it('lists a command’s flags and option values', async () => {
    assert.deepEqual(await completeArgs(['add', 'x'], '--'), ['--definition', '--help', '--pos', '--yes']);
    assert.deepEqual(await completeArgs(['list'], '-'), ['--help', '--sort', '-s']);
    assert.deepEqual(await completeArgs(['list', '--sort'], ''), ['alpha', 'recent', 'weakest']);
    assert.deepEqual(await completeArgs(['li', '-s'], 'w'), ['weakest']);
    assert.deepEqual(await completeArgs(['add', 'x', '-d'], 'so'), []);
  });

  it('does not count option values as the word argument', async () => {
    assert.deepEqual(await completeArgs(['edit', '-n', 'some note'], 'stri'), ['strife', 'stringent']);
  });

  it('completes help topics and shells', async () => {
    assert.deepEqual(await completeArgs(['help'], 'c'), ['completion']);
    assert.deepEqual(await completeArgs(['completion'], ''), ['bash', 'zsh']);
  });
});

describe('vocab __complete (used by the shell scripts)', () => {
  it('prints one candidate per line, treating the last word as the one being typed', async () => {
    assert.equal((await h.run(['__complete', '--', 'show', 'stri'])).stdout, 'strife\nstringent\n');
    assert.equal((await h.run(['__complete', '--', ''])).stdout.split('\n').includes('lookup'), true);
    assert.equal((await h.run(['__complete', '--'])).code, 0);
  });

  it('prints nothing (and succeeds) when the word list is unreadable', async () => {
    const { writeFile } = await import('node:fs/promises');
    await writeFile(h.dataPath, 'garbage');
    const result = await h.run(['__complete', '--', 'show', 's']);
    assert.deepEqual([result.code, result.stdout, result.stderr], [0, '', '']);
  });
});

describe('prompt completion', () => {
  const session = () => ({ lastRemoved: null, exitRequested: false });

  it('replaces the token under the cursor, adding a space after a single match', async () => {
    assert.deepEqual(await completePromptLine('sh stra', h.io({ session: session() }), h.deps, []), [[], 'stra']);
    assert.deepEqual(await completePromptLine('sh strif', h.io({ session: session() }), h.deps, []), [['strife '], 'strif']);
    assert.deepEqual(await completePromptLine('sh str', h.io({ session: session() }), h.deps, []), [['strife', 'stringent'], 'str']);
  });

  it('quotes multi-word entries', async () => {
    assert.deepEqual(await completePromptLine('show a', h.io({ session: session() }), h.deps, []), [['"ad hoc" '], 'a']);
    assert.deepEqual(await completePromptLine('show "ad', h.io({ session: session() }), h.deps, []), [['"ad hoc" '], '"ad']);
  });
});
