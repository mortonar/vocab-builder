export const QUIZ_BATCH_SIZE = 4;
export const MIN_WORDS_TO_QUIZ = 2;

export function shuffle<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Splits items into batches of at most `batchSize`. A trailing batch of exactly
 * one item (trivially auto-matched, since there'd be nothing else to pair it
 * against) is folded into the previous batch instead.
 */
export function chunkIntoBatches<T>(items: T[], batchSize: number): T[][] {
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
