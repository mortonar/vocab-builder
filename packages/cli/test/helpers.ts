import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { LookupResult } from '@vocab-builder/core';

import { runCli, type CliDeps } from '../src/cli.ts';
import type { CliIO } from '../src/io.ts';

export interface RunResult {
  code: number;
  stdout: string;
  stderr: string;
  /** Questions the CLI asked. */
  asked: string[];
}

export interface Harness {
  deps: CliDeps;
  io(options?: { answers?: (string | null)[]; interactive?: boolean; session?: CliIO['session'] }): CliIO & { output(): RunResult };
  dir: string;
  dataPath: string;
  lookups: string[];
  run(argv: string[], options?: { answers?: (string | null)[]; interactive?: boolean }): Promise<RunResult>;
  cleanup(): Promise<void>;
}

export const FOUND_STRIFE: LookupResult = {
  status: 'found',
  word: 'strife',
  partOfSpeech: 'noun',
  definition: 'Bitter conflict.',
  example: 'civil strife',
  synonyms: ['discord'],
  antonyms: [],
  phonetic: '/stɹaɪf/',
  meanings: [
    { partOfSpeech: 'noun', definitions: [{ definition: 'Bitter conflict.', example: 'civil strife', synonyms: ['discord'], antonyms: [] }] },
    { partOfSpeech: 'verb', definitions: [{ definition: 'To struggle.', synonyms: [], antonyms: [] }] },
  ],
};

/** Stand-in for the bundled English word list in completion tests. */
export const DICTIONARY_WORDS = ['apt', 'aptitude', 'strife', 'strifeful', 'string', 'stringent'];

/** Runs the CLI in-process against a temp data file, with a fake dictionary and scripted prompt answers. */
export async function createHarness(
  dictionary: Record<string, LookupResult> = { strife: FOUND_STRIFE },
  extraDeps: Partial<CliDeps> = {},
): Promise<Harness> {
  const dir = await mkdtemp(join(tmpdir(), 'vocab-cli-test-'));
  const dataPath = join(dir, 'words.json');
  const lookups: string[] = [];
  let ids = 0;
  let clock = 1_000;
  const deps: CliDeps = {
    async lookupWord(word) {
      lookups.push(word);
      return dictionary[word.trim().toLowerCase()] ?? { status: 'not_found' };
    },
    async dictionaryWords(prefix, limit) {
      return DICTIONARY_WORDS.filter((word) => word.startsWith(prefix)).slice(0, limit);
    },
    generateId: () => `id-${++ids}`,
    now: () => (clock += 1_000),
    ...extraDeps,
  };
  function io(options: { answers?: (string | null)[]; interactive?: boolean; session?: CliIO['session'] } = {}) {
    let stdout = '';
    let stderr = '';
    const asked: string[] = [];
    const answers = [...(options.answers ?? [])];
    const cliIO: CliIO & { output(): RunResult } = {
      stdout: { write: (text: string) => (stdout += text) },
      stderr: { write: (text: string) => (stderr += text) },
      env: { VOCAB_DATA: dataPath },
      cwd: dir,
      home: dir,
      interactive: options.interactive ?? false,
      session: options.session,
      async ask(question) {
        asked.push(question);
        return answers.length ? answers.shift()! : null;
      },
      output: () => ({ code: -1, stdout, stderr, asked }),
    };
    return cliIO;
  }
  return {
    deps,
    io,
    dir,
    dataPath,
    lookups,
    async run(argv, options = {}) {
      const cliIO = io(options);
      const code = await runCli(argv, cliIO, deps);
      return { ...cliIO.output(), code };
    },
    cleanup: () => rm(dir, { recursive: true, force: true }),
  };
}
