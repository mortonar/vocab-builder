import { createSuggester } from '@vocab-builder/core';

// The ~3 MB word list is loaded lazily (a separate dynamic import) so it doesn't
// weigh down app startup; preloadWordList() warms it when the Dictionary opens.
const suggester = createSuggester(() =>
  import('@vocab-builder/core/data/englishWords.json').then((mod) => mod.default as string[]),
);

export function preloadWordList(): void {
  suggester.preload();
}

export function getSuggestions(prefix: string, limit = 8): Promise<string[]> {
  return suggester.suggest(prefix, limit);
}
