import type { ParseArgsOptionsConfig } from 'node:util';

import { resolveCommand } from './resolveCommand.ts';

/** What a command's word argument completes from. */
export type Completes = 'dictionary' | 'saved' | 'commands' | 'shells' | 'files';

export interface CompletableCommand {
  name: string;
  options: ParseArgsOptionsConfig;
  completes?: Completes;
  /** Allowed values for options that take one (e.g. list --sort). */
  optionChoices?: Record<string, readonly string[]>;
}

export interface CompletionSource {
  /** The user's saved words. */
  savedWords(): Promise<string[]>;
  /** Dictionary words starting with `prefix` (lowercase), at most `limit`. */
  dictionaryWords(prefix: string, limit: number): Promise<string[]>;
  /** File paths starting with `prefix` (the prompt lists them; shell scripts get FILES_MARKER). */
  files(prefix: string): Promise<string[]>;
}

/** Printed by `vocab __complete` to tell the zsh/bash scripts to complete file names themselves. */
export const FILES_MARKER = '__files__';

export const GLOBAL_FLAGS = ['--data', '--help', '--version'];
const DICTIONARY_LIMIT = 200;

function flagsFor(options: ParseArgsOptionsConfig): string[] {
  return Object.entries(options).flatMap(([long, config]) => [`--${long}`, ...(config.short ? [`-${config.short}`] : [])]);
}

/** Finds which option (by long name) a flag token refers to, if it takes a value. */
function valueOption(token: string, options: ParseArgsOptionsConfig): string | undefined {
  for (const [long, config] of Object.entries(options)) {
    if (config.type !== 'string') continue;
    if (token === `--${long}` || (config.short && token === `-${config.short}`)) return long;
  }
  return undefined;
}

const startsWith = (prefix: string) => (candidate: string) => candidate.toLowerCase().startsWith(prefix.toLowerCase());

/**
 * Completion candidates for the token being typed (`current`), given the complete tokens
 * before it (`before`, without the program name). Shared by the interactive prompt and
 * the zsh/bash completion scripts (via `vocab __complete`).
 */
export async function complete(
  before: readonly string[],
  current: string,
  commands: readonly CompletableCommand[],
  source: CompletionSource,
): Promise<string[]> {
  const names = commands.map((command) => command.name);
  const globalOptions: ParseArgsOptionsConfig = { data: { type: 'string' } };

  // Find the command token, skipping global flags and --data's value.
  let commandAt = -1;
  for (let i = 0; i < before.length; i++) {
    if (before[i] === '--data') i++;
    else if (!before[i].startsWith('-')) {
      commandAt = i;
      break;
    }
  }

  if (commandAt < 0) {
    if (before[before.length - 1] === '--data') return source.files(current);
    if (current.startsWith('-')) return GLOBAL_FLAGS.filter(startsWith(current));
    return names.filter(startsWith(current)).sort();
  }

  const resolved = resolveCommand(before[commandAt], names);
  if (resolved.kind !== 'match') return [];
  const command = commands.find((entry) => entry.name === resolved.name)!;
  const options = { ...globalOptions, ...command.options };

  // Count positionals already given, and see whether `current` is an option's value.
  let positionals = 0;
  let pendingOption: string | undefined;
  for (const token of before.slice(commandAt + 1)) {
    if (pendingOption) {
      pendingOption = undefined;
      continue;
    }
    if (token.startsWith('-') && token.length > 1) pendingOption = token.includes('=') ? undefined : valueOption(token, options);
    else positionals++;
  }
  if (pendingOption === 'data') return source.files(current);
  if (pendingOption) return (command.optionChoices?.[pendingOption] ?? []).filter(startsWith(current));
  if (current.startsWith('-')) return [...flagsFor(command.options), '--help'].filter(startsWith(current)).sort();
  if (positionals > 0) return [];

  switch (command.completes) {
    case 'dictionary':
      return current ? source.dictionaryWords(current.toLowerCase(), DICTIONARY_LIMIT) : [];
    case 'saved':
      return (await source.savedWords()).filter(startsWith(current)).sort();
    case 'commands':
      return names.filter(startsWith(current)).sort();
    case 'shells':
      return ['bash', 'zsh'].filter(startsWith(current));
    case 'files':
      return source.files(current);
    default:
      return [];
  }
}
