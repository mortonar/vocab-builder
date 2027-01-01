import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PassThrough } from 'node:stream';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { parseVocabData } from '@vocab-builder/core';

import { runShell } from '../src/repl.ts';
import { createHarness, type Harness } from './helpers.ts';

let h: Harness;
beforeEach(async () => {
  h = await createHarness();
});
afterEach(() => h.cleanup());

/** Types `lines` into the prompt one at a time, each once it is waiting for input. */
async function shell(lines: string[], globalArgs: string[] = []) {
  const input = new PassThrough();
  const output = new PassThrough();
  const errorOutput = new PassThrough();
  let stdout = '';
  let stderr = '';
  let waiting: (() => void) | null = null;
  // The prompt, a definition picker, a confirmation or a free-text question.
  const isWaiting = () => /(vocab> |\] |: )$/.test(stdout);
  output.on('data', (chunk) => {
    stdout += chunk;
    if (waiting && isWaiting()) waiting();
  });
  errorOutput.on('data', (chunk) => (stderr += chunk));
  const done = runShell(
    { input, output, errorOutput, env: { VOCAB_DATA: h.dataPath }, cwd: h.dir, home: h.dir, globalArgs, terminal: false },
    h.deps,
  );
  let finished = false;
  void done.finally(() => {
    finished = true;
    waiting?.();
  });
  for (const line of lines) {
    if (!isWaiting()) await new Promise<void>((resolve) => (waiting = resolve));
    waiting = null;
    if (finished) break;
    const before = stdout.length;
    input.write(`${line}\n`);
    // Wait for the command to react (new output) before checking for the next prompt.
    await new Promise<void>((resolve) => {
      const check = () => (finished || stdout.length > before ? resolve() : setImmediate(check));
      check();
    });
  }
  input.end();
  const code = await done;
  return { code, stdout, stderr };
}

const savedWords = async () => Object.values(parseVocabData(await readFile(h.dataPath, 'utf8')).words).map((w) => w.word).sort();

describe('interactive prompt', () => {
  it('runs commands with prefixes and quotes, and stops at end of input', async () => {
    const result = await shell(['a apt -d "Fitting."', 'add strife -y', 'li', '', 'l']);
    assert.equal(result.code, 0);
    assert.match(result.stdout, /Added apt: Fitting\./);
    assert.match(result.stdout, /apt {5}Fitting\.\nstrife {2}\(noun\) Bitter conflict\.\n2 words/);
    assert.match(result.stderr, /ambiguous: list, lookup/);
  });

  it('answers a command’s questions from the next lines', async () => {
    const result = await shell(['add strife', '2']);
    assert.match(result.stdout, /Added strife \(verb\): To struggle\./);
  });

  it('restores the last removed word with undo', async () => {
    const result = await shell(['add apt -d Fitting.', 'rm apt', 'y', 'undo', 'undo']);
    assert.match(result.stdout, /Removed apt \(type undo to restore it\)/);
    assert.match(result.stdout, /Restored apt/);
    assert.match(result.stderr, /Nothing to undo/);
    assert.deepEqual(await savedWords(), ['apt']);
  });

  it('exits on exit/quit (also by prefix) without running later lines', async () => {
    const result = await shell(['add apt -d x', 'exi', 'add strife -y']);
    assert.deepEqual(await savedWords(), ['apt']);
    assert.equal(result.code, 0);
    const ambiguous = await shell(['q', 'quit', 'add strife -y']);
    assert.match(ambiguous.stderr, /“q” is ambiguous: quit, quiz/);
    assert.deepEqual(await savedWords(), ['apt']);
  });

  it('shows prompt-specific help and usage without the vocab prefix', async () => {
    const result = await shell(['help', 'help add']);
    assert.match(result.stdout, /type them without `vocab`/);
    assert.match(result.stdout, /undo/);
    assert.match(result.stdout, /Usage: add <word>/);
  });

  it('applies global options from startup to every command', async () => {
    const other = `${h.dir}/other.json`;
    await shell(['add apt -d x'], ['--data', other]);
    assert.ok(parseVocabData(await readFile(other, 'utf8')).words);
  });
});
