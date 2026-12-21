import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { parseVocabData } from '@vocab-builder/core';

import { parsePairs, parseTrueFalse } from '../src/quiz.ts';
import { createHarness, type Harness } from './helpers.ts';

describe('parsePairs', () => {
  it('reads number+letter pairs in either order, several per line', () => {
    assert.deepEqual(parsePairs('1b'), [[1, 'b']]);
    assert.deepEqual(parsePairs(' 2 A '), [[2, 'a']]);
    assert.deepEqual(parsePairs('c3'), [[3, 'c']]);
    assert.deepEqual(parsePairs('1b 2a, 3d'), [[1, 'b'], [2, 'a'], [3, 'd']]);
    assert.deepEqual(parsePairs('12c'), [[12, 'c']]);
  });

  it('ignores input without pairs', () => {
    assert.deepEqual(parsePairs('hello'), []);
    assert.deepEqual(parsePairs(''), []);
  });
});

describe('parseTrueFalse', () => {
  it('accepts t/f, true/false, y/n, yes/no', () => {
    for (const yes of ['t', 'True', ' y ', 'yes']) assert.equal(parseTrueFalse(yes), true, yes);
    for (const no of ['f', 'FALSE', 'n', 'no']) assert.equal(parseTrueFalse(no), false, no);
    assert.equal(parseTrueFalse('maybe'), undefined);
  });
});

let h: Harness;
const WORDS: [string, string][] = [
  ['apt', 'Fitting.'],
  ['strife', 'Bitter conflict.'],
  ['laconic', 'Using few words.'],
];

beforeEach(async () => {
  // A fixed random source: the quiz order is deterministic (shuffles keep their order, true/false alternates).
  let flip = 0;
  h = await createHarness(undefined, { random: () => (flip++ % 2 === 0 ? 0.99 : 0.1) });
  for (const [word, definition] of WORDS) await h.run(['add', word, '-d', definition]);
});
afterEach(() => h.cleanup());

async function stats() {
  const words = Object.values(parseVocabData(await readFile(h.dataPath, 'utf8')).words);
  return Object.fromEntries(words.map((w) => [w.word, [w.stats.correctCount, w.stats.incorrectCount]]));
}

/** The letter shown next to `definition` in the latest printed batch. */
function letterFor(stdout: string, definition: string): string {
  const matches = [...stdout.matchAll(new RegExp(`([a-z])\\. ${definition.replace('.', '\\.')}`, 'g'))];
  return matches[matches.length - 1][1];
}
/** The number shown next to `word` in the latest printed batch. */
function numberFor(stdout: string, word: string): string {
  const matches = [...stdout.matchAll(new RegExp(`(\\d+)\\. ${word}\\n`, 'g'))];
  return matches[matches.length - 1][1];
}

