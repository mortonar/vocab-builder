#!/usr/bin/env node
import { createInterface } from 'node:readline/promises';

import { generateId, lookupWord } from '@vocab-builder/core';

import { runCli, type CliDeps } from './cli.ts';
import { dictionaryWords, preloadDictionary } from './dictionary.ts';
import { runShell } from './repl.ts';

// `vocab list | head` closes the pipe early; that's not an error worth a stack trace.
for (const stream of [process.stdout, process.stderr]) {
  stream.on('error', (error: NodeJS.ErrnoException) => {
    if (error.code === 'EPIPE') process.exit(process.exitCode ?? 0);
    throw error;
  });
}

async function ask(question: string): Promise<string | null> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = rl.question(question);
    const closed = new Promise<null>((resolve) => rl.once('close', () => resolve(null)));
    return await Promise.race([answer, closed]);
  } catch {
    return null;
  } finally {
    rl.close();
  }
}

/** True when argv holds only global options (e.g. `vocab` or `vocab --data f.json`). */
function onlyGlobalArgs(argv: string[]): boolean {
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--data') i++;
    else if (!argv[i].startsWith('--data=')) return false;
  }
  return true;
}

const argv = process.argv.slice(2);
const deps: CliDeps = { lookupWord, dictionaryWords, generateId, now: Date.now };
const interactive = Boolean(process.stdin.isTTY && process.stdout.isTTY);

if (interactive && onlyGlobalArgs(argv)) {
  preloadDictionary();
  process.exitCode = await runShell(
    {
      input: process.stdin,
      output: process.stdout,
      errorOutput: process.stderr,
      env: process.env,
      cwd: process.cwd(),
      globalArgs: argv,
      terminal: true,
    },
    deps,
  );
} else {
  process.exitCode = await runCli(
    argv,
    { stdout: process.stdout, stderr: process.stderr, env: process.env, cwd: process.cwd(), interactive, ask },
    deps,
  );
}
