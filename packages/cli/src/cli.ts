import { readFileSync } from 'node:fs';
import { parseArgs, type ParseArgsOptionsConfig } from 'node:util';

import {
  addInputFromLookup,
  addWord,
  findByWord,
  normalizeWord,
  prefixMatches,
  removeWord,
  updateWord,
  type AddWordInput,
  type LookupResult,
  type VocabData,
  type VocabWord,
  type WordMap,
  type WordUpdates,
} from '@vocab-builder/core';

import { definitionIndexes, formatMeanings, formatWordDetail, quizSummary, truncate } from './format.ts';
import { createStyles, type CliIO, type Styles } from './io.ts';
import { resolveDataPath } from './paths.ts';
import { resolveCommand } from './resolveCommand.ts';
import { FileVocabStorage, StorageError } from './storage.ts';

export interface CliDeps {
  lookupWord(word: string): Promise<LookupResult>;
  generateId(): string;
  now(): number;
}

type OptionValues = Record<string, string | boolean | undefined>;

interface Context {
  io: CliIO;
  deps: CliDeps;
  out: Styles;
  err: Styles;
  storage: FileVocabStorage;
  print(line?: string): void;
  warn(line: string): void;
  /** Loads the list ({} if no file yet). */
  loadWords(): Promise<WordMap>;
  saveWords(words: WordMap): Promise<void>;
}

interface Command {
  name: string;
  summary: string;
  usage: string;
  options: ParseArgsOptionsConfig;
  /** Positional words required (joined with spaces, so phrases work unquoted). */
  takesWord: boolean;
  run(ctx: Context, word: string, values: OptionValues): Promise<number>;
}

/** Thrown for bad input; printed with the command's usage and exit code 2. */
class UsageError extends Error {}

const EXIT_OK = 0;
const EXIT_FAIL = 1;
const EXIT_USAGE = 2;

const GLOBAL_OPTIONS: ParseArgsOptionsConfig = {
  data: { type: 'string' },
  help: { type: 'boolean', short: 'h' },
  version: { type: 'boolean' },
};

function readVersion(): string {
  try {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version?: string };
    return pkg.version ?? 'unknown';
  } catch {
    return 'unknown';
  }
}

/** Up to 5 of the user's words starting with `typed`, for "did you mean" hints. */
function similarWords(words: WordMap, typed: string): string[] {
  const sorted = Object.values(words)
    .map((entry) => entry.word)
    .sort();
  const normalized = normalizeWord(typed);
  return prefixMatches(sorted, normalized.slice(0, Math.max(1, Math.min(3, normalized.length))), 5);
}

function requireWord(ctx: Context, words: WordMap, typed: string): VocabWord | null {
  const entry = findByWord(words, typed);
  if (entry) return entry;
  ctx.warn(`“${normalizeWord(typed)}” isn't in your list.`);
  const similar = similarWords(words, typed);
  if (similar.length) ctx.warn(`Did you mean: ${similar.join(', ')}?`);
  ctx.warn(`To see its definition, run: vocab lookup ${normalizeWord(typed)}`);
  return null;
}

async function confirm(ctx: Context, question: string): Promise<boolean> {
  const answer = await ctx.io.ask(`${question} [y/N] `);
  return /^y(es)?$/i.test((answer ?? '').trim());
}

function describeLookupFailure(result: Exclude<LookupResult, { status: 'found' }>, word: string): string {
  return result.status === 'not_found' ? `No dictionary definition found for “${word}”.` : result.message;
}

async function saveNew(ctx: Context, words: WordMap, input: AddWordInput): Promise<number> {
  const result = addWord(words, input, ctx.deps);
  if (!result.ok) {
    ctx.warn(`“${result.existing.word}” is already in your list.`);
    return EXIT_FAIL;
  }
  await ctx.saveWords(result.words);
  const pos = result.entry.partOfSpeech ? ` ${ctx.out.dim(`(${result.entry.partOfSpeech})`)}` : '';
  ctx.print(`${ctx.out.green('Added')} ${ctx.out.bold(result.entry.word)}${pos}: ${result.entry.definition}`);
  return EXIT_OK;
}

