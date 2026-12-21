import { readFileSync } from 'node:fs';
import { access, readdir, readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs, type ParseArgsOptionsConfig } from 'node:util';

import {
  addInputFromLookup,
  addWord,
  MIN_WORDS_TO_QUIZ,
  findByWord,
  mergeWords,
  normalizeWord,
  parseVocabData,
  prefixMatches,
  removeWord,
  serializeVocabData,
  restoreWord,
  updateWord,
  type AddWordInput,
  type LookupResult,
  type VocabData,
  type VocabWord,
  type WordMap,
  type WordUpdates,
} from '@vocab-builder/core';

import { complete, FILES_MARKER, type CompletableCommand, type Completes } from './completion.ts';
import { definitionIndexes, formatMeanings, formatWordDetail, quizSummary, truncate } from './format.ts';
import { createStyles, type CliIO, type Styles } from './io.ts';
import { resolveDataPath } from './paths.ts';
import { QUIZ_MODES, runQuiz, type QuizMode } from './quiz.ts';
import { resolveCommand } from './resolveCommand.ts';
import { BASH_SCRIPT, ZSH_SCRIPT } from './shellScripts.ts';
import { FileVocabStorage, StorageError } from './storage.ts';

export interface CliDeps {
  lookupWord(word: string): Promise<LookupResult>;
  /** Dictionary words starting with `prefix`, for tab completion. */
  dictionaryWords(prefix: string, limit: number): Promise<string[]>;
  generateId(): string;
  now(): number;
  /** Randomness for quizzes (default Math.random); injectable for tests. */
  random?: () => number;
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

interface Command extends CompletableCommand {
  summary: string;
  usage: string;
  /** Positional words required (joined with spaces, so phrases work unquoted). */
  takesWord: boolean;
  /** What the word argument tab-completes from. */
  completes?: Completes;
  /** Only available inside the interactive prompt. */
  shellOnly?: boolean;
  run(ctx: Context, word: string, values: OptionValues): Promise<number>;
}

/** Thrown for bad input; printed with the command's usage and exit code 2. */
class UsageError extends Error {}

/** Expands a leading `~/` (the prompt has no shell to do it) and resolves against cwd. */
function userPath(io: CliIO, path: string): string {
  const expanded = path === '~' || path.startsWith('~/') ? join(io.home ?? homedir(), path.slice(1)) : path;
  return resolve(io.cwd, expanded);
}

async function exists(path: string): Promise<boolean> {
  return access(path).then(
    () => true,
    () => false,
  );
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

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
    completes: 'dictionary',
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
    name: 'completion',
    summary: 'Print a zsh or bash tab-completion script',
    usage: 'vocab completion zsh|bash   (e.g. in ~/.zshrc, after compinit: eval "$(vocab completion zsh)")',
    options: {},
    takesWord: true,
    completes: 'shells',
    async run(ctx, shell) {
      const scripts: Record<string, string> = { zsh: ZSH_SCRIPT, bash: BASH_SCRIPT };
      if (!Object.hasOwn(scripts, shell)) throw new UsageError(`Unsupported shell “${shell}”: use zsh or bash.`);
      ctx.io.stdout.write(scripts[shell]);
      return EXIT_OK;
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
    completes: 'saved',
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
    name: 'exit',
    summary: 'Leave the interactive prompt (or press Ctrl-D)',
    usage: 'exit',
    options: {},
    takesWord: false,
    shellOnly: true,
    async run(ctx) {
      if (ctx.io.session) ctx.io.session.exitRequested = true;
      return EXIT_OK;
    },
  },
  {
    name: 'export',
    summary: 'Save your word list to a file (or print it), e.g. for a backup',
    usage: 'vocab export [file] [-f]   (no file or - prints to stdout; -f overwrites an existing file)',
    options: { force: { type: 'boolean', short: 'f' } },
    takesWord: false,
    completes: 'files',
    async run(ctx, file, values) {
      const words = await ctx.loadWords();
      const count = plural(Object.keys(words).length, 'word');
      if (!file || file === '-') {
        ctx.io.stdout.write(serializeVocabData({ words }, 2) + '\n');
        return EXIT_OK;
      }
      const path = userPath(ctx.io, file);
      if (!values.force && (await exists(path))) {
        ctx.warn(`${path} already exists. Use -f to overwrite it.`);
        return EXIT_FAIL;
      }
      await new FileVocabStorage(path).save({ words });
      ctx.print(`${ctx.out.green('Exported')} ${count} to ${path}`);
      return EXIT_OK;
    },
  },
  {
    name: 'help',
    summary: 'Show help for vocab or a command',
    usage: 'vocab help [command]',
    options: {},
    takesWord: false,
    completes: 'commands',
    async run(ctx, topic) {
      return printHelp(ctx, topic);
    },
  },
  {
    name: 'import',
    summary: 'Add words from an exported file (keeps their stats)',
    usage: 'vocab import <file> [--replace] [-y]   (default: add new words, skip ones you have; --replace swaps your whole list)',
    options: { replace: { type: 'boolean' }, yes: { type: 'boolean', short: 'y' } },
    takesWord: true,
    completes: 'files',
    async run(ctx, file, values) {
      const path = userPath(ctx.io, file);
      let incoming: VocabWord[];
      try {
        incoming = Object.values(parseVocabData(await readFile(path, 'utf8')).words);
      } catch (error) {
        const reason = (error as NodeJS.ErrnoException).code === 'ENOENT' ? 'no such file' : (error as Error).message;
        ctx.warn(`Couldn't import ${path}: ${reason}`);
        return EXIT_FAIL;
      }
      const words = await ctx.loadWords();
      const current = Object.keys(words).length;

      if (values.replace) {
        if (!values.yes) {
          if (!ctx.io.interactive) {
            ctx.warn('Not imported: add --yes to confirm replacing your list when not running in a terminal.');
            return EXIT_FAIL;
          }
          if (!(await confirm(ctx, `Replace your ${plural(current, 'word')} with ${plural(incoming.length, 'word')} from ${file}?`))) {
            ctx.print('Not imported.');
            return EXIT_FAIL;
          }
        }
        const { words: replaced, added } = mergeWords({}, incoming, ctx.deps);
        await ctx.saveWords(replaced);
        ctx.print(`${ctx.out.green('Replaced')} your list with ${plural(added.length, 'word')} from ${path}`);
        return EXIT_OK;
      }

      const { words: merged, added, skipped } = mergeWords(words, incoming, ctx.deps);
      if (added.length) await ctx.saveWords(merged);
      ctx.print(`${ctx.out.green('Imported')} ${plural(added.length, 'new word')} from ${path}`);
      if (skipped.length) {
        const names = skipped.map((entry) => entry.word);
        const shown = names.slice(0, 10).join(', ') + (names.length > 10 ? `, and ${names.length - 10} more` : '');
        ctx.print(ctx.out.dim(`Skipped ${plural(skipped.length, 'word')} already in your list: ${shown}`));
      }
      return EXIT_OK;
    },
  },
  {
    name: 'list',
    summary: 'List your words',
    usage: 'vocab list [-s alpha|recent|weakest]',
    options: { sort: { type: 'string', short: 's', default: 'alpha' } },
    optionChoices: { sort: ['alpha', 'recent', 'weakest'] },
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
    completes: 'dictionary',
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
    name: 'quiz',
    summary: 'Quiz yourself: match words to definitions, or true/false',
    usage: 'vocab quiz [-m match|tf|mixed] [-c count]   (default: match, all words)',
    options: {
      mode: { type: 'string', short: 'm', default: 'match' },
      count: { type: 'string', short: 'c' },
    },
    optionChoices: { mode: QUIZ_MODES },
    takesWord: false,
    async run(ctx, extra, values) {
      if (extra) throw new UsageError(`quiz takes no word (got “${extra}”).`);
      const mode = String(values.mode);
      if (!(QUIZ_MODES as readonly string[]).includes(mode)) {
        throw new UsageError(`Unknown mode “${mode}”: use ${QUIZ_MODES.join(', ')}.`);
      }
      let count: number | undefined;
      if (values.count !== undefined) {
        count = Number(values.count);
        if (!Number.isInteger(count) || count < MIN_WORDS_TO_QUIZ) {
          throw new UsageError(`--count must be a whole number of at least ${MIN_WORDS_TO_QUIZ}.`);
        }
      }
      if (!ctx.io.interactive) {
        ctx.warn('A quiz needs a terminal to answer in.');
        return EXIT_FAIL;
      }
      const words = await ctx.loadWords();
      if (Object.keys(words).length < MIN_WORDS_TO_QUIZ) {
        ctx.warn(`Add at least ${MIN_WORDS_TO_QUIZ} words to your list before taking a quiz.`);
        return EXIT_FAIL;
      }
      await runQuiz(
        {
          print: ctx.print,
          warn: ctx.warn,
          ask: (question) => ctx.io.ask(question),
          styles: ctx.out,
          save: ctx.saveWords,
          random: ctx.deps.random,
        },
        words,
        { mode: mode as QuizMode, count },
      );
      return EXIT_OK;
    },
  },
  {
    name: 'quit',
    summary: 'Leave the interactive prompt (same as exit)',
    usage: 'quit',
    options: {},
    takesWord: false,
    shellOnly: true,
    async run(ctx) {
      if (ctx.io.session) ctx.io.session.exitRequested = true;
      return EXIT_OK;
    },
  },
  {
    name: 'rm',
    summary: 'Remove a word from your list',
    usage: 'vocab rm <word> [-y]',
    options: { yes: { type: 'boolean', short: 'y' } },
    takesWord: true,
    completes: 'saved',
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
      if (ctx.io.session) {
        ctx.io.session.lastRemoved = entry;
        ctx.print(`${ctx.out.red('Removed')} ${ctx.out.bold(entry.word)} ${ctx.out.dim('(type undo to restore it)')}`);
      } else {
        ctx.print(`${ctx.out.red('Removed')} ${ctx.out.bold(entry.word)}`);
      }
      return EXIT_OK;
    },
  },
  {
    name: 'show',
    summary: 'Show a saved word with its definition and quiz stats',
    usage: 'vocab show <word>',
    options: {},
    takesWord: true,
    completes: 'saved',
    async run(ctx, typed) {
      const entry = requireWord(ctx, await ctx.loadWords(), typed);
      if (!entry) return EXIT_FAIL;
      for (const line of formatWordDetail(entry, ctx.out)) ctx.print(line);
      return EXIT_OK;
    },
  },
  {
    name: 'undo',
    summary: 'Put back the word you last removed',
    usage: 'undo',
    options: {},
    takesWord: false,
    shellOnly: true,
    async run(ctx) {
      const entry = ctx.io.session?.lastRemoved;
      if (!entry) {
        ctx.warn('Nothing to undo.');
        return EXIT_FAIL;
      }
      const words = await ctx.loadWords();
      if (findByWord(words, entry.word)) {
        ctx.warn(`“${entry.word}” is already back in your list.`);
      } else {
        await ctx.saveWords(restoreWord(words, entry));
        ctx.print(`${ctx.out.green('Restored')} ${ctx.out.bold(entry.word)}`);
      }
      ctx.io.session!.lastRemoved = null;
      return EXIT_OK;
    },
  },
];

