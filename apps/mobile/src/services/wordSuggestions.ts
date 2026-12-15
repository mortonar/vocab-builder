import { createSuggester, createWordCheck, lookupWord, normalizeTypedWord } from '@vocab-builder/core';

// The ~3 MB word list is loaded lazily (a separate dynamic import) so it doesn't
// weigh down app startup; preloadWordList() warms it when the Dictionary opens.
const suggester = createSuggester(() =>
  import('@vocab-builder/core/data/englishWords.json').then((mod) => mod.default as string[]),
);

// The word list isn't exhaustive ("empath" is missing, for one), so a typed word it
// lacks is checked against the dictionary API. Unreachable counts as "no" for now.
const isDictionaryWord = createWordCheck(async (word) => {
  const result = await lookupWord(word);
  if (result.status === 'found') return true;
  if (result.status === 'not_found') return false;
  return undefined;
});

export function preloadWordList(): void {
  suggester.preload();
}

export function getSuggestions(prefix: string, limit = 8): Promise<string[]> {
  return suggester.suggest(prefix, limit);
}

/**
 * The typed word, normalized, if it's a real word that the word list lacks (so the
 * suggestion list wouldn't otherwise offer it); otherwise null.
 */
export async function confirmMissingWord(typed: string): Promise<string | null> {
  const word = normalizeTypedWord(typed);
  if (!word) return null;
  const [first] = await suggester.suggest(word, 1);
  if (first === word) return null; // in the list, so it's already suggested
  return (await isDictionaryWord(word)) ? word : null;
}
