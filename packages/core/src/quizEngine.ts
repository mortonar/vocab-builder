import type { VocabWord } from './types.ts';

export const QUIZ_BATCH_SIZE = 4;
export const MIN_WORDS_TO_QUIZ = 2;

/** Returns a number in [0, 1). Injectable so tests can make quizzes deterministic. */
export type RandomSource = () => number;

export function shuffle<T>(items: readonly T[], random: RandomSource = Math.random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Splits items into batches of at most `batchSize`. A trailing batch of exactly
 * one item (trivially auto-matched, since there'd be nothing else to pair it
 * against) is folded into the previous batch instead.
 */
export function chunkIntoBatches<T>(items: readonly T[], batchSize: number): T[][] {
  const batches: T[][] = [];
  for (let i = 0; i < items.length; i += batchSize) {
    batches.push(items.slice(i, i + batchSize));
  }
  if (batches.length > 1 && batches[batches.length - 1].length === 1) {
    const [stray] = batches.pop()!;
    batches[batches.length - 1].push(stray);
  }
  return batches;
}

export interface QuizResult {
  id: string;
  word: string;
  /** True when the word was answered right on the first try. */
  wasCorrect: boolean;
}

// ---------------------------------------------------------------------------
// Matching quiz: pair each word in a batch with its definition.
// ---------------------------------------------------------------------------

export interface MatchingQuiz {
  /** Words per batch, in display order. */
  batches: VocabWord[][];
  /** Word ids per batch in the (shuffled) order their definitions are shown. */
  definitionOrders: string[][];
  batchIndex: number;
  /** Ids matched so far in the current batch. */
  matched: string[];
  /** Ids that had at least one wrong pairing; they count as missed once matched. */
  missed: string[];
  results: QuizResult[];
}

export type MatchOutcome = { correct: true; result: QuizResult; batchComplete: boolean } | { correct: false };

export function createMatchingQuiz(
  words: readonly VocabWord[],
  options: { batchSize?: number; random?: RandomSource } = {},
): MatchingQuiz {
  const random = options.random ?? Math.random;
  const batches = chunkIntoBatches(shuffle(words, random), options.batchSize ?? QUIZ_BATCH_SIZE);
  return {
    batches,
    definitionOrders: batches.map((batch) => shuffle(batch, random).map((word) => word.id)),
    batchIndex: 0,
    matched: [],
    missed: [],
    results: [],
  };
}

export function isQuizFinished(quiz: MatchingQuiz): boolean {
  return quiz.batchIndex >= quiz.batches.length;
}

export function currentBatch(quiz: MatchingQuiz): VocabWord[] {
  return quiz.batches[quiz.batchIndex] ?? [];
}

/** Words in the current batch still waiting to be matched, in display order. */
export function remainingWords(quiz: MatchingQuiz): VocabWord[] {
  return currentBatch(quiz).filter((word) => !quiz.matched.includes(word.id));
}

/** Definitions still on offer in the current batch, in their shuffled order (as words). */
export function remainingDefinitions(quiz: MatchingQuiz): VocabWord[] {
  const batch = currentBatch(quiz);
  const order = quiz.definitionOrders[quiz.batchIndex] ?? [];
  return order
    .filter((id) => !quiz.matched.includes(id))
    .map((id) => batch.find((word) => word.id === id))
    .filter((word): word is VocabWord => word !== undefined);
}

/**
 * Pairs the word `wordId` with the definition belonging to `definitionWordId`.
 * A wrong pairing marks the chosen word as missed; a right one records a result
 * (correct only if the word was never mis-paired) and advances when the batch is done.
 * Pairings outside the current batch, or of already-matched words, are ignored.
 */
export function answerMatch(
  quiz: MatchingQuiz,
  wordId: string,
  definitionWordId: string,
): { quiz: MatchingQuiz; outcome: MatchOutcome | null } {
  const pending = remainingWords(quiz);
  const word = pending.find((entry) => entry.id === wordId);
  if (!word || !pending.some((entry) => entry.id === definitionWordId)) {
    return { quiz, outcome: null };
  }

  if (wordId !== definitionWordId) {
    const missed = quiz.missed.includes(wordId) ? quiz.missed : [...quiz.missed, wordId];
    return { quiz: { ...quiz, missed }, outcome: { correct: false } };
  }

  const result: QuizResult = { id: word.id, word: word.word, wasCorrect: !quiz.missed.includes(word.id) };
  const matched = [...quiz.matched, word.id];
  const batchComplete = matched.length === currentBatch(quiz).length;
  return {
    quiz: {
      ...quiz,
      batchIndex: batchComplete ? quiz.batchIndex + 1 : quiz.batchIndex,
      matched: batchComplete ? [] : matched,
      results: [...quiz.results, result],
    },
    outcome: { correct: true, result, batchComplete },
  };
}

// ---------------------------------------------------------------------------
// True/false quiz: "<word> means <definition>" — true or false?
// ---------------------------------------------------------------------------

export interface TrueFalseQuestion {
  wordId: string;
  word: string;
  /** The definition shown to the user: the word's own, or another word's. */
  shownDefinition: string;
  /** The word's real definition (to reveal after answering). */
  definition: string;
  isTrue: boolean;
}

function sameText(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/**
 * Builds up to `count` true/false questions (default: one per word), each word asked
 * once. Roughly half show the word's real definition; the rest borrow a different
 * definition from another word. A word whose definition no other word differs from
 * is always asked as a true statement. `ask` limits which words are asked about
 * (default: all of `words`); wrong definitions are still drawn from all of `words`.
 */
export function createTrueFalseQuestions(
  words: readonly VocabWord[],
  options: { count?: number; random?: RandomSource; ask?: readonly VocabWord[] } = {},
): TrueFalseQuestion[] {
  const random = options.random ?? Math.random;
  const pool = options.ask ?? words;
  const count = Math.max(0, Math.min(options.count ?? pool.length, pool.length));
  return shuffle(pool, random)
    .slice(0, count)
    .map((word) => {
      const decoys = words.filter((other) => other.id !== word.id && !sameText(other.definition, word.definition));
      const askFalse = decoys.length > 0 && random() < 0.5;
      const shownDefinition = askFalse ? decoys[Math.floor(random() * decoys.length)].definition : word.definition;
      return { wordId: word.id, word: word.word, shownDefinition, definition: word.definition, isTrue: !askFalse };
    });
}

/** Scores one answer: `answer` is what the user claimed ("true" = the word means the shown definition). */
export function answerTrueFalse(question: TrueFalseQuestion, answer: boolean): QuizResult {
  return { id: question.wordId, word: question.word, wasCorrect: answer === question.isTrue };
}