const commands: Command[] = [
  {
    name: 'add',
    summary: 'Add a word, using its dictionary definition (or your own)',
    usage: 'vocab add <word> [-d "definition"] [-p part-of-speech] [-y]',
    options: {
      definition: { type: 'string', short: 'd' },
      pos: { type: 'string', short: 'p' },
      yes: { type: 'boolean', short: 'y' },
    },
    takesWord: true,
    async run(ctx, typed, values) {
      const words = await ctx.loadWords();
      const existing = findByWord(words, typed);
      if (existing) {
        ctx.warn(`“${existing.word}” is already in your list. See it with: vocab show ${existing.word}`);
        return EXIT_FAIL;
      }

      const manual = typeof values.definition === 'string' ? values.definition.trim() : undefined;
      if (values.definition !== undefined) {
        if (!manual) throw new UsageError('The definition can’t be empty.');
        const pos = typeof values.pos === 'string' && values.pos.trim() ? values.pos.trim() : undefined;
        return saveNew(ctx, words, { word: typed, definition: manual, partOfSpeech: pos, source: 'manual' });
      }

      const result = await ctx.deps.lookupWord(typed);
      if (result.status !== 'found') {
        ctx.warn(describeLookupFailure(result, normalizeWord(typed)));
        if (!ctx.io.interactive) {
          ctx.warn(`Add it with your own definition: vocab add ${normalizeWord(typed)} -d "…"`);
          return EXIT_FAIL;
        }
        const own = (await ctx.io.ask('Enter a definition (leave blank to cancel): '))?.trim();
        if (!own) {
          ctx.print('Not added.');
          return EXIT_FAIL;
        }
        return saveNew(ctx, words, { word: typed, definition: own, source: 'manual' });
      }

      const choices = definitionIndexes(result.meanings);
      let picked = 0;
      if (choices.length > 1 && ctx.io.interactive && !values.yes) {
        ctx.print([ctx.out.bold(result.word), result.phonetic && ctx.out.dim(result.phonetic)].filter(Boolean).join('  '));
        for (const line of formatMeanings(result.meanings, ctx.out)) ctx.print(line);
        for (;;) {
          const answer = await ctx.io.ask(`Save which definition? [1-${choices.length}, Enter = 1, q = cancel] `);
          const trimmed = (answer ?? 'q').trim().toLowerCase();
          if (trimmed === 'q') {
            ctx.print('Not added.');
            return EXIT_FAIL;
          }
          const n = trimmed === '' ? 1 : Number(trimmed);
          if (Number.isInteger(n) && n >= 1 && n <= choices.length) {
            picked = n - 1;
            break;
          }
          ctx.warn(`Enter a number from 1 to ${choices.length}.`);
        }
      }
      const [meaningIndex, definitionIndex] = choices[picked];
      const input = addInputFromLookup(result, meaningIndex, definitionIndex);
      if (!input) return EXIT_FAIL;
      return saveNew(ctx, words, input);
    },
  },
  {
    name: 'edit',
    summary: 'Change a saved word’s definition, part of speech or note',
    usage: 'vocab edit <word> [-d "definition"] [-p part-of-speech] [-n "note"]   (an empty -p or -n clears it)',
    options: {
      definition: { type: 'string', short: 'd' },
      pos: { type: 'string', short: 'p' },
      note: { type: 'string', short: 'n' },
    },
    takesWord: true,
    async run(ctx, typed, values) {
      const updates: WordUpdates = {};
      if (typeof values.definition === 'string') {
        if (!values.definition.trim()) throw new UsageError('The definition can’t be empty.');
        updates.definition = values.definition.trim();
      }
      if (typeof values.pos === 'string') updates.partOfSpeech = values.pos.trim() || undefined;
      if (typeof values.note === 'string') updates.note = values.note.trim() || undefined;
      if (Object.keys(updates).length === 0) throw new UsageError('Nothing to change: give -d, -p and/or -n.');

      const words = await ctx.loadWords();
      const entry = requireWord(ctx, words, typed);
      if (!entry) return EXIT_FAIL;
      const next = updateWord(words, entry.id, updates);
      await ctx.saveWords(next);
      ctx.print(`${ctx.out.green('Updated')} ${ctx.out.bold(entry.word)}`);
      for (const line of formatWordDetail(next[entry.id], ctx.out)) ctx.print(line);
      return EXIT_OK;
    },
  },
  {
    name: 'help',
    summary: 'Show help for vocab or a command',
    usage: 'vocab help [command]',
    options: {},
    takesWord: false,
    async run(ctx, topic) {
      return printHelp(ctx, topic);
    },
  },
  {
    name: 'list',
    summary: 'List your words',
    usage: 'vocab list [-s alpha|recent|weakest]',
    options: { sort: { type: 'string', short: 's', default: 'alpha' } },
    takesWord: false,
    async run(ctx, extra, values) {
      if (extra) throw new UsageError(`list takes no word (got “${extra}”).`);
      const sort = String(values.sort);
      const sorters: Record<string, (a: VocabWord, b: VocabWord) => number> = {
        alpha: (a, b) => a.word.localeCompare(b.word),
        recent: (a, b) => b.createdAt - a.createdAt || a.word.localeCompare(b.word),
        weakest: (a, b) =>
          a.stats.correctCount - a.stats.incorrectCount - (b.stats.correctCount - b.stats.incorrectCount) ||
          a.word.localeCompare(b.word),
      };
      const sorter = Object.hasOwn(sorters, sort) ? sorters[sort] : undefined;
      if (!sorter) throw new UsageError(`Unknown sort “${sort}”: use alpha, recent or weakest.`);

      const entries = Object.values(await ctx.loadWords()).sort(sorter);
      if (entries.length === 0) {
        ctx.print('Your list is empty. Add a word with: vocab add <word>');
        return EXIT_OK;
      }
      const wordWidth = Math.min(24, Math.max(...entries.map((entry) => entry.word.length)));
      const columns = ctx.io.stdout.isTTY ? ctx.io.stdout.columns ?? 80 : Infinity;
      for (const entry of entries) {
        const pos = entry.partOfSpeech ? `(${entry.partOfSpeech}) ` : '';
        const stats = sort === 'weakest' ? `  [${quizSummary(entry)}]` : '';
        const prefix = `${entry.word.padEnd(wordWidth)}  `;
        const rest = truncate(`${pos}${entry.definition}${stats}`, columns - prefix.length);
        ctx.print(`${ctx.out.bold(prefix)}${rest}`);
      }
      ctx.print(ctx.out.dim(`${entries.length} word${entries.length === 1 ? '' : 's'}`));
      return EXIT_OK;
    },
  },
  {
    name: 'lookup',
    summary: 'Look up a word in the dictionary (doesn’t save it)',
    usage: 'vocab lookup <word>',
    options: {},
    takesWord: true,
    async run(ctx, typed) {
      const result = await ctx.deps.lookupWord(typed);
      if (result.status !== 'found') {
        ctx.warn(describeLookupFailure(result, normalizeWord(typed)));
        return EXIT_FAIL;
      }
      const saved = findByWord(await ctx.loadWords(), result.word);
      const heading = [ctx.out.bold(result.word), result.phonetic && ctx.out.dim(result.phonetic), saved && ctx.out.green('(in your list)')]
        .filter(Boolean)
        .join('  ');
      ctx.print(heading);
      for (const line of formatMeanings(result.meanings, ctx.out)) ctx.print(line);
      if (!saved) ctx.print(ctx.out.dim(`Save it with: vocab add ${result.word}`));
      return EXIT_OK;
    },
  },
  {
    name: 'rm',
    summary: 'Remove a word from your list',
    usage: 'vocab rm <word> [-y]',
    options: { yes: { type: 'boolean', short: 'y' } },
    takesWord: true,
    async run(ctx, typed, values) {
      const words = await ctx.loadWords();
      const entry = requireWord(ctx, words, typed);
      if (!entry) return EXIT_FAIL;
      if (!values.yes) {
        if (!ctx.io.interactive) {
          ctx.warn('Not removed: add --yes to confirm when not running in a terminal.');
          return EXIT_FAIL;
        }
        if (!(await confirm(ctx, `Remove “${entry.word}”?`))) {
          ctx.print('Not removed.');
          return EXIT_FAIL;
        }
      }
      await ctx.saveWords(removeWord(words, entry.id).words);
      ctx.print(`${ctx.out.red('Removed')} ${ctx.out.bold(entry.word)}`);
      return EXIT_OK;
    },
  },
  {
    name: 'show',
    summary: 'Show a saved word with its definition and quiz stats',
    usage: 'vocab show <word>',
    options: {},
    takesWord: true,
    async run(ctx, typed) {
      const entry = requireWord(ctx, await ctx.loadWords(), typed);
      if (!entry) return EXIT_FAIL;
      for (const line of formatWordDetail(entry, ctx.out)) ctx.print(line);
      return EXIT_OK;
    },
  },
];

