import type { VocabWord } from '@vocab-builder/core';

/** Output stream as the CLI uses it (process.stdout/stderr, or a fake in tests). */
export interface OutStream {
  write(text: string): unknown;
  isTTY?: boolean;
  columns?: number;
}

/** State that lives for one interactive prompt session. */
export interface ShellSession {
  lastRemoved: VocabWord | null;
  exitRequested: boolean;
}

export interface CliIO {
  stdout: OutStream;
  stderr: OutStream;
  env: NodeJS.ProcessEnv;
  cwd: string;
  home?: string;
  /** Whether a person can answer prompts (stdin and stdout are terminals). */
  interactive: boolean;
  /** Asks a question and resolves to the answer, or null if input ended (Ctrl-D). */
  ask(question: string): Promise<string | null>;
  /** Present when running inside the interactive prompt. */
  session?: ShellSession;
}

export interface Styles {
  bold(text: string): string;
  dim(text: string): string;
  green(text: string): string;
  red(text: string): string;
  yellow(text: string): string;
}

/** ANSI styling for terminals; plain text when piped, with NO_COLOR, or TERM=dumb. */
export function createStyles(stream: OutStream, env: NodeJS.ProcessEnv): Styles {
  const enabled = Boolean(stream.isTTY) && !env.NO_COLOR && env.TERM !== 'dumb';
  const wrap = (open: number, close: number) => (text: string) => (enabled ? `\x1b[${open}m${text}\x1b[${close}m` : text);
  return { bold: wrap(1, 22), dim: wrap(2, 22), green: wrap(32, 39), red: wrap(31, 39), yellow: wrap(33, 39) };
}
