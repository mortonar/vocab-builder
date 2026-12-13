#!/usr/bin/env node
import { createInterface } from 'node:readline/promises';

import { generateId, lookupWord } from '@vocab-builder/core';

import { runCli } from './cli.ts';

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

const code = await runCli(
  process.argv.slice(2),
  {
    stdout: process.stdout,
    stderr: process.stderr,
    env: process.env,
    cwd: process.cwd(),
    interactive: Boolean(process.stdin.isTTY && process.stdout.isTTY),
    ask,
  },
  { lookupWord, generateId, now: Date.now },
);
process.exitCode = code;