export const COMMAND_NAMES = commands.map((command) => command.name);

function findCommand(name: string): Command {
  return commands.find((command) => command.name === name)!;
}

function printHelp(ctx: Context, topic: string): number {
  if (topic) {
    const resolved = resolveCommand(topic, COMMAND_NAMES);
    if (resolved.kind !== 'match') {
      ctx.warn(`No command “${topic}”.`);
      return EXIT_USAGE;
    }
    const command = findCommand(resolved.name);
    ctx.print(`${command.summary}.`);
    ctx.print(`Usage: ${command.usage}`);
    return EXIT_OK;
  }
  ctx.print(`${ctx.out.bold('vocab')}: your vocabulary list on the command line`);
  ctx.print('');
  ctx.print('Usage: vocab <command> [options]');
  ctx.print('');
  ctx.print('Commands:');
  for (const command of commands) ctx.print(`  ${command.name.padEnd(8)}${command.summary}`);
  ctx.print('');
  ctx.print('Any unique prefix of a command works: `vocab lo strife` runs lookup.');
  ctx.print('');
  ctx.print('Options:');
  ctx.print('  --data <file>  Word list file (default: $VOCAB_DATA, else');
  ctx.print('                 $XDG_DATA_HOME or ~/.local/share, /vocab-builder/words.json)');
  ctx.print('  -h, --help     Show help');
  ctx.print('  --version      Show version');
  ctx.print('');
  ctx.print('Run `vocab help <command>` for a command’s options.');
  return EXIT_OK;
}

