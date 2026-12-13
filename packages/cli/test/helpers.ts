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

/** Runs the CLI in-process against a temp data file, with a fake dictionary and scripted prompt answers. */
export async function createHarness(dictionary: Record<string, LookupResult> = { strife: FOUND_STRIFE }): Promise<Harness> {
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
    generateId: () => `id-${++ids}`,
    now: () => (clock += 1_000),
  };
  return {
    dir,
    dataPath,
    lookups,
    async run(argv, options = {}) {
      let stdout = '';
      let stderr = '';
      const asked: string[] = [];
      const answers = [...(options.answers ?? [])];
      const io: CliIO = {
        stdout: { write: (text: string) => (stdout += text) },
        stderr: { write: (text: string) => (stderr += text) },
        env: { VOCAB_DATA: dataPath },
        cwd: dir,
        home: dir,
        interactive: options.interactive ?? false,
        async ask(question) {
          asked.push(question);
          return answers.length ? answers.shift()! : null;
        },
      };
      const code = await runCli(argv, io, deps);
      return { code, stdout, stderr, asked };
    },
    cleanup: () => rm(dir, { recursive: true, force: true }),
  };
}
