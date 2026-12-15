import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  answerMatch,
  answerTrueFalse,
  chunkIntoBatches,
  createMatchingQuiz,
  createTrueFalseQuestions,
  currentBatch,
  isQuizFinished,
  remainingDefinitions,
  remainingWords,
  shuffle,
  type MatchingQuiz,
} from '../src/quizEngine.ts';
import type { VocabWord } from '../src/types.ts';

describe('shuffle', () => {
  it('returns a permutation without mutating the input', () => {
    const input = [1, 2, 3, 4, 5, 6, 7, 8];
    const copy = [...input];
    const result = shuffle(input);
    assert.deepEqual(input, copy);
    assert.deepEqual([...result].sort((a, b) => a - b), copy);
  });
});

describe('chunkIntoBatches', () => {
  it('splits into batches of the given size', () => {
    assert.deepEqual(chunkIntoBatches([1, 2, 3, 4, 5, 6, 7, 8], 4), [
      [1, 2, 3, 4],
      [5, 6, 7, 8],
    ]);
    assert.deepEqual(chunkIntoBatches([1, 2, 3, 4, 5, 6], 4), [
      [1, 2, 3, 4],
      [5, 6],
    ]);
  });

  it('folds a trailing single item into the previous batch', () => {
    assert.deepEqual(chunkIntoBatches([1, 2, 3, 4, 5], 4), [[1, 2, 3, 4, 5]]);
  });

  it('keeps a lone item when it is the only batch', () => {
    assert.deepEqual(chunkIntoBatches([1], 4), [[1]]);
    assert.deepEqual(chunkIntoBatches([], 4), []);
  });
});

function makeWords(n: number, definition?: (i: number) => string): VocabWord[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `w${i}`,
    word: `word${i}`,
    definition: definition ? definition(i) : `definition ${i}`,
    source: 'manual',
    createdAt: 0,
    stats: { correctCount: 0, incorrectCount: 0 },
  }));
}

