export type WordListLoader = () => Promise<readonly string[]>;

export interface Suggester {
  /** Starts loading the word list in the background so the first lookup is instant. */
  preload(): void;
  /** Up to `limit` words from the list that start with `prefix` (case-insensitive), in list order. */
  suggest(prefix: string, limit?: number): Promise<string[]>;
}

/**
 * Index of the first entry in the sorted `words` that is >= `prefix`.
 * Every match for the prefix sits in one contiguous run starting there.
 */
export function lowerBound(words: readonly string[], prefix: string): number {
  let lo = 0;
  let hi = words.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (words[mid] < prefix) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Prefix matches from a list that is sorted by plain string comparison (`<`). */
export function prefixMatches(sortedWords: readonly string[], prefix: string, limit = 8): string[] {
  const normalized = prefix.trim().toLowerCase();
  if (!normalized || limit <= 0) return [];
  const results: string[] = [];
  for (let i = lowerBound(sortedWords, normalized); i < sortedWords.length; i++) {
    const word = sortedWords[i];
    if (!word.startsWith(normalized)) break;
    results.push(word);
    if (results.length >= limit) break;
  }
  return results;
}

/**
 * Creates a suggester over a large, sorted, lowercase word list. Loading is lazy and
 * happens once; how the list is loaded is up to the caller (a bundler `import()` in the
 * app, a file read in the CLI), so this module stays platform-neutral.
 */
export function createSuggester(loadWords: WordListLoader): Suggester {
  let wordsPromise: Promise<readonly string[]> | null = null;
  const load = () => {
    if (!wordsPromise) {
      wordsPromise = loadWords().catch((error: unknown) => {
        wordsPromise = null; // allow a later retry instead of caching the failure
        throw error;
      });
    }
    return wordsPromise;
  };

  return {
    preload() {
      load().catch(() => {});
    },
    async suggest(prefix, limit = 8) {
      if (!prefix.trim()) return [];
      return prefixMatches(await load(), prefix, limit);
    },
  };
}