/** Index of the command name in argv: the first token that isn't an option or a global option's value. */
function findCommandIndex(argv: readonly string[]): number {
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--') return i + 1 < argv.length ? i + 1 : -1;
    if (token === '--data') {
      i++;
      continue;
    }
    if (!token.startsWith('-') || token === '-') return i;
  }
  return -1;
}

/** Runs the CLI with `argv` (arguments after `vocab`) and returns the exit code. */
export async function runCli(argv: readonly string[], io: CliIO, deps: CliDeps): Promise<number> {
  const out = createStyles(io.stdout, io.env);
  const err = createStyles(io.stderr, io.env);
  const print = (line = '') => io.stdout.write(`${line}\n`);
  const warn = (line: string) => io.stderr.write(`${line}\n`);

  const commandIndex = findCommandIndex(argv);
  let command: Command | undefined;
  if (commandIndex >= 0) {
    const resolved = resolveCommand(argv[commandIndex], COMMAND_NAMES);
    if (resolved.kind === 'ambiguous') {
      warn(`${err.red('error:')} “${argv[commandIndex]}” is ambiguous: ${resolved.candidates.join(', ')}. Type more letters.`);
      return EXIT_USAGE;
    }
    if (resolved.kind === 'unknown') {
      warn(`${err.red('error:')} unknown command “${argv[commandIndex]}”. Run \`vocab help\` to see commands.`);
      return EXIT_USAGE;
    }
    command = findCommand(resolved.name);
  }

  const rest = commandIndex >= 0 ? [...argv.slice(0, commandIndex), ...argv.slice(commandIndex + 1)] : [...argv];
  let values: OptionValues;
  let positionals: string[];
  try {
    ({ values, positionals } = parseArgs({
      args: rest,
      options: { ...GLOBAL_OPTIONS, ...command?.options },
      allowPositionals: true,
      strict: true,
    }) as { values: OptionValues; positionals: string[] });
  } catch (error) {
    warn(`${err.red('error:')} ${(error as Error).message.replace(/\. To specify a positional argument.*$/s, '.')}`);
    if (command) warn(`Usage: ${command.usage}`);
    return EXIT_USAGE;
  }

  const storage = new FileVocabStorage(
    resolveDataPath({ flag: values.data as string | undefined, env: io.env, home: io.home, cwd: io.cwd }),
  );
  const ctx: Context = {
    io,
    deps,
    out,
    err,
    storage,
    print,
    warn,
    loadWords: async () => (await storage.load())?.words ?? {},
    saveWords: (words) => storage.save({ words } satisfies VocabData),
  };

  if (values.version) {
    print(readVersion());
    return EXIT_OK;
  }
  if (values.help) return printHelp(ctx, command?.name ?? '');
  if (!command) {
    // PR 6 turns a bare `vocab` into the interactive prompt; for now, show help.
    return printHelp(ctx, '');
  }

  const word = positionals.join(' ').trim();
  if (command.takesWord && !word) {
    warn(`${err.red('error:')} ${command.name} needs a word.`);
    warn(`Usage: ${command.usage}`);
    return EXIT_USAGE;
  }

  try {
    return await command.run(ctx, word, values);
  } catch (error) {
    if (error instanceof UsageError) {
      warn(`${err.red('error:')} ${error.message}`);
      warn(`Usage: ${command.usage}`);
      return EXIT_USAGE;
    }
    if (error instanceof StorageError) {
      warn(`${err.red('error:')} ${error.message}`);
      return EXIT_FAIL;
    }
    throw error;
  }
}