/** Commands available in a context: shell-only ones (undo, exit, quit) inside the interactive prompt. */
export function availableCommands(inShell: boolean): Command[] {
  return commands.filter((command) => inShell || !command.shellOnly);
}

export const COMMAND_NAMES = availableCommands(false).map((command) => command.name);

function findCommand(name: string): Command {
  return commands.find((command) => command.name === name)!;
}

/** Shows a usage line without the `vocab ` prefix inside the interactive prompt. */
function usageFor(command: Command, inShell: boolean): string {
  return inShell ? command.usage.replace(/^vocab /, '') : command.usage;
}

function printHelp(ctx: Context, topic: string): number {
  const inShell = Boolean(ctx.io.session);
  const available = availableCommands(inShell);
  if (topic) {
    const resolved = resolveCommand(topic, available.map((command) => command.name));
    if (resolved.kind !== 'match') {
      ctx.warn(`No command “${topic}”.`);
      return EXIT_USAGE;
    }
    const command = findCommand(resolved.name);
    ctx.print(`${command.summary}.`);
    ctx.print(`Usage: ${usageFor(command, inShell)}`);
    return EXIT_OK;
  }
  if (inShell) {
    ctx.print('Commands (type them without `vocab`; Tab completes commands and words):');
    for (const command of available) ctx.print(`  ${command.name.padEnd(11)}${command.summary}`);
    ctx.print('');
    ctx.print('Any unique prefix of a command works: `lo strife` runs lookup.');
    ctx.print('Run `help <command>` for a command’s options.');
    return EXIT_OK;
  }
  ctx.print(`${ctx.out.bold('vocab')}: your vocabulary list on the command line`);
  ctx.print('');
  ctx.print('Usage: vocab [command] [options]');
  ctx.print('Run `vocab` with no command in a terminal for an interactive prompt with tab completion.');
  ctx.print('');
  ctx.print('Commands:');
  for (const command of available) ctx.print(`  ${command.name.padEnd(11)}${command.summary}`);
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

  if (argv[0] === COMPLETE_COMMAND) return runComplete(argv.slice(1), io, deps);

  const inShell = Boolean(io.session);
  const names = availableCommands(inShell).map((entry) => entry.name);
  const commandIndex = findCommandIndex(argv);
  let command: Command | undefined;
  if (commandIndex >= 0) {
    const resolved = resolveCommand(argv[commandIndex], names);
    if (resolved.kind === 'ambiguous') {
      warn(`${err.red('error:')} “${argv[commandIndex]}” is ambiguous: ${resolved.candidates.join(', ')}. Type more letters.`);
      return EXIT_USAGE;
    }
    if (resolved.kind === 'unknown') {
      warn(`${err.red('error:')} unknown command “${argv[commandIndex]}”. Run \`${inShell ? '' : 'vocab '}help\` to see commands.`);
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
    if (command) warn(`Usage: ${usageFor(command, inShell)}`);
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
    warn(`Usage: ${usageFor(command, inShell)}`);
    return EXIT_USAGE;
  }

  try {
    return await command.run(ctx, word, values);
  } catch (error) {
    if (error instanceof UsageError) {
      warn(`${err.red('error:')} ${error.message}`);
      warn(`Usage: ${usageFor(command, inShell)}`);
      return EXIT_USAGE;
    }
    if (error instanceof StorageError) {
      warn(`${err.red('error:')} ${error.message}`);
      return EXIT_FAIL;
    }
    throw error;
  }
}

/** Hidden command the zsh/bash completion scripts call: `vocab __complete -- <words…>`. */
export const COMPLETE_COMMAND = '__complete';

/** The word-list file for a set of arguments (honoring --data), for completion. */
function dataPathFor(args: readonly string[], io: CliIO): string {
  const i = args.indexOf('--data');
  const flag = i >= 0 ? args[i + 1] : args.find((arg) => arg.startsWith('--data='))?.slice('--data='.length);
  return resolveDataPath({ flag, env: io.env, home: io.home, cwd: io.cwd });
}

/** Completion candidates for a partial command line, using the user's words and the dictionary. */
export async function completeLine(
  before: string[],
  current: string,
  io: CliIO,
  deps: CliDeps,
  mode: 'prompt' | 'shell-script' = 'prompt',
): Promise<string[]> {
  const storage = new FileVocabStorage(dataPathFor(before, io));
  return complete(before, current, availableCommands(Boolean(io.session)), {
    async savedWords() {
      try {
        return Object.values((await storage.load())?.words ?? {}).map((entry) => entry.word);
      } catch {
        return [];
      }
    },
    dictionaryWords: (prefix, limit) => deps.dictionaryWords(prefix, limit).catch(() => []),
    files: (prefix) => (mode === 'shell-script' ? Promise.resolve([FILES_MARKER]) : listFiles(prefix, io)),
  });
}

/** Paths starting with `prefix`, for the prompt (directories end in /). Keeps a typed `~/`. */
async function listFiles(prefix: string, io: CliIO): Promise<string[]> {
  const slash = prefix.lastIndexOf('/');
  const dirPart = slash >= 0 ? prefix.slice(0, slash + 1) : '';
  const base = prefix.slice(slash + 1);
  try {
    const entries = await readdir(userPath(io, dirPart || '.'), { withFileTypes: true });
    return entries
      .filter((entry) => entry.name.startsWith(base) && (base.startsWith('.') || !entry.name.startsWith('.')))
      .map((entry) => `${dirPart}${entry.name}${entry.isDirectory() ? '/' : ''}`)
      .sort();
  } catch {
    return [];
  }
}

async function runComplete(args: readonly string[], io: CliIO, deps: CliDeps): Promise<number> {
  const words = args[0] === '--' ? args.slice(1) : [...args];
  const current = words.pop() ?? '';
  for (const candidate of await completeLine(words, current, io, deps, 'shell-script')) io.stdout.write(`${candidate}\n`);
  return EXIT_OK;
}
