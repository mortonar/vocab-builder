import { readFile } from 'node:fs/promises';

import { createSuggester } from '@vocab-builder/core';

/**
 * Tab-completion source over core's bundled ~274k-word English list (the same list the
 * app's Dictionary search suggests from). Read lazily, on the first completion that needs it.
 */
const suggester = createSuggester(async () => {
  const url = new URL(import.meta.resolve('@vocab-builder/core/data/englishWords.json'));
  return JSON.parse(await readFile(url, 'utf8')) as string[];
});

export function dictionaryWords(prefix: string, limit: number): Promise<string[]> {
  return suggester.suggest(prefix, limit);
}

export function preloadDictionary(): void {
  suggester.preload();
}