/** Deterministic PRNG (mulberry32) so tests don't depend on Math.random. */
function seeded(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function matchAll(quiz: MatchingQuiz): MatchingQuiz {
  while (!isQuizFinished(quiz)) {
    const [next] = remainingWords(quiz);
    quiz = answerMatch(quiz, next.id, next.id).quiz;
  }
  return quiz;
}

describe('shuffle with an injected random source', () => {
  it('is deterministic for the same seed', () => {
    assert.deepEqual(shuffle([1, 2, 3, 4, 5], seeded(7)), shuffle([1, 2, 3, 4, 5], seeded(7)));
  });
});

describe('createMatchingQuiz', () => {
  it('batches every word once, with a definition order per batch', () => {
    const quiz = createMatchingQuiz(makeWords(9), { random: seeded(1) });
    assert.deepEqual(quiz.batches.map((batch) => batch.length), [4, 5]);
    const ids = quiz.batches.flat().map((word) => word.id).sort();
    assert.deepEqual(ids, makeWords(9).map((word) => word.id).sort());
    quiz.batches.forEach((batch, i) =>
      assert.deepEqual([...quiz.definitionOrders[i]].sort(), batch.map((word) => word.id).sort()),
    );
    assert.equal(isQuizFinished(quiz), false);
  });

  it('shows remaining definitions in the shuffled order', () => {
    const quiz = createMatchingQuiz(makeWords(4), { random: seeded(3) });
    assert.deepEqual(remainingDefinitions(quiz).map((word) => word.id), quiz.definitionOrders[0]);
  });
});

describe('answerMatch', () => {
  it('records a first-try match as correct and removes it from both columns', () => {
    const quiz = createMatchingQuiz(makeWords(4), { random: seeded(2) });
    const target = remainingWords(quiz)[0];
    const { quiz: next, outcome } = answerMatch(quiz, target.id, target.id);
    assert.deepEqual(outcome, { correct: true, result: { id: target.id, word: target.word, wasCorrect: true }, batchComplete: false });
    assert.ok(!remainingWords(next).some((word) => word.id === target.id));
    assert.ok(!remainingDefinitions(next).some((word) => word.id === target.id));
  });

  it('counts a word as missed after a wrong pairing, even once matched', () => {
    let quiz = createMatchingQuiz(makeWords(4), { random: seeded(4) });
    const [a, b] = remainingWords(quiz);
    const wrong = answerMatch(quiz, a.id, b.id);
    assert.deepEqual(wrong.outcome, { correct: false });
    assert.deepEqual(wrong.quiz.missed, [a.id]);
    quiz = answerMatch(wrong.quiz, a.id, b.id).quiz; // second miss doesn't duplicate
    assert.deepEqual(quiz.missed, [a.id]);
    const right = answerMatch(quiz, a.id, a.id);
    assert.ok(right.outcome?.correct && right.outcome.result.wasCorrect === false);
  });

  it('advances batches and finishes with one result per word', () => {
    const quiz = matchAll(createMatchingQuiz(makeWords(10), { random: seeded(5) }));
    assert.equal(isQuizFinished(quiz), true);
    assert.equal(quiz.results.length, 10);
    assert.ok(quiz.results.every((result) => result.wasCorrect));
    assert.deepEqual(currentBatch(quiz), []);
  });

  it('reports batchComplete on the last match of a batch', () => {
    let quiz = createMatchingQuiz(makeWords(2), { random: seeded(6) });
    const [first, second] = remainingWords(quiz);
    quiz = answerMatch(quiz, first.id, first.id).quiz;
    const last = answerMatch(quiz, second.id, second.id);
    assert.ok(last.outcome?.correct && last.outcome.batchComplete);
    assert.equal(isQuizFinished(last.quiz), true);
  });

  it('ignores ids that are not pending in the current batch', () => {
    const quiz = createMatchingQuiz(makeWords(8), { random: seeded(8) });
    const otherBatchWord = quiz.batches[1][0];
    const pending = remainingWords(quiz)[0];
    assert.deepEqual(answerMatch(quiz, otherBatchWord.id, otherBatchWord.id), { quiz, outcome: null });
    assert.deepEqual(answerMatch(quiz, pending.id, otherBatchWord.id), { quiz, outcome: null });
    assert.deepEqual(answerMatch(quiz, 'constructor', pending.id), { quiz, outcome: null });
  });
});

describe('createTrueFalseQuestions', () => {
  it('asks each word once, up to count', () => {
    const words = makeWords(6);
    const all = createTrueFalseQuestions(words, { random: seeded(9) });
    assert.equal(all.length, 6);
    assert.equal(new Set(all.map((q) => q.wordId)).size, 6);
    assert.equal(createTrueFalseQuestions(words, { count: 3, random: seeded(9) }).length, 3);
    assert.equal(createTrueFalseQuestions(words, { count: 99 }).length, 6);
    assert.equal(createTrueFalseQuestions(words, { count: -1 }).length, 0);
  });

  it('shows the real definition for true questions and another word\'s for false ones', () => {
    const words = makeWords(8);
    const questions = createTrueFalseQuestions(words, { random: seeded(10) });
    for (const q of questions) {
      const word = words.find((w) => w.id === q.wordId)!;
      assert.equal(q.definition, word.definition);
      if (q.isTrue) assert.equal(q.shownDefinition, word.definition);
      else {
        assert.notEqual(q.shownDefinition, word.definition);
        assert.ok(words.some((w) => w.id !== q.wordId && w.definition === q.shownDefinition));
      }
    }
  });

  it('mixes true and false questions over a large sample', () => {
    const questions = createTrueFalseQuestions(makeWords(200), { random: seeded(11) });
    const trueCount = questions.filter((q) => q.isTrue).length;
    assert.ok(trueCount > 60 && trueCount < 140, `trueCount=${trueCount}`);
  });

  it('never uses a decoy whose definition matches the real one', () => {
    const words = makeWords(4, (i) => (i < 3 ? 'Same meaning.' : 'Different.'));
    for (let seed = 0; seed < 50; seed++) {
      for (const q of createTrueFalseQuestions(words, { random: seeded(seed) })) {
        if (!q.isTrue) assert.notEqual(q.shownDefinition.toLowerCase(), q.definition.toLowerCase());
      }
    }
  });

  it('asks only the given words, borrowing wrong definitions from the whole list', () => {
    const words = makeWords(10);
    const ask = words.slice(0, 2);
    for (let seed = 0; seed < 20; seed++) {
      const questions = createTrueFalseQuestions(words, { ask, random: seeded(seed) });
      assert.deepEqual(questions.map((q) => q.wordId).sort(), ['w0', 'w1']);
      for (const q of questions) assert.ok(words.some((w) => w.definition === q.shownDefinition));
    }
    const decoysUsed = new Set(
      Array.from({ length: 50 }, (_, seed) => createTrueFalseQuestions(words, { ask, random: seeded(seed) }))
        .flat()
        .filter((q) => !q.isTrue)
        .map((q) => q.shownDefinition),
    );
    assert.ok([...decoysUsed].some((d) => !ask.some((w) => w.definition === d)), 'decoys come from outside `ask` too');
  });

  it('asks a true question when every other definition is identical', () => {
    const words = makeWords(3, () => 'Same meaning.');
    assert.ok(createTrueFalseQuestions(words, { random: () => 0 }).every((q) => q.isTrue));
  });
});

describe('answerTrueFalse', () => {
  it('scores the answer against isTrue', () => {
    const q = { wordId: 'w1', word: 'w', shownDefinition: 'x', definition: 'x', isTrue: true };
    assert.deepEqual(answerTrueFalse(q, true), { id: 'w1', word: 'w', wasCorrect: true });
    assert.equal(answerTrueFalse(q, false).wasCorrect, false);
    assert.equal(answerTrueFalse({ ...q, isTrue: false }, false).wasCorrect, true);
  });
});
