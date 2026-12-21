import {
  answerMatch,
  answerTrueFalse,
  createMatchingQuiz,
  createTrueFalseQuestions,
  isQuizFinished,
  MIN_WORDS_TO_QUIZ,
  recordQuizResult,
  remainingDefinitions,
  remainingWords,
  shuffle,
  type MatchingQuiz,
  type QuizResult,
  type RandomSource,
  type VocabWord,
  type WordMap,
} from '@vocab-builder/core';

import type { Styles } from './io.ts';

export const QUIZ_MODES = ['match', 'tf', 'mixed'] as const;
export type QuizMode = (typeof QUIZ_MODES)[number];

export interface QuizIO {
  print(line?: string): void;
  warn(line: string): void;
  /** Resolves to null when input ends (Ctrl-D) or the question is cancelled (Ctrl-C). */
  ask(question: string): Promise<string | null>;
  styles: Styles;
  /** Persists the word list after each scored answer, so stopping early keeps the stats. */
  save(words: WordMap): Promise<void>;
  random?: RandomSource;
}

/** Letters for definitions in a matching batch: a, b, c, … */
const letter = (index: number) => String.fromCharCode(97 + index);

/**
 * Pairs typed in a matching batch: "1b", "1 b", "b1", several per line ("1b 2a").
 * Returns [wordNumber, definitionLetter] pairs.
 */
export function parsePairs(input: string): [number, string][] {
  const pairs: [number, string][] = [];
  for (const match of input.toLowerCase().matchAll(/(\d+)\s*([a-z])(?![a-z])|(?<![a-z])([a-z])\s*(\d+)/g)) {
    if (match[1]) pairs.push([Number(match[1]), match[2]]);
    else pairs.push([Number(match[4]), match[3]]);
  }
  return pairs;
}

/** y/yes/t/true → true, n/no/f/false → false, anything else → undefined. */
export function parseTrueFalse(input: string): boolean | undefined {
  const answer = input.trim().toLowerCase();
  if (['t', 'true', 'y', 'yes'].includes(answer)) return true;
  if (['f', 'false', 'n', 'no'].includes(answer)) return false;
  return undefined;
}

const isStop = (answer: string | null) => answer === null || /^(q|quit|exit)$/i.test(answer.trim());

interface QuizState {
  words: WordMap;
  results: QuizResult[];
  stopped: boolean;
}

async function record(io: QuizIO, state: QuizState, result: QuizResult) {
  state.results.push(result);
  state.words = recordQuizResult(state.words, result.id, result.wasCorrect);
  await io.save(state.words);
}

async function runMatching(io: QuizIO, state: QuizState, words: VocabWord[]) {
  const s = io.styles;
  let quiz: MatchingQuiz = createMatchingQuiz(words, { random: io.random });
  io.print(s.dim('Match each word to its definition: type a number and a letter, like 1b (several at once: 1b 2a). q stops.'));

  while (!isQuizFinished(quiz)) {
    const batchIndex = quiz.batchIndex;
    const batch = quiz.batches[batchIndex];
    const order = quiz.definitionOrders[batchIndex];
    const pending = remainingWords(quiz);
    const definitions = remainingDefinitions(quiz);

    io.print('');
    io.print(s.bold(`Batch ${batchIndex + 1} of ${quiz.batches.length}`));
    for (const word of pending) io.print(`  ${s.bold(`${batch.indexOf(word) + 1}.`)} ${word.word}`);
    io.print('');
    for (const word of definitions) io.print(`  ${s.bold(`${letter(order.indexOf(word.id))}.`)} ${word.definition}`);

    const answer = await io.ask('Match: ');
    if (isStop(answer)) {
      state.stopped = true;
      return;
    }
    const pairs = parsePairs(answer!);
    if (pairs.length === 0) {
      io.warn('Type a word number and a definition letter, like 1b.');
      continue;
    }
    for (const [number, defLetter] of pairs) {
      const word = batch[number - 1];
      const definitionWordId = order[defLetter.charCodeAt(0) - 97];
      if (!word || !definitionWordId) {
        io.warn(`${number}${defLetter}: no such word or definition in this batch.`);
        continue;
      }
      const { quiz: next, outcome } = answerMatch(quiz, word.id, definitionWordId);
      if (!outcome) {
        io.warn(`${number}${defLetter}: ${word.word} is already matched.`);
        continue;
      }
      quiz = next;
      if (outcome.correct) {
        io.print(`${s.green('✓')} ${word.word}${outcome.result.wasCorrect ? '' : s.dim(' (counted as missed)')}`);
        await record(io, state, outcome.result);
        if (outcome.batchComplete) break; // remaining pairs on this line referred to the finished batch
      } else {
        io.print(`${s.red('✗')} ${word.word} doesn't mean that. Try again.`);
      }
    }
  }
}