describe('vocab quiz', () => {
  it('needs a terminal, enough words and valid options', async () => {
    assert.match((await h.run(['quiz'])).stderr, /needs a terminal/);
    assert.equal((await h.run(['quiz', '-m', 'essay'], { interactive: true })).code, 2);
    assert.equal((await h.run(['quiz', '-c', '1'], { interactive: true })).code, 2);
    const empty = await createHarness();
    try {
      assert.match((await empty.run(['quiz'], { interactive: true })).stderr, /at least 2 words/);
    } finally {
      await empty.cleanup();
    }
  });

  it('match: scores first-try matches as correct and a wrong pairing as missed, saving stats', async () => {
    // Answer interactively by reading the labels the quiz printed.
    const io = h.io({ interactive: true });
    const script: ((stdout: string) => string)[] = [
      // Wrong: pair apt with strife's definition.
      (out) => `${numberFor(out, 'apt')}${letterFor(out, 'Bitter conflict.')}`,
      // Then everything right, in one line.
      (out) => WORDS.map(([w, d]) => `${numberFor(out, w)}${letterFor(out, d)}`).join(' '),
    ];
    io.ask = async () => {
      const next = script.shift();
      return next ? next(io.output().stdout) : null;
    };
    const { runCli } = await import('../src/cli.ts');
    assert.equal(await runCli(['qu'], io, h.deps), 0);
    const out = io.output().stdout;
    assert.match(out, /Batch 1 of 1/);
    assert.match(out, /✗ apt doesn't mean that/);
    assert.match(out, /✓ apt \(counted as missed\)/);
    assert.match(out, /Quiz complete\. 2 \/ 3 correct/);
    assert.match(out, /Review these:\n {2}apt: Fitting\./);
    assert.deepEqual(await stats(), { apt: [0, 1], strife: [1, 0], laconic: [1, 0] });
  });

  it('match: q stops early but keeps what was answered', async () => {
    const io = h.io({ interactive: true });
    let asked = 0;
    io.ask = async () => (asked++ === 0 ? `${numberFor(io.output().stdout, 'strife')}${letterFor(io.output().stdout, 'Bitter conflict.')}` : 'q');
    const { runCli } = await import('../src/cli.ts');
    await runCli(['quiz'], io, h.deps);
    assert.match(io.output().stdout, /Stopped\. 1 \/ 1 correct/);
    assert.deepEqual((await stats()).strife, [1, 0]);
  });

  it('match: explains bad input', async () => {
    const result = await h.run(['quiz'], { interactive: true, answers: ['hello', '9z', null] });
    assert.match(result.stderr, /like 1b/);
    assert.match(result.stderr, /9z: no such word or definition/);
    assert.match(result.stdout, /No answers recorded/);
  });

  it('tf: asks each word once, scores answers, reveals real definitions', async () => {
    // Answer "true" to everything; with the alternating random source some statements are false.
    const result = await h.run(['quiz', '-m', 'tf'], { interactive: true, answers: ['maybe', 't', 't', 't'] });
    assert.equal(result.code, 0);
    assert.match(result.stderr, /Answer t \(true\) or f \(false\)/);
    const questions = [...result.stdout.matchAll(/\d\/3 {2}(\w+) means: (.+)/g)];
    assert.equal(questions.length, 3);
    assert.deepEqual(questions.map((q) => q[1]).sort(), ['apt', 'laconic', 'strife']);
    const correct = questions.filter(([, word, shown]) => WORDS.find(([w]) => w === word)![1] === shown).length;
    assert.match(result.stdout, new RegExp(`Quiz complete\\. ${correct} / 3 correct`));
    if (correct < 3) assert.match(result.stdout, /✗ That's false\. \w+ means: /);
    const s = await stats();
    assert.equal(Object.values(s).reduce((sum, [c, i]) => sum + c + i, 0), 3);
  });

  it('tf: --count limits the questions', async () => {
    const result = await h.run(['quiz', '--mode', 'tf', '--count', '2'], { interactive: true, answers: ['f', 'f'] });
    assert.equal([...result.stdout.matchAll(/\d\/2 {2}/g)].length, 2);
  });

  it('mixed: some words matched, the rest true/false, each word once', async () => {
    for (const [word, definition] of [
      ['ubiquitous', 'Found everywhere.'],
      ['ephemeral', 'Short-lived.'],
    ]) {
      await h.run(['add', word, '-d', definition]);
    }
    const io = h.io({ interactive: true });
    io.ask = async (question) => {
      const out = io.output().stdout;
      if (question.startsWith('Match')) {
        const batch = out.slice(out.lastIndexOf('Batch'));
        const pairs = [...[...WORDS, ['ubiquitous', 'Found everywhere.'], ['ephemeral', 'Short-lived.']]]
          .filter(([w]) => new RegExp(`\\d+\\. ${w}\\n`).test(batch))
          .map(([w, d]) => `${numberFor(batch, w)}${letterFor(batch, d)}`);
        return pairs.join(' ');
      }
      return 't';
    };
    const { runCli } = await import('../src/cli.ts');
    await runCli(['quiz', '-m', 'mixed'], io, h.deps);
    const out = io.output().stdout;
    assert.match(out, /Batch 1 of 1/);
    assert.equal([...out.matchAll(/\d\/3 {2}/g)].length, 3, 'five words: 2 matched, 3 true/false');
    const s = await stats();
    assert.equal(Object.values(s).reduce((sum, [c, i]) => sum + c + i, 0), 5);
  });

  it('completes quiz options', async () => {
    assert.equal((await h.run(['__complete', '--', 'quiz', '-m', ''])).stdout, 'match\ntf\nmixed\n');
  });
});
