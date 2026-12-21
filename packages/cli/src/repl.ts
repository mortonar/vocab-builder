import { createInterface, type Interface } from 'node:readline/promises';
import type { Readable, Writable } from 'node:stream';

import { completeLine, runCli, type CliDeps } from './cli.ts';
import { createStyles, type CliIO, type ShellSession } from './io.ts';
import { quoteForPrompt, splitLine, tokenizeLine } from './tokenize.ts';

export interface ShellOptions {
  input: Readable;
  output: Writable & { isTTY?: boolean; columns?: number };
  errorOutput: Writable & { isTTY?: boolean };
  env: NodeJS.ProcessEnv;
  cwd: string;
  home?: string;
  /** Global options given when starting the prompt (e.g. --data), applied to every command. */
  globalArgs: string[];
  /** Whether the input is a terminal (enables history and Tab completion). */
  terminal: boolean;
}

/**
 * Readline completer: completes the token under the cursor. Returns the candidates
 * (quoted if they contain spaces) and the text they replace.
 */
export async function completePromptLine(
  line: string,
  io: CliIO,
  deps: CliDeps,
  globalArgs: string[],
): Promise<[string[], string]> {
  const { tokens, current, currentStart } = tokenizeLine(line);
  const candidates = await completeLine([...globalArgs, ...tokens], current, io, deps);
  const replaced = line.slice(currentStart);
  // A single match gets a trailing space so the next word can be typed right away.
  // (Not after a directory, so the path can be continued.)
  const shown = candidates.map(
    (candidate) => quoteForPrompt(candidate) + (candidates.length === 1 && !candidate.endsWith('/') ? ' ' : ''),
  );
  return [shown, replaced];
}

/**
 * The interactive prompt: `vocab` with no command. Each line runs like `vocab <line>`
 * (same commands, prefixes and options), plus shell-only `undo`, `exit` and `quit`.
 */
export async function runShell(options: ShellOptions, deps: CliDeps): Promise<number> {
  const session: ShellSession = { lastRemoved: null, exitRequested: false };
  const styles = createStyles(options.output, options.env);
  let rl: Interface;
  let asking: AbortController | null = null;

  const io: CliIO = {
    stdout: options.output,
    stderr: options.errorOutput,
    env: options.env,
    cwd: options.cwd,
    home: options.home,
    // A person is at the prompt, so commands may ask questions (pick a definition, confirm rm).
    interactive: true,
    session,
    async ask(question) {
      asking = new AbortController();
      try {
        return await rl.question(question, { signal: asking.signal });
      } catch {
        return null; // Ctrl-C or Ctrl-D while answering: treat as "cancel"
      } finally {
        asking = null;
      }
    },
  };

  rl = createInterface({
    input: options.input,
    output: options.output,
    terminal: options.terminal,
    historySize: 500,
    completer: (line: string) =>
      completePromptLine(line, io, deps, options.globalArgs).catch((): [string[], string] => [[], line]),
  });
  rl.setPrompt(styles.bold('vocab> '));

  rl.on('SIGINT', () => {
    if (asking) {
      asking.abort();
      return;
    }
    // Like most shells: Ctrl-C clears the line instead of quitting.
    rl.write('', { ctrl: true, name: 'u' });
    options.output.write('\n');
    rl.prompt();
  });

  if (options.terminal) {
    options.output.write(
      `${styles.bold('Vocab Builder')} ${styles.dim('— Tab completes commands and words; `help` lists commands; Ctrl-D exits.')}\n`,
    );
  }

  const lines = rl[Symbol.asyncIterator]();
  for (;;) {
    rl.prompt();
    const next = await lines.next();
    if (next.done) break;
    const args = splitLine(next.value);
    if (args.length === 0) continue;
    rl.pause();
    try {
      await runCli([...options.globalArgs, ...args], io, deps);
    } catch (error) {
      options.errorOutput.write(`error: ${(error as Error).message}\n`);
    }
    rl.resume();
    if (session.exitRequested) break;
  }
  rl.close();
  if (options.terminal) options.output.write('\n');
  return 0;
}