async function runTrueFalse(io: QuizIO, state: QuizState, all: VocabWord[], ask: VocabWord[]) {
  const s = io.styles;
  const questions = createTrueFalseQuestions(all, { ask, random: io.random });
  io.print(s.dim('True or false? Answer t or f (y/n work too). q stops.'));
  for (const [i, question] of questions.entries()) {
    io.print('');
    io.print(`${s.dim(`${i + 1}/${questions.length}`)}  ${s.bold(question.word)} means: ${question.shownDefinition}`);
    let answer: boolean | undefined;
    while (answer === undefined) {
      const typed = await io.ask('True or false? [t/f] ');
      if (isStop(typed)) {
        state.stopped = true;
        return;
      }
      answer = parseTrueFalse(typed!);
      if (answer === undefined) io.warn('Answer t (true) or f (false).');
    }
    const result = answerTrueFalse(question, answer);
    if (result.wasCorrect) {
      io.print(`${s.green('✓ Right.')}${question.isTrue ? '' : ` ${question.word} actually means: ${question.definition}`}`);
    } else {
      io.print(`${s.red(`✗ That's ${question.isTrue ? 'true' : 'false'}.`)} ${question.word} means: ${question.definition}`);
    }
    await record(io, state, result);
  }
}

/**
 * Runs a quiz over `count` random words (default: all). `match` pairs words with
 * definitions in batches (like the app), `tf` asks true/false questions, `mixed` splits
 * the words between the two. Each answer updates the word's quiz stats and is saved
 * immediately. Returns the results so far (also when stopped early).
 */
export async function runQuiz(
  io: QuizIO,
  words: WordMap,
  options: { mode: QuizMode; count?: number },
): Promise<QuizResult[]> {
  const all = Object.values(words);
  const chosen = shuffle(all, io.random).slice(0, options.count ?? all.length);
  const state: QuizState = { words, results: [], stopped: false };

  if (options.mode === 'match') {
    await runMatching(io, state, chosen);
  } else if (options.mode === 'tf') {
    await runTrueFalse(io, state, all, chosen);
  } else {
    // A matching round needs at least 2 words; the rest (at least half) get true/false.
    const matchCount = Math.floor(chosen.length / 2) >= MIN_WORDS_TO_QUIZ ? Math.floor(chosen.length / 2) : 0;
    if (matchCount) await runMatching(io, state, chosen.slice(0, matchCount));
    if (!state.stopped) await runTrueFalse(io, state, all, chosen.slice(matchCount));
  }

  printSummary(io, state, words);
  return state.results;
}

function printSummary(io: QuizIO, state: QuizState, original: WordMap) {
  const s = io.styles;
  io.print('');
  if (state.results.length === 0) {
    io.print('Quiz stopped. No answers recorded.');
    return;
  }
  const correct = state.results.filter((result) => result.wasCorrect).length;
  io.print(s.bold(`${state.stopped ? 'Stopped. ' : 'Quiz complete. '}${correct} / ${state.results.length} correct`));
  const missed = state.results.filter((result) => !result.wasCorrect);
  if (missed.length) {
    io.print('Review these:');
    for (const result of missed) io.print(`  ${s.bold(result.word)}: ${original[result.id]?.definition ?? ''}`);
  }
}
